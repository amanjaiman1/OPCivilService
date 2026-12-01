# Architecture

**One product, one account, one dataset, one design identity.** The web app and the native app are two renderers over the same product logic, the same Supabase project and the same design values. Baseline: `d6489259`.

## 1. Repository layout

No monorepo conversion. The web app stays where it is and deploys as before.

```
/                      Next.js web app (unchanged structure)
├── src/lib/           Shared, platform-neutral product logic: types, rules, calculations,
│                      sync, navigation metadata, design tokens and motion values
├── src/lib/design/    New: tokens generated from the web CSS, motion values, typed specs
├── apps/mobile/       New: the Expo app (its own package.json, lockfile and node_modules)
│   ├── app/           Expo Router routes, mirroring the web paths (/dashboard, /goals, …)
│   └── src/           Native renderers: design primitives, shell, screens, platform services
├── scripts/design/    New: the token generator
└── tests/             Web and shared tests, including the new web–native contract tests
```

Wiring:

- **Shared code.** `apps/mobile` imports shared modules from `src/lib` through the alias `@/` → `<repo>/src/`, the same alias the web uses. Shared files therefore resolve their own `@/lib/...` imports unchanged. Native-only code uses `~/` → `apps/mobile/src/`.
- **Metro.** Watches `<repo>/src/lib` and resolves packages only from `apps/mobile/node_modules`, so React, zustand and the other libraries are never duplicated:
  - `watchFolders` includes `<repo>/src/lib`
  - `resolver.disableHierarchicalLookup = true`
  - `resolver.nodeModulesPaths = [apps/mobile/node_modules]`
- **Web build and checks.**
  - The root `tsconfig.json` excludes `apps`.
  - `.vercelignore` excludes `/apps`.
  - Root ESLint already covers only `src`.
  - Tailwind's content globs do not reach `apps`.
- **One platform module swapped.** Shared code imports the Supabase client as `@/lib/supabase`. The web's reads the browser's address bar and storage, so Metro and Jest hand native builds `apps/mobile/src/platform/supabase.ts` instead, which has the same exports (`metro.config.js`, `jest.resolver.js`). Everything else in `src/lib` is the same file on both platforms.
- **Shared session logic.** Signing in and out (`src/lib/auth/controller.ts`), an account's session (`src/lib/account/session-controller.ts`), the notification inbox (`src/lib/notifications-source.ts`) and the team's inbox (`src/lib/platform/inbox-controller.ts`) are hooks both apps run; each platform passes its own events and clock and draws its own screens. Search's entries and matching are `src/lib/palette.ts`.
- **Shared-module guard** (`tests/native-shared-modules.test.ts`, in `npm test`). It starts from every `@/` import in `apps/mobile`, follows the shared files' own imports through `src/` (with `@/lib/supabase` as the app's own client), and fails on anything web-only:
  - `next/*`, `react-dom`, `framer-motion`, `lucide-react`, `server-only`; style sheets, CSS modules included; `"use server"` modules
  - `window`, `document`, `localStorage`, `sessionStorage` or `navigator` read while a module loads, outside a function and without a `typeof` guard

## 2. Technology

Expo SDK 58 is the current SDK: React Native 0.88 and React 19.3.0, New Architecture always on. Native package versions are chosen by `npx expo install` for SDK 58, so they are compatible with each other; the exact versions are recorded in `apps/mobile/package.json`. The web stays on its current React and Next.js versions.

| Need | Choice | Why |
| --- | --- | --- |
| Routing | Expo Router (stack, custom shell; no tab navigator) | Same paths as the web, so deep links and notification links are shared |
| Animation | React Native Reanimated 4 with Worklets | Springs and bezier timings that map 1:1 to Framer Motion and CSS (see `ANIMATION_PARITY.md`) |
| Gestures | React Native Gesture Handler | Drawer swipe, sliders, sheet drag |
| Shadows and gradients | React Native 0.88 style props `boxShadow`, `backgroundImage` (`linear-gradient`, `radial-gradient`), `filter`, `mixBlendMode` | They take the web's resolved CSS strings, so the materials are copied rather than re-invented |
| Backdrop blur | `expo-blur` | The web's `backdrop-filter: blur()`. Saturation is approximated by tint layers and checked visually |
| iOS 26+ Liquid Glass | `expo-glass-effect` | Evaluated for the dock lens only. Used only if it matches the web look; the fallback is `expo-blur` |
| Conic outlines, masks, glows | `@shopify/react-native-skia` | The dock's rotating outline, the edit outline, the boot ring and the progress glow need sweep gradients and masks, which no other option draws |
| Charts | `react-native-svg` | The web's charts are hand-built SVG and CSS; the same geometry is redrawn |
| Icons | `lucide-react-native` | Same icon set as the web (`lucide-react`), same names, sizes and stroke widths |
| Fonts | `expo-font` with bundled Poppins and Comfortaa (OFL) from `@expo-google-fonts` | Bundled at build time; no network font loading |
| Secure storage | `expo-secure-store` | Session tokens and database keys in Keychain / Keystore |
| Local data | `expo-sqlite` with SQLCipher | Encrypted per-account local copy and pending changes |
| Notifications | `expo-notifications` | Native push and bedtime actions (see `DATA_AND_SYNC.md`) |
| Backend | `@supabase/supabase-js`, same project and RLS | One identity system, one dataset |
| State | `zustand`, the shared store | Same actions and rules as the web |
| Graph layout | `d3-force` | Plain JavaScript; the web's Knowledge Graph layout runs unchanged |

Rejected:

| Option | Reason |
| --- | --- |
| WebView or remote HTML | Forbidden by the brief |
| NativeWind / Tailwind for React Native | Would make a second styling system next to the token pipeline, and still could not express the glass recipes |
| Chart libraries (Victory, Gifted Charts) | They cannot reproduce the hand-built web charts exactly |
| React Navigation's drawer | Its animation and scrim cannot be configured to the web's spring and blur |
| A tab navigator | The web has a three-action dock, not tabs |

## 3. Design values: one source

- **Source.** The web's CSS stays authoritative. `scripts/design/extract-tokens.mjs` reads `globals.css`, `bottom-nav.module.css`, `capture-trigger.module.css` and `tailwind.config.ts`.
- **Output.** It writes `src/lib/design/tokens.generated.ts` for Light, Dark and Lavender, with:
  - every custom property, resolved to plain colours (`var()` and `color-mix()` computed)
  - the reduced-transparency and no-blur variants
  - the component recipes listed in `DESIGN_SPECIFICATION.md` §9
- **Drift test.** A test runs the generator in memory and compares the result with the committed file. Changing the CSS without regenerating fails `npm test`, so an appearance change reaches native on purpose and not by accident.
- **Motion.** Timings and springs live in `src/lib/design/motion.ts`, keyed by component.
- **Navigation.** The table moves to `src/lib/nav-spec.ts`, with icons named by string. `nav.ts` keeps its exports for the web, and the native app maps the same names to `lucide-react-native`. A test checks both icon maps are complete and that the web's rendered navigation is unchanged.

## 4. Native rendering layers

1. **Theme provider.**
   - Resolves the account's `themeMode` with the web's normalisation (`legacyThemeMode`). The product has three themes on both platforms; retired and unknown values open as Lavender.
   - Combines the stored reduce-transparency flag with the OS setting (iOS `isReduceTransparencyEnabled`), and reduced motion with the OS setting.
2. **Material primitives.** Each takes a recipe name from the generated tokens and draws it: blur layer, tint, gradient layers, rim and shadows.
   - `GlassSurface`, `GlassCard`, `GlassButton`, `GlassField`, `GlassSheet`, `Scrim`, `NavPill`
3. **Controls.** Button variants, icon button, segmented control, switch, select sheet, stepper, slider, date strip, progress bar and ring, skeleton, loading dots, toast, tooltip.
   - All of them are built on the materials, with the web's sizes and states.
4. **Shell.**
   - backdrop, top bar, drawer
   - dock with lens and outline
   - overlay hosts: search, appearance, notifications, account, Help & Feedback, Capture, tour
5. **Screens.** One per web route, composed in the web's phone order, calling shared selectors for every number.

## 5. Environments and identifiers

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | The Supabase project URL (public) |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | The publishable anon key (public; RLS protects data) |
| `EXPO_PUBLIC_WEB_ORIGIN` | The web app's origin, for its API routes (push registration, feedback uploads) and links out |
| `APP_VARIANT` | `development`, `preview` or `production`: name, identifier and scheme |

Rules:

- **No privileged keys.** The service-role key and other server secrets never enter the native bundle. A test scans the exported bundle for them.
- **Bundle source.** The interface always loads from the app's own JavaScript bundle. `EXPO_PUBLIC_WEB_ORIGIN` is only for backend calls and external links.
- **Identifiers.** The iOS bundle identifier and the Android package are `site.itsdoordie.app`: DoOrDie's domain written backwards, so no one else can register it. They can't change once the app is in a store. Development and preview builds add `.dev` and `.preview`, so all three can be installed on one phone. URL schemes: `doordie`, `doordie-dev`, `doordie-preview`. Chosen on 2026-12-01; the product owner delegated the choice.

## 6. Testing

| Layer | Tool | Command |
| --- | --- | --- |
| Shared logic and web–native contracts | Node test runner (existing) | `npm test` |
| Native components and screens | `jest-expo` with React Native Testing Library | `npm --prefix apps/mobile test` |
| Native types and lint | TypeScript, ESLint flat config in `apps/mobile` | `npm --prefix apps/mobile run typecheck` / `lint` |
| Bundles | Expo CLI | `npx expo export --platform ios` and `--platform android` in `apps/mobile` |
| Native compile | Gradle debug build (sandbox, 05F); Xcode build (product owner's Mac) | see `DEVELOPMENT.md` |
| Web regression | Existing suites | `npx tsc --noEmit`, `npm run lint`, `npm run check:classes`, `npm run test:db`, `npm run test:e2e`, `npm run test:e2e:admin` |
| Visual and motion parity | Screenshots and recordings on simulators and devices against `evidence/web/` | `DEVICE_VERIFICATION.md` |
