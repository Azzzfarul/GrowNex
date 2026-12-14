# Admin Accounts and Support Requests Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** GrowNex staff accounts (one `admin` role) that oversee the whole system, manage users, zones and
boards, and answer customers' "set this up for me" / "report a problem" requests, with a Help page on web and
mobile.

**Architecture:** The role is a Firebase Auth custom claim (`admin: true`) granted only by the server and
checked by the security rules (`request.auth.token`) and the server (decoded token). Admins reuse the normal
zone and device screens because the rules let them in. Support requests are written through new Express
routes (validate, write, `notify()`) and read by both apps with live listeners. A web-only admin console sits on
top.

**Tech Stack:** Firebase Auth/Firestore/Storage + rules, Express + firebase-admin (node:test), React 18 +
Vite + Tailwind (M3 classes), Flutter (Dart ≥ 3.12).

**Spec:** `docs/superpowers/specs/2026-12-14-admin-and-support-design.md`. Read it with this plan.

## Global Constraints

- **Base branch:** work starts only after the collaborator's PR #23 (`feat/weekly-watering`) is merged by its author or Hazim.
  This work never merges it. Then pull `main`, discard the stale local `graphify-out/*` changes, and branch
  `feat/admin-support`.
- **Commits:** no `Co-Authored-By: Claude` lines (user rule).
- **Role:** exactly one, the custom claim `admin: true`, mirrored to `users/{uid}.admin: true`. Only the server writes either.
  Rules read it as `request.auth.token.get('admin', false) == true`.
- **Support values:** `kind` ∈ `setup | problem`; `status` ∈ `open | in_progress | resolved`. Limits: subject ≤ 120, message ≤
  2000, phone ≤ 30 characters, at most 5 open-or-in-progress requests per user. Out-of-range input is
  refused with 400, not truncated. *(plan's call)*
- **Notifications:** new type `support`, with `zoneId: null` and a `requestId` field. Not in `notificationPrefs`, so always on.
- **Indexes:** no new composite indexes. Customer lists filter on `userId` and sort in code; the admin inbox uses
  `orderBy('lastMessageAt', 'desc').limit(200)`.
- **Read budget:** the admin console reads zones and devices with one-shot `getDocs` and a Refresh button, never live
  listeners on those collections.
- **UI:** use the existing M3 classes and components (`PageHeader`, `Dialog`, `TextField`, `Icon`, `EmptyState`,
  `Loading`, `.table`, `.tab`, `.chip`, `.banner-*`, `.segmented`) and role colors. Mobile uses `Theme.of(context)`
  and `AppColors`.
- **Parity:** the customer side (Help, the support notification, account-deletion cleanup) ships on web and mobile. Pure logic is
  ported with the same test cases: web `lib/support.js` ↔ mobile `utils/support.dart`.
- **Safety:** never run the server against the live project. Use `npm run test:integration` and the
  `run-grownex` sandbox (with `sandbox.sh rules real` when checking rules).
- **Rules deploy:** Hazim deploys the rules by hand (`npx firebase-tools deploy --only firestore:rules,storage --project grownex-iot`). Agents never run it.
- **Graph:** after each task's code changes, run `graphify update .` (repo rule).

## Review Focus

1. **Admin inside a customer's zone:** page pieces that query by the viewer's uid (board pickers, the analytics
   zone list) must show the customer's boards and data, not empty lists or permission errors. Pinned in
   Task 2 (subcollection and board reads) and the Task 6 sandbox checklist.
2. **Stale tokens after grant, revoke or disable:** a new admin sees the Admin item only after signing in again, and the
   dialog says so. A revoked or disabled login is refused by the API at once (401) and by Firestore within the hour, and the console shows the error
   instead of a blank page. Pinned in Task 1 (revoked token → 401) and Task 5 (disabled token → 401).
3. **An admin acting on their own account through admin routes** (revoking their own role, deleting themselves) gets a 400 with a
   message. Pinned in Task 5.
4. **Hostile support input:** another customer's `zoneId`, empty or oversized text, an unknown kind or status, a 6th open
   request, or a non-owner posting must get 400 / 403 / 409 and write nothing. Pinned in Task 4.
5. **A board ending up on the wrong account:** the zone-page assign writing the admin's uid, a customer's board
   assigned to another customer's zone, or "Give to customer" onto a zone that already has that kind of board.
   The board must stay on its customer, and the refused write must leave nothing changed. Pinned in Task 2 (rules), Task 6 (assign
   writes `zone.userId`) and Task 8 (the zone picker lists only zones without that board type).

---

### Task 1: Admin role foundation (server)

**Files:**
- Modify: `web_dashboard/server/src/services/zoneMembers.js`
- Create: `web_dashboard/server/src/services/adminRole.js`
- Create: `web_dashboard/server/make-admin.js`
- Modify: `web_dashboard/server/src/middleware/verifyToken.js`
- Test: `web_dashboard/server/test/unit.test.js`, `web_dashboard/server/test/integration.test.js`

**Interfaces:**
- Produces, in `zoneMembers.js`:
  - `isAdmin(user: {uid, admin?} | undefined) → boolean` (true only for `admin === true`)
  - `canUseZone(zone, user) → boolean` (member or admin)
  - `canManageZone(zone, user) → boolean` (`zone.userId === user.uid` or admin)
- Produces, in `adminRole.js`:
  - `setAdmin(uid: string, admin: boolean) → Promise<void>`: merges `{admin: true}` into, or removes `admin` from, the existing custom
    claims; sets `users/{uid}.admin: true` (merge) or deletes the field; on revoke, calls `revokeRefreshTokens(uid)`.
  - `adminUids() → Promise<string[]>`: uids from `users where admin == true`.
- Produces, in the integration test: `signIn(name)` (Auth emulator `accounts:signInWithPassword`, refreshes
  `users[name].token`). New users `dana` (the admin for later tasks) and `erin` are signed up in `before()`.

- [ ] **Step 1: Branch** once PR #23 is merged: `git checkout main && git pull && git checkout -- graphify-out && git checkout -b feat/admin-support`

- [ ] **Step 2: Write the failing unit test** in `unit.test.js`:

```js
test('isAdmin / canUseZone / canManageZone: members use, owners manage, admins do both', () => {
  const zone = { userId: 'o', memberIds: ['o', 'm'] }
  assert.equal(isAdmin({ uid: 'a', admin: true }), true)
  assert.equal(isAdmin({ uid: 'a', admin: 'true' }), false)
  assert.equal(isAdmin(undefined), false)
  assert.equal(canUseZone(zone, { uid: 'm' }), true)
  assert.equal(canUseZone(zone, { uid: 'x' }), false)
  assert.equal(canUseZone(zone, { uid: 'x', admin: true }), true)
  assert.equal(canManageZone(zone, { uid: 'm' }), false)
  assert.equal(canManageZone(zone, { uid: 'o' }), true)
  assert.equal(canManageZone({ userId: 'o' }, { uid: 'x', admin: true }), true)
})
```

- [ ] **Step 3: Run it.** Run: `cd web_dashboard/server && npm test`. Expected: FAIL (`isAdmin` is not exported).

- [ ] **Step 4: Implement** the three helpers in `zoneMembers.js` (reuse `isMember`).

- [ ] **Step 5: Run it.** `npm test`. Expected: PASS.

- [ ] **Step 6: Write the failing integration test** `make-admin.js grants and revokes admin; a revoked token is refused`.
  Spawn the script the way the `seed.js` test does (same `cwd`, same `env`), and check:
  - `node make-admin.js dana@test.local` exits 0; `(await auth.getUser(users.dana.uid)).customClaims.admin === true`; `users/{dana}.admin === true`.
  - `node make-admin.js nobody@test.local` exits non-zero.
  - Grant `erin@test.local`, then `signIn('erin')`, then `node make-admin.js erin@test.local --revoke`: Erin's claim has no `admin`, her `users`
    doc has no `admin` field, and `api('/api/auth/me', { token: users.erin.token })` returns 401.
  - End with `signIn('dana')`, so later tests hold a token carrying the claim.

- [ ] **Step 7: Run it.** Run: `npm run test:integration`. Expected: the new test FAILS (no script).

- [ ] **Step 8: Implement.** `setAdmin` and `adminUids` in `adminRole.js`. `make-admin.js`: usage `node make-admin.js <email> [--revoke]`,
  `getUserByEmail`, `setAdmin`, print the result, exit 1 on a missing argument or unknown email (style of `seed.js`).
  In `verifyToken`, call `verifyIdToken(token, true)`, so revoked and disabled logins get 401.

- [ ] **Step 9: Run the suites.** `npm test && npm run test:integration`. Expected: all PASS, including the existing tests.

- [ ] **Step 10: Commit.**

```bash
git add web_dashboard/server && git commit -m "feat(server): admin role as a custom claim, make-admin.js, revoked tokens refused"
```

---

### Task 2: Security rules for admins and support requests

**Files:**
- Modify: `web_dashboard/firestore.rules`, `web_dashboard/storage.rules`
- Test: `web_dashboard/server/test/integration.test.js`

**Interfaces:**
- Consumes: Task 1's `dana` (admin) and `signIn`.
- Produces: the rules from the spec's table. In `firestore.rules`:
  - `isAdmin()`
  - `ownedBy(deviceId, ownerUid)`, which replaces `ownsDevice` and compares against the **zone owner**
  - `zoneDevicesOk(isCreate, ownerUid)`
  - matches for `supportRequests/{id}` and `supportRequests/{id}/messages/{m}`

  In `storage.rules`, `ownsZone()` also passes for admins.

- [ ] **Step 1: Lift the helpers.** Move `as`, `str`, `bool` and `upload` out of `security rules keep each user to their own data and boards` to the
  `describe` scope, so new tests reuse them. Run `npm run test:integration`. Expected: PASS (refactor only).

- [ ] **Step 2: Write the failing test** `admins reach every customer's zone and board; nobody else gains anything`.
  Create these fixtures with the Admin SDK:
  - Carol's zone `zoneC` (`userId` carol, `memberIds [carol]`, no `members`) with plant `plantC`, `automationConfig/zoneC` and
    `zones/zoneC/statsDaily/2026-12-01`
  - Carol's board `ESP32-C1` (unassigned, `deviceType 'indoor'`)
  - an unclaimed board `ESP32-FREE` (`userId ''`)
  - Bob's zone `zoneB9`
  - `supportRequests/reqC` (`userId` carol) with `messages/m1`

  Assert:
  - **Admin reads:** dana GET of `zones/zoneC`, `plants/plantC`, `automationConfig/zoneC`, `zones/zoneC/statsDaily/2026-12-01`, `users/{carol}`,
    and of a `plantDiagnoses` doc with `zoneId: zoneC` (add one to the fixtures) → 200.
  - **Admin lists (the console's unfiltered queries):** dana GET of the collections `devices`, `zones` and `supportRequests` → 200; bob → 403 for
    each.
  - **Zone fields:** dana PATCH of `zones/zoneC` `zoneName` → 200; `userId` → 403; `memberIds` → 403; `deviceId: 'ESP32-C1'` → 200.
  - **Boards:** dana PATCH of `devices/ESP32-C1`:
    - `assignedZoneId: zoneC` → 200; `assignedZoneId: zoneB9` → 403
    - `userId: dana` → 403
    - `deviceName` + `hasLightingModule` → 200
  - **Give a board:** dana PATCH of `devices/ESP32-FREE` `userId: carol` → 200.
  - **Zone for a customer:** dana PATCH of a new `zones/zoneForCarol` `{userId: carol, memberIds: [carol], zoneName}` → 200; with
    `memberIds [carol, dana]` → 403.
  - **Storage:** dana uploads `zonePhotos/zoneC.jpg` → 200.
  - **The `admin` field:** bob PATCH of `users/{bob}` `admin: true` → 403; `username` → 200. dana PATCH of `users/{dana}` `admin: false` → 403.
  - **Non-admins gain nothing:** bob GET `zones/zoneC` → 403, GET `users/{carol}` → 403, PATCH `devices/ESP32-FREE` (re-create it unclaimed first)
    `userId: carol` → 403, upload `zonePhotos/zoneC.jpg` → 403.
  - **Support reads:** carol GET `supportRequests/reqC` and `.../messages/m1` → 200; bob → 403; dana → 200.
  - **Support writes:** carol PATCH `supportRequests/reqC` `status` → 403; carol DELETE `.../messages/m1` → 200; bob DELETE `supportRequests/reqC` → 403.

- [ ] **Step 3: Run it.** `npm run test:integration`. Expected: the new test FAILS on the first admin assertion.

- [ ] **Step 4: Change `firestore.rules` and `storage.rules`** per the spec's table, including device branch (d):
  `deviceName`, `hasLightingModule` and `hasFertilizerModule`, never `userId` on a claimed board. Keep every existing
  comment accurate, and update the header comment to say admins exist.

- [ ] **Step 5: Run it.** `npm run test:integration`. Expected: all PASS, including the existing security-rules and zone-sharing tests.

- [ ] **Step 6: Commit.**

```bash
git add web_dashboard/firestore.rules web_dashboard/storage.rules web_dashboard/server/test/integration.test.js
git commit -m "feat(rules): admins reach every zone and board; support requests readable by owner and admins"
```

---

### Task 3: Admins in the AI and member routes

**Files:**
- Modify: `web_dashboard/server/src/routes/ai.js`, `web_dashboard/server/src/routes/zones.js`
- Test: `web_dashboard/server/test/integration.test.js`

**Interfaces:**
- Consumes: `canUseZone` and `canManageZone` from Task 1; Task 2's `zoneC` fixture.
- Produces: `loadOwnedZone(db, zoneId, user)`, which now takes the decoded token, not a uid. All three callers
  (`analytics-summary`, `automation-plan`, `plant-diagnosis`) pass `req.user`.

- [ ] **Step 1: Write the failing test** `admins use AI routes and manage members in customer zones`:
  - dana POST `/api/ai/analytics-summary` `{zoneId: zoneC, timeRange: 'today', cacheOnly: true}` → 200; bob → 403.
  - dana POST `/api/ai/automation-plan` `{zoneId: zoneC}` → 200 with `source: 'fallback'`.
  - dana POST `/api/zones/zoneC/members` `{email: 'bob@test.local'}` → ok. Then `zones/zoneC` has `memberIds [carol, bob]`, and
    `members[carol] === 'carol@test.local'` (**not** dana's email).
  - dana DELETE `/api/zones/zoneC/members/{bob}` → ok.
  - bob POST `/api/zones/zoneC/members` → 403.

- [ ] **Step 2: Run it.** `npm run test:integration`. Expected: FAIL (403 for dana).

- [ ] **Step 3: Implement.** In `ai.js`, `loadOwnedZone` uses `canUseZone`. In `zones.js`, both member routes use
  `canManageZone` where they compared `userId` with the caller (a member leaving still works through its existing branch).
  The missing owner entry in `members` is filled from `(await getAuth().getUser(z.userId)).email`, fetched before the
  transaction.

- [ ] **Step 4: Run it.** `npm run test:integration`. Expected: all PASS.

- [ ] **Step 5: Commit.**

```bash
git add web_dashboard/server && git commit -m "feat(server): admins use AI and member routes in customer zones; owner email kept"
```

---

### Task 4: Support requests (server)

**Files:**
- Create: `web_dashboard/server/src/services/support.js`, `web_dashboard/server/src/routes/support.js`
- Modify: `web_dashboard/server/src/services/notifications.js`, `web_dashboard/server/src/index.js`
- Test: `web_dashboard/server/test/unit.test.js`, `web_dashboard/server/test/integration.test.js`

**Interfaces:**
- Consumes: `isAdmin`, `canUseZone` (Task 1), `adminUids()` (Task 1).
- Produces, in `support.js`:
  - `SUPPORT_LIMITS = {subject: 120, message: 2000, phone: 30, open: 5}`
  - `parseNewRequest(body) → {value: {kind, zoneId: string|null, subject, message, phone: string|null}} | {error: string}`
  - `parseMessage(body) → {value: string} | {error}`
  - `parseUpdate(body) → {value: {status?, assign?}} | {error}`
- Produces, in `notifications.js`: `notify({..., requestId = null})`, which stores `requestId` on the doc and in the FCM `data`
  (`requestId ?? ''`). The JSDoc type list gains `'support'`.
- Produces these routes:

  | Route | Body | Success |
  |---|---|---|
  | `POST /api/support` | `{kind, zoneId?, subject, message, phone?}` | 201 `{id}` |
  | `POST /api/support/:id/messages` | `{text}` | 201 `{id}` |
  | `PATCH /api/support/:id` | `{status?, assign?}` | 200 `{}` |

  Errors are `{error}` with 400 / 403 / 404 / 409.
- Produces the doc shapes in the spec's Data model. `lastMessageFrom` is `'customer' | 'admin'`. Messages carry `fromAdmin`.

- [ ] **Step 1: Write the failing unit tests:**

```js
test('parseNewRequest validates kind, trims, and refuses over-long text', () => {
  assert.deepEqual(parseNewRequest({ kind: 'setup', subject: ' Help ', message: ' Set up my board ' }).value,
    { kind: 'setup', zoneId: null, subject: 'Help', message: 'Set up my board', phone: null })
  assert.deepEqual(parseNewRequest({ kind: 'problem', subject: 'a', message: 'b', zoneId: 'z1', phone: ' 012 ' }).value,
    { kind: 'problem', zoneId: 'z1', subject: 'a', message: 'b', phone: '012' })
  for (const bad of [
    { kind: 'other', subject: 'a', message: 'b' },
    { kind: 'problem', subject: ' ', message: 'b' },
    { kind: 'problem', subject: 'a', message: '   ' },
    { kind: 'problem', subject: 'a'.repeat(121), message: 'b' },
    { kind: 'problem', subject: 'a', message: 'b'.repeat(2001) },
    { kind: 'problem', subject: 'a', message: 'b', phone: '1'.repeat(31) },
    { kind: 'problem', subject: 'a', message: 'b', zoneId: 42 },
  ]) assert.ok(parseNewRequest(bad).error, JSON.stringify(bad))
})

test('parseMessage trims and refuses empty or over-long text', () => {
  assert.equal(parseMessage({ text: ' hi ' }).value, 'hi')
  assert.ok(parseMessage({ text: '  ' }).error)
  assert.ok(parseMessage({ text: 'x'.repeat(2001) }).error)
  assert.ok(parseMessage({}).error)
})

test('parseUpdate accepts known statuses and a boolean assign only', () => {
  assert.deepEqual(parseUpdate({ status: 'in_progress' }).value, { status: 'in_progress' })
  assert.deepEqual(parseUpdate({ assign: false }).value, { assign: false })
  assert.ok(parseUpdate({ status: 'closed' }).error)
  assert.ok(parseUpdate({ assign: 'yes' }).error)
  assert.ok(parseUpdate({}).error)
})
```

- [ ] **Step 2: Run it.** `npm test`. Expected: FAIL (module missing).

- [ ] **Step 3: Implement** the three parsers in `support.js`.

- [ ] **Step 4: Run it.** `npm test`. Expected: PASS.

- [ ] **Step 5: Write the failing integration test** `support: customers open requests, admins answer, each side is notified`:
  - **Open:** carol POST `{kind: 'problem', zoneId: zoneC, subject: 'Pump', message: 'Not watering'}` → 201 `{id}`. The doc has `userId` carol,
    `userEmail 'carol@test.local'`, `zoneName` = zoneC's name, `status 'open'`, `assignedTo null`, `lastMessageFrom 'customer'`, and
    exactly 1 message with `fromAdmin false`.
  - **Admins notified:** `notifs(dana, 'support')` has one entry with that `requestId` and `zoneId null`.
  - **Refusals:** carol POST with `zoneId: zoneB9` → 403; with `kind: 'x'` → 400; bob POST `/api/support/{id}/messages` → 403;
    PATCH of an unknown id → 404.
  - **Assign and reply:** dana PATCH `{assign: true}` → 200, then `assignedTo` is dana and `assignedEmail 'dana@test.local'`. dana POST message
    `'On it'` → 201; carol gets a `support` notification with the `requestId`; `lastMessageFrom 'admin'`.
  - **Status changes:** carol PATCH `{status: 'resolved'}` → 403. dana PATCH `{status: 'resolved'}` → 200, and carol is notified.
  - **Reopen:** a carol message on the resolved request → `status 'open'`, and dana (assigned) is notified.
  - **Open limit:** carol opens 4 more (5 open in all), and the 6th → 409.

- [ ] **Step 6: Run it.** `npm run test:integration`. Expected: FAIL (404 on `/api/support`).

- [ ] **Step 7: Implement.**
  - **`routes/support.js`:** behind `verifyToken`.
    - `POST /`: create the request and its first message in one batch, after checking the zone (`canUseZone`) and the open count (a
      query on `userId` with `status` filtered in code). The customer's email comes from `req.user.email`.
    - `POST /:id/messages`: the owner or an admin; reopen when a customer writes on a resolved request.
    - `PATCH /:id`: admins only.
    - **Who gets notified:** a new request goes to `adminUids()`; an admin message or a status change to the customer; a customer
      message to `assignedTo`, or to `adminUids()` when unassigned.
    - **Notification content:** `notify({type: 'support', severity: 'info', requestId, title, message})` with short titles such as
      "New help request", "GrowNex support replied" and "Request resolved".
  - **`notify()`:** add `requestId`.
  - **`index.js`:** mount the router at `/api/support`.

- [ ] **Step 8: Run the suites.** `npm test && npm run test:integration`. Expected: all PASS.

- [ ] **Step 9: Commit.**

```bash
git add web_dashboard/server && git commit -m "feat(server): support requests with replies, status and notifications"
```

---

### Task 5: Account deletion service and admin routes

**Files:**
- Create: `web_dashboard/server/src/services/accountDeletion.js`, `web_dashboard/server/src/middleware/requireAdmin.js`,
  `web_dashboard/server/src/routes/admin.js`
- Modify: `web_dashboard/server/src/routes/auth.js`, `web_dashboard/server/src/index.js`
- Test: `web_dashboard/server/test/integration.test.js`

**Interfaces:**
- Consumes: `setAdmin` (Task 1), `isAdmin` (Task 1), Task 4's support routes (to create fixtures).
- Produces:
  - `deleteAccount(uid: string) → Promise<void>` (throws on partial failure, safe to retry)
  - `requireAdmin(req, res, next)` (403 `{error}` unless `isAdmin(req.user)`)
  - these routes:

  | Route | Body | Success |
  |---|---|---|
  | `GET /api/admin/users` | none | `{users: [{uid, email, username, disabled, admin, createdAt, lastSignIn, zoneCount, deviceCount}]}` (ISO strings for the dates) |
  | `POST /api/admin/users/:uid/disabled` | `{disabled: boolean}` | `{}` |
  | `POST /api/admin/users/:uid/admin` | `{admin: boolean}` | `{}` |
  | `DELETE /api/admin/users/:uid` | none | `{success: true}` |

- [ ] **Step 1: Extend the existing test** `account deletion removes all of the user's data and nobody else's`: before deleting,
  the user opens a support request through `POST /api/support`. Afterwards, `supportRequests` has no doc with that `userId`,
  and the request's `messages` are gone.

- [ ] **Step 2: Write the failing test** `admin routes: admins only; list, disable, grant and delete users`.
  Sign up `frank` in the test, and give him a zone and a support request:
  - **Admins only:** bob GET `/api/admin/users` → 403.
  - **List:** dana GET → 200. Carol's entry has `email 'carol@test.local'`, `zoneCount >= 1`, `deviceCount >= 1`, `admin false`,
    `disabled false`. Dana's entry has `admin true`.
  - **Disable:** dana POST `/users/{bob}/disabled` `{disabled: true}` → 200. `(await auth.getUser(bob)).disabled === true`, and bob's
    old token on `/api/auth/me` → 401. Then `{disabled: false}` → 200, and `signIn('bob')`.
  - **Bad body:** dana POST `/users/{bob}/disabled` `{disabled: 'yes'}` → 400.
  - **Own role:** dana POST `/users/{dana}/admin` `{admin: false}` → 400.
  - **Grant and revoke:** dana POST `/users/{carol}/admin` `{admin: true}` → 200, and carol's claims have `admin`. Then `{admin: false}` → 200, and
    `signIn('carol')`.
  - **Delete self:** dana DELETE `/users/{dana}` → 400.
  - **Delete someone else:** dana DELETE `/users/{frank}` → 200. Frank's Auth user, zone and support request are gone.

- [ ] **Step 3: Run it.** `npm run test:integration`. Expected: the new tests FAIL.

- [ ] **Step 4: Implement.**
  - **`accountDeletion.js`:** move the body of `DELETE /api/auth/me` into `deleteAccount(uid)` unchanged, except that it also runs
    `recursiveDelete` on each `supportRequests` doc with that `userId` (before the `users` doc and the Auth user).
    `/me` calls it and keeps its response shape.
  - **`requireAdmin.js`:** as above.
  - **`admin.js`:**
    - `GET /users`: `listUsers` paged to the end, plus one `getAll` of the `users` docs and one read each of `zones` and
      `devices`, counted by `userId`.
    - `POST /users/:uid/disabled`: `updateUser({disabled})`; disabling also runs `revokeRefreshTokens`.
    - `POST /users/:uid/admin`: `setAdmin`.
    - `DELETE /users/:uid`: `deleteAccount`.
    - The caller's own uid gets 400 on the role and delete routes.
  - **`index.js`:** mount the router at `/api/admin` with `verifyToken` + `requireAdmin` on the router.

- [ ] **Step 5: Run it.** `npm run test:integration`. Expected: all PASS.

- [ ] **Step 6: Commit.**

```bash
git add web_dashboard/server && git commit -m "feat(server): admin user routes; account deletion shared and covers support requests"
```

---

### Task 6: Web: admins inside customer zones, and analytics

**Files:**
- Create: `web_dashboard/client/src/lib/admin.js`
- Modify: `web_dashboard/client/src/context/AuthContext.jsx`, `web_dashboard/client/src/pages/ZoneDetailPage.jsx`,
  `web_dashboard/client/src/pages/zones/OverviewTab.jsx` (incl. `CameraCard`), `web_dashboard/client/src/pages/zones/MembersCard.jsx`,
  `web_dashboard/client/src/pages/AnalyticsPage.jsx`
- Test: `web_dashboard/client/test/lib.test.js`

**Interfaces:**
- Consumes: Tasks 2–3 (rules, routes).
- Produces:
  - `useAuth().isAdmin: boolean`, from `(await currentUser.getIdTokenResult()).claims.admin === true`, set in the
    `onAuthStateChanged` callback before `loading` turns false.
  - In `lib/admin.js`:
    - `canManageZone(zone, user, isAdmin) → boolean`
    - `isVisitingAdmin(zone, user, isAdmin) → boolean` (admin and not in `zone.memberIds ?? [zone.userId]`)
    - `withZone(zones, extra) → zones` (adds `extra` when it isn't already in the list by `id`; returns `zones` when `extra` is null)

- [ ] **Step 1: Write the failing tests:**

```js
test('canManageZone and isVisitingAdmin', () => {
  const zone = { userId: 'o', memberIds: ['o', 'm'] }
  assert.equal(canManageZone(zone, { uid: 'o' }, false), true)
  assert.equal(canManageZone(zone, { uid: 'm' }, false), false)
  assert.equal(canManageZone(zone, { uid: 'a' }, true), true)
  assert.equal(isVisitingAdmin(zone, { uid: 'a' }, true), true)
  assert.equal(isVisitingAdmin(zone, { uid: 'm' }, true), false)
  assert.equal(isVisitingAdmin({ userId: 'a' }, { uid: 'a' }, true), false)   // zone from before sharing
  assert.equal(isVisitingAdmin(zone, { uid: 'x' }, false), false)
})

test('withZone adds a zone outside the list once', () => {
  const zones = [{ id: 'z1' }]
  assert.deepEqual(withZone(zones, { id: 'z2' }).map(z => z.id), ['z1', 'z2'])
  assert.equal(withZone(zones, { id: 'z1' }).length, 1)
  assert.equal(withZone(zones, null), zones)
})
```

- [ ] **Step 2: Run it.** `cd web_dashboard/client && npm test`. Expected: FAIL (module missing).

- [ ] **Step 3: Implement** `lib/admin.js`, and `isAdmin` in `AuthContext`.

- [ ] **Step 4: Run it.** `npm test`. Expected: PASS.

- [ ] **Step 5: Wire the zone pages.**
  - **Owner-only controls:** `isOwner` becomes `canManageZone(...)` in `OverviewTab`, `CameraCard`, `MembersCard`, and the delete action in `ZoneDetailPage`.
  - **Board pickers:** both query `where('userId', '==', zone.userId)`, and both `assign()` write `userId: zone.userId`.
  - **Banner:** in `ZoneDetailPage`, when `isVisitingAdmin`, show a `.banner-*` reading "You're working in {email}'s zone. Changes
    affect their devices." with an **Analytics** link to `/analytics?zone={id}`. The email comes from `getDoc(users/{zone.userId})`.
  - **Analytics:** `AnalyticsPage` reads `?zone=` with `useSearchParams`. For an admin whose own list lacks that zone, it
    `getDoc`s the zone once and shows `withZone(zones, extra)` with that zone selected.

- [ ] **Step 6: Verify in the sandbox.** Use the `run-grownex` skill with `sandbox.sh rules real`, and make an admin by
  running `make-admin.js` with the emulator env. Then, as the admin, open a customer's zone by URL:
  - The banner shows the customer's email.
  - Plants, automation, photos and members can be edited.
  - Assigning the customer's board leaves `devices/{id}.userId` on the customer.
  - The device page saves name and modules.
  - `/analytics?zone=` charts the zone and its AI fallback shows.
  - As a non-admin, nothing changed.

  Take screenshots, and check the console shows no permission errors.

- [ ] **Step 7: Build.** Run: `npm run build`. Expected: success.

- [ ] **Step 8: Commit.**

```bash
git add web_dashboard/client && git commit -m "feat(web): admins work in customer zones and their analytics"
```

---

### Task 7: Web: Help page and support threads

**Files:**
- Create: `web_dashboard/client/src/lib/support.js`, `web_dashboard/client/src/lib/supportApi.js`,
  `web_dashboard/client/src/pages/HelpPage.jsx`, `web_dashboard/client/src/pages/SupportThreadPage.jsx`
- Modify: `web_dashboard/client/src/App.jsx`, `web_dashboard/client/src/components/layout/Sidebar.jsx`,
  `web_dashboard/client/src/components/NotificationPanel.jsx`
- Test: `web_dashboard/client/test/lib.test.js`

**Interfaces:**
- Consumes: Task 4's routes; `useAuth().isAdmin`.
- Produces:
  - In `lib/support.js` (ported to mobile in Task 9):
    - `SUPPORT_KINDS = {setup: 'Set this up for me', problem: 'Report a problem'}`
    - `STATUS_LABELS = {open: 'Open', in_progress: 'In progress', resolved: 'Resolved'}`
    - `SUPPORT_LIMITS` (same values as the server)
    - `awaitingReply(request, viewerIsAdmin) → boolean`
    - `sortRequests(list) → list` (newest `lastMessageAt` first)
    - `notificationPath(n) → string|null`
  - In `lib/supportApi.js` (same `call` pattern as `lib/zoneMembers.js`, but resolving the parsed JSON or `{error}`):
    - `createSupportRequest(user, body) → {id}|{error}`
    - `postSupportMessage(user, id, text) → {}|{error}`
    - `updateSupportRequest(user, id, {status?, assign?}) → {}|{error}`
  - Routes: `/help` and `/help/:id`.

- [ ] **Step 1: Write the failing tests:**

```js
test('awaitingReply: the other side wrote last and it is not resolved', () => {
  assert.equal(awaitingReply({ status: 'open', lastMessageFrom: 'customer' }, true), true)
  assert.equal(awaitingReply({ status: 'open', lastMessageFrom: 'customer' }, false), false)
  assert.equal(awaitingReply({ status: 'in_progress', lastMessageFrom: 'admin' }, false), true)
  assert.equal(awaitingReply({ status: 'resolved', lastMessageFrom: 'admin' }, false), false)
})

test('notificationPath: a request first, else its zone, else nowhere', () => {
  assert.equal(notificationPath({ requestId: 'r1', zoneId: null }), '/help/r1')
  assert.equal(notificationPath({ zoneId: 'z1' }), '/zones/z1')
  assert.equal(notificationPath({}), null)
})

test('sortRequests puts the latest activity first and tolerates a missing time', () => {
  const t = ms => ({ toMillis: () => ms })
  const out = sortRequests([{ id: 'a', lastMessageAt: t(1) }, { id: 'b', lastMessageAt: t(3) }, { id: 'c' }])
  assert.deepEqual(out.map(r => r.id), ['b', 'a', 'c'])
})
```

- [ ] **Step 2: Run it.** `npm test`. Expected: FAIL.

- [ ] **Step 3: Implement** `lib/support.js` and `lib/supportApi.js`.

- [ ] **Step 4: Run it.** `npm test`. Expected: PASS.

- [ ] **Step 5: Build the pages.**
  - **`HelpPage`:**
    - Lists the viewer's requests: an `onSnapshot` on `supportRequests where userId == uid`, sorted by `sortRequests`. Each row shows the kind, the subject,
      a status chip and an "Awaiting reply" chip.
    - A **New request** `Dialog` has a `.segmented` kind picker, an optional zone `<select>` (the viewer's zones via `memberIds
      array-contains`), subject, message and phone `TextField`s with `maxLength` from `SUPPORT_LIMITS`, and shows `{error}` inline.
  - **`SupportThreadPage`:**
    - Shows the request doc and its `messages` (ordered by `createdAt`) with live listeners, as bubbles aligned by `fromAdmin`.
    - Has a reply box. Replies to a resolved request carry the note "Replying reopens this request".
    - When `isAdmin`, it also shows the customer's email and phone, a zone link (plain `zoneName` when the zone is gone), status `.segmented`
      (open / in progress / resolved) and a Take / Release button.
  - **Navigation:** `App.jsx` routes. A sidebar **Help** item (`support_agent` icon) for everyone.
  - **`NotificationPanel`:** `TYPE_ICON.support = 'support_agent'`, and `openRow` navigates to `notificationPath(n)`.

- [ ] **Step 6: Verify in the sandbox.**
  - A customer opens a request; the admin gets a bell notification; clicking it opens `/help/:id`.
  - The admin takes the request, replies and resolves it; the customer sees each change live.
  - A customer reply reopens the request.
  - The 6th open request shows the server's message.

- [ ] **Step 7: Build.** `npm run build`. Expected: success.

- [ ] **Step 8: Commit.**

```bash
git add web_dashboard/client && git commit -m "feat(web): Help page with support threads"
```

---

### Task 8: Web: admin console

**Files:**
- Create: `web_dashboard/client/src/lib/adminApi.js`, `web_dashboard/client/src/pages/admin/AdminLayout.jsx`,
  `AdminOverviewPage.jsx`, `AdminUsersPage.jsx`, `AdminUserPage.jsx`, `AdminZonesPage.jsx`, `AdminDevicesPage.jsx`,
  `AdminSupportPage.jsx` (all under `pages/admin/`), and `web_dashboard/client/src/components/GiveDeviceDialog.jsx`
- Modify: `web_dashboard/client/src/lib/admin.js`, `web_dashboard/client/src/App.jsx`,
  `web_dashboard/client/src/components/layout/Sidebar.jsx`, `web_dashboard/client/src/components/layout/Layout.jsx`,
  `web_dashboard/client/src/components/AddZoneDialog.jsx`
- Test: `web_dashboard/client/test/lib.test.js`

**Interfaces:**
- Consumes: Task 5's routes; Task 6's `isAdmin`; Task 7's `STATUS_LABELS`, `awaitingReply` and `sortRequests`.
- Produces:
  - In `lib/adminApi.js`:
    - `listUsers(user) → {users}|{error}`
    - `setUserDisabled(user, uid, disabled) → {}|{error}`
    - `setUserAdmin(user, uid, admin) → {}|{error}`
    - `deleteUser(user, uid) → {success}|{error}`
  - In `lib/admin.js`:
    - `overviewCounts({users, zones, devices, requests}) → {users, zones: {healthy, attention, critical, unknown}, devices: {online, offline, unclaimed}, openRequests}`
    - `zonesWithout(zones, deviceType) → zones` (a camera needs a zone with no `cameraDeviceId`; anything else needs a zone with no `deviceId`)
  - `AddZoneDialog`'s optional prop `owner: {uid, email}`, and `openAddZone(owner?)` from the outlet context.
  - Routes `/admin`, `/admin/users`, `/admin/users/:uid`, `/admin/zones`, `/admin/devices` and `/admin/support`, inside an `AdminRoute` that
    redirects non-admins to `/dashboard`.

- [ ] **Step 1: Write the failing tests:**

```js
test('overviewCounts buckets zones by status and boards by state', () => {
  assert.deepEqual(overviewCounts({
    users: [{}, {}],
    zones: [{ status: 'healthy' }, { status: 'critical' }, { status: 'attention' }, {}],
    devices: [{ userId: 'u', status: 'online' }, { userId: 'u', status: 'offline' }, { userId: '', status: 'online' }],
    requests: [{ status: 'open' }, { status: 'in_progress' }, { status: 'resolved' }],
  }), { users: 2, zones: { healthy: 1, attention: 1, critical: 1, unknown: 1 },
        devices: { online: 1, offline: 1, unclaimed: 1 }, openRequests: 2 })
})

test('zonesWithout offers only zones free for that board type', () => {
  const zones = [{ id: 'a', deviceId: 'X' }, { id: 'b', cameraDeviceId: 'C' }, { id: 'c' }]
  assert.deepEqual(zonesWithout(zones, 'indoor').map(z => z.id), ['b', 'c'])
  assert.deepEqual(zonesWithout(zones, 'camera').map(z => z.id), ['a', 'c'])
})
```

- [ ] **Step 2: Run it.** `npm test`. Expected: FAIL.

- [ ] **Step 3: Implement** both helpers and `lib/adminApi.js`.

- [ ] **Step 4: Run it.** `npm test`. Expected: PASS.

- [ ] **Step 5: Build the console.**
  - **`AdminLayout`:** `PageHeader` "Admin" plus a `.tab` row (Overview, Users, Zones, Devices, Support) and an `<Outlet>`. A sidebar **Admin**
    item (`admin_panel_settings` icon) shows only when `isAdmin`.
  - **Overview:** one-shot `getDocs` of `zones`, `devices` and the inbox query, plus `listUsers`. Shows count cards (`overviewCounts`) and
    lists of zones in attention or critical, offline boards and the newest open requests. Has a Refresh button.
  - **Users:** a `.table` searchable by email or name, with disabled and admin `.chip`s.
  - **User detail:**
    - Shows their zones (`getDocs where userId == uid`, linking to `/zones/:id`), boards and requests.
    - Actions, each in a confirm `Dialog`: disable/enable; reset password (`useAuth().resetPassword(email)`); grant or revoke admin (the dialog says
      "takes effect at their next sign-in"); delete (enabled only after the admin types the user's email); **Add zone for this
      customer** (`openAddZone({uid, email})`).
  - **Zones:** every zone with the owner's email (joined from `listUsers`), status, board online and plant count (one `getDocs` of `plants`,
    counted by `zoneId`). Rows open `/zones/:id`, and an Analytics link goes to `/analytics?zone=:id`.
  - **Devices:** every board with type, owner email, zone, online and last sync. Rows link to `/devices/:id`. Unclaimed boards get
    **Give to customer**.
  - **`GiveDeviceDialog`:**
    - Pick a user, then optionally a zone from `zonesWithout(theirZones, device.deviceType)`.
    - Writes in order: `devices/{id}` `{userId}`; then, with a zone, `zones/{zoneId}` `{deviceId | cameraDeviceId, hasLight, hasFertilizer}`
      (no flags for cameras) and `devices/{id}` `{assignedZoneId}`.
    - Shows the error and stops at the first failed write.
  - **Support:** an `onSnapshot` on `orderBy('lastMessageAt', 'desc').limit(200)` (support traffic is small, so a listener is fine), with status filter
    `.chip`s and "Awaiting reply" via `awaitingReply(r, true)`. Rows open `/help/:id`.
  - **`AddZoneDialog`:** with `owner`, it writes `userId: owner.uid`, `memberIds: [owner.uid]` and `members: {[owner.uid]: owner.email}`.

- [ ] **Step 6: Verify in the sandbox.**
  - A non-admin at `/admin` is redirected.
  - The admin sees correct counts.
  - Give the simulator's unclaimed board to a customer and into their zone; the customer's Devices page shows it, and the fake sensor
    data reaches their zone.
  - Add a zone for a customer; it appears on their dashboard.
  - Disable, then enable, a user; that user's API calls fail while disabled.
  - Grant admin to a second user, who sees Admin after signing in again.
  - Delete a throwaway user.

- [ ] **Step 7: Build.** `npm run build`. Expected: success.

- [ ] **Step 8: Commit.**

```bash
git add web_dashboard/client && git commit -m "feat(web): admin console for users, zones, devices and support"
```

---

### Task 9: Mobile: Help, support threads and notifications

**Files:**
- Create: `mobile_app/lib/models/support_request.dart`, `mobile_app/lib/utils/support.dart`,
  `mobile_app/lib/services/firestore/support_service.dart`, `mobile_app/lib/screens/help/help_screen.dart`,
  `mobile_app/lib/screens/help/support_thread_screen.dart`
- Modify: `mobile_app/lib/models/notification_model.dart`, `mobile_app/lib/screens/notifications/notifications_screen.dart`,
  `mobile_app/lib/screens/profile/profile_screen.dart`, `mobile_app/lib/services/auth_service.dart`
- Test: `mobile_app/test/logic_test.dart`

**Interfaces:**
- Consumes: Task 4's routes and doc shapes; web Task 7's test cases.
- Produces:
  - Models: `SupportRequest.fromMap(String id, Map<String, dynamic> m)` and `SupportMessage.fromMap(...)`, with `fromDocument` calling `fromMap`.
    Fields follow the spec, with `DateTime?` for timestamps.
  - In `utils/support.dart`:
    - `const supportKinds = {'setup': 'Set this up for me', 'problem': 'Report a problem'}`
    - `const statusLabels = {...}` and `const supportLimits = (subject: 120, message: 2000, phone: 30)`
    - `bool awaitingReply(SupportRequest r, {required bool viewerIsAdmin})`
  - `SupportService`:
    - `Stream<List<SupportRequest>> watchMine(String uid)`, sorted newest first
    - `Stream<List<SupportMessage>> watchMessages(String id)`
    - `Future<({String? id, String? error})> create({required String kind, String? zoneId, required String subject, required String message, String? phone})`
    - `Future<String?> reply(String id, String text)` (null on success)

    The REST calls follow `ZoneMemberService._call`.
  - `AppNotification.requestId: String?`.

- [ ] **Step 1: Write the failing tests** in `logic_test.dart`, mirroring the web cases:

```dart
group('support', () {
  SupportRequest req(String status, String from) =>
      SupportRequest.fromMap('r', {'status': status, 'lastMessageFrom': from, 'kind': 'problem'});
  test('awaitingReply: the other side wrote last and it is not resolved', () {
    expect(awaitingReply(req('open', 'customer'), viewerIsAdmin: true), isTrue);
    expect(awaitingReply(req('open', 'customer'), viewerIsAdmin: false), isFalse);
    expect(awaitingReply(req('in_progress', 'admin'), viewerIsAdmin: false), isTrue);
    expect(awaitingReply(req('resolved', 'admin'), viewerIsAdmin: false), isFalse);
  });
  test('fromMap tolerates missing fields', () {
    final r = SupportRequest.fromMap('r', {});
    expect(r.status, 'open');
    expect(r.zoneId, isNull);
    expect(r.subject, '');
  });
});
```

- [ ] **Step 2: Run it.** Run: `cd mobile_app && flutter test`. Expected: FAIL (compile error, missing files).

- [ ] **Step 3: Implement** the models and `utils/support.dart`.

- [ ] **Step 4: Run it.** `flutter test`. Expected: PASS.

- [ ] **Step 5: Build the screens and hooks.**
  - **Profile:** a **Help & support** `_ProfileListItem` (`Icons.support_agent`), placed after Notifications, opens `HelpScreen`.
  - **`HelpScreen`:** a `StreamBuilder` on `watchMine`, with status and "Awaiting reply" chips, and a FAB or button that opens a bottom-sheet form. The form has a
    `SegmentedButton` for the kind, a zone dropdown (the user's zones from `ZoneService`), and fields with `maxLength` from `supportLimits`; it shows the error inline.
  - **`SupportThreadScreen`:** a `StreamBuilder` on the request doc and `watchMessages`, with bubbles aligned by `authorId == uid`, and a reply field. Admins
    who open it from a notification can reply there too.
  - **Notifications:** `notification_model.dart` reads `requestId`. `notifications_screen.dart` adds `case 'support'` →
    `Icons.support_agent` with `secondaryContainer`, and `onTap` opens `SupportThreadScreen(requestId)` when set, else the zone as
    today.
  - **Account deletion:** `_deleteAccountDirectly` deletes each `supportRequests where userId == uid`, messages first, then the
    request, before the `users` doc. The comment names the server's `deleteAccount`.

- [ ] **Step 6: Analyze.** Run: `flutter analyze && flutter test`. Expected: no issues, all PASS.

- [ ] **Step 7: Verify on the emulator** against the sandbox (`run-grownex`).
  - A customer opens a request from Profile → Help & support.
  - A web admin replies; the phone shows the reply live and a `support` notification that opens the thread.
  - Take a screenshot.

- [ ] **Step 8: Commit.**

```bash
git add mobile_app && git commit -m "feat(mobile): Help & support with request threads and support notifications"
```

---

### Task 10: Docs, graph and full verification

**Files:**
- Modify: `CLAUDE.md`, `README.md`, `web_dashboard/README.md` (sandbox: how to make an admin), `graphify-out/*`

- [ ] **Step 1: Update `CLAUDE.md`.**
  - REST endpoints actually called: `/api/support/*` (both apps) and `/api/admin/*` (web).
  - Data model: `supportRequests` and its messages; `users.admin`; the `requestId` notification field and the `support` type.
  - Rules: the admin claim, and that it's granted by `make-admin.js` and the admin routes.
  - Delete cascades: `deleteAccount` in `services/accountDeletion.js`, and support requests in both account deletions.
  - Parity table: `lib/support.js` ↔ `utils/support.dart`; `HelpPage` / `SupportThreadPage` ↔ `screens/help/*`;
    `lib/supportApi.js` ↔ `support_service.dart`.
  - Commands: `node make-admin.js <email> [--revoke]`.

- [ ] **Step 2: Update the READMEs.** In `README.md`, add a setup step "Make the first admin" (run `make-admin.js`, sign out and back in) and the
  note that the rules must be deployed first. In `web_dashboard/README.md`, add making an admin in the sandbox.

- [ ] **Step 3: Update the graph.** `graphify update .`

- [ ] **Step 4: Run every suite.**

  ```bash
  cd web_dashboard/server && npm test && npm run test:integration
  cd ../client && npm test && npm run build
  cd ../../mobile_app && flutter analyze && flutter test
  cd ../device_simulator && npm test
  ```

  Expected: all PASS, with no new analyzer issues.

- [ ] **Step 5: Commit.**

```bash
git add CLAUDE.md README.md web_dashboard/README.md graphify-out && git commit -m "docs: admin role, support requests, first-admin setup"
```

- [ ] **Step 6: Review and PR.** Run `/code-review high` on the branch, fix the findings, then push and open the PR. The PR
  body lists the manual rollout steps:
  1. Hazim deploys the rules.
  2. Deploy the server and web.
  3. Ship a mobile build.
  4. Run `make-admin.js` for the first admin, who then signs out and back in.
