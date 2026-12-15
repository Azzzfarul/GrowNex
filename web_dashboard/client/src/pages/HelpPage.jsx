import { useEffect, useState } from 'react'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../context/AuthContext'
import PageHeader from '../components/layout/PageHeader'
import Loading from '../components/ui/Loading'
import EmptyState from '../components/ui/EmptyState'
import Icon from '../components/ui/Icon'
import NewRequestDialog from '../components/NewRequestDialog'
import SupportRequestRow from '../components/SupportRequestRow'
import { sortRequests } from '../lib/support'

// The customer's help requests. Mobile: screens/help/help_screen.dart.
export default function HelpPage() {
  const { user } = useAuth()
  const [requests, setRequests] = useState(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => onSnapshot(
    query(collection(db, 'supportRequests'), where('userId', '==', user.uid)),
    snap => setRequests(sortRequests(snap.docs.map(d => ({ id: d.id, ...d.data() })))),
    err => { console.error('Help requests listener failed:', err); setRequests([]) },
  ), [user.uid])

  const newButton = (
    <button onClick={() => setCreating(true)} className="btn-filled"><Icon name="add" />New request</button>
  )

  return (
    <div>
      <PageHeader title="Help" subtitle="Ask GrowNex to set things up for you, or tell us about a problem." actions={requests?.length > 0 && newButton} />
      {creating && <NewRequestDialog onClose={() => setCreating(false)} />}
      {requests === null ? <Loading /> : requests.length === 0 ? (
        <EmptyState icon="support_agent" title="No requests yet"
          body="We can set up your boards and plants for you, or look into anything that isn't working." action={newButton} />
      ) : (
        <div className="card-outlined p-2">
          {requests.map(r => <SupportRequestRow key={r.id} r={r} viewerIsAdmin={false} />)}
        </div>
      )}
    </div>
  )
}
