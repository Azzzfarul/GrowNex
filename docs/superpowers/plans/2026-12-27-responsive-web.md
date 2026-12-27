# Responsive Web Dashboard Implementation Plan

> Executed natively, in one session (superpowers:executing-plans). Checkboxes track progress.

**Goal:** every page and dialog of the web dashboard works on a phone without sideways scrolling.

**Architecture:** Tailwind `max-sm:` variants (below 640 px) on the shared shell and component classes first
(`Layout`, `Sidebar`, `PageHeader`, `Dialog`, `index.css`), then only the pages those can't fix. No JS breakpoints.

**Tech Stack:** React 18, Tailwind 3.4, no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-27-responsive-web-design.md`

## Global Constraints

- From 640 px up nothing changes, except bugs that also show there.
- M3 roles only (`bg-surface-container`, …), no raw colours. Every control keeps an accessible name.

## Review Focus

- Long unbroken names (board IDs, emails, zone names) at 360 px: wrap or truncate, never widen the page.
- A phone held sideways (844×390): every rail item is reachable.
- An admin on a phone: Admin and Help are reachable, with Profile highlighted there.
- Unsaved schedule changes on a phone: Save and Cancel are visible above the bottom bar.
- Touch: no tooltip or hover state stays on after a tap.

## Tasks

Check for each: the sandbox at 360×740 and 390×844 (touch emulation) reports no element past the right edge.

- [x] **1. Shell.** `Layout.jsx`: `flex-col-reverse sm:flex-row`, `h-dvh`. `Sidebar.jsx`: 64 px bottom bar below `sm`;
  Help and Admin items and the theme button `max-sm:hidden`; Profile looks active on `/help*` and `/admin*`; the rail
  scrolls when short. `ProfilePage.jsx`: `sm:hidden` card with Help and (admins) Admin rows.
- [x] **2. Page header.** `PageHeader.jsx`: new `filters` prop for wide controls (own row on phones, before the actions
  on desktop); `actions` buttons are icon-only on phones through `.header-actions` in `index.css`. `AnalyticsPage.jsx`
  passes its zone and range as `filters`.
- [x] **3. Shared classes.** `index.css`: stacked `.tab`, tighter `.table` cells, tooltips and hover layers only where the
  device hovers, `.btn-compact`. `Dialog.jsx`: `grid-cols-1` so content can't widen it, `90dvh`. `NotificationPanel.jsx`:
  at most the screen's width less the page margins.
- [x] **4. Tables.** `DevicesPage.jsx`, `AdminUsersPage.jsx`, `AdminZonesPage.jsx`, `AdminDevicesPage.jsx`: secondary
  columns `max-sm:hidden`, their values on a `sm:hidden` line under the name.
- [x] **5. Remaining pages.** Whatever the survey still flags (Dashboard tiles, Automation settings, help request rows,
  New request dialog, login and register).
- [x] **6. Verify and document.** `npm test`, `npm run build`; 1280 px before/after comparison; dark theme; keyboard focus.
  Update `CLAUDE.md`. Screenshots to the untracked `responsive-screenshots/`.
