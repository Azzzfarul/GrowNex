import { getAuth } from 'firebase-admin/auth'

export default async function verifyToken(req, res, next) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing auth token' })
  }
  try {
    // checkRevoked: a disabled login, or one whose admin role was revoked, is refused at once
    const decoded = await getAuth().verifyIdToken(header.split(' ')[1], true)
    req.user = decoded
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' })
  }
}
