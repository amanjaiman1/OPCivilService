# Discovery progress

How a student's progress through a release is kept, read and counted.

## The record

Each student's own synced snapshot (`chronicle_state.data`) carries
`profile.discover[<release id>]`:

| Field | Meaning |
| --- | --- |
| `v` | The release revision the record was last written against |
| `status` | `started` or `completed` |
| `at` | When it last changed |
| `chapters` | Chapters marked explored (a set, sorted) |
| `resume` | Where "Continue exploring" opens |
| `seen` | The highest announcement revision explored or dismissed |

About 150 bytes per release. Only the student's own clicks write it
("Mark explored and continue", "Finish exploring", dismissing the
announcement); opening a page marks nothing. At most 24 releases and 24
chapters per record are kept (`MAX_RELEASE_RECORDS`, `MAX_CHAPTERS`). Two
devices are merged field by field (`mergeDiscoverRecords`, mirrored in
`lib/sync/merge.ts`). The demo keeps it in memory only.

## What students see from it

`discoverStatus` (`lib/discover/progress.ts`):

- **new**: no record → Home: **Explore what's new**
- **started** → **Continue exploring**, opening the resume chapter
- **completed** (every current chapter explored, or the record is at the current revision) → **Revisit the update**, quieter
- **updated** (completed earlier, chapters added since) → **Continue exploring**, marked New

A content correction keeps everyone where they were. A new experience
revision raises the announcement revision: a student whose `seen` is
lower is invited back once by the announcement, while their card still
says what they have explored.

## What Release Studio counts

`platform_admin_discover_insights` scans `chronicle_state` for records of
the release: opened, explored all, still exploring, dismissed, and per
chapter. Staff are excluded; under 5 shows as "fewer than 5"; kept 10
minutes; refreshed at most once a minute.

Measured in PGlite with the real migrations and rows of about 20 KB of
other study data each (`.echo-cache/insights-bench.mts`, local only):

| Students | Fresh count | Cached |
| --- | --- | --- |
| 100 | 6 ms | 1 ms |
| 1,000 | 13 ms | 1 ms |
| 10,000 | 109 ms | 1 ms |

Real rows are larger (Echo's zero-cost report measured 40 KB to 586 KB), so
a fresh count on Supabase reads more; it runs only when an administrator
opens the figures, at most once a minute.
