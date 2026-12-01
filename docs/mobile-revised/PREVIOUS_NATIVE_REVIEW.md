# Review of the previous native implementation (PR #77)

| | |
| --- | --- |
| Old tip reviewed | `origin/pr-77` = `9aee7586d1dd9c985e612804ebf97d18b2135236`, one commit: "feat: add DoOrDie native app and shared account sync" |
| Merge base with main | `77d49e558b3f3560695fc968fde93fc217727bd8` |
| Main compared | `d6489259b5d8560850c56dc808f55caf1d4451e0`, 42 commits after the merge base (working tree of `feat/phase-05-native-exact-parity`) |
| Method | Read-only `git show`, `git diff`, `git ls-tree` and `git apply --check` (dry run, nothing applied). No install, build, export or device run. Runtime statements come from reading the code and the library sources cited at the end. |

Citation format: a bare `path:line` refers to `origin/pr-77`. `main:path:line` refers to the current working tree. The old branch changed 77 files (+14,174/−2,239), most of it `apps/mobile/` (49 files, including a 7,567-line lockfile) and the move of `src/lib/store.ts` into `src/lib/chronicle-store.ts`.

Verdicts: **RETAIN** (port as is), **CORRECT** (port with the listed fixes), **REBUILD** (write again; use the old code only as reference), **DROP** (do not port).

## Summary

| Area | Verdict | Reason |
| --- | --- | --- |
| Stack and app config (Expo 58.0.26, React Native 0.88.1, React 19.3.0; `app.config.js`, `eas.json`, `metro.config.js`, `tsconfig.json`) | CORRECT | The layout is sound: separate lockfile, Metro limited to `src/lib`, SQLCipher plugin, Android backups off, production IDs from the environment. The lint setup breaks under main's ESLint 9, the icons are 512 px, permissions were never audited, and there is no export-compliance setting. |
| Root config (`tsconfig.json`, `.gitignore`, `.eslintignore`) | RETAIN, except DROP `.eslintignore` | The `tsconfig.json` exclude and the `.gitignore` entries apply cleanly. ESLint 9's flat config never reads `.eslintignore`. |
| Shared store factory (`src/lib/chronicle-store.ts`, `store.ts` wrapper, `sync/snapshot-store.ts`, `sync/store-adapter.ts`) | RETAIN | A mechanical refactor. Main has not changed `store.ts` since the merge base, and the patch applies cleanly. |
| `src/lib/sync/engine.ts` stop check | RETAIN | A two-line fix for a start/stop race on both platforms. Applies cleanly. |
| `src/lib/sync/supabase-transport.ts` `accountSession` | CORRECT | The token-scoped client needs it, but it turns off sync-usage reporting for native. |
| Push sender (`src/lib/native-push.ts`, dispatch route diff) | REBUILD | The route diff no longer applies. Main moved the pass into `runDispatch`, which adds batching, a time budget and endpoint checks that the old code lacks. The payload and receipt rules can be reused. |
| Migrations `20261223120000_native_push.sql`, `20261224120000_native_bedtime.sql`, and their SQL tests | CORRECT | Both timestamps collide with main. The ownership and single-use design is sound, but the port needs new timestamps, a same-account token move, hashed action tokens and no row lock on `auth.users`. |
| `account.ts`, `session.tsx` | CORRECT | Account binding is strong. An unreadable local copy has no recovery path, sign-out and cold start fail offline, and notifications are not cleaned up at sign-out. |
| `offline.ts`, `credentials.ts` | CORRECT | SQLCipher keying is correct, with a fail-closed check, and the chunked SecureStore adapter is worth keeping. A lost key or a corrupt manifest leaves the user stuck. |
| `cloud.ts`, `links.ts`, `pkce.ts`, `native-bedtime.ts` | RETAIN | Publishable-key guard, PKCE, strict callback parser and token-scoped client. The deletion flow already meets main's recent-sign-in rule. |
| `push.tsx`, `push-routing.ts`, `notification-task.ts` | CORRECT | Device-bound routing and the nonce-gated confirmation are good. The routing table misses hrefs main now produces, the Android task is unverified, and sign-out cleans nothing up. |
| `journal.ts` | CORRECT | New days get feelings of 0 where the web uses 3, which lowers shared mood averages. It should be shared code. |
| `attachments.tsx`, `backup.ts`, `backup-data.ts` | CORRECT | Ownership, origin and format checks are good. The logic sits inside UI components, temporary copies are plaintext, and backup semantics differ from the web. |
| Encryption at rest | CORRECT | The database really is SQLCipher-encrypted with a random 256-bit key. There is no rotation and no key-loss recovery, some temporary files are plaintext, and nothing was verified on a device. |
| UI layer | REBUILD | Three hardcoded palettes, system font, glyph icons, five tabs, simplified Home and Capture. It crashes on four of main's seven themes. |
| Tests and CI | RETAIN (port) | The contract and SQL tests cover the risky contracts. The CI lint step breaks on ESLint 9, and no job compiles native code. |

## 1 Stack and configuration

### 1.1 Versions and dependencies

Versions come from `apps/mobile/package.json` and the resolved lockfile `apps/mobile/package-lock.json` (lockfileVersion 3, 572 packages). The web root stays on React 18 and Next 15.5.29 (`main:package.json`).

| Package (package.json line) | Version | Use |
| --- | --- | --- |
| `expo` (:23) | 58.0.26 | SDK |
| `react-native` (:43) | 0.88.1 | New Architecture only. From 0.82 on, the legacy architecture cannot be enabled. |
| `react`, `react-dom` (:41-42) | 19.3.0 | `react-dom` is unused on android/ios. |
| `expo-router` (:32) | ~58.0.32 | File routing |
| `@expo/metro-runtime` (:17) | ~58.0.17 | Router runtime |
| `expo-sqlite` (:36) | ~58.0.18 | SQLCipher database |
| `expo-secure-store` (:33) | ~58.0.3 | Session and database key |
| `expo-crypto` (:25) | ~58.0.8 | Random bytes, UUIDs, SHA-256 |
| `expo-notifications` (:31), `expo-task-manager` (:39) | ~58.1.9, ~58.0.14 | Push and the Android action task |
| `expo-document-picker` (:27), `expo-file-system` (:28), `expo-sharing` (:34) | ~58.0.x | Attachments and backups |
| `expo-network` (:30) | ~58.0.5 | Reconnect trigger |
| `expo-constants` (:24), `expo-linking` (:29), `expo-splash-screen` (:35), `expo-status-bar` (:37), `expo-system-ui` (:38), `expo-dev-client` (:26) | ~58.0.x | Config, routing, splash, status bar, development build |
| `react-native-safe-area-context` (:44), `react-native-screens` (:45) | ~5.11.1, ~4.30.1 | Router peers |
| `@supabase/supabase-js` (:18) | 2.108.1 (exact) | Same line as the web (`^2.108.1`) |
| `zustand` (:48) | 4.5.7 (exact) | Shared store, same as the web (`^4.5.7`) |
| `react-native-url-polyfill` (:46), `base64-js` (:20), `fast-text-encoding` (:40) | ^3.0.0, 1.5.1, 1.0.6 | URL, base64 and TextEncoder for PKCE |
| `clsx` (:21), `tailwind-merge` (:47), `date-fns` (:22) | ^2.1.1, 3.6.0, ^4.4.0 | Not used by native code. Needed only because shared `src/lib/utils.ts` and others import them. |
| `@types/react` (:19) | ^19.3.3 | Listed under dependencies; belongs in devDependencies. |
| `typescript` (devDependency, :51) | ^5.9.3 | Type check |

The lockfile also holds `react-native-reanimated` 4.8.0, `react-native-worklets` 0.14.0 and `react-native-gesture-handler` 3.5.0. These are installed as peers of `expo-router` and `react-native-drawer-layout`, and app code does not use them. There is no AsyncStorage, no icon library and no font package. No ESLint package is declared. The `lint` script (package.json:14) runs the root ESLint binary with `--no-ignore`.

Scripts (package.json:6-15): `start`, `android` and `ios` (`expo run:*`), `typecheck` (`tsc --noEmit`), `validate` (`expo install --check`), `export:android` and `export:ios` (`expo export`), and `lint`.

### 1.2 App configuration (`apps/mobile/app.config.js`)

- **Variants.** `DOORDIE_MOBILE_VARIANT` selects development, preview or production. Any other value throws (:1-4).
- **Identifiers.** Development and preview use `app.doordie.mobile.dev` and `app.doordie.mobile.preview` as both the iOS bundle identifier and the Android package. Production reads `DOORDIE_IOS_BUNDLE_ID` and `DOORDIE_ANDROID_PACKAGE` and throws when either is unset (:9-12, :23, :25). No production identifier is committed.
- **Name and scheme.** Names are "DoOrDie", "DoOrDie Dev" and "DoOrDie Preview" (:15), with slug `doordie-mobile` and version 0.1.0 (:16-17). Schemes are `doordie`, `doordie-dev` and `doordie-preview` (:19). There are no associated domains or App Links.
- **Display.** Portrait only, `userInterfaceStyle: "automatic"`, platforms android and ios, `supportsTablet: true` (:20-23).
- **Android.** `allowBackup: false` (:26). The adaptive icon uses background `#f6f3fc` (:27). `googleServicesFile` comes from `GOOGLE_SERVICES_JSON` when set (:28).
- **EAS project.** `extra.eas.projectId` is set only from `EXPO_PUBLIC_EAS_PROJECT_ID` (:30).
- **Plugins (:31-37).**
  - `expo-router`.
  - `expo-notifications` with `defaultChannel: "doordie-reminders"` and `color: "#542bc1"`.
  - `expo-secure-store` with `configureAndroidBackup: true`.
  - `["expo-sqlite", { useSQLCipher: true }]` (:35). This applies to both platforms; there is no per-platform override.
  - `expo-splash-screen` with `icon.png`, width 112, background `#f6f3fc` and dark background `#1b1728`.
- **Permissions.** There is no `android.permissions`, `android.blockedPermissions` or `ios.infoPlist`. The final permission set comes from module plugins and Expo defaults, and nobody audited it (no prebuild output is committed). iOS background modes are not configured.
- **New Architecture.** `newArchEnabled` is not set. On React Native 0.82 and later the New Architecture is always on and the flag is ignored, so the missing flag is not a gap.
- **Export compliance.** There is no `ios.config.usesNonExemptEncryption`. The app ships SQLCipher, so the App Store export-compliance answer must be decided before submission.
- **Icons.** `assets/icon.png` and `assets/adaptive-icon.png` are byte-identical to main's `public/icons/icon-512.png` and `public/icons/icon-maskable-512.png` (same blob SHAs). Both are 512×512. Expo recommends a 1024×1024 source, and the App Store requires a 1024×1024 icon. The adaptive foreground has no transparency (RGB).
- **`apps/mobile/eas.json`:3-5.** There are three profiles: development (`developmentClient`, internal), preview (internal) and production (`autoIncrement`). Each sets `DOORDIE_MOBILE_VARIANT`. There is no submit profile.
- **Secrets.** `apps/mobile/.env.example` lists `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_APP_URL` and `EXPO_PUBLIC_EAS_PROJECT_ID`, all empty. A scan of every added line in the branch, excluding the lockfile and the two PNGs, found no JWTs, Supabase secret keys, private keys or real push tokens. The SQL tests use synthetic `ExpoPushToken[...]` strings. The server-side secret `EXPO_PUSH_ACCESS_TOKEN` is referenced by name only (`src/app/api/push/dispatch/route.ts:74`).

### 1.3 Entry point and route files

`apps/mobile/index.js:2-4` imports `expo`, then `./src/notification-task`, then `expo-router/entry`. This defines the TaskManager task at global scope before any view mounts, which is the required order. There is no `babel.config.js`, so Expo's default Babel preset applies.

| Route file under `apps/mobile/app` | Purpose |
| --- | --- |
| `_layout.tsx` | Root `Stack` inside the session provider. It takes the palette from the account's `themeMode`, mounts `DeviceNotifications` for an active account outside recovery, and declares `(student)`, `capture` (modal), `module/[name]` and `auth/callback` (:9-37). |
| `(student)/_layout.tsx` | Tab bar wrapped in `Gate`, with five tabs and Unicode glyph icons. The Capture tab intercepts the press and pushes `/capture` (:6-29). |
| `(student)/index.tsx` | Home: a "Today" card, morning check-in, four shortcuts, review invitation and a sync status card (:18-59). |
| `(student)/plan.tsx` | Roadmap: week, month and year plans; add and toggle items; parent plan, duplicate, carry forward, period review, archive (:12-125). |
| `(student)/add.tsx` | Redirects to `/capture`. Exists so the Capture tab has a route. |
| `(student)/life.tsx` | Re-exports `LifeDashboard` from `src/life.tsx`. |
| `(student)/more.tsx` | Links to 19 modules in three groups (:4-12). |
| `capture.tsx` | Daily Capture modal with Study, Life, Goals and Habits sections, draft retention and attachments (:18-261). |
| `module/[name].tsx` | Host for 20 allow-listed module screens. An unknown name renders "This page is unavailable" (:11-24). |
| `auth/callback.tsx` | Redirects to `/`, so the PKCE callback URL has a route. The code exchange happens in `src/session.tsx`. |

### 1.4 Metro, TypeScript and how shared code is imported

- **`apps/mobile/metro.config.js:4-8`.** The Expo default config, with `watchFolders` extended by `<repo>/src/lib` only, `resolver.disableHierarchicalLookup = true` and `resolver.nodeModulesPaths = [apps/mobile/node_modules]`. As a result, shared files resolve npm packages from the mobile project (one React 19 copy), and nothing outside `src/lib` can enter the bundle.
- **`apps/mobile/tsconfig.json:1-5`.** Extends `expo/tsconfig.base`, `strict`, `noEmit`, and maps `@/*` to `../../src/*`. It includes `app/**/*.tsx` and `src/**/*.ts(x)`.
- **Import style.** App code imports shared modules by relative path: `../../../src/lib/...` from `src/`, `../../../src/lib/...` from `app/`, and `../../../../src/lib/...` from `app/(student)/` (for example `app/(student)/index.tsx:4-7`). The `@/` alias matters only inside shared files. For example, `main:src/lib/platform/validate.ts` imports `@/lib/report`. Expo's Metro reads tsconfig `paths` by default (SDK 50 and later), and `tsc` uses the same mapping.
- **Shared modules imported.** The app imports 27 shared modules: utils, types, roadmap, topics, revision, sleep, habit-engine, goals, files, weekly-goal-items, seed, life, life-entry, performance, mock-analytics, graph, coach, notifications, chronicle-store, sync/engine, sync/merge, sync/snapshot-store, sync/supabase-transport, platform/live, platform/roles, platform/types and platform/validate.
- **Main's changes to them.** Main has since changed types, habit-engine, goals, files, seed, notifications, life, coach and platform/live, plus `theme.ts`, which `chronicle-store.ts` imports. Every function the old app calls still exists with the same signature. Most changes are label renames: "Life Dashboard" became "My Health" and "Goals" became "Short Term Goals". The breaking change is the theme list, covered in section 6.

### 1.5 Root changes made by the old branch

| File | Change | Status on main | Verdict |
| --- | --- | --- | --- |
| `tsconfig.json:26` | Adds `"apps/mobile"` to `exclude` | Unchanged since the base. The patch applies. | RETAIN. Keeps `next build` and root `tsc` away from React Native and React 19 types. |
| `.gitignore:37-51` | Ignores mobile `node_modules`, `.expo`, `dist`, `android`, `ios`, `.env*` (except the example), `credentials.json`, `*.jks`, `*.p12`, `*.mobileprovision` and `google-services.json` | Unchanged. Applies. | RETAIN |
| `.eslintignore` (new) | `apps/mobile/` | Main moved to the ESLint 9 flat config (`main:eslint.config.mjs:13-18`) with `"lint": "eslint src"` (`main:package.json:9`). ESLint 9 does not read `.eslintignore`, and root lint never reaches `apps/`. | DROP |
| `apps/mobile/.eslintrc.json` and the mobile `lint` script | Legacy eslintrc with `@typescript-eslint/parser` and `react-hooks` | Under the root's ESLint 9, the eslintrc file is ignored. The binary would pick up the root Next config from the parent directory. | CORRECT: give `apps/mobile` its own `eslint.config.mjs` and declare its ESLint dependencies. |
| `.github/workflows/mobile-validation.yml` (new) | Mobile CI (section 7) | Main has only `push-notifications.yml` and no CI for tests at all. | CORRECT (section 7) |

Also recommended: main's `.vercelignore` excludes only `/promo-film` (`main:.vercelignore:1-2`). Add `/apps` so the native project is not uploaded with web deployments.

## 2 Shared-code changes outside `apps/mobile`

The "Applies?" column is the result of `git diff 77d49e5 origin/pr-77 -- <file> | git apply --check` against the current working tree.

| File (old lines) | What it changed and why | Main since the merge base | Applies? | Verdict |
| --- | --- | --- | --- | --- |
| `src/lib/chronicle-store.ts` (new, 2,167 lines) | Base `store.ts` moved into `createChronicleStore({ storage, key, appearance })` on `zustand/vanilla` (:618-627). DOM theme and transparency calls became optional callbacks (:648, :652, :667-668), the persist storage is injected (:2006), the hydration-failure flag is per store (:2139), and `readCloudSnapshot()` became `snapshotFromState(state)` (:2143). Purpose: native injects SQLite storage and has no DOM. | `main:src/lib/store.ts` unchanged | Yes | RETAIN. Regenerate the move from main's `store.ts` at port time instead of copying the old file, then diff to confirm that only the factory edits differ. |
| `src/lib/store.ts` (now 47 lines) | Thin web wrapper. It builds the store with `accountStorage`, `STORE_KEY` and the theme and transparency callbacks, re-exports names, and sets `useChronicle = Object.assign(hook, store)` (:19-39). It covers every name main imports (`useChronicle`, `useHasHydrated`, `blankChronicleState`, `readCloudSnapshot`, `STORE_VERSION`, `lastHydrationFailed` and the types). The hook now requires a selector; main has no call without one. | Unchanged | Yes | RETAIN |
| `src/lib/sync/snapshot-store.ts` (new) | The adapter that used to live in `store-adapter.ts`, now taking a store instance (:12-40) | Absent on main | Yes | RETAIN |
| `src/lib/sync/store-adapter.ts` | Now `snapshotStoreAdapter(accountId, useChronicle)` (:6-8). Main calls it from `main:src/components/account/account-session.tsx:211`. | Unchanged | Yes | RETAIN |
| `src/lib/sync/engine.ts:287-288` | Adds `if (this.stopped) return false;` after the asynchronous base load. Without it, an engine stopped while loading still subscribes and syncs. The same race exists in web account switching. | Unchanged (`main:src/lib/sync/engine.ts:280-300`) | Yes | RETAIN |
| `src/lib/sync/supabase-transport.ts:35`, `:128-132` | Adds an optional `accountSession()`, used instead of `client.auth.getSession()` because a client created with the `accessToken` option has no `auth` API. When it is set, usage measurement becomes a no-op (:128). | Unchanged | Yes | CORRECT. Keep the option, and pass it to `syncUsage` as well. `main:src/lib/sync/usage.ts:28` calls `client.auth.getSession()`, and `:35` calls `crypto.randomUUID()`, which Hermes lacks without a polyfill. Native sync then counts in the admin usage figures. |
| `src/lib/native-push.ts` (new, 105 lines) | Expo sender. `expoMessage` builds a payload with title "DoOrDie", two fixed bodies, and data limited to installation ID, route path, bedtime flag and an optional night and action (:36-51). `deliverNative` issues bedtime actions with `upsert(..., ignoreDuplicates)` on `(device_id, night)` (:62-70) and sends one Expo request per account (:72-74). It keeps the action when the response is ambiguous (:75-77), deletes it on an error ticket (:82), stores receipts (:83, :86), and removes registrations on `DeviceNotRegistered` (:84). `reconcileNativeReceipts` checks up to 300 receipts aged 15 minutes to 24 hours (:90-105). | Absent | Yes (new file) | REBUILD as a native channel of `runDispatch`. Keep `expoMessage` and the receipt rules as reference, and store hashes of action tokens. |
| `src/lib/push-dispatch.ts:155` | `decideForUser` accepts `Pick<SubscriptionRow, "timezone">[]`, so native rows can be passed in. It only reads `timezone` (`main:src/lib/push-dispatch.ts:173`). | Main added `chunk` and `mapWithConcurrency` (`main:src/lib/push-dispatch.ts:291-321`) | Yes | RETAIN |
| `src/app/api/push/dispatch/route.ts` | Requires VAPID or `EXPO_PUSH_ACCESS_TOKEN` (:74-77). Reads web and native recipients in one pass (:88-96), prunes native registrations idle for 45 days and expired actions (:106-110), sends native after web for each account (:233-237), and reports `nativeUnavailable` (:102, :270). | Rewritten. The route is now a `liveDeps` adapter around `runDispatch` (`main:src/app/api/push/dispatch/route.ts:64-178`). It pages subscriptions, runs batches of 100 accounts with 8 in flight under a 40 s budget (`main:src/lib/push-dispatch-run.ts:101`, `:184-202`), and skips rows whose endpoint fails `isAllowedPushEndpoint` (`:103`). VAPID is still mandatory (`route.ts:158-161`). | No | DROP. Forcing it in would also remove main's endpoint filter and batching. |
| `scripts/test-db.mjs:86-87` | Registers `native_push.sql` and `native_bedtime.sql` | Main added `feedback_seen.sql` at the same spot (`main:scripts/test-db.mjs:86`) | No (adjacent edit) | RETAIN after a manual merge: two lines after `feedback_seen`. |
| `tests/native-contract.test.ts` (new) | See section 7 | Absent | Yes | RETAIN, ported together with the modules it imports. |
| `tests/e2e/accounts.e2e.mjs:508-518` | Web e2e stabilisation: picks a past 22:25 evening so the mock token stays valid, and passes the daily sleep prompt first. Not native. | The file changed (+153 lines), but the bedtime block is still the old one (`main:tests/e2e/accounts.e2e.mjs:539-545`). `passSleepPromptIfShown` exists (`:108`). | Yes, with offset | RETAIN as a separate web test fix if that flake still occurs. |

## 3 Infrastructure files

### 3.1 `apps/mobile/src/account.ts`

**Purpose.** Opens one account: encrypted local storage, the shared store, the sync engine, a cloud client scoped to the account, the role lookup and native push registration.

**Approach.**
- Calls `accountDisk(accountId)`, then `createChronicleStore({ key: "snapshot", storage })`, whose `setItem` wrapper flags write failures (:10-27). It rehydrates manually and throws if hydration failed (:28-29).
- Refuses a local copy stamped for another account or carrying an invalid version (:30-33).
- `session()` returns the stored Supabase session only while this account is active (:36-41). The data client is `scopedClient(() => session().access_token)` (:43). Every request therefore carries this account's token, or fails.
- Reads the role with the `platform_my_role` RPC (3.5 s timeout) and caches it in this account's rows. Offline, it uses the cached role (:45-60).
- Builds the shared `SyncEngine` with the snapshot adapter, an SQLite base store, `accountSession` for the transport and the device label `Native <uuid>`. A remote removal triggers a recovery copy; conflicts are saved locally (:61-80).
- Push calls are serialised. `register` writes "pending" before the RPC, so an interrupted opt-in must still be revoked (:92-105). `revoke(forSignOut)` blocks new registrations during sign-out (:106-122).

**Concerns.**
- **Unreadable local copy.** Open throws (:29, :32), and the gate offers only "Reopen account" (`gate.tsx:116-118`). The web instead sets such copies aside and continues (`main:src/lib/account/session.ts:96`).
- **Sign-out with push enabled** depends on the revoke RPC (`session.tsx:184`), so it fails offline.
- **Sync usage** is not reported for native (`supabase-transport.ts:128`).
- **Write cost.** Every store change writes the whole snapshot JSON with `runSync`, under `PRAGMA synchronous = FULL` (`offline.ts:15`, `:42-45`). The web does the same against localStorage. Snapshots reach about 360 KB after a year and 1.8 MB for the heavy test account (`main:docs/quality-audit/DATABASE_AND_SYNC.md`, "Sync performance notes"), so JS-thread blocking needs measuring on devices.
- **Device identity.** The device ID belongs to an account (`offline.ts:59-63`); there is no installation ID. A push token therefore cannot move to another account on the same phone without the previous account's session (section 5).

**Shared dependencies.** `chronicle-store`, `sync/engine`, `sync/snapshot-store`, `sync/supabase-transport`, `platform/roles`.

**Verdict: CORRECT.**
1. Add a set-aside path for unreadable or foreign copies: move the raw row to a quarantine slot, open a blank store and pull from the cloud.
2. Pass `accountSession` to usage telemetry.
3. Add a per-installation ID. Let sign-out finish locally and record a pending revocation.
4. Measure snapshot write time on a heavy account, and debounce writes if needed.

### 3.2 `apps/mobile/src/session.tsx`

**Purpose.** A provider for the session, the active account, sync state, live updates, attention counts, sign-out and local removal.

**Approach.**
- The auth listener sets `activeId` and the session. `PASSWORD_RECOVERY` switches to recovery mode, in which the account is not opened (:54-61, :98).
- Links from `Linking.getInitialURL` and `url` events pass through `callbackCode` to `exchangeCodeForSession`. Only one exchange runs at a time, and a code is never exchanged twice (:62-80).
- Token auto-refresh runs only in the foreground (:81-86).
- The account is opened per user ID, and every asynchronous continuation checks `isActive()`. A Super Admin gets a web-only page (:96-119). Returning to the foreground or reconnecting triggers a sync and a fresh role check (:121-132).
- Private Realtime channels (the platform topic and the account topic) drive a debounced inbox refresh with a generation counter (:141-177).
- `signOut` flushes pending changes unless `keepLocal`, revokes push, calls `auth.signOut({ scope: "local" })`, and then clears the local rows unless `keepLocal` (:179-192). `removeLocalAccount` runs after cloud deletion (:194-202).

**Concerns.**
- **Offline sign-out.** With push enabled, sign-out stops at the revoke RPC (:184). On a network failure, `auth.signOut` also returns an error; depending on the supabase-js version, the stored session is either kept or already removed. The code returns before `account.clear()` in both cases (:185-186). Offline, sign-out therefore either fails or ends the session while leaving the account's local rows. A user on a shared phone cannot reliably sign out without a connection.
- **Offline cold start.** Once the stored access token has expired and the refresh fails, supabase-js returns no session. The app then shows sign-in, and the encrypted local copy is unreachable until the device is online. The old docs accept this (`docs/mobile/AUTHENTICATION.md:25-26`).
- **Local removal.** `removeLocalAccount` ignores the result of `signOut` (:201), so offline the session can remain in SecureStore.
- **Left behind at sign-out:** delivered notifications, the app badge, and the Android task registration (`notification-task.ts:18-22`).
- **Server-side sign-out.** When the web revokes the refresh token, the app gets `SIGNED_OUT` and keeps the local rows, as with `keepLocal`. Decide whether that is intended and document it.
- **Error mapping.** `.catch(onStorageError)` (:120) reports every open failure, including role and network failures, as "Offline storage unavailable".
- **Recovery flag.** The flag is in memory only. If the app is killed between the recovery link and the password update, the next start opens the account without the new password.
- **Feedback RPC.** Feedback "mark seen" uses the zero-argument RPC (`services.tsx:96`). Main added a scoped overload (`main:supabase/migrations/20261224120000_feedback_seen_scope.sql:12`).

**What works.** Attention state is scoped to the account (:206), stale inbox results are dropped (:153-155), and code exchange is de-duplicated (:64).

**Verdict: CORRECT.**
1. Make sign-out always remove the local session and the local rows. If the library leaves the session in place, delete the storage key. Queue the server revocation for later.
2. Add an offline unlock for the last verified account, optionally behind device authentication.
3. Clear notifications, the badge and the task at sign-out.
4. Report storage, network and role failures as separate states.
5. Persist the recovery state.
6. Use the scoped feedback RPC.

### 3.3 `apps/mobile/src/offline.ts`

**Purpose.** One encrypted SQLite database per device, holding a key/value table that is scoped by account.

**Approach.**
- `open()` fetches the key, opens `doordie-private-v1.db` and runs ``PRAGMA key = "x'<64 hex>'"`` (:8-10). This is SQLCipher's raw-key form for a 256-bit key, so no passphrase derivation runs.
- It requires a non-empty `PRAGMA cipher_version` (:11-12). The app therefore fails closed on a build without SQLCipher, where `PRAGMA key` is silently ignored.
- It sets WAL and `synchronous = FULL` and creates `local_state(account, slot, value)` (:13-20). On failure it closes the database (:22-25).
- Opening is memoised and retried after a failure (:28-35).
- `accountDisk` exposes parameterised get, set and remove (:39-46). The slots are `snapshot`, `base`, `device`, `role`, `push`, `recovery`, `conflicts` and `study-draft:<date>`, with at most 30 drafts (:47-85). `clear()` deletes the account's rows (:86).

**Concerns.**
- **Key mismatch is permanent.** This happens when an iOS restore to a new device brings back the database file but not the this-device-only keychain item, after an earlier non-SQLCipher development build, or after a keychain reset. The first statement fails, `open()` rethrows, and no path offers a reset.
- **Deleted rows stay in the file.** There is no `secure_delete` and no `VACUUM`, so deleted accounts' data remains in free pages of the encrypted file.
- **Isolation is logical.** One key and one file serve every account, separated only by the `account` column in parameterised queries. The claim "Another account cannot open them" (`services.tsx:357`; `docs/mobile/AUTHENTICATION.md:24-25`) holds inside the app, not cryptographically.
- **No local schema version.** There is no `PRAGMA user_version` for future local migrations.
- **Synchronous calls** run on the JS thread (see 3.1).

**Verdict: CORRECT.**
1. Detect "file is not a database". Offer a reset that deletes the file plus `-wal` and `-shm` and pulls from the cloud, after a warning about unsynced changes.
2. Choose an iOS backup policy for the file.
3. Enable `PRAGMA secure_delete = ON`.
4. Add `user_version`.

### 3.4 `apps/mobile/src/credentials.ts`

**Purpose.** SecureStore-backed storage for the Supabase session and the database key.

**Approach.**
- Every call uses `keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY` (:4).
- Values are URI-encoded and split into parts of at most 1,400 characters (at most 64 parts) under a random generation prefix. A manifest is written only after every part succeeds; then the previous generation is deleted (:13-64). The chunking works around SecureStore's per-value size limit.
- Every session operation is serialised (:66-77).
- `databaseKey()` reads `doordie.offline.key.v1` and requires 64 hex characters. If the key is absent, it generates 32 bytes with `getRandomBytesAsync` and stores them (:79-88).

**Concerns.**
- **Corrupt manifest.** A manifest that fails to parse or validate makes `getItem`, `setItem` and `removeItem` throw (:15-17, :42, :60). Sign-in and sign-out then both fail until reinstall.
- **Silent key replacement.** `databaseKey()` creates a new key whenever none is found, even when a database file exists. The old file can no longer be opened (3.3), and its key is gone for good.
- **No rotation.** There is no `PRAGMA rekey`; the key is versioned only by its name.
- **Accessibility class.** It must not change without a migration. iOS work done while the phone is locked cannot read the key or the session.

**Verdict: CORRECT.**
1. Treat an unreadable manifest as absent and delete it, along with its parts.
2. Create a key only when no database file exists; otherwise go to the reset flow in 3.3.
3. Document the accessibility choice.
4. Optionally add a rekey path with versioned key names.

### 3.5 `apps/mobile/src/cloud.ts`

**Purpose.** Supabase clients and account deletion.

**Approach.**
- PKCE polyfills are installed first (:8), and configuration comes from `EXPO_PUBLIC_*` (:10-15).
- The client is created only for an `https` URL with a publishable or anon key (:17-32), which blocks shipping a service-role key by mistake.
- Auth uses the SecureStore adapter with `storageKey: "doordie.auth.v1"`, `flowType: "pkce"` and `detectSessionInUrl: false` (:30).
- `scopedClient(accessToken)` uses the `accessToken` option, so the data client never holds a session of its own (:34-37).
- Deletion re-authenticates with the password in a temporary client that persists nothing (:48-50) and checks that the user ID matches (:53). It then posts `{ confirm: "DELETE" }` with the bearer token to `/api/account/delete`, after checking that the URL is `https` with no credentials (:46-47, :56-61), and signs the temporary client out in `finally` (:62-64).

**Compatibility with main.** Main's route requires the token's last sign-in (`amr`) within 10 minutes (`main:src/app/api/account/delete/route.ts:28`, `:46-52`). The fresh password sign-in meets that. The route can answer 401 `reauthenticate` or 409 `last_super_admin`, but the old screen shows one generic error (`services.tsx:305-307`).

**Verdict: RETAIN.** Minor: map the 401 and 409 codes to their own messages.

### 3.6 `apps/mobile/src/links.ts`

**Approach.** `callbackCode` (:2-14) requires an exact protocol, host and path. It rejects credentials and fragments, so implicit-flow tokens are never accepted, and it requires exactly one `code` matching `^[A-Za-z0-9_-]{10,256}$`.

**Security.**
- If another app claims the custom scheme and intercepts the link, the code it gets is useless without the PKCE verifier held in SecureStore.
- Expo Router handles every other deep link, and those links only open screens:
  - module names are allow-listed (`app/module/[name].tsx:20`);
  - Capture dates are validated (`app/capture.tsx:246`);
  - the bedtime confirmation needs an in-memory nonce (`push.tsx:19-24`).

**Verdict: RETAIN.** Add Universal Links and App Links later.

### 3.7 `apps/mobile/src/pkce.ts`

**Approach.** Defines `btoa`, `crypto.getRandomValues` and `crypto.subtle.digest("SHA-256")` from expo-crypto, but only when they are missing. Any other digest algorithm throws (:9-34).

**Verdict: RETAIN.** If native sync usage is turned on (section 2), also provide `crypto.randomUUID`.

### 3.8 `apps/mobile/src/push.tsx`

**Purpose.** Notification permission, Expo token registration, foreground display, tap and action handling, and the settings control.

**Approach.**
- Creates channel `doordie-reminders` and category `doordie-bedtime` with two actions: "Sleeping now", which opens the app, and "Later" (:26-35).
- Asks for permission only from the settings action (:41) and accepts provisional iOS permission (:42). When permission is gone, it revokes the registration (:43-46).
- Gets the token with `getExpoPushTokenAsync` and registers it with the platform and IANA time zone (:47-48).
- The foreground handler shows a banner only when the payload's `device` is this account's installation (:80-85).
- Responses are de-duplicated by request ID (:60) and routed through `notificationRoute` (:61).
- "Sleeping now" calls the RPC. If the RPC fails while the night still matches, the app opens Life with a confirmation nonce that is valid for 60 seconds (:64-76). The last response is then cleared (:78).
- Re-registers when the token rotates and on every return to the foreground (:88-95).

**Concerns.**
- Every return to the foreground fetches the token and calls the RPC. The registration has to stay fresh for the 45-day prune, but this can be throttled.
- The module-level `confirmation` couples this file to `life.tsx`.
- Nothing is cleaned up at sign-out.
- A tap received before sign-in is handled later through `getLastNotificationResponseAsync`, possibly stale. The server's expiry check keeps that safe.

**Verdict: CORRECT** (the minor fixes above).

### 3.9 `apps/mobile/src/push-routing.ts` (additional infrastructure)

**Approach.** An allow-list that maps web hrefs to native routes (:1-27), plus checks on the device ID and the action (:29-37).

**Gap.** Main's notices and coach now produce `/wellbeing/sleep` (four hrefs) and `/journal/<date>` (one href). The table drops both, so those items show no action button.

**Verdict: CORRECT.** Regenerate the table from main's routes, and test every href produced by `main:src/lib/notifications.ts` and `main:src/lib/coach.ts`.

### 3.10 `apps/mobile/src/native-bedtime.ts`

**Approach.**
- `bedtimeIntent` validates the payload: `bedtime === true`, route `/wellbeing`, UUID device and action, and a `YYYY-MM-DD` night (:6-11).
- `recordNativeBedtime` reads the current session and, when asked, requires it to belong to the active account (:16-18). It calls `chronicle_record_native_bedtime(p_device, p_token)` with a 6-second abort (:19-27).
- The result is `recorded`, `already_recorded`, `unavailable` or `retry`.
- Replay protection lives on the server: the action is single-use, expires and is bound to one night.
- A new client is created on each call.

**Verdict: RETAIN.**

### 3.11 `apps/mobile/src/notification-task.ts`

**Approach.** An Android-only TaskManager task, defined when the module is imported (:8-16) and registered with `Notifications.registerTaskAsync` (:18-22). For "sleep-now" it records the bedtime without checking which account is active; the RPC enforces ownership.

**Concerns.**
- "Sleeping now" opens the app (`push.tsx:32`). Whether this task also fires for that action depends on the OS and SDK and needs checking on devices. Both paths are safe because the RPC is idempotent.
- The task is never unregistered.
- iOS has no background path.

**Verdict: CORRECT.** Verify on devices and unregister at sign-out, or drop the task if the foreground path is enough.

### 3.12 `apps/mobile/src/journal.ts`

**Approach.** `mergeStudyEntry` (:6-42) is a pure merge of one subject's hours, completed topics, revision passes and reflection into a day. It requires a date no later than today and 0–24 hours (:11-15), keeps hours that are not tied to a block, and de-duplicates topics and revisions (:27-41).

**Concern.** A new day gets mood, energy, motivation and focus of 0 (:37), while the web's new entry uses 3 for each (`main:src/components/journal/constants.ts:24-27`).
- The Life "Mood" metric averages every numeric mood "from 1 to 5" (`main:src/lib/life.ts:545-555`).
- `avgMood` averages all values (`main:src/lib/selectors.ts:205-209`).
- `main:src/lib/journal-analysis.ts:267` filters out zeros.

Days created on native therefore lower some averages and not others.

**Verdict: CORRECT.** Move the function into `src/lib` so the web Capture and native share it, and use one rule for the four fields: either the web defaults, or leave them unset everywhere.

### 3.13 `apps/mobile/src/attachments.tsx`

**Purpose.** Attach a file to a saved journal day, and share an attached file.

**Approach.**
- Picks a document using the shared list of allowed types (:42).
- Checks size, type, the per-day limit and the account quota with shared helpers (:57-69).
- Hashes the bytes with SHA-256. The path is `storagePath(account, hash)`, with an ownership assertion (:17-19, :72).
- Uploads with `upsert: false`. If the object already exists, it accepts it when the sizes match (:74-78). It re-reads the day before linking the file (:80-87).
- Sharing:
  - checks ownership;
  - creates a 60-second signed URL whose origin must equal the Supabase URL (:99-104);
  - downloads to the cache under a random name, opens the share sheet, and deletes the file in `finally` (:106-110).

**Concerns.**
- The logic and the UI are in one component.
- A day must exist before a file can be attached (:34).
- Plaintext copies sit in the cache between picking and attaching, and during sharing.
- On Android the shared file is deleted as soon as `shareAsync` resolves, which may be before the receiving app has read it.
- The whole file is held in memory. This is acceptable at the 5 MB limit.
- There is no progress indicator or cancel.

**Verdict: CORRECT.** Split it into a service module that keeps the checks and a separate UI, clear stale cache files at start-up, and verify share timing on Android.

### 3.14 `apps/mobile/src/backup.ts` and `backup-data.ts` (additional infrastructure)

**Export.** Writes `{ app: "the-upsc-chronicle", schemaVersion: STORE_VERSION (19), exportedAt, account: { id }, data }` as plaintext JSON to the cache. It opens the share sheet after a warning and then deletes the file (`backup.ts:9-24`; `services.tsx:311-316`).

**Import.**
- Limited to 32 MB and to backups from the same account ID.
- Accepts `schemaVersion` from 1 to `STORE_VERSION` and checks the type of each key.
- Drops files that belong to another account.
- Merges with local values winning (`backup-data.ts:7-33`; `backup.ts:26-44`).

**How the web differs.** The web exports `schemaVersion` 17, accepts another account's file after a warning, and replaces the data (`main:src/components/layout/data-backup.tsx:17-18`, `:56-62`, `:93-104`).

**Verdict: CORRECT.** Keep the validation. Agree on one cross-platform format and one restore behaviour.

### 3.15 `apps/mobile/src/gate.tsx`, auth and onboarding logic (additional infrastructure)

**Approach.**
- Email and password sign-in, plus sign-up and reset with a PKCE redirect to the native callback (:31-45).
- The build refuses link flows when the PKCE primitives are missing (:22-25).
- Recovery mode updates the password before the account opens (:26-30).
- Error messages are generic, so they do not reveal whether an account exists (:47-50).
- Onboarding uses the shared `defaultSetup` (:73-92).
- `AccountGate` requires a verified cloud copy or a stamp before the first edit (:104-107).
- A Super Admin is sent to the web Admin Center (:119-122).

The other helpers, `navigation.tsx` (route registry) and `study-labels.ts` (formatting), are UI support.

**Verdict:** logic RETAIN, UI REBUILD.

## 4 Encryption at rest

### 4.1 Is SQLCipher enabled?

Yes, in configuration and at runtime:

- `app.config.js:35` sets `["expo-sqlite", { useSQLCipher: true }]` for both platforms. This expo-sqlite plugin option needs a prebuilt native app; Expo Go does not support it.
- `offline.ts:10` sets the key right after opening the database, as the Expo docs prescribe.
- `offline.ts:11-12` requires `PRAGMA cipher_version`. Plain SQLite ignores `PRAGMA key` without any error, so this check is what turns a build without SQLCipher into a hard failure instead of an unencrypted database.

### 4.2 How the key is created, stored and rotated

| Aspect | Implementation |
| --- | --- |
| Creation | On the first open: 32 bytes from expo-crypto `getRandomBytesAsync`, encoded as hex (`credentials.ts:84-86`) |
| Storage | SecureStore item `doordie.offline.key.v1`, accessible only while unlocked and only on this device (`credentials.ts:4`, `:80`, `:86`). On iOS this is the Keychain; on Android, SecureStore's Keystore-backed encryption. Android backups are off (`app.config.js:26`, `:34`). |
| Use | Raw-key `PRAGMA key` (`offline.ts:10`) |
| Scope | One key and one file for all accounts on the device |
| Rotation | None |
| Loss | No recovery (3.3, 3.4) |

### 4.3 Is "encrypted at rest" accurate?

- **For the database contents:** yes, on a correctly built app. This holds by construction in the code.
- **Verification:** it was never checked on a device (`docs/mobile/FEATURE_PARITY.md:28-29`; `docs/mobile/OFFLINE_AND_SYNC.md:30-31`).
- **For all on-device data:** no. The items in 4.4 sit outside the database.
- **Between accounts:** the separation is logical, not cryptographic.
- **The phase report's wording** "encrypted local recovery and opt-in backup export" (`docs/transformation/PHASE_05_REPORT.md:13`) is misleading: the export is plaintext.

### 4.4 Stored outside the encrypted database

| Item | Location | Protection | Lifetime |
| --- | --- | --- | --- |
| Supabase session: access token, refresh token, expiry and the user object, including the email | SecureStore `doordie.auth.v1` manifest and parts | Keychain or Keystore, when unlocked, this device only | Until sign-out |
| PKCE verifier during sign-up or reset | SecureStore, the supabase-js `-code-verifier` key under the same prefix | Same | Until the exchange |
| Database key | SecureStore `doordie.offline.key.v1` | Same | Permanent |
| Picked attachment copy | App cache (`copyToCacheDirectory`, `attachments.tsx:42`) | Plaintext, app sandbox | Until attach, cancel or unmount (`:33`) |
| Downloaded attachment for sharing | Cache `doordie-share-<uuid>.<ext>` (`attachments.tsx:106`) | Plaintext | Deleted when the share sheet resolves |
| Backup export (whole account, diary included) | Cache `doordie-backup-<uuid>.json` (`backup.ts:13`) | Plaintext | Deleted after sharing. The chosen destination keeps a plaintext copy. |
| Backup import copy | Cache (`backup.ts:27-43`) | Plaintext | Deleted after parsing |
| Delivered notifications | OS notification store | Generic title and body. The data holds the installation ID, route, night and action UUID. | Controlled by the OS |
| Decrypted store and bedtime nonce | JS memory | None | Until the process ends |
| SQLite `-wal` and `-shm` files | Next to the database | Encrypted by SQLCipher | Until checkpoint or close |

The app uses no AsyncStorage, no localStorage and no other files in the documents directory, and it has no `console` logging.

## 5 Database migrations and conflicts

### 5.1 Old `supabase/migrations/20261223120000_native_push.sql`

**Table `public.chronicle_native_push`** (:3-15).

| Column | Definition |
| --- | --- |
| `device_id` | `uuid` primary key |
| `user_id` | `uuid` not null, references `auth.users` on delete cascade |
| `token` | `text` not null unique |
| `platform` | `text`, check `android` or `ios` |
| `timezone` | `text` not null |
| `updated_at` | `timestamptz` |

- Indexes on `user_id` and `updated_at`.
- RLS is enabled with no policies.
- `revoke all` from public, anon and authenticated; `grant select, delete` to service_role.

**`public.chronicle_register_native_push(p_device uuid, p_token text, p_platform text, p_timezone text) returns boolean`** (:17-54). PL/pgSQL, `security definer`, `search_path = ''`.
- Validates:
  - the token against `^Expo(nent)?PushToken\[[A-Za-z0-9_-]{12,120}\]$`;
  - the platform;
  - a time zone listed in `pg_timezone_names`, at most 100 characters.
- Locks the caller's `auth.users` row `for update` and rejects banned accounts (:33-34).
- Caps registrations at 10 per account (:35-37).
- Upserts on `device_id` only when the row belongs to the caller (:40-44). A token already registered to another device raises `unique_violation`, which returns `false` (:46-48).
- EXECUTE is revoked from public, anon and service_role and granted to authenticated (:53-54).

**`public.chronicle_revoke_native_push(p_device uuid) returns boolean`** (:56-66). `security definer`. Deletes the caller's own row and returns `true` even when no row existed. EXECUTE is granted to authenticated only.

**Table `public.chronicle_native_push_receipts`** (:70-79).

| Column | Definition |
| --- | --- |
| `id` | `text` primary key |
| `device_id` | `uuid`, references `chronicle_native_push` on delete cascade |
| `token` | `text` |
| `created_at` | `timestamptz` |

- Index on `created_at`.
- RLS enabled with no policies.
- `revoke all` from browser roles; `grant select, insert, delete, update` to service_role.

### 5.2 Old `supabase/migrations/20261224120000_native_bedtime.sql`

**`public.chronicle_commit_bedtime(p_owner uuid, p_night date, p_zone text, p_instant timestamptz) returns text`** (:3-65). PL/pgSQL, security invoker, `search_path = ''`. This is the shared writer.
- Computes the night: 21:00 to 04:00 local time (:14-20).
- Checks the notify, mute and time-zone settings (:25-30).
- Returns `already_recorded` when a bedtime exists (:33-39). Refuses when a wake time exists (:40-42).
- Updates `lifeLog` and `journal` (:44-57) and keeps a checkpoint copy (:59).
- Writes `schema_version = greatest(schema_version, 19)` and `last_device = 'sleep notification'` (:61).
- EXECUTE is revoked from public, anon, authenticated and service_role (:65).

**`public.chronicle_record_push_bedtime(p_token_hash text) returns text`** (:67-96). This **redefines main's web function** as a wrapper around the helper. `security definer`; EXECUTE for service_role only.

**Table `public.chronicle_native_bedtime_actions`** (:98-110).

| Column | Definition |
| --- | --- |
| `device_id` | `uuid`, references `chronicle_native_push` on delete cascade |
| `night` | `date` |
| `token` | `uuid` not null unique, **stored in plaintext** |
| `timezone` | `text` |
| `expires_at` | `timestamptz` |
| `consumed_at` | `timestamptz` |

- Primary key `(device_id, night)`, index on `expires_at`.
- RLS enabled with no policies.
- `revoke all` from browser roles; `grant select, insert, delete` to service_role.

**`public.chronicle_record_native_bedtime(p_device uuid, p_token uuid) returns text`** (:112-141). `security definer`.
- Requires `auth.uid()`.
- Locks the caller's own registration `for share` and checks for a ban (:122-126).
- Locks the action by `(device, token)` `for update` and checks expiry (:128-130).
- Returns `already_recorded` if the action was used (:131). Otherwise it calls the helper and marks the action consumed (:133-136).
- EXECUTE is granted to authenticated only (:140-141).

### 5.3 Old SQL tests

**`supabase/tests/native_push.sql`.** Covers:
- the recipient table is hidden from `authenticated`;
- invalid time zones are rejected;
- registration and renewal work;
- a second account cannot take over an installation or a token, and cannot revoke someone else's device;
- a token moves after revocation;
- a suspended account cannot register;
- account deletion cascades (:13-30).

**`supabase/tests/native_bedtime.sql`.** Covers:
- the action table and the internal writer are private;
- a cross-account action, an expired action and a suspended owner all return `unavailable`;
- a valid action records once, and a replay returns `already_recorded`;
- the snapshot is preserved and its version bumped to schema 19;
- revocation removes the actions (:20-54).

Both roll back, and they use synthetic fixtures.

### 5.4 Main migrations that touch the same area

| Main migration | Content |
| --- | --- |
| `20261218120000_sleep_push_actions.sql` | `chronicle_sleep_push_actions`: `token_hash` primary key, `subscription_id` foreign key, `user_id`, `night`, `timezone`, `expires_at`, `consumed_at`, unique `(subscription_id, night)`. RLS on; service_role has select, insert and delete (:2-15). Also the first `chronicle_record_push_bedtime(text)` (:17-97). |
| `20261222120000_sleep_snapshot_compatibility.sql` | Promotes snapshots that already carry sleep metadata to schema 19 (:3-4). Holds the current `chronicle_record_push_bedtime(text)`, which adds the ban check and `schema_version` 19 (:6-88). |
| `20261223120000_push_subscription_writes.sql` | `revoke insert, update on public.chronicle_push_subscriptions from anon, authenticated` (:13). Devices are now registered only through `/api/push/subscribe` after endpoint validation. |
| `20261224120000_feedback_seen_scope.sql` | Adds the overload `platform_mark_feedback_seen(p_ids uuid[], p_through timestamptz) returns jsonb`, which marks only the answers that were shown. The zero-argument version stays (:12-43). |

### 5.5 Conflicts

1. **Timestamp collisions.**
   - `20261223120000_native_push.sql` and main's `20261223120000_push_subscription_writes.sql` share a prefix.
   - `20261224120000_native_bedtime.sql` and main's `20261224120000_feedback_seen_scope.sql` share a prefix.

   The Supabase CLI tracks a migration by its timestamp prefix, so two files with one prefix cannot both be recorded. Depending on what the target database has already applied, the second file is either skipped or fails to record. The repository's PGlite harness would not notice: it applies every file in filename order without recording versions (`main:scripts/test-db.mjs:64-72`).
2. **Redefined web function.** The old native migration replaces `chronicle_record_push_bedtime(text)`, which main last defined in `20261222120000` (`:6-88`). Compared line by line, the behaviour is the same today: same checks, same order, same results. The only change is that the action is marked consumed after the snapshot write instead of before it, within the same transaction. Applying the old file now would not regress anything, but any later main change to that function would be overwritten. The helper `chronicle_commit_bedtime(uuid, date, text, timestamptz)` is new and locked down.
3. **Two action-token designs.** Main stores only `token_hash`. Native stores the raw `token uuid`. The native RPC also requires the owner's session, which limits the damage, but anyone who can read the table gets usable tokens for up to 7 hours.
4. **Tightened policies.**
   - Main revoked browser INSERT and UPDATE on push subscriptions (`20261223120000:13`).
   - Main validates web endpoints when they are stored and again when sending (`main:src/lib/push-endpoint.ts:31-47`; `main:src/lib/push-dispatch-run.ts:103`).

   The native design already matches this posture: writes go through RPCs, browser roles have no table privilege, and messages go only to Expo's fixed host. Two consequences follow:
   - Native rows cannot go through `runDispatch`'s endpoint filter, because they have no endpoint; they need their own path.
   - The old route diff predates both checks. Forcing it in would send to unvalidated web endpoints again.
5. **RPC signatures.**
   - The native RPCs `chronicle_register_native_push(uuid, text, text, text)`, `chronicle_revoke_native_push(uuid)` and `chronicle_record_native_bedtime(uuid, uuid)` are new and clash with nothing.
   - The old app calls `platform_mark_feedback_seen()`. That still works, but main's race fix needs the `(uuid[], timestamptz)` overload.
   - Every other RPC the old app calls is unchanged since the merge base.
6. **Token re-registration.** `token` is unique, and a token conflict returns `false`. After a local reset, or a reinstall that keeps the same token, the same account cannot register its token from a new device ID. That lasts until the old row is revoked or pruned after 45 days of inactivity.
7. **Row lock on `auth.users`.** The register RPC runs `select ... from auth.users ... for update` inside a `security definer` function (`native_push.sql:33`). No main migration locks `auth.users` rows. `FOR UPDATE` needs UPDATE privilege on `auth.users` for the function owner. Nobody has verified that the migration owner holds it on hosted Supabase, and PGlite runs as superuser, so the test cannot catch a failure.
8. **Test list.** The edit next to `scripts/test-db.mjs:86` needs a manual merge.
9. **Grants.** The explicit service_role grants are redundant, because Supabase's default privileges already give service_role all privileges on new tables. This is harmless.

### 5.6 How to express the native schema now

Write new files with timestamps after `20261224120000`, and after any migration main adds before the port lands. For example:
- `20261225120000_native_push_registry.sql`
- `20261226120000_native_bedtime_actions.sql`

Keep them additive and safe to re-run, as `scripts/test-db.mjs` applies everything twice:

- **Writes only through RPCs.** Create the tables with RLS on and no policies. Run `revoke all` from public, anon and authenticated, and grant no table privilege to browser roles. This keeps the rule that browser roles have no write privilege on any table (`main:docs/quality-audit/DATABASE_AND_SYNC.md:20`). Do not touch `chronicle_push_subscriptions`.
- **Serialise without `auth.users`.** Replace the `auth.users ... for update` lock with `pg_advisory_xact_lock(hashtextextended(uid::text, 0))` to enforce the 10-device cap. Keep the ban check as a plain read.
- **Allow the same account to move its token.** Inside the same RPC, run `delete ... where token = p_token and user_id = uid and device_id <> p_device`. Keep refusing cross-account takeovers. If phones are shared, add an `installation_id` column so the same installation can hand its token to the next account.
- **Hash native action tokens as the web does.** Use `token_hash text primary key` and `unique (device_id, night)`, and compute `encode(sha256(convert_to(p_token, 'UTF8')), 'hex')` in the RPC. `sha256` is built into PostgreSQL 11 and later, so pgcrypto is not needed. The client keeps sending the raw token.
- **Bedtime writer.** Either keep the shared `chronicle_commit_bedtime` helper, rebuilding the wrapper from main's then-current `chronicle_record_push_bedtime` and leaving `supabase/tests/sleep_push_actions.sql` unchanged and passing, or leave the web function untouched and add a test that both writers produce identical snapshots from identical inputs.
- **Tests and rollback.** Add the two SQL tests to the list in `main:scripts/test-db.mjs:76-87`. Write rollback statements (`drop function ...`, `drop table ...`) in the same style as `main:docs/quality-audit/DATABASE_AND_SYNC.md`.

## 6 UI layer

Each reported shortcoming, checked against the code:

- **Three hardcoded palettes.** Confirmed: `light`, `lavender` and `dark` hex values in `ui.tsx:6-10`, and Settings offers only these three (`services.tsx:339-341`). The values never came from the web tokens, even at the merge base. For example, the native lavender accent is `#542bc1`, while the web's lavender `--accent` at `77d49e5` was `108 92 231` (`#6c5ce7`). Main now has seven themes (`main:src/lib/types.ts:16`; `main:src/lib/theme.ts:32-40`). For `aurora-jade`, `royal-porcelain`, `dreamscape` and `emerald-liquid-glass`, `palettes[mode]` is `undefined` (`ui.tsx:16`). An account that picked one of them on the web would crash the old app at `app/_layout.tsx:13` (`p.canvas`) and in every `usePalette()` caller.
- **No Poppins or Comfortaa.** Confirmed: no `fontFamily` anywhere (`ui.tsx:20-29`), no `expo-font` and no font assets. The web uses Poppins and Comfortaa (`main:src/app/layout.tsx:3`, `:17-30`), and already did at the merge base.
- **Five tabs.** Confirmed: Home, Plan, Capture, Life and More (`app/(student)/_layout.tsx:24-28`). On timing: main's three-action dock (Home, Capture, Help; `main:src/components/layout/bottom-nav.tsx:73-103`) arrived after the merge base (commit `ca9ea5d`), as did the renames "Short Term Goals" and "My Health" and the new Essentials order (`main:src/lib/nav.ts:48-55`). The old branch could not have followed them, but the new implementation must.
- **Text-symbol icons.** Confirmed: `⌂ ▤ + ♡ ···` rendered as `Text` (`app/(student)/_layout.tsx:6-14`, `:24-28`). The web uses lucide icons (`main:src/lib/nav.ts:1-25`).
- **Simplified Home.** Confirmed: one card with five lines of text and "Open Daily Capture", then the morning check-in, four shortcuts, the review invitation and a sync card (`app/(student)/index.tsx:37-58`).
- **Simplified Daily Capture.** Partly correct. Native has the same four sections as the web (Study, Life, Goals, Habits: `app/capture.tsx:18`; `main:src/components/capture/capture-workspace.tsx:68-71`). The Study section is what is simplified:
  - Native has: one subject at a time, topics, due revisions, weekly targets, book, mock and current-affairs references, highlights and reflection. Files can be attached only once the day exists.
  - Missing compared with the web journal editor (`main:src/components/journal/journal-editor.tsx:579-889`): "How the day felt" sliders, wins, setbacks, lessons, tags, "Goals this day served" and the morning check-in fields.
- **Other gaps.** Dates and times are typed as `YYYY-MM-DD` and `HH:MM` text instead of chosen with pickers (Plan, Journal, Life, Goals, onboarding). "Today" is computed at render and goes stale after midnight; main fixed that on the web in commit `ea7d8a0`.

**Module screens.** The app had a screen for every web product route. Coverage was mostly create-and-list:

| Screen (file:lines) | Coverage |
| --- | --- |
| Home (`app/(student)/index.tsx:18-59`) | Summary only |
| Roadmap (`app/(student)/plan.tsx:12-125`) | Most complete screen: create plans, add and toggle items, title, parent, duplicate, carry forward, period review, archive. Items cannot be edited or deleted and have no target dates. |
| Daily Capture (`app/capture.tsx`) | See above |
| Life (`src/life.tsx:62-115`), morning check-in (`src/morning.tsx`) | "Going to bed now", metric lines for 7, 30 and 90 days, a day editor. No charts and no metric pages (web `/wellbeing/[metric]`). |
| Daily Journal (`src/study.tsx:18-40`) | Open a typed date, search, list. No day view or analysis (web `/journal/[date]`). |
| Subject Progress (`src/study.tsx:47-77`) | Topic status and custom topics. Subjects cannot be created or edited. |
| Revision (`src/study.tsx:79-114`) | Due and upcoming, remembered and needs practice, custom item |
| Habits (`src/study.tsx:116-176`) | Check-in, rename, daily or N-per-week schedule, pause, archive, corrections, manual habits. No templates. |
| Goals (`src/study.tsx:178-255`) | Manual goals only (fixed horizon "Weekly", `:199`), progress, milestones, complete and reopen. No delete and no metric goals. |
| Personal Diary (`src/records.tsx:11-59`) | Write, edit, search, pin. No delete, categories or attachments. |
| Library (`src/records.tsx:61-95`) | Add a book, update the page. No edit or delete. |
| Current Affairs (`src/records.tsx:97-126`) | Add (category fixed to "Misc", `:113`), bookmark |
| Mock Analytics (`src/records.tsx:128-158`) | Per-type list and average, add a score. No charts. |
| Mistake Tracker (`src/records.tsx:160-190`) | Add (category fixed to "Conceptual", `:184`), recalled and missed |
| Study Coach (`src/analysis.tsx:12-30`) | Recommendations with accept, done and dismiss |
| Performance Review (`src/analysis.tsx:32-83`) | Period picker and editor |
| Knowledge Graph (`src/analysis.tsx:85-125`) | Search, link, unlink. No visual graph. |
| Study Heatmap (`src/analysis.tsx:127-167`) | Four-week grid |
| Announcements, Notifications, Help & feedback, Review DoOrDie (`src/services.tsx:38-266`) | Functional text screens |
| Settings (`src/services.tsx:268-372`) | Name, three themes, push toggles, backup, sign-out, deletion |
| Quick tour (`src/tour.tsx`) | Five static steps |

## 7 Tests and validation

### 7.1 `tests/native-contract.test.ts` (root `npm test`)

| Test (lines) | Asserts | Worth porting |
| --- | --- | --- |
| Callback parser (:36-45) | Only the configured scheme, host and path with exactly one code pass. Fragments, credentials, wrong scheme and duplicate codes fail. | Yes |
| Offline reopen and web reconciliation (:47-105) | A two-device simulation with the real `SyncEngine` and store factory: offline edit, restart, account isolation, then a merge with an independent web edit. One write, no duplicate revision. | Yes, the most valuable test |
| Capture weekly target and revision habit (:107-129) | Capture completes the weekly target, and revising fills the revision habit | Yes, with the shared merge function |
| Capture immutability (:131-140) | Adding a topic leaves the saved record untouched until save | Yes, with the shared merge function |
| Notification routing (:142-153) | Device binding, the "Later" action, and route allow-list rejections (external URL, `../`) | Yes, extended to main's hrefs |
| Expo payload privacy (:155-161) | No account ID, titles or credentials in the payload | Yes |
| Account switch during hydration (:163-179) | A stopped engine never subscribes or reaches the cloud (the `engine.ts` fix) | Yes |
| Backup import (:181-195) | Local wins, other rows are kept, another account's file or an invalid row is rejected | Yes |
| Bedtime payload (:197-204) | Carries the native action and never the web credential | Yes |

### 7.2 SQL tests

`supabase/tests/native_push.sql` and `native_bedtime.sql` (section 5.3) are worth porting. Two changes are needed. They must run under the renamed migrations and be added to `scripts/test-db.mjs`. Add cases for the same-account token move and for hashed tokens.

### 7.3 CI workflow `.github/workflows/mobile-validation.yml`

**Triggers.** Pull requests that touch `apps/mobile/**`, `src/lib/**`, `src/app/api/push/**`, `supabase/**`, the contract test or the workflow itself, plus manual runs (:3-12).

**Permissions.** `contents: read` (:14-15).

**Steps on Node 24 (:21-36).**
1. Root `npm ci` and mobile `npm ci`.
2. Mobile `typecheck` and `lint`.
3. `expo export` for Android and iOS.
4. Root `npm test` and `npm run test:db`.

**What it does not do.** It never runs `expo install --check` or `expo-doctor`, and it never compiles native code, so it cannot detect a missing SQLCipher link. Its lint step fails on main's ESLint 9 (section 1.5).

**Worth porting:** yes. Main has no CI that runs `npm test` or `test:db` at all.

### 7.4 What never ran

By the old branch's own report:
- no Android binary (the SDK and ADB were missing) and no iOS archive;
- no device check of encryption, push delivery, background tasks or process eviction;
- no physical offline journeys (`docs/transformation/PHASE_05_REPORT.md:43-47`; `docs/mobile/FEATURE_PARITY.md:26-29`).

## 8 Recommendations for the new implementation

**Port first**

1. Re-apply the shared store refactor on current main by regenerating it from `main:src/lib/store.ts`: `chronicle-store.ts`, the `store.ts` wrapper, `sync/snapshot-store.ts` and `sync/store-adapter.ts`. Port at the same time:
   - the `engine.ts` stop check;
   - the `decideForUser` type widening;
   - the root `tsconfig.json` exclude and the `.gitignore` entries;
   - `/apps` in `.vercelignore`.

   Run `npm test`, `npm run test:db` and both e2e suites before any native code lands.
2. Add `accountSession` to `supabase-transport.ts`, and pass it to `syncUsage` so native sync is still counted.
3. Port the infrastructure modules with the fixes from section 3, each with its contract test from section 7: `credentials.ts`, `offline.ts`, `cloud.ts`, `links.ts`, `pkce.ts`, `native-bedtime.ts` and `backup-data.ts`.
4. Re-express the migrations as described in 5.6: new timestamps, advisory lock, same-account token move, hashed action tokens. Register both SQL tests.

**Fix while porting**

5. Account lifecycle:
   - sign-out that always ends the local session and removes local rows, with a queued server revocation;
   - a per-installation ID;
   - a set-aside path for unreadable copies and a reset when the key is lost;
   - offline unlock for the last verified account;
   - separate error states;
   - notification, badge and task cleanup.
6. Push:
   - rebuild the routing table from main's hrefs (`/wellbeing/<metric>`, `/journal/<date>`);
   - throttle re-registration;
   - use the scoped `platform_mark_feedback_seen(uuid[], timestamptz)`;
   - verify or drop the Android task.
7. Move `mergeStudyEntry` into `src/lib` and share it with the web Capture, with one rule for the four feeling fields.
8. Split `attachments.tsx` into a service and a UI. Agree on one backup format and restore behaviour for web and native.
9. CI: give `apps/mobile` a flat ESLint config with its own dependencies. Add `expo install --check` and `expo-doctor`, keep both exports, and add a native compile job that proves SQLCipher is linked.
10. App config:
    - provide 1024×1024 icons and a transparent adaptive foreground;
    - audit permissions, using `blockedPermissions` where needed;
    - decide the export-compliance flag;
    - choose an iOS backup policy for the database;
    - add Universal Links and App Links for auth.

**Rebuild**

11. The native push channel inside `runDispatch`. The design is still open; one option:
    - `DispatchDeps` gains native recipients;
    - Expo sends are batched (up to 100 messages per request) inside the time budget;
    - native action issuance stores hashes;
    - receipt reconciliation runs as a bounded step;
    - the result reports native counts.

    Decide whether VAPID stays mandatory when only Expo is configured (`main:src/app/api/push/dispatch/route.ts:158-161`). Test it with fakes, like `tests/push-dispatch-run.test.ts`.
12. The whole UI:
    - tokens taken from the web's seven themes, with a safe fallback for unknown modes;
    - Poppins and Comfortaa loaded with `expo-font`;
    - the web's icon set (lucide also ships a React Native package);
    - the web's information architecture: the Home, Capture and Help dock, then the Essentials order and names;
    - Home and Daily Capture parity with `journal-editor.tsx`;
    - date and time pickers;
    - a "today" value that stays current.

**Do not port**

- the old dispatch route diff;
- `.eslintignore` and `apps/mobile/.eslintrc.json`;
- the old migration filenames;
- the hardcoded palettes and the tab layout.

## Sources

Library and platform behaviour cited above:

- Expo SQLite reference, the `useSQLCipher` plugin option and setting `PRAGMA key` after opening: [docs.expo.dev/versions/v55.0.0/sdk/sqlite](https://docs.expo.dev/versions/v55.0.0/sdk/sqlite/)
- Without SQLCipher, `PRAGMA key` silently does nothing: [expo/expo issue #51757](https://github.com/expo/expo/issues/51757)
- The New Architecture is always enabled from React Native 0.82: [Expo New Architecture guide](https://docs.expo.dev/guides/new-architecture) and [React Native 0.82 release post](https://reactnative.dev/blog/2025/10/08/react-native-0.82)
- `randomUUID` returns lowercase on iOS, so the UUID checks in `credentials.ts` and `native-bedtime.ts` hold: [expo-crypto `CryptoModule.swift`](https://raw.githubusercontent.com/expo/expo/main/packages/expo-crypto/ios/CryptoModule.swift)
- The PKCE exchange emits `PASSWORD_RECOVERY` for recovery codes; an expired session whose refresh fails yields no session; `signOut` network handling: [supabase-js `GoTrueClient.ts`](https://raw.githubusercontent.com/supabase/supabase-js/master/packages/core/auth-js/src/GoTrueClient.ts)

Content from these sources was rephrased for compliance with licensing restrictions.
