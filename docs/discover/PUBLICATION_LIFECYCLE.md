# Publication lifecycle (Phase 03)

## States

```
Draft ──submit──▶ Review ──publish──▶ Published ──archive──▶ Archived
  ▲                 │                     │
  └────return───────┘                     └─ the working copy is a draft again,
                                             for the next revision
```

- **Draft**: editable; saves itself. Only a working copy that passes every check can be submitted.
- **Review**: read-only. Publishing needs a release in review.
- **Published**: students read the current revision; the working copy goes back to Draft for the next revision.
- **Archived**: off every student page and `/whats-new`; revisions kept; read-only. Can't be published again.
- A never-published draft can be deleted. Nothing published can.

## Kinds of publication

| Kind | When | Announced again? |
| --- | --- | --- |
| New release | The first publication | Yes (announcement revision = 1) |
| Content correction | Later, only when the structure is unchanged (same chapters in the same order, same features and roles, layouts, demonstrations, gallery and notes: `structureKey`) | **Never**: the announcement revision stays |
| New experience revision | Later, whatever changed | Yes: the announcement revision becomes this revision, so students who finished an earlier one are invited back once |
| Rollback | A Super Admin brings back an earlier revision's frozen content, with a reason | Never |

A rollback is a new revision (kind `rollback`, `restored_from`) that copies
the target's snapshot. The target's manifest must still pass today's checks
and its content fingerprint must match what was stored. The working copy is
kept as it was.

## What a revision freezes

The words, chapters, gallery and notes (the snapshot, up to 400 KB; The Next
Chapter is 55,000 bytes, fingerprint `6c1b9d79a3316845`). The database
trigger `platform_discover_revision_frozen` refuses any update to a stored
revision. Availability is not frozen: each feature's "use it yourself" is
worked out from the running version when the page is drawn, so a feature
retired since shows as retired rather than offered.

## What publishing checks

On the server (`planPublication`), then again in the database
(`platform_admin_discover_publish`), in one transaction with the audit entry:
a Super Admin (`releases.publish`); the release in review; the version the
owner looked at; the fingerprint of what was previewed; the title typed to
confirm; the kind allowed for this revision; no overlap with the pull
requests of another published release; the snapshot's size. Then every
cached page that reads releases is cleared (`revalidateTag("platform-discover")`)
and every open app reloads its entry points (the `discover` live area).

## Evidence

`tests/e2e/release-studio.e2e.mjs` walks the whole cycle in a browser: draft
from the catalog, review and back, preview, publish (revision 1, release),
correction (revision 2, announcement revision 1), experience revision
(revision 3, announcement revision 3), rollback to 1 (revision 4, restored
from 1, same fingerprint, announcement revision 3), archive. The database
half is `supabase/tests/discover_release.sql`.
