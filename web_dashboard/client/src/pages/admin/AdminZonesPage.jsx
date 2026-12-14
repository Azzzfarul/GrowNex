import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { collection, getDocs } from 'firebase/firestore'
import { db } from '../../firebase'
import Icon from '../../components/ui/Icon'
import Loading from '../../components/ui/Loading'
import StatusLabel from '../../components/ui/StatusLabel'

export default function AdminZonesPage() {
  const { emailOf } = useOutletContext()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const refresh = useCallback(() => {
    setError(null)
    Promise.all([getDocs(collection(db, 'zones')), getDocs(collection(db, 'plants'))])
      .then(([zones, plants]) => {
        const plantCounts = {}
        for (const p of plants.docs) plantCounts[p.data().zoneId] = (plantCounts[p.data().zoneId] ?? 0) + 1
        setData(zones.docs.map(d => ({ id: d.id, ...d.data(), plants: plantCounts[d.id] ?? 0 }))
          .sort((a, b) => (a.zoneName ?? '').localeCompare(b.zoneName ?? '')))
      })
      .catch(err => setError(err.message))
  }, [])
  useEffect(() => { refresh() }, [refresh])

  if (error) return <p className="banner banner-error"><Icon name="error" />{error}</p>
  if (!data) return <Loading />
  return (
    <div>
      <div className="flex justify-end mb-2"><button onClick={refresh} className="btn-text"><Icon name="refresh" />Refresh</button></div>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Zone</th><th>Owner</th><th>Status</th><th>Board</th><th>Plants</th><th /></tr></thead>
          <tbody>
            {data.map(z => (
              <tr key={z.id} role="link" tabIndex={0} onClick={() => navigate(`/zones/${z.id}`)}
                onKeyDown={e => e.key === 'Enter' && navigate(`/zones/${z.id}`)}>
                <td>{z.zoneName}</td>
                <td>{emailOf(z.userId)}</td>
                <td><StatusLabel status={z.status} /></td>
                <td>{!z.deviceId ? 'None' : z.deviceOnline ? 'Online' : 'Offline'}</td>
                <td>{z.plants}</td>
                <td>
                  <Link to={`/analytics?zone=${z.id}`} onClick={e => e.stopPropagation()} className="btn-text btn-sm">
                    <Icon name="monitoring" />Analytics
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
