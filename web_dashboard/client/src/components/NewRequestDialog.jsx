import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../context/AuthContext'
import Dialog from './ui/Dialog'
import TextField from './ui/TextField'
import Icon from './ui/Icon'
import { SUPPORT_KINDS, SUPPORT_LIMITS } from '../lib/support'
import { createSupportRequest } from '../lib/supportApi'

// A customer asks GrowNex staff for help: set something up, or look at a problem.
export default function NewRequestDialog({ onClose }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [kind, setKind] = useState('setup')
  const [zones, setZones] = useState([])
  const [zoneId, setZoneId] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    getDocs(query(collection(db, 'zones'), where('memberIds', 'array-contains', user.uid)))
      .then(snap => setZones(snap.docs.map(d => ({ id: d.id, name: d.data().zoneName }))))
      .catch(() => setZones([]))
  }, [user.uid])

  async function send() {
    setBusy(true)
    setError(null)
    const res = await createSupportRequest(user, { kind, zoneId: zoneId || null, subject, message, phone })
    setBusy(false)
    if (res.error) return setError(res.error)
    onClose()
    navigate(`/help/${res.id}`)
  }

  return (
    <Dialog
      icon="support_agent"
      title="Ask GrowNex for help"
      size="md"
      busy={busy}
      onClose={onClose}
      actions={<>
        <button onClick={onClose} disabled={busy} className="btn-text">Cancel</button>
        <button onClick={send} disabled={busy || !subject.trim() || !message.trim()} className="btn-filled">
          {busy ? 'Sending…' : 'Send'}
        </button>
      </>}
    >
      <div className="space-y-4">
        <div role="group" aria-label="What do you need?" className="segmented">
          {Object.entries(SUPPORT_KINDS).map(([k, label]) => (
            <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k}>
              {kind === k && <Icon name="check" className="max-sm:hidden" />}{label}
            </button>
          ))}
        </div>
        <TextField as="select" label="Zone (optional)" value={zoneId} onChange={e => setZoneId(e.target.value)}>
          <option value="">No particular zone</option>
          {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
        </TextField>
        <TextField label="Subject" value={subject} onChange={e => setSubject(e.target.value)} maxLength={SUPPORT_LIMITS.subject} autoFocus />
        <TextField as="textarea" label="What's going on?" rows={4} value={message} onChange={e => setMessage(e.target.value)}
          maxLength={SUPPORT_LIMITS.message} support={kind === 'setup' ? 'Which boards and plants, and where they are.' : 'What you expected, and what happens instead.'} />
        <TextField label="Phone (optional)" type="tel" value={phone} onChange={e => setPhone(e.target.value)} maxLength={SUPPORT_LIMITS.phone}
          support="If you'd rather we call you." />
        {error && <p className="banner banner-error"><Icon name="error" />{error}</p>}
      </div>
    </Dialog>
  )
}
