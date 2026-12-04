# Backup and recovery (Phase 03)

> The final record is [FINAL_BACKUP_COMPATIBILITY.md](FINAL_BACKUP_COMPATIBILITY.md); the steps below still hold.

## What Data Guardian covers

Data Guardian backs up students' preparation snapshots (`chronicle_state`).
That includes each student's Discover progress (`profile.discover`), so
progress is restored with everything else.

It does **not** back up Release Studio's three tables
(`platform_discover_releases`, `platform_discover_revisions`,
`platform_discover_insights`), like the other platform tables
([../BACKUP_COVERAGE_MATRIX.md](../BACKUP_COVERAGE_MATRIX.md), updated). The
project is on the Supabase Free plan, with no automatic database backups.

## The owner's copies

- **Download the working copy** (Publication stage) saves the editable release as JSON.
- Each published revision has a download button: the exact manifest students read.
- The code catalog keeps every release prepared in code (`src/lib/discover/releases/`).

Keep the downloaded files with the release's pull request or in the owner's
off-site folder after each publication.

## If the tables are lost

1. Students see no release (entry points draw nothing, `/discover` and
   `/whats-new` answer as "nothing published"). Nothing breaks; this is the
   fail-closed state.
2. Apply the migration again if needed, create the release from the
   catalog or **Import a manifest** (the downloaded revision), submit,
   preview, publish. Revision numbers start again at 1.
3. Students' progress is in their own records and still matches the release
   by its id; nobody's progress is lost.
4. The figures are counted again from `chronicle_state`.

## Fail-closed behaviour

- Migration missing: the Admin Center has no Release Studio entry (its
  permissions come from the database); if only some functions are missing,
  Release Studio says it isn't set up. Students see nothing.
- Database unreachable while the site runs: published pages keep their last
  good copy; a page never built answers 500 (crawlers retry) instead of
  "gone".
- A malformed answer is read as no release, never a broken page
  (`readSummary`, `readSnapshot`, `readPublicView`).
