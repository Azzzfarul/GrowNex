// The admin console's account management (server routes/admin.js). Each call resolves the
// server's JSON on success, or { error } with a message to show.
const API = import.meta.env.VITE_API_URL || ''

async function call(user, path, method = 'GET', body) {
  try {
    const res = await fetch(`${API}/api/admin${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
      body: body ? JSON.stringify(body) : undefined,
    })
    const json = await res.json().catch(() => ({}))
    return res.ok ? json : { error: json.error ?? `Request failed (${res.status})` }
  } catch {
    return { error: "Couldn't reach the server. Check that it's running." }
  }
}

// → { users: [{ uid, email, username, disabled, admin, createdAt, lastSignIn, zoneCount, deviceCount }] }
export const listUsers = (user) => call(user, '/users')
export const setUserDisabled = (user, uid, disabled) => call(user, `/users/${uid}/disabled`, 'POST', { disabled })
export const setUserAdmin = (user, uid, admin) => call(user, `/users/${uid}/admin`, 'POST', { admin })
export const deleteUser = (user, uid) => call(user, `/users/${uid}`, 'DELETE')
