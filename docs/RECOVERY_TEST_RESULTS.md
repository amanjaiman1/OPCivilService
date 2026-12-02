# Recovery Center: test results

Results for branch `feat/data-guardian-recovery-center`, run on 2 December
2026 (UTC) in a local sandbox. Every backup, plan, report and account in
these tests is synthetic. No production system, Google Drive folder or real
key was used.

## Summary

| Check | Command | Result |
| --- | --- | --- |
| Unit tests | `npm test` | **473 passed, 0 failed** (445 before this branch) |
| Database, PGlite | `npm run test:db` | Schema + 22 migrations applied twice; **11 of 11** check files passed, including `data_guardian.sql` |
| Database, PostgreSQL 17.12 | The same files on a scratch PostgreSQL 17.12 server (sandbox script, not in the repository) | Same result: migrations twice, 11 of 11 check files |
| Types | `npx tsc --noEmit -p .` | No errors |
| Lint | `npm run lint` | No errors |
| Class check | `npm run check:classes` | No off-scale opacity utilities in 423 files |
| Production build | `npm run build` | Compiled; all nine `/admin/data-guardian/*` pages and `/api/data-guardian/report` built |
| SEO audit | `npm run seo:audit:local` | 0 failures, 0 warnings |
| Admin browser suite | `npm run test:e2e:admin` | **37 of 37** scenarios (29 existing, 8 new Data Guardian scenarios) |
| Data Guardian only | `npm run test:e2e:admin -- --no-build --data-guardian-only` | **8 of 8** |
| Accounts browser suite | `npm run test:e2e` | **24 of 24** (Restore from file changed, so this suite was rerun) |

## New unit tests

`tests/data-guardian.test.ts` (20 tests): file naming; manifest checks
(format, version, file binding, post-quantum, hashes); the age header
parser on a real age 1.4.0 post-quantum header (`tests/fixtures/age-pq-header.b64`);
corrupted, truncated and swapped encrypted files; signatures (trusted key
only, one changed byte, malformed); server config (recovery off by default,
the two keys must differ); source labels; status report checks and the
endpoint (signed, forged, replayed, unconfigured); recovery file splitting
with large numbers kept exact; unsigned, malformed and expired plans; access
by role; the import route; prepare needing the offline recovery key;
execute and rollback gates (switch, fresh sign-in, typed UUID); failures
recorded without content; the Mass recovery switch and its
missing-snapshots-only rule; copyable commands built only from validated
ids; the migration's grants; and `APP_SNAPSHOT_SCHEMA` equal to the store's
`STORE_VERSION`. The report rate limit (60 a minute) has no test.

`tests/backup-file.test.ts` (5 tests): Restore from file accepts this
account's export, older exports, device copies and pre-account data, and
**a full export with every snapshot key in its real shape**; refuses
another account's file, Data Guardian files without an account, newer
schemas, damaged shapes, malformed JSON and oversized files.

`tests/sync-engine.test.ts` (3 new `RECOVERY` tests): after a server-side
recovery, an offline device with unsynced work keeps its work and can't undo
the recovery; a stale device without edits adopts it and writes nothing; two
devices with pending edits both reconnect without losing anything.

Changed: `admin-api.test.ts` (the 13 Data Guardian routes in the route map),
`platform-roles.test.ts` (`recovery.manage` Super Admin only),
`admin-refresh.test.ts` (the `data-guardian` resource).

## Database checks (`supabase/tests/data_guardian.sql`)

Run on PGlite and on PostgreSQL 17.12. Covers: grants (a browser role gets
`insufficient_privilege` on every function); Super Admin only; import
idempotency and refusal of a different manifest for the same id; status
reports and duplicates; every health state and its ordering
(`recovery_required` first); account lookup by UUID and email; the
inventory; prepare's refusals (reason, plan reuse, unknown backup, hash
mismatch, newer schema, missing identity, wrong operation); execute with the
pre-restore copy, the version bump, the read-back, the `restored` sync event
and large-number precision; a forced copy failure that changes nothing;
invalidation when the account changes after the preview; expiry; rollback;
missing-snapshot restore leaving healthy accounts untouched; and emergency
Super Admin scenarios A and B.

## Browser scenarios (`tests/e2e/admin.e2e.mjs`)

Against the local mock Supabase (migrations applied to an in-memory
Postgres), the production build, and Chromium. The app server gets
Ed25519 keys made for the run and `DATA_GUARDIAN_RECOVERY_ENABLED=true`
(mass recovery stays off).

| Scenario | What it proves |
| --- | --- |
| DG1 | Roles: only Super Admin holds `recovery.manage`. The overview reports both keys by fingerprint, recovery on, mass off. An Admin, a Moderator and a student get 403 on nine routes; no session gets 401; a cross-site PATCH gets 403; the Data API refuses the functions and tables even with a Super Admin's token |
| DG2 | A signed success report is recorded; its replay answers `duplicate`; another key's report 401; a 20-minute-old report 400; a synthetic backup 400. The history lists the real backup only; the copyable verify command is exact. Health moves `verification_pending` → `failed` after a failure report |
| DG3 | Import: two files → "1 of 3 files still missing", Verify disabled; a corrupted encrypted file is refused in the browser with nothing sent; a package signed by another key is refused by the server; the real package → "Encrypted package verified … No student data was decrypted or restored"; the request carried the measured SHA-256, never the file; a second import says "Already in the history". Decryption and drill reports complete the ladder and health becomes `healthy` |
| DG4 | All nine sections render on a 1440 px laptop and a 390 px phone without errors or sideways overflow; the overview names the imported backup; Emergency recovery shows the bootstrap SQL; Backup history opens a backup's details |
| DG5 | Account recovery: tampered, wrong-key, other-account, unknown-identity (409 `identity_missing`) and unknown-backup files refused. In the browser: find by email, choose the backup, see the exact `dg recover … --account` command, a file for another account refused before sending, preview showing "Journal entries 6 → 9 (+3)" with no journal text on screen and no write. Approval disabled until the password is confirmed and the full UUID typed. Then "Recovered and read back", "Identical". The database has exactly the backup's snapshot at version + 1, a pre-restore copy with the 6 old entries, one `restored` event, planned and executed audit entries, and no journal text in any recovery row or audit metadata. The plan can't be reused (409); executing again answers `already_executed`. Rollback from Recovery audit with a fresh password returns the 6 entries and is audited |
| DG6 | Deleting a snapshot makes health `recovery_required`; the overview says so; Mass recovery's scan lists the account; a `replace` file is skipped automatically; the dry run previews "5 journal entries would return" and writes nothing; no execute button while mass is off; a batch execute answers 409 `mass_recovery_disabled`; a stale sign-in answers 401 `reauthenticate`; a single-account execute with a fresh sign-in restores the 5 entries |
| DG7 | An Admin and a Moderator opening `/admin/data-guardian/account` see "Data Guardian isn't part of your role", have no menu item, and their browsers make no Data Guardian request |
| DG8 | Restore from file: another account's Data Guardian file is refused ("belongs to a different account"), a newer-schema file is refused, the account's version unchanged; the student's own export restores, "Restored and confirmed in the cloud (version N)" appears only after the cloud has it, and a `before_restore_file` safety copy is in the browser |

### Defects these tests found, fixed on this branch

1. **The new Restore from file checks refused the app's own full export.**
   The shape check added earlier on this branch (commit `466fedf`, never on
   `main`) expected `accomplished` to hold records (it holds dates) and
   `selection` to be an object (it is a list), so every complete "Download
   my data" file would have been refused. Fixed in `src/lib/backup-file.ts`,
   with a unit test built from the store's own snapshot that fails on the
   earlier code.
2. The confirm button briefly said "Replace my data" for files with fewer
   records; restored to "Restore backup", which the accounts suite expects.

### Screenshots

In `admin-e2e-shots/` next to the repository after a run (not committed):
`dg-desktop-*.png` and `dg-phone-*.png` (each section), `dg-import-refused.png`,
`dg-import-verified.png`, `dg-history-details.png`, `dg-account-preview.png`,
`dg-account-approve.png`, `dg-account-recovered.png`,
`dg-audit-rolled-back.png`, `dg-overview-recovery-required.png`,
`dg-mass-dry-run.png`, `dg-no-access-admin.png`, `dg-no-access-moderator.png`,
`dg-student-restore-refused.png`, `dg-student-restore-confirmed.png`.

## Production status (checked, not changed)

From the Data Guardian repository's Actions history, read through the GitHub
API on 2 December 2026 at 03:42 UTC:

| Run | Trigger | Result |
| --- | --- | --- |
| 46791752018 | Manual (owner) | Failed: `password authentication failed for user "data_guardian_reader"` |
| 46792478191 | Manual (owner) | **Succeeded**: 63 accounts, backup `20261202T020621953Z-a15782`, 71,143 bytes encrypted, uploaded and checked against Drive's own SHA-256; `verify` without decryption passed |

- **Scheduled backups: not verified.** The workflow's schedule
  (`47 21 * * *`, 21:47 UTC) runs the job only if the repository variable
  `DG_SCHEDULED_BACKUPS_ENABLED` is `true`. Repository variables aren't
  readable with the available token (403), and no scheduled run exists yet:
  the workflow reached `main` after the last 21:47 UTC slot, so the first
  possible one is 2 December 2026, 21:47 UTC.
- **Decryption of a production backup: not verified here.** It needs the
  owner's identity, on the Mac.
- **This branch is not deployed and its migration has not been run in
  production.**

## Not tested

| Gap | Why | Covered instead by |
| --- | --- | --- |
| A real backup package from Drive in the Admin Center | No production access from the sandbox | Synthetic packages with a real age 1.4.0 post-quantum header and Data Guardian's exact manifest layout |
| A file from `dg recover --plan` | Data Guardian 0.3 doesn't exist yet | Files built to the contract in [DATA_GUARDIAN_ARCHITECTURE.md](DATA_GUARDIAN_ARCHITECTURE.md); prompt 1 adds a cross-repository contract test |
| Status reports from the worker | Not built in Data Guardian yet | Signed synthetic reports |
| Vercel's 4.5 MB request limit, multiple server instances | Local `next start` only | The 4.4 MB limit is enforced in the app |
| Supabase's real Data API and Auth | The mock reproduces PostgREST, roles and JWT `amr` | Real PostgreSQL 17.12 for the SQL |
| Safari and Firefox | Chromium only | — |
