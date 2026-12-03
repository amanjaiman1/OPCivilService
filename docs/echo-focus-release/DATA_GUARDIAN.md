# Echo & Focus and Data Guardian

Data Guardian backs up `public.chronicle_state`, the one row per account that holds all of a student's records. This release keeps it that way. Echo's saves go into that row through `chronicle_save`. Focus keeps its history in `profile.focus` and its credits in the journal, inside the same row. The snapshot's shape is unchanged (`STORE_VERSION` is still 20), so Data Guardian's backups, restores and compatibility checks are unaffected. The DoOrDie-DataGuardian repository was not changed.

## What the backups don't hold

| Table or setting | Holds | If it were lost |
|---|---|---|
| `echo_receipts` | One row per Echo operation saved in the past 7 days: ids, record keys, fingerprints. No student records | A retry of a save made before the loss is no longer recognised by the server. The version check still stops a retry that comes after another save, and the receipts inside each snapshot (`profile.echo.receipts`, also 7 days) still make the same words propose "Already recorded". Step 2 below rebuilds the table from those |
| `chronicle_recovery_marks` | Per account, how many times its data was put back, and when last | Counts start again. A device holding the old count is refused once and asked to confirm again, because the server takes only the account's exact count; a device whose old count happens to equal the new one isn't. Step 1 below moves every count past any earlier one |
| The five Echo and Focus settings in `platform_settings` | Who sees Echo, typed, voice, saving, Focus | They fall back to their defaults: everything off. Turn them on again by the rollout stages (OWNER_GUIDE.md section 4) |
| `platform_admin_audit_log` entries for those settings | Who changed which control, and when | The history of changes is gone; the controls themselves are as above |

All of these live in the same database as `chronicle_state`.

## After a restore of the whole database

This applies when the database itself is put back: a `pg_dump` restored, a paid plan's backup or point-in-time recovery, or a new project rebuilt from the migrations with every account restored by Data Guardian. It doesn't apply to Data Guardian restoring some accounts in a working database: those restores raise the count by themselves (next section).

Run both steps in the SQL editor while **Saving to accounts** is off, then check, then turn saving back on. Both are the exact statements `supabase/tests/echo_release.sql` runs and checks.

**Step 1: every account's recovery count past any it has had.** Every Echo approval given before the restore is then refused once (`recovered`), and the student confirms it again on the restored records. Uses the clock, so it lands above any count issued before, however far back the database went:

```sql
insert into public.chronicle_recovery_marks as m (user_id, recovery, recovered_at)
select s.user_id, (extract(epoch from clock_timestamp()) * 1000)::bigint, now()
  from public.chronicle_state s
on conflict (user_id) do update
   set recovery = greatest(m.recovery + 1, excluded.recovery), recovered_at = now();
```

**Step 2: the past week's receipts, rebuilt from the receipts each snapshot carries.** A retry of a save recorded in a restored snapshot is then answered "replayed" again. It only adds rows and never replaces one:

```sql
insert into public.echo_receipts (user_id, operation_id, batch_id, record_key, fingerprint, source, state_version, committed_at)
select s.user_id, x.r ->> 'id', 'eb_rebuilt',
       left(coalesce(nullif(x.r ->> 'r', ''), x.r ->> 'id'), 300),
       left(coalesce(nullif(x.r ->> 'f', ''), 'absent'), 200),
       'typed', s.version, x.at
  from public.chronicle_state s
 cross join lateral (
   select e.value as r,
          case when e.value ->> 'at' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}' then (e.value ->> 'at')::timestamptz end as at
     from jsonb_array_elements(case when jsonb_typeof(s.data #> '{profile,echo,receipts}') = 'array'
                                    then s.data #> '{profile,echo,receipts}' else '[]'::jsonb end) e
    where jsonb_typeof(e.value) = 'object'
 ) x
 where jsonb_typeof(x.r -> 'id') = 'string' and x.r ->> 'id' ~ '^[0-9a-f]{22}$'
   and x.at > now() - interval '7 days'
on conflict (user_id, operation_id) do nothing;
```

The rebuilt rows say `typed` and batch `eb_rebuilt`, because a snapshot doesn't keep either. Nothing reads those two columns to decide anything.

**Check, read-only:**

```sql
select count(*) as accounts, min(recovery) as lowest_count from public.chronicle_recovery_marks;  -- every account; a 13-digit count
select count(*) as receipts, max(committed_at) as newest from public.echo_receipts;
select public.platform_settings_current() ->> 'echo_execution' as saving;                       -- false until you turn it on
```

If only one of the two tables was lost, run only its step. Running a step twice is harmless: step 1 asks for one more confirmation, step 2 adds nothing the second time.

The ordinary sync's own behaviour after a whole-database restore is outside this release and unchanged by it. These steps cover what the release adds.

## A restore and Echo

Every restore path in a working database logs to the sync trail, and the trail's trigger raises the account's recovery count: the app's own restore (`chronicle_restore`), Data Guardian's account recovery, its rollback, and its restore of a missing account, a confirmed replace, and a snapshot re-created after it went missing.

- **An approval given before the restore is never applied over the restored records.** The server answers `recovered`, and the workspace shows the review again on the records as they are now, saying they were restored. The student confirms again.
- **An operation saved before the restore is never applied again by a retry.** Its receipt still exists, so a retry with the same request is answered `replayed` and shown as "Already recorded". To add it back, the student enters it again: a new entry is a new request, proposed and confirmed afresh.
- **A restore from a file the student keeps** (Settings → Data → Restore backup) is an ordinary save, unless the file has fewer records than the account. Then the cloud holds it, and confirming it counts as a recovery like the others. As an ordinary save it doesn't raise the count; it changes the version, so an approval pending in another tab or device meets a conflict and is worked out again on the restored records. An addition carries over as it would after another device's save, and the outcome says the records had changed.
- **Pending work isn't replayed.** Echo keeps no queue: a save the server didn't take stays on screen as words to save again, and nothing retries it in the background.

Proven in `supabase/tests/echo_release.sql` (the restore, Data Guardian's events, a confirmed replace, the re-created row, an operation saved before the restore, a count from before the database went back, and both steps above) and in the release suite (a restore between review and Save).

## A restore and Focus

The session history and the journal's credit markers travel in the same snapshot, so a restore keeps them consistent. Restoring an older backup can make a credited session look creditable again. The device remembers it credited the session, and asks before crediting it a second time (`tests/focus-integrity.test.ts`, test 15). Focus writes nothing outside `chronicle_state`.

## What this release doesn't touch

Data Guardian's restricted operations, including Mass recovery's execution, stay as they were: off. No Data Guardian function, table, role or permission changed. The only link is the recovery count: Data Guardian's existing `restored` log entries now also raise it. Data Guardian's own browser and database suites pass on this branch (admin suite 37/37, `data_guardian.sql`).
