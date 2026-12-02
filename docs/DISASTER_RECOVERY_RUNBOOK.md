# Disaster recovery runbook

For incidents bigger than one student's data. Keep a printed or offline
copy with the keys: most of it must work when the website is down.

Related: [DATA_GUARDIAN_RECOVERY.md](DATA_GUARDIAN_RECOVERY.md) (per-account
procedures), [EMERGENCY_ADMIN_RECOVERY.md](EMERGENCY_ADMIN_RECOVERY.md)
(Super Admin access), [BACKUP_COVERAGE_MATRIX.md](BACKUP_COVERAGE_MATRIX.md)
(what backups contain).

## What the owner must have, before any incident

| Item | Where | Without it |
| --- | --- | --- |
| age recovery identity (`recovery-pq.txt`) | The Mac, plus two offline copies | No backup can ever be opened |
| Recovery plan key (`recovery-plan-signing.pem`) | The Mac, plus an offline copy | Pathway A can't apply recoveries until a new key is made and set in Vercel |
| Supabase Dashboard access (project owner) | Password manager, with two-factor recovery codes | Nothing can be restored or re-granted |
| Google account owning the Drive folder | Password manager | Backups can't be downloaded |
| GitHub access to `DoOrDie-DataGuardian` | Password manager | No new backups; `dg` still runs from a clone |
| Vercel access | Password manager | The website can't be repointed |
| A clone of `DoOrDie-DataGuardian`, `npm ci` done, age 1.4.0 installed | The Mac | Clone again from GitHub |
| These documents | Printed or offline | — |

Check twice a year that the identity decrypts a recent backup
(`dg verify --backup latest --identity …`).

## Facts that shape every decision

- The Supabase Free plan has **no automatic database backups** and no
  point-in-time recovery. Data Guardian is the only backup of student data.
- Data Guardian backs up `public.chronicle_state` only: every account's
  snapshot, keyed by account UUID. Not sign-in identities, not Storage
  files, not the platform tables.
- Data Guardian never deletes or overwrites a backup in Drive. A backup taken
  after the damage doesn't replace the good ones; just pick an older one.
- Records are restored only into the account they came from (the same
  UUID). Nothing moves data between accounts.

## First 15 minutes, any incident

1. Write down the time you noticed, what you saw, and an incident id
   (`INC-YYYY-NNN`). Use it in every reason field.
2. Don't delete anything, in Supabase or Drive.
3. Find out how big it is (if the database is reachable), in the SQL Editor:
   ```sql
   select count(*) as accounts_ever_set_up from public.chronicle_accounts;
   select count(*) as snapshots_now from public.chronicle_state;
   select count(*) as missing
     from public.chronicle_accounts a
    where not exists (select 1 from public.chronicle_state s where s.user_id = a.user_id);
   select count(*) as blank from public.chronicle_state s where public.chronicle_is_blank(s.data);
   ```
4. Pick the scenario below.

## Scenario 1: a few accounts lost data

The project and the website work. Use
[DATA_GUARDIAN_RECOVERY.md](DATA_GUARDIAN_RECOVERY.md) Mode A or B, one
account at a time.

## Scenario 2: many snapshots missing, project intact

1. Find when it happened: Supabase → Logs, and the `chronicle_sync_events`
   of a few affected accounts:
   ```sql
   select user_id, event, device, version, created_at
     from public.chronicle_sync_events
    where user_id = 'AFFECTED_UUID' order by id desc limit 20;
   ```
2. Choose the newest backup from before that time (Admin Center → Backup
   history, or `node bin/dg.mjs list`).
3. Use [DATA_GUARDIAN_RECOVERY.md](DATA_GUARDIAN_RECOVERY.md) Mode C (Mass
   recovery, missing snapshots only). Rehearse first if you haven't.
4. Accounts that still have a snapshot but lost records (blank or
   overwritten) go through Mode A, one by one, after checking with the
   student.

## Scenario 3: the website or Vercel is down, the database is fine

Student data isn't at risk, and Data Guardian keeps working on its own
schedule. Fix or redeploy the website. If one student needs data back before
then, use Pathway B below.

## Scenario 4: the Supabase project is lost

1. **New project.** Supabase → New project (Free plan is fine). Note the URL,
   the anon key and the service-role key.
2. **Schema.** SQL Editor: run `supabase/schema.sql`, then every file in
   `supabase/migrations/` in filename order, including
   `20261225120000_data_guardian.sql`.
3. **Auth settings.** Authentication → URL configuration: the site URL and
   redirect URLs as before; email templates and providers as before. These
   aren't backed up anywhere: keep a note of them now.
4. **Vercel.** Update `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` for
   Production; keep the `DATA_GUARDIAN_*` variables; redeploy.
5. **Data Guardian.** Update the `DG_DATABASE_URL` secret for the new
   project's read-only `data_guardian_reader` role (Data Guardian
   `docs/SETUP.md`, Step 10), so new backups come from the new project.
6. **Super Admin.** Sign up, confirm, and run the bootstrap statement
   ([EMERGENCY_ADMIN_RECOVERY.md](EMERGENCY_ADMIN_RECOVERY.md), scenario A).
7. **Students.** Every student must sign up again: identities aren't backed
   up, so each gets a **new** UUID. Their old snapshots in the backups are
   keyed by the old UUIDs, and nothing in DoOrDie moves data between UUIDs.

   **Known gap.** Today's backups don't say which person an old UUID
   belonged to. A snapshot's profile name is not proof of identity. Don't
   assign an old snapshot to a new account on that basis. The future
   full-recovery work ([DATA_GUARDIAN_PROMPTS.md](DATA_GUARDIAN_PROMPTS.md),
   prompt 2) adds an encrypted identity map and a verified re-keying
   procedure. Until then, a student's data comes back only if they kept their
   own **Download my data** file (it restores into the same account only, so
   it too stays tied to the old UUID), or the owner and the student agree a
   verification and the owner records it in the incident notes before doing
   anything by hand.
8. Platform tables (reviews, changelog, announcements, settings, feedback,
   audit log) and Storage files (attachments, feedback screenshots) start
   empty. See [BACKUP_COVERAGE_MATRIX.md](BACKUP_COVERAGE_MATRIX.md).

## Pathway B: one account without the Admin Center

When the Admin Center can't be used (down, the snapshot is over 4.4 MB, or
signed plans aren't available yet).

**Preferred: the student restores it.** Make the file on the Mac
([DATA_GUARDIAN_RECOVERY.md](DATA_GUARDIAN_RECOVERY.md), Mode A), deliver it
securely, and the student uses Settings → Data → Restore from file.

**Owner only, Supabase SQL Editor.** When the student can't (for example the
website is down and the snapshot must be in place when it returns):

1. Copy the snapshot text out of the recovery file, exactly (this keeps
   large numbers intact; don't re-format it):
   ```sh
   node -e 'const t=require("fs").readFileSync(process.argv[1],"utf8").trimEnd();const i=t.indexOf(",\"data\":");if(i<0)throw new Error("not a recovery file");process.stdout.write(t.slice(i+8,-1))' "$HOME/DataGuardianRecovery/BACKUP_ID/STUDENT_UUID.json" | pbcopy
   ```
2. In the SQL Editor, check the account exists and look at what it has now:
   ```sql
   select id, email from auth.users where id = 'STUDENT_UUID';
   select version, updated_at, octet_length(data::text) as bytes, public.chronicle_counts(data) as counts
     from public.chronicle_state where user_id = 'STUDENT_UUID';
   ```
3. Run, in one go, pasting the snapshot between the `$snapshot$` markers:
   ```sql
   begin;
   -- Keep what is there now as a recovery copy first.
   select public.chronicle_keep_copy(s.user_id, s.version, s.data, 'before_restore')
     from public.chronicle_state s where s.user_id = 'STUDENT_UUID';
   insert into public.chronicle_state (user_id, data)
   values ('STUDENT_UUID', $snapshot$PASTE HERE$snapshot$::jsonb)
   on conflict (user_id) do update set data = excluded.data;
   select public.chronicle_log('STUDENT_UUID', 'restored', 'Supabase SQL Editor',
     (select version from public.chronicle_state where user_id = 'STUDENT_UUID'),
     '{"source":"data_guardian","pathway":"sql_editor","backupId":"BACKUP_ID","incident":"INC-YYYY-NNN"}'::jsonb);
   commit;
   ```
4. Check: `select version, public.chronicle_counts(data) from public.chronicle_state where user_id = 'STUDENT_UUID';`
   The counts should match the recovery file's.
5. Delete the plaintext files from the Mac.

Writes through the SQL Editor skip the Admin Center's checks (signed plan,
preview, typed confirmation) and its Recovery audit entry. Use it only when
Pathway A can't be used, and record what you did in the incident notes.

## Rehearsal (before turning on Mass recovery)

On a **disposable** Supabase project, never production:

1. Create it (the Free plan allows two projects) and run the schema and all
   migrations.
2. Point a Vercel **Preview** deployment (or a local `npm run dev` with a
   `.env.local`) at it, with `DATA_GUARDIAN_SOURCE_LABEL=rehearsal`,
   rehearsal keys of your own, and both execution switches on.
3. Sign up three test accounts, add a few journal entries in each.
4. Run Data Guardian against it from the Mac with `DG_SOURCE_LABEL=rehearsal`
   and a separate Drive folder.
5. Delete two snapshots in the rehearsal SQL Editor, then recover them with
   Mass recovery, and one account with Account recovery. Roll one back.
6. Write down the times taken. Delete the rehearsal project and its Drive
   folder.

The local browser tests (`npm run test:e2e:admin -- --data-guardian-only`)
already drive these flows against a mock database, but only a rehearsal
proves the real Supabase, Vercel and Drive steps.

## After the incident

- Turn `DATA_GUARDIAN_RECOVERY_ENABLED` and `DATA_GUARDIAN_MASS_RECOVERY_ENABLED`
  back off; redeploy.
- `rm -rf "$HOME/DataGuardianRecovery" "$HOME/DataGuardianCopies"`.
- If any key may have leaked: make a new one and replace it everywhere
  (manifest key: `dg-setup signing-key --force`, then `push-github`, then
  Vercel; recovery key: step 3 of
  [DATA_GUARDIAN_ADMIN_SETUP.md](DATA_GUARDIAN_ADMIN_SETUP.md); age identity:
  a new identity, new recipients, and keep the old identity for old backups).
- Write the incident notes: timeline, accounts affected (UUIDs only), backup
  used, what was restored, what couldn't be.
