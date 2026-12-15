// Admins (custom claim admin: true; useAuth().isAdmin) work in every customer's zone with the
// owner's controls. The security rules and server enforce it; these decide what the pages show.

// The owner's controls: assign boards, manage members, delete the zone.
export const canManageZone = (zone, user, isAdmin) => isAdmin || (!!zone?.userId && zone.userId === user?.uid)

// An admin looking at a zone that isn't theirs (zones from before sharing have no memberIds).
export const isVisitingAdmin = (zone, user, isAdmin) =>
  !!isAdmin && !(zone?.memberIds?.length ? zone.memberIds : [zone?.userId]).includes(user?.uid)

// The zone list plus one zone from outside it (an admin opening a customer's zone by link), once.
export const withZone = (zones, extra) =>
  !extra || zones.some(z => z.id === extra.id) ? zones : [...zones, extra]

// The console's Overview cards. Unclaimed boards count apart, online or not.
export function overviewCounts({ users, zones, devices, requests }) {
  const zoneCounts = { healthy: 0, attention: 0, critical: 0, unknown: 0 }
  for (const z of zones) zoneCounts[z.status in zoneCounts ? z.status : 'unknown']++
  const deviceCounts = { online: 0, offline: 0, unclaimed: 0 }
  for (const d of devices) deviceCounts[!d.userId ? 'unclaimed' : d.status === 'online' ? 'online' : 'offline']++
  return {
    users: users.length,
    zones: zoneCounts,
    devices: deviceCounts,
    openRequests: requests.filter(r => r.status !== 'resolved').length,
  }
}

// Zones that can take a board of this type: a camera needs a free camera slot, a sensor node a
// free sensor slot.
export const zonesWithout = (zones, deviceType) =>
  zones.filter(z => !(deviceType === 'camera' ? z.cameraDeviceId : z.deviceId))
