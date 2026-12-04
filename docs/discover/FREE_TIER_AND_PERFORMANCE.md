# Free tier and performance

> **Superseded** by [FINAL_PERFORMANCE_REPORT.md](FINAL_PERFORMANCE_REPORT.md) and [FINAL_FREE_TIER_REPORT.md](FINAL_FREE_TIER_REPORT.md). Phase 01's design figures below (for example "one Platform setting" in Phase 03) describe plans that Phase 03 replaced with Release Studio's tables. Kept as a record.

These figures come from builds and measurements in this sandbox on 3 December 2026. Estimates multiply measurements by stated assumptions. None of this promises that any level of use fits a free plan.

## Plan limits used

As recorded, with sources, in `docs/echo-focus-release/FREE_TIER.md` (checked 3 December 2026):

- **Supabase Free:** 500 MB of database, 5 GB of egress plus 5 GB of cached egress a month. Supabase meters data sent out, not data received.
- **Vercel Hobby:** the first 100 GB of Fast Data Transfer a month.
- **GitHub Actions:** free on standard runners for this public repository.

## Phase 01's effect on the app today: none

**Baseline:** a production build of `main` at `2be0977`, taken before any Discover file existed. **Branch:** the same build command on this branch. The command, for both:

```bash
env $(node scripts/mock-supabase.mjs --print-env | xargs) NEXT_TELEMETRY_DISABLED=1 \
  MOCK_APP_URL=http://localhost:3100 NEXT_PUBLIC_FOCUS_MODE=on npx next build
```

| | Baseline (`main`) | This branch |
| --- | --- | --- |
| Route table (size and first-load JS of every route) | saved | **byte-identical** (`diff` of the two tables is empty) |
| First-load JS shared by all | 104 kB | 104 kB |
| Client chunks | 214 files, 5,491,427 bytes | 214 files, 5,491,427 bytes |
| Client chunks containing Discover code | — | 0 (searched for its ids) |
| Incremental JavaScript on any route | — | **0 bytes** |

Nothing imports `src/lib/discover`, which a test asserts, so the bundler leaves it out entirely. Phase 01 adds:
- no database request, storage, background timer, polling or live-update listener;
- no image, video or font;
- no dependency.

## What Phase 02 will load, measured now

Each module was bundled with its dependencies by esbuild 0.28 (minified, ESM, browser), then `gzip -9`. Next's chunking will differ, and code already in the shared chunks (`lib/features`, `lib/theme`) won't be loaded twice, so real increments will be the same size or smaller.

| Module | Minified | Gzipped | Load when |
| --- | --- | --- | --- |
| `availability.ts` | 4.6 KB | 1.5 KB | Entry points (Home card, Help, Settings) |
| `progress.ts` | 3.7 KB | 1.5 KB | Entry points |
| `eligibility.ts` (with Popup Studio's `delivery.ts`) | 2.1 KB | 1.0 KB | The announcement check |
| `integration.ts` | 7.3 KB | 2.4 KB | Entry points and the workspace |
| `presentation.ts` | 1.1 KB | 0.6 KB | The workspace |
| `studio.ts` | 4.1 KB | 1.6 KB | The Admin Center only |
| The manifest alone | 8.1 KB | 3.0 KB | The workspace |
| `catalog.ts` (manifest, inventory, notes, validator, fingerprint) | 98.5 KB | 28.5 KB | The workspace only, with `import()` |
| `validate.ts` | 27.9 KB | 8.5 KB | Studio previews and tests; the workspace needs it only for the catalog check |
| `demos/index.ts` (INTENT recogniser, Focus engine, themes, loaders, runtime) | 69.3 KB | 22.3 KB | Only when a demonstration starts, with `import()` |

**Budget for Phase 02.** Ordinary pages (Home and the rest) should gain at most about 5 KB gzipped, for the entry-point logic (`availability`, `progress` and a small part of `integration`). That code should itself load lazily on idle, as the dock's overlays do. The catalog, components and demonstrations belong in the lazily loaded `/discover` chunk.

### Data sizes

| Item | JSON | Gzipped |
| --- | --- | --- |
| The Next Chapter's manifest | 8,454 B | 2,949 B |
| The feature inventory | 54,176 B | 15,072 B |
| The release notes | 13,642 B | 4,206 B |
| The resolved release (what a student reads, All changes included) | 82,482 B | 24,977 B |
| One completed progress record (7 chapters) | 269 B | — |
| The most progress an account can hold (24 releases) | about 6.5 KB | — |

The manifest is far below the 16 KB the tests allow.

## Database and network, by phase

| | Phase 01 | Phase 02 | Phase 03 |
| --- | --- | --- | --- |
| New tables | None | None | None (one Platform setting) |
| New requests | None | None: progress rides the existing snapshot sync | None for students: one field (about 80 bytes) on `platform_my_features()`, already called once per opening and after live changes |
| Background polling | None | None | None: changes arrive on existing live areas |
| Storage growth | None | About 270 B per student per release, inside the snapshot | One setting row; aggregate progress computed on demand |

### How progress costs egress

Every save sends the whole snapshot up, and other devices download it when something changed (`docs/echo-focus-release/FREE_TIER.md`). Upload isn't metered as egress. The cost is the other devices' downloads.

Assumptions:
- Phase 02 writes progress only when a chapter is finished, the announcement is dismissed, or the release is finished. The sync engine coalesces quick changes, so a session costs about one sync.
- Each student has one other device, which downloads the snapshot once after the Discover session.
- A snapshot is 156 KB, the measured sample account. An older account is larger, so the worst case uses 300 KB and three separate sessions.

| Students exploring a release | Extra egress, typical (1 × 156 KB) | Worst case (3 × 300 KB) | Against 5 GB a month |
| --- | --- | --- | --- |
| 100 | 15.6 MB | 90 MB | 0.3% to 1.8% |
| 1,000 | 156 MB | 0.9 GB | 3% to 18% |
| 10,000 | 1.56 GB | 9 GB | 31% to **180%** |

This is a one-off per release, spread over the weeks students explore it. At 10,000 students the worst case exceeds the free egress allowance in the month it lands. At that scale, ordinary sync alone (every change downloaded by every other device) would already be past the free plan. Discover makes the gap larger but doesn't create it. Ways to keep Discover's share small:
- write progress per chapter, not per view;
- never write while a chapter plays;
- let the sync engine coalesce writes.

Phase 02 should follow all three.

**Phase 03's publication field.** Using the same assumption as the Echo release (15 feature checks per student a day), at about 80 B each:

| Students | A month | Against 5 GB |
| --- | --- | --- |
| 1,000 | 1,000 × 15 × 30 × 80 B ≈ 36 MB | 0.7% |
| 10,000 | ≈ 360 MB | 7% |

**Database size.** Progress adds about 2.7 MB per release at 10,000 students, against 500 MB. The 24-release cap bounds it at about 65 MB for 10,000 students after 24 releases. Records beyond 24 releases are dropped, the oldest first.

### Vercel transfer

**The Discover workspace.** The estimate is the catalog (28.5 KB), demonstrations (22.3 KB) and Phase 02's components (an estimated 30 to 60 KB), about 80 to 110 KB gzipped per student per release. It's fetched once and cached by content hash.

| Students | Per release | Against 100 GB |
| --- | --- | --- |
| 1,000 | about 0.1 GB | 0.1% |
| 10,000 | about 1.1 GB | 1.1% |

**The public `/whats-new` page.** It is static and edge-cached, at an estimated 40 to 80 KB per visit, so 10,000 visits come to about 0.8 GB. No video, no image collection and no external animation library is planned; art is drawn from theme tokens (`presentation.ts` `ART_IS_DRAWN`).

### GitHub Actions

- **No new workflow.** This branch touches `src/**`, `tests/**`, `scripts/**` and `package.json`, so the existing `SEO quality` → `local-build` job runs. That job is type check, lint, `npm test`, `npm run test:db`, and the local SEO audit.
- **Added time.** Discover adds 90 unit tests. Locally, the Discover files take 0.9 s and the whole suite 11.0 s (1,147 tests).
- **Cost.** The job is free for this public repository.
- **The push notifications workflow** is unaffected.

## Performance rules for Phase 02

These are checked in review, and several by tests (`presentation.ts`, `tests/discover-integration.test.ts`):
- Load demonstration engines only when a demonstration starts, and the workspace only on `/discover`.
- Nothing loops. Anything that moves without being asked stops within 5 s (WCAG 2.2.2), and reduced motion means still.
- Animate transform and opacity only. Draw without blur under reduced transparency and on lite graphics.
- No continuous timers. Demonstrations advance on visible frames only and stop when hidden.
- Keep the existing responsive behaviour: one column below 768 px, 44 px touch targets, and checks from 320 to 1920 px.

## Phase 02, measured

Two builds with the same environment (the mock Supabase, `NEXT_PUBLIC_FOCUS_MODE=on`, Echo's default `demo`): `main` at the merge base `2be0977`, and this branch. Sizes are gzipped JavaScript, from each build's own files (`app-build-manifest.json`).

| | `main` (2be0977) | This branch |
| --- | --- | --- |
| First-load JS shared by all | 104 kB | 104 kB |
| Client chunks | 214 files, 5,461,376 bytes | 230 files, 5,787,584 bytes |
| The app shell's first load (`(app)/layout`) | 397,343 B | 397,885 B (+542 B) |
| Any ordinary route's first load | — | between −1,367 B and +542 B; across all 108 ordinary routes, −39,147 B in total |
| `/discover` | — | 24.1 kB of its own, 368 kB first load (app pages: 225–374 kB) |
| Discover code in an ordinary route's first load | — | none (searched every chunk of the app shell) |

The ordinary routes move by a kilobyte either way because webpack regroups shared modules when new ones arrive; none of them gains Discover code. The shell's 542 bytes are the four seams: the profile field's merge rule, `usePageTitle`, `useEchoOffer` and the analytics segment.

**Loaded only on "Try it"** (gzipped): Focus 8.3 KB, INTENT 6.5 KB, the diary 5.3 KB, the dock 3.3 KB, the Daily Capture outcome 3.3 KB, the themes 2.5 KB, FLUID 2.3 KB, Echo's wrapper 1.0 KB, the phone screenshots 0.6 KB. Echo's sample loads Echo's own engine chunk, which the demo's Echo loads too: 149.6 KB, up 4.6 KB from 145.0 KB because the controller now imports the sample host (`PHASE_03_INTEGRATION_GUIDE.md` §8).

**Images**: 12 WebP files, 345,438 bytes, loaded lazily in the chapters that show them.

**Page data**, built on the server and sent with each page: the overview 5.2 KB of JSON, a chapter 5–13 KB, All changes 44.9 KB, History 0.2 KB.

**At run time**: no request of Discover's own (progress rides the existing sync), no timer while nothing moves (a sample's clock runs on animation frames only while it's on screen and the page is visible), and nothing in production.

