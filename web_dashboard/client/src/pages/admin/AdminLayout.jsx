import { useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useOutletContext } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/layout/PageHeader'
import Icon from '../../components/ui/Icon'
import { listUsers } from '../../lib/adminApi'

const TABS = [['/admin', 'Overview', 'dashboard'], ['/admin/users', 'Users', 'group'], ['/admin/zones', 'Zones', 'yard'],
  ['/admin/devices', 'Devices', 'router'], ['/admin/support', 'Support', 'support_agent']]

// The admin console (web only; AdminRoute in App.jsx keeps everyone else out). The account list
// comes from the server once and is shared by the tabs (owner emails); zones and boards are read
// once per page with a Refresh button, never live: every zone doc changes every 5 minutes.
export default function AdminLayout() {
  const parent = useOutletContext()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const [users, setUsers] = useState(null)
  const [usersError, setUsersError] = useState(null)

  const reloadUsers = useCallback(async () => {
    const res = await listUsers(user)
    if (res.error) setUsersError(res.error)
    else { setUsers(res.users); setUsersError(null) }
  }, [user])
  useEffect(() => { reloadUsers() }, [reloadUsers])

  const emailOf = (uid) => users?.find(u => u.uid === uid)?.email ?? (uid ? uid.slice(0, 8) + '…' : '—')
  const active = (to) => (to === '/admin' ? pathname === '/admin' : pathname.startsWith(to))

  return (
    <div>
      <PageHeader title="Admin" subtitle="Every GrowNex customer, zone, board and help request." />
      <div role="tablist" className="flex border-b border-outline-variant mb-6 overflow-x-auto -mt-2">
        {TABS.map(([to, label, icon]) => (
          <Link key={to} to={to} role="tab" aria-selected={active(to)} className="tab">
            <Icon name={icon} filled={active(to)} />{label}
          </Link>
        ))}
      </div>
      {usersError && <p className="banner banner-error mb-4"><Icon name="error" />{usersError}</p>}
      <Outlet context={{ ...parent, users, reloadUsers, emailOf }} />
    </div>
  )
}
