# Admin accounts and support requests

## Intent
GrowNex is to be presented as a service run like a startup. Customers keep doing everything themselves
(zones, boards, plants, automation), but can also ask GrowNex staff to set things up for them or report
a problem. Staff ("admins") oversee the whole system and manage user accounts, zones and devices. For the
FYP this shows the full service story: a self-serve customer side, and an operator side that sees every
zone, board and request.

## Goals
- **One staff role: admin.** There is no separate maintainer role. Only the server grants it. The first admin
  is made with a one-off command; after that, admins grant and revoke it in the console.
- **Admin console, web only**, visible only to admins: Overview, Users, Zones, Devices, Support inbox.
- **Admins work in any customer's zone at any time**, on the same zone pages customers use (plants,
  automation, photos, diagnoses, boards, members, delete), with a banner naming the customer. They can also open that
  zone on the Analytics page: its history charts are the main troubleshooting tool for "Report a
  problem", and the AI analysis is there too. *(my call)*
- **Admins set up boards for customers:** give an unclaimed board to a customer and assign it to one of
  that customer's zones. They can also edit a customer's board on its device page (name, light and fertilizer modules)
  and unregister it. *(my call: "set this up for me" often means fixing a board claimed with the
  wrong modules)*
- **Admins create zones for a customer.**
- **Account management:** list and search users; see a user's zones, boards and requests; disable or re-enable a
  login; send a password-reset email; delete an account (same full cleanup as self-delete); grant or revoke
  admin.
- **Customers get a Help page (web and mobile):** create a request ("Set this up for me" or "Report a
  problem"), optionally about one zone, with a message and an optional phone number. Each request is a
  chat-style thread with status Open → In progress → Resolved. Both sides get notified of new messages
  (bell on both apps, phone push on mobile).

## Non-goals
- Separate maintainer/admin roles, permission levels or teams (decided: one role).
- An admin console in the mobile app. An admin using the phone app sees the normal customer app plus Help. *(my call)*
- Customer consent or visibility over admin access. The "only on request" access model was considered and rejected.
- An audit log of admin actions, "log in as user" impersonation, and admins creating accounts for
  customers (customers register themselves). *(my call; possible follow-ups)*
- Attachments in support messages, email notifications, canned replies, SLAs, auto-assignment, pruning
  of old requests, read receipts. *(my call)*
- Billing, plans, organizations.

## Anti-goals
- **Self-promotion:** any path by which a customer can make themselves admin, such as a client-writable role
  field or a rule that trusts client data.
- **Bypassing hardware safety:** admin edits that skip pump caps or schedule validation. Admins use the same screens and the same
  `validatePlan` / `upsertSchedule` checks as customers.
- **Cross-customer links:** a zone pointing at a board that belongs to a different customer. The bridge would
  then water one customer's plants on another customer's schedule.
- **Read blow-ups:** the admin console holding live listeners on every zone and device. Each zone doc
  changes every 5 minutes, so an all-day listener would cost thousands of reads.
- **Orphans:** deleting an account leaves support requests behind, or the existing cascades drift
  apart.

## Constraints
- **Rules are the only wall.** Both apps read and write Firestore and Storage directly, so every admin power is a
  rule change in `web_dashboard/firestore.rules` and `storage.rules`. The integration test's security-rules
  test must prove both sides: admin allowed, non-admin refused.
- **Rules deploys are manual.** The rules deploy (`npx firebase-tools deploy --only firestore:rules,storage --project grownex-iot`) is
  run by Hazim, not by the agent. The new rules only add permissions, so they can be deployed before the
  apps.
- **Free-tier budget:** stay on the Spark plan (50k reads/day). Support traffic is tiny. The console uses one-shot reads with a
  Refresh button, not listeners.
- **Web ↔ mobile parity:** both apps get the customer side (Help page, `support` notification type, account-deletion
  cleanup).
- **Real hardware:** an admin changing automation or toggles in a customer's zone drives real pumps.
  Develop and test only in the local sandbox (`run-grownex`).
- **Claims need a fresh token:** custom claims reach clients and rules only in a newly issued ID token. A
  newly granted admin must sign out and back in (or force a token refresh).
- **Disabled logins aren't cut off at once:** Firestore rules can't see a disabled account. Its existing ID token keeps working
  against Firestore for up to 1 hour. Revoke refresh tokens on disable to cap it there.
- **Collaborator's branch:** `origin/feat/weekly-watering` (pushed 2026-12-14) changes schedules in both apps and
  `CLAUDE.md`. It overlaps little with this work. Merge it first and branch from the result.

## Approaches

### Where the admin role lives *(my call)*
1. **Firebase Auth custom claim `admin: true` (picked).** Set only by the server (`setCustomUserClaims`),
   checked in rules as `request.auth.token` and in the server from the decoded token. It's free to check
   (no extra read), and no client can forge it.
2. **`users/{uid}.role` checked in rules with `get()`.** This costs an extra read per rule evaluation. Today the
   owner can write that doc freely, so one missed write path makes anyone admin. Rejected.
3. **An allow-list of admin emails in the server env.** Rules can't see it, so the clients' direct Firestore
   access would never pass, and every change needs a redeploy. Rejected.

### How admins act on customer data *(my call)*
1. **Reuse the normal zone and device screens; rules and server checks also let admins in (picked).**
   This needs the least new UI, and admins see exactly what the customer sees.
2. **A server-only admin API (Admin SDK bypasses rules).** No rule changes, but every zone, plant and device
   screen would be rebuilt on REST. Rejected.
3. **Add the admin as a zone member.** Members can't assign boards (owner only), the admin would show up in
   the customer's member list, and someone has to remove them afterwards. Rejected.

### How support requests are written *(my call)*
1. **Through new server routes, which validate, write, and `notify()` (picked).** Clients read with live
   listeners. Zone members work the same way, and notifications stay server-only.
2. **Clients write Firestore directly, and the bridge listens to the collection to send notifications.** This adds
   a listener to the single bridge instance and more rule surface. Rejected.

## Design

### Roles
- **Claim:** `{admin: true}` on the Firebase Auth user. Server helper `isAdmin(user)` → `user?.admin === true`.
- **Mirror:** `users/{uid}.admin: true`, written only by the server together with the claim. The server uses it to find
  every admin to notify (`where('admin', '==', true)`), and the console uses it to show the badge. The rules
  stop clients from creating or changing this field.
- **First admin:** `node make-admin.js <email> [--revoke]` in `web_dashboard/server/`, next to `seed.js`, sets or clears the claim
  and the mirror (same style as `seed.js`; uses `server/.env`).
- **Console:** `POST /api/admin/users/:uid/admin {admin: boolean}`. An admin can't revoke their own role
  (so at least one admin always remains; the script is the escape hatch). Revoking also runs
  `revokeRefreshTokens`. Otherwise the old `admin: true` token keeps passing the rules and the server for up to an
  hour. The cost is that the person is signed out on every device. Revoking is rare, so the security wins.
  *(my call)*
- **Clients:** web `AuthProvider` exposes `isAdmin` from `getIdTokenResult().claims.admin`, read at sign-in.
  The grant dialog says it takes effect at the user's next sign-in. Mobile needs no admin awareness.

### Security rules (`firestore.rules`)
Add `function isAdmin() { return request.auth.token.get('admin', false) == true; }`. Use `get` with a
default so a missing claim evaluates to false instead of erroring.

| Path | Change |
|---|---|
| `users/{uid}` | The owner keeps read/write, but may not create or change `admin`. Admins may `get` any user doc (for the customer's email in banners). |
| `zones/{id}` | Admins may read, update and delete any zone. Admins may create a zone whose `userId` is another user, with `memberIds == [userId]`. The board checks become "board belongs to **the zone's owner**" (for a customer that's themselves, as today; for an admin it's the customer), not "board belongs to the caller". `userId` / `memberIds` / `members` stay unchangeable from clients. |
| zone subcollections, `plants`, `automationConfig` | `|| isAdmin()` on every existing allow. |
| `plantDiagnoses` | Admins may read and delete. |
| `devices/{id}` | Admins may get and list any board. Admins may update a board to (a) give an unclaimed board to a customer (`userId` '' → that uid, plus the module flags), (b) set or clear `assignedZoneId` only to a zone whose `userId` equals the board's `userId`, (c) switch the three `*Active` toggles, (d) change `deviceName`, `hasLightingModule`, `hasFertilizerModule` (the device page's edits). An admin may never change a claimed board's `userId`. Admins may delete (unregister) any board. Nobody else's rights change. |
| `supportRequests/{id}` (new) | Read: the request's `userId`, or an admin. Delete: the request's `userId` (mobile account-deletion fallback). No client creates or updates. |
| `supportRequests/{id}/messages/{m}` (new) | Read: the parent's `userId`, or an admin. Delete: the parent's `userId`. No client writes. |
| `notifications`, `aiQuota`, `aiPlantProfiles` | Unchanged. |

`storage.rules`: `ownsZone()` also passes for admins, so admins can change zone and plant photos and read snapshots.
Diagnosis uploads already go under the uploader's own uid, so they need no change.

### Server (`web_dashboard/server/`)
- **Zone access helper:** `services/zoneMembers.js` gains `canUseZone(zone, user)` = member **or** admin, and
  `canManageZone(zone, user)` = owner **or** admin. Use them in `routes/ai.js` (`loadOwnedZone`) and
  `routes/zones.js` member routes, so admins can run AI analysis, plans and diagnoses, and manage members in
  customer zones. AI usage counts against the **admin's** own daily quota. Leave the unused
  `/api/zones|plants|devices` CRUD routes alone.
- **Member routes:** `POST /api/zones/:id/members` fills in a missing owner entry in `members` with
  `req.user.email`. Zones from before sharing have no such entry, so an admin adding a member there would
  store the admin's email as the owner's. Take the owner's email from their account (`getAuth().getUser(z.userId)`)
  instead.
- **Disabled users:** `verifyToken` verifies with `checkRevoked = true`, so a disabled or revoked login is refused
  by the API at once.
- **Account deletion:** move the `DELETE /api/auth/me` cascade into `services/accountDeletion.js`
  `deleteAccount(uid)`, called by `/me` and by the admin route. Add the user's support requests to it
  (`recursiveDelete` on each request where `userId == uid`, which also removes their messages). The mobile fallback
  in `auth_service.dart` deletes them too (the rules allow it).
- **`routes/admin.js`** at `/api/admin`, every route behind `verifyToken` + `requireAdmin` (403 otherwise):
  - `GET /users`: all Auth users (`listUsers`, paged) merged with their `users` doc and zone/board
    counts: `{uid, email, username, disabled, admin, createdAt, lastSignIn, zoneCount, deviceCount}`.
  - `POST /users/:uid/disabled {disabled: boolean}`: `updateUser`. Disabling also runs `revokeRefreshTokens`.
  - `POST /users/:uid/admin {admin: boolean}`: claim + mirror. Refuses the caller's own uid when revoking.
  - `DELETE /users/:uid`: `deleteAccount(uid)`. Refuses the caller's own uid (admins delete themselves from
    Profile, like anyone).
  - Password reset needs no route: the console calls the client SDK's `sendPasswordResetEmail(email)`.
- **`routes/support.js`** at `/api/support`, every route behind `verifyToken`:
  - `POST /` `{kind: 'setup'|'problem', zoneId?, subject, message, phone?}`: the customer opens a request.
    Validates `kind`; trims and caps lengths (subject ≤ 120, message ≤ 2000, phone ≤ 30); if `zoneId` is given it
    must be a zone the caller can use, and the server copies `zoneName`. At most 5 open or in-progress requests per user
    (409 otherwise). Writes the request and its first message, then notifies every admin.
  - `POST /:id/messages {text}`: the request's owner or an admin. Text ≤ 2000. Updates `lastMessageAt` /
    `lastMessageFrom`. A customer message on a resolved request reopens it (`open`). Notifies the other side:
    an admin message notifies the customer, and a customer message notifies the assigned admin (every admin if
    unassigned).
  - `PATCH /:id {status?, assign?: boolean}`: admins only. `status` ∈ open | in_progress | resolved.
    `assign: true` sets `assignedTo` to the caller, and `false` clears it. A status change notifies the customer.
- **Notifications:** `notify()` accepts type `support` and an optional `requestId`, stored on the notification
  doc and in the FCM `data`. Support notifications set `zoneId: null`, so a tap opens the request, not a zone.
  No preference toggle: `support` isn't in `notificationPrefs`, so it is always on.
- Mount both routers in `src/index.js`.

### Data model
`supportRequests/{id}`:
`{userId, userEmail, kind: 'setup'|'problem', zoneId: string|null, zoneName: string|null, subject,
phone: string|null, status: 'open'|'in_progress'|'resolved', assignedTo: uid|null, assignedEmail: string|null,
createdAt, updatedAt, lastMessageAt, lastMessageFrom: 'customer'|'admin'}`

`supportRequests/{id}/messages/{msgId}`: `{authorId, authorEmail, fromAdmin: boolean, text, createdAt}`

- **Customer list:** `where('userId', '==', uid)`, sorted by `lastMessageAt` in code (no composite index).
- **Admin inbox:** `orderBy('lastMessageAt', 'desc')`, `limit(200)`, a single-field index. Status filters in code.
- **"Awaiting reply" badge:** shown when `lastMessageFrom` is the other side and the request isn't resolved.
- **Deleting a zone** doesn't touch requests. They keep `zoneName`, and the UI shows it unlinked when the zone is gone.
  Deleting the account removes them.

### Web client (`web_dashboard/client/`)
- **Navigation:** a sidebar **Help** item for everyone, and an **Admin** item only when `isAdmin`.
- **Routes:**
  - `/help` is the list plus a **New request** dialog. `/help/:id` is the thread, one page for both sides: admins also see the
    status, assignment and customer details. Notification clicks and the inbox both open `/help/:id`.
  - `/admin` (Overview), `/admin/users`, `/admin/users/:uid`, `/admin/zones`, `/admin/devices` and `/admin/support` sit
    behind an `AdminRoute` that redirects non-admins to `/dashboard`.
- **Pages:**
  - **Overview:** counts of users, zones by status (healthy/attention/critical/unknown), boards online / offline /
    unclaimed, and open requests. It also lists zones needing attention, offline boards and the newest open requests. Data comes from
    one-shot `getDocs` of `zones` and `devices` plus `GET /api/admin/users`, with a Refresh button.
  - **Users:** a searchable table (email, name, zones, boards, last sign-in, disabled/admin badges).
  - **User detail:** their zones (links), boards, requests, and actions (disable/enable, reset password, grant/revoke admin, delete,
    each with a confirm dialog; delete asks the admin to type the user's email) plus **Add zone for this customer**.
  - **Zones:** every zone with owner email, status, board online, plant count; rows open `/zones/:id`.
  - **Devices:** every board with type, owner, zone, online, last sync. Unclaimed boards get **Give to customer**
    (pick a user, then optionally one of their zones).
  - **Support inbox:** the requests, filterable by status, with an "awaiting reply" badge.
- **Customer zones:** in `/zones/:id`, when the viewer is an admin who isn't a member, show a banner:
  "You're working in {email}'s zone. Changes affect their devices." Replace `isOwner` with
  `isOwner || isAdmin` for the owner-only controls (`OverviewTab`, `CameraCard`, `MembersCard`, zone delete).
  The board pickers query **the zone owner's** boards (`where('userId', '==', zone.userId)`), not the
  viewer's. Their `assign()` (sensor board in `OverviewTab`, camera in `CameraCard`) writes
  `{assignedZoneId, userId: user.uid}`, which would try to move the board to the admin's account; the
  rules refuse that. Write `zone.userId` (or leave `userId` out).
- **Analytics for a customer zone:** `AnalyticsPage` lists only the viewer's zones (`memberIds
  array-contains`). Add a `?zone=<id>` parameter: for an admin, a zone not in their list is loaded on its own and
  added to the picker. Link to it from the customer-zone banner and the admin Zones table. Applying an
  AI fix there writes the customer's `automationConfig`, which the rules allow for admins.
- **Device page:** `DeviceDetailPage` works unchanged for admins on any board (name, modules, unregister),
  given rule (d).
- **Add zone for a customer:** `AddZoneDialog` accepts an optional owner `{uid, email}` and writes
  `userId`, `memberIds` and `members` for that customer.
- **Notifications:** `NotificationPanel` gets a `support` icon (`support_agent`). A click opens `/help/:requestId` when
  set, else the zone as today.

### Mobile app (`mobile_app/`)
- **Entry point:** Profile gets a **Help & support** tile, which opens `HelpScreen` (the customer's requests plus a New request form)
  and then `SupportThreadScreen` (messages plus a reply box).
- **Service:** `services/firestore/support_service.dart` has listener streams for reads and REST calls for writes, through the
  same API base URL and ID token as the AI calls. Models `SupportRequest`, `SupportMessage`.
- **Notifications:** `notifications_screen.dart` gets a `support` icon (`Icons.support_agent`). A tap opens the thread
  when `requestId` is set.
- **Account deletion:** the fallback in `auth_service.dart` also deletes the user's requests and their messages.
- **No admin screens.** Push-tap navigation stays as it is (the app doesn't handle push taps today).
- **Admins' phones** still get the support notifications and pushes. A tap opens the customer's thread,
  where an admin can read and reply (rules and routes already allow it). Status and assignment stay on the web.
  *(my call: no extra code, and replying from a phone is useful)*

### Tests
- **Server unit:** support payload validation, `canUseZone` / `canManageZone`, `notify()` with `requestId`.
- **Server integration (emulators):** set an admin claim with the Admin SDK, then check:
  - **Admin allowed:** read/update another user's zone, plant and `automationConfig`; give an unclaimed board to a customer; assign it to
    that customer's zone; edit a customer's board name and modules. **Refused:** assigning it to a different customer's zone, and
    changing a claimed board's `userId`.
  - **Member route:** an admin adding a member to a zone without a `members` map stores the owner's email, not the
    admin's.
  - **Non-admin refused:** every one of those, and setting `admin` on their own `users` doc.
  - **Support:** a customer sees only their own requests; the support routes notify the right side; a customer message reopens a
    resolved request; the 5-open limit.
  - **Admin routes:** 403 for non-admins; `DELETE /api/admin/users/:uid` removes the user's zones, boards and requests.
- **Clients:** web `npm test` and `flutter test` for new pure logic (badge state, notification routing).
  `flutter analyze` clean.
- **Manual:** the `run-grownex` sandbox with real rules (`sandbox.sh rules real`), making an admin with
  `make-admin.js` against the emulators. Then click through the Overview, Give to customer, editing a
  customer's automation (watch the fake board) and a support thread from both sides.

### Rollout
1. Wait for the collaborator's open PR #23 (`feat/weekly-watering`) to be merged by its author or Hazim. This work
   doesn't merge it. Then pull `main` and branch `feat/admin-support`. The uncommitted `graphify-out/*`
   changes in the working tree will conflict with PR #23's: discard them and run `graphify update .`
   after pulling.
2. Build, run all test suites, review (`/code-review`), and open a PR.
3. Hazim deploys the rules (command above) before or with the server.
4. Deploy the server and web, and ship a mobile build (Help and the `support` notification type).
5. Make the first admin with `make-admin.js`, then sign out and back in.
6. Update `CLAUDE.md`: data model (`supportRequests`, `users.admin`), REST endpoints actually called,
   the rules section, the delete cascades and the parity table (Help pages, support service). Update the `README.md` setup step for the
   first admin.

## Left to the builder
- Page layouts, table columns, wording of banners, empty states and statuses, within the existing M3
  components (`PageHeader`, `Dialog`, `TextField`, `.table`, `.chip`, `StatusLabel`).
- Whether the Overview counts fetched docs or uses `count()` aggregation.
- Paging the Users table (Auth `listUsers` pages at 1000).
- Splitting the work into commits and PRs.
