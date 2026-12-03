# Echo & Focus and Data Guardian

Data Guardian backs up `public.chronicle_state`, the one row per account that holds all of a student's records. This release keeps it that way. Echo's saves go into that row through `chronicle_save`. Focus keeps its history in `profile.focus` and its credits in the journal, inside the same row. The snapshot's shape is unchanged (`STORE_VERSION` is still 20), so Data Guardian's backups, restores and compatibility checks are unaffected. The DoOrDie-DataGuardian repository was not changed.

## The new tables, which Data Guardian doesn't back up

| Table | Holds | If it were lost |
|---|---|---|
| `echo_receipts` | One row per Echo operation saved in the past 7 days: ids, record keys, fingerprints. No student records | Within minutes of the loss, a retry whose answer was lost could apply once more. An approval lives 15 minutes and only in the tab that showed it, so the window is small. The receipts inside the snapshot (`profile.echo.receipts`, also 7 days) still make the same request propose "already recorded" |
| `chronicle_recovery_marks` | Per account, how many times its data was put back, and when last | The count starts again from 0. It only matters for an approval given in the 15 minutes before a restore |

Both live in the same database as `chronicle_state`, so a whole-database restore from Supabase's own backups brings them back together with it.

## A restore and Echo

Every restore path logs to the sync trail, and the trail's trigger raises the account's recovery count: the app's own restore (`chronicle_restore`), Data Guardian's account recovery and its rollback, a confirmed replace, and a snapshot re-created after it went missing.

- **An approval given before the restore is never applied over the restored records.** The server answers `recovered`, and the workspace shows the review again on the records as they are now, saying they were restored. The student confirms again.
- **An operation saved before the restore is never applied again by a retry.** Its receipt still exists, so a retry with the same request is answered `replayed` and shown as "Already recorded". To add it back, the student enters it again: a new entry is a new request, proposed and confirmed afresh.
- **Pending work isn't replayed.** Echo keeps no queue: a save the server didn't take stays on screen as words to save again, and nothing retries it in the background.

Proven in `supabase/tests/echo_release.sql` (the restore, Data Guardian's events, a confirmed replace, the re-created row, and an operation saved before the restore) and in the release suite (a restore between review and Save).

## A restore and Focus

The session history and the journal's credit markers travel in the same snapshot, so a restore keeps them consistent. Restoring an older backup can make a credited session look creditable again. The device remembers it credited the session, and asks before crediting it a second time (`tests/focus-integrity.test.ts`, test 15). Focus writes nothing outside `chronicle_state`.

## What this release doesn't touch

Data Guardian's restricted operations, including Mass recovery's execution, stay as they were: off. No Data Guardian function, table, role or permission changed. The only link is the recovery count: Data Guardian's existing `restored` log entries now also raise it.
