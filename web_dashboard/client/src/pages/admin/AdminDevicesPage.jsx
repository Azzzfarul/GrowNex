import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { collection, getDocs } from 'firebase/firestore'
import { db } from '../../firebase'
import Icon from '../../components/ui/Icon'
import Loading from '../../components/ui/Loading'
import GiveDeviceDialog from '../../components/GiveDeviceDialog'
import { formatRelative } from '../../hooks/useNotifications'

export default function AdminDevicesPage() {
  const { users, emailOf } = useOutletContext()
  const navigate = useNavigate()
  const [data, setData] = useState(null)   // { devices, zoneNames }
  const [error, setError] = useState(null)
  const [giving, setGiving] = useState(null)

  const refresh = useCallback(() => {
    setError(null)
    Promise.all([getDocs(collection(db, 'devices')), getDocs(collection(db, 'zones'))])
      .then(([devices, zones]) => setData({
        devices: devices.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.id.localeCompare(b.id)),
        zoneNames: Object.fromEntries(zones.docs.map(z => [z.id, z.data().zoneName])),
      }))
      .catch(err => setError(err.message))
  }, [])
  useEffect(() => { refresh() }, [refresh])

  if (error) return <p className="banner banner-error"><Icon name="error" />{error}</p>
  if (!data || !users) return <Loading />
  return (
    <div>
      {giving && <GiveDeviceDialog device={giving} users={users} onClose={() => setGiving(null)} onDone={() => { setGiving(null); refresh() }} />}
      <div className="flex justify-end mb-2"><button onClick={refresh} className="btn-text"><Icon name="refresh" />Refresh</button></div>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Board</th><th>Type</th><th>Owner</th><th>Zone</th><th>Status</th><th>Last seen</th><th /></tr></thead>
          <tbody>
            {data.devices.map(d => (
              <tr key={d.id} role="link" tabIndex={0} onClick={() => navigate(`/devices/${d.id}`)}
                onKeyDown={e => e.key === 'Enter' && navigate(`/devices/${d.id}`)}>
                <td>
                  <span className="block text-body-lg">{d.deviceName || d.id}</span>
                  {d.deviceName && d.deviceName !== d.id && <span className="block text-body-sm font-mono text-on-surface-variant">{d.id}</span>}
                </td>
                <td className="capitalize">{d.deviceType ?? '—'}</td>
                <td>{d.userId ? emailOf(d.userId) : <span className="text-on-surface-variant">Unclaimed</span>}</td>
                <td>{d.assignedZoneId ? data.zoneNames[d.assignedZoneId] ?? '—' : '—'}</td>
                <td>{d.status === 'online' ? 'Online' : 'Offline'}</td>
                <td>{d.lastSync ? formatRelative(d.lastSync) : '—'}</td>
                <td>
                  {!d.userId && (
                    <button onClick={e => { e.stopPropagation(); setGiving(d) }} className="btn-tonal btn-sm">
                      <Icon name="person_add" />Give to customer
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
