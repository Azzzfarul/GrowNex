import express, { Router } from 'express'
import { createHash } from 'crypto'
import { randomUUID } from 'crypto'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import verifyToken from '../middleware/verifyToken.js'
import { aiEnabled, chatJson } from '../services/aiClient.js'
import {
  buildSummaryMessages, validateSummary, SUMMARY_V, pickFixFields,
  buildPlanMessages, validatePlan, fallbackPlan,
} from '../services/aiAnalytics.js'
import { buildPlantProfileMessages, validatePlantProfile } from '../services/aiPlant.js'
import { diagnosePlantImage, isJpeg, MAX_IMAGE_BYTES } from '../services/aiVision.js'
import { canUseZone, isMember } from '../services/zoneMembers.js'
import { sensorsOf, actuatorFitted } from '../services/modules.js'
import { identifyPlant, isPlantPhoto } from '../services/plantId.js'
import { reserveAi, aiUsage } from '../services/aiQuota.js'

const router = Router()
const TTL_MS = parseInt(process.env.AI_CACHE_TTL_MS || '1800000')
const MODEL  = process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini'

// The zone, if `user` (the decoded token) is its owner, a member or an admin; else null.
async function loadOwnedZone(db, zoneId, user) {
  const snap = await db.collection('zones').doc(zoneId).get()
  if (!snap.exists || !canUseZone(snap.data(), user)) return null
  return snap
}

const loadPlants = async (db, zoneId) =>
  (await db.collection('plants').where('zoneId', '==', zoneId).get()).docs.map(d => ({ id: d.id, ...d.data() }))

// The zone's automation config and its relay node's modules: what an automation plan or an
// analytics fix starts from.
async function loadAutomationContext(db, zone) {
  const deviceId = zone.data().deviceId
  const [dev, cfg] = await Promise.all([
    deviceId ? db.collection('devices').doc(deviceId).get() : null,
    db.collection('automationConfig').doc(zone.id).get(),
  ])
  const device = dev?.exists ? dev.data() : {}
  return {
    current: cfg.exists ? cfg.data() : null,
    hasLight: !!device.hasLightingModule,
    hasFert: !!device.hasFertilizerModule,
    hasWater: actuatorFitted(device, 'irrigation'),
    sensors: sensorsOf(device),
    zoneType: zone.data().zoneType,
  }
}

function round1(arr) {
  return Array.isArray(arr)
    ? arr.map(v => (typeof v === 'number' && isFinite(v) ? Math.round(v * 10) / 10 : null))
    : []
}

// ── POST /api/ai/analytics-summary ──────────────────────────────────────────
// Body: { zoneId, timeRange, labels, series, prefs, latest, plants, ruleResults, cacheOnly? }
// Returns: { source: 'ai'|'cache'|'fallback'|'none', summaries: {...}|null, advice: [], basis?, reason?, remaining? }
// advice: [{ severity, problem, detail, steps[], fix: {automation fields}|null }]. A fix is only a
// suggestion: the client shows it and writes automationConfig after the user confirms, and only while
// the zone's settings still equal `basis` (the ones the fixes were checked against).
// cacheOnly: answer from the cache or with source 'none'; never calls the model or uses the quota
// (the apps show a saved AI analysis on load, and ask for a new one only on a button press).
router.post('/analytics-summary', verifyToken, async (req, res) => {
  try {
    const db = getFirestore()
    const body = req.body || {}
    const { zoneId, timeRange } = body
    if (!zoneId || !['today', '7days'].includes(timeRange)) {
      return res.status(400).json({ error: 'zoneId and a valid timeRange are required' })
    }

    const zone = await loadOwnedZone(db, zoneId, req.user)
    if (!zone) return res.status(403).json({ error: 'Forbidden' })
    const empty = { summaries: null, advice: [] }

    const series = {
      temperature: round1(body.series?.temperature),
      humidity:    round1(body.series?.humidity),
      light:       round1(body.series?.light),
      moisture:    round1(body.series?.moisture),
    }

    // No history and no live readings → nothing to summarise. Skip the model call.
    const hasSeries = Object.values(series).some(arr => arr.some(v => v != null))
    const hasLatest = body.latest && Object.values(body.latest).some(v => v != null)
    if (!hasSeries && !hasLatest) {
      return res.json({ source: 'fallback', ...empty })
    }

    // What the fixes are checked against: the automation settings and the plants' care needs. Both are
    // part of the cache key, so an applied fix, a settings change or a plant edit gets a fresh analysis
    // instead of advice checked against the old setup.
    const [automation, plants] = await Promise.all([loadAutomationContext(db, zone), loadPlants(db, zoneId)])
    const basis = pickFixFields(automation.current)
    const inputHash = createHash('sha256')
      .update(JSON.stringify({
        v: SUMMARY_V, series, prefs: body.prefs ?? null, latest: body.latest ?? null, timeRange, model: MODEL,
        automation: { ...automation, current: basis },
        plants: plants.map(p => [p.preferredMoistureMin ?? null, p.preferredMoistureMax ?? null, p.preferredLightCondition ?? null]),
      }))
      .digest('hex')

    const cacheRef = db.collection('zones').doc(zoneId).collection('aiCache').doc(timeRange)
    const cached = await cacheRef.get()
    if (cached.exists) {
      const c = cached.data()
      if (c.inputHash === inputHash && Date.now() - c.generatedAt < TTL_MS && c.payload) {
        return res.json({ source: 'cache', ...c.payload })
      }
    }

    if (body.cacheOnly) return res.json({ source: 'none', ...empty })
    if (!aiEnabled()) return res.json({ source: 'fallback', reason: 'disabled', ...empty })

    const quota = await reserveAi(db, req.user.uid, 'summary').catch(() => null)
    if (!quota?.ok) return res.json({ source: 'fallback', reason: quota ? 'limit' : 'error', remaining: 0, ...empty })

    try {
      const { system, user } = buildSummaryMessages({ ...body, series, zoneName: zone.data().zoneName, automation })
      const payload = { ...validateSummary(await chatJson({ system, user, maxTokens: 1400 }), { ...automation, plants }), basis }
      await cacheRef.set({ inputHash, generatedAt: Date.now(), payload })
      return res.json({ source: 'ai', remaining: quota.remaining, ...payload })
    } catch (aiErr) {
      console.warn('[ai] analytics-summary fallback:', aiErr.message)
      return res.json({ source: 'fallback', reason: 'error', remaining: quota.remaining, ...empty })
    }
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/ai/automation-plan ────────────────────────────────────────────
// Body: { zoneId }  (plants / device / current config are re-read server-side)
// Returns: { source: 'ai'|'fallback', plan: {...}, rationale: [{ field, text }] }
// Does NOT write Firestore — the client applies the plan after user confirmation.
router.post('/automation-plan', verifyToken, async (req, res) => {
  try {
    const db = getFirestore()
    const { zoneId } = req.body || {}
    if (!zoneId) return res.status(400).json({ error: 'zoneId is required' })

    const zone = await loadOwnedZone(db, zoneId, req.user)
    if (!zone) return res.status(403).json({ error: 'Forbidden' })

    const plants = await loadPlants(db, zoneId)
    const { current, hasLight, hasFert, hasWater, sensors, zoneType } = await loadAutomationContext(db, zone)
    const latest = {
      latestTemp: zone.data().latestTemp ?? null,
      latestHumid: zone.data().latestHumid ?? null,
      latestMoisture: zone.data().latestMoisture ?? null,
    }
    const fallback = (reason, remaining) =>
      res.json({ source: 'fallback', reason, remaining, plan: fallbackPlan(plants, { hasLight, hasFert, hasWater, sensors }), rationale: [] })

    if (!aiEnabled()) return fallback('disabled')
    const quota = await reserveAi(db, req.user.uid, 'plan').catch(() => null)
    if (!quota?.ok) return fallback(quota ? 'limit' : 'error', 0)

    try {
      const device = { hasLightingModule: hasLight, hasFertilizerModule: hasFert, hasIrrigationModule: hasWater, sensors }
      const { system, user } = buildPlanMessages({ plants, device, latest, current, zoneType })
      const { plan, rationale } = validatePlan(await chatJson({ system, user, maxTokens: 700 }), { hasLight, hasFert, hasWater, sensors, plants, zoneType })
      return res.json({ source: 'ai', remaining: quota.remaining, plan, rationale })
    } catch (aiErr) {
      console.warn('[ai] automation-plan fallback:', aiErr.message)
      return fallback('error', quota.remaining)
    }
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/ai/plant-profile ─────────────────────────────────────────────
// Body: { species, zoneType }  →  { source: 'ai'|'cache'|'fallback', profile: {...}|null }
// Cache is GLOBAL per species+zoneType (aiPlantProfiles/{slug}) — plant biology
// doesn't change, so every user benefits and cost is near-zero after warm-up.
router.post('/plant-profile', verifyToken, async (req, res) => {
  try {
    const db = getFirestore()
    const species = String(req.body?.species ?? '').trim()
    const zoneType = req.body?.zoneType === 'outdoor' ? 'outdoor' : 'indoor'
    if (species.length < 2) return res.status(400).json({ error: 'species is required' })

    const PROFILE_V = 4  // bump to invalidate cached profiles after a shape/prompt change
    const slug = `${species}-${zoneType}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 200)
    const cacheRef = db.collection('aiPlantProfiles').doc(slug)
    const cached = await cacheRef.get()
    if (cached.exists && cached.data().model === MODEL && cached.data().v === PROFILE_V) {
      return res.json({ source: 'cache', profile: cached.data().profile })
    }

    if (!aiEnabled()) return res.json({ source: 'fallback', reason: 'disabled', profile: null })
    const quota = await reserveAi(db, req.user.uid, 'profile').catch(() => null)
    if (!quota?.ok) return res.json({ source: 'fallback', reason: quota ? 'limit' : 'error', remaining: 0, profile: null })

    try {
      const { system, user } = buildPlantProfileMessages({ species, zoneType })
      const { profile } = validatePlantProfile(await chatJson({ system, user, maxTokens: 800, temperature: 0 }), { species })
      await cacheRef.set({ v: PROFILE_V, model: MODEL, generatedAt: Date.now(), species, zoneType, profile })
      return res.json({ source: 'ai', remaining: quota.remaining, profile })
    } catch (aiErr) {
      console.warn('[ai] plant-profile fallback:', aiErr.message)
      return res.json({ source: 'fallback', reason: 'error', remaining: quota.remaining, profile: null })
    }
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/ai/plant-diagnosis ────────────────────────────────────────────
// Body: { plantId, diagnosisId }. The client has already uploaded the close-up to
// plantDiagnoses/{uid}/{diagnosisId}.jpg; the path is built here from IDs, so the server never
// fetches a URL a client supplied.
// Returns: { source: 'ai', diagnosis } | { source: 'fallback', reason: 'disabled'|'limit'|'error' }
// (409 when that diagnosisId is already taken). The server writes plantDiagnoses/{diagnosisId}
// (clients can only read and delete it). Whenever no diagnosis is saved, the uploaded image is
// deleted again; once one is saved, nothing here deletes its photo.
const KEEP_PER_PLANT = 20
const ALREADY_EXISTS = 6   // gRPC status code of a create() on a doc that exists

router.post('/plant-diagnosis', verifyToken, async (req, res) => {
  try {
    const db = getFirestore()
    const bucket = getStorage().bucket()
    const uid = req.user.uid
    const plantId = String(req.body?.plantId ?? '')
    const diagnosisId = String(req.body?.diagnosisId ?? '')
    if (!plantId || plantId.includes('/') || !/^[A-Za-z0-9]{10,40}$/.test(diagnosisId)) {
      return res.status(400).json({ error: 'plantId and diagnosisId are required' })
    }

    const plantRef = db.collection('plants').doc(plantId)
    const plantSnap = await plantRef.get()
    const zoneSnap = plantSnap.exists ? await loadOwnedZone(db, plantSnap.data().zoneId, req.user) : null
    if (!zoneSnap) return res.status(403).json({ error: 'Forbidden' })

    // A taken ID is refused before anything below touches the photo at its path, which belongs
    // to the saved diagnosis.
    const ref = db.collection('plantDiagnoses').doc(diagnosisId)
    if ((await ref.get()).exists) return res.status(409).json({ error: 'That diagnosis already exists' })

    const storagePath = `plantDiagnoses/${uid}/${diagnosisId}.jpg`
    const file = bucket.file(storagePath)
    const discard = () => file.delete({ ignoreNotFound: true }).catch(() => {})

    let jpeg = null, token = null
    try {
      const [meta] = await file.getMetadata()
      // Firebase client uploads come with a download token. Reuse it rather than replace it:
      // replacing it would break the imageUrl of a request with the same ID that saved first.
      token = String(meta.metadata?.firebaseStorageDownloadTokens ?? '').split(',')[0] || null
      if (Number(meta.size) <= MAX_IMAGE_BYTES) [jpeg] = await file.download()
    } catch { /* not uploaded */ }
    if (!isJpeg(jpeg)) {
      await discard()
      return res.status(400).json({ error: 'Use a JPEG photo under 1.5 MB' })
    }

    if (!aiEnabled()) {
      await discard()
      return res.json({ source: 'fallback', reason: 'disabled' })
    }

    const quota = await reserveAi(db, uid, 'diagnosis').catch((e) => {
      console.warn('[ai] plant-diagnosis quota check failed:', e.message)
      return null
    })
    if (!quota?.ok) {
      await discard()
      return res.json({ source: 'fallback', reason: quota ? 'limit' : 'error' })
    }

    let doc
    try {
      const plant = plantSnap.data(), zone = zoneSnap.data()
      const { result, meta } = await diagnosePlantImage({
        jpeg,
        context: {
          species: plant.species || plant.plantName || null,
          preferred: {
            moisture: [plant.preferredMoistureMin ?? null, plant.preferredMoistureMax ?? null],
            humidity: [plant.preferredHumidityMin ?? null, plant.preferredHumidityMax ?? null],
            temperature: [plant.preferredTemperatureMin ?? null, plant.preferredTemperatureMax ?? null],
            light: plant.preferredLightCondition ?? null,
          },
          latest: {
            moisturePct: zone.latestMoisture ?? null, humidityPct: zone.latestHumid ?? null,
            temperatureC: zone.latestTemp ?? null, lightPct: zone.latestLight ?? null,
          },
        },
      })

      // The plant may have been deleted while the model was thinking; don't leave an orphan.
      if (!(await plantRef.get()).exists) throw new Error('plant was deleted')
      // Nor a diagnosis whose photo is gone: a client that stopped waiting (mobile times out at
      // 45 s; a rate-limited model can take longer) deletes it.
      if (!(await file.exists())[0]) throw new Error('photo was removed')

      // Same token-URL trick as cameraSnapshots.js, so both apps can show the image directly.
      if (!token) {
        token = randomUUID()
        await file.setMetadata({ metadata: { firebaseStorageDownloadTokens: token } })
      }
      doc = {
        userId: uid, plantId, zoneId: zoneSnap.id, storagePath,
        imageUrl: `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(storagePath)}?alt=media&token=${token}`,
        model: meta.model, promptV: meta.promptV,
        // Made by an admin in a customer's zone: the customer's record, kept if the admin's account is deleted
        ...(!isMember(zoneSnap.data(), uid) && { byAdmin: true }),
        ...result,
      }
      await ref.create({ ...doc, createdAt: FieldValue.serverTimestamp() })  // create: never overwrite another doc
    } catch (aiErr) {
      // A parallel request with the same ID saved first: the photo is now that diagnosis's.
      if (aiErr.code === ALREADY_EXISTS) return res.status(409).json({ error: 'That diagnosis already exists' })
      console.warn('[ai] plant-diagnosis fallback:', aiErr.message)
      await discard()
      return res.json({ source: 'fallback', reason: 'error' })
    }

    // Saved. Keep the newest KEEP_PER_PLANT; best effort, a failure here doesn't fail the diagnosis.
    try {
      const all = await db.collection('plantDiagnoses').where('plantId', '==', plantId).get()
      const old = all.docs
        .sort((a, b) => (b.data().createdAt?.toMillis() ?? 0) - (a.data().createdAt?.toMillis() ?? 0))
        .slice(KEEP_PER_PLANT)
      for (const d of old) {
        if (d.data().storagePath) await bucket.file(d.data().storagePath).delete({ ignoreNotFound: true })
        await d.ref.delete()
      }
    } catch (e) {
      console.warn('[ai] plant-diagnosis prune failed:', e.message)
    }

    return res.json({ source: 'ai', remaining: quota.remaining, diagnosis: { id: diagnosisId, ...doc, createdAt: new Date().toISOString() } })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/ai/identify-plant ────────────────────────────────────────────
// Body: the photo itself (Content-Type image/jpeg or image/png, ≤ 4 MB).
// → { source: 'plantnet', results: [{ species, commonName, score }], remaining } (best first, [] = no match),
//   { source: 'unavailable', results: [] } without PLANTNET_API_KEY, or 429 { reason: 'limit' } when
//   the user's daily identifications are used up (they share Pl@ntNet's 500/day).
router.post('/identify-plant', verifyToken, express.raw({ type: ['image/jpeg', 'image/png'], limit: '4mb' }), async (req, res) => {
  if (!isPlantPhoto(req.body)) return res.status(400).json({ error: 'Send a JPEG or PNG photo.' })
  const key = process.env.PLANTNET_API_KEY
  if (!key) return res.json({ source: 'unavailable', results: [] })
  try {
    const quota = await reserveAi(getFirestore(), req.user.uid, 'identify')
    if (!quota.ok) return res.status(429).json({ reason: 'limit', error: "You've used today's photo identifications. Try again tomorrow." })
    res.json({ source: 'plantnet', remaining: quota.remaining, results: await identifyPlant(key, req.body, req.headers['content-type']) })
  } catch (err) {
    console.warn('[ai] identify-plant failed:', err.message)
    res.status(502).json({ error: 'Plant identification failed. Try again later.' })
  }
})

// ── GET /api/ai/usage ───────────────────────────────────────────────────────
// → { day, limits: { summary, plan, profile, identify, diagnosis }, used: { same keys } }
// Today's (UTC) AI use for the signed-in user; the apps show "N left today" from it.
router.get('/usage', verifyToken, async (req, res) => {
  try {
    res.json(await aiUsage(getFirestore(), req.user.uid))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
