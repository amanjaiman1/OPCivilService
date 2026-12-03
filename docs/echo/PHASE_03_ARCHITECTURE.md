# Project Echo — Phase 03 architecture

Phase 03 turns Echo from a few Phase 01 fields into account-aware
distribution across every DoOrDie module, still behind switches that are
off (`ECHO_CONFIG.enabled = false`, `productionExecution = false`,
`ECHO_PHASE = 3`). Nothing in the app imports Echo
(`tests/echo-isolation.test.ts`), so nothing here ships to users.

## The path of one request

```
text (typed or transcribed)
  → language agent      segment into clauses; captures keep dictated words as said
  → intent agent        command or report, per clause; security flags refuse the whole request
  → context agent       the account's records, aliases and receipts (snapshotFromStore)
  → entity agent        names → record ids (exact, alias, token; near names never swapped)
  → mapping agent       clause → field changes (modules/map.ts, fold.ts)
  → reconciliation      against the records as they'd be after earlier changes (VirtualState)
  → validation          state per proposal: valid, needs_info, ambiguous, duplicate, noop, …
  → confirmation        buildConfirmation: what a screen shows; the person says yes
  → distribution agent  trusted store actions only, one batch per write group, receipts in the same batch
  → verification agent  read back from the store and the cloud; lifecycle to content_verified
```

## What is new in Phase 03

| Part | Where | What it does |
|---|---|---|
| Module handlers | `src/lib/echo/modules/` | 25 module actions (syllabus, planning, habits, records, reflections, aliases) behind one `ModuleHandler` contract: `reconcile`, `apply`, `holds` |
| Registry v3 | `src/lib/echo/registry/` | a final status for each of 128 fields (see TRUSTED_ACTION_REGISTRY.md) |
| Durable receipts | `src/lib/echo-account.ts`, `profile.echo.receipts` | a change applies once, across devices and reloads (DURABLE_IDEMPOTENCY.md) |
| Approval expiry | `ECHO_LIMITS.approvalTtlMs` | 15 minutes from the proposal, 2 minutes' clock skew allowed |
| One execution at a time | `orchestrator/lock.ts`, `browser/locks.ts` | per account (CONCURRENCY_AND_REPLAY_SAFETY.md) |
| Lifecycle | `agents/verification-agent.ts` | `pending_sync`, `cloud_synchronized`, `conflicted` added (CLOUD_VERIFICATION.md) |
| Confirmation contract | `confirmation/index.ts` | `ConfirmationContract`: items, groups by module, notices, unresolved, approvable order, expiry |
| Account runtime | `runtime/index.ts` | `EchoAccountRuntime` over an injected `EchoHost`: the seam for Phase 04 |
| Personalisation | `profile.echo.aliases` | the person's own names for records (ACCOUNT_PERSONALIZATION.md) |

## Boundaries kept

- Echo imports the store, sync, account and Supabase modules as types
  only. The host passes in the session, store port, `batchAccountWrites`,
  flush, cloud read, clock, lock and switches.
- Echo calls no `Date.now()` or `new Date()` and fetches nothing except
  model files (`browser/model-store.ts`).
- No new table, no SQL, no new snapshot key: Echo's data rides inside
  `profile` (`STORE_VERSION` and Data Guardian's `APP_SNAPSHOT_SCHEMA`
  stay 20).
- No Focus Mode, no Dock or public microphone UI. The only UI is the
  developer lab (`lab/echo-lab`, served on localhost, never deployed).
