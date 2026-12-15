import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { collection, doc, getDoc, onSnapshot, orderBy, query } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../context/AuthContext'
import PageHeader from '../components/layout/PageHeader'
import Loading from '../components/ui/Loading'
import EmptyState from '../components/ui/EmptyState'
import Icon from '../components/ui/Icon'
import TextField from '../components/ui/TextField'
import { StatusTag } from '../components/SupportRequestRow'
import { SUPPORT_KINDS, STATUS_LABELS, SUPPORT_LIMITS } from '../lib/support'
import { postSupportMessage, updateSupportRequest } from '../lib/supportApi'
import { formatRelative } from '../hooks/useNotifications'

// One help request as a conversation, for the customer and for admins (who also get the status and
// assignment controls). Mobile: screens/help/support_thread_screen.dart.
export default function SupportThreadPage() {
  const { id } = useParams()
  const { user, isAdmin } = useAuth()
  const [request, setRequest] = useState(undefined)  // undefined = loading, null = missing or refused
  const [messages, setMessages] = useState([])
  const [zoneExists, setZoneExists] = useState(false)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(null)  // 'send' | 'status' | 'assign'
  const [error, setError] = useState(null)

  useEffect(() => onSnapshot(doc(db, 'supportRequests', id),
    snap => setRequest(snap.exists() ? { id: snap.id, ...snap.data() } : null),
    () => setRequest(null)), [id])
  useEffect(() => onSnapshot(query(collection(db, 'supportRequests', id, 'messages'), orderBy('createdAt')),
    snap => setMessages(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    () => setMessages([])), [id])
  // The zone may have been deleted since: then its name is shown without a link
  const zoneId = request?.zoneId
  useEffect(() => {
    if (!zoneId) return
    getDoc(doc(db, 'zones', zoneId)).then(s => setZoneExists(s.exists())).catch(() => setZoneExists(false))
  }, [zoneId])

  if (request === undefined) return <Loading />
  if (!request) {
    return (
      <div>
        <PageHeader title="Request not found" back="/help" />
        <EmptyState icon="search_off" title="This request isn't available" body="It may have been deleted." />
      </div>
    )
  }

  const staffView = isAdmin && request.userId !== user.uid
  const run = async (what, call) => {
    setBusy(what)
    setError(null)
    const res = await call()
    setBusy(null)
    if (res.error) setError(res.error)
    return !res.error
  }
  const send = async () => {
    if (await run('send', () => postSupportMessage(user, id, reply))) setReply('')
  }

  return (
    <div className="max-w-3xl">
      <PageHeader back={staffView ? '/admin/support' : '/help'} title={request.subject}
        subtitle={SUPPORT_KINDS[request.kind] ?? request.kind}>
        <StatusTag status={request.status} />
      </PageHeader>

      {isAdmin && (
        <div className="card-outlined p-4 mb-6 space-y-3">
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-body-md">
            <span><Icon name="person" /> {request.userEmail}</span>
            {request.phone && <a href={`tel:${request.phone}`} className="text-primary"><Icon name="call" /> {request.phone}</a>}
            {request.zoneName && (zoneExists
              ? <Link to={`/zones/${request.zoneId}`} className="text-primary"><Icon name="yard" /> {request.zoneName}</Link>
              : <span><Icon name="yard" /> {request.zoneName}</span>)}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Status" className="segmented">
              {Object.entries(STATUS_LABELS).map(([s, label]) => (
                <button key={s} disabled={busy !== null} aria-pressed={request.status === s}
                  onClick={() => request.status !== s && run('status', () => updateSupportRequest(user, id, { status: s }))}>
                  {request.status === s && <Icon name="check" />}{label}
                </button>
              ))}
            </div>
            {request.assignedTo === user.uid ? (
              <button onClick={() => run('assign', () => updateSupportRequest(user, id, { assign: false }))} disabled={busy !== null} className="btn-text">
                <Icon name="person_remove" />Release
              </button>
            ) : (
              <button onClick={() => run('assign', () => updateSupportRequest(user, id, { assign: true }))} disabled={busy !== null} className="btn-tonal">
                <Icon name="assignment_ind" />Take
              </button>
            )}
            <span className="text-body-sm text-on-surface-variant">
              {request.assignedEmail ? `Assigned to ${request.assignedTo === user.uid ? 'you' : request.assignedEmail}` : 'Unassigned'}
            </span>
          </div>
        </div>
      )}
      {!isAdmin && request.zoneName && (
        <p className="text-body-md text-on-surface-variant mb-4">
          About {zoneExists ? <Link to={`/zones/${request.zoneId}`} className="text-primary">{request.zoneName}</Link> : request.zoneName}
        </p>
      )}

      <ol className="space-y-3 mb-6">
        {messages.map(m => {
          const mine = m.authorId === user.uid
          return (
            <li key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-xl px-4 py-3 ${mine ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container-high text-on-surface'}`}>
                <p className="text-label-md opacity-80 mb-1">
                  {m.fromAdmin ? `GrowNex support${isAdmin ? ` · ${m.authorEmail}` : ''}` : (mine ? 'You' : m.authorEmail)}
                  {m.createdAt && ` · ${formatRelative(m.createdAt)}`}
                </p>
                <p className="text-body-md whitespace-pre-wrap break-words">{m.text}</p>
              </div>
            </li>
          )
        })}
      </ol>

      {error && <p className="banner banner-error mb-3"><Icon name="error" />{error}</p>}
      <div className="flex items-start gap-2">
        <TextField as="textarea" rows={3} label="Reply" value={reply} onChange={e => setReply(e.target.value)}
          maxLength={SUPPORT_LIMITS.message} className="flex-1 min-w-0"
          support={!staffView && request.status === 'resolved' ? 'Replying reopens this request.' : undefined} />
        <button onClick={send} disabled={busy !== null || !reply.trim()} className="btn-filled mt-2">
          <Icon name="send" />{busy === 'send' ? 'Sending…' : 'Send'}
        </button>
      </div>
    </div>
  )
}
