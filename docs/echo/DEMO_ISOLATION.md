# Echo in the demo: isolation (Phase 05)

Echo executes only against the interactive demo's sample account, held in memory. `src/components/echo/demo-host.ts` is the only `EchoHost` the app creates.

## Identity

Echo's id for the demo account is `echo-synthetic:demo`. Execution accepts only ids with the synthetic prefix (`isSyntheticAccount`); real ids are Supabase UUIDs or `local` and can never take it.

## Checked before every step, not once

`isolationBreach(mode)` returns the first of these that fails, or `null`:

| Code | Meaning |
|---|---|
| `echo_off_in_this_build` | The build's rollout isn't `demo` |
| `not_the_demo` | The app shell isn't in demo mode |
| `demo_flag_gone` | This tab isn't in the demo (`isDemo()`) |
| `an_account_is_active` | An account is active in this tab's storage scope |

The host's `session.accountId()` returns `null` and `switches.killed()` returns `true` on any breach, so every later proposal, approval and execution is refused.

## No persistence, no cloud

- No account is active in the demo, so the store drops every write it would persist (`lib/account/scope.ts`). The e2e suite checks `localStorage` is unchanged after a save.
- The host has no `flush` and no `readRemote`. The Verification Agent therefore reports `remote: "not_available"`, and the workspace shows **Recorded in demo**, never "Synced" or "Verified in your account".
- The demo is blocked from the platform API (`assertNotDemo`). The e2e suite records every request: none reaches the (mock) cloud, none leaves localhost, and none is a write.

## Health readings

The host's snapshot strips `lifeLog` unless the person allowed health readings for this sitting. The diary's contents never reach Echo: `snapshotFromStore` has no place for them.

## Time zone

The reference zone is the device's, not the profile's, because the sample and the store's writers count days by the device clock. Using the profile's zone made Echo refuse writes around midnight (`device_day_differs`).

## Tests

`tests/echo-phase05.test.ts` covers each breach, the synthetic id, the missing cloud hooks, the health filter, and the mandatory sentence applied and read back through this host. `tests/echo-isolation.test.ts` proves by source that only Echo's components import the engine and that the rest of the app reaches Echo only through its provider.
