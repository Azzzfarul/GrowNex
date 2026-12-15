import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, doc, setDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../context/AuthContext'
import { uploadZonePhoto } from '../lib/photoUpload'
import Dialog from './ui/Dialog'
import TextField from './ui/TextField'
import Icon from './ui/Icon'

// owner: { uid, email } when an admin creates the zone for a customer (admin console); else the user's own.
export default function AddZoneDialog({ onClose, owner = null }) {
  const { user } = useAuth()
  const ownerUid = owner?.uid ?? user.uid
  const ownerEmail = owner ? owner.email : user.email ?? ''
  const navigate = useNavigate()
  const [zoneName, setZoneName] = useState('')
  const [zoneType, setZoneType] = useState('indoor')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [photoFile, setPhotoFile] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(null)
  const [zoneId, setZoneId] = useState(null)  // set once the zone exists but its photo didn't upload

  function handlePhotoPick(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  function finish(id) {
    onClose()
    navigate(`/zones/${id}`)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!zoneName.trim()) return
    setLoading(true)
    setError('')
    let id = zoneId
    if (!id) {
      try {
        const zoneRef = doc(collection(db, 'zones'))
        await setDoc(zoneRef, {
          userId: ownerUid,
          memberIds: [ownerUid],  // owner + members (the owner adds more on the zone's Overview tab)
          members: { [ownerUid]: ownerEmail },
          zoneName: zoneName.trim(),
          zoneType,
          status: 'healthy',
          zonePhotoUrl: null,
          createdAt: serverTimestamp(),
        })
        id = zoneRef.id
      } catch {
        setError('Failed to create zone. Please try again.')
        setLoading(false)
        return
      }
    }
    if (photoFile) {
      const { error: photoErr } = await uploadZonePhoto(id, photoFile)
      if (photoErr) {
        // The zone exists now: a retry only uploads the photo again, to this same zone.
        setZoneId(id)
        setError("Zone created, but the photo didn't upload. Try again, or skip and add it later from the zone's Overview.")
        setLoading(false)
        return
      }
    }
    finish(id)
  }

  return (
    <Dialog
      title={owner ? `New zone for ${owner.email}` : 'New zone'}
      size="md"
      onClose={onClose}
      busy={loading}
      actions={<>
        {zoneId
          ? <button type="button" onClick={() => finish(zoneId)} className="btn-text">Skip</button>
          : <button type="button" onClick={onClose} className="btn-text">Cancel</button>}
        <button type="submit" form="add-zone-form" disabled={loading} className="btn-filled">
          {zoneId ? (loading ? 'Uploading…' : 'Retry photo') : (loading ? 'Creating…' : 'Create zone')}
        </button>
      </>}
    >
      <form id="add-zone-form" onSubmit={handleSubmit} className="space-y-5 pt-1">
        <TextField label="Zone name" value={zoneName} onChange={(e) => setZoneName(e.target.value)} placeholder="e.g. Tomato bed" required autoFocus disabled={!!zoneId} />

        <div>
          <p className="text-label-lg text-on-surface-variant mb-2">Zone type</p>
          <div role="group" aria-label="Zone type" className="segmented">
            {[['indoor', 'Indoor', 'home'], ['outdoor', 'Outdoor', 'park']].map(([v, l, ic]) => (
              <button key={v} type="button" aria-pressed={zoneType === v} onClick={() => setZoneType(v)} disabled={!!zoneId}>
                <Icon name={zoneType === v ? 'check' : ic} />{l}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-xl bg-surface-container-highest grid place-items-center overflow-hidden shrink-0">
            {photoPreview
              ? <img src={photoPreview} alt="Zone preview" className="w-full h-full object-cover" />
              : <Icon name="add_photo_alternate" className="text-on-surface-variant" />}
          </div>
          <label className="btn-outlined btn-sm cursor-pointer">
            <Icon name="upload" />
            {photoFile ? 'Change photo' : 'Add photo'}
            <input type="file" accept="image/*" capture="environment" onChange={handlePhotoPick} className="sr-only" />
          </label>
          <span className="text-body-sm text-on-surface-variant">Optional</span>
        </div>

        <p className="text-body-sm text-on-surface-variant">Assign a device from the zone's Overview once it's created.</p>
        {error && <p className="banner banner-error"><Icon name="error" />{error}</p>}
      </form>
    </Dialog>
  )
}
