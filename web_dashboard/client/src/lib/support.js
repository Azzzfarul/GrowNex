// Help requests (server routes/support.js). Mobile: utils/support.dart, same test cases.
export const SUPPORT_KINDS = { setup: 'Set this up for me', problem: 'Report a problem' }
export const STATUS_LABELS = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved' }
export const SUPPORT_LIMITS = { subject: 120, message: 2000, phone: 30 }  // the server's caps

// The other side wrote last and it isn't resolved: the viewer owes a reply.
export const awaitingReply = (request, viewerIsAdmin) =>
  request.status !== 'resolved' && request.lastMessageFrom === (viewerIsAdmin ? 'customer' : 'admin')

const millis = (t) => t?.toMillis?.() ?? 0
export const sortRequests = (list) => [...list].sort((a, b) => millis(b.lastMessageAt) - millis(a.lastMessageAt))

// Where a notification opens: its help request, else its zone.
export const notificationPath = (n) =>
  n.requestId ? `/help/${n.requestId}` : n.zoneId ? `/zones/${n.zoneId}` : null
