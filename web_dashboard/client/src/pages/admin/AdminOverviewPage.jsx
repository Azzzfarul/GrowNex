import { useCallback, useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '../../firebase'
import Icon from '../../components/ui/Icon'
import Loading from '../../components/ui/Loading'
import StatusLabel from '../../components/ui/StatusLabel'
import SupportRequestRow from '../../components/SupportRequestRow'
import { overviewCounts } from '../../lib/admin'
import { sortRequests } from '../../lib/support'

// One-shot reads of every zone, board and unresolved request, plus the account list.
export async function loadSystem() {
  const [zones, devices, requests] = await Promise.all([
    getDocs(collection(db, 'zones')),
    getDocs(collection(db, 'devices')),
    getDocs(query(collection(db, 'supportRequests'), where('status', 'in', ['open', 'in_progress']))),
  ])
  const rows = (snap) => snap.docs.map(d => ({ id: d.id, ...d.data() }))
  return { zones: rows(zones), devices: rows(devices), requests: sortRequests(rows(requests)) }
}

const Stat = ({ label, value, tone = '' }) => (
  <div className={`card-filled p-4 ${tone}`}>
    <p className="text-label-lg opacity-80">{label}</p>
    <p className="text-display-sm">{value}</p>
  </div>
)

export default function AdminOverviewPage() {
  const { users, reloadUsers, emailOf } = useOutletContext()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const refresh = useCallback(() => {
    setError(null)
    loadSystem().then(setData).catch(err => setError(err.message))
  }, [])
  useEffect(() => { refresh() }, [refresh])

  if (error) return <p className="banner banner-error"><Icon name="error" />{error}</p>
  if (!data || !users) return <Loading />
  const c = overviewCounts({ users, ...data })
  const troubled = data.zones.filter(z => z.status === 'critical' || z.status === 'attention')
  const offline = data.devices.filter(d => d.userId && d.status !== 'online')
  const openRequests = data.requests.filter(r => r.status !== 'resolved').slice(0, 8)

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button onClick={() => { refresh(); reloadUsers() }} className="btn-text"><Icon name="refresh" />Refresh</button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Users" value={c.users} />
        <Stat label="Open requests" value={c.openRequests} tone={c.openRequests ? 'bg-tertiary-container text-on-tertiary-container' : ''} />
        <Stat label="Zones critical / attention" value={`${c.zones.critical} / ${c.zones.attention}`}
          tone={c.zones.critical ? 'bg-error-container text-on-error-container' : ''} />
        <Stat label="Zones healthy / unknown" value={`${c.zones.healthy} / ${c.zones.unknown}`} />
        <Stat label="Boards online" value={c.devices.online} />
        <Stat label="Boards offline" value={c.devices.offline} tone={c.devices.offline ? 'bg-warning-container text-on-warning-container' : ''} />
        <Stat label="Boards unclaimed" value={c.devices.unclaimed} />
      </div>

      <section className="card-outlined p-4">
        <h3 className="card-title mb-2">Zones needing attention</h3>
        {troubled.length === 0 ? <p className="text-body-md text-on-surface-variant">None right now.</p> : troubled.map(z => (
          <Link key={z.id} to={`/zones/${z.id}`} className="state-layer list-row">
            <span className="flex-1 min-w-0">
              <span className="block text-body-lg truncate">{z.zoneName}</span>
              <span className="block text-body-sm text-on-surface-variant truncate">{emailOf(z.userId)}{z.alertSummary ? ` · ${z.alertSummary}` : ''}</span>
            </span>
            <StatusLabel status={z.status} />
          </Link>
        ))}
      </section>

      <section className="card-outlined p-4">
        <h3 className="card-title mb-2">Offline boards</h3>
        {offline.length === 0 ? <p className="text-body-md text-on-surface-variant">Every claimed board is online.</p> : offline.map(d => (
          <Link key={d.id} to={`/devices/${d.id}`} className="state-layer list-row">
            <span className="list-icon"><Icon name={d.deviceType === 'camera' ? 'photo_camera' : 'sensors'} /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-body-lg truncate">{d.deviceName || d.id}</span>
              <span className="block text-body-sm text-on-surface-variant truncate">{emailOf(d.userId)}</span>
            </span>
          </Link>
        ))}
      </section>

      <section className="card-outlined p-4">
        <h3 className="card-title mb-2">Newest open requests</h3>
        {openRequests.length === 0 ? <p className="text-body-md text-on-surface-variant">No open requests.</p>
          : openRequests.map(r => <SupportRequestRow key={r.id} r={r} viewerIsAdmin />)}
      </section>
    </div>
  )
}
