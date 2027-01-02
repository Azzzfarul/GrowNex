// Prompt, validation and fallback for the plant-profile AI feature (Feature 1).
// Same discipline as aiAnalytics.js: model output is a suggestion — validate/clamp
// it, and there's always a non-AI path.

// ── helpers ─────────────────────────────────────────────────────────────────

function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)) }
function num(v) { return typeof v === 'number' && isFinite(v) ? v : null }
function str(v, max) {
  if (typeof v !== 'string') return null
  const s = v.trim()
  return s ? s.slice(0, max) : null
}

const LIGHT = ['low', 'medium', 'high']

// ── Feature 1: plant profile from species ───────────────────────────────────

// No example species next to commonName: the model copied the example for plants it knew less well.
// Naming the botanical species first keeps it on the plant a photo identification saved.
export function buildPlantProfileMessages({ species, zoneType }) {
  const context = zoneType === 'outdoor' ? 'an outdoor bed' : 'an indoor controlled grow'
  const system = [
    'You are a horticulture assistant. Given a plant species, return its typical preferred',
    `growing conditions for ${context}, as STRICT JSON only (no markdown):`,
    '{',
    '  "scientificName": string,      // REQUIRED, decide this first: the accepted botanical name (genus and species) of exactly the plant in the input',
    '  "commonName": string,          // REQUIRED, never empty: the usual English name of that scientificName; if you are not sure of one, repeat the scientificName',
    '  "confidence": "high"|"low",    // "low" if the species is ambiguous or unfamiliar',
    '  "preferredMoistureMin": number, "preferredMoistureMax": number,   // soil moisture % on the probe scale below',
    '  "preferredHumidityMin": number, "preferredHumidityMax": number,   // relative humidity %',
    '  "preferredTemperatureMin": number, "preferredTemperatureMax": number,  // °C',
    '  "preferredLightCondition": "low"|"medium"|"high",',
    '  "careNotes": string           // 4-6 plain sentences of practical care for this species:',
    '                                 //   watering habit, light placement, feeding, humidity/temp',
    '                                 //   quirks, common mistakes, and a seasonal note. Grower-friendly.',
    '                                 //   At most 800 characters, and consistent with the numbers above.',
    '}',
    'How the numbers are used: the app compares live sensor readings with them, alerts the grower when a reading',
    'leaves its range, and starts watering a little below preferredMoistureMin. So give the range in which the plant',
    'grows well, not the limits it survives and not a single ideal point: a range too narrow for normal day-to-day',
    'swings causes false alerts, one too wide hides real problems.',
    'Soil moisture is a capacitive probe reading, not volumetric water content: 0 is the probe in dry air, 100 is the',
    'probe in a glass of water. preferredMoistureMin is how dry the root zone may get before this plant should be',
    'watered; preferredMoistureMax is the wettest it should stay once excess water has drained. Rough bands:',
    '- soil must dry out between waterings (desert cacti, most succulents): within 10-40, never a max above 40',
    '- top of the soil dries between waterings (many tropical foliage plants, woody herbs): about 30-60',
    '- evenly moist (most vegetables, leafy herbs, fruiting plants): about 45-75',
    '- constantly moist or boggy (many ferns, marsh plants): about 60-85',
    'Place the species by its own needs; the bands are a guide, not values to copy.',
    'Assume a mature, vegetative plant. The input is a botanical name (often from a photo identification), or a common',
    'name in any language. A botanical name is exact: answer for that species (or its current synonym), never for a',
    'better-known relative or a plant with a similar name. If you don\'t know the species, use what is typical of its',
    'genus and set confidence to "low". If a common name is ambiguous (e.g. "pepper", "mint", "sage", "lily"), pick',
    'the most common cultivated interpretation.',
  ].join('\n')

  const user = JSON.stringify({ species, zoneType: zoneType ?? 'indoor' })
  return { system, user }
}

function titleCase(s) {
  return s.replace(/\s+/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase())
}

export function validatePlantProfile(obj, { species } = {}) {
  const clampPair = (minV, maxV, lo, hi) => {
    let a = num(minV), b = num(maxV)
    if (a == null || b == null) return [null, null]
    a = clamp(a, lo, hi); b = clamp(b, lo, hi)
    if (a >= b) return [null, null]
    return [Math.round(a * 10) / 10, Math.round(b * 10) / 10]
  }

  const [mMin, mMax] = clampPair(obj?.preferredMoistureMin, obj?.preferredMoistureMax, 0, 100)
  const [hMin, hMax] = clampPair(obj?.preferredHumidityMin, obj?.preferredHumidityMax, 0, 100)
  const [tMin, tMax] = clampPair(obj?.preferredTemperatureMin, obj?.preferredTemperatureMax, 0, 50)

  if (mMin == null && hMin == null && tMin == null) throw new Error('AI plant profile has no usable ranges')

  const common = str(obj?.commonName, 60) ?? (species ? titleCase(species).slice(0, 60) : null)
  const scientific = str(obj?.scientificName, 80)

  return {
    profile: {
      // Both names, as the apps show it ("Interpreted as …"): one plant has many common names, so
      // only the botanical one tells the user whether the AI judged the right species.
      commonName: scientific && common && scientific.toLowerCase() !== common.toLowerCase() ? `${common} (${scientific})` : common,
      confidence: obj?.confidence === 'low' ? 'low' : 'high',
      preferredMoistureMin: mMin, preferredMoistureMax: mMax,
      preferredHumidityMin: hMin, preferredHumidityMax: hMax,
      preferredTemperatureMin: tMin, preferredTemperatureMax: tMax,
      preferredLightCondition: LIGHT.includes(obj?.preferredLightCondition) ? obj.preferredLightCondition : 'medium',
      careNotes: str(obj?.careNotes, 900),
    },
  }
}
