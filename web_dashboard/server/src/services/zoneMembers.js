// Who can use a zone: zones.memberIds holds the owner (zones.userId) plus the users the owner
// added. Zones created before sharing existed have no memberIds: then it's the owner alone.
export function memberIdsOf(zone) {
  const ids = Array.isArray(zone?.memberIds) && zone.memberIds.length ? zone.memberIds : [zone?.userId]
  return [...new Set(ids.filter(id => typeof id === 'string' && id))]
}

export const isMember = (zone, uid) => memberIdsOf(zone).includes(uid)

// `user` is a decoded ID token. Admins (custom claim admin: true, granted only by the server's
// services/adminRole.js) use and manage every zone.
export const isAdmin = (user) => user?.admin === true
export const canUseZone = (zone, user) => isMember(zone, user?.uid) || isAdmin(user)
export const canManageZone = (zone, user) => (!!zone?.userId && zone.userId === user?.uid) || isAdmin(user)
