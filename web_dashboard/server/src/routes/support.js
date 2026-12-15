// Help requests: a customer asks GrowNex staff (admins) to set something up or fix a problem, and
// both sides talk in a thread. Written only here (validated, then notify()); both apps read them
// with live listeners (security rules: the customer and admins).
//   supportRequests/{id}             { userId, userEmail, kind, zoneId, zoneName, subject, phone, status,
//                                      assignedTo, assignedEmail, createdAt, updatedAt, lastMessageAt, lastMessageFrom }
//   supportRequests/{id}/messages/{} { authorId, authorEmail, fromAdmin, text, createdAt }
import { Router } from 'express'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import verifyToken from '../middleware/verifyToken.js'
import { isAdmin, canUseZone } from '../services/zoneMembers.js'
import { adminUids } from '../services/adminRole.js'
import { notify } from '../services/notifications.js'
import { reserveAi } from '../services/aiQuota.js'
import { parseNewRequest, parseMessage, parseUpdate, SUPPORT_LIMITS } from '../services/support.js'

const router = Router()
const requests = () => getFirestore().collection('supportRequests')
const preview = (t) => (t.length > 140 ? `${t.slice(0, 139)}…` : t)
// A customer's unresolved requests: new requests and replies that reopen one both stay under the cap.
const openCount = async (uid) => (await requests().where('userId', '==', uid).get()).docs.filter(d => d.data().status !== 'resolved').length
const TOO_MANY_OPEN = { error: `You already have ${SUPPORT_LIMITS.open} open requests. Add to one of those instead.` }
const TOO_MANY_TODAY = { error: "You've sent a lot of messages today. Please try again tomorrow." }
// Takes one of the customer's posts for today, counted with the AI uses in aiQuota/{uid} (a transaction,
// so parallel posts can't all pass). Called right before the write.
const reservePost = (uid) => reserveAi(getFirestore(), uid, 'support', { max: SUPPORT_LIMITS.daily })
const STATUS_TITLES = { open: 'Request reopened', in_progress: 'Your request is being handled', resolved: 'Request resolved' }

// Awaited so the notification exists when the route answers; notify() never throws.
const tell = (uids, requestId, title, message) =>
  Promise.all(uids.map(userId => notify({ userId, type: 'support', severity: 'info', requestId, title, message })))
// Every admin but the one acting (an admin may also be a customer). Called after the write has
// committed, so it never throws: a 500 there would make the user resend and duplicate it.
const otherAdmins = async (uid) => {
  try {
    return (await adminUids()).filter(id => id !== uid)
  } catch (err) {
    console.error('[support] admin lookup failed:', err.message)
    return []
  }
}

// POST /api/support { kind, zoneId?, subject, message, phone? } — a customer opens a request.
router.post('/', verifyToken, async (req, res) => {
  const { value, error } = parseNewRequest(req.body)
  if (error) return res.status(400).json({ error })
  try {
    const db = getFirestore()
    let zoneName = null
    if (value.zoneId) {
      const zone = await db.collection('zones').doc(value.zoneId).get()
      if (!zone.exists || !canUseZone(zone.data(), req.user)) return res.status(403).json({ error: "That zone isn't one of yours." })
      zoneName = zone.data().zoneName ?? null
    }
    if (await openCount(req.user.uid) >= SUPPORT_LIMITS.open) return res.status(409).json(TOO_MANY_OPEN)
    if (!(await reservePost(req.user.uid)).ok) return res.status(429).json(TOO_MANY_TODAY)

    const ref = requests().doc()
    const now = FieldValue.serverTimestamp()
    const email = req.user.email ?? ''
    const batch = db.batch()
    batch.set(ref, {
      userId: req.user.uid, userEmail: email, kind: value.kind, zoneId: value.zoneId, zoneName,
      subject: value.subject, phone: value.phone, status: 'open', assignedTo: null, assignedEmail: null,
      createdAt: now, updatedAt: now, lastMessageAt: now, lastMessageFrom: 'customer',
    })
    batch.set(ref.collection('messages').doc(), { authorId: req.user.uid, authorEmail: email, fromAdmin: false, text: value.message, createdAt: now })
    await batch.commit()
    await tell(await otherAdmins(req.user.uid), ref.id, 'New help request', `${email || 'A customer'}: ${value.subject}`)
    res.status(201).json({ id: ref.id })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/support/:id/messages { text } — the request's customer or an admin replies.
router.post('/:id/messages', verifyToken, async (req, res) => {
  const { value: text, error } = parseMessage(req.body)
  if (error) return res.status(400).json({ error })
  try {
    const db = getFirestore()
    const ref = requests().doc(req.params.id)
    const snap = await ref.get()
    if (!snap.exists) return res.status(404).json({ error: 'Request not found.' })
    const r = snap.data()
    // The customer always writes as the customer, even when they are an admin too.
    const fromAdmin = r.userId !== req.user.uid
    if (fromAdmin && !isAdmin(req.user)) return res.status(403).json({ error: 'Forbidden' })
    if (!fromAdmin) {
      if (r.status === 'resolved' && await openCount(req.user.uid) >= SUPPORT_LIMITS.open) return res.status(409).json(TOO_MANY_OPEN)
      if (!(await reservePost(req.user.uid)).ok) return res.status(429).json(TOO_MANY_TODAY)
    }

    const now = FieldValue.serverTimestamp()
    const msgRef = ref.collection('messages').doc()
    const batch = db.batch()
    batch.set(msgRef, { authorId: req.user.uid, authorEmail: req.user.email ?? '', fromAdmin, text, createdAt: now })
    batch.update(ref, {
      lastMessageAt: now, updatedAt: now, lastMessageFrom: fromAdmin ? 'admin' : 'customer',
      // Writing again after it was resolved means it isn't solved after all
      ...(!fromAdmin && r.status === 'resolved' && { status: 'open' }),
    })
    await batch.commit()

    if (fromAdmin) await tell([r.userId], ref.id, 'GrowNex support replied', `${r.subject}: ${preview(text)}`)
    else {
      // The admin who took it, while they still are one (the role can be revoked, the account deleted); else every admin
      const admins = await otherAdmins(req.user.uid)
      await tell(admins.includes(r.assignedTo) ? [r.assignedTo] : admins, ref.id, 'Customer replied', `${r.userEmail || r.subject}: ${preview(text)}`)
    }
    res.status(201).json({ id: msgRef.id })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// PATCH /api/support/:id { status?, assign? } — admins move a request along or take it.
router.patch('/:id', verifyToken, async (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ error: 'Only GrowNex staff can change a request.' })
  const { value, error } = parseUpdate(req.body)
  if (error) return res.status(400).json({ error })
  try {
    const ref = requests().doc(req.params.id)
    const snap = await ref.get()
    if (!snap.exists) return res.status(404).json({ error: 'Request not found.' })
    const r = snap.data()
    const update = { updatedAt: FieldValue.serverTimestamp() }
    if ('assign' in value) {
      Object.assign(update, value.assign
        ? { assignedTo: req.user.uid, assignedEmail: req.user.email ?? '' }
        : { assignedTo: null, assignedEmail: null })
    }
    if (value.status) update.status = value.status
    await ref.update(update)
    if (value.status && value.status !== r.status) await tell([r.userId], ref.id, STATUS_TITLES[value.status], r.subject)
    res.json({})
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
