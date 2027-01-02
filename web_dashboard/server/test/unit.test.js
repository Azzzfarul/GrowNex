// Pure-logic tests. No network, no emulators: `npm test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { initializeApp } from 'firebase-admin/app'
import { validatePlan, fallbackPlan, validateSummary, validateFix, cleanSchedule, buildPlanMessages } from '../src/services/aiAnalytics.js'
import { validatePlantProfile } from '../src/services/aiPlant.js'
import { parsePlantNetResults, isPlantPhoto } from '../src/services/plantId.js'
import { memberIdsOf, isAdmin, canUseZone, canManageZone } from '../src/services/zoneMembers.js'
import { parseNewRequest, parseMessage, parseUpdate } from '../src/services/support.js'

// ── Pl@ntNet answers are outside data ────────────────────────────────────────

test('parsePlantNetResults keeps the top matches, typed and capped', () => {
  const json = { results: [
    { score: 0.874, species: { scientificNameWithoutAuthor: ' Ocimum basilicum ', commonNames: ['', 'Basil', 'Sweet basil'] } },
    { score: 1.7, species: { scientificNameWithoutAuthor: 'Mentha spicata', commonNames: [] } },        // clamped
    { score: 0.3, species: { scientificNameWithoutAuthor: 'X'.repeat(200) } },                          // long name
    { score: 0.5, species: {} },                                                                         // past the top 3
  ] }
  assert.deepEqual(parsePlantNetResults(json), [
    { species: 'Ocimum basilicum', commonName: 'Basil', score: 0.87 },
    { species: 'Mentha spicata', commonName: null, score: 1 },
    { species: 'X'.repeat(80), commonName: null, score: 0.3 },
  ])
  // no name, no score, or a ~0% padding guess: dropped
  assert.deepEqual(parsePlantNetResults({ results: [{ score: 0.9, species: {} }, { score: 'high', species: { scientificNameWithoutAuthor: 'A' } },
    { score: 0.01, species: { scientificNameWithoutAuthor: 'B' } }] }), [])
  assert.deepEqual(parsePlantNetResults(null), [])
  assert.deepEqual(parsePlantNetResults({ results: 'nope' }), [])
})

test('isPlantPhoto accepts JPEG and PNG only', () => {
  assert.ok(isPlantPhoto(Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0])))
  assert.ok(isPlantPhoto(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0])))
  assert.ok(!isPlantPhoto(Buffer.from('GIF89a....')))
  assert.ok(!isPlantPhoto({}))
})

test('memberIdsOf: owner + members, or the owner alone for zones from before sharing', () => {
  assert.deepEqual(memberIdsOf({ userId: 'a', memberIds: ['a', 'b', 'b', '', 3] }), ['a', 'b'])
  assert.deepEqual(memberIdsOf({ userId: 'a' }), ['a'])
  assert.deepEqual(memberIdsOf({ userId: 'a', memberIds: [] }), ['a'])
  assert.deepEqual(memberIdsOf(undefined), [])
})

test('isAdmin / canUseZone / canManageZone: members use, owners manage, admins do both', () => {
  const zone = { userId: 'o', memberIds: ['o', 'm'] }
  assert.equal(isAdmin({ uid: 'a', admin: true }), true)
  assert.equal(isAdmin({ uid: 'a', admin: 'true' }), false)
  assert.equal(isAdmin(undefined), false)
  assert.equal(canUseZone(zone, { uid: 'm' }), true)
  assert.equal(canUseZone(zone, { uid: 'x' }), false)
  assert.equal(canUseZone(zone, { uid: 'x', admin: true }), true)
  assert.equal(canManageZone(zone, { uid: 'm' }), false)
  assert.equal(canManageZone(zone, { uid: 'o' }), true)
  assert.equal(canManageZone({ userId: 'o' }, { uid: 'x', admin: true }), true)
})

test('parseNewRequest validates kind, trims, and refuses over-long text', () => {
  assert.deepEqual(parseNewRequest({ kind: 'setup', subject: ' Help ', message: ' Set up my board ' }).value,
    { kind: 'setup', zoneId: null, subject: 'Help', message: 'Set up my board', phone: null })
  assert.deepEqual(parseNewRequest({ kind: 'problem', subject: 'a', message: 'b', zoneId: 'z1', phone: ' 012 ' }).value,
    { kind: 'problem', zoneId: 'z1', subject: 'a', message: 'b', phone: '012' })
  for (const bad of [
    undefined,
    { kind: 'other', subject: 'a', message: 'b' },
    { kind: 'problem', subject: ' ', message: 'b' },
    { kind: 'problem', subject: 'a', message: '   ' },
    { kind: 'problem', subject: 'a'.repeat(121), message: 'b' },
    { kind: 'problem', subject: 'a', message: 'b'.repeat(2001) },
    { kind: 'problem', subject: 'a', message: 'b', phone: '1'.repeat(31) },
    { kind: 'problem', subject: 'a', message: 'b', zoneId: 42 },
  ]) assert.ok(parseNewRequest(bad).error, JSON.stringify(bad))
})

test('parseMessage trims and refuses empty or over-long text', () => {
  assert.equal(parseMessage({ text: ' hi ' }).value, 'hi')
  assert.ok(parseMessage({ text: '  ' }).error)
  assert.ok(parseMessage({ text: 'x'.repeat(2001) }).error)
  assert.ok(parseMessage({}).error)
})

test('parseUpdate accepts known statuses and a boolean assign only', () => {
  assert.deepEqual(parseUpdate({ status: 'in_progress' }).value, { status: 'in_progress' })
  assert.deepEqual(parseUpdate({ assign: false }).value, { assign: false })
  assert.ok(parseUpdate({ status: 'closed' }).error)
  assert.ok(parseUpdate({ assign: 'yes' }).error)
  assert.ok(parseUpdate({}).error)
})

// mqttBridge.js calls getFirestore()/getStorage() at import time; nothing connects until used.
initializeApp({ projectId: 'demo-unit', storageBucket: 'demo-unit.appspot.com' })
const { dailyCron, lightCron, weeklyCron, waterCron, computeZoneStatus, keepsPreviousStatus, INCOMPLETE_KEEP_MS } = await import('../src/services/mqttBridge.js')
const { deadTokens } = await import('../src/services/notifications.js')

// ── deadTokens: which FCM tokens notify() prunes ─────────────────────────────

test('deadTokens keeps only tokens FCM says will never work again', () => {
  const tokens = ['ok', 'gone', 'bad', 'transient']
  const responses = [
    { success: true },
    { success: false, error: { code: 'messaging/registration-token-not-registered' } },
    { success: false, error: { code: 'messaging/invalid-registration-token' } },
    { success: false, error: { code: 'messaging/internal-error' } },  // retryable: keep
  ]
  assert.deepEqual(deadTokens(tokens, responses), ['gone', 'bad'])
  assert.deepEqual(deadTokens(['a'], []), [])
})

const plants = [
  { preferredMoistureMin: 40, preferredMoistureMax: 70, preferredLightCondition: 'high' },
  { preferredMoistureMin: 50, preferredMoistureMax: 80, preferredLightCondition: 'high' },
]

// ── validatePlan: model output is untrusted ──────────────────────────────────

test('validatePlan rejects output without a plan object', () => {
  assert.throws(() => validatePlan({}, { hasLight: true, hasFert: true, plants }))
  assert.throws(() => validatePlan({ plan: 'water a lot' }, { hasLight: true, hasFert: true, plants }))
})

test('validatePlan clamps threshold and durations to safe bounds', () => {
  const ctx = { hasLight: true, hasFert: true, plants }
  // avg min 45 → floor 35; avg max 75 → ceiling 72
  assert.equal(validatePlan({ plan: { wateringThreshold: 2 } }, ctx).plan.wateringThreshold, 35)
  assert.equal(validatePlan({ plan: { wateringThreshold: 99 } }, ctx).plan.wateringThreshold, 72)
  const { plan } = validatePlan({ plan: { wateringDuration: 5, fertilizingDuration: 99999 } }, ctx)
  assert.equal(plan.wateringDuration, 60)
  assert.equal(plan.fertilizingDuration, 900)
})

test('validatePlan drops malformed schedules and normalises the light dash', () => {
  const ctx = { hasLight: true, hasFert: true, plants }
  const { plan } = validatePlan({ plan: {
    wateringSchedule: '7am', lightingSchedule: '07:00 - 20:00', fertilizingSchedule: 'monday 6',
  } }, ctx)
  assert.deepEqual(plan.wateringSchedule, [])
  assert.deepEqual(plan.lightingSchedule, ['07:00–20:00'])
  assert.deepEqual(plan.fertilizingSchedule, ['MON 06:00'])  // safe default when the module exists
})

test('validatePlan returns schedule lists, cleaned like the apps do', () => {
  const ctx = { hasLight: true, hasFert: true, plants }
  const { plan } = validatePlan({ plan: {
    wateringSchedule: ['18:00', '7am', '7:30', '07:30'], wateringDuration: 300,
    lightingSchedule: ['07:00 - 21:00'], fertilizingSchedule: [3, 'thu 6:00', 'mon 06:00'],
  } }, ctx)
  assert.deepEqual(plan.wateringSchedule, ['07:30', '18:00'])            // padded, deduped, sorted, junk dropped
  assert.deepEqual(plan.lightingSchedule, ['07:00–21:00'])
  assert.deepEqual(plan.fertilizingSchedule, ['MON 06:00', 'THU 06:00'])  // sorted by weekday
})

test('cleanSchedule drops overlapping pump runs, clashing light windows, and caps the count', () => {
  // A 300 s run from 07:00 is still on at 07:04 and ends at 07:05 (touching); 23:58 → 00:02 wraps past midnight
  assert.deepEqual(cleanSchedule(['07:00', '07:04', '07:05', '07:06', '23:58', '00:02'], 'water', 300), ['07:00', '07:06', '23:58'])
  const eight = ['04:00', '06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00']
  assert.deepEqual(cleanSchedule(eight, 'water', 60), eight.slice(0, 7))   // at most 7 watering entries
  assert.deepEqual(cleanSchedule(['08:00–12:00', '12:00–14:00', '11:00–13:00', '18:00–20:00', '09:00–09:00'], 'light'),
    ['08:00–12:00', '18:00–20:00'])
  assert.deepEqual(cleanSchedule(['22:00–02:00', '01:00–03:00'], 'light'), ['22:00–02:00'])
  assert.deepEqual(cleanSchedule(['SUN 23:55', 'MON 00:05'], 'fert', 600), ['SUN 23:55'])  // wraps past the week's end
  assert.deepEqual(cleanSchedule('mon 6:00', 'fert', 600), ['MON 06:00'])               // a single string still works
  assert.deepEqual(cleanSchedule(null, 'water'), [])
})

test('cleanSchedule takes weekday watering, and an every-day time clashes with it on that day', () => {
  assert.deepEqual(cleanSchedule(['thu 7:00', 'MON 07:00'], 'water', 300), ['MON 07:00', 'THU 07:00'])
  // "07:00" runs on Mondays too, so "MON 07:03" would overlap its 5-minute run
  assert.deepEqual(cleanSchedule(['07:00', 'MON 07:03', 'MON 17:00'], 'water', 300), ['07:00', 'MON 17:00'])
  // Two weekday entries only clash on the same day
  assert.deepEqual(cleanSchedule(['MON 07:00', 'TUE 07:02'], 'water', 300), ['MON 07:00', 'TUE 07:02'])
  assert.deepEqual(cleanSchedule(['FUNDAY 07:00', 'SUN 7:00'], 'water'), ['SUN 07:00'])
  // The night rule looks at the time of day of a weekday entry too
  const plan = validatePlan({ plan: { wateringSchedule: ['SUN 22:00', 'WED 07:00'] } }, { hasLight: false, hasFert: false, plants, zoneType: 'indoor' })
  assert.deepEqual(plan.plan.wateringSchedule, ['WED 07:00'])
})

test('validatePlan keeps watering out of the night, and out of the midday sun outdoors', () => {
  const times = ['04:30', '06:00', '12:00', '17:00', '21:00']
  const at = zoneType => validatePlan({ plan: { wateringSchedule: times } }, { hasLight: false, hasFert: false, plants, zoneType }).plan.wateringSchedule
  assert.deepEqual(at('indoor'), ['06:00', '12:00', '17:00'])
  assert.deepEqual(at('outdoor'), ['06:00', '17:00'])
  // A night time the rules drop takes no slot and doesn't push out its neighbour
  const ok = validatePlan({ plan: { wateringSchedule: ['04:58', '05:00', '01:00', '02:00', '03:00', '06:00', '18:00'], wateringDuration: 300 } },
    { hasLight: false, hasFert: false, plants, zoneType: 'indoor' }).plan.wateringSchedule
  assert.deepEqual(ok, ['05:00', '06:00', '18:00'])  // 04:58 no longer blocks 05:00, nor do the night times fill the cap
})

test('cacti and succulents get no scheduled watering, only the threshold', () => {
  const cacti = [{ preferredMoistureMin: 10, preferredMoistureMax: 30 }, { preferredMoistureMin: 15, preferredMoistureMax: 40 }]
  const ctx = { hasLight: false, hasFert: false, plants: cacti }
  assert.deepEqual(validatePlan({ plan: { wateringSchedule: ['06:00'], autoWateringEnabled: true, wateringThreshold: 15 } }, ctx).plan.wateringSchedule, [])
  assert.deepEqual(fallbackPlan(cacti, ctx).wateringSchedule, [])
  assert.deepEqual(fallbackPlan([...cacti, { preferredMoistureMin: 40, preferredMoistureMax: 60 }], ctx).wateringSchedule, ['07:00'])
})

test('validatePlan replaces a light plan far from the plants\' needs with the standard window', () => {
  const low = [{ preferredMoistureMin: 20, preferredMoistureMax: 40, preferredLightCondition: 'low' }]
  const light = l => validatePlan({ plan: { lightingSchedule: l } }, { hasLight: true, hasFert: false, plants: low }).plan.lightingSchedule
  assert.deepEqual(light(['08:00–22:00']), ['08:00–16:00'])               // 14 h for a low-light plant
  assert.deepEqual(light(['07:00–16:00']), ['07:00–16:00'])               // 9 h: close enough to 8
  assert.deepEqual(light(['07:00–10:00', '15:00–20:00']), ['07:00–10:00', '15:00–20:00'])  // 8 h in two windows
})

test('the plan prompt asks for lists and gets the zone type', () => {
  const { system, user } = buildPlanMessages({ plants, device: {}, latest: null, current: null, zoneType: 'outdoor' })
  assert.match(system, /"wateringSchedule": string\[\]/)
  assert.equal(JSON.parse(user).zoneType, 'outdoor')
  assert.equal(JSON.parse(user).targetLightHours, 14)  // dominant 'high'
})

test('validatePlan never enables a module the device lacks', () => {
  const { plan } = validatePlan({ plan: {
    autoLightingEnabled: true, lightingSchedule: '06:00–20:00',
    autoFertilizingEnabled: true, fertilizingSchedule: 'MON 06:00',
  } }, { hasLight: false, hasFert: false, plants })
  assert.equal(plan.autoLightingEnabled, false)
  assert.deepEqual(plan.lightingSchedule, [])
  assert.equal(plan.autoFertilizingEnabled, false)
  assert.deepEqual(plan.fertilizingSchedule, [])
  assert.equal(plan.fertilizingDuration, null)
})

test('validatePlan only enables watering with a usable threshold', () => {
  const ctx = { hasLight: false, hasFert: false, plants }
  assert.equal(validatePlan({ plan: { autoWateringEnabled: true } }, ctx).plan.autoWateringEnabled, false)
  assert.equal(validatePlan({ plan: { autoWateringEnabled: true, wateringThreshold: 40 } }, ctx).plan.autoWateringEnabled, true)
})

test('fallbackPlan is valid with and without plant data', () => {
  const p = fallbackPlan(plants, { hasLight: true, hasFert: false })
  assert.equal(p.wateringThreshold, 40)          // avg min 45 − 5
  assert.deepEqual(p.lightingSchedule, ['06:00–20:00']) // dominant 'high'
  assert.deepEqual(p.wateringSchedule, ['07:00'])        // avg min 45: not thirsty
  assert.equal(p.autoFertilizingEnabled, false)
  assert.equal(fallbackPlan([], { hasLight: false, hasFert: false }).wateringThreshold, 35)
  const thirsty = [{ preferredMoistureMin: 65, preferredMoistureMax: 85 }]
  assert.deepEqual(fallbackPlan(thirsty, { hasLight: false, hasFert: true }).wateringSchedule, ['07:00', '17:00'])
  // A fallback plan must survive validatePlan unchanged in its schedules
  for (const [ps, ctx] of [[plants, { hasLight: true, hasFert: false }], [thirsty, { hasLight: false, hasFert: true }]]) {
    const fp = fallbackPlan(ps, ctx), v = validatePlan({ plan: fp }, { ...ctx, plants: ps }).plan
    for (const k of ['wateringSchedule', 'lightingSchedule', 'fertilizingSchedule']) assert.deepEqual(v[k], fp[k], k)
  }
})

// ── validateSummary / validatePlantProfile ───────────────────────────────────

test('validateSummary requires every field and caps advice', () => {
  const full = { overview: 'ok', temperature: 't', humidity: 'h', light: 'l', moisture: 'm' }
  assert.throws(() => validateSummary({ ...full, moisture: '  ' }))
  const r = validateSummary({
    ...full,
    overview: 'x'.repeat(500),
    advice: [
      { severity: 'panic', problem: 'a', steps: ['s1', 2, '', 's2', 's3', 's4'], fix: { wateringThreshold: 40 } },
      { severity: 'warn', problem: 'b' }, { problem: '' },
      { problem: 'c' }, { problem: 'd' }, { problem: 'e' },
    ],
  })
  assert.equal(r.summaries.overview.length, 400)
  assert.deepEqual(r.advice.map(a => a.problem), ['a', 'b', 'c'])  // first 4, empties dropped
  assert.equal(r.advice[0].severity, 'info')
  assert.deepEqual(r.advice[0].steps, ['s1', 's2', 's3'])
  assert.equal(r.advice[0].fix, null, 'no automation context: fixes are dropped')
})

test('validateFix keeps only real, safe changes to the automation', () => {
  // plants: avg preferred moisture 45–75 → threshold bounds 35..72
  const ctx = { hasLight: false, hasFert: false, plants, zoneType: 'indoor',
    current: { autoWateringEnabled: true, wateringThreshold: 30, wateringSchedule: '07:00', wateringDuration: 300 } }
  assert.deepEqual(validateFix({ wateringThreshold: 40 }, ctx), { wateringThreshold: 40 })
  assert.deepEqual(validateFix({ wateringThreshold: 5 }, ctx), { wateringThreshold: 35 }, 'clamped like a plan')
  assert.deepEqual(validateFix({ wateringDuration: 5000 }, ctx), { wateringDuration: 900 }, 'capped at 15 min')
  assert.equal(validateFix({ wateringSchedule: ['07:00'] }, ctx), null, 'same as the legacy single string')
  assert.deepEqual(validateFix({ wateringSchedule: ['07:00', '23:00', '17:00'] }, ctx), { wateringSchedule: ['07:00', '17:00'] }, 'no night watering')
  assert.equal(validateFix({ autoLightingEnabled: true, lightingSchedule: ['07:00–18:00'] }, ctx), null, 'no lighting module')
  assert.equal(validateFix({ humidity: 60 }, ctx), null, 'not an automation field')
  assert.equal(validateFix(null, ctx), null)
  assert.equal(validateFix(['wateringThreshold'], ctx), null)
})

test('validateFix carries the corrections a fix causes, so the saved config stays valid', () => {
  const base = { hasLight: true, hasFert: false, plants, zoneType: 'indoor' }
  // A longer run makes 07:05 overlap the 07:00 one: the schedule correction comes with it
  const water = { ...base, current: { autoWateringEnabled: true, wateringThreshold: 40, wateringSchedule: ['07:00', '07:05'], wateringDuration: 60, lightingSchedule: ['06:00–20:00'] } }
  assert.deepEqual(validateFix({ wateringDuration: 600 }, water), { wateringDuration: 600, wateringSchedule: ['07:00'] })
  // ...but not when the existing times are far enough apart
  const spaced = { ...water, current: { ...water.current, wateringSchedule: ['07:00', '17:00'] } }
  assert.deepEqual(validateFix({ wateringDuration: 600 }, spaced), { wateringDuration: 600 })
  // Switching auto lighting on with no light schedule stored brings the validated window along
  const dark = { ...base, current: { autoLightingEnabled: false, lightingSchedule: [] } }
  assert.deepEqual(validateFix({ autoLightingEnabled: true }, dark), { autoLightingEnabled: true, lightingSchedule: ['06:00–20:00'] })
  // ...and a stored schedule is left as it is
  const lit = { ...base, current: { autoLightingEnabled: false, lightingSchedule: ['07:00–21:00'] } }
  assert.deepEqual(validateFix({ autoLightingEnabled: true }, lit), { autoLightingEnabled: true })
})

test('validatePlantProfile clamps ranges and rejects unusable output', () => {
  assert.throws(() => validatePlantProfile({ commonName: 'x' }))
  const { profile } = validatePlantProfile({
    preferredMoistureMin: 80, preferredMoistureMax: 20,          // inverted → dropped
    preferredHumidityMin: -10, preferredHumidityMax: 150,        // clamped
    preferredTemperatureMin: 18.25, preferredTemperatureMax: 30,
    preferredLightCondition: 'blinding',
  }, { species: 'sweet basil' })
  assert.equal(profile.preferredMoistureMin, null)
  assert.equal(profile.preferredHumidityMin, 0)
  assert.equal(profile.preferredHumidityMax, 100)
  assert.equal(profile.preferredTemperatureMin, 18.3)
  assert.equal(profile.preferredLightCondition, 'medium')
  assert.equal(profile.commonName, 'Sweet Basil')
})

test('validatePlantProfile names the botanical species the AI judged', () => {
  const named = (commonName, scientificName) => validatePlantProfile({
    commonName, scientificName, preferredMoistureMin: 5, preferredMoistureMax: 15,
  }, { species: 'mammillaria elongata' }).profile.commonName
  assert.equal(named('Ladyfinger Cactus', 'Mammillaria elongata'), 'Ladyfinger Cactus (Mammillaria elongata)')
  assert.equal(named('Aloe vera', 'Aloe Vera'), 'Aloe vera')
  assert.equal(named(undefined, 'Mammillaria elongata'), 'Mammillaria Elongata')
  assert.equal(named('Ladyfinger Cactus', 42), 'Ladyfinger Cactus')
})

// ── Bridge schedule parsers: the string formats are a contract with both clients ──

test('schedule strings become the right cron expressions', () => {
  assert.equal(dailyCron('07:00'), '0 7 * * *')
  assert.equal(dailyCron('7:05'), '5 7 * * *')
  assert.deepEqual(lightCron('08:00–18:30'), { onCron: '0 8 * * *', offCron: '30 18 * * *' })
  assert.deepEqual(lightCron('08:00-18:00'), { onCron: '0 8 * * *', offCron: '0 18 * * *' })
  assert.equal(weeklyCron('MON 06:00'), '0 6 * * 1')
  assert.equal(weeklyCron('sun 21:15'), '15 21 * * 0')
  // Watering: every day, or only on the named weekday
  assert.equal(waterCron('07:00'), '0 7 * * *')
  assert.equal(waterCron('SUN 07:00'), '0 7 * * 0')
  assert.equal(waterCron('thu 17:30'), '30 17 * * 4')
})

// ── Zone status (drives zone badges and threshold notifications) ─────────────

test('computeZoneStatus grades against the averaged plant ranges', () => {
  const zonePlants = [
    { preferredMoistureMin: 40, preferredMoistureMax: 60, preferredTemperatureMin: 20, preferredTemperatureMax: 30 },
    { preferredMoistureMin: 50, preferredMoistureMax: 70, preferredTemperatureMin: 18, preferredTemperatureMax: 28 },
  ]  // averaged: moisture 45–65, temperature 19–29
  assert.equal(computeZoneStatus({ moisture: 50 }, []).status, 'unknown')
  assert.equal(computeZoneStatus({ temperature: 25, moisture: 50 }, zonePlants).status, 'healthy')

  const one = computeZoneStatus({ temperature: 25, moisture: 41.666666 }, zonePlants)
  assert.equal(one.status, 'attention')
  assert.equal(one.alertSummary, 'Moisture too low (41.7%, ideal ≥ 45.0%)')

  assert.equal(computeZoneStatus({ temperature: 35, moisture: 80 }, zonePlants).status, 'critical')
  // A metric with no reading isn't counted as a problem, but the summary says it's missing
  assert.deepEqual(computeZoneStatus({ temperature: null, moisture: 50 }, zonePlants),
    { status: 'healthy', alertSummary: 'No temperature reading. The other conditions are within preferred range.', incomplete: true })

  // ...and an incomplete reading can't improve on the previous status (a failed DHT22 read)
  assert.deepEqual(computeZoneStatus({ temperature: null, moisture: 50 }, zonePlants, 'attention'),
    { status: 'attention', alertSummary: 'No temperature reading, so the last status is kept. The other conditions are within preferred range.', incomplete: true })
  assert.deepEqual(computeZoneStatus({ temperature: null, moisture: 30 }, zonePlants, 'healthy'),  // can still worsen
    { status: 'attention', alertSummary: 'No temperature reading. Moisture too low (30%, ideal ≥ 45.0%).', incomplete: true })
  assert.equal(computeZoneStatus({ temperature: 25, moisture: 50 }, zonePlants, 'critical').status, 'healthy')     // a full reading recovers
  assert.equal(computeZoneStatus({ humidity: null, temperature: 25, moisture: 50 }, zonePlants, 'attention').status, 'healthy')  // no humidity range set
  assert.equal(computeZoneStatus({ humidity: null, temperature: 25, moisture: 50 }, zonePlants).incomplete, false)
})

test('a run of incomplete readings keeps the previous status for INCOMPLETE_KEEP_MS only', () => {
  // A missing soil probe sends null moisture for good: past the limit the zone must be judged
  // on what it has, not frozen at the status from before the probe went
  const t0 = 1_000_000
  assert.equal(keepsPreviousStatus(undefined, t0), true, 'the first incomplete reading')
  assert.equal(keepsPreviousStatus(t0, t0 + INCOMPLETE_KEEP_MS - 1), true)
  assert.equal(keepsPreviousStatus(t0, t0 + INCOMPLETE_KEEP_MS), false)
})

// ── aiVision: image diagnosis output is untrusted ────────────────────────────

const {
  validateDiagnosis, validateZoneCheck, worseZoneStatus, isJpeg,
} = await import('../src/services/aiVision.js')

test('validateDiagnosis turns junk into a safe "unclear" result', () => {
  for (const junk of [{}, null, 'text', { condition: 'on fire' }]) {
    const d = validateDiagnosis(junk)
    assert.equal(d.condition, 'unclear')
    assert.equal(d.severity, 'none')
    assert.equal(d.confidence, 0)
    assert.deepEqual(d.observations, [])
    assert.deepEqual(d.advice, [])
  }
})

test('validateDiagnosis normalises near-miss condition labels', () => {
  assert.equal(validateDiagnosis({ condition: 'Fungal disease' }).condition, 'fungal_disease')
  assert.equal(validateDiagnosis({ condition: 'fungal' }).condition, 'fungal_disease')
  assert.equal(validateDiagnosis({ condition: ' PEST_DAMAGE ' }).condition, 'pest_damage')
  assert.equal(validateDiagnosis({ condition: 'water-stress' }).condition, 'water_stress')
  // the apps' own display labels, and plain phrasings
  assert.equal(validateDiagnosis({ condition: 'Light / heat stress' }).condition, 'light_heat_stress')
  assert.equal(validateDiagnosis({ condition: 'Not a plant' }).condition, 'not_plant')
  assert.equal(validateDiagnosis({ condition: 'no plant' }).condition, 'not_plant')
  assert.equal(validateZoneCheck({ status: 'not a plant' }).status, 'unclear')
})

test('validateDiagnosis clamps severity, confidence and list sizes', () => {
  assert.equal(validateDiagnosis({ condition: 'healthy', severity: 'severe' }).severity, 'none')
  assert.equal(validateDiagnosis({ condition: 'pest_damage', severity: 'severe' }).severity, 'severe')
  assert.equal(validateDiagnosis({ condition: 'pest_damage', severity: 'apocalyptic' }).severity, 'mild')
  // a 0-100 answer is a percentage, not certainty
  assert.equal(validateDiagnosis({ confidence: 45 }).confidence, 0.45)
  assert.equal(validateDiagnosis({ confidence: '85%' }).confidence, 0.85)
  assert.equal(validateDiagnosis({ confidence: 150 }).confidence, 1)
  assert.equal(validateDiagnosis({ confidence: -2 }).confidence, 0)
  assert.equal(validateDiagnosis({ confidence: 1 }).confidence, 1)
  assert.equal(validateDiagnosis({ confidence: '0.4' }).confidence, 0.4)
  assert.equal(validateDiagnosis({ confidence: NaN }).confidence, 0)
  const many = Array.from({ length: 9 }, (_, i) => `item ${i}`)
  const d = validateDiagnosis({ observations: [...many, 5, null], advice: many, summary: 'x'.repeat(500) })
  assert.equal(d.observations.length, 5)
  assert.equal(d.advice.length, 4)
  assert.equal(d.summary.length, 200)
  assert.deepEqual(validateDiagnosis({ observations: [5, null, ' spots '] }).observations, ['spots'])
})

test('validateZoneCheck clamps to the zone status list', () => {
  assert.equal(validateZoneCheck({ status: 'thriving' }).status, 'unclear')
  assert.equal(validateZoneCheck({ status: 'Stressed' }).status, 'stressed')
  assert.equal(validateZoneCheck({ observations: ['a', 'b', 'c', 'd', 'e', 'f'] }).observations.length, 4)
})

test('worseZoneStatus is true only for a real step down', () => {
  assert.equal(worseZoneStatus('unhealthy', 'stressed'), true)
  assert.equal(worseZoneStatus('stressed', 'healthy'), true)
  assert.equal(worseZoneStatus('stressed', 'stressed'), false)
  assert.equal(worseZoneStatus('healthy', 'unhealthy'), false)
  assert.equal(worseZoneStatus('stressed', undefined), false)
  assert.equal(worseZoneStatus('unclear', 'healthy'), false)
})

test('isJpeg checks the magic bytes', () => {
  assert.equal(isJpeg(Buffer.from([0xFF, 0xD8, 0xFF, 0xE0])), true)
  assert.equal(isJpeg(Buffer.from([0x89, 0x50, 0x4E, 0x47])), false)
  assert.equal(isJpeg(Buffer.alloc(0)), false)
})

// ── eval/metrics: the numbers that go in the report ──────────────────────────

const { scoreRows, calibration, cohenKappa } = await import('../eval/metrics.js')
const row = (label, predicted, confidence = 0.9) => ({ label, predicted, confidence })

test('scoreRows counts "unclear" on a labelled image as wrong', () => {
  const rows = [row('healthy', 'healthy'), row('healthy', 'healthy'), row('fungal_disease', 'fungal_disease'), row('fungal_disease', 'unclear')]
  const s = scoreRows(rows, ['healthy', 'fungal_disease'], { minSupport: 2 })
  assert.equal(s.n, 4)
  assert.equal(s.accuracy, 0.75)
  assert.equal(s.coverage, 0.75)
  assert.equal(s.answeredAccuracy, 1)
  assert.equal(s.confusion.fungal_disease.unclear, 1)
  const fungal = s.perClass.find(c => c.label === 'fungal_disease')
  assert.equal(fungal.recall, 0.5)
  assert.equal(fungal.precision, 1)
})

test('scoreRows does not report classes below the minimum support', () => {
  const rows = [row('healthy', 'healthy'), row('healthy', 'healthy'), row('healthy', 'healthy'), row('pest_damage', 'healthy')]
  const s = scoreRows(rows, ['healthy', 'pest_damage', 'viral_disease'], { minSupport: 3 })
  assert.equal(s.perClass.find(c => c.label === 'healthy').reported, true)
  assert.equal(s.perClass.find(c => c.label === 'pest_damage').reported, false)
  assert.equal(s.perClass.find(c => c.label === 'viral_disease').support, 0)
  // macro-F1 averages reported classes only: healthy P=3/4 R=1 → F1 = 6/7
  assert.ok(Math.abs(s.macroF1 - 6 / 7) < 1e-9)
})

test('scoreRows gives a Wilson interval for accuracy', () => {
  const rows = [...Array(8).fill(row('healthy', 'healthy')), ...Array(2).fill(row('healthy', 'pest_damage'))]
  const [lo, hi] = scoreRows(rows, ['healthy', 'pest_damage']).wilson
  assert.ok(Math.abs(lo - 0.490) < 0.005, `lo ${lo}`)
  assert.ok(Math.abs(hi - 0.943) < 0.005, `hi ${hi}`)
})

test('calibration bins by confidence, with 1.0 in the top bin', () => {
  const bins = calibration([row('a', 'a', 0.95), row('a', 'b', 1.0), row('a', 'a', 0.31)])
  assert.equal(bins.length, 2)
  assert.deepEqual({ ...bins[1], lo: +bins[1].lo.toFixed(1) }, { lo: 0.9, hi: 1, n: 2, accuracy: 0.5 })
  assert.equal(bins[0].n, 1)
})

test('cohenKappa is 1 for identical ratings and 0 for chance agreement', () => {
  assert.equal(cohenKappa([['a', 'a'], ['b', 'b']]).kappa, 1)
  const k = cohenKappa([['a', 'a'], ['a', 'b'], ['b', 'a'], ['b', 'b']])
  assert.equal(k.kappa, 0)
  assert.equal(k.agreement, 0.5)
  assert.equal(k.matrix.a.b, 1)
})

// ── zoneVisualCheck: what one camera check writes and whether it alerts ──────

const { applyZoneCheck } = await import('../src/services/zoneVisualCheck.js')
const check = (status, confidence = 0.9) => ({ status, confidence, observations: ['o'], summary: 's' })
const meta = { model: 'm', promptV: '1' }

test('an unclear camera check changes nothing on the zone and never alerts', () => {
  const r = applyZoneCheck({ zone: { visualStatus: 'healthy', status: 'healthy' }, result: check('unclear'), meta })
  assert.equal(r.zoneUpdate, null)
  assert.equal(r.notification, null)
  assert.equal(r.snapshotVisual.status, 'unclear')
})

test('the first camera check sets the status without alerting', () => {
  const r = applyZoneCheck({ zone: { status: 'healthy' }, result: check('unhealthy'), meta })
  assert.equal(r.zoneUpdate.visualStatus, 'unhealthy')
  assert.equal(r.zoneUpdate.visualSummary, 's')
  assert.equal(r.notification, null)
})

test('a worsening camera status alerts only at or above the confidence threshold', () => {
  const zone = { visualStatus: 'healthy', status: 'healthy', zoneName: 'Herbs', userId: 'u1' }
  const sure = applyZoneCheck({ zone, result: check('stressed', 0.7), meta, minConfidence: 0.6 })
  assert.equal(sure.notification.type, 'threshold')
  assert.equal(sure.notification.severity, 'warn')
  assert.equal(sure.notification.userId, 'u1')
  assert.match(sure.notification.title, /Herbs/)
  const unsure = applyZoneCheck({ zone, result: check('stressed', 0.5), meta, minConfidence: 0.6 })
  assert.equal(unsure.notification, null)
  // ...and leaves the zone's status alone, or a confident "stressed" after it would find
  // nothing worse and never alert
  assert.equal(unsure.zoneUpdate, null)
  const thenSure = applyZoneCheck({ zone, result: check('stressed', 0.9), meta, minConfidence: 0.6 })
  assert.equal(thenSure.zoneUpdate.visualStatus, 'stressed')
  assert.notEqual(thenSure.notification, null)
  // getting better, or staying the same, updates the zone whatever the confidence
  const better = applyZoneCheck({ zone: { ...zone, visualStatus: 'stressed' }, result: check('healthy', 0.3), meta, minConfidence: 0.6 })
  assert.equal(better.notification, null)
  assert.equal(better.zoneUpdate.visualStatus, 'healthy')
  const same = applyZoneCheck({ zone: { ...zone, visualStatus: 'stressed' }, result: check('stressed', 0.3), meta, minConfidence: 0.6 })
  assert.equal(same.zoneUpdate.visualStatus, 'stressed')
  assert.equal(same.notification, null)
})

test('every camera check records the visual and sensor status of that hour', () => {
  const r = applyZoneCheck({ zone: { status: 'attention' }, result: check('healthy', 0.8), meta })
  assert.deepEqual(r.statsHour, { visualStatus: 'healthy', visualConfidence: 0.8, sensorStatus: 'attention' })
  assert.deepEqual(applyZoneCheck({ zone: {}, result: check('unclear', 0.2), meta }).statsHour,
    { visualStatus: 'unclear', visualConfidence: 0.2, sensorStatus: 'unknown' })
})

// ── Modular devices: parts a board doesn't have ─────────────────────────────

test('sensorsOf / actuatorFitted: missing new switches mean fitted, light and fertilizer mean absent', async () => {
  const { sensorsOf, actuatorFitted } = await import('../src/services/modules.js')
  assert.deepEqual(sensorsOf({}), { moisture: true, climate: true, light: true })
  assert.deepEqual(sensorsOf({ hasMoistureSensor: false, hasLightSensor: false }), { moisture: false, climate: true, light: false })
  assert.equal(actuatorFitted({}, 'irrigation'), true)
  assert.equal(actuatorFitted({ hasIrrigationModule: false }, 'irrigation'), false)
  assert.equal(actuatorFitted({}, 'light'), false)
  assert.equal(actuatorFitted({ hasFertilizerModule: true }, 'fertilizer'), true)
})

test('computeZoneStatus ignores sensors that are not fitted', () => {
  const plants = [{ preferredTemperatureMin: 20, preferredTemperatureMax: 30, preferredMoistureMin: 40, preferredMoistureMax: 60 }]
  const noProbe = { moisture: false, climate: true, light: true }
  // no probe: a null moisture is neither "missing" nor judged, and dry soil can't be seen anyway
  const r = computeZoneStatus({ temperature: 25, moisture: null }, plants, 'critical', noProbe)
  assert.equal(r.status, 'healthy')
  assert.equal(r.incomplete, false)
  // fitted but not reading: still incomplete, keeps the worse status
  assert.equal(computeZoneStatus({ temperature: 25, moisture: null }, plants, 'critical').status, 'critical')
  // nothing that can be judged
  const none = computeZoneStatus({}, plants, 'healthy', { moisture: false, climate: false, light: true })
  assert.equal(none.status, 'unknown')
  assert.match(none.alertSummary, /aren't judged/)
})

test('validatePlan / fallbackPlan: no pump means no watering times, no probe means schedule-only watering', () => {
  const plants = [{ preferredMoistureMin: 40, preferredMoistureMax: 70, preferredLightCondition: 'medium' }]
  const cacti = [{ preferredMoistureMin: 10, preferredMoistureMax: 30 }]
  const base = { hasLight: false, hasFert: false, plants, zoneType: 'indoor' }
  const ask = { plan: { autoWateringEnabled: true, wateringThreshold: 35, wateringSchedule: ['07:00'] } }

  const noPump = validatePlan(ask, { ...base, hasWater: false }).plan
  assert.deepEqual(noPump.wateringSchedule, [])
  assert.equal(noPump.autoWateringEnabled, true)   // the threshold still reminds by hand

  const noProbe = { moisture: false, climate: true, light: true }
  assert.equal(validatePlan(ask, { ...base, sensors: noProbe }).plan.autoWateringEnabled, true)
  assert.equal(validatePlan({ plan: { ...ask.plan, wateringSchedule: [] } }, { ...base, sensors: noProbe }).plan.autoWateringEnabled, false)
  // drought-tolerant plants keep a schedule when no probe can see dry soil
  assert.deepEqual(validatePlan({ plan: { wateringSchedule: ['SUN 07:00'] } }, { ...base, plants: cacti, sensors: noProbe }).plan.wateringSchedule, ['SUN 07:00'])
  assert.deepEqual(validatePlan({ plan: { wateringSchedule: ['SUN 07:00'] } }, { ...base, plants: cacti }).plan.wateringSchedule, [])
  // ...and never more than once a week, whatever the model asks for
  const daily = ['07:00', '09:00', '11:00', '13:00', '15:00', '17:00', '19:00']
  assert.deepEqual(validatePlan({ plan: { wateringSchedule: daily } }, { ...base, plants: cacti, sensors: noProbe }).plan.wateringSchedule, ['SUN 07:00'])
  assert.deepEqual(validatePlan({ plan: { wateringSchedule: ['07:00', 'WED 06:30', 'SAT 06:30'] } }, { ...base, plants: cacti, sensors: noProbe }).plan.wateringSchedule, ['WED 06:30'])
  const empty = validatePlan({ plan: { autoWateringEnabled: true, wateringSchedule: [] } }, { ...base, plants: cacti, sensors: noProbe }).plan
  assert.deepEqual(empty.wateringSchedule, ['SUN 07:00'])
  assert.equal(empty.autoWateringEnabled, true)

  assert.deepEqual(fallbackPlan(plants, { hasLight: false, hasFert: false, hasWater: false }).wateringSchedule, [])
  assert.deepEqual(fallbackPlan(cacti, { hasLight: false, hasFert: false, sensors: noProbe }).wateringSchedule, ['SUN 07:00'])
  const nothing = fallbackPlan(plants, { hasLight: false, hasFert: false, hasWater: false, sensors: { moisture: false, climate: true, light: true } })
  assert.equal(nothing.autoWateringEnabled, false)
})

// ── AI client, against a local stand-in for OpenRouter ───────────────────────

test('chatJson returns the JSON, names a cut-off answer, and never retries', async (t) => {
  let reply, calls = 0
  const server = createServer((req, res) => {
    calls++
    req.resume()
    res.writeHead(reply.status ?? 200, { 'Content-Type': 'application/json' }).end(JSON.stringify(reply.body))
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  t.after(() => { server.closeAllConnections(); server.close() })
  process.env.OPENROUTER_BASE_URL = `http://127.0.0.1:${server.address().port}`
  process.env.OPENROUTER_API_KEY = 'test'
  // ?local: a fresh copy, as the base URL is read on load and the other imports already loaded it
  const { chatJson } = await import('../src/services/aiClient.js?local')
  const answer = (content, finish_reason) => ({ body: {
    choices: [{ message: { content }, finish_reason }],
    usage: { completion_tokens: 3700, completion_tokens_details: { reasoning_tokens: 3600 } },
  } })

  reply = answer('{"a":1}', 'stop')
  assert.deepEqual(await chatJson({ system: 's', user: 'u' }), { a: 1 })
  for (const content of ['{"a":{"b":1},"c', '']) {
    reply = answer(content, 'length')
    await assert.rejects(chatJson({ system: 's', user: 'u' }), /cut off at max_tokens \(3700 used, 3600 on reasoning\)/)
  }
  calls = 0
  reply = { status: 500, body: {} }
  await assert.rejects(chatJson({ system: 's', user: 'u' }))
  assert.equal(calls, 1)
})
