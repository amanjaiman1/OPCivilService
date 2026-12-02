# Recovery Center: security review

Scope: the Admin Center's Data Guardian section, its Admin API routes, the
status report endpoint, the `20261225120000_data_guardian.sql` migration,
and the hardened Restore from file. Design:
[DATA_GUARDIAN_ARCHITECTURE.md](DATA_GUARDIAN_ARCHITECTURE.md). Evidence:
[RECOVERY_TEST_RESULTS.md](RECOVERY_TEST_RESULTS.md).

## What is protected

1. Students' snapshots: against being overwritten, moved to another account,
   or exposed.
2. The trust chain: only real backups enter the history, and only the owner
   can authorise a write.
3. The owner's keys: the age identity and the recovery plan key never leave
   the Mac.

## Who could attack, and how

| Threat | Controls | Tested by | Residual risk |
| --- | --- | --- | --- |
| An Admin, Moderator or student opens Data Guardian | `recovery.manage` is Super Admin only, in TypeScript and SQL; no setting widens it. Menu hidden, page refuses without requests, routes 403, functions refuse | `platform-roles.test.ts`, `admin-api.test.ts`, `data_guardian.sql`, e2e DG1, DG7 | None found |
| A browser calls the database functions or tables directly | All `platform_dg_*` tables have RLS and no `anon`/`authenticated` grants; every function revoked from `public`, `anon`, `authenticated`, granted to `service_role` only | `data_guardian.sql` (`insufficient_privilege`), e2e DG1 (Data API refuses even a Super Admin's token) | None found |
| Forged backup metadata (fake history, fake "healthy") | Ed25519 over the exact manifest bytes, with a key from the server's own environment; manifest fingerprint must match; a different manifest for a recorded id is refused | Unit tests; e2e DG2, DG3 (another key's package and report refused) | Whoever holds the manifest private key (GitHub repository secret) can forge history and reports. It can't authorise a restore. The owner's decryption check on the Mac is the independent confirmation |
| Forged or altered restore | Separate offline recovery key; plan signature; snapshot SHA-256 checked in Node and again in SQL; plan bound to account, backup and manifest digest; single use; at most 7 days valid; preview expires in 15 minutes | Unit tests; `data_guardian.sql`; e2e DG5 (tampered, wrong key, reused plan, unknown backup) | If the Mac and its recovery key are compromised, so is restore authorisation. Keep FileVault on and the key file 0600 |
| A stolen Super Admin session | Execute and rollback need a password sign-in within 10 minutes (`amr`), the UUID typed again, the server switch on (off by default), and a signed plan the session can't make | Unit tests; e2e DG5, DG6 (stale token refused with `reauthenticate`) | A stolen session can read backup metadata and account metadata (snapshot sizes, counts), and import real packages. All audited |
| Replay | Plan ids unique; report ids unique; reports only within 15 minutes; previews expire | Unit tests; e2e DG2, DG5 | The report window trusts the server clock |
| Restoring into the wrong account | Plan names the account; the preview needs the target to exist; the typed UUID must match; Restore from file refuses any file naming another account's UUID; records are never moved between accounts | Unit tests; e2e DG5, DG8 | A legitimate export from an old account can't be restored into a new one (accepted; see the runbook's known gap) |
| Losing data while restoring | A copy of the current snapshot is kept first, or nothing changes; the write is read back as jsonb; version check against concurrent saves; rollback; offline devices merge on top | `data_guardian.sql` (copy forced to fail → no change), `sync-engine.test.ts` RECOVERY tests, e2e DG5 | Copies are pruned to the newest few per account, so very old recoveries can't be rolled back |
| A mass overwrite | Mass recovery needs a second switch, only restores missing snapshots, and each account is separate | Unit tests; e2e DG6 (409 `mass_recovery_disabled`) | — |
| Private content leaking into logs | Recovery rows and audit entries hold counts, versions and hashes only; the preview shows counts, and diary, life, sleep and exercise as counts marked private | e2e DG5 (markers searched in recovery rows and audit metadata) | The recovery request carries one snapshot through Vercel's memory; it is not logged or stored |
| The encrypted backup or the identity reaching the server | The browser hashes the file; the request carries only measurements; no field accepts an identity | e2e DG3 (request bodies checked) | — |
| Cross-site requests | Admin API requires the same origin; the report endpoint uses no cookies and requires a signature | e2e DG1 (cross-site PATCH 403) | — |
| Oversized requests | Content-Length checked; 4.4 MB recovery body, 2 MB inventory, report size cap; 300 previews an hour; 60 reports a minute | The Admin API's generic 413 (`admin-api.test.ts`). The Data Guardian limits themselves have no test | The report rate limit is per server instance (in memory) |
| Shell injection through copyable commands | Commands are built only from validated backup ids and UUIDs, never from free text | Unit tests (`ownerCommands`) | — |
| Test or downgraded backups used for production | Synthetic and test labels refused; source label must match; post-quantum required in the manifest and the age header; newer snapshot schemas refused | Unit tests; e2e DG2, DG8 | — |
| An emergency backdoor | None exists. Super Admin is granted only by SQL in the Supabase Dashboard; the last-Super-Admin guard stays | `data_guardian.sql` scenarios A and B | Whoever controls the Supabase project controls everything; protect that account with two-factor authentication |

## Data handling

- Plaintext student data exists in three places only: the database, the
  owner's Mac during a recovery (`$HOME/DataGuardianRecovery`, files 0600,
  delete after), and transiently in a recovery request.
- Recovery files sent to students: manual, passphrase-encrypted, recipient
  verified ([DATA_GUARDIAN_RECOVERY.md](DATA_GUARDIAN_RECOVERY.md)).
- Reasons and incident ids are free text written by the Super Admin and
  stored in the audit log. The form asks for no private details.

## Defaults

| Setting | Default |
| --- | --- |
| `DATA_GUARDIAN_RECOVERY_ENABLED` | off |
| `DATA_GUARDIAN_MASS_RECOVERY_ENABLED` | off |
| Monitoring | off |
| Without trusted keys | The section shows "Integration not configured"; import and recovery refuse |

## Open items and accepted risks

1. **GitHub Free.** Data Guardian's secrets are repository-level, readable by
   any workflow anyone with write access adds. Write access must stay with
   the owner only. This is why the recovery key is separate.
2. **Supabase Free.** No database backups of anything Data Guardian doesn't
   cover ([BACKUP_COVERAGE_MATRIX.md](BACKUP_COVERAGE_MATRIX.md)).
3. **Health is computed on demand.** A backup that never runs is noticed when
   someone opens the Admin Center (and only as "Overdue" once monitoring is
   on). An external check-in monitor is not built.
4. **Signed plans aren't produced yet.** Until Data Guardian 0.3, Pathway A
   can preview nothing real and execute nothing; recovery goes through the
   student's Restore from file. The Admin Center flow is tested end to end
   only with synthetic signed files.
5. **The recovery request transits Vercel.** One snapshot, in memory, over
   TLS, for the duration of the request.
6. **Cross-account exports are refused** in Restore from file, including a
   student's own export from an account they lost. Accepted: the alternative
   lets any file overwrite any account.

No production system was accessed for this review, and none of these
controls has been exercised in production yet.
