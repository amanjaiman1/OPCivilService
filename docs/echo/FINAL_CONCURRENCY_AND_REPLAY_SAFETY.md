# Final concurrency and replay safety

What is guaranteed, where, and what is not. Earlier detail: [CONCURRENCY_AND_REPLAY_SAFETY.md](CONCURRENCY_AND_REPLAY_SAFETY.md), [DURABLE_IDEMPOTENCY.md](DURABLE_IDEMPOTENCY.md), and Focus's [CONCURRENCY_AND_IDEMPOTENCY.md](../focus/CONCURRENCY_AND_IDEMPOTENCY.md).

## Echo: guaranteed on one device

| Risk | Guard | Tested |
|---|---|---|
| The same approved change applied twice (double click, resubmission, reload) | Idempotency key per change (account, request id, change content); an in-memory ledger for the page and receipts in `profile.echo.receipts` (written in the same `batchAccountWrites` as the change; kept 7 days, at most 200, 117 bytes each) | Unit (`echo-phase03-execution`, `echo-phase03-safety`); browser: the journey scenario repeats the request and nothing changes twice |
| Two tabs executing at once | One execution per account through Web Locks (`browser/locks.ts`) | Unit |
| An old approval used late | Approvals expire 15 minutes after the proposal (2 minutes' clock skew allowed) | Unit; browser ("an approval lasts fifteen minutes") |
| An approval reused for different proposals | The approval's digest covers ids, keys, actions, parameters, preconditions and dependencies | Unit (`echo-security`) |
| The record changed since it was shown | Each proposal carries the fingerprint of what it read; a different fingerprint stops it (`stale_precondition`) | Unit |
| The account changed mid-way | Scope and generation re-checked at propose, approve and every write | Unit |
| A write stamped with the wrong day | Writers that stamp "today" run only when the request's day is the device's day | Unit |
| A retried network push | Sync sends the account's state (absolute values) with a version check (`chronicle_save` against a base version), never an operation, so a retry can't add twice | Focus test 8 in `tests/focus-integrity.test.ts` (the answer lost, the retry merges, the cloud holds one credit) exercises the same sync path |

Execution is not atomic across write groups: each group reports its own outcome, and later groups that depend on a failed one stop.

## Echo: not guaranteed

**No exactly-once guarantee across devices, and none is claimed.** There is no server-side owner of a receipt. What that means in practice:

- An approval can't move between devices (it lives in the tab's memory), so one request can't be executed on two devices. A person saying the same thing on two devices makes two requests, which is intended ("one more litre" twice is two litres).
- **Two devices offline that each add to the same field lose one addition when they sync.** The app's merge works on state, field by field (`merge3` in `src/lib/sync/merge.ts`). Probed on the final tree by calling `merge3(base, deviceA, deviceB)` on a life-log day (`waterLiters`) and a journal day (`blocks: [{ subjectId, hours }]`, `totalHours`):

  | Base | Device A | Device B | Merged | Reported |
  |---|---|---|---|---|
  | water 1.5 | 2.5 (+1) | 2.5 (+1) | 2.5 | nothing |
  | Polity 3 h | 4 h (+1) | 4 h (+1) | 4 h | nothing |
  | Polity 3 h | 4 h (+1) | 3.5 h (+0.5) | 4 h | a conflict on the day's hours |

  This is how the app already treats two manual edits; Echo didn't introduce it. Focus doesn't have the problem for credits: `withBothFocusCredits` adds back the other side's credited minutes by their markers (Focus test 10b). Echo has no such rule. (`ISSUE_REGISTER.md` #20.)
- Restoring an older backup removes later changes together with their receipts. That is consistent (the change is gone), but on a fresh page an approval that still existed could apply again. No host keeps approvals across page loads, and approvals expire after 15 minutes.

## Focus

A session's minutes enter the journal at most once **per merged account history**: the credit marker lives in the same journal record as the minutes, Web Locks serialise tabs, and the merge keeps one marker for one session credited on two devices. Two devices can run sessions at the same time (not coordinated); an overlap of a minute or more needs an explicit tick at credit time. Not server-enforced. Verified in the browser on one device (Focus suite 15/15; Echo journey: Focus credited once).

## What real-account execution would need first

1. **Server-authoritative receipts**: a table or function that records each idempotency key with the account, checked and written in the same transaction as the change (a database migration, not prepared in this phase).
2. **Operation-aware merging for incremental changes**: either increments applied on the server against the current value, or a merge rule like Focus's that keeps both devices' additions by their receipt ids.
3. **A runtime kill switch** (`EMERGENCY_DISABLEMENT.md`).

Until then: Echo executes only in the demo (`productionExecution: false`), and cross-device integrity for Echo on real accounts is **NO-GO**.
