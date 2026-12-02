# Durable idempotency

A change applies once: on this device, after a reload, and on another
device that syncs the same account.

## Keys

`idempotencyKeyOf` hashes the account, the request id, the change key and
the change's content (field, target, mode, value, date, action, a digest of
any text). The same change from the same request has the same key in any
later batch. A new request id is a new request: "one more litre" said
twice is two litres, on purpose.

## Two ledgers

| Ledger | Where | Lifetime |
|---|---|---|
| in-memory | the orchestrator (`ledger`) | the page |
| receipts | `profile.echo.receipts` (`EchoReceipt { id, at, r, f }`) | synced with the account; 7 days, at most 200 |

A receipt holds the key (`id`), when it applied (`at`), the record key it
wrote (`r`) and that record's fingerprint after the write (`f`). It is
written by `recordEchoReceipts` inside the same `batchAccountWrites` as the
change, so storage and the cloud get the change and its receipt together
or neither.

## On replay

- At propose time, a valid proposal whose key is in either ledger becomes
  `noop` with reason `already_applied`, and approval has nothing to approve.
- At execute time, the distribution agent checks again: a receipt with the
  same key moves the action to `already_applied`. If the record has
  changed since (its fingerprint no longer matches `f`) and the handler's
  `holds` check no longer finds the change, it is still not re-applied:
  `already_applied` with `receipt_unresolved`, for the person to look at.

Tested in `tests/echo-phase03-execution.test.ts` ("an applied change never
applies twice: not on a resubmission, not after a reload, not on another
device"), `tests/echo-phase03-safety.test.ts` (changed records, restores,
retention) and in
the browser ("Run the same request again" in the lab: every item stays
non-valid and the account doesn't change).
