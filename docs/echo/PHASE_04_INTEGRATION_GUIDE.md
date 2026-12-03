# Phase 04 integration guide

Phase 03 leaves one seam for the app: `EchoAccountRuntime`
(`src/lib/echo/runtime/index.ts`) over an `EchoHost` the app builds. Echo
still imports the app only as types, so the host is where the app's pieces
go in.

## The host

| `EchoHost` member | From the app |
|---|---|
| `session` | the account scope: `accountId()` and `generation()`, bumped on every switch |
| `store` | `useChronicle` as the store port (Echo calls only registry-listed store actions) |
| `snapshot()` | `snapshotFromStore(useChronicle.getState(), accountId)` |
| `batchWrites` | `batchAccountWrites` from `src/lib/account/scope.ts` |
| `flush` | the sync engine's push, resolving true when the cloud confirmed |
| `readRemote` | the cloud's copy of the account row |
| `clock` | `now()` and `deviceDay()` from the device: the only clock Echo sees |
| `preferences()` | the profile's time zone, week start and time format |
| `lock` | `browser/locks.ts` (Web Locks), so two tabs never execute together |
| `switches` | `enabled()` from a flag the app controls; `killed()` from a remote kill switch, checked at every step |

## The flow a UI must follow

1. `propose({ requestId, text, permissions, source })`. Use one request id
   per utterance or submission and keep it for answers and resubmissions.
2. `confirmation(result)` gives a `ConfirmationContract`. Show every item
   with its before and after values and where each value came from, plus
   the notices and what wasn't recorded. Offer the options for
   `needs_info` and `ambiguous` items.
3. An answer is a `Clarification`. Propose again with the same request id
   and the answers.
4. `approve(result, contract.approvable)` only after an explicit yes, in
   the contract's order. Approvals expire 15 minutes after the proposal.
5. `execute(result, approval)` gives an `ExecutionReport`. Show each
   action's state: `content_verified`, `pending_sync`, `conflicted`.
6. Never keep approvals across page loads (DATA_GUARDIAN_COMPATIBILITY.md).

## Before turning anything on

- Permissions: ask for health and diary separately. Echo refuses those
  clauses without them.
- Speech: offer English by voice with Whisper base. Keep Hindi and
  Hinglish voice off (MULTILINGUAL_ACCURACY_REPORT.md). Typed input can
  cover all three.
- Rollout: keep `productionExecution` false until a gated trial on real
  accounts is approved. Start with the kill switch wired and tested.
- Tests to keep green: the unit suite, `echo:bench`, the lab e2e, and the
  app's e2e suites (accounts, dock, admin, theme, popups). A Phase 04 UI
  needs its own e2e for the microphone's lifecycle on the real pages.

## Out of scope until decided

- Focus Mode, a Dock entry and a public microphone UI.
- Server-side anything: Echo stays on the device.
