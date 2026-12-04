# Project DISCOVER, Phase 04 report

Final readiness for PR #113 (branch `feat/project-discover`), checked
against `main` at `24813ef`. The final results are in
[FINAL_RELEASE_REPORT.md](FINAL_RELEASE_REPORT.md).

What stayed untouched:
- No new PR and no merge.
- The Next Chapter isn't published, and production Discover is inactive.
- No hosted SQL ran, and no production setting changed.
- No new dependency or paid service.
- #90, #109, the Dock and Data Guardian weren't changed.

## What Phase 04 changed

| Id | Change | Files |
| --- | --- | --- |
| D-01 | Production turns Discover on only with `NEXT_PUBLIC_DISCOVER_MODE=live`; `preview` is refused there; anything unknown is off | `scripts/discover-mode.mjs`, `src/lib/discover/mode.ts`, `.env.example` |
| D-02 | Where Discover is off, its addresses are real 404s before any page runs | `next.config.mjs` |
| D-03 | A release may present only features and notes from its own PRs | `src/lib/discover/validate.ts` |
| D-04 | INTENT's captions say the pages were redesigned since (#112); phone images recaptured | `src/lib/discover/evidence.ts`, `public/discover/evidence/*-phone.webp` |
| D-05, D-09 | Nothing scrolls sideways at 320 px: Release Studio's editor, chapter steps, samples, the rail, Home's card | `editor.tsx`, `discover.module.css`, `home-card.tsx` |
| D-06 | `/whats-new` stays out of search unless a public release is shown | `src/app/(marketing)/whats-new/page.tsx` |
| D-07 | The audit log says "in review" or "published, next revision in review", not "draft/draft" | `platform_discover_state()` in the migration |
| D-08, D-10 | New e2e scenarios: the announcement waits while the diary is open; offline progress; sign-out leaves nothing behind | `tests/e2e/release-studio.e2e.mjs` |
| D-11 | A tested script to remove the migration, restoring Popup Studio's permission matrix (the earlier undo note would have removed it) | `supabase/rollback/discover_release_studio_down.sql` |
| D-12 | Archiving says it is final; the guides offer narrower switches first | `stage-publication.tsx` |
| — | Read-only preflight and postflight checks for the hosted project | `supabase/checks/discover_preflight.sql`, `discover_postflight.sql` |
| — | Code comments, Release Studio's not-set-up note and the migration header point to the owner's guide | Several files |

New tests:
- `tests/discover-sql-checks.test.ts` (4): preflight, postflight, read-only, the removal script.
- `tests/discover-security.test.ts` (8): permissions, cross-site requests, forged ids, stale publications, bodies, content, the preview frame, public reads.
- `tests/discover-future-release.test.ts` (7), with `tests/fixtures/discover/next-release.ts`.

Updated tests: `discover-manifest`, `discover-workspace`, `discover-integration`, `discover-studio`.

The Release Studio suite's last scenario (no console error anywhere) failed once on the final code: the offline scenario's expected "Failed to fetch RSC payload" message arrived after that scenario had cleared it. Expected messages are now ignored whenever they arrive, and the rerun passed.

Tools:
- `scripts/discover/a11y-audit.mjs`: axe, widths, forced colours, 200% text.
- `scripts/discover/evidence.mjs --out=phaseNN`.
- `test:e2e:releases -- --evidence=<folder>`.

## Test runs

| Suite | Result | Build |
| --- | --- | --- |
| `npm test` | 1271 / 1271 | Final code |
| `npm run test:db` | All pass | Final code |
| `tsc`, lint, `check:classes`, `discover:validate` | Clean | Final code |
| `test:e2e:releases` | 23 / 23 with `--evidence`; 22 / 22 on the final code, without the evidence scenario | Live |
| `test:e2e:discover` | 28 / 28 | Preview |
| accounts 24, theme 18, dock 21, popups 13, focus 15, diary 30, goals 34, habits 35, roadmap 37, admin 37 | All pass | Preview |
| echo | 25 / 25 | Preview. A rerun passed after one failure caused by the UTC date changing at midnight during the run |
| intent | 18 / 18 | Development server |
| home 19, creator 10 | All pass | Production environment |
| release | 20 / 20 | Echo on |
| loaders | 22 / 23 | Preview. "A quick page change shows nothing" fails on `main` too (O-04) |
| SEO audit | 0 failures, 0 warnings | Local |
| Accessibility audit | axe 41 pages, 0 violations; 101 layout checks pass; forced colours pass; 200% text: one P3 (O-01) | Preview |

The suites marked Preview, Production environment, Echo on and
Development server ran on the Phase 04 code before its last changes. Those
changes only reword two Release Studio notes, plus comments and documents.

**Production comparison:** both builds with `VERCEL_ENV=production`.
`/dashboard` 348 → 351 kB; `/settings`, `/goals` unchanged; `/habits`,
`/diary`, `/roadmap` +2 kB; shared 104 kB both
([FINAL_PERFORMANCE_REPORT.md](FINAL_PERFORMANCE_REPORT.md)).

## Evidence

`docs/discover/evidence/phase04/`: 192 files, about 15 MB, JPEG at
quality 68. The folders are `desktop/`, `phone/`, `themes/`, `widths/`,
`motion/` and `a11y/`. Release Studio and student shots sit at the top
level, with `a11y.json`, `checks.json` and `run.json`.

## Documents

New:
- [FINAL_RELEASE_REPORT.md](FINAL_RELEASE_REPORT.md)
- [FINAL_REQUIREMENTS_MATRIX.md](FINAL_REQUIREMENTS_MATRIX.md)
- [FINAL_FEATURE_COVERAGE.md](FINAL_FEATURE_COVERAGE.md)
- [FINAL_SECURITY_REVIEW.md](FINAL_SECURITY_REVIEW.md)
- [FINAL_ACCESSIBILITY_REVIEW.md](FINAL_ACCESSIBILITY_REVIEW.md)
- [FINAL_PERFORMANCE_REPORT.md](FINAL_PERFORMANCE_REPORT.md)
- [FINAL_FREE_TIER_REPORT.md](FINAL_FREE_TIER_REPORT.md)
- [FINAL_BACKUP_COMPATIBILITY.md](FINAL_BACKUP_COMPATIBILITY.md)
- [RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md)
- [OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md)
- [FUTURE_RELEASE_GUIDE.md](FUTURE_RELEASE_GUIDE.md)
- [EMERGENCY_DISABLEMENT.md](EMERGENCY_DISABLEMENT.md)
- this report
- an index, [README.md](README.md)

Earlier documents that the final ones replace are marked superseded at the
top, with a pointer.

## Limits

- **Browsers:** Chromium only. Firefox and WebKit can't run in this sandbox:
  their system libraries can't be installed, because there is no package
  manager and the system is read-only.
- **Devices:** no physical device and no screen reader.
- **Hosted services:** nothing hosted was touched. The migration's checks
  ran on PGlite only.

These are the activation blockers B-1 to B-4 in
[RELEASE_BLOCKERS.md](RELEASE_BLOCKERS.md).
