// Help requests (routes/support.js): what customers and admins send, checked before anything is
// written. Over-long text is refused, not cut: the apps cap their fields at the same lengths.
// daily: what a customer may send a day (new requests plus replies), so a script can't flood the admins
// or spend the Firestore write budget.
export const SUPPORT_LIMITS = { subject: 120, message: 2000, phone: 30, open: 5, daily: 30 }
export const KINDS = ['setup', 'problem']
export const STATUSES = ['open', 'in_progress', 'resolved']

const text = (v) => (typeof v === 'string' ? v.trim() : '')

export function parseNewRequest(body) {
  const b = body ?? {}
  if (!KINDS.includes(b.kind)) return { error: 'Choose what you need help with.' }
  const subject = text(b.subject), message = text(b.message), phone = text(b.phone) || null
  const zoneId = b.zoneId == null || b.zoneId === '' ? null : b.zoneId
  if (!subject || subject.length > SUPPORT_LIMITS.subject) return { error: `Add a subject of up to ${SUPPORT_LIMITS.subject} characters.` }
  if (!message || message.length > SUPPORT_LIMITS.message) return { error: `Describe it in up to ${SUPPORT_LIMITS.message} characters.` }
  if (phone && phone.length > SUPPORT_LIMITS.phone) return { error: `Use a phone number of up to ${SUPPORT_LIMITS.phone} characters.` }
  if (zoneId !== null && typeof zoneId !== 'string') return { error: 'Unknown zone.' }
  return { value: { kind: b.kind, zoneId, subject, message, phone } }
}

export function parseMessage(body) {
  const t = text(body?.text)
  if (!t || t.length > SUPPORT_LIMITS.message) return { error: `Write a message of up to ${SUPPORT_LIMITS.message} characters.` }
  return { value: t }
}

export function parseUpdate(body) {
  const b = body ?? {}, value = {}
  if ('status' in b) {
    if (!STATUSES.includes(b.status)) return { error: 'Unknown status.' }
    value.status = b.status
  }
  if ('assign' in b) {
    if (typeof b.assign !== 'boolean') return { error: 'assign must be true or false.' }
    value.assign = b.assign
  }
  if (!Object.keys(value).length) return { error: 'Nothing to change.' }
  return { value }
}
