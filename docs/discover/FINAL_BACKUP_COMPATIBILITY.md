# Final backup compatibility

How Discover's data fits the existing backups, and what the owner keeps by
hand. Data Guardian itself was not changed by this PR. Supersedes
[BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md) as the final record (that
file's steps still hold).

## What holds Discover's data

| Data | Where | Backed up by | If lost |
| --- | --- | --- | --- |
| A student's progress (`profile.discover.<release>`: revision, status, chapters, resume point, announcement seen) | The student's snapshot (`chronicle_state`), on each device and in the cloud row | Data Guardian, the server's recovery copies, Download and Restore from file: whatever carries the snapshot carries it | The student may be invited once more, or resume from the first chapter. Nothing of their preparation is affected |
| Releases, working copies, revisions, figures | `platform_discover_releases`, `platform_discover_revisions`, `platform_discover_insights` | **Not** Data Guardian (it covers `chronicle_state` only, like every platform table). The owner's downloads | Students see no release (fail closed) until the owner imports a revision again |
| The Next Chapter as prepared in code | `src/lib/discover/releases/the-next-chapter.ts` | Git | Restore from the repository |
| The announcement | A Popup Studio campaign | Not backed up (already documented for Popup Studio) | Create the announcement again from the release |

## Compatibility checks

| Case | What happens | Why |
| --- | --- | --- |
| Restoring a snapshot made before Discover existed | No `profile.discover`: the student is treated as not having explored. No error | Progress is optional in the profile type (`discover?: DiscoverRecords`) |
| Restoring a snapshot with progress | Progress comes back with the rest | Restore from file checks `profile` is an object and keeps its fields; Data Guardian restores the snapshot whole |
| A damaged or hand-edited progress record | The bad record is dropped; the rest of the profile is untouched | `progress.ts` reads strictly (`tests/discover-progress.test.ts`, "anything malformed is dropped") |
| Two devices changed the same record | Both devices' chapters are kept, with the newer revision, completion and the higher announcement seen | `lib/sync/merge.ts`, checked equal to `progress.ts`'s rule (`tests/discover-merge.test.ts`) |
| A device offline while exploring | The record stays on the device and reaches the account once back online | e2e offline scenario (D-10) |
| Signing out mid-chapter | The next account on the browser starts with none of it | Same scenario |
| A snapshot restored into a build where Discover is off | The record is kept untouched and unused | Nothing reads it there |
| A restore across accounts | Refused, as for any snapshot | `backup-file.ts`: a file naming another account is refused |
| Size | About 150 B per release per student, at most 24 releases kept | `progress.ts` cap |

## The owner's copies

After each publication:
1. Release Studio → the release → Publication → **Download the working copy**.
2. In the revision list, download the published revision: the exact manifest students read.
3. Keep both with the release's pull request or in the off-site backup folder.

The project is on the Supabase Free plan, which has no automatic database
backups. Before applying the migration, take a dump
([OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md) step 1).

## Recovering Release Studio

If the three tables are lost or damaged:
1. Students see nothing: entry points draw nothing, and `/discover` and
   `/whats-new` answer as "nothing published". Nothing breaks.
2. Apply the migration again if needed. It is idempotent.
3. Release Studio → **Create a release** → **Import a manifest** (the
   downloaded revision), or start from the catalog. Then submit, preview and
   publish. Revision numbers start again at 1.
4. Students' progress is in their own records and still matches the
   release by its id. Nobody's progress is lost.
5. The figures are counted again from `chronicle_state` on request.
