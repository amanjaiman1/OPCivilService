# Project DISCOVER, Phase 03 report

Release Studio, the publication lifecycle, and the release's place across
the app, in PR #113 (branch `feat/project-discover`). Nothing is active in
production, the migration is applied nowhere, and The Next Chapter is not
published.

## What was built

- **Release Studio** at `/admin/releases`, in the Admin Center's Publishing
  section: overview (published now, figures, drafts, earlier, archived,
  needs a look, recent changes), **Create a release** (from the catalog or
  an imported manifest), and an editor in six stages
  ([RELEASE_STUDIO_IMPLEMENTATION.md](RELEASE_STUDIO_IMPLEMENTATION.md)).
- **Lifecycle**: Draft → Review → Published → Archived; New release,
  Content correction, New experience revision, rollback; frozen revisions
  ([PUBLICATION_LIFECYCLE.md](PUBLICATION_LIFECYCLE.md)).
- **Entry points**: Home's card, Help & feedback, Settings' Product updates,
  the Popup Studio announcement, `/discover`, the public `/whats-new`
  ([ECOSYSTEM_INTEGRATION.md](ECOSYSTEM_INTEGRATION.md)).
- **Database**: three tables, 14 functions, three permissions
  ([DATABASE_AND_RLS.md](DATABASE_AND_RLS.md)).
- **Modes**: `off` (production), `preview` (the owner's), `live`.

## Tests

| Check | Result |
| --- | --- |
| `npm test` | 1252 / 1252 (new: `discover-studio` 21, `release-studio-api` 11) |
| `npm run test:db` | all pass, including "All release studio checks passed" |
| `tsc`, `npm run lint`, `check:classes`, `discover:validate` | clean |
| `test:e2e:releases` (new, live build) | 21 / 21 |
| On the final code (preview build): discover 28, accounts 24, dock 21, popups 13, admin 37 | all pass |
| On an earlier Phase 03 build, before the gate and the popup host's sync check: theme 18, echo 25, focus 15, diary 30, goals 34, habits 35, roadmap 37 | all pass |
| `test:e2e:loaders` | 22 / 23: "a quick page change shows nothing" fails the same way on `main` (24813ef) in this sandbox, so it predates DISCOVER |
| `test:e2e:creator` | needs its own production build (it failed only when reusing the preview build) |

## Evidence

`docs/discover/evidence/phase03/` (51 files, from `npm run test:e2e:releases -- --evidence`):

- Studio: `studio-overview-empty`, `studio-create`, `studio-identity`, `studio-inventory`, `studio-experience`, `studio-availability`, `studio-preview-desktop`, `studio-preview-phone`, `studio-publication-ready`, `studio-publish-confirm`, `studio-published`, `studio-overview-published`, `studio-overview-figures`, `studio-revisions`, `studio-overview-archived`, `studio-not-set-up`.
- Students: `student-home-card`, `student-home-card-continue`, `student-home-card-explored`, `student-help-entry`, `student-settings-updates`, `student-settings-history`, `student-popup-desktop`, `student-popup-phone` (reduced motion).
- Public: `public-whats-new-desktop`, `-phone`, and full-page versions.
- Variants: `theme-{lavender,light,dark,crimson-liquid-glass}-{home-card,studio-overview,studio-publication}`, `phone-*`, `keyboard-home-card`, `reduced-transparency-home-card`, `reduced-motion-discover`.

## Performance and the free tier

Production (Discover off) against `main` (24813ef), same environment:

| Route | main | Phase 03, off |
| --- | --- | --- |
| `/dashboard` first load | 348 kB | 351 kB |
| `/settings` | 375 kB | 375 kB |
| `/goals`, `/habits`, `/roadmap` | 397 / 368 / 379 kB | 397 / 370 / 381 kB |
| Shared by all | 104 kB | 104 kB |

The entry points' code is gone from that build (`gate.ts`): no Home card,
Help row, Product updates or announcement rules ship. What remains is small:
the summary provider, the work-in-progress holds, audit labels, and Phase
02's sync merge of progress records (about 2 KB on the dashboard by module).
The gate took 2 kB off `/dashboard` and `/settings` against the first
Phase 03 build.

Where Discover is on (preview build, one release):

| Measure | Value |
| --- | --- |
| Summary added to every app page | HTML +289 B gzip, RSC +464 B gzip (`/dashboard`) |
| `/discover` | 5.27 kB route JS, 371 kB first load (Phase 02: 24 kB, 368 kB) |
| Release Studio | `/admin/releases` 5.63 kB / 255 kB; `/admin/releases/[id]` 19.5 kB / 272 kB; `/release-preview` 3.57 kB / 195 kB |
| `/whats-new` | 242 B route JS / 114 kB; HTML 152 KB raw, 27.7 KB gzip |
| Manifest / snapshot / public view / preview pages | 11,239 B / 55,000 B / 17,628 B / 114,092 B |
| Progress record | about 150 B per release per student |
| Database | about 80 KB releases table, 48 KB revisions, 32 KB figures with one release (PGlite) |
| Admin requests | list 1; editor 2 (release, reference); 1 check per pause in typing; 1 save per 10 s at most; publish 1 |

Estimates for live mode (Vercel Hobby: 100 GB Fast Data Transfer, 1M
function invocations, about 200,000 ISR write units of 8 KB):

| Students | Extra transfer a month (30 page loads a day each, +0.46 KB) | ISR writes a month | Figures scan |
| --- | --- | --- | --- |
| 100 | 0.04 GB | about 23,000 units | 6 ms |
| 1,000 | 0.4 GB | about 23,000 units | 13 ms |
| 10,000 | 4.1 GB | about 23,000 units | 109 ms |

ISR writes don't grow with students: in live mode every app page is
rebuilt at most once a day (the cache's safety net) and once per
publication. Supabase egress for students is zero: the server reads the
releases, cached. The one cost that grows with students is the figures
scan, run only on request.

## Decisions

- Cache: a day, cleared by every Studio change students could see. Five
  minutes would have rebuilt every app page up to 288 times a day.
- An unknown `/discover` address is the not-found page with status 200: it
  is resolved inside the app's loading boundary. `/whats-new/<unknown>` is a
  real 404.
- The announcement double-checks the account's latest progress before
  showing (another device may have explored it).
- "Joined after the release" compares setup's date (no time): a student who
  finishes setup on the release's own day is treated as having joined
  before it.

## Limitations

- Migration applied nowhere; Release Studio appears only where it is (its
  permissions come from the database).
- Release Studio's tables aren't in Data Guardian; download revisions.
- No scheduling. Admin audit metadata shows "→" as a box in some fonts.
- Figures are on request; real rows make the scan slower than measured.

## Phase 04

Done: [PHASE_04_REPORT.md](PHASE_04_REPORT.md). Deployment:
[OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md).
