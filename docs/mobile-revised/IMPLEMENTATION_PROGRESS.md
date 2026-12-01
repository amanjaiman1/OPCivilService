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
| 05B Native design system | In progress | Token pipeline, theme logic, scaffold, core primitives, segmented control and progress bar done; the other controls are listed in "05B status" |
| 05C Signature experience (shell, drawer, dock and lens, Home, Daily Capture) | In progress | Phone shell built (top bar, drawer, dock with lens), not yet seen on a device. Home and Daily Capture next. Ends at the design acceptance gate |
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

Phase 05 is **not complete**: 05A is done, 05B is partly done, and 05C's phone shell is built but not yet seen on a device.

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
- New tests:
  - `tests/design-tokens.test.ts`: the drift test, plus the CSS value helpers
  - `tests/native-theme.test.ts`: the three themes; retired, legacy and unknown values; the generator's surfaces equal the web's
  - `tests/nav-spec.test.ts`: the approved order, the web menu equals the shared list, the icon map is complete
  - `tests/motion-spec.test.ts`: 38 motion values are still in their web sources
  - `tests/dock.test.ts`: the Help label, the badge and the lens travel
  - `tests/shell-figures.test.ts`: the countdown and its 0 to 100 limits, the revisions due, and initials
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
- **Theme:** `src/theme/ThemeProvider.tsx` combines the account's theme with the device's reduce-transparency, reduce-motion and width.
- **Components:**
  - `Material`, `Text`, `Button` (6 variants, 3 sizes), `IconButton` (with a count badge over the icon), `Card`, `Panel`, `Backdrop`, `Logo`, `Avatar`
  - `Segmented`: the glass groove with a gliding tinted pill (300 ms); options are toggle buttons for screen readers
  - `Progress`: the 6 px groove, a gradient fill per tone with its glow, the 0.9 s fill, one pass of light, the 6 px minimum and the marker line; a single progress-bar element to VoiceOver and TalkBack
- **Box model:** `Material` keeps CSS's box model. A border takes layout space, and the background runs under it, so padding and content positions match the web to the pixel.
- **Icons:** the app icon, Android adaptive icon and splash mark are drawn by the web's own icon renderer (`apps/mobile/scripts/generate-icons.py`), not Expo's placeholders. The themed Android icon still needs a mark-only drawing.
- **Routes:** `app/design.tsx` is a development-only screen: the shell around a gallery of every primitive (`src/dev/DesignGallery.tsx`). It uses the demo's sample account on the web references' clock, 2026-12-01 10:00 UTC (`src/dev/preview-data.ts`), so it can be compared with `evidence/web/`. Buttons for screens that aren't built yet do nothing there. `app/index.tsx` opens it in development builds.

**Still to do in 05B:**
- Controls: sheet and scrim, progress ring, switch, select sheet, stepper, slider, date strip, skeleton, loading dots, toast and tooltip.
- `COMPONENT_PARITY.md`.
- Blur intensity calibration on devices.

### 05C status

The phone shell is built in `apps/mobile/src/shell/`. Only the development route uses it so far.
- **`AppShell.tsx`:** the backdrop, top bar, scrolling page, dock and drawer. The page keeps the web's spacing (16 px sides, 12 px under the bar) and clears the dock by its height plus 24 px. The backdrop and page sit in a `BlurTargetView`, so the glass above them blurs them on Android as it does on iOS.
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

**Not built yet in the shell:**
- The overlays its buttons open: search, appearance, the account menu, notifications, the entry guide and the tour.
- The tablet rail and sidebar, and the days-left chip (768 px and wider).
- Hiding the dock behind the keyboard and under sheets.

**Seen so far:** browser previews (React Native Web) place the drawer, top bar and dock where the web references have them, in all three themes. They are **not native evidence**. Skia, the blur and the shadows have not been seen on a device.

**Known capture issue:** the web references of the open drawer show the page behind it undimmed. The live web does dim it, and the native drawer copies the live web. The cause is not found yet; see `evidence/web/README.md`.

**Checks on the current working branch:**

| Check | Result |
| --- | --- |
| Web type-check, lint (0 warnings), opacity scale | Pass |
| Web unit tests | 386 of 386 |
| Student e2e (production build against the mock backend) | 24 of 24, after the sidebar moved to the shared figures |
| Admin e2e | 29 of 29 |
| Navigation browser checks (order, highlighting, badge, drawer at 390 and 320 px) | 23 of 23 |
| Native type-check and lint (0 warnings) | Pass |
| Native component tests (Jest) | 25 of 25, covering every saved theme value, the box model, `Progress`, `Segmented`, the drawer and the dock |
| `expo export` | iOS and Android Hermes bundles of 6.7 MB each, and the web export |

Browser previews of the design screen and the open drawer in all three themes are in `evidence/native-web-preview/`. They are not committed.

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

## Next step

1. The 05B controls Home and Daily Capture need, starting with the sheet and scrim and the progress ring.
2. Home: its panels in the phone order, on the shared selectors, with loading and empty states. Then Daily Capture.
3. Sign-in, the shared store and sync, so these screens show the account's real data.
4. Device evidence on the product owner's Mac: `cd apps/mobile && npm install && npx expo run:ios`, and `npx expo run:android` with an emulator. Compare with `evidence/web/`. The design acceptance gate needs this.
5. Before merging: both web e2e suites and the navigation checks again.
