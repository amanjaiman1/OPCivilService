# Project FLUID: final report

Two loaders, one identity. DoOrDie now shows the **Liquid Ripple** while no workspace exists yet, and **Three-Body** for every other wait. The ring, the dots, the top progress bar, the Admin Center's spinner, the skeleton pulses, every spinning icon that meant "loading" and the two Lottie files are gone. Nothing waits on an animation, and the page-change lifecycle is the one that was there before.

## Implementation summary

**One system** in `src/components/ui/loaders/`:

| Piece | What it is |
|---|---|
| `liquid-ripple.tsx` | The Uiverse "tricky-turtle-16" ripple: five glass layers at the source's insets (40, 30, 20, 10, 0%), z-order, 2s cycle, 0.2s stagger and 1.3 peak, around the authentic DoOrDie mark (`components/layout/logo.tsx`, unchanged), which lights in the theme's accent at each peak. Server-rendered. |
| `three-body.tsx` | The Uiverse "tidy-walrus-92" loader, verbatim geometry and timing (0.8s wobble, 2s turn, the source's delays, transform origins and opacities), in the theme's accent, at 16, 24, 35 and 48px. Pure, no hooks. |
| `loading-state.tsx` | Three-Body as a page, section or inline wait: one polite status, shown after 120ms, with a "still loading" line after 3s where that's true. |
| `loaders.css` | Both, scoped (`fluid-` classes and keyframes), with theme, Reduce motion, Reduce transparency and lite-graphics rules. Loaded by the root layout, so both are in the first paint before hydration. Both attributions at the top; full MIT texts in `THIRD_PARTY_NOTICES.md`. |

**Around it:**

- `BootScreen` keeps its role and shows the ripple, **DoOrDie**, **MAKE EVERY DAY COUNT** and the message, with the message line reserved so nothing shifts. A start-up crosses up to three of these screens (account check, account, this device's records); each new one takes up the first one's clock and message (`useContinuousTimeline`), so the ripple never restarts.
- `PageLoading` and `Loading` keep their roles and show Three-Body, on phones too (the old dots were desktop only).
- `AdminLoader` is a thin wrapper over Three-Body. The Admin Center has no loader of its own.
- `Button` gains `busy`: disabled, `aria-busy`, and Three-Body in place of the leading icon, in the button's colours.

**What differs from before:** five loader designs (gradient ring, dots, bar, admin spinner, `Loader2` and spinning icons, plus pulsing skeletons) became two; the top bar became Three-Body in the top bar; phones gained an in-page loader; admin page changes gained the same page-change loader as the app; duplicate loaders for one operation were removed (see Navigation and the inventory).

## Loader inventory

All 55 loading surfaces, with what each waits for, what it was, what it is now and how it was verified, are in [`LOADER_INVENTORY.md`](LOADER_INVENTORY.md): 6 full-screen (Liquid Ripple), 17 page and section waits and 28 actions (Three-Body), 4 removed, and the surfaces reviewed and deliberately kept (determinate progress, idle refresh icons, decorative motion).

## Files

**Added (10):** `src/components/ui/loaders/{index.ts, liquid-ripple.tsx, three-body.tsx, loading-state.tsx, loaders.css}`, `THIRD_PARTY_NOTICES.md`, `tests/loaders.test.ts`, `tests/e2e/loaders.e2e.mjs`, `scripts/fluid/{perf.mjs, visual-evidence.mjs}`, and `docs/fluid/` (this report, the inventory, evidence).

**Removed (2):** `public/loading (1).lottie`, `public/loading (2).lottie`.

**Changed (61):** `package.json` (the `test:e2e:loaders` script only), `src/app/layout.tsx`, `src/app/globals.css`, `src/app/crimson-liquid-glass.css`, `src/components/ui/{loading.tsx, button.tsx, misc.tsx}`, `src/components/layout/{route-transition.tsx, topbar.tsx, data-backup.tsx}`, `src/components/account/{boot-screen.tsx, account-menu.tsx, sync-safety.tsx}`, `src/components/sleep/sleep-gate.tsx`, `src/components/auth/auth-ui.tsx`, `src/app/(product)/(auth)/layout.tsx`, `src/app/(product)/(app)/{loading.tsx, coach/page.tsx}`, the Admin Center (`admin-loader.tsx`, `admin-shell.tsx`, `refresh-data.tsx`, `admin/ui.tsx`, `admin/loading.tsx`, Data Guardian's account, mass, package-import and recovery parts, Popup Studio's audience, fields, media, dialogs, studio panels and editor, announcements, changelog, audit, reviews, settings), attachments (`attachment-tray.tsx`, `file-preview.tsx`, `file-tile.tsx`), Daily Capture (`capture-workspace.tsx`, `capture-provider.tsx`), `diary-editor.tsx`, notifications (`centre.tsx`, `settings-pane.tsx`), help (`help-feedback.tsx`, `feedback-form.tsx`), settings (`account-settings.tsx`, `data-settings.tsx`, `recovery-panel.tsx`, `review-settings.tsx`, `review-wizard.tsx`), `error-screen.tsx`, `start-demo.tsx`, `review-invitation.tsx`, popups (`popup-blocks.tsx`, `youtube-video.tsx`), `scripts/perf/nav-probe.mjs`, `docs/design-system.md`, `docs/performance-optimization-report.md`.

No dependency was added or changed (`package-lock.json` untouched). No data, schema, auth, permission, recovery, publishing, theme-definition, logo, SEO or PWA logic changed.

## Visual evidence

All in [`evidence/`](evidence/), real Chromium renders of a production build against the local mock (test accounts, synthetic data). The start-up stills are the page as the server sends it, with every script held back, so they show exactly what a cold start shows before hydration.

| What | Files |
|---|---|
| Liquid Ripple, four themes, computer (innermost peak, mark lit) and phone | `ripple-{lavender,light,dark,crimson-liquid-glass}-{desktop,phone}.jpg` |
| The swell's full reach (outermost layer at its peak) | `ripple-*-desktop-outer-peak.jpg` |
| Nine widths, a short laptop and a phone on its side | `ripple-width-{320x568,375x667,390x844,430x932,768x1024,1024x768,1280x800,1440x900,1920x1080,1280x600,844x390}.jpg` |
| Two full cycles and more, recorded | `recordings/ripple-{lavender,dark,crimson-liquid-glass}-two-cycles.webm` |
| Reduce motion, Reduce transparency, lite graphics | `reduced-motion-{lavender,dark}.jpg`, `reduced-transparency-{lavender,dark,crimson}.jpg`, `lite-graphics-light.jpg` |
| Three-Body's four sizes in each theme; two turns recorded | `three-body-sizes-*.jpg`, `recordings/three-body-two-turns.webm` |
| A slow page change: computer, phone; recorded | `nav-desktop-top-bar.jpg`, `nav-desktop-top-bar-close.jpg`, `nav-phone-top-bar.jpg`, `recordings/nav-desktop-slow-change.webm` |
| A page waiting for its code (the top bar gives way) | `page-waiting-desktop.jpg`, `page-waiting-phone.jpg` |
| Admin: first check, page change, refresh, Popup Studio list, Data Guardian look-up | `admin-checking-access.jpg`, `admin-nav-header.jpg`, `admin-refresh-button.jpg`, `admin-popup-studio-loading.jpg`, `admin-data-guardian-lookup.jpg` |
| Daily Capture saving; signing in; an attachment being prepared | `capture-saving.jpg`, `capture-saving-button.jpg`, `button-signing-in.jpg`, `attachment-preparing.jpg` |
| The ripple as shipped, with five blurs, and with the source technique | `compare-{fluid,fiveBlurs,source}-1800.png` |

Measured (`evidence/measurements.json`): at every width the outermost layer at its peak stays inside the window, nothing scrolls sideways, the whole screen fits, and the lifted shadow (its 30px offset and half its 20px blur, both scaled 1.3 with the swell) ends 8px above the name. The ripple is 180px on phones (320 to 430 wide), 210px at 768, 240px from 1024, and 106px on a phone on its side (844×390). Three-Body's timing read back from the browser: turn 2000ms linear; wobbles 800ms with delays −240ms, −120ms and 0; sizes 16, 24, 35, 48px; colour `rgb(108 92 231)` Lavender, `rgb(14 107 196)` Light, `rgb(245 245 245)` Dark, `rgb(214 39 64)` Crimson.

Not captured: an attachment's upload percentage as a still (the upload finished before the capture saw it; the loaders suite does check the row only ever reads "Preparing" or a real percentage).

## Navigation verification

`RouteTransition` keeps every rule it had: start on a capture-phase click, `popstate` or `beginRouteTransition()`; ignore new tabs, downloads, modified clicks and same-page links; track the router's `_rsc` requests and the code `<script>`/stylesheet elements; finish on commit once no stand-in holds the page (`RouteProgressHold`, counted in a layout effect); carry a run on to the latest tap; stay while a new document loads; reset from the back-forward cache; give up only after five seconds with nothing loading and the address unchanged; 20s hold and unload limits and a 90s ceiling. It renders nothing now.

The look moved to `RoutePending`, which reads the run's state through `useSyncExternalStore`: Three-Body small in the top bar's free space (the middle on a phone, between search and countdown on a computer; a fixed slot in the admin header), after 120ms, fading in 160ms when the page arrives, `pointer-events: none`, decorative to assistive technology as the bar was. When a stand-in appears, the hold is counted in the same commit and the top bar's loader gives way before paint; `html[data-route-pending]` lets the stand-in show at once instead of after its own 120ms, so there is no gap and no overlap.

The loaders suite checks, frame by frame: a quick change shows nothing; a slow one shows exactly one loader, in the top bar, over the old page; a page waiting for its code shows one loader in the content area and none in the bar; rapid taps, back, forward and the command palette leave nothing behind; a change the server refuses still lands on the page with nothing left; the same on a phone and in the Admin Center; the old bar never appears. The account, admin, dock, theme, popups, creator and intent suites, which all navigate, pass unchanged.

## Legacy cleanup

Removed: `.boot-ring` and `boot-ring-spin`, `.loading-dots` and `loading-dot`, `.route-progress` with `route-progress` and `route-progress-tail`, the Crimson overrides for the bar and ring, `BootRing`, `Skeleton`, every `Loader2` import, every `animate-spin` and `animate-pulse` that meant loading, the admin spinner styles, and `public/loading (1).lottie` and `public/loading (2).lottie` (referenced only in documentation; there was no Lottie dependency). `docs/design-system.md` describes the two loaders now; `docs/performance-optimization-report.md` notes the change. `tests/loaders.test.ts` fails if any of these comes back.

## Accessibility

- **Announcements:** each wait is one `role="status"` (polite), named by its words or a hidden label; the animations themselves are `aria-hidden`. The start-up screen's message line is the status. Busy buttons carry `aria-busy`. An admin refresh is still announced ("Refreshing admin data…") while the button shows the loader. The page-change loader is decorative, as the bar was: Next's route announcer reads the new page's title, and a stand-in page says "Loading page".
- **Reduce motion:** both loaders stand still with their full geometry (five layers and the mark; three particles); waits keep their timing without fades. Checked in the browser (no ripple animation running) and in `reduced-motion-*.jpg`.
- **Reduce transparency:** the ripple loses all blur and takes near-solid layers with firmer rims and its shadows (`reduced-transparency-*.jpg`). Both the setting (`data-transparency`) and the device preference are honoured.
- **Focus and interaction:** no loader takes focus, traps it or covers controls; the page-change and lazy-dialog loaders take no pointer events. Busy buttons keep the disabled state they had.
- **Contrast:** Three-Body is the theme's accent, the colour already used for interactive marks in each theme; in filled buttons it takes the button's text colour.
- Not done: a pass with a real screen reader (VoiceOver, NVDA, TalkBack). The "still loading" lines are revealed by CSS and are not announced as updates.

## Performance

Measured with `scripts/fluid/perf.mjs` in headless Chromium 159, which draws in **software** here (no GPU), on a 390×844 phone at 2× density; `evidence/perf.json` has every figure. Busy time is per second of animation, the page left alone as a start-up screen is.

| CPU | Loader | Main thread ms/s | Main-thread paints/s | Display compositor ms/s | Frames |
|---|---|---:|---:|---:|---|
| 4× | Retired ring (`main`) | 3.8 | 0 | 48.8 | 60 fps, p95 16.8ms |
| 4× | Liquid Ripple, shipped | 4.7 | 0 | 406.2 | 60 fps, p95 16.7ms |
| 4× | The same with five live blurs | 4.7 | 0 | 798.2 | 60 fps, p95 16.7ms |
| 4× | Uiverse source technique | 531.4 | 360 | 650.7 | 60 fps, p95 16.7ms |
| 6× | Liquid Ripple, shipped | 5.7 | 0 | 418.5 | 60 fps, p95 16.8ms |
| 6× | Uiverse source technique | 871.2 | 360 | 657.9 | 60 fps, p95 16.7ms |

- **The source technique repaints five blurred shadows every frame:** 360 main-thread paints a second and 531ms of main-thread work per second at 4× (871ms at 6×), time the app's own start-up needs. The shipped ripple draws its shadows and the mark's glow once and cross-fades them: **0 paints and under 6ms per second** of main-thread work at every throttle, like the old ring.
- **Blur:** five live blurs cost about twice the display compositor time of one (798 vs 406ms/s here). The light themes keep one, on the outermost layer; Dark keeps all five (below). Lite graphics and Reduce transparency use none.
- **Against the old ring,** the ripple costs more compositing (406 vs 49ms/s in software rendering), off the main thread; frames held at 60fps with none over 34ms in every case measured. This environment has no GPU, so these compositing figures are higher than a phone's would be, and no real device was measured.
- **Looks the same:** pixel differences between the shipped ripple and the source technique, at seven moments of the cycle, mean 0.4 to 1.1 levels out of 255, with at most 0.6% of pixels differing by more than 16 levels (Lavender 0.29%, Light 0.38%, Dark 0.6%, Crimson 0.37%). One blur against five on the light themes: at most 0.17%. On Dark one blur changed about a sixth of the pixels in an earlier measurement, so Dark keeps five (now 0%).
- **Cold start,** signed in, 4× CPU, five runs each, medians: `main` first paint 228ms, loader visible 120ms, workspace 362ms; FLUID first paint 144ms, loader 121ms, workspace 355ms. No layout shift in either. The ripple adds no wait.
- **A slow page change** (page data held 1s): the loader showed 123ms after the tap on `main` (the bar) and 121ms on FLUID (Three-Body); the page arrived at 1047ms in both; no layout shift.
- **Bundle:** first-load JS about +2 kB on app pages and −2 kB on several admin pages, as Next reports it (rounded to whole kB at that size); shared JS 104 kB unchanged. All CSS: 42.7 → 43.8 KiB gzipped.
- Not measured: Lighthouse, real devices, GPU memory, layout shift during a stand-in's hand-over to its page.

## Testing

| Command | Result |
|---|---|
| `npx tsc --noEmit -p .` | Pass |
| `npm run lint` | Pass, no warnings |
| `npm run check:classes` | Pass |
| `npm test` | 610 / 610 (596 existing, 14 new in `tests/loaders.test.ts`) |
| `npm run build` | Pass |
| `npm run test:e2e:loaders` (new) | 23 / 23 |
| `npm run test:e2e` (accounts) | 24 / 24 |
| `npm run test:e2e:admin` | 37 / 37 |
| `npm run test:e2e:theme -- --no-build` | 16 / 16 |
| `npm run test:e2e:dock -- --no-build` | 18 / 18 |
| `npm run test:e2e:popups -- --no-build` | 13 / 13 |
| `npm run test:e2e:creator` | 10 / 10 |
| `npm run test:e2e:intent` | 18 / 18 |
| `npm run seo:audit:local` | Pass: no failures, no warnings |
| `scripts/fluid/perf.mjs`, `scripts/fluid/visual-evidence.mjs` | Run; results above and in `evidence/` |
| `npm ci` | Not run: no dependency changed and the lockfile is untouched; the existing install was used |
| `npm run test:db`, `perf:nav`, Lighthouse | Not run (no database change; the navigation probe was updated, not run; no Lighthouse in this environment) |

No existing test was changed or weakened. The popups suite rewrites its own evidence images under `docs/popup-studio/evidence/`; those were restored, not committed.

## Code review

An independent behavioural review of the whole diff (approved) confirmed the page-change lifecycle is preserved and that no switched `busy` call site changes behaviour, and found three real problems, all fixed:

1. **A stand-in's loader blinked** when a page change ended while the stand-in was still up (the 20s hold limit, a give-up after a repeated tap, a back-forward restore): the hand-over rule was `animation: none`, so removing `data-route-pending` restarted the fade. It now starts the fade finished (`animation-delay: -0.16s`). A new scenario holds a page's code past the limit and checks frame by frame that the loader never leaves; it fails with the old rule and passes now.
2. **The sign-in page's 200ms hold applied only to a tab's first start-up screen,** because the screen's own fade was put on the ripple's page-wide clock. Only the ripple keeps that clock now; the unit test checks it.
3. **A double-click on the Study Coach's Send posted the question twice** once the typing delay was gone. The same words again within half a second are now one press.

It also noted Three-Body's own Reduce-motion rule was outranked by each particle's rule (users were covered by a global rule in `globals.css`); the selector now outranks them, and the Reduce-motion scenario checks no Three-Body animation runs.

## Remaining limitations

1. **Measured in software rendering only.** No GPU, no real phones; compositing costs here are higher than on devices with a GPU, and no device's memory was measured.
2. **Lite graphics** is decided by `navigator.deviceMemory`, which only Chromium exposes. Safari and Firefox always get the full treatment (one blur on the light themes, five on Dark).
3. **The Admin Center's chip** gives way to a section's loader through CSS `:has()` (Chrome 105, Safari 15.4, Firefox 121). Older browsers show both.
4. **Busy buttons are disabled,** as before, so the particles inside them are drawn at the disabled opacity (40%).
5. **"Still loading…" lines** are visual; screen readers aren't told when they appear.
6. **An attachment's preparing state** is usually too short to see.
7. **A 1024px-wide tablet** gets the 240px desktop ripple.
8. **Behaviour change for sign-off:** the Study Coach answers at once; it used to wait 550ms behind typing dots.

## Delivery

- **Branch:** `feat/fluid-unified-loading-experience`, from `main` at `2760d95`.
- **Commits:** unified loading architecture (with the attributions and notices) → Liquid Ripple start-up → page-change loader in the top bar → Admin Center → component and inline loaders → retired styles removed → coordination and accessibility fixes → regression tests → measurement tooling → documentation and evidence → code-review fixes.
- **Pull request:** https://github.com/amanjaiman1/OPCivilService/pull/103 (ready for review; not merged).
- **CI:** the "SEO quality" workflow's `local-build` job (type check, lint, `npm test`, production build and the local SEO audit) passed on `d2dc8bb`; its preview and production jobs don't run on pull requests. No workflow runs the end-to-end suites; those results are from this environment.
- **Recommended owner review:** the Study Coach change; Dark keeping five live blurs; the sign-in page's 200ms hold; the top bar as the page-change loader's home on phones; `Button busy` and its disabled look; the new `test:e2e:loaders` suite.
