# Data Guardian: recovering student data

How to get a student's data back from a Data Guardian backup. How it works:
[DATA_GUARDIAN_ARCHITECTURE.md](DATA_GUARDIAN_ARCHITECTURE.md). Setting it up:
[DATA_GUARDIAN_ADMIN_SETUP.md](DATA_GUARDIAN_ADMIN_SETUP.md).

Everything that decrypts happens on the owner's Mac, in the
`DoOrDie-DataGuardian` folder, with the recovery identity
(`~/DoOrDie-SecureKeys/recovery-pq.txt` below; use your own path). The
identity is never uploaded anywhere, including this website.

## First, try the student's own recovery copies

The app already keeps copies the student can restore without Data Guardian:

- **Settings → Data → Recovery** lists the server-side copies kept before a
  replace or a restore (`chronicle_state_history`), and this device's own
  safety copies.
- Admin Center → Data Guardian → **Account recovery** shows how many
  server-side copies an account has ("Server-side recovery copies").

Use Data Guardian when those don't reach back far enough, or the account's
snapshot is gone.

## Which recovery?

| What happened | Mode | Where |
| --- | --- | --- |
| One student lost entries, or their snapshot was overwritten by a blank device | A, individual | Account recovery (operation `replace`) |
| A student's snapshot row is missing entirely | B, missing snapshot | Account recovery (operation `restore_missing`) |
| Many snapshots missing after an incident | C, controlled mass | Mass recovery (`restore_missing` only) |
| The website or the Admin Center is down, or the snapshot is over 4.4 MB | Pathway B | The Mac and the student's own Restore from file, or the Supabase Dashboard ([DISASTER_RECOVERY_RUNBOOK.md](DISASTER_RECOVERY_RUNBOOK.md)) |
| The Super Admin account is lost | Emergency | [EMERGENCY_ADMIN_RECOVERY.md](EMERGENCY_ADMIN_RECOVERY.md) |

Accounts whose identity is gone (deleted from Supabase Auth) can't be
recovered into another account. Records are never moved between accounts.

## Choose the recovery point

1. Admin Center → Data Guardian → **Backup history**. Filter by date; open
   **Details** for the verification steps of each backup.
2. Pick the last backup from **before** the problem started. The newest
   backup may already contain the damage (a blank snapshot is backed up like
   any other).
3. If the backup isn't in the history yet, import it: **Import backup**,
   then choose its three files from the Drive folder **DoOrDie Data Guardian
   Backups** (see "Import a backup" below).

On the Mac you can also list what Drive has:

```sh
node bin/dg.mjs list
```

## Import a backup (verifies, never restores)

1. Download the three files of one backup from Drive, keeping their names:
   ```sh
   node bin/dg.mjs download --backup BACKUP_ID --out "$HOME/DataGuardianCopies"
   ```
   (or download them from the Drive web page; a browser may add " (1)" to a
   repeated download: delete the older copy and use the exact names.)
2. Admin Center → Data Guardian → **Import backup** → drop or choose all three.
3. **Verify package**. The browser hashes the encrypted file locally; only
   the manifest, its signature and the measurements are sent.
4. "Encrypted package verified" means the encrypted file matches its signed
   manifest. Nothing was decrypted or restored.
5. Decrypt and check it on the Mac:
   ```sh
   node bin/dg.mjs verify --from "$HOME/DataGuardianCopies" --backup BACKUP_ID --identity "$HOME/DoOrDie-SecureKeys/recovery-pq.txt"
   ```
   or straight from Drive:
   ```sh
   node bin/dg.mjs verify --backup BACKUP_ID --identity "$HOME/DoOrDie-SecureKeys/recovery-pq.txt"
   ```
   `VERIFIED … (decrypted in memory)` means every account's snapshot hash,
   the count and the digest matched. With Data Guardian 0.3 this also sends a
   signed `decryption_verified` report, which fills in "Decrypted (owner)".

## Mode A: one account

### Make the account's file (Mac)

```sh
node bin/dg.mjs recover --backup BACKUP_ID --identity "$HOME/DoOrDie-SecureKeys/recovery-pq.txt" --account STUDENT_UUID --out "$HOME/DataGuardianRecovery"
```

It writes `$HOME/DataGuardianRecovery/BACKUP_ID/STUDENT_UUID.json` and
`index.json`. **This file is plaintext student data**, including private
diary entries. Keep it on the Mac only.

Get the UUID from Admin Center → Data Guardian → Account recovery (search by
exact email) or Supabase → Authentication → Users.

### Apply it: today (Data Guardian 0.2.1)

Today's utility writes files without a signed plan, so the Admin Center
can't apply them (it refuses unsigned files on purpose). Instead the student
restores it into their own account:

1. Deliver the file to the student securely (below).
2. The student signs in, opens **Settings → Data → Restore from file** and
   chooses it.
3. The app refuses a file for any other account, refuses files from a newer
   app version, keeps a safety copy of the device's current data first, and
   says "Restored and confirmed in the cloud (version N)" only after the
   server has the data and a read-back matches.

### Apply it: with signed plans (Data Guardian 0.3, `--plan`)

```sh
node bin/dg.mjs recover --backup BACKUP_ID --identity "$HOME/DoOrDie-SecureKeys/recovery-pq.txt" --account STUDENT_UUID --plan --out "$HOME/DataGuardianRecovery"
```

(`--plan` is specified in [DATA_GUARDIAN_PROMPTS.md](DATA_GUARDIAN_PROMPTS.md),
prompt 1. It signs a plan with the offline recovery key.)

Then Admin Center → Data Guardian → **Account recovery**:

1. **Identify the account**: exact UUID or exact email → **Find**. Check the
   UUID, the email, the snapshot version and size, and whether it is blank
   or missing. **This is the account**.
2. **Choose the recovery point**: the backup the file was made from.
3. **Validate the recovery file**: choose the `.json`. A file for another
   account or another backup is refused before anything is sent. Give a
   reason (kept in the audit log; no private details) and, optionally, an
   incident id.
4. **Validate and preview (dry run)**: the server checks the signature,
   the snapshot hash, the backup and the account, and shows record counts
   now and from the backup, sizes, last-saved times, missing attachment
   files, and whether anything present now would be removed. Nothing is
   written.
5. **Approve** within 15 minutes: confirm your password, type the account's
   UUID, and tick the acknowledgement if records would be removed.
   Execution also needs `DATA_GUARDIAN_RECOVERY_ENABLED=true` on the server.
6. **Recover this account**. The result shows the versions before and after,
   "Read-back: Identical" and the pre-restore copy's id.

The student's devices pick the recovered data up on their next sync.

### Deliver a plaintext file to a student (manual)

The website doesn't send recovery files. If the student must restore it
themselves:

1. Confirm the recipient: the email on the account must be the person asking.
2. Encrypt the file with a passphrase, and send the passphrase through a
   different channel (for example, a phone call):
   ```sh
   age -p -o "$HOME/DataGuardianRecovery/STUDENT_UUID.json.age" "$HOME/DataGuardianRecovery/BACKUP_ID/STUDENT_UUID.json"
   ```
   The student decrypts it with `age -d` (or the owner decrypts it with them
   on a call) and restores the `.json`.
3. Never attach the plaintext `.json` to an email or a chat.

Restore from file refuses other accounts' files, so a misdirected file can't
be restored into the wrong account, but it would still expose that student's
data. Step 1 matters.

## Mode B: a missing snapshot

Admin Center → Data Guardian → **Overview** shows "Recovery required" when a
snapshot that existed is gone. **Mass recovery → Scan the database** lists
those accounts.

For one account, follow Mode A with a `restore_missing` plan
(`--plan --missing-only` in Data Guardian 0.3). The Account recovery page
accepts it: the preview says "Restore a missing snapshot", and the database
refuses it if a snapshot exists by then (`snapshot_exists`).

## Mode C: many missing snapshots

Only for snapshots that are missing. Existing data is never replaced here.

1. Rehearse first on a disposable Supabase project
   ([DISASTER_RECOVERY_RUNBOOK.md](DISASTER_RECOVERY_RUNBOOK.md), "Rehearsal").
2. On the Mac:
   ```sh
   node bin/dg.mjs recover --backup BACKUP_ID --identity "$HOME/DoOrDie-SecureKeys/recovery-pq.txt" --plan --missing-only --out "$HOME/DataGuardianRecovery"
   ```
3. Admin Center → Data Guardian → **Mass recovery**:
   - **Scan the database**, then **Compare with index.json** (the file next
     to the recovered files) to classify every account: healthy, snapshot
     missing, suspected corrupt, newer data now, identity missing, never
     synced.
   - Give an incident id (required) and a reason.
   - **Add signed recovery files**. Files that would replace data, and
     accounts that aren't missing, are skipped automatically.
   - **Dry run (preview each)**.
4. To execute, the server needs both `DATA_GUARDIAN_RECOVERY_ENABLED=true`
   and `DATA_GUARDIAN_MASS_RECOVERY_ENABLED=true` (redeploy after setting
   them). Confirm your password, type `RESTORE <n>`, then **Restore missing
   snapshots**. Each account is separate: one failure doesn't stop the rest.
   If the sign-in passes ten minutes, the run pauses; confirm again and run
   again. Finished accounts are skipped (each plan is used once).
5. Turn `DATA_GUARDIAN_MASS_RECOVERY_ENABLED` off again afterwards.

## Roll back a recovery

Admin Center → Data Guardian → **Recovery audit** → **Roll back** on an
executed account recovery. Give a reason and confirm your password. The
account returns to its pre-restore copy, with its current data kept as a
copy first. It refuses if the account changed since the recovery, or if the
pre-restore copy has been pruned (the server keeps the newest few copies per
account).

## After any recovery

1. Tell the student what was recovered and from which date.
2. Delete the plaintext files from the Mac:
   ```sh
   rm -rf "$HOME/DataGuardianRecovery"
   ```
3. If you turned execution on for this, set `DATA_GUARDIAN_RECOVERY_ENABLED`
   back to off in Vercel and redeploy.
4. Check **Recovery audit** and **Audit log** for the entries.

## When something is refused

| Message or code | Meaning | What to do |
| --- | --- | --- |
| `untrusted` | Signature not from the trusted key | Check `DATA_GUARDIAN_MANIFEST_PUBLIC_KEY` / `DATA_GUARDIAN_RECOVERY_PUBLIC_KEY` against the fingerprints in Recovery settings. Don't use the file. |
| `tampered` | The snapshot or the encrypted file doesn't match its hash | Make the file again from the backup; don't edit recovery files |
| `wrong_source` | A synthetic test backup, or another source label | Use a production backup |
| `wrong_account` | The file is for another account than the one selected | Select the right account, or make the right file |
| `identity_missing` | No account has this UUID | Stop. See [EMERGENCY_ADMIN_RECOVERY.md](EMERGENCY_ADMIN_RECOVERY.md) scenario B for the owner; a student must sign up again and can only restore their own new account's data |
| `snapshot_exists` / `snapshot_missing` | Wrong operation for the account's state | Use `replace` for an existing snapshot, `restore_missing` for a missing one |
| `conflict` (plan already used) | Each plan works once | Make a new plan |
| `recovery_disabled` | Execution is off on the server | Previews still work. Turn it on only for the recovery |
| `reauthenticate` | Your sign-in is older than ten minutes | Confirm your password again |
| "changed" result | The student saved after the preview | Preview again and compare |
| "expired" result | 15 minutes passed | Preview again |
| `safety_copy_failed`, `verification_failed` | The database couldn't keep the copy, or the read-back differed | Nothing changed. Check the database, then try again |
| File larger than 4.4 MB | Vercel's request limit | Pathway B ([DISASTER_RECOVERY_RUNBOOK.md](DISASTER_RECOVERY_RUNBOOK.md)) |
