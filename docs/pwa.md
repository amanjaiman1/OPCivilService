# Installable app (PWA)

The Chronicle installs to a home screen / desktop and keeps working without a
connection. No PWA framework is used — the pieces are small and explicit.

## What's in the box

| Piece | File |
| --- | --- |
| Web app manifest | `public/manifest.webmanifest` |
| Service worker | `public/sw.js` |
| Offline fallback document | `public/offline.html` |
| Icons (192, 512, maskable, apple-touch, notification badge) | `public/icons/*` |
| The browser tab's icon | `src/app/favicon.ico`, `public/icons/favicon-{16,32,48,64}.png` |
| Icon generator, for both, from the brand's master image | `scripts/brand-assets.mjs` (`npm run brand:assets`), see `docs/brand/BRAND.md` |
| Pictures in the install dialog | `public/screenshots/*.jpg`, written by `scripts/seo-screenshots.ts` |
| The app: install banner, Settings and Appearance card | `src/components/pwa/install-prompt.tsx` |
| The app: SW registration, offline pill, the update where no top bar is mounted | `src/components/pwa/pwa-layer.tsx` |
| The app: where an update shows, and loading its code only when needed (REVEL) | `src/components/pwa/update-entry.tsx` |
| The app: the update capsule, banner and quiet reminder (REVEL) | `src/components/pwa/update-capsule.tsx`, `update-capsule.module.css` |
| The waiting worker, "Update now" and the reload guard (REVEL) | `src/lib/app-update.ts` |
| When an update may go ahead, and its timings (pure, REVEL) | `src/lib/update-plan.ts` |
| What a reload would cost right now: the app's work holds | `src/lib/work-in-progress.ts` |
| The quiet page where a newer version takes over (REVEL) | `public/updating.html` |
| The public site: SW registration, "Install app" in the header, the offer on the home page | `src/components/marketing/install-app.tsx` |
| Registration, install state and hooks, for both | `src/lib/pwa.ts` |
| `theme-color` ↔ surface sync | `src/components/pwa/theme-color-sync.tsx` |
| Manifest link, icons, iOS meta | `src/app/layout.tsx` |
| No-store headers for `sw.js` / manifest | `next.config.mjs` |

## Installing

The app can be installed from the public site as well as from inside the app,
because the site is where people arrive.

- **On the public site**, an **Install app** button sits in the header beside
  *Sign in*, and the home page's "Works on any device" card offers the same.
  They appear only where they can help: when the browser is ready to install
  (Chrome, Edge, Android), on an iPhone or iPad, and in Safari 17 or later on a
  Mac. Elsewhere, and once the app is installed, they don't show at all.
- **In the app**, a banner appears bottom-right once the browser reports the
  app installable, and **Settings → Install the app** (also under the theme
  choices in Appearance) is always there, including after the banner was
  dismissed.
- **Chrome / Edge / Android** open the browser's own install dialog. With
  `screenshots` and a `description` in the manifest, Chrome shows its richer
  dialog: the pictures in `public/screenshots/`, wide ones on a computer and
  narrow ones on a phone.
- **iPhone and iPad** have no install API, so the steps are shown instead:
  Share → *Add to Home Screen*. **Safari on a Mac**: File → *Add to Dock*.
- Dismissing the app's banner suppresses it for 14 days
  (`upsc-chronicle-install-dismissed` in `localStorage`); Settings still offers it.

`beforeinstallprompt` often fires before React hydrates, so an inline script in
`app/layout.tsx` stashes the event on `window.__chronicleInstallEvent`.
`lib/pwa.ts` keeps one install state for the whole page and every button reads
it, so they change together: the browser's event can only be used once, and
after one button has opened the dialog the others stop offering it.

### Why the public site registers the worker too

Chrome still requires a service worker with a fetch handler before it shows
its own install offer (the address-bar icon, the Android banner) and fires
`beforeinstallprompt`. When the public site was split from the app, only the
app's pages registered the worker, so a visitor who came to the home page was
never offered the app. The public pages now register it as well, after the page
has finished loading and the browser is idle, so it never competes with what
the visitor came to see. It loads only `lib/pwa.ts`, none of the app.

Lighthouse and PageSpeed Insights no longer have a PWA section (it was removed
in Lighthouse 12), so they can't confirm any of this. Chrome DevTools →
Application → Manifest shows the manifest, its installability and any errors.

## Caching strategy

The service worker only ever touches **same-origin GET** requests. Supabase
auth/sync traffic, anything cross-origin, and all mutations go straight to the
network, untouched.

| Request | Strategy | Cache |
| --- | --- | --- |
| Documents (navigations) | network-first, with navigation preload → cached route → `offline.html` | `chronicle-pages-<version>` |
| `/_next/static/*`, `/_next/image` | cache-first (content-hashed, immutable) | `chronicle-assets-<version>` |
| Other static assets, fonts, images | stale-while-revalidate | `chronicle-assets-<version>` |
| `offline.html`, manifest, icons | precached on install | `chronicle-shell-<version>` |
| RSC/flight payloads (`?_rsc`, `RSC:1`), `/api/*` | never cached (vary by header) | — |
| Video (`/media/*.mp4`) | never touched — range requests are left to the browser | — |

`<version>` is `CACHE_VERSION` in `public/sw.js`.

**Navigation preload** is switched on when the worker activates: the browser
starts the network request for a page while the worker is still waking up, and
the worker uses that response. A page therefore arrives as fast with the worker
as without it, which matters now that the public site runs it on every visit.

Pages are keyed by **pathname with the query stripped**, so `/journal?new=1`
reuses the cached `/journal` document — the app reads its own query string on
the client, so the HTML is interchangeable.

A route you have opened before works offline. A route you have never opened
falls back to `offline.html`, which is a standalone document with no app
JavaScript — it renders even when nothing else can, and reloads itself as soon
as the connection returns.

### Rolling out a new version

Documents are network-first, so a fresh build is picked up on the next online
navigation. A tab still running an older version can't save over data written
by a newer one: the server refuses it and the app asks for a reload.
Registrations are checked on load, on window focus and hourly, as before.

**REVEL (Project ONE, 4 December 2026)** replaced the old *"A new version is
ready → Reload"* toast, which sat over the dock and reloaded over whatever was
open. The service-worker lifecycle is the same: a newer worker installs in the
background and waits until the student takes it. `public/sw.js` didn't change.

**Where it shows.** Nothing is drawn while no update waits, and no space is
kept for it. When one waits:

- On a computer, a capsule in the top bar: **A better DoOrDie is ready.**
  with **Later** and **Update now**.
- On a phone, a short banner under the top bar: the same, with a second
  line, "Update when you're ready." It is in the page's flow, so it covers
  nothing.
- Quietly, as a small "Update ready" glyph in the top bar that opens a panel
  with the same words: after Later, while work is open, while a dialog is up,
  or while files upload (`updateProminence`).
- On the sign-in screens, which have no top bar, as a capsule at the top of
  the screen (`UpdateFallback`, from the layer under every page).

In the panel and the phone banner, **See what's new** opens Discover where a
release has really been published for the student. A waiting build is never
presented as an announcement.

**Later** quiets it for 8 hours in this tab (`doordie-update-later` in
`sessionStorage`).

| A newer version waiting (computer) | On a phone | After Later |
| --- | --- | --- |
| ![The update capsule in the top bar](project-one/evidence/k-update-ready-1440.jpg) | ![The update banner under the top bar](project-one/evidence/k-update-banner-390.jpg) | ![The quiet reminder](project-one/evidence/k-update-later-390.jpg) |

**Update now never reloads over work that would be lost.** Each part of the
app says what a reload would cost it right now (`holdWork` and `useWorkHold`
in `lib/work-in-progress.ts`), and `planUpdate` (`lib/update-plan.ts`) decides:

| Hold | Examples | What Update now does |
| --- | --- | --- |
| none | | Updates |
| `active`: nothing would be lost | Your day's unfinished entry (kept as a draft in this tab), a diary entry (saved first), an account's Focus session (carries on after the reload) | "Your work stays on this device. It's kept before DoOrDie reloads, and it's here again after the update." **Update and keep it** runs each hold's `keep`, then updates |
| `unsaved` with a `keep` | | The same |
| `unsaved` without one | A goal, habit, weekly review or plan being set up; onboarding | Waits: "Finish what you're doing first", listing them. Once they end, Update now works |
| `busy`: a reload would cut it short | Echo listening, reading or saving, or holding words or a review in memory; Your day saving; files uploading; signing in, switching account, restoring or signing out | Waits, the same way |

If a `keep` fails ("…it couldn't be kept on this device"), the update waits.
Anything that started while it was getting ready (a recording, an upload)
still comes first.

**Getting ready.** "Preparing your update…" while drafts are kept, then
"Saving your changes before updating…" only while the account really has
changes on their way to the cloud (`beforeUpdatePending`). The account gets up
to 2.5 s to send them, as before (`settleBeforeUpdate`), and they're on this
device either way.

**The handover.** Online, the page then goes to `/updating.html?to=<the path
it was on>`. That page is standalone: inline styles in the account's theme, no
app JavaScript, no build chunks. It says "Updating DoOrDie…" and "Your work is
kept on this device. You'll be back where you were in a moment." After 400 ms
it posts `SKIP_WAITING` to the waiting worker, goes back with
`location.replace(to)` when `controllerchange` fires, and goes back after
10 s either way. It accepts `to` only as a path on this site
(`/^\/(?![\/\\])/`, so no `//host` or `/\host`), and otherwise goes to
`/dashboard`.

Why a page of its own: Chromium lets a waiting worker take over only once the
current one has finished every request it's handling. While building this,
posting `SKIP_WAITING` from a busy app page (an account sync, or fetches right
after it) left the new worker in `installed` indefinitely in headless
Chromium, and the page's next navigations and reloads hung behind it. A fixed
quiet delay on the app page helped but wasn't reliable. Re-posting, calling
`registration.update()` and forcing a reload were tried and rejected. With the
quiet page, the browser scenarios K, L and M have passed on every run since.
This was seen in headless Chromium only; Safari and Firefox weren't tested.

**Offline**, that page can't load, so the app asks the waiting worker itself
after a 400 ms quiet moment (`QUIET_MS`) and reloads once it has taken over.

**Back in the app**, a mark in `sessionStorage` (`doordie-update-reload`)
says the reload was the update's own:

- No worker waiting any more: "You're up to date.", once, briefly.
- A worker still waiting: "The new version didn't take over. Nothing was
  lost: your work is on this device." with **Try again**. It never reloads
  again by itself.
- More than two attempts within a minute (`MAX_RELOAD_ATTEMPTS`): it stops
  and says "Close the app's other tabs, then try again."
- The page never left for the handover within 10 s
  (`ACTIVATION_TIMEOUT_MS`): "The update didn't start: this page stayed open.
  Nothing was lost." Offline, a worker that doesn't take over in 10 s: "The
  new version didn't take over in time. Nothing was lost."
- Another tab, or the browser, activated the newer worker under this page:
  "DoOrDie was updated in another tab." and "Reload this tab when you're
  ready to finish updating." It doesn't reload under the student. No tab can
  stop another from updating; drafts kept in storage are what survive either
  way.

| Waiting for work | Keeping work | Didn't take over | Updated elsewhere |
| --- | --- | --- | --- |
| ![The update waits for a goal being set up](project-one/evidence/l-update-waits-1440.jpg) | ![The update says what it keeps](project-one/evidence/l-update-keeps-1440.jpg) | ![The update reports it didn't finish, nothing lost](project-one/evidence/m-update-failed-1440.jpg) | ![Another tab took the update](project-one/evidence/m-updated-elsewhere-1440.jpg) |

**What each page carries.** `update-entry.tsx`, mounted on every app page, is
small. Once the page is idle (`requestIdleCallback`, at most 3 s) it loads the
watcher (`lib/app-update.ts`), and it loads the capsule (`update-capsule.tsx`)
only once a newer version is waiting. The public site registers the worker
through `lib/pwa.ts` alone and never loads any of this.

**Tests.** `tests/project-one-revel.test.ts` (15 tests, a fake service
worker) covers the plan, the phases, the reload guard and another tab taking
the update. `npm run test:e2e:project-one` scenarios K, L and M change
`public/sw.js` on disk while the server runs, so a newer worker really
installs and waits (in M, one that never takes over), and put the file back
afterwards.

Bump `CACHE_VERSION` in `public/sw.js` to discard every previous cache on the
next activation (do this if a caching rule changes, not for ordinary releases).
REVEL didn't bump it.

`sw.js` and the manifest are served with `max-age=0, must-revalidate` via
`next.config.mjs`, so an update can never be blocked by a stale worker.

## The installed window

The manifest asks for `standalone`: the app opens in its own window with the
system's title bar, coloured by `theme_color`, and on a phone full screen. It
used to ask for `window-controls-overlay` first, which lets an app draw over its
title bar; this app draws no title bar of its own, so an installed window that
had it switched on had nothing to be dragged by. It was removed.

## Icons

Every icon is made from the brand's master image, `brand/doordie-mark.png` (the
DoOrDie emblem as supplied, transparent), by one script:

```bash
npm run brand:assets
```

It writes `icon-192` and `icon-512` (the emblem on a dark ink tile with
transparent rounded corners), `icon-maskable-{192,512}` (a full-bleed tile, the
emblem inside the maskable safe zone), `apple-touch-icon.png` (opaque, since iOS
fills transparency with black) and `badge-96.png` (the notification badge:
Android draws only its shape) into `public/icons/`, and the browser tab's
`favicon-{16,32,48,64}.png` and `src/app/favicon.ico` (transparent, with a faint
ink edge so the white glass still reads on a light tab bar). The whole set, and
the emblem's sizes for the interface, are described in `docs/brand/BRAND.md`.

**The versions are automatic.** The icons are served with a year-long,
immutable cache (`next.config.mjs`), so a browser that already has
`/icons/icon-192.png` never asks for it again. Every reference therefore
carries `?v=<hash>`, a hash of the master and the script, so a new emblem gets
new addresses. The script writes them into `src/lib/brand/assets.ts` (which
`src/app/layout.tsx`, `src/lib/seo/config.ts` and
`src/components/notifications/notifier.tsx` import) and stamps them into
`public/manifest.webmanifest`, `public/sw.js`, `public/offline.html` and
`public/updating.html`. A changed icon address is also what tells an installed
Android app to update its icon.

`offline.html` hand-copies the theme tokens (it can't import the app's CSS), so
refresh it too if those move — see `docs/design-system.md`.

## Notes and caveats

- The service worker is only registered in **production builds**
  (`next start`, or the deployed site) — `next dev` is left alone so HMR works.
  It is registered on every page, public and private, after the page has loaded.
- It needs a secure context: HTTPS, or `localhost`.
- Data lives in `localStorage` and syncs to Supabase when online. Offline
  editing is allowed on a device whose copy is verified as the account's (it
  carries a sync stamp), and pushes when the connection returns. A fresh
  install, or a browser whose site data was cleared, downloads the account
  before anything is editable: see [Sync safety](./accounts.md#sync-safety).
- The worker never reads, clears or writes `localStorage` or IndexedDB; it
  manages only its own caches. Clearing caches, updating, or uninstalling the
  app can't reset the account, in the cloud or on the device, beyond what the
  browser itself deletes.
- With cloud sync enabled, an expired Supabase session cannot be refreshed
  offline, so a cold offline launch after the token expires shows the sign-in
  screen. Local-only builds (no Supabase env vars) are unaffected.

### Bedtime action fallback

A worker that supports notification actions offers Sleeping now for an
eligible bedtime reminder. On an unsupported client or a failed request,
the notification opens the Life Dashboard for manual confirmation. The
worker does not cache credentials in the app's data store or queue an
offline mutation. Browser and OS delivery still require verified Web Push
support and permissions.
