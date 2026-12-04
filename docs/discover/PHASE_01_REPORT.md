# Project DISCOVER: Phase 01 report

**Phase 01: Foundation, Release Intelligence and Extensible Architecture.** Branch `feat/project-discover`, from `main` at `2be09772b3af60160762af21a9df0bb22f4d0a89` (the merge of #111). Nothing is merged, published or activated. No production configuration was changed and no SQL was run.

## What was built

| # | Deliverable | Where | Status |
| --- | --- | --- | --- |
| 1 | Complete merged-PR audit | `src/lib/discover/pr-ledger.ts`, `MERGED_PR_AUDIT.md` | Done: 26 inspected, 24 released, 2 excluded |
| 2 | Canonical student-facing feature inventory | `inventory.ts`, `release-notes.ts`, `FEATURE_INVENTORY.md` | Done: 55 live features, 4 superseded, 39 release notes |
| 3 | Versioned release manifest | `schema.ts` | Done: schema version 1 |
| 4 | The initial verified manifest | `releases/the-next-chapter.ts` | Done: draft, revision 1, 7 chapters |
| 5 | Manifest validation | `validate.ts`, `catalog.ts` `validateCatalog` | Done |
| 6 | Release-history contracts | `catalog.ts` (history, latest, previous release, fingerprints) | Done |
| 7 | Availability resolution | `availability.ts`, `integration.ts` `actionAvailability` | Done |
| 8 | Demonstration contracts | `demonstrations.ts` | Done: 11 registered, 5 engine-ready |
| 9 | Demonstration-isolation foundation | `demo-runtime.ts`, `demos/*` | Done, with source and runtime proofs |
| 10 | Discovery-progress architecture | `progress.ts` | Done: pure logic and store; profile wiring is Phase 02 (guide §4) |
| 11 | Release Studio architecture | `studio.ts`, `RELEASE_STUDIO_PLAN.md` | Done: rules and plan; the UI and migration are Phase 03 |
| 12 | Ecosystem integration interfaces | `integration.ts`, `eligibility.ts`, `presentation.ts` | Done |
| 13 | Security and authorization tests | `tests/discover-*.test.ts` | Done |
| 14 | Development-time release validation | `npm run discover:validate`, `npm run discover:intel` | Done |
| 15 | Phase 02 integration guide | `PHASE_02_INTEGRATION_GUIDE.md` | Done |

No development preview page was needed: the tests and the two commands show the architecture working without exposing anything.

## Files

**Added** (src/lib/discover):
- **Domain types and data:** `schema.ts`, `boundary.ts`, `inventory.ts`, `release-notes.ts`, `pr-ledger.ts`, `releases/the-next-chapter.ts`.
- **Validation and the catalog:** `validate.ts`, `fingerprint.ts`, `catalog.ts`.
- **What may be shown and opened:** `destinations.ts`, `availability.ts`.
- **Demonstrations:** `demonstrations.ts`, `demo-runtime.ts`, `demos/fixtures.ts`, `demos/intent.ts`, `demos/focus.ts`, `demos/appearance.ts`, `demos/loaders.ts`, `demos/index.ts`.
- **Progress and announcements:** `progress.ts`, `eligibility.ts`.
- **Release Studio and integration:** `studio.ts`, `integration.ts`, `presentation.ts`.

**Added** (tooling): `scripts/discover/intel-lib.mjs`, `scripts/discover/release-intel.mjs`, `scripts/discover/validate.mjs`.

**Added** (tests):
- `tests/discover-manifest.test.ts` (21)
- `tests/discover-inventory.test.ts` (11)
- `tests/discover-availability.test.ts` (15)
- `tests/discover-demonstrations.test.ts` (12)
- `tests/discover-progress.test.ts` (13)
- `tests/discover-integration.test.ts` (13)
- `tests/discover-release-intel.test.ts` (5)

**Added** (docs, in `docs/discover/`):
- `ARCHITECTURE.md`
- `MERGED_PR_AUDIT.md`
- `FEATURE_INVENTORY.md`
- `RELEASE_MANIFEST.md`
- `AVAILABILITY_AND_PERMISSIONS.md`
- `DEMONSTRATION_ARCHITECTURE.md`
- `RELEASE_STUDIO_PLAN.md`
- `PRIVACY_AND_SECURITY.md`
- `FREE_TIER_AND_PERFORMANCE.md`
- `PHASE_01_REPORT.md`
- `PHASE_02_INTEGRATION_GUIDE.md`

**Changed:** `package.json` gains two scripts, `discover:validate` and `discover:intel`. No other existing file changed.

## Evidence

### Executed, with results

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Pass |
| `npx eslint src` | Pass, 0 problems |
| `npm run check:classes` | Pass (681 files) |
| `npm test` | **1,147 / 1,147** (1,057 existing plus 90 new), including the walkthrough suites (`walkthroughs.test.ts` 24, `walkthroughs-contract.test.ts`, `walkthrough-isolation.test.ts` 6) |
| `npm run test:db` | Pass: all 13 check suites, with the real migrations in PGlite |
| `npm run discover:validate` | 0 issues |
| `npm run discover:intel` from the baseline | Reproduces the ledger: 26 pull requests, 24 released, 0 disagreements, 0 unknown, 0 uncovered |
| `next build` | Pass. The route table is **byte-identical** to `main`'s baseline: 214 chunks, 5,491,427 bytes, 104 kB shared, no Discover code in any client chunk |
| `npm run seo:audit:local` (its own CI-style build) | 30 sitemap URLs, **0 failures, 0 warnings** |
| `test:e2e` (accounts) | 24 / 24 |
| `test:e2e -- --web-route-smoke` (How to fill on every page, the player at phone sizes) | Pass |
| `test:e2e:theme` | 16 / 16 |
| `test:e2e:dock` | 21 / 21 |
| `test:e2e:echo` | 25 / 25 |
| `test:e2e:focus` | 15 / 15 |
| `test:e2e:admin` | 37 / 37 |
| `test:e2e:popups` | 13 / 13 |
| `test:e2e:release` (Echo and Focus release, its own Echo-on build) | 20 / 20 |

The browser suites ran on a production build of this branch against the repository's mock Supabase, in headless Chromium.

### On GitHub and Vercel (pull request #113, commit `de9ec05`)

| Check | Result |
| --- | --- |
| SEO quality → `local-build` | Success, in 3 m 34 s: `npm ci`, type check, lint, unit tests, database checks (in-memory Postgres), and the SEO audit of a production build ([run 47134398211](https://github.com/amanjaiman1/OPCivilService/actions/runs/47134398211)) |
| SEO quality → `preview` | Success: the Vercel preview isn't indexable |
| SEO quality → `production` | Skipped (runs daily and on demand only) |
| Vercel preview | Deployment succeeded (preview environment, behind Vercel's protection) |

The release suite first failed when run with `--no-build` on the shared build. That build doesn't switch Echo on for accounts, and the suite says it needs its own (`NEXT_PUBLIC_ECHO_MODE=on`). It passed 20 / 20 on its own build. The popups and admin suites rewrite their evidence screenshots when they run; I restored those files and removed the admin suite's output folder, so the branch carries none of it.

### What the new tests prove

- **Manifests (21 tests):**
  - Refused:
    - extra and missing keys;
    - unknown schema versions;
    - duplicate chapters and features;
    - bad ids;
    - unknown references;
    - URL and off-site destinations;
    - unregistered or mismatched demonstrations;
    - missing or malformed availability;
    - markup, links and control characters;
    - absolute claims, retired themes and Hindi speech;
    - restricted placement;
    - announcement rules;
    - source-range gaps;
    - status and publication time.
  - Proven:
    - every destination is a real page with the anchors and queries it names;
    - history ordering and overlap;
    - published revisions frozen against edits to the manifest and to the inventory words it shows.
- **Inventory (11):**
  - only merged pull requests cited, from inside the range;
  - #90 and #109 nowhere;
  - #92 counted once;
  - every included pull request described;
  - superseded entries archived and pointing at live replacements;
  - restricted and staff-only work never presented as generally available;
  - no operational detail in student-facing words;
  - every cited file exists.
- **Availability (15):**
  - the demo;
  - a registered student;
  - a restricted student;
  - staff, for every role;
  - Echo disabled;
  - typed-only Echo;
  - English voice off and not built;
  - an unsupported device;
  - Focus off, not built and on a local account;
  - the server not having answered;
  - the public page;
  - privileged capabilities;
  - parity with the Echo provider (360 combinations) and the Focus provider (72).
- **Demonstrations (12):**
  - nothing under `src/lib/discover` reaches persistence, sync, the network, Echo's engine, React or Next (import graph);
  - no browser door named in its code;
  - every engine-ready script played with every door trapped: nothing touched, the account store unchanged, account storage empty;
  - deterministic replays;
  - simulated saves;
  - virtual time;
  - retired themes refused;
  - reset, disposal and account switching.
  The trap was checked by planting a `setTimeout`, which made the test fail.
- **Progress (13):**
  - strict reading of persisted values;
  - the 24-release cap;
  - per-release isolation;
  - resume, dismissal and replay;
  - revisions with stable chapter ids;
  - no write when nothing changed;
  - an order-independent merge;
  - per-account writes, with no write during a switch;
  - the demo in memory only;
  - only the minimal keys.
- **Integration (13):**
  - announcement holds and policy;
  - manual entry points;
  - nothing published;
  - Release Studio's permissions held by no role;
  - publish, archive, withdraw and link rules;
  - the strict publication record;
  - aggregate suppression;
  - routes;
  - the public projection;
  - no route, menu entry or dock change;
  - the presentation contract against the app's themes and motion rules.
- **Release intelligence (5):**
  - both merge-subject forms;
  - this release's ledger reproduced from history;
  - unknown without GitHub;
  - merged elsewhere, never released;
  - uncovered pull requests flagged.

### Checked by inspection, not by a test

- Every claim in the inventory was checked against the pull request's description, its changed-file list and the code at the target commit. Examples: the microphone policy in `next.config.mjs`; the 180-day answer retention in the Popup Studio migration; the coach's 550 ms delay removed in `coach/page.tsx`; Echo's model downloading only on its Download button (`echo-model.tsx`).
- The Phase 02 bundle weights were measured with esbuild, not with Next's own chunking.

### Not verified

- No browser rendering of any Discover screen: none exists in Phase 01.
- Firefox, Safari and real devices weren't tried; every browser suite ran in headless Chromium.
- Against hosted Supabase, Vercel and GitHub Actions: the egress and transfer figures are estimates from measured sizes and stated assumptions (`FREE_TIER_AND_PERFORMANCE.md`).
- The behaviour of `profile.discover` through a real two-device sync and a Data Guardian restore. Both follow from where the record lives, and are for Phase 02's tests.

## Remaining limitations

- **Content edits need a pull request.** That's the chosen trade-off (`RELEASE_STUDIO_PLAN.md`).
- **Six demonstrations are contracts.** The diary, dock and Personal note replicas, the two walkthrough entries and Echo's demo host are fixed by id, fixtures and isolation; Phase 02 builds them.
- **Echo's demonstration runs only where the build offers Echo to the demo.** Production builds today show its still explanation instead.
- **Release Studio's permissions** don't exist in any role until Phase 03's migration adds them to TypeScript and SQL together. Until then, nobody can publish.
- **Egress at large scale.** At 10,000 students, the worst case for one release's progress syncs exceeds Supabase Free's monthly egress. Ordinary sync at that scale already would. The guide's write rules keep Discover's share small.
- **Typed Echo's language claims** rest on #96's benchmarks: small Hindi, romanized Hindi and Hinglish samples. The inventory says English is tested most.

## GO / NO-GO for Phase 02

**GO.**
- The release content is verified and validated.
- Availability matches the app's own rules in every combination tested.
- Demonstrations have an isolated, tested runtime.
- Progress, announcements, routes and the public projection have tested interfaces.
- The existing app is unchanged, down to the byte in its client bundles.

Phase 02 should start with the provider and the progress wiring, and keep the phase-one gates until each is deliberately replaced (guide §9).
