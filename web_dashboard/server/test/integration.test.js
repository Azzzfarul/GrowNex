// End-to-end test of the real server (REST API + MQTT bridge + nightly job) against the
// Firebase emulators and an in-process MQTT broker. Never touches the live project or devices.
//   npm run test:integration      (needs Java for the emulators; takes ~2-3 minutes)
import { describe, test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { Aedes } from 'aedes'
import mqtt from 'mqtt'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore'
import { getAuth } from 'firebase-admin/auth'
import { getStorage } from 'firebase-admin/storage'

const PROJECT = 'demo-grownex'           // "demo-" projects can only ever reach emulators
const BUCKET  = `${PROJECT}.appspot.com`
const EMULATED = !!(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST &&
  process.env.FIREBASE_STORAGE_EMULATOR_HOST)
const SERVER_DIR = fileURLToPath(new URL('..', import.meta.url))
const API_PORT = 5055
const BROKER_PORT = 18830

const sleep = ms => new Promise(r => setTimeout(r, ms))
async function waitFor(fn, msg, timeout = 10000) {
  const end = Date.now() + timeout
  let last
  while (Date.now() < end) {
    try { const v = await fn(); if (v) return v } catch (e) { last = e }
    await sleep(100)
  }
  throw new Error(`timed out waiting for: ${msg}${last ? ` (${last.message})` : ''}`)
}

describe('server against emulators', { skip: !EMULATED && 'run via npm run test:integration' }, () => {
  let db, auth, bucket, broker, brokerServer, device, server
  let logs = []
  const commands = []   // { deviceId, state, at }
  const users = {}      // name → { uid, token }
  const ids = {}

  const startServer = async () => {
    logs = []
    server = spawn(process.execPath, ['src/index.js'], {
      cwd: SERVER_DIR,
      env: {
        ...process.env,
        PORT: String(API_PORT),
        FIREBASE_PROJECT_ID: PROJECT, FIREBASE_STORAGE_BUCKET: BUCKET,
        FIREBASE_CLIENT_EMAIL: '', FIREBASE_PRIVATE_KEY: '',
        MQTT_BROKER_HOST: '127.0.0.1', MQTT_BROKER_PORT: String(BROKER_PORT), MQTT_USER: '', MQTT_PASS: '',
        OPENROUTER_API_KEY: '',             // AI routes must use their fallbacks
        PLANTNET_API_KEY: '',               // never spend the real Pl@ntNet quota
        DAILY_SUMMARY_CRON: '0 0 1 1 *',     // the test runs the nightly job itself
      },
    })
    server.stdout.on('data', d => logs.push(...d.toString().split('\n')))
    server.stderr.on('data', d => logs.push(...d.toString().split('\n')))
    await waitFor(() => fetch(`http://127.0.0.1:${API_PORT}/api/health`).then(r => r.ok), 'server health', 20000)
    await waitForLog(/connected to 127\.0\.0\.1/)
    await waitForLog(/device actuator cache initialized/)
  }
  const stopServer = async () => {
    if (!server || server.exitCode != null) return
    const exited = new Promise(r => server.once('exit', r))
    server.kill('SIGTERM')
    await exited
  }
  const waitForLog = (re, timeout) => waitFor(() => logs.some(l => re.test(l)), `log ${re}`, timeout)

  const api = (path, { token, method = 'GET', body } = {}) =>
    fetch(`http://127.0.0.1:${API_PORT}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })

  const signUp = async (name) => {
    const res = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `${name}@test.local`, password: 'secret123', returnSecureToken: true }),
    })
    const j = await res.json()
    users[name] = { uid: j.localId, token: j.idToken }
  }
  // A fresh token: picks up custom-claim changes (admin) and replaces a revoked one.
  const signIn = async (name) => {
    const res = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `${name}@test.local`, password: 'secret123', returnSecureToken: true }),
    })
    const j = await res.json()
    users[name].token = j.idToken
  }
  // Runs a server script (seed.js, make-admin.js) against the emulators; resolves its output.
  const runScript = (file, ...args) => new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [file, ...args], { cwd: SERVER_DIR,
      env: { ...process.env, FIREBASE_PROJECT_ID: PROJECT, FIREBASE_STORAGE_BUCKET: BUCKET } })
    let out = ''
    p.stdout.on('data', d => { out += d }); p.stderr.on('data', d => { out += d })
    p.on('exit', code => code === 0 ? resolve(out) : reject(new Error(out)))
  })

  const publish = (topic, payload, opts = {}) =>
    device.publishAsync(topic, Buffer.isBuffer(payload) || typeof payload === 'string' ? payload : JSON.stringify(payload), opts)
  const sensors = (deviceId, values) => publish(`grownex/${deviceId}/sensors`, { deviceId, ...values })
  const commandsFor = (deviceId, since = 0) => commands.filter(c => c.deviceId === deviceId && c.at >= since)
  const docData = async (path) => (await db.doc(path).get()).data()
  // This UTC hour's entry in a zone's daily stats doc (statsDaily/{YYYY-MM-DD}.hours.{HH})
  const statsNow = async (zoneId) => {
    const iso = new Date().toISOString()
    return (await docData(`zones/${zoneId}/statsDaily/${iso.slice(0, 10)}`))?.hours?.[iso.slice(11, 13)]
  }
  const notifs = async (uid, type) =>
    (await db.collection('notifications').where('userId', '==', uid).get()).docs
      .map(d => d.data()).filter(n => !type || n.type === type)

  // Firestore/Storage REST calls as a signed-in user, so the security rules apply. Resolve the HTTP status.
  // GET on a collection path is an unfiltered list.
  const FS = () => `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${PROJECT}/databases/(default)/documents`
  const as = (who, path, { method = 'GET', fields } = {}) => {
    const mask = method === 'PATCH' ? '?' + Object.keys(fields).map(f => `updateMask.fieldPaths=${f}`).join('&') : ''
    return fetch(`${FS()}/${path}${mask}`, {
      method,
      headers: { Authorization: `Bearer ${users[who].token}`, 'Content-Type': 'application/json' },
      body: fields ? JSON.stringify({ fields }) : undefined,
    }).then(r => r.status)
  }
  const str = v => ({ stringValue: v }), bool = v => ({ booleanValue: v })
  const arr = (...v) => ({ arrayValue: { values: v.map(str) } })
  const upload = (who, path, { type = 'image/jpeg', body = Buffer.from('jpg') } = {}) => fetch(`http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}/v0/b/${BUCKET}/o?name=${encodeURIComponent(path)}`, {
    method: 'POST', headers: { Authorization: `Firebase ${users[who].token}`, 'Content-Type': type }, body,
  }).then(r => r.status)

  before(async () => {
    initializeApp({ projectId: PROJECT, storageBucket: BUCKET })
    db = getFirestore(); auth = getAuth(); bucket = getStorage().bucket()

    broker = await Aedes.createBroker()
    brokerServer = createServer(broker.handle)
    await new Promise(r => brokerServer.listen(BROKER_PORT, '127.0.0.1', r))

    // A fake device fleet on the same broker; it also records every command the bridge sends.
    device = await mqtt.connectAsync(`mqtt://127.0.0.1:${BROKER_PORT}`, { clientId: 'test-devices' })
    await device.subscribeAsync('grownex/+/actuators/command')
    device.on('message', (topic, buf) => {
      commands.push({ deviceId: topic.split('/')[1], state: JSON.parse(buf.toString()), at: Date.now() })
    })

    await startServer()
    await signUp('alice')
    await signUp('bob')
    await signUp('carol')
    await signUp('dana')   // made admin by the make-admin.js test, then used as the admin
    await signUp('erin')
    await signUp('gina')   // a customer for the admin tests (carol's account is deleted by the sharing test)
  })

  after(async () => {
    await stopServer()
    await device?.endAsync()
    await new Promise(r => broker ? broker.close(r) : r())
    brokerServer?.close()
  })

  test('health is public; every other route needs a valid token', async () => {
    assert.deepEqual(await (await api('/api/health')).json(), { status: 'ok' })
    assert.equal((await api('/api/zones')).status, 401)
    assert.equal((await api('/api/zones', { token: 'garbage' })).status, 401)
  })

  test('register creates the user profile doc', async () => {
    const res = await api('/api/auth/register', { token: users.alice.token, method: 'POST', body: { username: 'alice', email: 'alice@test.local' } })
    assert.equal(res.status, 201)
    assert.equal((await docData(`users/${users.alice.uid}`)).username, 'alice')
  })

  test('first MQTT message auto-creates an unclaimed device of the right type', async () => {
    for (const id of ['ESP32-T1', 'ESP32CAM-T1', 'ESP32-T2', 'ESP32-LONER'])
      await publish(`grownex/${id}/status`, 'online', { retain: true })
    const sensor = await waitFor(() => docData('devices/ESP32-T1'), 'ESP32-T1 created')
    assert.equal(sensor.userId, '')
    assert.equal(sensor.deviceType, 'indoor')
    assert.equal(sensor.status, 'online')
    const cam = await waitFor(() => docData('devices/ESP32CAM-T1'), 'camera created')
    assert.equal(cam.deviceType, 'camera')
    assert.equal(cam.totalSlots, undefined)
    await waitFor(() => docData('devices/ESP32-LONER'), 'loner created')
  })

  test('a burst of first messages registers a device once and never undoes a claim', async () => {
    const id = 'ESP32-BURST'
    await Promise.all([
      publish(`grownex/${id}/status`, 'online', { retain: true }),
      publish(`grownex/${id}/actuators/state`, { deviceId: id, irrigationState: false, fertilizerState: false, lightState: false }),
      sensors(id, { temperature: 20, humidity: 50, lightLevel: 0, soilMoisture: 50 }),
      sensors(id, { temperature: 20, humidity: 50, lightLevel: 0, soilMoisture: 50 }),
    ])
    await waitFor(() => docData(`devices/${id}`), 'burst device created')
    await db.doc(`devices/${id}`).update({ userId: users.bob.uid })  // claimed right away
    await sleep(1500)
    assert.equal(logs.filter(l => l.includes(`new device registered: ${id}`)).length, 1)
    assert.equal((await docData(`devices/${id}`)).userId, users.bob.uid, 'claim survived')
  })

  test('a claimed, assigned device writes readings, hourly stats and zone status', async () => {
    const uid = users.alice.uid
    // What the web client does on claim + assign + add plants
    const zoneRef = db.collection('zones').doc()
    ids.zoneA = zoneRef.id
    await zoneRef.set({ userId: uid, zoneName: 'Herbs', zoneType: 'indoor', deviceId: 'ESP32-T1',
      cameraDeviceId: 'ESP32CAM-T1', deviceOnline: false, createdAt: FieldValue.serverTimestamp() })  // offline: left by an earlier board
    await db.doc('devices/ESP32-T1').update({ userId: uid, assignedZoneId: ids.zoneA })
    await db.doc('devices/ESP32CAM-T1').update({ userId: uid, assignedZoneId: ids.zoneA })
    const basil = await db.collection('plants').add({ zoneId: ids.zoneA, plantName: 'Basil',
      preferredMoistureMin: 45, preferredMoistureMax: 70, preferredTemperatureMin: 20, preferredTemperatureMax: 30,
      preferredHumidityMin: 40, preferredHumidityMax: 80 })
    ids.basil = basil.id
    await db.collection('plants').add({ zoneId: ids.zoneA, plantName: 'Mint',
      preferredMoistureMin: 55, preferredMoistureMax: 75, preferredTemperatureMin: 18, preferredTemperatureMax: 28,
      preferredHumidityMin: 50, preferredHumidityMax: 80 })
    await waitForLog(new RegExp(`recomputed alertSummary for zone ${ids.zoneA}`))

    await sensors('ESP32-T1', { temperature: 25, humidity: 60, lightLevel: 0, soilMoisture: 62 })
    const zone = await waitFor(async () => {
      const z = await docData(`zones/${ids.zoneA}`)
      return z.latestTimestamp && z
    }, 'zone latest values')
    assert.equal(zone.latestMoisture, 62)
    assert.equal(zone.latestMoisture1, undefined)
    assert.equal(zone.latestTemp, 25)
    assert.equal(zone.status, 'healthy')
    assert.equal(zone.deviceOnline, true, 'a reading marks the zone online')

    assert.equal((await db.collection(`zones/${ids.zoneA}/sensorReadings`).get()).size, 0, 'no raw per-reading docs')
    assert.equal((await statsNow(ids.zoneA)).moisture, 62)
  })

  test('a worsening zone alerts once, then the 30-minute cooldown holds', async () => {
    // FCM isn't emulated, so this push fails or hangs; the in-app notification must land regardless.
    await db.doc(`users/${users.alice.uid}`).set({ fcmTokens: ['fake-token'] }, { merge: true })
    await sensors('ESP32-T1', { temperature: 25, humidity: 60, lightLevel: 0, soilMoisture: 40 })
    const z = await waitFor(async () => {
      const d = await docData(`zones/${ids.zoneA}`)
      return d.status === 'attention' && d
    }, 'status attention')
    assert.match(z.alertSummary, /^Moisture too low \(40%/)
    await waitFor(async () => (await notifs(users.alice.uid, 'threshold')).length === 1, 'threshold notification')

    await sensors('ESP32-T1', { temperature: 35, humidity: 60, lightLevel: 0, soilMoisture: 40 })
    await waitFor(async () => (await docData(`zones/${ids.zoneA}`)).status === 'critical', 'status critical')
    await sleep(500)
    assert.equal((await notifs(users.alice.uid, 'threshold')).length, 1)
  })

  test('a failed DHT22 read keeps the worse status and the hour’s last temperature', async () => {
    const before = await docData(`zones/${ids.zoneA}`)  // critical: temperature 35 + low moisture
    const syncedAt = (await docData('devices/ESP32-T1')).lastSync.toMillis()
    await sensors('ESP32-T1', { temperature: null, humidity: null, lightLevel: 0, soilMoisture: 62 })
    await waitFor(async () => (await docData(`zones/${ids.zoneA}`)).latestMoisture === 62, 'zone updated')
    const stats = await waitFor(async () => {
      const s = await statsNow(ids.zoneA)
      return s.moisture === 62 && s
    }, 'stats updated')
    assert.equal((await docData('devices/ESP32-T1')).lastSync.toMillis(), syncedAt, 'device doc not rewritten every reading')
    assert.equal(stats.temperature, 35, 'a null reading does not blank the hour')
    const z = await docData(`zones/${ids.zoneA}`)
    assert.equal(z.latestTemp, null)
    assert.equal(before.status, 'critical')
    assert.equal(z.status, 'critical', 'moisture alone must not make the zone healthy')
    assert.match(z.alertSummary, /^No temperature or humidity reading, so the last status is kept\./)
    await sleep(500)
    assert.equal((await notifs(users.alice.uid, 'threshold')).length, 1)

    // A board still on the old 4-probe firmware keeps its old zone reading: the probes' average
    await sensors('ESP32-T1', { temperature: null, humidity: null, lightLevel: 0, soilMoisture1: 60, soilMoisture2: 10 })
    const after = await waitFor(async () => {
      const s = await statsNow(ids.zoneA)
      return s.moisture === 35 && s
    }, 'stats updated again')
    assert.equal(after.soilMoisture1, undefined)
    assert.equal(after.temperature, 35)
    assert.equal((await docData(`zones/${ids.zoneA}`)).latestMoisture, 35)
  })

  test('manual toggles publish one debounced command and ignore the device echo', async () => {
    const t0 = Date.now()
    const dev = db.doc('devices/ESP32-T1')
    await dev.update({ irrigationActive: true })
    await dev.update({ lightActive: true })
    await dev.update({ lightActive: false })
    await dev.update({ lightActive: true })
    await waitFor(() => commandsFor('ESP32-T1', t0).length, 'command published')
    await sleep(1200)
    const sent = commandsFor('ESP32-T1', t0)
    assert.equal(sent.length, 1, `rapid taps collapse into one publish (got ${sent.length})`)
    assert.deepEqual(sent[0].state, { irrigationState: true, fertilizerState: false, lightState: true })

    const t1 = Date.now()
    await publish('grownex/ESP32-T1/actuators/state', { deviceId: 'ESP32-T1', irrigationState: true, fertilizerState: false, lightState: true }, { retain: true })
    await waitFor(async () => (await docData('devices/ESP32-T1')).irrigationConfirmed === true, 'confirmed fields')
    const d = await docData('devices/ESP32-T1')
    assert.equal(d.lightConfirmed, true)
    assert.equal(d.irrigationActive, true, 'device state must not overwrite intent')
    await sleep(1200)
    assert.equal(commandsFor('ESP32-T1', t1).length, 0, 'no feedback-loop publish')

    await dev.update({ irrigationActive: false, lightActive: false })
    await waitFor(() => commandsFor('ESP32-T1', t1).some(c => !c.state.irrigationState && !c.state.lightState), 'all-off command')
  })

  test('low moisture triggers irrigation, auto-off, a notification and a cooldown', async () => {
    await db.doc(`automationConfig/${ids.zoneA}`).set({ autoWateringEnabled: true, wateringThreshold: 50, wateringDuration: 1 })
    await sleep(300)
    const t0 = Date.now()
    await sensors('ESP32-T1', { temperature: 25, humidity: 60, lightLevel: 0, soilMoisture: 40 })
    const on = await waitFor(() => commandsFor('ESP32-T1', t0).find(c => c.state.irrigationState), 'irrigation on')
    await waitFor(() => commandsFor('ESP32-T1', on.at + 1).some(c => !c.state.irrigationState), 'irrigation auto-off', 5000)
    await waitFor(async () => (await docData('devices/ESP32-T1')).irrigationActive === false, 'intent back to off')
    await waitFor(async () => (await notifs(users.alice.uid, 'actuator')).length === 1, 'actuator notification')

    const t1 = Date.now()
    await sensors('ESP32-T1', { temperature: 25, humidity: 60, lightLevel: 0, soilMoisture: 40 })
    await sleep(1500)
    assert.equal(commandsFor('ESP32-T1', t1).filter(c => c.state.irrigationState).length, 0, 'cooldown blocks re-trigger')

    await stopServer()
    await startServer()
    const t2 = Date.now()
    await sensors('ESP32-T1', { temperature: 25, humidity: 60, lightLevel: 0, soilMoisture: 40 })
    await waitForLog(/sensor write → zone/)
    await sleep(1500)
    assert.equal(commandsFor('ESP32-T1', t2).filter(c => c.state.irrigationState).length, 0, 'the cooldown survives a restart')
    await db.doc(`automationConfig/${ids.zoneA}`).set({ autoWateringEnabled: false }, { merge: true })
  })

  test('an unassigned device updates only itself', async () => {
    await sensors('ESP32-LONER', { temperature: 20, humidity: 50, lightLevel: 0, soilMoisture: 50 })
    await waitForLog(/ESP32-LONER has no assigned zone/)
  })

  test('sensor-node status mirrors onto the zone; camera status does not', async () => {
    await publish('grownex/ESP32-T1/status', 'offline', { retain: true })
    await waitFor(async () => (await docData(`zones/${ids.zoneA}`)).deviceOnline === false, 'zone offline')
    await publish('grownex/ESP32-T1/status', 'online', { retain: true })
    await waitFor(async () => (await docData(`zones/${ids.zoneA}`)).deviceOnline === true, 'zone online')
    await publish('grownex/ESP32CAM-T1/status', 'offline', { retain: true })
    await waitFor(async () => (await docData('devices/ESP32CAM-T1')).status === 'offline', 'camera offline')
    assert.equal((await docData(`zones/${ids.zoneA}`)).deviceOnline, true)
  })

  test('a quick reconnect (old session\'s "offline" will, then "online") ends online', async () => {
    const done = () => logs.filter(l => /ESP32-T1 → (online|offline)/.test(l)).length
    const before = done()
    const flips = []
    for (let i = 0; i < 5; i++) flips.push(  // repeated, so out-of-order handling shows up reliably
      publish('grownex/ESP32-T1/status', 'offline', { retain: true }),
      publish('grownex/ESP32-T1/status', 'online', { retain: true }))
    await Promise.all(flips)
    await waitFor(() => done() === before + 10, 'all status messages handled')
    assert.equal((await docData(`zones/${ids.zoneA}`)).deviceOnline, true)
    assert.equal((await docData('devices/ESP32-T1')).status, 'online')
  })

  const T1_STATE = 'grownex/ESP32-T1/actuators/state'
  const t1State = (s = {}) => ({ deviceId: 'ESP32-T1', lightState: false, fertilizerState: false, irrigationState: false, ...s })
  const warnings = async () => (await notifs(users.alice.uid, 'actuator')).filter(n => n.severity === 'warn')

  test('a pump the device stopped at its safety limit is switched off in the app, with one warning', async () => {
    const t0 = Date.now()
    await db.doc('devices/ESP32-T1').update({ irrigationActive: true })  // e.g. a manual toggle left on
    await waitFor(() => commandsFor('ESP32-T1', t0).some(c => c.state.irrigationState), 'on command')
    const before = (await warnings()).length

    const t1 = Date.now()
    await publish(T1_STATE, t1State({ irrigationTimedOut: true }), { retain: true })
    await waitFor(async () => (await docData('devices/ESP32-T1')).irrigationActive === false, 'intent switched off')
    await waitFor(() => commandsFor('ESP32-T1', t1).some(c => !c.state.irrigationState), '"off" command (releases the latch)')
    const t2 = Date.now()
    await publish(T1_STATE, t1State({ irrigationTimedOut: true }), { retain: true })  // still latched: the "off" didn't land
    await waitFor(() => commandsFor('ESP32-T1', t2).some(c => !c.state.irrigationState), '"off" re-sent to release the latch')
    await sleep(1000)
    const now = await warnings()
    assert.equal(now.length, before + 1, 'warned once')
    assert.ok(now.some(n => n.title === 'Irrigation stopped at its safety limit' && n.zoneId === ids.zoneA))
    await publish(T1_STATE, t1State(), { retain: true })  // the device took the "off"
  })

  test('the safety stop switches off the device that reported, even if its zone points elsewhere', async () => {
    await publish('grownex/ESP32-T3/status', 'online', { retain: true })
    await waitFor(async () => (await docData('devices/ESP32-T3'))?.status === 'online', 'T3 registered')
    // A stale link (zoneA's relay node is T1): the stop must not act on T1 or warn on every report
    await db.doc('devices/ESP32-T3').update({ assignedZoneId: ids.zoneA, irrigationActive: true })
    const t0 = Date.now()
    await publish('grownex/ESP32-T3/actuators/state',
      { deviceId: 'ESP32-T3', lightState: false, fertilizerState: false, irrigationState: false, irrigationTimedOut: true }, { retain: true })
    await waitFor(async () => (await docData('devices/ESP32-T3')).irrigationActive === false, "T3's intent switched off")
    await waitFor(() => commandsFor('ESP32-T3', t0).some(c => !c.state.irrigationState), 'T3 got its "off"')
    assert.equal(commandsFor('ESP32-T1', t0).length, 0, 'T1 untouched')
    await publish('grownex/ESP32-T3/actuators/state',  // the device took the "off" and released its latch
      { deviceId: 'ESP32-T3', lightState: false, fertilizerState: false, irrigationState: false }, { retain: true })
  })

  test('a manual "on" the device never confirms is switched back off, with a warning; confirmed ones stay', async () => {
    const dev = db.doc('devices/ESP32-T1')
    const before = (await warnings()).length
    // The device dropped off silently, so the app still shows it online: it confirms the light
    // (sent just before) but never gets the fertilizer.
    const t0 = Date.now()
    await dev.update({ lightActive: true, fertilizerActive: true })
    await waitFor(() => commandsFor('ESP32-T1', t0).some(c => c.state.fertilizerState), 'command sent')
    await publish(T1_STATE, t1State({ lightState: true }), { retain: true })
    await waitFor(async () => (await docData('devices/ESP32-T1')).fertilizerActive === false, 'unconfirmed "on" switched back off', 20000)
    assert.equal((await docData('devices/ESP32-T1')).lightActive, true, 'the confirmed light stays on')
    assert.deepEqual(commandsFor('ESP32-T1', t0).at(-1).state, { irrigationState: false, fertilizerState: false, lightState: true },
      'the retained command a reconnecting device gets no longer feeds')
    const now = await warnings()
    assert.equal(now.length, before + 1)
    assert.ok(now.some(n => n.title === "Fertilizer didn't turn on"))

    await dev.update({ lightActive: false })  // back in sync for the next tests
    await publish(T1_STATE, t1State(), { retain: true })
  })

  test('camera JPEGs land in Storage + the snapshots feed; junk is rejected', async () => {
    await publish('grownex/ESP32CAM-T1/camera', Buffer.from('not a jpeg'))
    await waitForLog(/rejected camera payload/)

    const jpeg = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(2048, 7), Buffer.from([0xFF, 0xD9])])
    await publish('grownex/ESP32CAM-T1/camera', jpeg)
    const snap = await waitFor(async () => {
      const s = await db.collection(`zones/${ids.zoneA}/snapshots`).get()
      return !s.empty && s.docs[0].data()
    }, 'snapshot doc')
    assert.equal(snap.source, 'camera')
    assert.equal(snap.deviceId, 'ESP32CAM-T1')
    const [exists] = await bucket.file(snap.storagePath).exists()
    assert.ok(exists, 'image stored')
    const [buf] = await bucket.file(snap.storagePath).download()
    assert.equal(buf.length, jpeg.length)
    // No AI key: the visual check is skipped and the snapshot is exactly what it was before.
    assert.equal(snap.visual, undefined)
    assert.equal((await docData(`zones/${ids.zoneA}`)).visualStatus, undefined)
  })

  test('REST routes enforce ownership and fall back without an AI key', async () => {
    const A = users.alice.token, B = users.bob.token
    const plan = await (await api('/api/ai/automation-plan', { token: A, method: 'POST', body: { zoneId: ids.zoneA } })).json()
    assert.equal(plan.source, 'fallback')
    assert.equal(plan.plan.wateringThreshold, 45)       // avg min (45+55)/2 − 5
    assert.equal(plan.plan.autoLightingEnabled, false)  // device has no light module
    assert.equal((await api('/api/ai/automation-plan', { token: B, method: 'POST', body: { zoneId: ids.zoneA } })).status, 403)
    assert.equal((await api('/api/ai/automation-plan', { token: A, method: 'POST', body: {} })).status, 400)

    const sum = await api('/api/ai/analytics-summary', { token: A, method: 'POST', body: { zoneId: ids.zoneA, timeRange: '7days', series: { temperature: [21, 22] } } })
    assert.equal((await sum.json()).source, 'fallback')
    // On load the apps only ask for a saved analysis: never a model call, never a use of the quota
    const saved = await api('/api/ai/analytics-summary', { token: A, method: 'POST', body: { zoneId: ids.zoneA, timeRange: '7days', series: { temperature: [21, 22] }, cacheOnly: true } })
    assert.equal((await saved.json()).source, 'none')
    assert.equal((await api('/api/ai/analytics-summary', { token: A, method: 'POST', body: { zoneId: ids.zoneA, timeRange: 'year' } })).status, 400)
    assert.equal((await api('/api/ai/analytics-summary', { token: B, method: 'POST', body: { zoneId: ids.zoneA, timeRange: 'today' } })).status, 403)

    assert.deepEqual(await (await api('/api/ai/plant-profile', { token: A, method: 'POST', body: { species: 'basil' } })).json(), { source: 'fallback', reason: 'disabled', profile: null })
    assert.equal((await api('/api/ai/plant-profile', { token: A, method: 'POST', body: { species: 'a' } })).status, 400)

    // Plant identification: the photo is the body; without a key it says so instead of failing
    const identify = (token, body, type = 'image/jpeg') => fetch(`http://127.0.0.1:${API_PORT}/api/ai/identify-plant`, {
      method: 'POST', headers: { 'Content-Type': type, ...(token && { Authorization: `Bearer ${token}` }) }, body,
    })
    const jpeg = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 0x10, 0x4A, 0x46, 0x49, 0x46])
    assert.equal((await identify(null, jpeg)).status, 401)
    assert.deepEqual(await (await identify(A, jpeg)).json(), { source: 'unavailable', results: [] })
    assert.equal((await identify(A, Buffer.from('not an image'))).status, 400)
    assert.equal((await identify(A, jpeg, 'image/gif')).status, 400)

    assert.deepEqual((await (await api('/api/zones', { token: A })).json()).map(z => z.id), [ids.zoneA])
    assert.deepEqual(await (await api('/api/zones', { token: B })).json(), [])
    assert.equal((await (await api(`/api/zones/${ids.zoneA}/plants`, { token: A })).json()).length, 2)
    assert.equal((await api(`/api/zones/${ids.zoneA}/plants`, { token: B })).status, 403)
    assert.deepEqual((await (await api('/api/devices', { token: A })).json()).map(d => d.id).sort(), ['ESP32-T1', 'ESP32CAM-T1'])
    assert.equal((await api('/api/devices/ESP32-T1', { token: B })).status, 403)
    assert.equal((await api('/api/devices/NOPE', { token: A })).status, 404)
    assert.equal((await (await api('/api/plants', { token: A })).json()).length, 2)
    assert.equal((await api(`/api/plants/${ids.basil}`, { token: B })).status, 403)
    assert.equal((await (await api('/api/auth/me', { token: A })).json()).username, 'alice')
  })

  test('schedules fire on the minute, and same-minute schedules do not clobber each other', { timeout: 120000 }, async () => {
    const uid = users.alice.uid
    const zoneRef = db.collection('zones').doc()
    ids.zoneS = zoneRef.id
    await zoneRef.set({ userId: uid, zoneName: 'Scheduled', zoneType: 'indoor', deviceId: 'ESP32-T2', createdAt: FieldValue.serverTimestamp() })
    await db.doc('devices/ESP32-T2').update({ userId: uid, assignedZoneId: ids.zoneS, hasLightingModule: true, hasFertilizerModule: true })

    // Next minute in server local time; skip ahead if it's too close to set up in time
    const at = new Date(Date.now() + 60000 + (new Date().getSeconds() > 50 ? 60000 : 0))
    const hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    const day = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][at.getDay()]
    const later = new Date(at.getTime() + 3 * 3600000)
    // Lists (the apps' format) plus an old single-string config for lighting; a bad entry is skipped alone
    await db.doc(`automationConfig/${ids.zoneS}`).set({
      autoWateringEnabled: true, wateringSchedule: [hm(at), hm(later), '7am'], wateringDuration: 2,
      autoLightingEnabled: true, lightingSchedule: `${hm(at)}–${hm(later)}`,
      autoFertilizingEnabled: true, fertilizingSchedule: [`${day} ${hm(at)}`], fertilizingDuration: 2,
    })
    await waitForLog(new RegExp(`5 cron job\\(s\\) scheduled for zone ${ids.zoneS}`))

    const fireAt = new Date(at); fireAt.setSeconds(0, 0)
    await waitFor(() => commandsFor('ESP32-T2').some(c => c.state.irrigationState), 'scheduled irrigation on', fireAt - Date.now() + 15000)
    await sleep(1500)  // all three jobs have run; the 2 s auto-offs haven't yet
    const dev = await docData('devices/ESP32-T2')
    assert.deepEqual(
      { irrigation: dev.irrigationActive, fertilizer: dev.fertilizerActive, light: dev.lightActive },
      { irrigation: true, fertilizer: true, light: true },
      'every same-minute schedule must stay on')
    const last = commandsFor('ESP32-T2').at(-1).state
    assert.deepEqual(last, { irrigationState: true, fertilizerState: true, lightState: true })

    // Auto-offs leave only the light on
    await waitFor(async () => {
      const d = await docData('devices/ESP32-T2')
      return !d.irrigationActive && !d.fertilizerActive && d.lightActive
    }, 'auto-offs', 6000)
    assert.deepEqual(commandsFor('ESP32-T2').at(-1).state, { irrigationState: false, fertilizerState: false, lightState: true })
    await db.doc(`automationConfig/${ids.zoneS}`).delete()
  })

  test('an auto-off that changes nothing does not swallow the next manual "off"', async () => {
    const dev = db.doc('devices/ESP32-T2')
    await db.doc(`automationConfig/${ids.zoneS}`).set({ autoWateringEnabled: true, wateringThreshold: 50, wateringDuration: 2 })
    const t0 = Date.now()
    await sensors('ESP32-T2', { temperature: 25, humidity: 60, lightLevel: 0, soilMoisture: 10 })
    await waitFor(() => commandsFor('ESP32-T2', t0).some(c => c.state.irrigationState), 'threshold watering on')
    const t1 = Date.now()
    await dev.update({ irrigationActive: false })  // the user stops it, so the auto-off then writes no change
    await waitFor(() => commandsFor('ESP32-T2', t1).filter(c => !c.state.irrigationState).length >= 2, 'manual off + auto-off', 6000)
    const t2 = Date.now()
    await dev.update({ irrigationActive: true })
    await waitFor(() => commandsFor('ESP32-T2', t2).some(c => c.state.irrigationState), 'manual on')
    await dev.update({ irrigationActive: false })
    await waitFor(() => commandsFor('ESP32-T2', t2).at(-1).state.irrigationState === false, 'manual off published', 3000)
    await db.doc(`automationConfig/${ids.zoneS}`).delete()
  })

  test('a board without a pump or some sensors: readings dropped, no pump run, a hand-watering reminder', async () => {
    const uid = users.alice.uid
    await sensors('ESP32-MOD', { temperature: 20, humidity: 50, lightLevel: 0, soilMoisture: 50 })
    await waitForLog(/ESP32-MOD has no assigned zone/)
    const zoneRef = db.collection('zones').doc()
    await zoneRef.set({ userId: uid, memberIds: [uid], zoneName: 'Orchids', zoneType: 'indoor', deviceId: 'ESP32-MOD',
      createdAt: FieldValue.serverTimestamp() })
    await db.doc('devices/ESP32-MOD').update({ userId: uid, assignedZoneId: zoneRef.id,
      hasIrrigationModule: false, hasClimateSensor: false, hasLightSensor: false })
    const orchid = await db.collection('plants').add({ zoneId: zoneRef.id, plantName: 'Orchid',
      preferredMoistureMin: 40, preferredMoistureMax: 60, preferredTemperatureMin: 20, preferredTemperatureMax: 30 })
    await waitForLog(new RegExp(`recomputed alertSummary for zone ${zoneRef.id}`))
    await db.doc(`automationConfig/${zoneRef.id}`).set({ autoWateringEnabled: true, wateringThreshold: 35, wateringDuration: 1 })
    await sleep(300)

    const t0 = Date.now()
    await sensors('ESP32-MOD', { temperature: 99, humidity: 5, lightLevel: 77, soilMoisture: 20 })
    const zone = await waitFor(async () => {
      const z = await docData(`zones/${zoneRef.id}`)
      return z.latestTimestamp && z
    }, 'zone latest values')
    assert.equal(zone.latestTemp, null, 'no climate sensor fitted: its reading is dropped')
    assert.equal(zone.latestLight, null)
    assert.equal(zone.latestMoisture, 20)
    assert.match(zone.alertSummary, /^Moisture too low/)  // the 99 °C isn't judged, nor reported missing
    const stats = await statsNow(zoneRef.id)
    assert.equal(stats.temperature, undefined)
    assert.equal(stats.lightLevel, undefined)
    assert.equal(stats.moisture, 20)

    await waitFor(async () => (await notifs(uid, 'threshold')).some(n => /water by hand/.test(n.title)), 'hand-watering reminder')
    await sleep(1000)
    assert.equal(commandsFor('ESP32-MOD', t0).filter(c => c.state.irrigationState).length, 0, 'no pump to run')
    // Out of the way of the later tests (the nightly summary counts Alice's zones).
    await Promise.all([db.doc(`automationConfig/${zoneRef.id}`).delete(), orchid.delete(), zoneRef.delete(), db.doc('devices/ESP32-MOD').delete()])
  })

  test('a board that loses its zone, or is deleted, switches everything off', async () => {
    // T2's grow light is still on from the schedule test; the app removes it from its zone
    assert.equal((await docData('devices/ESP32-T2')).lightActive, true)
    const t0 = Date.now()
    await db.doc('devices/ESP32-T2').update({ assignedZoneId: null })
    await waitFor(() => commandsFor('ESP32-T2', t0).some(c => !c.state.lightState), 'all-off command')
    assert.deepEqual(commandsFor('ESP32-T2', t0).at(-1).state, { irrigationState: false, fertilizerState: false, lightState: false })
    await waitFor(async () => (await docData('devices/ESP32-T2')).lightActive === false, 'intent reset')

    // T3 (assigned in the safety-stop test) is deleted while its light is on
    await db.doc('devices/ESP32-T3').update({ lightActive: true })
    await waitFor(() => commandsFor('ESP32-T3', t0).some(c => c.state.lightState), 'light on')
    const t1 = Date.now()
    await db.doc('devices/ESP32-T3').delete()
    await waitFor(() => commandsFor('ESP32-T3', t1).some(c => !c.state.lightState), 'all-off after delete')
    await db.doc('devices/ESP32-T2').update({ assignedZoneId: ids.zoneS })  // back, for the tests below
  })

  test('a zone never switches on a board that is not assigned back to it', async () => {
    // Zone Q points at board Q2, but Q2's own record says it has no zone (removed, re-claimed by
    // someone else, an assign half done). Dry soil reported by Q1, which is in Q, must not water Q2.
    for (const id of ['ESP32-Q1', 'ESP32-Q2']) await publish(`grownex/${id}/status`, 'online', { retain: true })
    await waitFor(async () => (await docData('devices/ESP32-Q1')) && (await docData('devices/ESP32-Q2')), 'Q1, Q2 registered')
    const zoneRef = db.collection('zones').doc()
    await zoneRef.set({ userId: users.alice.uid, zoneName: 'Stale link', deviceId: 'ESP32-Q2' })
    await db.doc('devices/ESP32-Q1').update({ userId: users.alice.uid, assignedZoneId: zoneRef.id })
    await db.doc(`automationConfig/${zoneRef.id}`).set({ autoWateringEnabled: true, wateringThreshold: 50, wateringDuration: 1 })
    const t0 = Date.now()
    await sensors('ESP32-Q1', { temperature: 25, humidity: 60, lightLevel: 0, soilMoisture: 10 })
    await waitForLog(/not switching irrigation on: ESP32-Q2 isn't assigned/)
    await sleep(500)
    assert.equal(commandsFor('ESP32-Q2', t0).filter(c => c.state.irrigationState).length, 0)
    assert.equal(!!(await docData('devices/ESP32-Q2')).irrigationActive, false)
    // The run's auto-off still fires a second later (off is always allowed). Wait for it here, or it
    // lands in a later test that counts commands (the restart test saw it as a startup publish).
    await waitFor(async () => commandsFor('ESP32-Q2', t0).length > 0, "the run's auto-off")
    assert.ok(commandsFor('ESP32-Q2', t0).every(c => !c.state.irrigationState), 'only ever off')
    await db.doc(`automationConfig/${zoneRef.id}`).delete()
  })

  test('nightly job: per-user summary, opt-out respected, retention prunes', async () => {
    const A = users.alice.uid, B = users.bob.uid
    const zB = db.collection('zones').doc()
    await zB.set({ userId: B, zoneName: 'Bob zone', status: 'healthy' })
    ids.zoneB = zB.id
    await db.doc(`users/${B}`).set({ notificationPrefs: { daily: false } })

    const old = Timestamp.fromMillis(Date.now() - 31 * 86400000)
    await db.collection('notifications').add({ userId: A, type: 'threshold', title: 'old', createdAt: old })
    await db.doc(`zones/${ids.zoneA}/statsDaily/2000-01-01`).set({ hours: { '00': { moisture: 1 } } })
    const oldPath = `zoneSnapshots/${ids.zoneA}/old.jpg`
    await bucket.file(oldPath).save(Buffer.from([0xFF, 0xD8]))
    await db.collection(`zones/${ids.zoneA}/snapshots`).doc('old').set({ storagePath: oldPath, capturedAt: Timestamp.fromMillis(Date.now() - 49 * 3600000) })

    const { runDailySummary } = await import('../src/services/dailySummary.js')
    await runDailySummary()

    const daily = await notifs(A, 'daily')
    assert.equal(daily.length, 1)
    assert.match(daily[0].message, /1 needs attention \(Herbs\)/)  // Herbs is still critical
    assert.equal((await notifs(B, 'daily')).length, 0, 'opt-out respected')
    assert.ok(!(await notifs(A)).some(n => n.title === 'old'), 'notifications > 30 days pruned')
    assert.equal((await db.doc(`zones/${ids.zoneA}/statsDaily/2000-01-01`).get()).exists, false, 'stats > 30 days pruned')
    assert.ok((await db.collection(`zones/${ids.zoneA}/statsDaily`).get()).size >= 1, 'recent stats kept')
    assert.equal((await db.doc(`zones/${ids.zoneA}/snapshots/old`).get()).exists, false)
    assert.equal((await bucket.file(oldPath).exists())[0], false)
    assert.ok((await db.collection(`zones/${ids.zoneA}/snapshots`).get()).size >= 1, 'recent snapshot kept')
  })

  test('after a restart: no commands re-sent, and the first status seen does not alert', async () => {
    const before = commands.length
    const alerts = (await notifs(users.alice.uid, 'threshold')).length
    await db.doc(`zones/${ids.zoneA}`).update({ status: 'critical' })  // the status the bridge last stored
    await stopServer()
    await startServer()
    await sleep(1000)
    assert.equal(commands.length, before, `startup publishes nothing (got ${JSON.stringify(commands.slice(before))})`)

    // A failed DHT22 read right after the restart keeps the stored status, not just the in-memory one
    await sensors('ESP32-T1', { temperature: null, humidity: null, lightLevel: 0, soilMoisture: 62 })
    await waitForLog(/sensor write → zone/)
    assert.equal((await docData(`zones/${ids.zoneA}`)).status, 'critical')

    await sensors('ESP32-T1', { temperature: 35, humidity: 60, lightLevel: 0, soilMoisture: 40 })
    await waitFor(async () => (await docData(`zones/${ids.zoneA}`)).latestTemp === 35, 'second reading')
    await sleep(500)
    assert.equal((await notifs(users.alice.uid, 'threshold')).length, alerts)
  })

  test('after a restart: a toggle made while the bridge was down is sent once', async () => {
    const light = !(await docData('devices/ESP32-T1')).lightActive
    await stopServer()
    await db.doc('devices/ESP32-T1').update({ lightActive: light })  // the app writes intent; nobody publishes it
    const t0 = Date.now()
    await startServer()
    await waitFor(() => commandsFor('ESP32-T1', t0).length, 'stale command re-sent')
    await sleep(1000)
    const sent = commandsFor('ESP32-T1', t0)
    assert.equal(sent.length, 1, `sent once (got ${sent.length})`)
    assert.equal(sent[0].state.lightState, light)
    assert.equal(commands.filter(c => c.at >= t0).length, 1, `devices already in sync get nothing (got ${JSON.stringify(commands.filter(c => c.at >= t0))})`)
  })

  test('after a restart: a board deleted while the bridge was down is switched off', async () => {
    // Its doc is gone (deleted during the outage, e.g. by the mobile account-deletion fallback),
    // but the broker still holds its last "light on"
    await publish('grownex/ESP32-GHOST/actuators/command', { irrigationState: false, fertilizerState: false, lightState: true }, { retain: true })
    await stopServer()
    const t0 = Date.now()
    await startServer()
    await waitFor(() => commandsFor('ESP32-GHOST', t0).some(c => !c.state.lightState), 'all-off for the deleted board')
    assert.ok(!(await docData('devices/ESP32-GHOST')), 'no device doc is created for it')
  })

  // Both apps talk to Firestore and Storage directly, so the security rules (web_dashboard/*.rules,
  // which the emulators load through firebase.json) are what keep one user out of another's data.
  test('plant diagnosis: owner only, JPEG only, and no AI key leaves nothing behind', async () => {
    const A = users.alice, B = users.bob
    const path = (id) => `plantDiagnoses/${A.uid}/${id}.jpg`
    const diagnose = (token, diagnosisId, plantId = ids.basil) =>
      api('/api/ai/plant-diagnosis', { token, method: 'POST', body: { plantId, diagnosisId } })
    const jpeg = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(512, 7)])

    assert.equal((await diagnose(B.token, 'diagBob0000001')).status, 403, "bob diagnosing alice's plant")
    assert.equal((await diagnose(A.token, '../etc')).status, 400, 'bad diagnosis id')
    assert.equal((await diagnose(A.token, 'diagMissing001')).status, 400, 'no uploaded image')

    await bucket.file(path('diagPng0000001')).save(Buffer.from([0x89, 0x50, 0x4E, 0x47, 1, 2, 3]))
    const png = await diagnose(A.token, 'diagPng0000001')
    assert.equal(png.status, 400)
    assert.match((await png.json()).error, /JPEG/)
    assert.equal((await bucket.file(path('diagPng0000001')).exists())[0], false, 'rejected image removed')

    await bucket.file(path('diagJpeg000001')).save(jpeg)
    assert.deepEqual(await (await diagnose(A.token, 'diagJpeg000001')).json(), { source: 'fallback', reason: 'disabled' })
    assert.equal((await bucket.file(path('diagJpeg000001')).exists())[0], false, 'unused image removed')
    assert.equal((await db.collection('plantDiagnoses').get()).size, 0, 'nothing written')

    // A taken ID is refused before its photo is touched: the photo is the saved diagnosis's
    await bucket.file(path('diagTaken00001')).save(jpeg)
    await db.doc('plantDiagnoses/diagTaken00001').set({ userId: A.uid, zoneId: ids.zoneA, plantId: ids.basil, storagePath: path('diagTaken00001') })
    assert.equal((await diagnose(A.token, 'diagTaken00001')).status, 409)
    assert.equal((await bucket.file(path('diagTaken00001')).exists())[0], true, "the saved diagnosis's photo stays")
    await db.doc('plantDiagnoses/diagTaken00001').delete()
    await bucket.file(path('diagTaken00001')).delete()
  })

  test('the daily AI counts hold under parallel requests', async () => {
    const { reserveAi, aiUsage, AI_LIMITS } = await import('../src/services/aiQuota.js')
    const day = '2026-01-01'
    const got = await Promise.all(Array.from({ length: 5 }, () => reserveAi(db, 'quotaUser', 'diagnosis', { max: 3, day })))
    assert.equal(got.filter(r => r.ok).length, 3, `3 of 5 parallel reservations (got ${JSON.stringify(got)})`)
    assert.deepEqual(got.filter(r => r.ok).map(r => r.remaining).sort(), [0, 1, 2])
    assert.deepEqual(await docData('aiQuota/quotaUser'), { day, used: { diagnosis: 3 } })
    assert.deepEqual(await reserveAi(db, 'quotaUser', 'diagnosis', { max: 3, day }), { ok: false, remaining: 0 })
    assert.equal((await reserveAi(db, 'quotaUser', 'summary', { day })).ok, true, 'each feature counts separately')
    assert.deepEqual((await aiUsage(db, 'quotaUser', day)).used, { summary: 1, plan: 0, profile: 0, identify: 0, diagnosis: 3 })
    assert.equal((await reserveAi(db, 'quotaUser', 'diagnosis', { max: 3, day: '2026-01-02' })).ok, true, 'a new day starts from 0')
    assert.deepEqual((await aiUsage(db, 'quotaUser', '2026-01-02')).used.summary, 0)
    await db.doc('aiQuota/quotaUser').delete()

    // The apps read their own counts through the API
    const usage = await (await api('/api/ai/usage', { token: users.alice.token })).json()
    assert.deepEqual(usage.limits, AI_LIMITS)
    assert.equal(typeof usage.used.summary, 'number')
    assert.equal((await api('/api/ai/usage', {})).status, 401)
  })

  test('security rules keep each user to their own data and boards', async () => {

    // Alice uses her own zone and board as before
    assert.equal(await as('alice', `zones/${ids.zoneA}`), 200)
    assert.equal(await as('alice', 'devices/ESP32-T1', { method: 'PATCH', fields: { deviceName: str('Herb node') } }), 200)
    assert.equal(await upload('alice', `zonePhotos/${ids.zoneA}.jpg`), 200)

    // Bob reaches none of it...
    assert.equal(await as('bob', `zones/${ids.zoneA}`), 403, "read alice's zone")
    assert.equal(await as('bob', `zones/${ids.zoneA}/statsDaily/x`), 403, "read alice's readings")
    assert.equal(await as('bob', `users/${users.alice.uid}`), 403, "read alice's profile")
    assert.equal(await as('bob', 'devices/ESP32-T1'), 403, "read alice's board")
    assert.equal(await as('bob', 'devices/ESP32-T1', { method: 'PATCH', fields: { irrigationActive: bool(true) } }), 403, "switch alice's pump")
    assert.equal(await as('bob', `automationConfig/${ids.zoneA}`, { method: 'PATCH', fields: { wateringSchedule: str('07:00') } }), 403, "change alice's schedule")
    assert.equal(await upload('bob', `zonePhotos/${ids.zoneA}.jpg`), 403, "replace alice's zone photo")
    const list = (who, collectionId, userId) => fetch(`${FS()}:runQuery`, {
      method: 'POST', headers: { Authorization: `Bearer ${users[who].token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId }],
        ...(userId === undefined ? {} : { where: { fieldFilter: { field: { fieldPath: 'userId' }, op: 'EQUAL', value: str(userId) } } }) } }),
    }).then(r => r.status)
    assert.equal(await list('bob', 'notifications', users.alice.uid), 403, "list alice's notifications")
    assert.equal(await list('bob', 'devices'), 403, 'list every board')
    assert.equal(await list('bob', 'devices', users.alice.uid), 403, "list alice's boards")
    assert.equal(await list('bob', 'devices', users.bob.uid), 200, 'list his own boards')
    assert.equal(await list('bob', 'devices', ''), 200, 'list unclaimed boards')
    const diagnosesOf = (who, zoneId, plantId) => fetch(`${FS()}:runQuery`, {
      method: 'POST', headers: { Authorization: `Bearer ${users[who].token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'plantDiagnoses' }], where: { compositeFilter: { op: 'AND', filters: [
        { fieldFilter: { field: { fieldPath: 'zoneId' }, op: 'EQUAL', value: str(zoneId) } },
        { fieldFilter: { field: { fieldPath: 'plantId' }, op: 'EQUAL', value: str(plantId) } }] } } } }),
    }).then(r => r.status)
    // Plant diagnoses: written by the server only; the zone's members read and delete them
    // (members are tested with zone sharing below)
    await db.doc('plantDiagnoses/diagRulesA').set({ userId: users.alice.uid, zoneId: ids.zoneA, plantId: ids.basil })
    assert.equal(await as('alice', 'plantDiagnoses/diagRulesA'), 200)
    assert.equal(await list('alice', 'plantDiagnoses', users.alice.uid), 200)
    assert.equal(await as('bob', 'plantDiagnoses/diagRulesA'), 403, "read alice's diagnosis")
    assert.equal(await list('bob', 'plantDiagnoses', users.alice.uid), 403, "list alice's diagnoses")
    assert.equal(await diagnosesOf('bob', ids.zoneA, ids.basil), 403, "list the diagnoses of alice's plant")
    assert.equal(await as('bob', 'plantDiagnoses/diagRulesA', { method: 'DELETE' }), 403, "delete alice's diagnosis")
    assert.equal(await as('alice', 'plantDiagnoses?documentId=forged', { method: 'POST',
      fields: { userId: str(users.alice.uid), condition: str('healthy') } }), 403, 'forge a diagnosis')
    assert.equal(await as('alice', 'plantDiagnoses/diagRulesA', { method: 'PATCH', fields: { condition: str('healthy') } }), 403, 'edit a diagnosis')
    assert.equal(await upload('alice', `plantDiagnoses/${users.alice.uid}/x.jpg`), 200)
    assert.equal(await upload('alice', `plantDiagnoses/${users.alice.uid}/x.jpg`), 403, 'overwrite a diagnosis photo')
    assert.equal(await upload('alice', `plantDiagnoses/${users.alice.uid}/p.png`, { type: 'image/png' }), 403, 'a non-JPEG')
    assert.equal(await upload('alice', `plantDiagnoses/${users.alice.uid}/big.jpg`, { body: Buffer.alloc(1572865) }), 403, 'over 1.5 MB')
    assert.equal(await upload('alice', `plantDiagnoses/${users.alice.uid}/max.jpg`, { body: Buffer.alloc(1572864) }), 200, 'exactly 1.5 MB')
    assert.equal(await upload('bob', `plantDiagnoses/${users.alice.uid}/y.jpg`), 403, "upload into alice's diagnoses")
    // The daily AI counts are server-only (users/{uid}, which she may edit, would let her reset them)
    assert.equal(await as('alice', `aiQuota/${users.alice.uid}`), 403, 'read her AI counts')
    assert.equal(await as('alice', `aiQuota/${users.alice.uid}`, { method: 'PATCH', fields: { day: { stringValue: 'x' } } }), 403, 'reset her AI counts')
    assert.equal(await as('alice', 'plantDiagnoses/diagRulesA', { method: 'DELETE' }), 200)
    // ...not even through his own zone or board (the bridge acts on zones.deviceId / devices.assignedZoneId)
    assert.equal(await as('bob', 'zones?documentId=bob-zone', { method: 'POST',
      fields: { userId: str(users.bob.uid), zoneName: str('Mine'), deviceId: str('ESP32-T1') } }), 403, "point his zone at alice's board")
    assert.equal(await as('bob', 'devices/ESP32-BURST', { method: 'PATCH', fields: { assignedZoneId: str(ids.zoneA) } }), 403, "assign his board to alice's zone")

    // Unclaimed boards stay visible and claimable; once claimed they're the new owner's only
    await publish('grownex/ESP32-FREE/status', 'online', { retain: true })
    await waitFor(() => docData('devices/ESP32-FREE'), 'unclaimed board registered')
    assert.equal(await as('bob', 'devices/ESP32-FREE'), 200)
    assert.equal(await as('bob', 'devices/ESP32-FREE', { method: 'PATCH', fields: { userId: str(users.bob.uid) } }), 200, 'claim')
    assert.equal(await as('alice', 'devices/ESP32-FREE'), 403, "now bob's")
  })

  test('zone sharing: the owner adds and removes members by email; members use the zone, not its boards', async () => {
    const myZones = (who) => fetch(`${FS()}:runQuery`, {
      method: 'POST', headers: { Authorization: `Bearer ${users[who].token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'zones' }],
        where: { fieldFilter: { field: { fieldPath: 'memberIds' }, op: 'ARRAY_CONTAINS', value: str(users[who].uid) } } } }),
    }).then(async r => r.status === 200 ? (await r.json()).filter(x => x.document).map(x => x.document.name.split('/').pop()) : r.status)
    const addMember = (who, zoneId, email) => api(`/api/zones/${zoneId}/members`, { token: users[who].token, method: 'POST', body: { email } })
    const removeMember = (who, zoneId, uid) => api(`/api/zones/${zoneId}/members/${uid}`, { token: users[who].token, method: 'DELETE' })
    const A = users.alice.uid, B = users.bob.uid, Z = ids.zoneA  // zoneA predates sharing: no memberIds

    // Only the owner adds, and only existing accounts
    assert.equal((await addMember('bob', Z, 'bob@test.local')).status, 403, 'a non-owner adds himself')
    assert.equal((await addMember('alice', Z, 'nobody@test.local')).status, 404)
    assert.equal((await addMember('alice', Z, 'alice@test.local')).status, 409, 'the owner herself')
    assert.equal((await addMember('alice', Z, ' Bob@Test.local ')).status, 201)
    assert.equal((await addMember('alice', Z, 'bob@test.local')).status, 409, 'already a member')
    const z = await docData(`zones/${Z}`)
    assert.deepEqual(z.memberIds, [A, B])
    assert.equal(z.members[B], 'bob@test.local')

    // Bob now uses the zone: it's in his list, and he reads and edits its data
    assert.deepEqual(await myZones('bob'), [Z])
    assert.equal(await as('bob', `zones/${Z}`), 200)
    const day = (await db.collection(`zones/${Z}/statsDaily`).limit(1).get()).docs[0].id
    assert.equal(await as('bob', `zones/${Z}/statsDaily/${day}`), 200)
    assert.equal(await as('bob', `zones/${Z}`, { method: 'PATCH', fields: { zoneName: str('Herbs') } }), 200)
    assert.equal(await as('bob', `automationConfig/${Z}`, { method: 'PATCH', fields: { wateringSchedule: str('07:00') } }), 200)
    assert.equal(await as('bob', 'devices/ESP32-T1'), 200, "the zone's board")
    assert.equal(await as('bob', 'devices/ESP32-T1', { method: 'PATCH', fields: { lightActive: bool(false) } }), 200, 'its controls')
    // ...and every member's diagnoses of its plants: he sees alice's and may delete them (photo, then doc)
    const diagPath = `plantDiagnoses/${A}/diagShared1.jpg`
    await bucket.file(diagPath).save(Buffer.from('d'))
    await db.doc('plantDiagnoses/diagShared1').set({ userId: A, zoneId: Z, plantId: ids.basil, storagePath: diagPath })
    const diagnosesOf = (who) => fetch(`${FS()}:runQuery`, {
      method: 'POST', headers: { Authorization: `Bearer ${users[who].token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'plantDiagnoses' }], where: { compositeFilter: { op: 'AND', filters: [
        { fieldFilter: { field: { fieldPath: 'zoneId' }, op: 'EQUAL', value: str(Z) } },
        { fieldFilter: { field: { fieldPath: 'plantId' }, op: 'EQUAL', value: str(ids.basil) } }] } } } }),
    }).then(async r => r.status === 200 ? (await r.json()).filter(x => x.document).map(x => x.document.name.split('/').pop()) : r.status)
    const deletePhoto = (who, path) => fetch(`http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}/v0/b/${BUCKET}/o/${encodeURIComponent(path)}`, {
      method: 'DELETE', headers: { Authorization: `Firebase ${users[who].token}` },
    }).then(r => r.status)
    assert.deepEqual(await diagnosesOf('bob'), ['diagShared1'], "alice's diagnosis in his list")
    assert.equal(await as('bob', 'plantDiagnoses/diagShared1'), 200)
    assert.equal(await diagnosesOf('carol'), 403, 'carol lists them')
    assert.equal(await as('carol', 'plantDiagnoses/diagShared1', { method: 'DELETE' }), 403, 'carol deletes one')
    assert.equal(await deletePhoto('carol', diagPath), 403, 'carol deletes its photo')
    assert.equal(await deletePhoto('bob', diagPath), 204, 'bob deletes its photo')
    assert.equal(await as('bob', 'plantDiagnoses/diagShared1', { method: 'DELETE' }), 200, 'bob deletes it')
    // ...but not its owner, members, boards or existence
    assert.equal(await as('bob', 'devices/ESP32-T1', { method: 'PATCH', fields: { deviceName: str('Mine') } }), 403, 'rename the board')
    assert.equal(await as('bob', `zones/${Z}`, { method: 'PATCH', fields: { deviceId: str('ESP32-BURST') } }), 403, 'swap the board')
    assert.equal(await as('bob', `zones/${Z}`, { method: 'PATCH', fields: { memberIds: arr(A, B, users.carol.uid) } }), 403, 'add a member himself')
    assert.equal(await as('bob', `zones/${Z}`, { method: 'PATCH', fields: { userId: str(B) } }), 403, 'take the zone')
    assert.equal(await as('bob', `zones/${Z}`, { method: 'DELETE' }), 403, 'delete the zone')
    assert.equal(await as('carol', `zones/${Z}`), 403, 'carol is not a member')
    // A new zone starts with its owner as the only member
    assert.equal(await as('carol', 'zones?documentId=carol-sneaky', { method: 'POST',
      fields: { userId: str(users.carol.uid), memberIds: arr(users.carol.uid, A) } }), 403, 'pre-fill members')
    assert.equal(await as('carol', 'zones?documentId=carol-zone', { method: 'POST',
      fields: { userId: str(users.carol.uid), memberIds: arr(users.carol.uid) } }), 200)

    // Zone notifications reach every member
    const { notifyZone } = await import('../src/services/notifications.js')
    await notifyZone(await docData(`zones/${Z}`), { zoneId: Z, type: 'threshold', title: 'shared alert', message: 'm' })
    for (const uid of [A, B]) assert.equal((await notifs(uid)).filter(n => n.title === 'shared alert').length, 1)

    // Bob can't remove the owner, but can leave; the owner removes members
    assert.equal((await removeMember('bob', Z, A)).status, 409)
    assert.equal((await removeMember('bob', Z, B)).status, 200, 'leave')
    assert.equal(await as('bob', `zones/${Z}`), 403, 'gone after leaving')
    assert.equal((await addMember('alice', Z, 'bob@test.local')).status, 201)
    assert.equal((await removeMember('alice', Z, B)).status, 200, 'removed by the owner')
    assert.deepEqual((await docData(`zones/${Z}`)).memberIds, [A])
    assert.equal(await as('bob', 'devices/ESP32-T1'), 403, 'and the board with it')

    // Deleting a member's account takes them out of zones shared with them
    assert.equal((await addMember('alice', Z, 'carol@test.local')).status, 201)
    assert.equal((await api('/api/auth/me', { token: users.carol.token, method: 'DELETE' })).status, 200)
    assert.deepEqual((await docData(`zones/${Z}`)).memberIds, [A])
    assert.equal((await docData(`zones/${Z}`)).members[users.carol.uid], undefined)
  })

  test('make-admin.js grants and revokes admin; a revoked token is refused', async () => {
    await runScript('make-admin.js', 'dana@test.local')
    assert.equal((await auth.getUser(users.dana.uid)).customClaims?.admin, true)
    assert.equal((await docData(`users/${users.dana.uid}`))?.admin, true)

    await assert.rejects(runScript('make-admin.js', 'nobody@test.local'))
    await assert.rejects(runScript('make-admin.js'))

    await runScript('make-admin.js', 'erin@test.local')
    await signIn('erin')
    assert.equal(await as('erin', `users/${users.dana.uid}`), 200, 'an admin reads any profile')
    await sleep(1100)   // revocation has 1 s resolution: a token from the same second still passes
    await runScript('make-admin.js', 'erin@test.local', '--revoke')
    // The rules can't see revocation, so they also check users.admin: the old token loses admin at once
    assert.equal(await as('erin', `users/${users.dana.uid}`), 403, 'a revoked admin is refused by the rules at once')
    assert.equal((await auth.getUser(users.erin.uid)).customClaims?.admin, undefined)
    assert.equal('admin' in ((await docData(`users/${users.erin.uid}`)) ?? {}), false)
    // Revoking signs her out everywhere: the token that carried the claim no longer works
    assert.equal((await api('/api/auth/me', { token: users.erin.token })).status, 401)
    // A revoke whose claim change failed: the claim outlives the users.admin mirror, and the API ignores it
    await auth.setCustomUserClaims(users.erin.uid, { admin: true })
    await signIn('erin')
    assert.equal((await api('/api/admin/users', { token: users.erin.token })).status, 403, 'a claim without the mirror is no admin')
    await auth.setCustomUserClaims(users.erin.uid, null)

    await signIn('dana')   // later tests need a token that carries the claim
  })

  test("admins reach every customer's zone and board; nobody else gains anything", async () => {
    const G = users.gina.uid, B = users.bob.uid, D = users.dana.uid
    ids.zoneG = 'zoneAdmG'; ids.zoneB9 = 'zoneAdmB'
    await db.doc(`zones/${ids.zoneG}`).set({ userId: G, memberIds: [G], zoneName: 'Gina greenhouse', zoneType: 'indoor', status: 'healthy' })
    await db.doc(`zones/${ids.zoneB9}`).set({ userId: B, memberIds: [B], members: { [B]: 'bob@test.local' }, zoneName: 'Bob balcony', zoneType: 'outdoor', status: 'healthy' })
    await db.doc('plants/plantAdmG').set({ zoneId: ids.zoneG, nickname: 'Fern', species: 'Fern' })
    await db.doc(`automationConfig/${ids.zoneG}`).set({ autoWatering: false })
    await db.doc(`zones/${ids.zoneG}/statsDaily/2026-12-01`).set({ hours: {} })
    await db.doc('plantDiagnoses/diagAdmG').set({ userId: G, zoneId: ids.zoneG, plantId: 'plantAdmG' })
    await db.doc('devices/ESP32-ADM-G1').set({ userId: G, deviceType: 'indoor', deviceName: 'G1', status: 'offline' })
    await db.doc('devices/ESP32-ADM-FREE').set({ userId: '', deviceType: 'indoor', deviceName: 'free', status: 'offline' })
    await db.doc('supportRequests/reqAdmG').set({ userId: G, kind: 'problem', subject: 'Pump', status: 'open' })
    await db.doc('supportRequests/reqAdmG/messages/m1').set({ authorId: G, fromAdmin: false, text: 'Not watering' })

    // Only the server grants the role: nobody writes users.admin, not even an admin
    assert.equal(await as('gina', `users/${G}`, { method: 'PATCH', fields: { username: str('Gina'), admin: bool(true) } }), 403, 'gina creates her profile as admin')
    assert.equal(await as('gina', `users/${G}`, { method: 'PATCH', fields: { username: str('Gina'), email: str('gina@test.local') } }), 200)
    assert.equal(await as('bob', `users/${B}`, { method: 'PATCH', fields: { admin: bool(true) } }), 403, 'bob makes himself admin')
    assert.equal(await as('bob', `users/${B}`, { method: 'PATCH', fields: { username: str('Bobby') } }), 200)
    assert.equal(await as('dana', `users/${D}`, { method: 'PATCH', fields: { admin: bool(false) } }), 403, 'only the server changes the role')

    // The admin reads a customer's zone, plants, automation, history, profile and diagnoses...
    for (const path of [`zones/${ids.zoneG}`, 'plants/plantAdmG', `automationConfig/${ids.zoneG}`,
      `zones/${ids.zoneG}/statsDaily/2026-12-01`, `users/${G}`, 'plantDiagnoses/diagAdmG'])
      assert.equal(await as('dana', path), 200, `admin reads ${path}`)
    // ...and lists every board, zone and request (the console's unfiltered queries); nobody else may
    for (const col of ['devices', 'zones', 'supportRequests']) {
      assert.equal(await as('dana', col), 200, `admin lists ${col}`)
      assert.equal(await as('bob', col), 403, `bob lists ${col}`)
    }
    assert.equal(await as('bob', `zones/${ids.zoneG}`), 403, "bob reads gina's zone")
    assert.equal(await as('bob', `users/${G}`), 403, "bob reads gina's profile")

    // ...edits it, but never its owner or members
    assert.equal(await as('dana', `zones/${ids.zoneG}`, { method: 'PATCH', fields: { zoneName: str('Renamed by support') } }), 200)
    assert.equal(await as('dana', `zones/${ids.zoneG}`, { method: 'PATCH', fields: { userId: str(D) } }), 403, 'change the owner')
    assert.equal(await as('dana', `zones/${ids.zoneG}`, { method: 'PATCH', fields: { memberIds: arr(G, D) } }), 403, 'add herself')
    assert.equal(await as('dana', 'plants/plantAdmG', { method: 'PATCH', fields: { nickname: str('Fern 2') } }), 200)
    assert.equal(await as('dana', `automationConfig/${ids.zoneG}`, { method: 'PATCH', fields: { autoWatering: bool(true) } }), 200)
    assert.equal(await upload('dana', `zonePhotos/${ids.zoneG}.jpg`), 200)
    assert.equal(await upload('bob', `zonePhotos/${ids.zoneG}.jpg`), 403)

    // Boards: a customer's board goes only into that customer's zones, and stays theirs
    assert.equal(await as('dana', `zones/${ids.zoneB9}`, { method: 'PATCH', fields: { deviceId: str('ESP32-ADM-G1') } }), 403, "gina's board in bob's zone")
    assert.equal(await as('dana', `zones/${ids.zoneG}`, { method: 'PATCH', fields: { deviceId: str('ESP32-ADM-G1') } }), 200)
    assert.equal(await as('dana', 'devices/ESP32-ADM-G1', { method: 'PATCH', fields: { assignedZoneId: str(ids.zoneB9) } }), 403, "into bob's zone")
    assert.equal(await as('dana', 'devices/ESP32-ADM-G1', { method: 'PATCH', fields: { assignedZoneId: str(ids.zoneG) } }), 200)
    assert.equal(await as('dana', 'devices/ESP32-ADM-G1', { method: 'PATCH', fields: { userId: str(D) } }), 403, 'take the board')
    assert.equal(await as('dana', 'devices/ESP32-ADM-G1', { method: 'PATCH', fields: { deviceName: str('Greenhouse'), hasLightingModule: bool(true) } }), 200)
    assert.equal(await as('bob', 'devices/ESP32-ADM-FREE', { method: 'PATCH', fields: { userId: str(G) } }), 403, 'bob gives a board away')
    assert.equal(await as('dana', 'devices/ESP32-ADM-FREE', { method: 'PATCH', fields: { userId: str(G) } }), 200, 'give it to gina')
    assert.equal((await docData('devices/ESP32-ADM-FREE')).userId, G)

    // A zone made for the customer is the customer's alone; the admin may delete it
    assert.equal(await as('dana', 'zones/zoneAdmNew', { method: 'PATCH', fields: { userId: str(G), memberIds: arr(G, D), zoneName: str('x') } }), 403)
    assert.equal(await as('dana', 'zones/zoneAdmNew', { method: 'PATCH', fields: { userId: str(G), memberIds: arr(G), zoneName: str('Seedlings') } }), 200)
    assert.equal(await as('dana', 'zones/zoneAdmNew', { method: 'DELETE' }), 200)

    // Support requests: the customer and admins read them; clients never write them
    const requestsOf = (who, uid) => fetch(`${FS()}:runQuery`, {
      method: 'POST', headers: { Authorization: `Bearer ${users[who].token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'supportRequests' }],
        where: { fieldFilter: { field: { fieldPath: 'userId' }, op: 'EQUAL', value: str(uid) } } } }),
    }).then(r => r.status)
    assert.equal(await requestsOf('gina', G), 200)
    assert.equal(await requestsOf('bob', G), 403)
    for (const path of ['supportRequests/reqAdmG', 'supportRequests/reqAdmG/messages/m1']) {
      assert.equal(await as('gina', path), 200, `gina reads ${path}`)
      assert.equal(await as('dana', path), 200, `admin reads ${path}`)
      assert.equal(await as('bob', path), 403, `bob reads ${path}`)
    }
    assert.equal(await as('gina', 'supportRequests/reqAdmG', { method: 'PATCH', fields: { status: str('resolved') } }), 403, 'clients never write requests')
    assert.equal(await as('bob', 'supportRequests/reqAdmG', { method: 'DELETE' }), 403)
    assert.equal(await as('gina', 'supportRequests/reqAdmG/messages/m1', { method: 'DELETE' }), 200, 'account-deletion fallback')
  })

  test('admins use AI routes and manage members in customer zones', async () => {
    const G = users.gina.uid, B = users.bob.uid
    const summary = (who) => api('/api/ai/analytics-summary', { token: users[who].token, method: 'POST', body: { zoneId: ids.zoneG, timeRange: 'today', cacheOnly: true } })
    assert.equal((await summary('dana')).status, 200)
    assert.equal((await summary('bob')).status, 403)
    const plan = await api('/api/ai/automation-plan', { token: users.dana.token, method: 'POST', body: { zoneId: ids.zoneG } })
    assert.equal(plan.status, 200)
    assert.equal((await plan.json()).source, 'fallback')

    // zoneG predates sharing (no members map): the owner's entry must get the owner's email, not the admin's
    const add = (who, email) => api(`/api/zones/${ids.zoneG}/members`, { token: users[who].token, method: 'POST', body: { email } })
    assert.equal((await add('dana', 'bob@test.local')).status, 201)
    const zone = await docData(`zones/${ids.zoneG}`)
    assert.deepEqual(zone.memberIds, [G, B])
    assert.equal(zone.members[G], 'gina@test.local')
    assert.equal(zone.members[B], 'bob@test.local')
    assert.equal((await api(`/api/zones/${ids.zoneG}/members/${B}`, { token: users.dana.token, method: 'DELETE' })).status, 200)
    assert.deepEqual((await docData(`zones/${ids.zoneG}`)).memberIds, [G])
    assert.equal((await add('bob', 'erin@test.local')).status, 403, 'a non-member, non-admin')
  })

  test('support: customers open requests, admins answer, each side is notified', async () => {
    const G = users.gina.uid, D = users.dana.uid
    await db.recursiveDelete(db.doc('supportRequests/reqAdmG'))   // the rules test's fixture would count as open
    const call = (who, path, method, body) => api(`/api/support${path}`, { token: users[who].token, method, body })
    const open = (who, body) => call(who, '', 'POST', body)
    const about = (uid, id) => notifs(uid, 'support').then(ns => ns.filter(n => n.requestId === id))

    const res = await open('gina', { kind: 'problem', zoneId: ids.zoneG, subject: 'Pump', message: 'Not watering' })
    assert.equal(res.status, 201, await res.clone().text())
    const { id } = await res.json()
    const req = await docData(`supportRequests/${id}`)
    assert.equal(req.userId, G)
    assert.equal(req.userEmail, 'gina@test.local')
    assert.equal(req.zoneName, (await docData(`zones/${ids.zoneG}`)).zoneName)
    assert.equal(req.status, 'open')
    assert.equal(req.assignedTo, null)
    assert.equal(req.lastMessageFrom, 'customer')
    const msgs = await db.collection(`supportRequests/${id}/messages`).get()
    assert.equal(msgs.size, 1)
    assert.equal(msgs.docs[0].data().fromAdmin, false)
    const toAdmin = await about(D, id)
    assert.equal(toAdmin.length, 1, 'every admin hears of a new request')
    assert.equal(toAdmin[0].zoneId, null, 'a tap opens the request, not the zone')

    assert.equal((await open('gina', { kind: 'problem', zoneId: ids.zoneB9, subject: 'x', message: 'y' })).status, 403, "bob's zone")
    assert.equal((await open('gina', { kind: 'x', subject: 'x', message: 'y' })).status, 400)
    assert.equal((await call('bob', `/${id}/messages`, 'POST', { text: 'hi' })).status, 403)
    assert.equal((await call('dana', '/nope', 'PATCH', { status: 'resolved' })).status, 404)

    assert.equal((await call('dana', `/${id}`, 'PATCH', { assign: true })).status, 200)
    assert.equal((await docData(`supportRequests/${id}`)).assignedTo, D)
    assert.equal((await docData(`supportRequests/${id}`)).assignedEmail, 'dana@test.local')
    assert.equal((await call('dana', `/${id}/messages`, 'POST', { text: 'On it' })).status, 201)
    assert.equal((await docData(`supportRequests/${id}`)).lastMessageFrom, 'admin')
    assert.equal((await about(G, id)).length, 1, 'the customer hears the reply')

    assert.equal((await call('gina', `/${id}`, 'PATCH', { status: 'resolved' })).status, 403, 'customers do not change status')
    assert.equal((await call('dana', `/${id}`, 'PATCH', { status: 'resolved' })).status, 200)
    assert.equal((await about(G, id)).length, 2, 'and hears it was resolved')

    assert.equal((await call('gina', `/${id}/messages`, 'POST', { text: 'Still dry' })).status, 201)
    assert.equal((await docData(`supportRequests/${id}`)).status, 'open', 'a customer reply reopens it')
    assert.equal((await about(D, id)).length, 2, 'the assigned admin hears it')

    for (let i = 0; i < 4; i++) assert.equal((await open('gina', { kind: 'setup', subject: `s${i}`, message: 'm' })).status, 201)
    assert.equal((await open('gina', { kind: 'setup', subject: 's5', message: 'm' })).status, 409, 'the 6th open request')

    // A reply reopens a resolved request, so it counts toward the cap too
    assert.equal((await call('dana', `/${id}`, 'PATCH', { status: 'resolved' })).status, 200)
    const fifth = await open('gina', { kind: 'setup', subject: 's6', message: 'm' })
    assert.equal(fifth.status, 201)
    assert.equal((await call('gina', `/${id}/messages`, 'POST', { text: 'Again' })).status, 409, 'a reply that would make a 6th open one')
    assert.equal((await docData(`supportRequests/${id}`)).status, 'resolved')

    // 30 customer posts a day, requests plus replies; admins aren't counted
    const { id: openId } = await fifth.json()
    await db.doc(`aiQuota/${G}`).set({ day: new Date().toISOString().slice(0, 10), used: { support: 30 } }, { merge: true })
    assert.equal((await call('gina', `/${openId}/messages`, 'POST', { text: 'More' })).status, 429, 'the 31st post today')
    assert.equal((await call('dana', `/${openId}/messages`, 'POST', { text: 'Reply' })).status, 201)
    await db.doc(`aiQuota/${G}`).update({ 'used.support': FieldValue.delete() })
  })

  test('admin routes: admins only; list, disable, grant and delete users', async () => {
    const B = users.bob.uid, D = users.dana.uid, G = users.gina.uid
    const call = (who, path, method = 'GET', body) => api(`/api/admin${path}`, { token: users[who].token, method, body })
    await signUp('frank')
    const F = users.frank.uid
    await db.doc('zones/zoneAdmF').set({ userId: F, memberIds: [F], zoneName: 'Frank patio', status: 'healthy' })
    assert.equal((await api('/api/support', { token: users.frank.token, method: 'POST', body: { kind: 'setup', subject: 'Set up', message: 'Please' } })).status, 201)

    assert.equal((await call('bob', '/users')).status, 403, 'admins only')
    const list = await call('dana', '/users')
    assert.equal(list.status, 200)
    const byUid = Object.fromEntries((await list.json()).users.map(u => [u.uid, u]))
    assert.equal(byUid[G].email, 'gina@test.local')
    assert.ok(byUid[G].zoneCount >= 1, 'zones counted')
    assert.ok(byUid[G].deviceCount >= 1, 'boards counted')
    assert.equal(byUid[G].admin, false)
    assert.equal(byUid[G].disabled, false)
    assert.equal(byUid[D].admin, true)

    assert.equal((await call('dana', `/users/${B}/disabled`, 'POST', { disabled: true })).status, 200)
    assert.equal((await auth.getUser(B)).disabled, true)
    assert.equal((await api('/api/auth/me', { token: users.bob.token })).status, 401, 'a disabled login is refused at once')
    assert.equal((await call('dana', `/users/${B}/disabled`, 'POST', { disabled: false })).status, 200)
    await signIn('bob')
    assert.equal((await call('dana', `/users/${B}/disabled`, 'POST', { disabled: 'yes' })).status, 400)

    assert.equal((await call('dana', `/users/${D}/admin`, 'POST', { admin: false })).status, 400, 'not her own role')
    assert.equal((await call('dana', `/users/${G}/admin`, 'POST', { admin: true })).status, 200)
    assert.equal((await auth.getUser(G)).customClaims?.admin, true)
    await signIn('gina')
    assert.equal(await as('gina', `users/${B}`), 200)
    assert.equal((await call('dana', `/users/${G}/disabled`, 'POST', { disabled: true })).status, 200)
    assert.equal(await as('gina', `users/${B}`), 403, 'a disabled admin is refused by the rules at once')
    assert.equal(await as('gina', `users/${G}`, { method: 'PATCH', fields: { disabled: bool(false) } }), 403, "she can't re-enable herself")
    assert.equal((await call('dana', `/users/${G}/disabled`, 'POST', { disabled: false })).status, 200)
    assert.equal('disabled' in ((await docData(`users/${G}`)) ?? {}), false)
    await signIn('gina')
    assert.equal(await as('gina', `users/${B}`), 200, 'enabled again, she is an admin again')
    assert.equal((await call('dana', `/users/${G}/admin`, 'POST', { admin: false })).status, 200)
    assert.equal((await auth.getUser(G)).customClaims?.admin, undefined)
    await signIn('gina')   // revoking signed her out

    assert.equal((await call('dana', `/users/${D}`, 'DELETE')).status, 400, 'not herself')
    assert.equal((await call('dana', '/users/nobody', 'DELETE')).status, 404)
    assert.equal((await call('dana', `/users/${F}`, 'DELETE')).status, 200)
    await assert.rejects(auth.getUser(F))
    assert.equal((await docData('zones/zoneAdmF')), undefined)
    assert.equal((await db.collection('supportRequests').where('userId', '==', F).get()).size, 0)
  })

  test("a customer's reply on a request taken by a former admin reaches the current admins", async () => {
    await signUp('hana')
    await runScript('make-admin.js', 'erin@test.local')
    await signIn('erin')
    const res = await api('/api/support', { token: users.hana.token, method: 'POST', body: { kind: 'problem', subject: 'Leak', message: 'Water everywhere' } })
    const { id } = await res.json()
    assert.equal((await api(`/api/support/${id}`, { token: users.erin.token, method: 'PATCH', body: { assign: true } })).status, 200)
    await runScript('make-admin.js', 'erin@test.local', '--revoke')

    assert.equal((await api(`/api/support/${id}/messages`, { token: users.hana.token, method: 'POST', body: { text: 'Still leaking' } })).status, 201)
    const replied = async (uid) => (await notifs(uid, 'support')).filter(n => n.requestId === id && n.title === 'Customer replied').length
    assert.equal(await replied(users.dana.uid), 1, 'a current admin hears about it')
    assert.equal(await replied(users.erin.uid), 0, 'not the former admin')
    await db.recursiveDelete(db.doc(`supportRequests/${id}`))
  })

  test("a customer's reply on a request taken by a disabled admin reaches the current admins", async () => {
    await runScript('make-admin.js', 'erin@test.local')
    await signIn('erin')
    const res = await api('/api/support', { token: users.hana.token, method: 'POST', body: { kind: 'problem', subject: 'Drip', message: 'Too slow' } })
    const { id } = await res.json()
    assert.equal((await api(`/api/support/${id}`, { token: users.erin.token, method: 'PATCH', body: { assign: true } })).status, 200)
    const disable = (disabled) => api(`/api/admin/users/${users.erin.uid}/disabled`, { token: users.dana.token, method: 'POST', body: { disabled } })
    assert.equal((await disable(true)).status, 200)   // still an admin (users.admin), but can't sign in

    assert.equal((await api(`/api/support/${id}/messages`, { token: users.hana.token, method: 'POST', body: { text: 'Still slow' } })).status, 201)
    const replied = async (uid) => (await notifs(uid, 'support')).filter(n => n.requestId === id && n.title === 'Customer replied').length
    assert.equal(await replied(users.dana.uid), 1, 'a current admin hears about it')
    assert.equal(await replied(users.erin.uid), 0, 'not the disabled admin')
    assert.equal((await disable(false)).status, 200)
    await runScript('make-admin.js', 'erin@test.local', '--revoke')
    await db.recursiveDelete(db.doc(`supportRequests/${id}`))
  })

  test('account deletion removes all of the user’s data and nobody else’s', async () => {
    const A = users.alice.uid
    await db.doc(`zones/${ids.zoneA}/aiCache/today`).set({ payload: {} })
    await bucket.file(`zonePhotos/${ids.zoneA}.jpg`).save(Buffer.from('z'))
    await bucket.file(`plantPhotos/${ids.basil}.jpg`).save(Buffer.from('p'))

    // diagDelAbyAdmin: one she made as an admin in bob's zone, which is bob's record
    for (const [who, id, zoneId, byAdmin] of [['alice', 'diagDelA'], ['bob', 'diagDelB'], ['bob', 'diagDelBinA', ids.zoneA], ['alice', 'diagDelAbyAdmin', ids.zoneB, true]]) {
      const storagePath = `plantDiagnoses/${users[who].uid}/${id}.jpg`
      await bucket.file(storagePath).save(Buffer.from('d'))
      await db.doc(`plantDiagnoses/${id}`).set({ userId: users[who].uid, plantId: 'p', storagePath, ...(zoneId && { zoneId }), ...(byAdmin && { byAdmin }) })
    }
    await db.doc(`aiQuota/${A}`).set({ day: '2026-01-01', used: { diagnosis: 1 } })
    const help = await api('/api/support', { token: users.alice.token, method: 'POST', body: { kind: 'problem', subject: 'Bye', message: 'Leaving' } })
    assert.equal(help.status, 201)
    const { id: helpId } = await help.json()

    const res = await api('/api/auth/me', { token: users.alice.token, method: 'DELETE' })
    assert.equal(res.status, 200, await res.text())

    for (const sub of ['statsDaily', 'aiCache', 'snapshots'])
      assert.equal((await db.collection(`zones/${ids.zoneA}/${sub}`).get()).size, 0, `${sub} deleted`)
    assert.equal((await db.collection('zones').where('userId', '==', A).get()).size, 0)
    assert.equal((await db.collection('supportRequests').where('userId', '==', A).get()).size, 0, 'her help requests')
    assert.equal((await db.collection(`supportRequests/${helpId}/messages`).get()).size, 0, 'and their messages')
    assert.equal((await db.collection('plants').where('zoneId', '==', ids.zoneA).get()).size, 0)
    assert.equal((await db.doc(`automationConfig/${ids.zoneA}`).get()).exists, false)
    assert.equal((await db.collection('devices').where('userId', '==', A).get()).size, 0)
    assert.equal((await notifs(A)).length, 0)
    assert.equal((await db.doc(`users/${A}`).get()).exists, false)
    await assert.rejects(auth.getUser(A))
    for (const p of [`zonePhotos/${ids.zoneA}.jpg`, `plantPhotos/${ids.basil}.jpg`])
      assert.equal((await bucket.file(p).exists())[0], false, `${p} deleted`)
    const [left] = await bucket.getFiles({ prefix: `zoneSnapshots/${ids.zoneA}/` })
    assert.equal(left.length, 0)

    assert.deepEqual((await db.collection('plantDiagnoses').where('userId', '==', A).get()).docs.map(d => d.id), ['diagDelAbyAdmin'], 'diagnoses deleted, but not one made as an admin')
    assert.deepEqual((await bucket.getFiles({ prefix: `plantDiagnoses/${A}/` }))[0].map(f => f.name), [`plantDiagnoses/${A}/diagDelAbyAdmin.jpg`], 'photos too')
    assert.equal((await db.doc('plantDiagnoses/diagDelBinA').get()).exists, false, "bob's diagnosis in her zone went with it")
    assert.equal((await bucket.file(`plantDiagnoses/${users.bob.uid}/diagDelBinA.jpg`).exists())[0], false, '...photo too')
    assert.equal((await db.doc(`aiQuota/${A}`).get()).exists, false, 'her AI counts deleted')
    assert.equal((await db.doc('plantDiagnoses/diagDelB').get()).exists, true, "bob's diagnosis untouched")
    assert.equal((await bucket.file(`plantDiagnoses/${users.bob.uid}/diagDelB.jpg`).exists())[0], true, "bob's diagnosis photo untouched")
    assert.equal((await db.doc(`zones/${ids.zoneB}`).get()).exists, true, "bob's zone untouched")
    await auth.getUser(users.bob.uid)
  })

  test('seed.js seeds demo data and --clean removes it, even past 500 docs', { timeout: 60000 }, async () => {
    const B = users.bob.uid
    const run = (...args) => runScript('seed.js', ...args)
    await run(B)
    const zones = await db.collection('zones').where('userId', '==', B).where('_demo', '==', true).get()
    assert.equal(zones.size, 1)
    const demo = zones.docs[0].ref
    const days = (await demo.collection('statsDaily').get()).docs
    assert.equal(days.reduce((n, d) => n + Object.keys(d.data().hours).length, 0), 168, '7 days of hourly entries')
    // One soil probe for the whole zone: the demo plants must share a moisture range that holds
    // its reading, or the "healthy" demo zone shows plants that are too wet or too dry.
    const seeded = (await db.collection('plants').where('zoneId', '==', demo.id).get()).docs.map(d => d.data())
    assert.ok(seeded.length > 4, 'more plants than the old 4-slot cap')
    const lo = Math.max(...seeded.map(p => p.preferredMoistureMin))
    const hi = Math.min(...seeded.map(p => p.preferredMoistureMax))
    const { latestMoisture } = (await demo.get()).data()
    assert.ok(lo < hi && latestMoisture >= lo && latestMoisture <= hi, `zone moisture ${latestMoisture} outside the plants' shared range ${lo}–${hi}`)

    // Leftovers from an older version that wrote one doc per reading
    const w = db.bulkWriter()
    for (let i = 0; i < 600; i++) w.set(demo.collection('sensorReadings').doc(), { moisture: 50 })
    await w.close()

    await run(B, '--clean')
    assert.equal((await demo.get()).exists, false)
    assert.equal((await demo.collection('sensorReadings').get()).size, 0)
    assert.equal((await db.collection('plants').where('zoneId', '==', demo.id).get()).size, 0)
    assert.equal((await db.doc('devices/GRX-DEMO-HUB02').get()).exists, false)
  })

  test('the bridge never crashed', () => {
    assert.equal(server.exitCode, null)
    assert.ok(!logs.some(l => /Unhandled|uncaught/i.test(l)), logs.filter(l => /Unhandled|uncaught/i.test(l)).join('\n'))
  })
})
