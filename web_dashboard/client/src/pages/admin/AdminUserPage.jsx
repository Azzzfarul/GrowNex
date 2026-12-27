import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '../../firebase'
import { useAuth } from '../../context/AuthContext'
import Dialog from '../../components/ui/Dialog'
import Icon from '../../components/ui/Icon'
import Loading from '../../components/ui/Loading'
import StatusLabel from '../../components/ui/StatusLabel'
import TextField from '../../components/ui/TextField'
import SupportRequestRow from '../../components/SupportRequestRow'
import { deleteUser, setUserAdmin, setUserDisabled } from '../../lib/adminApi'
import { sortRequests } from '../../lib/support'

const rows = (snap) => snap.docs.map(d => ({ id: d.id, ...d.data() }))

export default function AdminUserPage() {
  const { uid } = useParams()
  const { users, reloadUsers, openAddZone } = useOutletContext()
  const { user, resetPassword } = useAuth()
  const navigate = useNavigate()
  const [owned, setOwned] = useState(null)   // { zones, devices, requests }
  const [confirm, setConfirm] = useState(null)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  const load = useCallback(() => {
    const mine = (col) => getDocs(query(collection(db, col), where('userId', '==', uid)))
    Promise.all([mine('zones'), mine('devices'), mine('supportRequests')])
      .then(([zones, devices, requests]) => setOwned({ zones: rows(zones), devices: rows(devices), requests: sortRequests(rows(requests)) }))
      .catch(err => setError(err.message))
  }, [uid])
  useEffect(() => { load() }, [load])

  const target = users?.find(u => u.uid === uid)
  if (!users || !owned) return error ? <p className="banner banner-error"><Icon name="error" />{error}</p> : <Loading />
  if (!target) return <p className="banner banner-error"><Icon name="error" />No such user.</p>
  const self = uid === user.uid

  const ACTIONS = {
    disable: { icon: 'block', title: 'Disable this login?', button: 'Disable', run: () => setUserDisabled(user, uid, true),
      body: "They can't sign in until you enable the login again, and the server refuses them at once. An app they already have open keeps reaching their own zones for up to an hour. Their zones and boards keep running." },
    enable: { icon: 'check_circle', title: 'Enable this login?', button: 'Enable', run: () => setUserDisabled(user, uid, false),
      body: 'They can sign in again.' },
    grant: { icon: 'admin_panel_settings', title: 'Make this user an admin?', button: 'Make admin', run: () => setUserAdmin(user, uid, true),
      body: "They'll see and change every customer's zones, boards and accounts. It takes effect at their next sign-in." },
    revoke: { icon: 'remove_moderator', title: 'Remove admin?', button: 'Remove admin', run: () => setUserAdmin(user, uid, false),
      body: "They'll be signed out everywhere, and sign back in as a regular user." },
    reset: { icon: 'lock_reset', title: 'Send a password reset email?', button: 'Send', notice: `Reset email sent to ${target.email}.`,
      run: () => resetPassword(target.email).then(() => ({}), err => ({ error: err.message })),
      body: `${target.email} gets a link to choose a new password.` },
    remove: { icon: 'delete', title: 'Delete this account?', button: 'Delete', danger: true, confirmText: target.email,
      run: () => deleteUser(user, uid),
      body: 'This permanently deletes their login, zones, plants, boards, photos and help requests. This can\'t be undone.' },
  }
  const action = confirm && ACTIONS[confirm]

  async function runAction() {
    setBusy(true)
    setError(null)
    const res = await action.run()
    setBusy(false)
    if (res.error) return setError(res.error)
    setConfirm(null)
    setTyped('')
    if (confirm === 'remove') { await reloadUsers(); return navigate('/admin/users') }
    if (action.notice) setNotice(action.notice)
    reloadUsers()
  }

  return (
    <div className="space-y-6">
      {action && (
        <Dialog icon={action.icon} title={action.title} busy={busy} onClose={() => { setConfirm(null); setTyped(''); setError(null) }}
          actions={<>
            <button onClick={() => { setConfirm(null); setTyped(''); setError(null) }} disabled={busy} className="btn-text">Cancel</button>
            <button onClick={runAction} disabled={busy || (action.confirmText && typed.trim() !== action.confirmText)}
              className={action.danger ? 'btn-error' : 'btn-filled'}>{busy ? 'Working…' : action.button}</button>
          </>}>
          <p>{action.body}</p>
          {action.confirmText && (
            <TextField label={`Type ${action.confirmText} to confirm`} value={typed} onChange={e => setTyped(e.target.value)} className="mt-4" autoFocus />
          )}
          {error && <p className="banner banner-error mt-3"><Icon name="error" />{error}</p>}
        </Dialog>
      )}

      <div className="card-outlined p-4 flex flex-wrap items-start gap-4">
        <div className="flex-1 min-w-0">
          <Link to="/admin/users" className="text-label-lg text-primary"><Icon name="arrow_back" /> Users</Link>
          <p className="text-title-lg mt-1 max-sm:break-words">{target.email}</p>
          <p className="text-body-md text-on-surface-variant">
            {target.username || 'No name'} · joined {target.createdAt ? new Date(target.createdAt).toLocaleDateString() : '—'}
            {target.admin && ' · Admin'}{target.disabled && ' · Disabled'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => openAddZone({ uid, email: target.email })} className="btn-tonal"><Icon name="add" />Add zone for this customer</button>
          <button onClick={() => setConfirm('reset')} className="btn-outlined"><Icon name="lock_reset" />Reset password</button>
          {!self && <>
            <button onClick={() => setConfirm(target.disabled ? 'enable' : 'disable')} className="btn-outlined">
              <Icon name={target.disabled ? 'check_circle' : 'block'} />{target.disabled ? 'Enable' : 'Disable'}
            </button>
            <button onClick={() => setConfirm(target.admin ? 'revoke' : 'grant')} className="btn-outlined">
              <Icon name="admin_panel_settings" />{target.admin ? 'Remove admin' : 'Make admin'}
            </button>
            <button onClick={() => setConfirm('remove')} className="btn-outlined btn-danger"><Icon name="delete" />Delete</button>
          </>}
        </div>
      </div>
      {self && <p className="text-body-sm text-on-surface-variant">This is your own account: change it from Profile.</p>}
      {notice && <p className="banner banner-info"><Icon name="check" />{notice}</p>}

      <section className="card-outlined p-4">
        <h3 className="card-title mb-2">Zones</h3>
        {owned.zones.length === 0 ? <p className="text-body-md text-on-surface-variant">No zones.</p> : owned.zones.map(z => (
          <Link key={z.id} to={`/zones/${z.id}`} className="state-layer list-row">
            <span className="flex-1 min-w-0 text-body-lg truncate">{z.zoneName}</span>
            <StatusLabel status={z.status} />
          </Link>
        ))}
      </section>
      <section className="card-outlined p-4">
        <h3 className="card-title mb-2">Boards</h3>
        {owned.devices.length === 0 ? <p className="text-body-md text-on-surface-variant">No boards.</p> : owned.devices.map(d => (
          <Link key={d.id} to={`/devices/${d.id}`} className="state-layer list-row">
            <span className="list-icon"><Icon name={d.deviceType === 'camera' ? 'photo_camera' : 'sensors'} /></span>
            <span className="flex-1 min-w-0 text-body-lg truncate">{d.deviceName || d.id}</span>
            <span className="text-label-md text-on-surface-variant">{d.status === 'online' ? 'Online' : 'Offline'}</span>
          </Link>
        ))}
      </section>
      <section className="card-outlined p-4">
        <h3 className="card-title mb-2">Help requests</h3>
        {owned.requests.length === 0 ? <p className="text-body-md text-on-surface-variant">No requests.</p>
          : owned.requests.map(r => <SupportRequestRow key={r.id} r={r} viewerIsAdmin />)}
      </section>
    </div>
  )
}
