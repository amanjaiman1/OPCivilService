# Concurrency and replay safety

| Risk | Guard | Reason code |
|---|---|---|
| Two tabs execute at once | one execution per account: `ExecutionLock` (Web Locks in the browser, `browser/locks.ts`; `MemoryExecutionLock` elsewhere), passed in by the host | `execution_locked` |
| An old approval used late | approvals expire 15 min after the proposal's `reference.now`, with 2 min skew allowed (`ECHO_LIMITS.approvalTtlMs`, `approvalSkewMs`) | `approval_expired` |
| An approval edited or reused for another result | the approval hashes the proposals it covers (ids, keys, actions, params, preconditions, dependencies) | `approval_mismatch` |
| Account switched mid-way | scope and generation checked at propose, approve and every write | `account_changed` |
| The record changed since the proposal | preconditions: each proposal carries the fingerprint of the record it reads; a different fingerprint stops it | `stale_precondition` |
| The same change twice | idempotency keys and receipts (DURABLE_IDEMPOTENCY.md) | `already_applied` |
| A write stamped with the wrong day | writers that stamp the device's day run only when the request's day is the device's day | `device_day_differs` |
| Echo switched off mid-flow | `echo_disabled` by default; the kill switch is checked at propose, approve and execute | `echo_disabled`, `kill_switch_engaged` |
| Another device changed the cloud copy | read-back from the cloud after the push; a difference is `conflicted`, never "verified" | `concurrent_change` |

Each case has a unit test, mostly in `tests/echo-phase03-safety.test.ts`
(expiry, the lock, device day, restores, tampering, the lifecycle) and
`tests/echo-phase03-runtime.test.ts` (switches, account switches).
Execution is not atomic across write groups (`atomic: false`): each group
reports its own outcome, and later groups that depend on a failed one
stop.
