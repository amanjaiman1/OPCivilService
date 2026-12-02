# Prompts for the Data Guardian repository

The Recovery Center in this app was built without changing
`amanjaiman1/DoOrDie-DataGuardian`. These two prompts describe the changes
that repository needs, for a separate session working there. Each is
self-contained: paste it as it is.

- **Prompt 1** is small and needed: it lets the Admin Center apply
  recoveries and receive status reports.
- **Prompt 2** is for later: full disaster recovery beyond student snapshots.
  It widens what Data Guardian reads and stores, so it needs the owner's
  explicit approval first.

---

## Prompt 1: signed recovery plans and status reports (Data Guardian 0.3.0)

```text
Repository: amanjaiman1/DoOrDie-DataGuardian (private). Work on a new branch
feat/recovery-plans-and-reports from main, open a pull request into main,
and do not merge it.

Rules:
- Don't run production backups, don't touch production data, and don't
  change, print or read any real secret. Use synthetic data and keys made
  in tests.
- Keep the workflow gates exactly as they are (repository, main,
  DG_PRODUCTION_BACKUPS_ENABLED, DG_SCHEDULED_BACKUPS_ENABLED, owner-typed
  BACKUP-PRODUCTION). GitHub Free: repository-level secrets and variables
  only, no environments.
- Don't change the backup format: manifest version 2, content format 1, the
  three file names, JSON → gzip → age post-quantum → Drive, create-only.
- Add no runtime dependency; node:crypto is enough.
- Bump the version to 0.3.0. Update README.md, docs/SETUP.md and
  docs/RECOVERY.md.

The contract is fixed by the consumer, OPCivilService
docs/DATA_GUARDIAN_ARCHITECTURE.md, "Integration contract". Summary:

1. Recovery plan key (owner's Mac only).
   `node tools/macos/dg-setup.mjs recovery-key` generates an Ed25519 key
   pair: private PKCS#8 PEM at ~/DoOrDie-SecureKeys/recovery-plan-signing.pem
   (directory 0700, file 0600, refuse to overwrite unless --force), public
   SPKI PEM next to it as recovery-plan-signing.pub.pem. Print the public PEM
   and its fingerprint: "sha256:" + the first 32 hex digits of SHA-256 over
   the SPKI DER (the same function as the manifest key's fingerprint). Never
   push this key to GitHub; push-github must not know about it. Refuse if
   it equals the manifest signing key. `status` reports whether it exists
   and whether its permissions are 0600.

2. `dg recover --plan`.
   New options on `recover`: --plan (sign a plan into each file),
   --plan-key FILE (default ~/DoOrDie-SecureKeys/recovery-plan-signing.pem),
   --missing-only (operation "restore_missing" instead of "replace"),
   --accounts FILE (one UUID per line; limit to these), --plan-hours N
   (validity, default 24, at most 168). Without --plan nothing changes.
   Each account file keeps today's layout from appRestoreFile, with two
   members added just before "data", and "data" still LAST and still the
   exact snapshotJson text:
     {"app":"the-upsc-chronicle","schemaVersion":…,"exportedAt":…,
      "account":{"id":…},"dataGuardian":{…},
      "dataGuardianPlan":"<plan JSON as a string>",
      "dataGuardianPlanSignature":"<base64 Ed25519 over the plan string's UTF-8 bytes>",
      "data":<snapshotJson>}
   The plan (JSON.stringify, no extra members):
     {"format":"doordie-dataguardian-recovery-plan","formatVersion":1,
      "planId":"<crypto.randomUUID()>","operation":"replace"|"restore_missing",
      "accountId":"<lowercase UUID>","backupId":"<backup id>",
      "manifestSha256":"sha256:<hex SHA-256 of the manifest file's exact bytes>",
      "snapshotSha256":"<hex, = the account's snapshotSha256>",
      "snapshotVersion":<account.version>,"schemaVersion":<account.schemaVersion>,
      "snapshotUpdatedAt":"<account.updatedAt>",
      "createdAt":"<now ISO>","expiresAt":"<now + plan-hours ISO>"}
   Sign the plan only after the backup verified (signature, hashes, and
   every account's snapshot SHA-256). index.json gains "planId" per account
   when --plan is used. Files stay 0600 in a 0700 directory.

3. Signed status reports.
   A new module that builds and sends
     {"report":"<text>","signature":"<base64>"[,"manifest":"<text>","manifestSignature":"<base64>"]}
   to POST <DG_REPORT_URL> (e.g. https://<domain>/api/data-guardian/report),
   where the report text is
     {"format":"doordie-dataguardian-status-report","formatVersion":1,
      "reportId":"<randomUUID>","kind":"backup_succeeded"|"backup_failed"|
      "decryption_verified"|"recovery_tested","sentAt":"<now ISO>",
      "sourceLabel":"<DG_SOURCE_LABEL or doordie>","toolVersion":"0.3.0",
      "backupId":"…" (not for backup_failed), "manifestSha256":"sha256:…",
      "errorCode":"<backup_failed only: [a-z_]{1,40}>",
      "detail":{ at most 12 short scalars, e.g. "accounts":63,"uploadVerified":true }}
   signed with the MANIFEST signing key. A backup_succeeded report carries
   the manifest text and its .sig content. Never put content, account ids,
   emails, URLs with credentials or error messages with secrets in a report;
   map errors to fixed codes (database_auth_failed, database_unreachable,
   drive_upload_failed, drive_verify_failed, encryption_failed, config_invalid,
   unknown).
   - GitHub Actions: after the backup step, send backup_succeeded (with
     detail.uploadVerified true only if Drive's checksum matched) or
     backup_failed. DG_REPORT_URL is a new optional repository VARIABLE (not
     a secret); if unset, skip silently. A report failure must never fail or
     retry the backup: one attempt, 10-second timeout, log one line.
   - The Mac: `dg verify --identity … --report` sends decryption_verified
     after a fully successful decrypting verify; `dg report recovery-tested
     --backup ID` sends recovery_tested. Both sign with
     manifest-signing.key.pem from the setup folder and read DG_REPORT_URL
     from the environment or a new report-url.txt in the setup folder.
   - Answers: 200 {"data":{"status":"recorded"|"duplicate"}}, 400, 401, 413,
     429, 503. Print the status, never the body of a non-JSON answer.

4. Tests (node --test, synthetic only):
   - plan files: layout, data last and byte-identical, signature verifies,
     expiry, --missing-only, --accounts filtering, refusal without a
     verified backup, refusal when the plan key equals the manifest key;
   - a cross-repository contract test: a copy of OPCivilService's checks
     (src/lib/data-guardian/formats.ts: splitRecoveryFile and checkPlan;
     server.ts: verifySignature) in test/contract/, run against files the
     new code writes, so a drift in either repository is caught;
   - reports: signature, fields, size, error code mapping, no secret or
     content in any report, skip when DG_REPORT_URL is unset, the backup
     still succeeds when the endpoint is down;
   - actionlint clean; existing tests still pass.

Final report: files changed, commands added, test results with numbers,
the new variable DG_REPORT_URL, what the owner must do (run recovery-key on
the Mac, put its public PEM in Vercel as DATA_GUARDIAN_RECOVERY_PUBLIC_KEY,
set DG_REPORT_URL), and the PR link.
```

---

## Prompt 2: full disaster recovery (later, owner approval required)

```text
Repository: amanjaiman1/DoOrDie-DataGuardian (private). Design first, and
stop for the owner's approval before writing code. Then work on a new
branch feat/full-disaster-recovery, open a pull request, don't merge.

Context: Data Guardian 0.3 backs up public.chronicle_state only. On the
Supabase Free plan there are no other backups. OPCivilService
docs/BACKUP_COVERAGE_MATRIX.md lists every table and bucket that isn't
covered, and docs/DISASTER_RECOVERY_RUNBOOK.md scenario 4 describes the gap
after losing the project: students sign up again with new UUIDs, and nothing
says which old snapshot was whose.

Rules: no production runs, no real secrets, synthetic data only; GitHub
Free and Supabase Free; keep the existing gates; post-quantum age only;
create-only in Drive; every new data class off by default behind its own
repository variable; the database role stays read-only with grants on
exactly what it reads.

Design and, once approved, build:

1. An encrypted identity map: auth.users id, email, email_confirmed_at,
   created_at (nothing else: no password hashes, no tokens, no phone, no
   metadata), as its own age-encrypted file in each backup, listed in the
   manifest (a new manifest version, with the Admin Center's checker updated
   in a matching OPCivilService change). Grant the reader role SELECT on
   those columns only (a view in a private schema), and document the privacy
   impact.

2. A verified re-keying procedure for a rebuilt project: given an old UUID
   from the identity map and a new account with the same confirmed email,
   produce a recovery plan whose accountId is the new UUID and which records
   the old UUID, signed with the recovery key. It is only valid if the owner
   confirms the match on the Mac. OPCivilService would need a matching,
   separately reviewed change to accept such plans; specify it, don't
   assume it.

3. Selected platform tables (platform_admin_memberships, platform_settings,
   platform_reviews, platform_review_revisions, platform_review_consent_events,
   platform_changelog_entries, platform_announcements): one encrypted JSON
   document per backup, with per-table counts and hashes in the manifest, and
   a restore script that produces SQL for the owner to review and run in the
   SQL Editor. Never restore memberships automatically.

4. Storage objects (buckets chronicle-attachments and platform-feedback):
   measure the total size first and stop if it would exceed what the owner's
   Google Drive can hold; then incremental, content-addressed, encrypted
   copies (one age file per object, named by SHA-256), with a manifest of
   object path → hash. Restoring re-uploads with the service-role key on the
   owner's Mac only.

5. Rebuild rehearsal tooling for a disposable Supabase project: apply the
   schema and migrations from a given OPCivilService commit, restore the
   synthetic backup, and print a checklist with timings. Never accepts a
   production URL (refuse unless the project ref is in a local allowlist
   file the owner creates).

6. A missed-backup alarm that doesn't depend on the website: an optional
   check-in ping to an external monitor at the end of a successful backup,
   URL in a repository secret, off by default.

7. Retention: a proposal only (Drive free space, how many nightly copies to
   keep, monthly copies kept forever), with deletion off until the owner
   approves it in writing. Deletion must never remove the newest 30 backups
   or any backup referenced by an open incident.

For each item: the threat model, what new data leaves Supabase, the cost on
free plans, the tests, and the owner's steps. Report what you built, what
you didn't, test results with numbers, and the PR link.
```
