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
