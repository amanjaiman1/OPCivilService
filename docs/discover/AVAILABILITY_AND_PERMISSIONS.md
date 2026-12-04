# Availability and permissions

A merged feature isn't necessarily on for everyone. Discover never decides that for itself: `src/lib/discover/availability.ts` reads the answers the app already uses and only ever says less than they do. It is pure, so every combination is tested without a browser (`tests/discover-availability.test.ts`, 15 tests).

## What decides availability today

| Layer | Where | Values | Who changes it |
| --- | --- | --- | --- |
| Account mode | `lib/account/session.ts` | `cloud` (signed in), `local` (this device only), `demo` (the sample account, in memory) | The person |
| Product features | `lib/features.ts` | One provider that grants every feature to every account today; a role is never an entitlement | Code (a future provider) |
| Echo build switch | `NEXT_PUBLIC_ECHO_MODE`, `components/echo/availability.ts` | `on`: demo and signed-in accounts allowed by their controls. `demo`: the demo only (default for previews and local builds). `off`: nowhere (production default). Unknown values mean off | A deployment |
| Echo voice build switch | `NEXT_PUBLIC_ECHO_VOICE` | `en` or off. No value turns on Hindi or Hinglish speech | A deployment |
| Focus build switch | `NEXT_PUBLIC_FOCUS_MODE`, `lib/focus/availability.ts` | `on`, `demo` (demo and local-only accounts), `off`. Unknown values mean off | A deployment |
| Runtime controls | `platform_my_features()` via `lib/runtime-features.ts` | `focus_enabled`; `echo_audience` (off, staff, everyone); `echo_typed`; `echo_voice`; `echo_execution`. All off by default | A Super Admin, in Admin Center → Platform settings, without a deployment |
| Device | Echo's own capability report (`lib/echo/browser/capabilities.ts`, which asks for nothing) | WebAssembly SIMD, WebGPU, storage | The device |
| Admin Center roles | `lib/platform/roles.ts` and SQL `platform_role_permissions` | `super_admin`, `admin`, `moderator`, with permissions | Super Admin (roles), SQL Editor (Super Admin itself) |

The server enforces Echo's saving and inputs on its own (`echo_commit` refuses when they're off). The other controls are the client's gate and say so. A client-side check is never authorization: the Admin API and the database check again.

## The resolver

`resolveAvailability(requirement, context)` takes:

- **A requirement**, from an inventory entry or an action:
  - `feature` (a `FeatureKey`);
  - `background` (works on its own);
  - `public` (the website);
  - `echo` (`workspace`, `typed` or `voice`);
  - `focus`;
  - `permission`;
  - `unreleased`;
  - `archived`.
- **A context**, which Phase 02's provider builds from existing hooks:
  - the viewer (`student`, `demo` or `public`), the mode and the account id;
  - the access provider's answer (`useFeatureAccess()`);
  - the runtime controls as `useRuntimeFeatures()` gives them (features, `known`, `server`);
  - the build answers: `echoAvailable(mode)`, `echoAvailable("cloud")`, `echoVoiceOffered() && echoRuntimeBase() !== ""`, `focusAvailable(mode)`, `focusAvailable("cloud")`;
  - the device's voice support (`unknown`, `supported` or `unsupported`);
  - the viewer's server-reported permissions.

It returns one of these states:

| State | Meaning | What a page says |
| --- | --- | --- |
| `available` | This viewer can use it now. `actionable: false` for a safeguard with nothing to open; `deviceCheck` when the device must be checked first | "Available to you", "Working for you", "Depends on your device" |
| `demo` | The viewer is in the demo and can try it there; nothing is kept | "Try it in the demo" |
| `eligible-accounts` | Not for this viewer as they are: `sign-in` (public visitor), `online-account` (Echo on a local-only account), `eligibility` (on for some accounts only, or the access provider withholds it) | "With a free account", "Needs an online account", "Rolling out" |
| `role-restricted` | Needs an Admin Center permission | "For the DoOrDie team" |
| `admin-disabled` | The team has it switched off for this account | "Not on for your account yet" |
| `device-unsupported` | This device can't run it | "Not on this device" |
| `unreleased` | Implemented but not offered here: a build switch, or kept off | "Coming later" |
| `archived` | Retired or replaced | "Retired" |
| `pending` | The server hasn't answered yet; nothing gated is offered | "Checking" |

`offersAction()` is true only for `available` and actionable, or `demo`: a "Use it yourself" button appears only where the real feature opens. `isPlainlyAvailable()` excludes `deviceCheck`, so voice is never called available before the device is known. `describeAvailability()` gives the words, and a test checks they contain no absolute promise.

### Failing closed

- **A signed-in account before the runtime answer arrives:** Echo and Focus are `pending`. The provider fails closed the same way.
- **An unknown requirement kind:** `unreleased`.
- **Permissions:** never available to the demo or the public, and only with the exact permission in the server's answer. A missing list is no permission.
- **`closedContext()`:** offers nothing but `public` and `background`. A test checks every inventory entry against it.

## Echo

The resolver uses `components/echo/echo-provider.tsx`'s rule as written:

```
built   = account && echoAvailable(mode) && access.has("echo")
typed   = mode !== "cloud" || runtime.echo.typed
voice   = echoVoiceOffered() && (mode !== "cloud" || runtime.echo.voice)
allowed = mode !== "cloud" || (known && runtime.echo.workspace && (typed || voice))
```

It adds only the device check for voice. `tests/discover-availability.test.ts` compares the two over every combination: 3 modes × 3 rollouts × voice built or not × known or not × 8 runtime combinations, 360 cases. In each, the resolver says usable exactly when the provider would, for the workspace, typed entry and voice.

| Scenario | Workspace | Typed | Voice |
| --- | --- | --- | --- |
| Production defaults (`ECHO_MODE` off) | unreleased | unreleased | unreleased |
| Demo build, in the demo | demo | demo | demo only if the build has voice |
| Signed in, `echo_audience` off (or staff, and not staff) | admin-disabled | admin-disabled | admin-disabled |
| Typed only (`echo_typed` on, `echo_voice` off) | available | available | admin-disabled |
| `echo_voice` on, build without voice | available | as typed | unreleased |
| Voice on, device unknown | available | available | available with device check |
| Voice on, device unsupported | available | available | device-unsupported |
| Local-only account | eligible-accounts: online account | same | same |
| Public page | rolling out (only if the build offers Echo to accounts) | same | unreleased without a voice build |

Discover adds no path to Echo's saving, so `echo_execution` isn't part of its availability: whether a save is accepted stays with `echo_commit`. Hindi and Hinglish speech have no input to request; `echo-other-spoken-languages` is `unreleased` in every context. Typed Hindi, romanized Hindi and Hinglish are described as typed input. The health and diary permissions Echo asks for in Review stay Echo's; Discover never grants or skips them.

## Focus

The rule for a new session is `components/focus/focus-provider.tsx`'s:

```
available = account && focusAvailable(mode) && access.has("focus")
allowed   = mode !== "cloud" || (known && runtime.focus)
```

It is compared over every combination: 3 modes × 3 rollouts × known × on, 72 cases. When `focus_enabled` is off, Focus is admin-disabled for signed-in accounts. Without the build switch it is unreleased, and a local-only account follows the build. A demonstration never starts a real session (`DEMONSTRATION_ARCHITECTURE.md`).

## Data Guardian

| Part | Requirement | Shown to students |
| --- | --- | --- |
| Encrypted backups exist | `background` | Yes: `independent-backups` says the team can keep encrypted copies and arranges recoveries, without operational detail |
| Safer Restore from file | `feature: settings` | Yes: `restore-from-file-safeguards` |
| The recovery center: monitoring, imports, recovery execution | `permission: recovery.manage` (Super Admin only; execution switches off by default) | No. It is in the audit only, never listed for students, never public |

## Release Studio's permissions

`studio.ts` defines two permissions:
- **`releases.manage`**: preview drafts, review availability declarations, link a Popup Studio campaign, read aggregate progress.
- **`releases.publish`**: publish, archive, withdraw.

The proposed grants are Super Admin both, Admin `releases.manage` only, and Moderator neither.

Neither is in `roles.ts` yet. `tests/platform-permissions-sql.test.ts` compares `roles.ts` with SQL's `platform_role_permissions` for every role and setting, so adding one without the other would fail. Phase 03 adds both in one migration. Until then `canPublishReleases` and `canManageReleases` are false for every role (tested), so publishing fails closed. The demo can never publish, and ordinary students hold no Admin Center permission at all.

## Scenarios the tests cover

- the demo account;
- a registered student with everything on;
- a restricted student (the access provider withholds the diary, Echo and Focus);
- staff accounts, for each role;
- Echo disabled;
- typed-only Echo;
- English voice off, and not built;
- an unsupported device;
- Focus disabled, not built, and on a local-only account;
- the server not having answered;
- the public page, with production defaults and with a build that offers accounts;
- privileged administrative capabilities, never in the demo or on the public page.

## Phase 02: where the context comes from

`useDiscoverAvailability` (`components/discover/use-discover.ts`) builds the context from the account session, the access provider, the runtime controls, Focus's switch (`focusAvailable`) and Echo's, which the Echo provider reports through `useEchoOffer` (`components/layout/use-radial-actions.ts`), so nothing outside Echo imports Echo. `permissions` stays `null`: no student-facing page needs one, so staff-only features read as "For the DoOrDie team". "Use it yourself" offers a surface only when the app's own opener has it (`useRadialActions`), and says "Checking" while an answer is on its way.

