# Responsive web dashboard: design

**Goal:** the web dashboard is comfortable on a phone browser (the only GrowNex app an iPhone has), with
the current Material 3 theme, and desktop stays as it is.

**Non-goals:** new colours or components, separate mobile pages, PWA/offline, changes to the Flutter app.

## What breaks today (measured at 390 px)

- The navigation rail takes 80 of 390 px on every page.
- Add device dialog is 416 px wide: "Claim device" is cut off. Its grid track grows to the content's width.
- Analytics header actions run to 550 px, so the page pans sideways.
- The notification panel is 90vw wide, anchored to the bell, and cut off on the left.
- Tables (Devices, Monitoring readings, admin Users/Zones/Devices) need 529–866 px in a 278 px card.
- The bell's hidden tooltip alone makes most pages pan sideways by 9 px.

## Approaches

1. **Bottom navigation bar below `sm` (640 px), rail and drawer above. Chosen:** it is M3's own pattern for
   compact windows and what the Flutter app does, so both phones feel the same.
2. Slide-out menu: navigation costs an extra tap and is hidden.
3. Separate mobile pages: every feature maintained twice.

## Design

Phone means below Tailwind's `sm` (640 px); everything from `sm` up renders as before.

- **Navigation:** bottom bar with Dashboard, Plants, Analytics, Devices, Profile (the Flutter app's five).
  Help and Admin are rows on the Profile page, shown on phones only; Profile stays highlighted on those pages.
  The theme button is left out on phones (Profile has the theme setting). `viewport-fit` stays at its default, so the
  browser itself keeps the page clear of a notch or home indicator.
- **Page header:** title and actions share one row; action buttons show their icon only (label kept for
  screen readers); wide controls (Analytics zone and range) take their own row under the title.
- **Tables:** less important columns are hidden and their values shown under the row's name. No sideways scroll.
- **Tabs:** a zone's four tabs share the width, icon above label. Admin's five do too.
- **Dialogs, sheets, notifications:** never wider than the screen; the notification panel spans it.
- **Phone held sideways:** the rail stays and scrolls when it is taller than the window.
- **Viewport height:** `dvh`, so the browser's address bar doesn't cover the bottom bar.

## Done when

No page or dialog scrolls sideways at 360 and 390 px, every action is reachable there, and 1280 px looks
unchanged, in light and dark.
