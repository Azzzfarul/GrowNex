// Prompt builders, output validation, and deterministic fallbacks for the AI
// analytics summary and automation planner. Model output is always treated as a
// suggestion: validateSummary / validatePlan clip and clamp it, and fallbackPlan
// produces a usable plan with no model at all.

import { sensorsOf } from './modules.js'

// ── small helpers ────────────────────────────────────────────────────────────

function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)) }

function num(v) { return typeof v === 'number' && isFinite(v) ? v : null }

function str(v, max) {
  if (typeof v !== 'string') return null
  const s = v.trim()
  return s ? s.slice(0, max) : null
}

function avg(arr) {
  const v = arr.filter(x => x != null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

const LIGHT_RE = /^([01]\d|2[0-3]):[0-5]\d\s*[–-]\s*([01]\d|2[0-3]):[0-5]\d$/
const FERT_RE  = /^(MON|TUE|WED|THU|FRI|SAT|SUN) ([01]\d|2[0-3]):[0-5]\d$/
// Watering: "07:00" every day, or "MON 07:00" on that weekday only
const WATER_RE = /^((MON|TUE|WED|THU|FRI|SAT|SUN) )?([01]\d|2[0-3]):[0-5]\d$/

function lightScheduleFor(condition) {
  switch (condition) {
    case 'high':   return '06:00–20:00'
    case 'medium': return '07:00–18:00'
    case 'low':    return '08:00–16:00'
    default:       return null
  }
}

// Schedule lists, cleaned the same way the apps' upsertSchedule does (web lib/schedules.js,
// mobile utils/schedules.dart): "7:00" → "07:00", "8:00 - 18:00" → "08:00–18:00", "mon 6:00" → "MON 06:00".
const canonical = s => s.trim().toUpperCase()
  .replace(/\s*[–-]\s*/, '–').replace(/\s+/, ' ').replace(/(^|\D)(\d):/g, '$10$2:')
const minutes = hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m }
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
// Minute of the day ("07:00", or a light window's start) or of the week ("MON 06:00")
const startOf = v => (/^[A-Z]/.test(v) ? DAYS.indexOf(v.slice(0, 3)) * 1440 + minutes(v.slice(4)) : minutes(v.slice(0, 5)))
const lightRanges = w => {
  const [s, e] = w.split('–').map(minutes)
  return s < e ? [[s, e]] : [[s, 1440], [0, e]]
}
// Touching counts: one window's "off" and the next one's "on" in the same minute fire in no set order.
const windowsClash = (a, b) => lightRanges(a).some(([s1, e1]) => lightRanges(b).some(([s2, e2]) => s1 <= e2 && s2 <= e1))
const SCHEDULE = {
  water: { re: WATER_RE, max: 7 },
  light: { re: LIGHT_RE, max: 2 },
  fert:  { re: FERT_RE,  max: 3 },
}
// Minutes between two pump runs. Two weekday entries are compared across the week; an every-day
// entry also runs on each weekday, so against it only the time of day counts.
const weekday = v => /^[A-Z]/.test(v)
function runGap(a, b) {
  const week = weekday(a) && weekday(b), period = week ? 10080 : 1440
  const d = Math.abs(week ? startOf(a) - startOf(b) : minutes(a.slice(-5)) - minutes(b.slice(-5)))
  return Math.min(d, period - d)
}

// Keeps the valid entries of a model-suggested list (or single string), sorted, dropping duplicates,
// light windows that are empty or clash with an earlier one, and pump runs that would overlap or
// touch (no more than durationS apart, so they never chain toward the firmware's pump limit).
export function cleanSchedule(v, kind, durationS = 0, allowed = () => true) {
  const { re, max } = SCHEDULE[kind]
  const kept = []
  for (const x of [].concat(v ?? [])) {
    if (kept.length === max) break
    if (typeof x !== 'string') continue
    const e = canonical(x)
    if (!re.test(e) || !allowed(e) || kept.includes(e)) continue   // before spacing/cap: a dropped time takes no slot
    if (kind === 'light'
      ? e.slice(0, 5) === e.slice(6) || kept.some(w => windowsClash(w, e))   // on = off, or clashes
      : kept.some(k => runGap(k, e) * 60 <= durationS)) continue
    kept.push(e)
  }
  return kept.sort((a, b) => startOf(a) - startOf(b))
}

const LIGHT_HOURS = { low: 8, medium: 11, high: 14 }   // lightScheduleFor's window lengths

// Plant-care rules the plan must follow, whatever the model says:
// cacti/succulents (every plant prefers ≤ 40 % moisture) get no scheduled watering, only the threshold
const droughtTolerant = plants =>
  plants.length > 0 && plants.every(p => p.preferredMoistureMax != null && p.preferredMoistureMax <= 40)
// no watering at night (wet leaves overnight invite fungus), nor in the midday sun outdoors
function goodWateringTime(t, zoneType) {
  const m = minutes(t.slice(-5))   // the time of day, also of a "MON 07:00" entry
  if (m >= 20 * 60 || m < 5 * 60) return false
  return !(zoneType === 'outdoor' && m >= 10 * 60 && m < 16 * 60)
}
// total lit hours of a set of windows
const litHours = windows => windows.flatMap(lightRanges).reduce((h, [s, e]) => h + (e - s) / 60, 0)

function dominantLightCondition(plants) {
  const counts = {}
  for (const p of plants) {
    const c = p.preferredLightCondition
    if (c) counts[c] = (counts[c] || 0) + 1
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'medium'
}

// ── analytics summary ───────────────────────────────────────────────────────

// Bump when the summary prompt or its output shape changes, so the aiCache entries are regenerated.
export const SUMMARY_V = 4

// automation: { current: automationConfig|null, hasLight, hasFert, hasWater, sensors, zoneType }
export function buildSummaryMessages(input) {
  const system = [
    'You are a plant-care assistant for an IoT grow system.',
    "You receive time-bucketed sensor trends for one grow zone, the plants' preferred ranges and the",
    "zone's current automation settings. Be detailed but brief: every statement gives the numbers behind it.",
    'Return STRICT JSON only (no markdown, no prose) matching exactly:',
    '{',
    '  "overview": string,     // 2-3 sentences, <=380 chars: the overall situation and the most important problem',
    '  "temperature": string,  // <=200 chars: what the graph shows, with the average, low/high and when it left the preferred range',
    '  "humidity": string,     // <=200 chars, same',
    '  "light": string,        // <=200 chars; if the light series is flat or empty say "Light sensor data isn\'t available yet."',
    '  "moisture": string,     // <=200 chars, same',
    '  "advice": [ {           // 0-4 items, most serious first; only real problems or clear improvements',
    '    "severity": "info"|"warn"|"critical",',
    '    "problem": string,    // <=120 chars, the problem in plain words',
    '    "detail": string,     // <=240 chars, why: the readings and the preferred range',
    '    "steps": string[],    // 0-3 exact things the grower should do (<=160 chars each), with numbers and times',
    '    "fix": object|null    // automation settings that would fix it, or null (see below)',
    '  } ]',
    '}',
    'A "fix" may only change these automation fields, and only when the zone can do it:',
    '  autoWateringEnabled (boolean), wateringThreshold (soil moisture %, irrigation fires below it),',
    '  wateringSchedule ("HH:MM" every day, or "DDD HH:MM" on that weekday only), wateringDuration (seconds, 60-900)',
    '    -- the schedule and duration only if hasIrrigationModule; without it the threshold only reminds the grower to water by hand,',
    '  autoLightingEnabled, lightingSchedule ("HH:MM–HH:MM" list)    -- only if hasLightingModule,',
    '  autoFertilizingEnabled, fertilizingSchedule ("DDD HH:MM" list), fertilizingDuration (seconds, 60-900) -- only if hasFertilizerModule.',
    'Include only the fields you change; a list replaces the current list, so repeat the times to keep.',
    'Soil moisture problems are usually fixable (threshold, watering times, duration); light only with a lighting',
    'module. Temperature and humidity have no actuator: set "fix" to null and give exact steps instead',
    '(e.g. "Move the zone out of direct sun between 12:00 and 15:00"). When "fix" is set, "steps" may be empty.',
    "Never water between 20:00 and 05:00. Base every statement on the numbers provided; never invent readings.",
    'A sensor that is not fitted (automation.sensorsFitted false) has no data: write "Not measured in this zone." for its',
    'metric (temperature and humidity share the climate sensor) and give no advice about it.',
    'Use plain language a hobby grower understands.',
  ].join('\n')

  const a = input.automation ?? {}
  const user = JSON.stringify({
    zoneName: input.zoneName ?? null,
    zoneType: a.zoneType ?? null,
    timeRange: input.timeRange,          // 'today' = hourly buckets, '7days' = daily buckets
    labels: input.labels ?? [],
    series: input.series,                // { temperature:[], humidity:[], light:[], moisture:[] }
    preferredRanges: input.prefs ?? null,
    latest: input.latest ?? null,        // { temp, humid, light, moisture }
    plants: input.plants ?? [],
    automation: {
      hasLightingModule: !!a.hasLight,
      hasFertilizerModule: !!a.hasFert,
      hasIrrigationModule: a.hasWater !== false,
      sensorsFitted: a.sensors ?? sensorsOf({}),
      current: a.current ? pickFixFields(a.current) : null,
    },
    ruleBasedDraft: input.ruleResults ?? null,  // our deterministic text — refine it, don't just echo
  })

  return { system, user }
}

// The automation fields an analytics "fix" may change (a subset of the automationConfig doc).
export const FIX_FIELDS = [
  'autoWateringEnabled', 'wateringThreshold', 'wateringSchedule', 'wateringDuration',
  'autoLightingEnabled', 'lightingSchedule',
  'autoFertilizingEnabled', 'fertilizingSchedule', 'fertilizingDuration',
]
const SCHEDULE_FIELDS = ['wateringSchedule', 'lightingSchedule', 'fertilizingSchedule']
// The config's values in the plan's form: lists for schedules (older configs hold one string), null for unset.
export function pickFixFields(cfg) {
  return Object.fromEntries(FIX_FIELDS.map(f => [f,
    SCHEDULE_FIELDS.includes(f) ? (Array.isArray(cfg?.[f]) ? cfg[f] : cfg?.[f] ? [cfg[f]] : []) : f.startsWith('auto') ? !!cfg?.[f] : cfg?.[f] ?? null]))
}

// What an automation needs stored before switching it on does anything.
const COMPANION = {
  autoWateringEnabled: 'wateringThreshold',
  autoLightingEnabled: 'lightingSchedule',
  autoFertilizingEnabled: 'fertilizingSchedule',
}
const empty = v => v == null || (Array.isArray(v) && !v.length)

// Checks a model-proposed fix against the same rules as an automation plan (validatePlan), applied to
// the current config with the fix merged in. Returns the fields to write, or null when nothing would
// change: the proposed fields that end up different from the current config, plus what the fix makes
// necessary, so the saved config is the validated one:
// - corrections the fix causes elsewhere (a longer duration drops a watering time that now overlaps),
//   found by comparing with the plan for the current config alone;
// - the setting an automation it switches on needs (auto lighting with no light schedule stored).
// ctx: { current, hasLight, hasFert, plants, zoneType }
export function validateFix(fix, { current, ...ctx }) {
  if (!fix || typeof fix !== 'object' || Array.isArray(fix)) return null
  const proposed = FIX_FIELDS.filter(f => f in fix)
  if (!proposed.length) return null
  const cur = pickFixFields(current)
  const { plan } = validatePlan({ plan: { ...cur, ...Object.fromEntries(proposed.map(f => [f, fix[f]])) } }, ctx)
  const { plan: base } = validatePlan({ plan: cur }, ctx)
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const changes = {}
  for (const f of FIX_FIELDS) {
    if (same(plan[f], cur[f])) continue
    if (proposed.includes(f) || !same(plan[f], base[f])) changes[f] = plan[f]
  }
  for (const [flag, need] of Object.entries(COMPANION)) {
    if (changes[flag] === true && empty(cur[need]) && !empty(plan[need])) changes[need] = plan[need]
  }
  return Object.keys(changes).length ? changes : null
}

// ctx (for fixes): { current, hasLight, hasFert, hasWater, sensors, plants, zoneType }; without it every fix is dropped.
export function validateSummary(obj, ctx = null) {
  const summaries = {
    overview:    str(obj?.overview, 400),
    temperature: str(obj?.temperature, 240),
    humidity:    str(obj?.humidity, 240),
    light:       str(obj?.light, 240),
    moisture:    str(obj?.moisture, 240),
  }
  for (const k of Object.keys(summaries)) {
    if (!summaries[k]) throw new Error(`AI summary missing field: ${k}`)
  }
  const advice = Array.isArray(obj?.advice)
    ? obj.advice
        .slice(0, 4)
        .map(a => ({
          severity: ['info', 'warn', 'critical'].includes(a?.severity) ? a.severity : 'info',
          problem: str(a?.problem ?? a?.text, 160),
          detail: str(a?.detail, 300),
          steps: (Array.isArray(a?.steps) ? a.steps : []).map(s => str(s, 200)).filter(Boolean).slice(0, 3),
          fix: ctx ? validateFix(a?.fix, ctx) : null,
        }))
        .filter(a => a.problem)
    : []
  return { summaries, advice }
}

// ── automation plan ─────────────────────────────────────────────────────────

export function buildPlanMessages({ plants, device, latest, current, zoneType }) {
  const system = [
    'You are a plant-care automation planner for an IoT grow system.',
    'Given the plants in one zone, their preferred ranges, the latest readings and the current',
    'automation config, propose a sensible automation plan. Return STRICT JSON only:',
    '{',
    '  "plan": {',
    '    "autoWateringEnabled": boolean,',
    '    "wateringThreshold": number|null,    // soil moisture %, fire irrigation below this',
    '    "wateringSchedule": string[],        // top-up times: "HH:MM" every day, or "DDD HH:MM" (e.g. "MON 07:00") on that weekday only; 0-7 entries',
    '    "wateringDuration": number|null,     // seconds, 60-900',
    '    "autoLightingEnabled": boolean,      // false if the zone has no lighting module',
    '    "lightingSchedule": string[],        // daily on–off windows "HH:MM–HH:MM", usually 1, at most 2',
    '    "autoFertilizingEnabled": boolean,   // false if the zone has no fertilizer module',
    '    "fertilizingSchedule": string[],     // weekly times "DDD HH:MM" e.g. "MON 06:00", 0-3 entries',
    '    "fertilizingDuration": number|null   // seconds, 60-900',
    '  },',
    '  "rationale": [ { "field": string, "text": string } ]  // one short reason (<=180 chars) per field you set, at most 6',
    '}',
    "Set the watering threshold a few points below the plants' lowest preferred minimum moisture.",
    'Without an irrigation module (hasIrrigationModule false) leave wateringSchedule empty: the threshold then only',
    'reminds the grower to water by hand. Without a soil moisture sensor (sensorsFitted.moisture false) the threshold',
    'does nothing, so water on a schedule only.',
    'Only enable lighting or fertilizing when the matching module is present.',
    "All times are 24-hour, in the grower's local time.",
    'Watering: the threshold already handles dry soil, so scheduled times are top-ups. Use one early-morning',
    'time (05:00-08:00); add a late-afternoon one (16:00-18:00) only for thirsty plants (high preferred',
    'moisture) or hot, dry readings. Never water between 20:00 and 05:00, and in outdoor zones not between',
    '10:00 and 16:00. Space times at least 4 hours apart. For drought-tolerant plants (every preferred',
    'moisture max 40 or less, e.g. cacti and succulents) leave wateringSchedule empty: the threshold waters them;',
    'with no soil moisture sensor give them one weekly entry instead, e.g. ["SUN 07:00"].',
    'Plants that want water only every few days (moderate preferred moisture) get weekday entries instead of an',
    'every-day time, e.g. ["MON 07:00", "THU 07:00"]; keep the current entries when they already suit the plants.',
    'Lighting: the grow light supplements daylight. Use one window lasting targetLightHours (8 h for low,',
    '11 h for medium, 14 h for high light). Start it in the morning and end it by 22:00. Windows must not',
    'overlap or touch.',
    'Fertilizing: once a week (one entry) is typical; twice a week at most for heavy feeders, on different',
    'days, early in the morning.',
    'The plan replaces the current times, so keep the current ones that already suit the plants.',
  ].join('\n')

  const user = JSON.stringify({
    plants: plants.map(p => ({
      name: p.plantName ?? p.name ?? null,
      species: p.species ?? null,
      preferredMoisture: [p.preferredMoistureMin ?? null, p.preferredMoistureMax ?? null],
      preferredHumidity: [p.preferredHumidityMin ?? null, p.preferredHumidityMax ?? null],
      preferredTemperature: [p.preferredTemperatureMin ?? null, p.preferredTemperatureMax ?? null],
      preferredLight: p.preferredLightCondition ?? null,
    })),
    zoneType: zoneType ?? null,
    targetLightHours: LIGHT_HOURS[dominantLightCondition(plants)] ?? 11,
    hasLightingModule: !!device.hasLightingModule,
    hasFertilizerModule: !!device.hasFertilizerModule,
    hasIrrigationModule: device.hasIrrigationModule !== false,
    sensorsFitted: device.sensors ?? sensorsOf({}),
    latest: latest ?? null,
    currentConfig: current ?? null,
  })

  return { system, user }
}

// Deterministic plan — always valid. Used when AI is disabled or its output fails validation.
// hasWater / sensors (sensorsOf) default to a board with everything fitted.
export function fallbackPlan(plants, { hasLight, hasFert, hasWater = true, sensors = sensorsOf({}) }) {
  const mins = plants.map(p => p.preferredMoistureMin).filter(v => v != null)
  const threshold = mins.length ? clamp(Math.round(avg(mins) - 5), 15, 75) : 35
  const thirsty = mins.length > 0 && avg(mins) >= 60   // e.g. ferns, basil: add an afternoon top-up
  // Drought-tolerant plants are watered by the threshold; with no probe to see dry soil, once a week.
  const wateringSchedule = !hasWater ? []
    : droughtTolerant(plants) ? (sensors.moisture ? [] : ['SUN 07:00'])
    : thirsty ? ['07:00', '17:00'] : ['07:00']
  return {
    autoWateringEnabled: sensors.moisture || wateringSchedule.length > 0,
    wateringThreshold: threshold,
    wateringSchedule,
    wateringDuration: 300,
    autoLightingEnabled: hasLight,
    lightingSchedule: hasLight ? [lightScheduleFor(dominantLightCondition(plants)) || '07:00–18:00'] : [],
    autoFertilizingEnabled: hasFert,
    fertilizingSchedule: hasFert ? ['MON 06:00'] : [],
    fertilizingDuration: hasFert ? 600 : null,
  }
}

// Sanitizes model output into a safe plan. The bounds here win over anything the model says.
export function validatePlan(obj, { hasLight, hasFert, hasWater = true, sensors = sensorsOf({}), plants, zoneType }) {
  const p = obj?.plan
  if (!p || typeof p !== 'object') throw new Error('AI plan missing "plan" object')

  const mins = plants.map(x => x.preferredMoistureMin).filter(v => v != null)
  const maxs = plants.map(x => x.preferredMoistureMax).filter(v => v != null)
  const loBound = mins.length ? Math.round(avg(mins) - 10) : 15
  const hiBound = maxs.length ? Math.round(avg(maxs) - 3)  : 75

  let wateringThreshold = num(p.wateringThreshold)
  if (wateringThreshold != null) {
    wateringThreshold = clamp(Math.round(wateringThreshold), Math.max(15, loBound), Math.max(16, Math.min(75, hiBound)))
  }

  let wateringDuration = num(p.wateringDuration)
  wateringDuration = wateringDuration != null ? clamp(Math.round(wateringDuration), 60, 900) : 300

  let fertilizingDuration = num(p.fertilizingDuration)
  fertilizingDuration = fertilizingDuration != null ? clamp(Math.round(fertilizingDuration), 60, 900) : null

  // Lists (a single string is accepted too); safe defaults when a module exists but nothing valid came back.
  // No pump: nothing to schedule. Drought-tolerant plants: the threshold waters them when a probe can see
  // the soil; with no probe, once a week (the model's first weekday entry, else fallbackPlan's SUN 07:00).
  const dry = droughtTolerant(plants)
  let wateringSchedule = !hasWater || (dry && sensors.moisture) ? []
    : cleanSchedule(p.wateringSchedule, 'water', wateringDuration, t => goodWateringTime(t, zoneType))
  if (hasWater && dry && !sensors.moisture) wateringSchedule = [wateringSchedule.find(v => /^[A-Z]{3} /.test(v)) ?? 'SUN 07:00']
  // A light plan far from the plants' needs (more than 2 h off) falls back to the standard window.
  const condition = dominantLightCondition(plants)
  let lightingSchedule = cleanSchedule(p.lightingSchedule, 'light')
  if (Math.abs(litHours(lightingSchedule) - (LIGHT_HOURS[condition] ?? 11)) > 2) lightingSchedule = []
  if (hasLight && !lightingSchedule.length) lightingSchedule = [lightScheduleFor(condition) || '07:00–18:00']
  let fertilizingSchedule = cleanSchedule(p.fertilizingSchedule, 'fert', fertilizingDuration ?? 600)
  if (hasFert && !fertilizingSchedule.length) fertilizingSchedule = ['MON 06:00']

  // Watering runs on the threshold (or, with no pump, reminds by it), or with no probe on the schedule alone.
  const autoWateringEnabled     = !!p.autoWateringEnabled &&
    (sensors.moisture ? wateringThreshold != null : wateringSchedule.length > 0)
  const autoLightingEnabled     = !!p.autoLightingEnabled && hasLight && lightingSchedule.length > 0
  const autoFertilizingEnabled  = !!p.autoFertilizingEnabled && hasFert && fertilizingSchedule.length > 0

  const plan = {
    autoWateringEnabled,
    wateringThreshold,
    wateringSchedule,
    wateringDuration,
    autoLightingEnabled,
    lightingSchedule: hasLight ? lightingSchedule : [],
    autoFertilizingEnabled,
    fertilizingSchedule: hasFert ? fertilizingSchedule : [],
    fertilizingDuration: hasFert ? (fertilizingDuration ?? 600) : null,
  }

  const rationale = Array.isArray(obj?.rationale)
    ? obj.rationale
        .slice(0, 6)
        .map(r => ({ field: str(r?.field, 40) || 'general', text: str(r?.text, 200) }))
        .filter(r => r.text)
    : []

  return { plan, rationale }
}
