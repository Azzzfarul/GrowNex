import { doc, runTransaction } from 'firebase/firestore'
import { db } from '../firebase'
import { zoneBoard } from './modules'

// Makes a board the zone's sensor node. One transaction, so the zone gets the board's status as of now
// (not from a list loaded earlier) and never points at a board that doesn't report to it.
// Mobile: ZoneService.assignBoard.
export function assignBoard(zoneId, deviceId) {
  const device = doc(db, 'devices', deviceId)
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(device)
    if (!snap.exists()) throw new Error('This device no longer exists.')
    tx.update(doc(db, 'zones', zoneId), zoneBoard(deviceId, snap.data()))
    tx.update(device, { assignedZoneId: zoneId })
  })
}
