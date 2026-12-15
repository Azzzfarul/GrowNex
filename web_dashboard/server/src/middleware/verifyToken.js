import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

export default async function verifyToken(req, res, next) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing auth token' })
  }
  try {
    // checkRevoked: a disabled login, or one whose admin role was revoked, is refused at once
    const decoded = await getAuth().verifyIdToken(header.split(' ')[1], true)
    // The claim alone isn't enough, as in the rules' isAdmin(): if revoking the role or disabling the
    // login failed after the users/{uid} mirror was updated, the claim outlives it. Admins only pay this read.
    if (decoded.admin === true) {
      const profile = (await getFirestore().collection('users').doc(decoded.uid).get()).data()
      if (profile?.admin !== true || profile?.disabled === true) decoded.admin = false
    }
    req.user = decoded
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' })
  }
}
