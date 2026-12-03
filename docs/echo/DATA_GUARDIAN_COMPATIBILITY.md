# Data Guardian compatibility

Echo's account data is `profile.echo`, inside `profile`, which is already
in every snapshot. So:

- `STORE_VERSION` stays 20 and Data Guardian's `APP_SNAPSHOT_SCHEMA` stays
  20. No migration, no new snapshot key.
- Backups, exports and restores carry aliases and receipts with the
  profile. A restore brings back the receipts of the changes it brings
  back.
- Restoring an older backup removes later changes together with their
  receipts. That is consistent: the change is gone, so it is no longer
  "applied".
- Data Guardian's checks and e2e scenarios pass unchanged: `npm run
  test:db` (data guardian checks) and `npm run test:e2e:admin` (DG1–DG8,
  37/37 scenarios).

One edge, tested in `tests/echo-phase03-safety.test.ts` ("a restore
from an older backup…"): after a restore, the same page's in-memory ledger
still stops a replay, and the approval expires after 15 minutes. On a
**fresh page within those 15 minutes**, if the approval object still
existed, the restored account has no receipt and the change could apply
again. No host keeps approvals across page loads today. Phase 04 must keep
it that way, or store approvals with the receipts.
