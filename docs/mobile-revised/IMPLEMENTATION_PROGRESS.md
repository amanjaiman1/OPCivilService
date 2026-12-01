# Phase 05 Revised: implementation progress

This is the running record for the native DoOrDie app. Each session reads it first and updates it before stopping.

## Baseline

| Item | Value |
| --- | --- |
| Approved web baseline | `main` at `d6489259b5d8560850c56dc808f55caf1d4451e0` (merge of PR #87, 2026-12-01) |
| Working branch | `feat/phase-05-native-exact-parity`, from that commit. Pushed, with a draft pull request into `main` |
| Theme change | PR #88 (`feat/three-themes`), opened 2026-12-01. Its commit is also on the working branch, so the two merge cleanly in either order |
| Previous native work | PR #77, closed without merging. The branch is deleted; its head is readable as `refs/pull/77/head` = `9aee7586d1dd9c985e612804ebf97d18b2135236`. Fetch it locally with `git fetch origin refs/pull/77/head:refs/remotes/origin/pr-77` |

## Standing instructions from the product owner

- **Themes.** The product keeps three themes, Lavender (the default), Light and Dark, on the web and in the native app (2026-12-01). PR #88 removes the other four from the web.
- **One agent.** No sub-agents or parallel agents: one step at a time (2026-12-01).
- **Pace.** "its taking too much time" (2026-12-01). From then on:
  - Changes inside `apps/mobile` run the native checks only.
  - The web suites run when shared web code changes, and before any merge.
  - Larger steps and shorter notes.
- **Authorisation.**
  - Granted: the working branch (2026-12-01). The pull-request decision was left to me: a draft PR for the working branch, and PR #88 for the theme change.
  - Still needed: merging, deploying, production SQL and store submissions all need explicit authorisation.
- **No invented design.** No WebView shell, no five-tab bar. The approved web app is the specification.
- **Design acceptance gate after 05C.** The product owner approves the representative native experience before broad module work begins.

## Milestones

| Milestone | Status | Notes |
| --- | --- | --- |
| 05A Baseline and audit | **Done** | Documents listed below |
| 05B Native design system | Built; blur to calibrate on devices | Token pipeline, theme logic, scaffold, every primitive and control the signature experience uses (`COMPONENT_PARITY.md`) |
| 05C Signature experience (shell, drawer, dock and lens, Home, Daily Capture) | Built; waiting for device evidence | Everything in the plan's steps 1 to 5 is built for phones, on the web's own store, session and sync (`COMPONENT_PARITY.md`). Steps 6 and 7, the device screenshots and the design acceptance gate, need the product owner's Mac |
| 05D Page-by-page migration | Waiting for the gate | |
| 05E Advanced experiences | Waiting for the gate | |
| 05F Platform infrastructure validation | Not started | The shared store factory and secure storage start during 05B and 05C |
| 05G Final parity and release assessment | Not started | |

### 05A deliverables

- [x] `BASELINE.md`: commit, pull requests, production check, test results, environment
- [x] `PREVIOUS_NATIVE_REVIEW.md`: PR #77 reviewed file by file, with verdicts
- [x] `DESIGN_SPECIFICATION.md`: every token and material for the three themes, cited to source at the baseline
- [x] `THEME_PARITY.md`: ids, defaults, legacy and retired values, storage, sync, switching
- [x] `ANIMATION_PARITY.md`: motion inventory with native mapping
- [x] `NAVIGATION_PARITY.md`: shell, top bar, drawer, hierarchy, dock and lens
- [x] `PARITY_REGISTER.md`: 40 rows, separate visual and functional status
- [x] `evidence/web/`: 326 reference images (phone in three themes, plus reduced transparency; tablet and desktop in Lavender), captured after the theme change. Git keeps the 54 the 05C gate is judged against (5 MB); the capture script makes the rest again exactly
- [x] `ARCHITECTURE.md`, `DATA_AND_SYNC.md`, `DEVICE_VERIFICATION.md`

## Plan

### 05B Native design system

1. **Web-side groundwork.** No visible web change.
   - Exclude `apps` from the root `tsconfig.json` and `.vercelignore`.
   - Add `scripts/design/extract-tokens.mjs`, `src/lib/design/tokens.generated.ts` and the drift test.
   - Add `src/lib/design/motion.ts`.
   - Add `src/lib/nav-spec.ts`, with `nav.ts` deriving from it, and the icon-map test.
   - Run every web check.
2. **Scaffold `apps/mobile`** with Expo SDK 58.
   - Metro and Babel aliases as in `ARCHITECTURE.md`; TypeScript; an ESLint flat config; `jest-expo`.
   - Fonts (Poppins, Comfortaa), icons (`lucide-react-native`), Reanimated, Gesture Handler, SVG, Skia, Blur, Glass Effect, Secure Store, SQLite.
3. **Theme provider and the three themes.** Includes legacy and retired values, with tests for every value an account can hold.
4. **Material primitives and controls** (listed in `ARCHITECTURE.md` §4), each with a component test.
5. **Preview screen.** A development-only screen with every primitive in every theme, for simulator screenshots.
6. **Checks.** Typecheck, lint, tests, and `expo export` for iOS and Android.

### 05C Signature experience

1. **Field inventory.** Daily Capture field by field, and the Home panels, from source. These go into `COMPONENT_PARITY.md`.
2. **Shell.** Backdrop, top bar, drawer, dock with lens and outline sweep, overlay hosts, search, account menu, appearance.
3. **Home.** Every panel in the phone order, on shared selectors, with loading and empty states.
4. **Daily Capture.**
   - Four sections, drafts per account and date, save results per section, unsaved-change protection.
   - The same domain functions as the web.
5. **Data needed to show real data.** Shared store factory, secure session, encrypted local copy, and sign-in with an existing account.
6. **Evidence.** Simulator and emulator screenshots and recordings, compared with `evidence/web/`.
   - Taken on the product owner's Mac, because this sandbox cannot run iOS or Android (`DEVICE_VERIFICATION.md`).
7. **Design acceptance gate.**

## Status on 2026-12-01

Phase 05 is **not complete**: 05A is done, 05B is partly done, and 05C's phone shell with its overlays (search, Appearance, notifications, the account menu), Home, Daily Capture, sign-in and the encrypted local copy are built but not yet seen on a device. 05C's phone scope is built; "Next step" below says what comes before the design gate.

### 05B status

**Web side.** Only PR #88's theme change is visible; everything else is invisible to people. All web checks pass.
- `scripts/design/extract-tokens.mjs` writes `src/lib/design/tokens.generated.ts`, and `npm run design:tokens` regenerates it.
  - Coverage: 3 themes × 7 conditions (phone, tablet and wide layouts, each with reduced transparency, plus phone without blur), about 84 resolved variables each.
  - It also covers the dock per theme, the Tailwind shadows per theme, the radius and tracking scales, and font weights.
  - `dockRules`: every rule of the dock's CSS module, resolved where it is used, per theme, for narrow and wide layouts, with and without reduced motion. Dark gives the same variable different fallbacks in different rules, so one value per variable would be wrong in places.
  - The values were identical before and after PR #88.
- `src/lib/design/css-values.ts` resolves CSS values without a browser: var() fallbacks, calc(), color-mix() by CSS Color 5, and colour syntax.
- `src/lib/design/native-theme.ts` reads a saved theme exactly as the web does (`legacyThemeMode`), and maps a width to its breakpoint.
- `src/lib/design/motion.ts` holds the motion values per component.
- `src/lib/nav-spec.ts` is the portable navigation. `src/lib/nav.ts` now derives from it, with the same exports and output.
- `src/lib/dock.ts` holds the dock's rules: the Help button's name, its badge ("9+" cap) and how far the lens travels. The web dock now uses it, so both docks say the same thing.
- `src/lib/shell-figures.ts` (the exam countdown and the revisions due) and `src/lib/initials.ts` moved out of the web sidebar and account code. The web sidebar and the native drawer both use them, so the figures can't drift apart.
- `src/lib/home.ts`: every figure and status line on Home (the greeting, the headline numbers, today, revision, the year of activity, the 14 days, the subject split, mocks, goals, this week's plan, habits and the coach), moved out of the web's dashboard widgets unchanged. The web dashboard and the native Home both call it. Each function takes the clock as an argument; `hoursBySubject` and `avgMood` in `selectors.ts` gained an optional `now` for that.
- `src/lib/habit-icons.ts`: a habit's icon by Lucide name, so both apps draw the same one. `components/habits/habit-ui.tsx` maps the names to `lucide-react`, with the same exports.
- `src/lib/notifications.ts`: `rulesData` (the records the rules read), `inboxUrgent` and `bellCount`, which the web's bell now uses and the native top bar shares.
- The token generator also resolves the component recipes written in `globals.css`: the exam countdown's flap tiles, the ring's disc, the bar's groove and sheen, the loading dots and the boot ring, per theme, for phones and tablets.
- A recapture of the web's Home references came out byte for byte the same after the move, in all three themes.
- New tests:
  - `tests/design-tokens.test.ts`: the drift test, plus the CSS value helpers
  - `tests/native-theme.test.ts`: the three themes; retired, legacy and unknown values; the generator's surfaces equal the web's
  - `tests/nav-spec.test.ts`: the approved order, the web menu equals the shared list, the icon map is complete
  - `tests/motion-spec.test.ts`: 38 motion values are still in their web sources
  - `tests/dock.test.ts`: the Help label, the badge and the lens travel
  - `tests/shell-figures.test.ts`: the countdown and its 0 to 100 limits, the revisions due, and initials
  - `tests/home-figures.test.ts`: every Home figure for the demo's sample account on 1 December 2026, each read off the web's reference screenshots (173 days, day 150, a 6-day streak, 679 h, 7 revisions due with 3 overdue, 52% on the latest mock, "5 in motion", 3 of 4 habits, the coach's "Clear 3 overdue revisions")
- `tsconfig.json` excludes `apps`; `.vercelignore` excludes `/apps`.

**Native app** (`apps/mobile`): Expo SDK 58.1, React Native 0.88.1, React 19.3.0.
- **Config:** `app.config.ts` with development, preview and production variants. The identifier is `site.itsdoordie.app` (`.dev` and `.preview` for the other two). SQLCipher is on.
- **Build tooling:**
  - Metro resolves packages imported by shared code from the app's own `node_modules`.
  - Jest has the matching resolver (`jest.resolver.js`).
  - ESLint uses a flat config.
- **Design layer:**
  - `src/design/tokens.ts`: the web's colour rules (quiet-text floors, accent ink, Dark's stronger washes)
  - `materials.ts`: 17 material recipes, each naming the CSS rule it mirrors
  - `blur.ts`
  - `typography.ts`: bundled Poppins and Comfortaa, 26 text roles
- **Theme:** `src/theme/ThemeProvider.tsx` combines the account's theme with the device's reduce-transparency, reduce-motion and width. `AppearanceProvider` now reads and writes the theme and Reduce transparency in the shared store, so they sync like every other setting.
- **Clock:** `src/lib/clock.tsx`. On a phone, "today" changes at local midnight or when the app returns to the foreground on a later day (the web's shared clock, with AppState for the page's visibility events). The preview fixes it to the references' moment.
- **Components:**
  - `Material`, `Text`, `Button` (6 variants, 3 sizes), `IconButton` (with a count badge over the icon), `Card`, `Panel`, `Backdrop`, `Logo`, `Avatar`
  - `Segmented`: the glass groove with a gliding tinted pill (300 ms); options are toggle buttons for screen readers
  - `Progress`: the 6 px groove, a gradient fill per tone with its glow, the 0.9 s fill, one pass of light, the 6 px minimum and the marker line; a single progress-bar element to VoiceOver and TalkBack. The groove and the light now come from the generated recipes.
  - `Badge` (8 tones), `PanelLink`, `MetricCard` (its picture shows from 640 px, as on the web)
  - `Toast`: above the dock, at most three, springing in and fading out, gone after 4.5 s (errors 7 s), with an action and a close button, announced once to screen readers
  - `BootRing` and `Loading`: the cold-start ring, a Skia sweep masked to a ring, turning every 1.4 s, still under reduced motion
- **Charts** (`src/charts/`, the web's geometry redrawn with `react-native-svg`): `Sparkline` (the same Catmull–Rom path), `BarChart` (goal line, missing days as stubs, a value card on tap), `Donut` (legend wrapping under the ring), `Heatmap` (squares sized for about three months, scrolled to the latest weeks, a card for the tapped day)
- **Box model:** `Material` keeps CSS's box model. A border takes layout space, and the background runs under it, so padding and content positions match the web to the pixel.
- **Icons:** the app icon, Android adaptive icon and splash mark are drawn by the web's own icon renderer (`apps/mobile/scripts/generate-icons.py`), not Expo's placeholders. The themed Android icon still needs a mark-only drawing.
- **Routes:** the pages sit at the web's addresses inside the shell's layout, `app/(app)/_layout.tsx`: `/dashboard` (Home) and `/design` (a gallery of every primitive). The root layout has no navigator of its own, so a link never stacks a second shell.
  - Development and preview builds (`EXPO_PUBLIC_PREVIEW=1`, `PREVIEW_BUILD`) open Home with the demo's sample account in memory, loaded once with the web demo's own loader, on the references' moment: 10:00 on 1 December 2026, local time (`src/dev/preview-data.ts`).
  - Links to pages the app doesn't have yet do nothing there (`src/shell/routes.ts`). Store builds show a plain notice until sign-in exists.

**Built for Daily Capture** (`apps/mobile/src/components/`):
- `Portal.tsx`: overlays over the whole app, under the toasts. `PortalProvider` keeps them and `PortalHost` draws them inside the shell's prompts, Capture and navigation, so a sheet can use all three.
- `Sheet.tsx` (the web's Modal on a phone: the 28 px top corners, the blurred scrim, the header, the scrolling body with sticky children, the footer, Android's back), `Confirm.tsx` (`useConfirm()`, the web's prompt and tones), `Field.tsx` (label, text box, writing area, choice), `Controls.tsx` (stepper, ticks, checkbox, list editor, disclosure, text link), `DateField.tsx`, `RadialProgress.tsx`, `Fieldset.tsx` (a legend set into the edge), `EmptyState.tsx`, `Spinner.tsx`, and `EditOutline.tsx` (the turning outline, Skia).
- `src/capture/FeelingSlider.tsx`: the four feeling scales, from the web's CSS module, generated per theme.
- **Letter spacing corrected everywhere:** text that sets no spacing of its own is spaced -0.24px at any size, as the browser inherits the body's -0.015em at 16px (`DESIGN_SPECIFICATION.md` §4.4). Headings without a tracking class take -0.025em.

**The last 05B controls** (`apps/mobile/src/components/`): `Switch` (the web's pill switch: clear glass off, the accent fill on, the knob's 200 ms slide), `Skeleton` (the 2-second pulse in the theme's faint wash, still under reduced motion), `LoadingDots` (the page wait's three dots, from the web's recipe; the web shows them from 1024 px) and `Tooltip` (on a phone the web never shows one, so it is the control's accessibility hint, as its `aria-describedby` is). All four are in the design gallery and `primitives.test.tsx`.

**Still to do in 05B:**
- Blur intensity calibration on devices.

### 05C status

The phone shell is built in `apps/mobile/src/shell/`, and Home in `apps/mobile/src/screens/home/`.
- **`AppShell.tsx`:** the backdrop, top bar, pages, dock, drawer and toasts. `Page` keeps the web's spacing (16 px sides, 12 px under the bar) and clears the dock by its height plus 24 px. The backdrop and pages sit in a `BlurTargetView`, so the glass above them blurs them on Android as it does on iOS. Its figures are the account's, from the shared store; the bell's count runs the web's notification rules (`evaluate`, `buildInbox`) over the same records.
- **`TopBar.tsx`:** the menu button, then the logo while signed out. Then the page's entry guide, search, the tour, notifications and the account with its sync status. The unread count turns from the accent to danger when something urgent is unread.
- **`Drawer.tsx`:**
  - Contents: the brand, the search field, every section from `nav-spec` with the current page highlighted and Revision's due count, the exam countdown and the profile.
  - Motion: it slides in on the web's spring (stiffness 320, damping 32) over a scrim of `rgba(20, 16, 40, 0.5)` with a 2 px blur. Under reduced motion the scrim still fades, as on the web.
  - Closing: tapping the scrim or Android's back button closes it. There is no swipe gesture because the web has none.
- **`QuickActionsDock.tsx`:**
  - Home, Log entry and Help & feedback in the pill. Every colour, gradient, shadow and size comes from the web's CSS module for the theme (`dockRules`).
  - The lens glides to the side tapped (200 ms on phones) and returns after 260 ms, when Help opens. Pressing Log entry scales it and the lens to 0.94.
  - With reduced motion there is no preview or glide, and the outline stands still. Without Daily Capture the dock is the compact pill with no lens.
- **Drawing:** the house glyph (`DockHouse.tsx`), the outline sweep (`DockOutline.tsx`, Skia, one turn every 5 seconds) and the plus's glow (an SVG drop shadow).
- **Tests:** `src/shell/__tests__/shell.test.tsx` covers the drawer's order, highlight, badge and countdown, and the dock's names in all three themes. It also checks the actions it leaves out and the 260 ms preview.

**Home** (`HomeScreen.tsx`, `panels.tsx`, `ExamCountdown.tsx`): the twelve panels in the web's phone order, 16 px apart, with the boot ring until the records are read.
- The welcome, with the flap board rolling from 9 to 1-7-3 (the hundreds first), the light in its corners, and the greeting by the hour.
- The headline numbers, today (the target bar, the subjects, mood and focus, the planned activity), revision, the year of activity, the 14 days, the subject split, mocks, goals, this week's plan, habits (`src/habits/HabitRow.tsx`: tick and untick with the drawn tick, a toast with Undo, "Record" for habits that fill themselves) and the coach's read.
- `src/screens/home/__tests__/home.test.tsx` renders it with the sample account in all three themes and finds every figure the web's references show. It also follows the links, opens Capture from its buttons, hides them without Capture, and ticks a habit with Undo.
- A new cloud account gets the web's "Start your preparation record" card, from the notification rules (after the reminder hour, in the first week, until something is studied), with Capture's button.
- Not built yet on Home: the tablet grid (from 768 px), and the tooltips the web shows on hover. Its buttons open Daily Capture.

**Daily Capture** (`apps/mobile/src/capture/`), opened from the dock's Log entry and Home's buttons:
- The web workspace on the shared rules: `lib/capture-workspace.ts` (tabs, save order, status line, messages), `lib/journal-editor.ts`, `lib/life-editor.ts` and `lib/daily-capture.ts`, moved out of the web's components in commit `e03e8df`. The web re-exports them unchanged.
- All four tabs: Study, Life (with the time picker and the tracked-fields sheet), Goals and Habits, each with its example under it and the outline around the part just changed (`lib/entry-edit-outline.ts`, now shared too).
- Saving: Save All Changes in the web's order, a result per section, the toast, the sheet closing when everything saved. Closing over unsaved changes asks; the edits wait as a draft for that day and come back on reopening, with Discard them. Moving to another day keeps today's edits under today.
- Measured against the web: `scripts/mobile-parity/measure-capture.mjs` finds every labelled line of each tab in the web's sheet and in the browser preview. All are within 1.1 px, and the text widths agree. Two web layout quirks are copied: an inline button's line keeps 6 px below it ("Add a subject"), and a textarea keeps 7 px below it.
- Links that open it on the web (`/journal?new=1`, `?section=`, `?date=`, read by the shared `lib/capture-routing.ts`) open it from anywhere in the shell: Home, the notification centre, any page's link. Until the Daily Journal page exists natively, over the page they're followed from.
- Not built: attachments and the file linker (05F; the demo has none and says so), the goal form behind "New goal" (05D), the entry guide (05E), the tablet layout, Ctrl+S and the 1–4 keys. The register lists the deviations.

**Accounts** (05C step 5), on the web's own code:
- **Moved to `src/lib`, used by both apps:** signing in and out (`lib/auth/controller.ts`, from the web's AuthProvider), an account's session with its hydration gate, sync and sign-out (`lib/account/session-controller.ts`, from the web's AccountSession), the sync wording (`lib/account/sync-label.ts`) and the Super Admin check (`lib/platform/account-kind.ts`). The sign-out marker and the device label now go through the shared device storage. The web's components are thin wrappers; its 24 student and 29 admin e2e scenarios and 23 navigation checks pass after the move.
- **The device storage** (`apps/mobile/src/platform/`): one SQLCipher database, its 256-bit key and file name in the Keychain or Keystore, put in place as the shared scope's storage before anything reads it. The session lives there too. A lost key starts a new database beside the old file; locked secure storage keeps everything in memory without touching the disk. Details in `DATA_AND_SYNC.md`.
- **The app's Supabase client** replaces `@/lib/supabase` for shared code (Metro and Jest), with the same exports.
- **Screens:** welcome and sign-in, from the web's frame and words; the gate (signed in here before opens at once, also offline; an ended session goes to sign-in; a Super Admin account is pointed to the web); loading, unverified, recovery (with its copies), outdated and the held-save sheet; and the account menu, with the sync status and Sign out.
- **Checked end to end:** `scripts/mobile-parity/native-accounts.e2e.mjs` runs the app's browser preview against the mock Supabase, with the web app as the account's other device. 5 of 5 pass: sign-in to an account made on the web; a day saved in the phone's Daily Capture reaching the cloud and the web; a web change reaching the open app; sign-out removing the account from the phone; and the account opening from the phone's copy with the cloud unreachable. The preview uses the browser's storage: the encrypted database itself is tested in Jest and needs a device.
- **Not built:** native sign-up, verification and password reset (they open the web app), onboarding for a new account, push registration.

**The shell's overlays** (05C step 6), opened by the shell as the web's shell opens them, each closing the drawer first:
- **Appearance** (`src/shell/AppearanceSheet.tsx`): the three themes as cards, each with a miniature drawn in its own theme's tokens and glass; Reduce transparency on the web's switch (`src/components/Switch.tsx`); the clock (Device, 12-hour, 24-hour); "Install as an app" in the installed state; and the link to Settings. Every choice is the account's, in the shared store.
- **Search** (`src/shell/SearchPalette.tsx`): every page the account may open and the feature tour, matched as the web matches them. The list and the matching moved to `src/lib/palette.ts`, which the web's palette now uses.
- **The notification centre** (`src/notifications/`): the web's inbox logic moved to `src/lib/notifications-source.ts`, so both apps evaluate the rules on the same minute clock and tidy read state on the same daily rule. Read, snooze, dismiss and Mark all as read, then the settings behind the gear (delivery, categories, each rule). The bell's count reads the same inbox.
- **Measured against the web:** the web's computed styles were read for each element of the three overlays, and the browser previews compared with the corrected references in all three themes.
- **Tests:** `src/shell/__tests__/overlays.test.tsx` (13): the theme, switch and clock in the store; search's entries, matching, keyboard and tour; the inbox against the shared rules, each action in the store, a notice's link, and the settings; links that open Daily Capture; the dock and the keyboard.
- **From the team** (`src/notifications/TeamInbox.tsx`): the web's platform inbox moved to `src/lib/platform/inbox-controller.ts`, which both apps run. A cloud account's unread announcements come first in the centre and count in the bell, and the app-wide notice and the newest announcement sit at the top of every page, as on the web. Their links go to the Announcements page, not built yet.
- **Not built:** answers to feedback in "From the team" (they open Help & feedback, 05E), system notifications and push, and the tour behind search's last entry (05E). The deviations are in the parity register.

**The dock** hides while the keyboard is up. Sheets and panels are drawn over it and hide it from screen readers, as the web's do.

**Not built yet in the shell:**
- The entry guide and the tour its buttons open (05E).
- The tablet rail and sidebar, and the days-left chip (768 px and wider).

**Seen so far:** browser previews (React Native Web) of Home match the web references screen by screen in all three themes: positions, sizes, colours and every figure. The remaining differences are the browser's, such as Chromium not kerning small text and not drawing Skia. They are **not native evidence**. Skia, the blur and the shadows have not been seen on a device.

**Web references corrected:** the Capture references in git all showed the Journal page, because the sheet had closed before the screenshots. They are recaptured, and two Home references no longer show a hover state a phone can't have. See `evidence/web/README.md`.

**Overlay references corrected:** Appearance, search and the account menu were filed as Home itself, and the drawer was drawn without its scrim, because they were taken in the tab the long page pass had used. Each overlay is now captured in a fresh browser context on Home, and the script fails unless the overlay is on screen. See `evidence/web/README.md`.

**Checks on the current working branch:**

| Check | Result |
| --- | --- |
| Web type-check, lint (0 warnings), opacity scale | Pass |
| Web unit tests | 401 of 401, with the shared-module guard (`tests/native-shared-modules.test.ts`) |
| Student e2e (production build against the mock backend) | 24 of 24, after the notification inbox, the palette and the team's inbox moved to `src/lib` |
| Web palette and notification centre after the move | Every element's computed style and text the same as before it |
| Admin e2e | 29 of 29, announcements and their read state included, after the team's inbox moved |
| Navigation browser checks (order, highlighting, badge, drawer at 390 and 320 px) | 23 of 23 |
| Web Home references recaptured | Byte for byte the same in all three themes |
| Native type-check and lint (0 warnings) | Pass |
| Native component tests (Jest) | 69 of 69 in 7 suites, at a phone's 390 × 844: every saved theme value, the box model, `Progress`, `Segmented`, the drawer, the dock, Home, Daily Capture, the encrypted device storage and the shell's overlays |
| Native accounts end to end (`native-accounts.e2e.mjs`, browser preview against the mock Supabase) | 5 of 5; a new account's Home reads as the web's, line for line and in order |
| The gate's 56 links (`capture-device.mjs --platform preview`) | Each opens its screen, theme and scroll position, paired with its reference by `compare-native.mjs` |
| `expo export` | iOS and Android Hermes bundles of 8.6 MB each, and the preview web export |
| Daily Capture measured against the web (`measure-capture.mjs`, Lavender) | Every labelled line of the four tabs within 1.1 px |

Browser previews of Home, the design screen, the open drawer, Daily Capture's four tabs and the shell's overlays in all three themes are in `evidence/native-web-preview/`. They are not committed. To make them: `cd apps/mobile && EXPO_PUBLIC_PREVIEW=1 npx expo export --platform web --output-dir dist/web`, then `node scripts/mobile-parity/capture-native-preview.mjs --routes /dashboard --capture day,life,goals,habit --overlays appearance,search,notifications,account-menu`. To measure Capture against the web, with the mock-backed web build in place: `node scripts/mobile-parity/measure-capture.mjs --section day` (or `life`, `goals`, `habit`).

**Watch: PR #89** ("Replace the tour and Entry Guide with per-form walkthroughs", opened 2026-12-01 by another session).
- It is open, not approved. If it merges, it becomes the tutorial system the native app must reproduce in 05E.
- It deletes `src/components/tour/demos.tsx`, which PR #88 edits. Resolve by keeping the deletion; the combination was checked locally: `tsc` passes, 390/390 unit tests.

## Answered on 2026-12-01

1. **Themes:** "Only keep the lavender on default along with light and dark, leave any other theme." Done for both platforms: PR #88 removes the four from the web, and saved values of them open as Lavender.
2. **Production identifiers:** left to me. Chosen: `site.itsdoordie.app`, DoOrDie's domain written backwards, with `.dev` and `.preview` for the other builds.
3. **Reference images in git:** left to me. Chosen: commit only the 54 gate references (5 MB), no Git LFS, and regenerate the rest with the script. The repository already holds 9.2 MB of screenshots elsewhere.
4. **The accent glow:** copy what the web shows (the full accent). Recorded in `materials.ts` and the parity register's deviations.
5. **Draft PR or carry on:** left to me. Both: a draft PR for the working branch, and work continues on 05B.

No questions are open.

## Decisions so far

1. **Expo SDK 58.** React Native 0.88, React 19.3.0, Node 22.13 or newer. Minimums: iOS 16.4, Xcode 26.4, Android 7 (compileSdk 37, targetSdk 36). Sources: [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58), [Expo SDK version table](https://docs.expo.dev/versions/latest/).
2. **Web CSS strings on native.** React Native 0.88 accepts web-syntax `boxShadow`, `backgroundImage` (`linear-gradient`, `radial-gradient`), `filter` and `mixBlendMode` ([View style props](https://reactnative.dev/docs/view-style-props)). Native materials reuse the web's resolved strings. Blur uses `expo-blur`; conic outlines and masks use Skia.
3. **The web CSS stays the source of truth.** Generated tokens and a drift test keep native in step.
4. **New migrations only.** Native database changes will be new, additive migrations after `20261224120000`. PR #77's migrations collide with main and are not reused as files.
5. **Same paths as the web.** Native routes reuse the web paths, so links from notifications work on both.
6. **Three themes, one rule.** Retired, legacy and unknown saved values are read with the web's `legacyThemeMode` on both platforms. The store writes the corrected value back.
7. **Identifier `site.itsdoordie.app`.** Store identifiers can't change after release.
8. **Gate references in git, the rest regenerated.** See `evidence/.gitignore`.
9. **Primary buttons glow as the web renders them.**
10. **The dock reads each CSS rule where it is used** (`dockRules`), not one value per variable, and not native copies of Dark's fallbacks.
11. **The plus's glow is an SVG drop shadow** (`react-native-svg`), which renders on both platforms. React Native's `filter: drop-shadow()` works only on Android, and Skia would be heavier for one icon.
12. **Shell figures are shared code.** The countdown, the revisions due and initials live in `src/lib`, used by the web and native, rather than written twice.
13. **The drawer list's bottom fade is a gradient overlay**, not a mask. See the parity register's deviations.
14. **Home's figures are shared code** (`src/lib/home.ts`), moved out of the web's widgets rather than rewritten natively, and tested against the reference screenshots' numbers.
15. **The shared store runs on native as it is.** `useChronicle` from `src/lib/store.ts`, in memory until the encrypted local copy exists (05F): with no account active, every write to storage is dropped, as in the web's demo.
16. **Component recipes from `globals.css` are generated**, like the dock's, rather than copied: the flap tiles, the ring's disc, the bar's groove and light, the loaders.
17. **Preview builds** are development builds or `EXPO_PUBLIC_PREVIEW=1`. A static development export reloads itself without its bundler, so the browser preview uses a production bundle with the flag.

## Next step

1. 05C's phone scope is built. The day-accomplished celebration moves to 05D with the Journal day page, which is what opens it on the web.
2. Device evidence on the product owner's Mac, in three commands (`DEVICE_VERIFICATION.md`, "The gate's screenshots"): `npx expo run:ios`, then `capture-device.mjs` opens each of the 56 gate screens by link and screenshots it, and `compare-native.mjs` puts each beside its web reference. The design acceptance gate after 05C needs this, and the encrypted database is only checked with Jest's fakes until then.
3. Before merging: both web e2e suites and the navigation checks again.
