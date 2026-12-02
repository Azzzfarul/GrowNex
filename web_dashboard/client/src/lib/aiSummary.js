// Client for the AI endpoints on the Express server. Both functions degrade
// gracefully: on any network/HTTP error they resolve a "fallback"/"error" shape
// so callers keep showing the local rule-based text (describeTrend /
// buildOverviewSummary in AnalyticsPage.jsx).

import { downscaleToJpeg } from './photoUpload.js'
import { noteAiRemaining } from './aiUsage.js'

export const AI_SUMMARY_KINDS = ['overview', 'temperature', 'humidity', 'light', 'moisture']

const API = import.meta.env.VITE_API_URL || ''

async function postJson(path, idToken, payload) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(`${path} → ${res.status}`)
  return res.json()
}

// Today's limit reached ('limit'), AI off ('disabled'), or the call failed: what to tell the user.
export function aiFallbackMessage(reason) {
  if (reason === 'limit') return "You've used today's AI requests for this feature. They reset tomorrow."
  if (reason === 'disabled') return "AI isn't set up on the server."
  return "The AI couldn't answer just now. Try again in a moment."
}

/**
 * @param {string} idToken  Firebase ID token (user.getIdToken())
 * @param {object} payload  { zoneId, timeRange, labels, series, prefs, latest, plants, ruleResults, cacheOnly? }
 * @returns {Promise<{ source: string, reason?: string, summaries: object|null, advice: Array }>}
 *   source 'none' = no saved analysis (cacheOnly); advice: [{ severity, problem, detail, steps, fix }]
 */
export async function fetchAiSummary(idToken, payload) {
  try {
    const data = await postJson('/api/ai/analytics-summary', idToken, payload)
    noteAiRemaining('summary', data.remaining)
    return {
      source: data.source ?? 'fallback',
      reason: data.reason,
      summaries: data.summaries ?? null,
      advice: Array.isArray(data.advice) ? data.advice : [],
    }
  } catch {
    return { source: 'fallback', reason: 'error', summaries: null, advice: [] }
  }
}

/**
 * @param {string} idToken  Firebase ID token
 * @param {object} payload  { zoneId }
 * @returns {Promise<{ source: string, reason?: string, plan: object|null, rationale: Array }>}
 */
export async function fetchAutomationPlan(idToken, payload) {
  try {
    const data = await postJson('/api/ai/automation-plan', idToken, payload)
    noteAiRemaining('plan', data.remaining)
    return {
      source: data.source ?? 'fallback',
      reason: data.reason,
      plan: data.plan ?? null,
      rationale: Array.isArray(data.rationale) ? data.rationale : [],
    }
  } catch {
    return { source: 'error', plan: null, rationale: [] }
  }
}

/**
 * @param {string} idToken
 * @param {object} payload  { species, zoneType }
 * @returns {Promise<{ source: string, reason?: string, profile: object|null }>}
 */
export async function fetchPlantProfile(idToken, payload) {
  try {
    const data = await postJson('/api/ai/plant-profile', idToken, payload)
    noteAiRemaining('profile', data.remaining)
    return { source: data.source ?? 'fallback', reason: data.reason, profile: data.profile ?? null }
  } catch {
    return { source: 'error', profile: null }
  }
}

// Pl@ntNet species guesses for a plant photo (server: POST /api/ai/identify-plant, which holds the
// key). Resolves { results: [{ species, commonName, score }] } (best first; [] = no match) or { error }.
export async function identifyPlant(idToken, file) {
  try {
    const res = await fetch(`${API}/api/ai/identify-plant`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg', Authorization: `Bearer ${idToken}` },
      body: await downscaleToJpeg(file),
    })
    const data = await res.json().catch(() => ({}))
    noteAiRemaining('identify', data.reason === 'limit' ? 0 : data.remaining)
    if (!res.ok) return { error: data.error ?? `Identification failed (${res.status})` }
    if (data.source === 'unavailable') return { error: "Plant identification isn't set up on the server." }
    return { results: Array.isArray(data.results) ? data.results : [] }
  } catch {
    return { error: "Couldn't identify the photo. Check that the server is running." }
  }
}
