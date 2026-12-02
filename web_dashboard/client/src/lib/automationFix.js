// "Fix with AI" on the Analytics page: an AI advice item may carry `fix`, automation settings the server
// already checked against the same rules as an automation plan (validateFix in server aiAnalytics.js).
// The user sees current → new and confirms; only these fields are written. Mobile: utils/automation_fix.dart.
import { scheduleList } from './schedules.js'

export const FIX_LABELS = {
  autoWateringEnabled: 'Auto watering',
  wateringThreshold: 'Moisture threshold',
  wateringSchedule: 'Watering times',
  wateringDuration: 'Watering duration',
  autoLightingEnabled: 'Auto lighting',
  lightingSchedule: 'Light schedule',
  autoFertilizingEnabled: 'Auto fertilizing',
  fertilizingSchedule: 'Fertilizing times',
  fertilizingDuration: 'Fertilizing duration',
}

export function fixValue(field, v) {
  if (field.startsWith('auto')) return v ? 'On' : 'Off'
  if (field.endsWith('Schedule')) return scheduleList(v).join(', ') || 'None'
  if (v == null) return '—'
  if (field.endsWith('Duration')) return `${v} s`
  return field === 'wateringThreshold' ? `${v}%` : String(v)
}

// [label, current, new] for each field the fix changes. current: the automationConfig doc (or null).
export const fixRows = (fix, current) =>
  Object.keys(fix ?? {}).filter(f => f in FIX_LABELS).map(f => [FIX_LABELS[f], fixValue(f, current?.[f]), fixValue(f, fix[f])])

// The merge write for automationConfig/{zoneId}: the fix's fields only, marked like an applied AI plan.
export const fixUpdate = (fix) => ({
  ...Object.fromEntries(Object.entries(fix ?? {}).filter(([f]) => f in FIX_LABELS)),
  aiRecommended: true,
})

// A stored value in the form the server compares (pickFixFields): lists for schedules, booleans for
// the switches, null for unset.
const norm = (f, v) => (f.endsWith('Schedule') ? scheduleList(v) : f.startsWith('auto') ? !!v : v ?? null)

// True when the zone's saved settings differ from the ones the AI checked its fixes against (the
// response's `basis`): someone changed them since, so the fix may no longer be valid. No basis: false.
export const settingsChanged = (basis, current) =>
  !!basis && Object.keys(FIX_LABELS).some(f => JSON.stringify(norm(f, basis[f])) !== JSON.stringify(norm(f, current?.[f])))
