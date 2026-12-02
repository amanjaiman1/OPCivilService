# Data Guardian: architecture and integration contract

Data Guardian keeps encrypted copies of every student's preparation snapshot
outside Supabase, and lets the owner recover them. It has two halves:

| Half | Where | What it does |
| --- | --- | --- |
| The backup system | Private repository `amanjaiman1/DoOrDie-DataGuardian` | A GitHub Actions job reads `public.chronicle_state`, writes JSON → gzip → age (post-quantum) → a private Google Drive folder, with a signed manifest. The owner's Mac runs the same utility (`node bin/dg.mjs`) to list, download, verify, decrypt and recover. |
| The Recovery Center | This app: Admin Center → **Data Guardian** (`/admin/data-guardian`) | Shows backup history and health, verifies a backup's three files, and applies one account's recovery under strict checks. Super Admin only. |

Neither half needs the other to work. If the website is down, everything in
[DATA_GUARDIAN_RECOVERY.md](DATA_GUARDIAN_RECOVERY.md) "Pathway B" still works
from the Mac and the Supabase Dashboard.

Owner setup: [DATA_GUARDIAN_ADMIN_SETUP.md](DATA_GUARDIAN_ADMIN_SETUP.md).
What is and isn't backed up: [BACKUP_COVERAGE_MATRIX.md](BACKUP_COVERAGE_MATRIX.md).
Threats and controls: [RECOVERY_SECURITY_REVIEW.md](RECOVERY_SECURITY_REVIEW.md).

## Two recovery pathways

**Pathway A, the Admin Center.** For the normal case: the website and
Supabase work, and one or more students lost data. The owner decrypts on the
Mac, and the Admin Center applies one account's snapshot after a preview, a
fresh sign-in and the account UUID typed again. Every step is audited.

**Pathway B, independent.** For when the website, Vercel or the Admin Center
is unavailable, or the Super Admin account is lost. The owner works with the
Data Guardian utility on the Mac and the Supabase Dashboard only:
[DATA_GUARDIAN_RECOVERY.md](DATA_GUARDIAN_RECOVERY.md),
[EMERGENCY_ADMIN_RECOVERY.md](EMERGENCY_ADMIN_RECOVERY.md) and
[DISASTER_RECOVERY_RUNBOOK.md](DISASTER_RECOVERY_RUNBOOK.md).

## Keys and who holds them

| Key | Private half | Public half | Used for |
| --- | --- | --- | --- |
| age recovery identity | Owner's Mac only, e.g. `~/DoOrDie-SecureKeys/recovery-pq.txt`, plus offline copies | GitHub variable `DG_AGE_RECIPIENTS` | Encrypting backups (GitHub) and decrypting them (Mac). Never uploaded anywhere, including this website. |
| Manifest signing key (Ed25519) | GitHub secret `DG_MANIFEST_SIGNING_KEY` and `~/Library/Application Support/DoOrDie-DataGuardian/manifest-signing.key.pem` | GitHub variable `DG_MANIFEST_SIGNING_PUBLIC_KEY`; Vercel `DATA_GUARDIAN_MANIFEST_PUBLIC_KEY` | Signing each manifest and each status report. The website checks them with its own copy of the public key. |
| Recovery plan key (Ed25519) | Owner's Mac only (proposed: `~/DoOrDie-SecureKeys/recovery-plan-signing.pem`) | Vercel `DATA_GUARDIAN_RECOVERY_PUBLIC_KEY` | Signing recovery plans. Only a plan signed by this key can authorise a write to a student's data. |

The recovery plan key is separate from the manifest key on purpose. The
manifest key sits in GitHub's repository secrets, where any workflow in the
repository can read it. If it also authorised restores, anyone who could push
to the Data Guardian repository could forge a plan and overwrite a student's
data. With a separate key held only on the Mac, a leak of anything in GitHub
or Vercel can, at worst, add fake entries to the backup history; it can't
write student data. The server refuses to load the recovery key if it equals
the manifest key.

The website never trusts a key that arrives with a package. It verifies
against keys in its own environment only.

## What reaches the website, and what doesn't

| Item | Reaches Vercel or Supabase? |
| --- | --- |
| The encrypted backup file (`.json.gz.age`) | **No.** The browser reads it, hashes it with `crypto.subtle` and parses the age header. Only its size, SHA-256 and header stanza types are sent. |
| The manifest and its signature | Yes. The manifest holds counts, sizes and hashes, no account ids or content. |
| The age identity | **Never.** |
| Decrypted backup content | Only one account's snapshot, inside a recovery request, made on the Mac. It is checked against its signed plan, written to that account's row, and not stored anywhere else: recovery records hold counts, versions and hashes only. |
| Status reports | Yes: kind, time, backup id, short numeric details. No content. |

## Database objects

Migration: `supabase/migrations/20261225120000_data_guardian.sql`. It needs
every earlier migration, in particular `20261216120000_sync_safety.sql`
(`chronicle_accounts`, `chronicle_keep_copy`, `chronicle_log`) and
`20261220120000_admin_attention.sql`.

| Table | Holds |
| --- | --- |
| `platform_dg_backups` | One row per verified manifest: id, creation time, counts, sizes, hashes, signing fingerprint, and the time of each verification step. Never deleted by the app. |
| `platform_dg_reports` | Signed status reports, unique by `report_id` (replays do nothing). |
| `platform_dg_recoveries` | Every preview, execution, failure and rollback: who, why, incident id, backup, versions before and after, snapshot SHA-256, counts, pre-restore copy id. **No snapshot content.** |
| `platform_dg_config` | Monitoring on/off (off by default), expected interval (24 h), grace (6 h), decryption check interval (30 days), a schedule note. |

All four have row-level security on and no grants to `anon` or
`authenticated`. Every function is `security definer`, revoked from
`public`, `anon` and `authenticated`, and granted to `service_role` only, so
a browser can't call them through the Data API. The Admin API calls them
with the service-role key after checking the caller, and every
`platform_admin_dg_*` function checks the caller again
(`platform_dg_assert`: an active Super Admin with `recovery.manage`).

The migration also replaces `platform_role_permissions` (adding
`recovery.manage` for Super Admin only) and `platform_admin_attention`
(adding a `data-guardian` count: critical health issues).

### Permission

`recovery.manage` belongs to Super Admin only, in the database
(`platform_role_permissions`) and in TypeScript (`src/lib/platform/roles.ts`).
No platform setting widens it. Admins and Moderators don't see the menu item;
the page says it isn't part of their role and asks for nothing; every route
answers 403; every database function refuses.

## Admin API

All under `/api/admin/`, same-origin only, bearer token, `recovery.manage`.

| Method and path | Does |
| --- | --- |
| `GET data-guardian/overview` | Health, latest backup, counts, trust status (key fingerprints, switches) |
| `GET data-guardian/backups` | History: search by id, date range, verification status, sort |
| `GET data-guardian/backup?id=` | One backup's details and the owner's copyable commands |
| `POST data-guardian/import` | Verify a three-file package (manifest, signature, the browser's measurements) and record it |
| `GET data-guardian/account?q=` | One account by exact UUID or exact email: snapshot version, size, blank or missing, recovery copies, earlier recoveries |
| `POST data-guardian/inventory` | Missing and blank snapshots in the database; optionally compared with a `dg recover` `index.json` |
| `POST data-guardian/recovery/prepare` | Check a signed recovery file and record a preview (dry run). Writes nothing to student data |
| `POST data-guardian/recovery/:id/execute` | Apply a previewed recovery |
| `POST data-guardian/recovery/:id/rollback` | Return the account to its pre-restore copy |
| `GET data-guardian/recovery/by-plan?plan=` | Find the recovery made from a plan (lets Mass recovery resume) |
| `GET data-guardian/recoveries` | The recovery audit list |
| `GET`, `PATCH data-guardian/config` | Monitoring settings and trust status |

Plus one route outside the Admin API, for the worker:
`POST /api/data-guardian/report` (see "Status reports" below).

## Recovery: the rules

A recovery goes through these states:

```
prepare ──► planned ──► executed ──► (rollback) executed + rolled back
               │
               ├──► invalidated   the account changed after the preview
               ├──► expired       15 minutes passed without approval
               └──► failed        the write or the read-back failed; nothing changed
```

**Preview (prepare)** needs: a recovery file whose plan is signed by the
trusted recovery key; the snapshot's SHA-256 equal to the plan's; the plan's
backup in the verified history with the same manifest digest; a plan id never
used before; the target UUID existing in `auth.users`; a snapshot schema no
newer than this app (20, `APP_SNAPSHOT_SCHEMA`); a reason of 10–500 characters. A `replace` plan
needs a current snapshot; a `restore_missing` plan needs none. At most 300
previews an hour per Super Admin. The preview records counts per record type
(current and recovered), sizes, last-saved times, attachment references
missing from Storage, and whether anything present now would be removed.

**Execute** also needs:

1. `DATA_GUARDIAN_RECOVERY_ENABLED=true` on the server (otherwise 409
   `recovery_disabled`);
2. a password sign-in within the last 10 minutes (from the token's `amr`
   claim; otherwise 401 `reauthenticate`);
3. the account UUID typed again, equal to the plan's;
4. the same signed file sent again, its SHA-256 checked in SQL against the
   preview (content is never stored between the two steps);
5. explicit acknowledgement when the change removes records;
6. the account's version unchanged since the preview, and the preview
   younger than 15 minutes.

Then, in one transaction: a server-side copy of the current snapshot is kept
first (`chronicle_keep_copy(..., 'before_restore')`; if it can't be kept,
nothing changes, `safety_copy_failed`); the snapshot is written with the
version raised by one; the row is read back and compared as jsonb; a
`restored` sync event and an audit entry (metadata only) are written.

**Mass recovery** uses the same execute route with `batch: true`. It also
needs `DATA_GUARDIAN_MASS_RECOVERY_ENABLED=true` (otherwise 409
`mass_recovery_disabled`) and only accepts `restore_missing` plans, so it can
never overwrite existing data.

**Rollback** needs the same switch and fresh sign-in, a reason, and the
account's current version (if anything changed since the recovery, it
refuses). It keeps the current data as a copy first, like a recovery.

Devices that were offline merge their own unsynced work on top of a
recovered snapshot on their next sync; the version check means they can't
silently overwrite it.

## Health

`platform_dg_health()` computes it whenever the Admin Center asks. Nothing
runs on a schedule inside the website.

| State | When |
| --- | --- |
| `recovery_required` | A snapshot that existed (`chronicle_accounts`) is missing from `chronicle_state`. Outranks everything. |
| `not_configured` | No trusted manifest key on the server, or no backup and no report yet |
| `failed` | The newest `backup_failed` report is newer than the newest backup |
| `overdue` | Monitoring on, and no backup within interval + grace (24 + 6 h by default) |
| `unknown` | Monitoring off, and the newest backup is older than interval + grace: the schedule can't be confirmed |
| `verification_pending` | Neither upload nor package verification recorded for the newest backup, or no decryption check within 30 days |
| `healthy` | None of the above |

Warnings also flag a drop of 10% or more (and at least 2) in account count,
or a halving of the encrypted size, between the two newest backups.

The Admin Center can't notice a missed backup while nobody opens it. See
"Missed-backup alerts" in [DATA_GUARDIAN_ADMIN_SETUP.md](DATA_GUARDIAN_ADMIN_SETUP.md).

## Integration contract

These are the formats Data Guardian and the Admin Center exchange. The Admin
Center's checks are in `src/lib/data-guardian/formats.ts`.

### Backup package (consumed; produced by Data Guardian 0.2.1)

Three files in the Drive folder, named by backup id
(`^\d{8}T\d{9}Z-[0-9a-f]{6}$`, e.g. `20261202T020621953Z-a15782`):

```
dataguardian-<BACKUP-ID>.json.gz.age        encrypted student snapshots
dataguardian-<BACKUP-ID>.manifest.json      signed, plaintext, no account ids
dataguardian-<BACKUP-ID>.manifest.json.sig  base64 Ed25519 signature of the manifest bytes
```

Manifest `format: "doordie-dataguardian-manifest"`, `manifestVersion: 2`,
with `backupFile {name, bytes, sha256, md5}`, `content {formatVersion: 1,
accountCount, accountsDigest, jsonBytes, jsonSha256, gzipBytes, gzipSha256}`,
`encryption {tool: "age", ageVersion, postQuantum, stanzaTypes, recipients}`,
`signing {algorithm, publicKeyFingerprint}` and `source {label, table}`.

The Admin Center accepts a package only if: the signature verifies with
`DATA_GUARDIAN_MANIFEST_PUBLIC_KEY`; `signing.publicKeyFingerprint` (SHA-256
of the key's SPKI DER, first 32 hex digits, prefixed `sha256:`) matches that
key; the manifest version is 2 and content format 1; `postQuantum` is true
and the file's age header has only ML-KEM stanzas; `source.label` equals
`DATA_GUARDIAN_SOURCE_LABEL` (default `doordie`) and isn't a test label;
`source.table` is `public.chronicle_state`; the encrypted file's name, size
and SHA-256 equal the manifest's; it isn't dated in the future. A different
manifest for an id already recorded is refused as tampering.

A package that passes is **"Encrypted package verified"**. That means the
encrypted file is the one the manifest describes and the manifest is
authentic. Nothing was decrypted, and nothing was restored.

### Status report, format 1 (proposed; Data Guardian 0.3 sends it)

`POST /api/data-guardian/report`, JSON body:

```json
{
  "report": "<the report JSON, as text>",
  "signature": "<base64 Ed25519 signature of the report text, manifest key>",
  "manifest": "<manifest text, backup_succeeded only>",
  "manifestSignature": "<the .sig file's content, backup_succeeded only>"
}
```

The report text:

```json
{
  "format": "doordie-dataguardian-status-report",
  "formatVersion": 1,
  "reportId": "<lowercase UUID v4, new for every report>",
  "kind": "backup_succeeded | backup_failed | decryption_verified | recovery_tested",
  "sentAt": "<ISO 8601 UTC>",
  "sourceLabel": "doordie",
  "toolVersion": "0.3.0",
  "backupId": "<required except for backup_failed>",
  "manifestSha256": "sha256:<hex of the manifest text>",
  "errorCode": "<backup_failed only: lowercase letters and underscores, e.g. database_auth_failed>",
  "detail": { "accounts": 63, "uploadVerified": true }
}
```

Rules: signed with the **manifest** key (the worker already has it);
accepted within 15 minutes of the server's clock; each `reportId` once
(a replay answers `{"status": "duplicate"}`); at most 60 a minute per server
instance; `detail` at most 12 keys of short scalars, never content or
account ids. Answers: 200 `recorded` or `duplicate`; 400 malformed, stale or
wrong source; 401 bad signature; 413 too large; 429 rate limited; 503 no key
configured.

`backup_succeeded` with `detail.uploadVerified: true` marks the upload as
verified (Drive's own checksum matched). `decryption_verified` and
`recovery_tested` come from the owner's Mac, after `dg verify --identity` and
after a recovery drill.

### Recovery file with a signed plan, format 1 (proposed; `dg recover --plan`)

One account per file, the app's own backup format with two extra members
before `data`, and `data` last:

```
{"app":"the-upsc-chronicle","schemaVersion":20,"exportedAt":"…","account":{"id":"<uuid>"},
 "dataGuardian":{"backupId":"…","snapshotVersion":7,"updatedAt":"…"},
 "dataGuardianPlan":"<plan JSON as text>","dataGuardianPlanSignature":"<base64>",
 "data":<the snapshot exactly as stored in the backup>}
```

`data` must be last and byte-for-byte the backup's snapshot text: the server
splits the file at the first `,"data":` and hashes that text, so re-encoding
(which can round large numbers) would break the SHA-256. Today's
`dg recover` already writes this layout without the two plan members.

The plan:

```json
{
  "format": "doordie-dataguardian-recovery-plan",
  "formatVersion": 1,
  "planId": "<lowercase UUID v4>",
  "operation": "replace | restore_missing",
  "accountId": "<the account's UUID>",
  "backupId": "<backup id>",
  "manifestSha256": "sha256:<hex of the backup's manifest text>",
  "snapshotSha256": "<hex SHA-256 of the data text>",
  "snapshotVersion": 7,
  "schemaVersion": 20,
  "snapshotUpdatedAt": "<optional ISO time>",
  "createdAt": "<ISO time>",
  "expiresAt": "<ISO time, after createdAt, at most 7 days later>"
}
```

Signed with the **recovery** key (Ed25519 over the exact plan text). A file
of at most 4.4 MB goes through the Admin Center (Vercel's request limit is
4.5 MB); larger snapshots are restored through Pathway B.

### index.json (consumed by Mass recovery)

`dg recover` writes `index.json` next to the account files:
`{backupId, createdAt, accounts: [{userId, snapshotVersion, schemaVersion,
updatedAt, snapshotSha256, file}]}`. Mass recovery reads `userId`,
`snapshotVersion` and `updatedAt` to classify every account (healthy, missing,
suspected corrupt, newer data now, identity missing, never synced).

## Limits

| Limit | Value | Where |
| --- | --- | --- |
| Encrypted file hashed in the browser | 512 MB | `MAX_ENCRYPTED_BYTES` |
| Recovery request body | 4.4 MB | `RECOVERY_MAX_BODY` (Vercel limit 4.5 MB) |
| Snapshot written by the database | 8 MB | `platform_admin_dg_prepare_recovery` |
| Preview approval window | 15 minutes | `platform_dg_expire` |
| Fresh sign-in for execute and rollback | 10 minutes | `admin-routes.ts` |
| Plan lifetime | 7 days at most | `checkPlan` |
| Previews | 300 an hour per Super Admin | database |
| Status reports | 15-minute window, 60 a minute | `report-route.ts` |

## Not built, on purpose

- No decryption, identity or Google Drive access in the website.
- No scheduled job in the website; health is computed on demand.
- No automatic or mass recovery without both server switches.
- No delivery of plaintext recovery files to students through the website.
- No backup of Supabase Auth, Storage files or the platform tables (see
  [BACKUP_COVERAGE_MATRIX.md](BACKUP_COVERAGE_MATRIX.md)).

Everything here works on GitHub Free and the Supabase Free plan: no
environments, no paid add-ons, no extra Vercel cron.
