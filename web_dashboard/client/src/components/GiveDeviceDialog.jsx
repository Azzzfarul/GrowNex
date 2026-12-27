import { useEffect, useState } from 'react'
import { collection, doc, getDocs, query, updateDoc, where } from 'firebase/firestore'
import { db } from '../firebase'
import Dialog from './ui/Dialog'
import TextField from './ui/TextField'
import Icon from './ui/Icon'
import { zonesWithout } from '../lib/admin'
import { zoneModules } from '../lib/modules'

// An admin gives an unclaimed board to a customer and, optionally, puts it in one of their zones.
// Order matters for the security rules: the board becomes the customer's first, then the zone may
// point at it, then the board at the zone.
export default function GiveDeviceDialog({ device, users, onClose, onDone }) {
  const camera = device.deviceType === 'camera'
  const [ownerUid, setOwnerUid] = useState('')
  const [zones, setZones] = useState([])
  const [zoneId, setZoneId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    setZoneId('')
    setZones([])
    if (!ownerUid) return
    getDocs(query(collection(db, 'zones'), where('userId', '==', ownerUid)))
      .then(snap => setZones(zonesWithout(snap.docs.map(d => ({ id: d.id, ...d.data() })), device.deviceType)))
      .catch(err => setError(err.message))
  }, [ownerUid, device.deviceType])

  async function give() {
    setBusy(true)
    setError(null)
    try {
      await updateDoc(doc(db, 'devices', device.id), { userId: ownerUid })
      if (zoneId) {
        await updateDoc(doc(db, 'zones', zoneId), camera
          ? { cameraDeviceId: device.id }
          : { deviceId: device.id, deviceOnline: device.status === 'online', ...zoneModules(device) })
        await updateDoc(doc(db, 'devices', device.id), { assignedZoneId: zoneId })
      }
      onDone()
    } catch (err) {
      setError(`Stopped: ${err.message}`)
      setBusy(false)
    }
  }

  return (
    <Dialog icon="person_add" title={`Give ${device.deviceName || device.id} to a customer`} size="md" busy={busy} onClose={onClose}
      actions={<>
        <button onClick={onClose} disabled={busy} className="btn-text">Cancel</button>
        <button onClick={give} disabled={busy || !ownerUid} className="btn-filled">{busy ? 'Giving…' : 'Give'}</button>
      </>}>
      <div className="space-y-4">
        <TextField as="select" label="Customer" value={ownerUid} onChange={e => setOwnerUid(e.target.value)}>
          <option value="">Choose…</option>
          {[...users].sort((a, b) => a.email.localeCompare(b.email)).map(u => <option key={u.uid} value={u.uid}>{u.email}</option>)}
        </TextField>
        <TextField as="select" label="Zone (optional)" value={zoneId} onChange={e => setZoneId(e.target.value)} disabled={!ownerUid}
          support={ownerUid && zones.length === 0 ? `None of their zones has a free ${camera ? 'camera' : 'sensor board'} slot.` : undefined}>
          <option value="">Not in a zone yet</option>
          {zones.map(z => <option key={z.id} value={z.id}>{z.zoneName}</option>)}
        </TextField>
        {error && <p className="banner banner-error"><Icon name="error" />{error}</p>}
      </div>
    </Dialog>
  )
}
