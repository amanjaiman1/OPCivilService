# Project DISCOVER: final release report

Project DISCOVER is DoOrDie's What's new experience. It has three parts:
- `/discover` explains each release to students, with samples to try.
- Release Studio is where the owner prepares and publishes releases.
- The entry points bring students to it: Home's card, Help & feedback,
  Settings → Product updates, a Popup Studio announcement, and the public
  `/whats-new`.

The first release, **The Next Chapter**, covers PRs #86 to #111.

**State on 3 December 2026:** PR #113 is open on `feat/project-discover`,
built on `main` at `24813ef` (0 commits behind). Nothing is merged,
published or applied: no hosted SQL ran, no Vercel setting changed, and
production Discover is inactive. The final SHA, its CI runs and its Vercel
preview are recorded in the PR description.

## The four phases

| Phase | Delivered | Report |
| --- | --- | --- |
| 01 | Audit of #86 to #111, feature inventory, release notes, PR ledger, The Next Chapter's manifest, validator, availability, progress and announcement rules | [PHASE_01_REPORT.md](PHASE_01_REPORT.md) |
| 02 | The student workspace: overview, 7 chapters, All changes, closing, History; 11 demonstrations; 5 before/after pairs | [PHASE_02_REPORT.md](PHASE_02_REPORT.md) |
| 03 | Release Studio, the publication lifecycle, the migration, the entry points, `/whats-new` | [PHASE_03_REPORT.md](PHASE_03_REPORT.md) |
| 04 | Final readiness: audit, defects fixed, security and database checks, accessibility, performance, the owner's runbook, a second sample release | [PHASE_04_REPORT.md](PHASE_04_REPORT.md) |

## Inventory and coverage

- **PRs:** 24 released, 2 excluded (#90 and #109 are open). #112 and #114
  merged after the boundary and are left for the next release.
- **Catalog:** 59 inventory entries (48 in chapters, 3 in All changes, 4
  audit only, 4 superseded) and 39 release notes (20 for students).
- **Each PR:** where it reaches students is in
  [FINAL_FEATURE_COVERAGE.md](FINAL_FEATURE_COVERAGE.md).

## Requirements and defects

- **Requirements** ([FINAL_REQUIREMENTS_MATRIX.md](FINAL_REQUIREMENTS_MATRIX.md)):
  none is Missing or Incorrect. Two are Superseded and two Partially
  implemented. Four are Unverified because they need the hosted project,
  other browsers, real devices or screen readers.
- **Defects:** none is P0. Phase 04 found and resolved five P1 and seven P2
  (D-01 to D-12).
- **P1, all resolved:**
  - production needed a code change to activate;
  - off-mode soft 404s;
  - releases could retell or borrow features;
  - captions out of date after #112;
  - an undo instruction that would have removed Popup Studio's permissions.
- **Open:** one P2 (O-07: turn the announcement off before turning Discover
  off) and six P3.

## Tests

| Check | Result |
| --- | --- |
| `npm test` | 1271 / 1271 |
| `npm run test:db` | All pass, Release Studio's included |
| `tsc`, `npm run lint`, `check:classes`, `discover:validate` | Clean |
| `test:e2e:releases` (live build) | 23 / 23 with the evidence scenario; then 22 / 22 on the final code (the evidence scenario runs only with `--evidence`) |
| `test:e2e:discover` (preview build) | 28 / 28 |
| Regression e2e: accounts 24, theme 18, dock 21, popups 13, echo 25, focus 15, diary 30, goals 34, habits 35, roadmap 37, admin 37, intent 18, home 19, creator 10, release 20 | All pass |
| `test:e2e:loaders` | 22 / 23. "A quick page change shows nothing" fails the same way on `main` (O-04) |
| SEO audit (local) | 0 failures, 0 warnings |
| Accessibility | axe: 41 pages, 0 violations. 101 width and short-screen checks, none sideways |
| Production build with Discover off | Every Discover address a real 404; `/dashboard` and `/changelog` unaffected; no catalog text in client chunks |

The unit, database and static checks and the Release Studio suite ran on
the final code. The other browser suites ran on the Phase 04 code before
its last changes, which only reword Release Studio's archive confirmation
and its not-set-up note, plus comments and documents.
[PHASE_04_REPORT.md](PHASE_04_REPORT.md) lists which build each suite ran
on.

## Evidence

`docs/discover/evidence/phase04/`: 192 files, about 15 MB.
- Release Studio's stages and lifecycle.
- The student entry points, the announcement after writing, and `/whats-new`.
- The workspace at 10 sizes, in 4 themes, with reduced motion and the welcome's frames.
- Forced colours and 200% text.
- `a11y.json` and `checks.json`.

Earlier phases' evidence is in `phase02/` and `phase03/`.

## Security, database, backup, free tier

- **Security** ([FINAL_SECURITY_REVIEW.md](FINAL_SECURITY_REVIEW.md)): no
  open P0 to P2 security issue. Permissions are checked by the API and again
  in the database; content is validated; drafts never reach public reads.
- **Database:** one additive, idempotent migration. Read-only pre- and
  postflight scripts, and a tested removal script, are in `supabase/`.
- **Backup** ([FINAL_BACKUP_COMPATIBILITY.md](FINAL_BACKUP_COMPATIBILITY.md)):
  students' progress travels with their snapshots. Release Studio's tables
  rely on the owner's downloads.
- **Cost** ([FINAL_PERFORMANCE_REPORT.md](FINAL_PERFORMANCE_REPORT.md),
  [FINAL_FREE_TIER_REPORT.md](FINAL_FREE_TIER_REPORT.md)): off in
  production, it costs 2 to 3 KB of JavaScript on app pages. Live, it adds
  at most a few GB of transfer a month at 10,000 students. Supabase egress
  at that scale is dominated by ordinary sync.

## Deployment

[OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md) has the 20 steps.
[EMERGENCY_DISABLEMENT.md](EMERGENCY_DISABLEMENT.md) has the switches.
[FUTURE_RELEASE_GUIDE.md](FUTURE_RELEASE_GUIDE.md) covers the next release.
[RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md) lists what stands before each
step.

## Decisions

Hosted and physical-device verification is incomplete, so no decision is
an unconditional GO.

| # | Decision | Verdict | Conditions |
| --- | --- | --- | --- |
| 1 | Safe merge with Discover unpublished | **GO, conditional** | CI and Vercel green on the final SHA; `NEXT_PUBLIC_DISCOVER_MODE` unset or `off` in Production; a dump taken |
| 2 | Student Discover experience | **GO, conditional** | Verified in Chromium at 9 widths, 2 short screens and 4 themes. Before students see it: B-2 (Firefox, Safari), B-3 (real phones), B-4 (a screen reader) |
| 3 | Interactive demonstrations | **GO, conditional** | Each reads nothing and writes nowhere (tested). The same B-2 and B-3 checks on real devices |
| 4 | Release Studio | **GO, conditional** | B-1: the migration applied, between a passing preflight and postflight |
| 5 | Publication and revision management | **GO, conditional** | B-1. Archiving is final; use the narrower switches first |
| 6 | Popup Studio integration | **GO, conditional** | B-1. Pause the announcement before turning Discover off (O-07) |
| 7 | Public What's New | **GO, conditional** | B-1 and a published release. It stays out of search and the sitemap until a public release is shown |
| 8 | Future release preparation | **GO, conditional** | Shown at unit level with a second sample release. Its facts must be written for real, and it hasn't been walked through Release Studio in a browser |
| 9 | Production activation | **NO-GO today** | Becomes GO when B-1 to B-4 are cleared ([RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md)) |
