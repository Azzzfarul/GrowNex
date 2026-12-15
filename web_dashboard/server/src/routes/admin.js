// The admin console's account management (web only). Everything else an admin does goes through
// the security rules, like any user.
import { Router } from 'express'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { getAuth } from 'firebase-admin/auth'
import verifyToken from '../middleware/verifyToken.js'
import requireAdmin from '../middleware/requireAdmin.js'
import { setAdmin } from '../services/adminRole.js'
import { deleteAccount } from '../services/accountDeletion.js'

const router = Router()
router.use(verifyToken, requireAdmin)

const iso = (t) => (t ? new Date(t).toISOString() : null)
const fail = (res, err) => err.code === 'auth/user-not-found'
  ? res.status(404).json({ error: 'No such user.' })
  : res.status(500).json({ error: err.message })
// An admin manages their own account from Profile, like anyone: never lock yourself out here.
const notSelf = (req, res) => {
  if (req.params.uid !== req.user.uid) return true
  res.status(400).json({ error: "You can't do this to your own account here." })
  return false
}

// GET /api/admin/users — every account, with its profile and how many zones and boards it owns.
router.get('/users', async (_req, res) => {
  try {
    const db = getFirestore()
    const accounts = []
    let pageToken
    do {
      const page = await getAuth().listUsers(1000, pageToken)
      accounts.push(...page.users)
      pageToken = page.pageToken
    } while (pageToken)
    const [profiles, zones, devices] = await Promise.all([
      accounts.length ? db.getAll(...accounts.map(u => db.collection('users').doc(u.uid))) : [],
      db.collection('zones').select('userId').get(),
      db.collection('devices').select('userId').get(),
    ])
    const countBy = (snap) => {
      const counts = {}
      for (const d of snap.docs) { const id = d.get('userId'); if (id) counts[id] = (counts[id] ?? 0) + 1 }
      return counts
    }
    const zoneCounts = countBy(zones), deviceCounts = countBy(devices)
    res.json({
      users: accounts.map((u, i) => ({
        uid: u.uid,
        email: u.email ?? '',
        username: profiles[i]?.data()?.username ?? u.displayName ?? '',
        disabled: u.disabled,
        admin: u.customClaims?.admin === true,
        createdAt: iso(u.metadata.creationTime),
        lastSignIn: iso(u.metadata.lastSignInTime),
        zoneCount: zoneCounts[u.uid] ?? 0,
        deviceCount: deviceCounts[u.uid] ?? 0,
      })),
    })
  } catch (err) {
    fail(res, err)
  }
})

// POST /api/admin/users/:uid/disabled { disabled } — disabling also signs them out everywhere.
router.post('/users/:uid/disabled', async (req, res) => {
  const { disabled } = req.body ?? {}
  if (typeof disabled !== 'boolean') return res.status(400).json({ error: 'disabled must be true or false.' })
  if (!notSelf(req, res)) return
  try {
    // Mirrored for the security rules, which can't see that a token was revoked (see isAdmin()); first, and
    // revoking even after a failed step, so a partial failure leaves them locked out rather than in
    try {
      await getFirestore().collection('users').doc(req.params.uid).set({ disabled: disabled || FieldValue.delete() }, { merge: true })
      await getAuth().updateUser(req.params.uid, { disabled })
    } finally {
      if (disabled) await getAuth().revokeRefreshTokens(req.params.uid)
    }
    res.json({})
  } catch (err) {
    fail(res, err)
  }
})

// POST /api/admin/users/:uid/admin { admin } — takes effect at their next sign-in; revoking signs them out.
router.post('/users/:uid/admin', async (req, res) => {
  const { admin } = req.body ?? {}
  if (typeof admin !== 'boolean') return res.status(400).json({ error: 'admin must be true or false.' })
  if (!notSelf(req, res)) return
  try {
    await setAdmin(req.params.uid, admin)
    res.json({})
  } catch (err) {
    fail(res, err)
  }
})

// DELETE /api/admin/users/:uid — the same full cleanup as a user deleting their own account.
router.delete('/users/:uid', async (req, res) => {
  if (!notSelf(req, res)) return
  try {
    await getAuth().getUser(req.params.uid)
    await deleteAccount(req.params.uid)
    res.json({ success: true })
  } catch (err) {
    fail(res, err)
  }
})

export default router
