# Phase 05 Revised: implementation progress

This is the running record for the native DoOrDie app. Each session reads it first and updates it before stopping.

## Baseline

| Item | Value |
| --- | --- |
| Approved web baseline | `main` at `d6489259b5d8560850c56dc808f55caf1d4451e0` (merge of PR #87, 2026-12-01) |
| Working branch | `feat/phase-05-native-exact-parity`, from that commit. Nothing committed or pushed |
| Previous native work | PR #77, closed without merging. The branch is deleted; its head is readable as `refs/pull/77/head` = `9aee7586d1dd9c985e612804ebf97d18b2135236`. Fetch it locally with `git fetch origin refs/pull/77/head:refs/remotes/origin/pr-77` |

## Standing instructions from the product owner

- **Themes.** Native has Light, Dark and Lavender only (2026-12-01). The web's other four themes are web-only.
- **One agent.** No sub-agents or parallel agents: one step at a time (2026-12-01).
- **Authorisation.** No commit, push, pull request, merge, deploy, production SQL or store submission without explicit authorisation.
- **No invented design.** No WebView shell, no five-tab bar. The approved web app is the specification.
- **Design acceptance gate after 05C.** The product owner approves the representative native experience before broad module work begins.

## Milestones

| Milestone | Status | Notes |
| --- | --- | --- |
| 05A Baseline and audit | **Done** | Documents listed below |
| 05B Native design system | In progress | Token pipeline, theme logic, scaffold and core primitives done; see "05B status" |
| 05C Signature experience (shell, drawer, dock and lens, Home, Daily Capture) | Started | Dock glyph and outline drawn, not yet on any screen. Ends at the design acceptance gate |
| 05D Page-by-page migration | Waiting for the gate | |
| 05E Advanced experiences | Waiting for the gate | |
| 05F Platform infrastructure validation | Not started | The shared store factory and secure storage start during 05B and 05C |
| 05G Final parity and release assessment | Not started | |

### 05A deliverables

- [x] `BASELINE.md`: commit, pull requests, production check, test results, environment
- [x] `PREVIOUS_NATIVE_REVIEW.md`: PR #77 reviewed file by file, with verdicts
- [x] `DESIGN_SPECIFICATION.md`: every token and material for the three themes, cited to source
- [x] `THEME_PARITY.md`: ids, defaults, legacy values, storage, sync, switching
- [x] `ANIMATION_PARITY.md`: motion inventory with native mapping
- [x] `NAVIGATION_PARITY.md`: shell, top bar, drawer, hierarchy, dock and lens
- [x] `PARITY_REGISTER.md`: 40 rows, separate visual and functional status
- [x] `evidence/web/`: 326 reference images (phone in three themes, plus reduced transparency; tablet and desktop in Lavender). Kept out of git until question 3 is answered; `scripts/mobile-parity/capture-web-references.mjs` makes them again exactly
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
3. **Theme provider and the three themes.** Includes legacy normalisation and the web-only fallback, with tests for every theme id.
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

## Checkpoint of 2026-12-01

Committed on `feat/phase-05-native-exact-parity` and pushed as a checkpoint. It is not merged and has no pull request. Phase 05 is **not complete**: 05A is done, 05B is partly done and 05C has started.

### 05B status

**Web side.** No visible change; all web checks pass.
- `scripts/design/extract-tokens.mjs` writes `src/lib/design/tokens.generated.ts`, and `npm run design:tokens` regenerates it. Coverage: 3 themes × 7 conditions (phone, tablet and wide layouts, each with reduced transparency, plus phone without blur), about 84 resolved variables each. It also covers the dock per theme, the Tailwind shadows per theme, the radius and tracking scales, and font weights.
- `src/lib/design/css-values.ts` resolves CSS values without a browser: var() fallbacks, calc(), color-mix() by CSS Color 5, and colour syntax.
- `src/lib/design/native-theme.ts` decides which theme native paints: legacy values as on the web; web-only themes show Lavender and keep their saved value. It also maps a width to its breakpoint.
- `src/lib/design/motion.ts` holds the motion values per component.
- `src/lib/nav-spec.ts` is the portable navigation. `src/lib/nav.ts` now derives from it, with the same exports and output.
- `src/lib/dock.ts` holds the dock's rules: the Help button's name, its badge ("9+" cap) and how far the lens travels. The web dock now uses it, so both docks say the same thing.
- New tests:
  - `tests/design-tokens.test.ts`: the drift test, plus the CSS value helpers
  - `tests/native-theme.test.ts`: every theme id, and legacy and unknown values
  - `tests/nav-spec.test.ts`: the approved order, the web menu equals the shared list, the icon map is complete
  - `tests/motion-spec.test.ts`: 38 motion values are still in their web sources
  - `tests/dock.test.ts`: the Help label, the badge and the lens travel
- `tsconfig.json` excludes `apps`; `.vercelignore` excludes `/apps`.

**Native app** (`apps/mobile`): Expo SDK 58.1, React Native 0.88.1, React 19.3.0.
- **Config:** `app.config.ts` with development, preview and production variants. Production identifiers are required from the environment. SQLCipher is on.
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
- **Components:** `Material`, `Text`, `Button` (6 variants, 3 sizes), `IconButton`, `Card`, `Panel`, `Backdrop`.
- **Icons:** the app icon, Android adaptive icon and splash mark are drawn by the web's own icon renderer (`apps/mobile/scripts/generate-icons.py`), not Expo's placeholders. The themed Android icon still needs a mark-only drawing.
- **Routes:** `app/design.tsx` is a development-only preview of every primitive. `app/index.tsx` opens it in development builds.

**Checks on this checkpoint:**

| Check | Result |
| --- | --- |
| Web type-check, lint (0 warnings), opacity scale | Pass |
| Web unit tests | 381 of 381 |
| Student e2e (production build against the mock backend) | 24 of 24 |
| Admin e2e | 29 of 29, including the Help & Feedback dock |
| Navigation browser checks (order, highlighting, badge, drawer at 390 and 320 px) | 23 of 23 |
| Native type-check and lint (0 warnings) | Pass |
| Native component tests (Jest) | 11 of 11 |
| `expo export` | iOS 5.9 MB and Android 5.8 MB Hermes bundles. The Android source map shows one React copy, nothing from the web's `node_modules`, and the shared modules from `src/lib` |

Browser previews of the design screen in all three themes are in `evidence/native-web-preview/`. They are **not native evidence**, and like the web references they are not committed.

### 05C status

- `apps/mobile/src/shell/DockHouse.tsx`: the dock's filled house glyph, painted in the browser's order.
- `apps/mobile/src/shell/DockOutline.tsx`: the travelling outline, drawn with a Skia sweep gradient that turns once every 5 seconds.

Both type-check and lint, but no screen uses them yet, and Skia's rendering has not been seen on a device.

**Still to do in 05B:**
- Controls: segmented control, switch, select sheet, stepper, slider, date strip, progress bar and ring, skeleton, loading dots, toast, tooltip, sheet and scrim.
- `COMPONENT_PARITY.md`.
- Blur intensity calibration on devices.

## Questions waiting for the product owner

1. **Web-only themes on native.** Show Lavender for Aurora Jade, Royal Porcelain, Dreamscape and Emerald Liquid Glass, without changing the stored choice? And does "keep three themes" also mean removing the four from the web? That has not been done.
2. **Production identifiers.** iOS bundle identifier and Android package for the production app.
3. **Reference images in git.** The library is about 31 MB. Commit it as is, use Git LFS, or commit a smaller set and keep the script to regenerate the rest?
4. **The web's accent glow.** Primary buttons show the accent glow at full opacity: a Tailwind name clash means `--accent-glow` never applies. Should native copy what the web shows (the default plan) or what the CSS intended?

## Decisions so far

1. **Expo SDK 58.** React Native 0.88, React 19.3.0, Node 22.13 or newer. Minimums: iOS 16.4, Xcode 26.4, Android 7 (compileSdk 37, targetSdk 36). Sources: [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58), [Expo SDK version table](https://docs.expo.dev/versions/latest/).
2. **Web CSS strings on native.** React Native 0.88 accepts web-syntax `boxShadow`, `backgroundImage` (`linear-gradient`, `radial-gradient`), `filter` and `mixBlendMode` ([View style props](https://reactnative.dev/docs/view-style-props)). Native materials reuse the web's resolved strings. Blur uses `expo-blur`; conic outlines and masks use Skia.
3. **The web CSS stays the source of truth.** Generated tokens and a drift test keep native in step.
4. **New migrations only.** Native database changes will be new, additive migrations after `20261224120000`. PR #77's migrations collide with main and are not reused as files.
5. **Same paths as the web.** Native routes reuse the web paths, so links from notifications work on both.

## Next step

1. Finish the 05B controls (list above). Start with the sheet and scrim, the segmented control and the progress ring, which Capture and Home need first.
2. Assemble the dock from `DockHouse` and `DockOutline`, with the lens and its tap preview. Then the top bar and the drawer.
3. Keep running the web regression (both e2e suites and the navigation checks) whenever shared code that the web uses changes.
