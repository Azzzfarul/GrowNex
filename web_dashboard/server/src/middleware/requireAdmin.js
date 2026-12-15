import { isAdmin } from '../services/zoneMembers.js'

// After verifyToken: only admins (custom claim admin: true) get through.
export default function requireAdmin(req, res, next) {
  if (!isAdmin(req.user)) return res.status(403).json({ error: 'Admins only.' })
  next()
}
