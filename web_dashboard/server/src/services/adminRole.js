// The admin role: custom claim admin: true (what the security rules and verifyToken see), mirrored
// to users/{uid}.admin so the server can find every admin to notify. Only the server writes either;
// the rules stop clients from touching users.admin.
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'

export async function setAdmin(uid, admin) {
  const auth = getAuth()
  const { admin: _old, ...claims } = (await auth.getUser(uid)).customClaims ?? {}
  try {
    // Mirror first, so a step failing after it leaves the rules refusing a revoked admin, not trusting them
    await getFirestore().collection('users').doc(uid).set({ admin: admin ? true : FieldValue.delete() }, { merge: true })
    await auth.setCustomUserClaims(uid, admin ? { ...claims, admin: true } : claims)
  } finally {
    // Even after a failed step: without this the old token keeps admin rights for up to an hour (it also signs them out everywhere).
    if (!admin) await auth.revokeRefreshTokens(uid)
  }
}

// Admins who can still act: a disabled login keeps users.admin but can't sign in (the rules' isAdmin() refuses it too)
export async function adminUids() {
  const snap = await getFirestore().collection('users').where('admin', '==', true).get()
  return snap.docs.filter(d => !d.data().disabled).map(d => d.id)
}
