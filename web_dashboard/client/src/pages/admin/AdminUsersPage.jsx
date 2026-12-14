import { useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import Loading from '../../components/ui/Loading'
import TextField from '../../components/ui/TextField'
import { formatRelative } from '../../hooks/useNotifications'

export default function AdminUsersPage() {
  const { users } = useOutletContext()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  if (!users) return <Loading />
  const q = search.trim().toLowerCase()
  const shown = users
    .filter(u => !q || u.email.toLowerCase().includes(q) || u.username.toLowerCase().includes(q))
    .sort((a, b) => a.email.localeCompare(b.email))

  return (
    <div>
      <TextField label="Search by email or name" value={search} onChange={e => setSearch(e.target.value)} className="max-w-sm mb-4" />
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>User</th><th>Zones</th><th>Boards</th><th>Last sign-in</th><th /></tr></thead>
          <tbody>
            {shown.map(u => (
              <tr key={u.uid} role="link" tabIndex={0} onClick={() => navigate(`/admin/users/${u.uid}`)}
                onKeyDown={e => e.key === 'Enter' && navigate(`/admin/users/${u.uid}`)}>
                <td>
                  <span className="block text-body-lg">{u.email}</span>
                  {u.username && <span className="block text-body-sm text-on-surface-variant">{u.username}</span>}
                </td>
                <td>{u.zoneCount}</td>
                <td>{u.deviceCount}</td>
                <td>{u.lastSignIn ? formatRelative(new Date(u.lastSignIn)) : 'Never'}</td>
                <td className="space-x-1 whitespace-nowrap">
                  {u.admin && <span className="tag bg-primary-container text-on-primary-container">Admin</span>}
                  {u.disabled && <span className="tag bg-error-container text-on-error-container">Disabled</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
