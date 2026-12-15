// Help requests are written through the server (routes/support.js), which validates them and
// notifies the other side; the pages read them with live listeners. Each call resolves the
// server's JSON on success, or { error } with a message to show. Mobile: support_service.dart.
const API = import.meta.env.VITE_API_URL || ''

async function call(user, path, method, body) {
  try {
    const res = await fetch(`${API}/api/support${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
      body: JSON.stringify(body),
    })
    const json = await res.json().catch(() => ({}))
    return res.ok ? json : { error: json.error ?? `Request failed (${res.status})` }
  } catch {
    return { error: "Couldn't reach the server. Check that it's running." }
  }
}

// { kind, zoneId?, subject, message, phone? } → { id }
export const createSupportRequest = (user, body) => call(user, '', 'POST', body)
export const postSupportMessage = (user, id, text) => call(user, `/${id}/messages`, 'POST', { text })
// Admins: { status?, assign? }
export const updateSupportRequest = (user, id, changes) => call(user, `/${id}`, 'PATCH', changes)
