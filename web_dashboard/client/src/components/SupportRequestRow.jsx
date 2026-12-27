import { Link } from 'react-router-dom'
import Icon from './ui/Icon'
import { SUPPORT_KINDS, STATUS_LABELS, awaitingReply } from '../lib/support'
import { formatRelative } from '../hooks/useNotifications'

const STATUS_TONE = {
  open: 'bg-secondary-container text-on-secondary-container',
  in_progress: 'bg-tertiary-container text-on-tertiary-container',
  resolved: 'bg-surface-container-high text-on-surface-variant',
}

export const StatusTag = ({ status }) => (
  <span className={`tag ${STATUS_TONE[status] ?? STATUS_TONE.open}`}>{STATUS_LABELS[status] ?? status}</span>
)

// One help request in a list: the customer's own on /help, every customer's in the admin inbox.
export default function SupportRequestRow({ r, viewerIsAdmin }) {
  const owed = awaitingReply(r, viewerIsAdmin)
  return (
    <Link to={`/help/${r.id}`} className="state-layer list-row">
      <span className="list-icon"><Icon name={r.kind === 'setup' ? 'build' : 'report'} /></span>
      <span className="flex-1 min-w-0">
        <span className="block text-body-lg text-on-surface sm:truncate max-sm:line-clamp-2 break-words">{r.subject}</span>
        <span className="block text-body-sm text-on-surface-variant sm:truncate max-sm:line-clamp-2 break-words">
          {viewerIsAdmin ? `${r.userEmail} · ` : ''}{SUPPORT_KINDS[r.kind] ?? r.kind}
          {r.zoneName ? ` · ${r.zoneName}` : ''}
          {r.lastMessageAt ? ` · ${formatRelative(r.lastMessageAt)}` : ''}
        </span>
      </span>
      <span className="flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
        {owed && <span className="tag bg-warning-container text-on-warning-container">{viewerIsAdmin ? 'Awaiting reply' : 'New reply'}</span>}
        <StatusTag status={r.status} />
      </span>
    </Link>
  )
}
