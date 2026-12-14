import { useEffect, useState } from 'react'
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { db } from '../../firebase'
import Icon from '../../components/ui/Icon'
import Loading from '../../components/ui/Loading'
import EmptyState from '../../components/ui/EmptyState'
import SupportRequestRow from '../../components/SupportRequestRow'
import { awaitingReply } from '../../lib/support'

const FILTERS = {
  active: ['Active', r => r.status !== 'resolved'],
  awaiting: ['Awaiting reply', r => awaitingReply(r, true)],
  resolved: ['Resolved', r => r.status === 'resolved'],
  all: ['All', () => true],
}

// Every customer's help requests. Live: support traffic is small (unlike zones and boards).
export default function AdminSupportPage() {
  const [requests, setRequests] = useState(null)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('active')

  useEffect(() => onSnapshot(
    query(collection(db, 'supportRequests'), orderBy('lastMessageAt', 'desc'), limit(200)),
    snap => setRequests(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    err => setError(err.message),
  ), [])

  if (error) return <p className="banner banner-error"><Icon name="error" />{error}</p>
  if (!requests) return <Loading />
  const shown = requests.filter(FILTERS[filter][1])
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">
        {Object.entries(FILTERS).map(([k, [label, keep]]) => (
          <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k} className={`chip ${filter === k ? 'chip-selected' : ''}`}>
            {label} · {requests.filter(keep).length}
          </button>
        ))}
      </div>
      {shown.length === 0
        ? <EmptyState icon="inbox" title="Nothing here" body="No requests match this filter." />
        : <div className="card-outlined p-2">{shown.map(r => <SupportRequestRow key={r.id} r={r} viewerIsAdmin />)}</div>}
    </div>
  )
}
