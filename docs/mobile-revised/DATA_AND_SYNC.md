# Data and sync

This describes how the web app stores and syncs an account today, how the native app will join the same system without a second source of truth, and which database changes it needs. Baseline: `d6489259`.

## 1. How the web app works today

| Part | Where | What it does |
| --- | --- | --- |
| The account's data | `src/lib/store.ts` (zustand) | One store holds every module's records and settings. The synced part is the keys in `SNAPSHOT_KEYS`, schema `STORE_VERSION = 19` |
| Local copy | `zustand/persist` under `upsc-chronicle-store:<accountId>` | Per account. Theme and transparency are also cached for paint before load (`upsc-chronicle-theme:<id>`, `upsc-chronicle-transparency:<id>`) |
| Last synced copy (merge base) | `src/lib/sync/base-store.ts` | IndexedDB, falling back to localStorage, then memory |
| Server copy | table `chronicle_state` (`user_id, data, version, updated_at, schema_version`) | One row per account, readable only by its owner (RLS) |
| Writes | RPC `chronicle_save(p_data, p_base_version, p_schema, p_device)` | Optimistic concurrency: a save based on an old version is refused, then merged and retried |
| Merge | `src/lib/sync/merge.ts` | Three-way merge against the base copy. A change made on only one device is kept; set-like lists keep both sides' additions; real clashes keep this device's value and report a conflict |
| Safety | `src/lib/sync/integrity.ts`, server `chronicle_destructive_summary` | Refuses saves that would wipe an account (empty or template copies), and decides how far a device's copy can be trusted when an account opens |
| One writer per browser | `src/lib/sync/coordinator.ts` | Web Locks elect one tab per account to talk to the cloud |
| Engine | `src/lib/sync/engine.ts` (858 lines) | Activation, pull, push, retry with backoff, conflicts, stop on account change, recovery |
| Transport | `src/lib/sync/supabase-transport.ts` | Every call first checks that the signed-in user is still the account being synced |
| Attachments | Supabase Storage, `lib/files.ts` | Stored once, linked by reference, private per account |

Sync behaviour has end-to-end coverage: two devices editing at once, a wiped browser, an unreachable cloud, empty-backup restores and account isolation (student scenarios 2–7 and 16–21).

## 2. How the native app joins it

The native app runs **the same store and the same sync engine**, with platform pieces swapped in. It adds no native algorithms, no second backend and no last-write-wins. Built on 2026-12-01 (05C step 5); the right-hand column says where each piece is.

| Part | Web | Native | Where |
| --- | --- | --- | --- |
| Store and actions | `store.ts` | The same module, unchanged. Its only platform effect, painting the theme on `<html>`, is already guarded and does nothing natively; the native theme reads the store | `src/lib/store.ts` |
| Device storage | localStorage, through `lib/account/scope.ts` | One SQLCipher database for the device, put in place as scope's storage backend before anything reads it. Each account's keys are scoped by the shared scope exactly as on the web, so isolation is the same code | `apps/mobile/src/platform/encryptedStore.ts`, `storage.native.ts` |
| Database key | n/a | A random 256-bit raw key and the database's file name, in one secure item (`doordie.local-database`, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`): Keychain on iOS, Keystore on Android | same |
| Merge base | IndexedDB | The same database: `base-store.ts` finds no IndexedDB and uses its storage fallback, unchanged | `src/lib/sync/base-store.ts` |
| Auth session | `localStorage['upsc-chronicle-auth']` | The same key, in the encrypted database. A session is larger than secure storage holds comfortably (about 2 KB), so only the database key is in secure storage | `apps/mobile/src/platform/supabase.ts` |
| Supabase client | `lib/supabase.ts` | The app's own client, with the same exports. Metro and Jest hand it to shared code that imports `@/lib/supabase`. Tokens refresh in the foreground only | `apps/mobile/src/platform/supabase.ts`, `metro.config.js`, `jest.resolver.js` |
| Signing in and out | `components/auth/auth-provider.tsx` | The same hook, moved to `src/lib/auth/controller.ts`; both apps' providers are a few lines around it | `src/lib/auth/controller.ts` |
| The session (loading, the hydration gate, sync, sign-out) | `components/account/account-session.tsx` | The same hook, moved to `src/lib/account/session-controller.ts`. Each platform passes its events: a browser's focus, visibility, `online` and `storage`; the phone's foreground | `src/lib/account/session-controller.ts` |
| One writer | Web Locks | One process: the coordinator finds no Web Locks and leads, as it does in a browser without them | `src/lib/sync/coordinator.ts` |
| Device label | random id in localStorage | The same id in the device storage, with `setDeviceKind`: "ios · app · 3f9a2c1d" | `src/lib/sync/device.ts` |
| Transport | `supabase-transport.ts` | The same file, unchanged | `src/lib/sync/supabase-transport.ts` |
| Secure random numbers | `crypto` | `crypto.getRandomValues` and `randomUUID` from expo-crypto, for shared code that uses them | `apps/mobile/src/platform/storage.native.ts` |

Two changes from the first design, and why:

- **One database for the device, not one per account.** The web keeps every account in one localStorage, separated by the shared scope's keys; the native app does the same in one encrypted database. One key per account would add nothing against someone who can run the app, and the scope's rules are what keep accounts apart on both platforms.
- **The session is in the encrypted database, not in secure storage itself**, because of secure storage's size limit. It is still encrypted at rest, by the key secure storage holds.

Rules the native app must follow:

1. **Account isolation.** Every key, file and table is scoped by account id, exactly as on the web. Signing out ends the local session at once, even offline, and removes that account's local data. Server-side revocation is queued and retried.
2. **Offline first.** Edits are written to the encrypted database before anything else, so they survive the app being killed. The engine pushes them when online.
3. **Cold start offline.** The last verified account can open its local copy without a network. An expired access token does not lock the user out of their own data. The PR #77 version did; fixing it is listed in the review.
4. **Key loss.** If the database key is missing, for example after a restore to a new phone, the unreadable copy is set aside. The account is then reloaded from the cloud, never overwritten blindly. Built: a new database is started under a new file name and the old file is left as it was. If secure storage can't be read at all (a phone not yet unlocked since it started), nothing on disk is touched and the app works in memory until the next start. Both are covered by `apps/mobile/src/platform/__tests__/encryptedStore.test.ts`.
5. **Theme.** The native app reads `themeMode` from the snapshot, through the same shared store as the web.
   - Light, Dark and Lavender display as themselves.
   - The four themes retired on 2026-12-01 (PR #88), legacy values and unknown values are read with the web's `legacyThemeMode`. Retired themes become Lavender, and the store writes the corrected value back, exactly as the web now does.
6. **Encryption claims.** Only what is in the SQLCipher database is encrypted at rest. Outside it, on 2026-12-01: the one secure-store item (the database's key and file name). The app caches no files and receives no notifications yet; when it does, this list grows.

## 3. Database changes needed for native

The native app needs device registration for push and a bedtime action that works from a notification. PR #77's migrations cannot be applied as they are:

- **Timestamp collisions.** `20261223120000_native_push.sql` and `20261224120000_native_bedtime.sql` share timestamps with main's `20261223120000_push_subscription_writes.sql` and `20261224120000_feedback_seen_scope.sql`. The Supabase CLI records migrations by timestamp, so one file of each pair would be skipped or fail.
- **Redefined web function.** The old bedtime migration replaces main's `chronicle_record_push_bedtime(text)`.
- **Plaintext tokens.** Old native action tokens are stored in plaintext; main's web actions store hashes only.
- **Token re-registration.** The old registration refuses the same account re-registering its token from a new installation id.
- **Unverified privilege.** It locks `auth.users` rows `FOR UPDATE`, which needs a privilege nobody has verified on hosted Supabase.

Plan (05F; **no SQL runs anywhere but the local PGlite harness without authorisation**):

| New migration (names provisional) | Content |
| --- | --- |
| `20261226120000_native_push_devices.sql` | Native device table and register/revoke RPCs as in PR #77, with fixes:<br>- a same-account token move<br>- an advisory lock instead of `auth.users FOR UPDATE`<br>- a 10-device cap and a ban check<br>- no browser table privileges |
| `20261227120000_native_bedtime_actions.sql` | Native bedtime actions storing **token hashes**, with expiry, single use and the owner's session required. A shared private writer is added beside the web function, which stays unchanged |

Both migrations are additive and dated after the newest migration on main (`20261224120000`). Each comes with a SQL test registered in `scripts/test-db.mjs`, ported from PR #77's `native_push.sql` and `native_bedtime.sql` and extended for the fixes.

Sending native pushes is a new channel inside the existing `runDispatch` (`src/lib/push-dispatch-run.ts`). It keeps main's batching, time budget and endpoint validation for web push, and sends to Expo's push service in batches of up to 100 within the same budget. PR #77's dispatch diff is not reused.

## 4. Verification plan

- **Shared store factory.** After the refactor, the web must still pass `npm test`, `npm run test:db`, both e2e suites and the build, before any native code depends on it.
- **Contract tests.** The same fixture snapshot, through the same functions, must give identical results on web and native. Covered: habit derivation, goal progress, revision scheduling, health summaries, theme normalisation and navigation metadata.
- **Cross-platform journeys** (05F, on devices):
  - a native edit appears on the web, and a web edit appears on native
  - concurrent edits merge
  - offline writes survive termination
  - account switching keeps data apart
  - sign-out and account deletion are safe

## 5. Status

| Item | Status |
| --- | --- |
| Current architecture documented | Done |
| Native storage | Built (2026-12-01): the encrypted device database, key loss and locked secure storage, tested in Jest with an SQLite stand-in that refuses the wrong key. Not yet run on a device |
| Shared store factory | Not needed: the store runs unchanged, and its storage is put in place through `lib/account/scope.ts` |
| Signing in, the session and sync | Built on the web's own code, moved to `src/lib`. The web's 24 e2e scenarios pass after the move |
| Native accounts end to end | `scripts/mobile-parity/native-accounts.e2e.mjs`, in the app's browser preview against the mock Supabase, with the web app as the other device: sign-in, a day saved on the phone reaching the cloud and the web, a web change reaching the open app, sign-out removing the account, and opening offline from the phone's copy. 5 of 5 pass. The preview uses the browser's storage, so the encrypted database itself still needs a device |
| Native migrations | Designed, not written |
| Native push channel | Designed at outline level, not implemented |
| Cross-platform journeys on devices | Not started (needs devices) |
| Android backups | Secure storage is already left out: `expo-secure-store`'s config plugin writes the backup rules (`configureAndroidBackup`, on by default). The encrypted database is not left out, but a restored copy can't be opened without its key, which stays behind, so the app starts a new database beside it (the key-loss path). Leaving the database out too is a 05F change, checked on a device |
| Still to check on devices (05F) | The backup rules on a real backup and restore; what Android's secure storage does when its Keystore key is gone; the database's speed with a large account |
