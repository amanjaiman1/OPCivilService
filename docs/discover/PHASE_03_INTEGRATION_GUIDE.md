# Phase 03 integration guide

> **Superseded** Phase 03 implemented it ([PHASE_03_REPORT.md](PHASE_03_REPORT.md)); deployment is in [OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md). Kept as a record.

Phase 03 publishes releases: Release Studio, the publication record, the entry points and the public page. Phase 02 built the workspace they lead to. This guide lists what exists, what Phase 03 must change, and in what order.

## 1. What you have

| Piece | Where | State |
| --- | --- | --- |
| The workspace | `src/app/(product)/(app)/discover/[[...path]]/page.tsx`, `src/components/discover/` | complete; a preview only (`NEXT_PUBLIC_DISCOVER_MODE`) |
| The page model | `src/lib/discover/view.ts` | builds every page on the server from the catalog |
| Progress | `profile.discover`, `lib/discover/progress.ts`, `components/discover/use-discover.ts` | wired, synced, merged (`lib/sync/merge.ts`) |
| Availability | `useDiscoverAvailability` | from the account, features, runtime controls, Echo's and Focus's switches; `permissions` is null |
| Samples | `components/discover/demos/`, `demo-stage.tsx` | 11, lazy, isolated |
| The release | `releases/the-next-chapter.ts` | draft, revision 1, #86–#111 |
| Release Studio rules | `lib/discover/studio.ts`, `RELEASE_STUDIO_PLAN.md` | rules and plan; no UI, no migration |
| Entry-point rules | `integration.ts` (`entryPointVisible`), `eligibility.ts` (`announcementDecision`) | pure, tested; nothing mounted |
| The public view | `integration.ts` (`publicReleaseView`) | pure, tested; no `/whats-new` route |

## 2. First: bring in `main`

`main` moved after the audit: #112 (Projects ASCEND, HORIZON and RHYTHM: Short Term Goals, the Roadmap and My Habits, regenerated) merged on 3 December 2026 at `eccea9f`. A trial merge of this branch with it (not pushed) gives:

- **One textual conflict**, in `package.json`'s scripts: both sides added lines in the same place. Keep both sets.
- **One failing unit test**: `every cited implementation file exists at this commit`. The inventory cites `src/components/habits/habit-form.tsx` for `intent-habits`, and #112 replaced that file. Point the entry at the file that implements the habit form on `main`, or mark the entry superseded by #112's own entry when #112 is audited.
- Everything else passes on the merged code: all other unit tests, the build, and all 28 Discover browser scenarios.

#112 is outside The Next Chapter's boundary (#86–#111). It belongs to the next release: run `npm run discover:intel` and `npm run discover:validate` from #112 onwards, and audit it the way `MERGED_PR_AUDIT.md` audits #86–#111. Re-check The Next Chapter's goal and habit wording against what #112 changed before publishing it: the INTENT samples still run (they use `lib/intent`, which #112 kept), but the before-and-after pictures of the goal and habit forms show the forms as #100 left them.

## 3. Order of work

1. Bring in `main` (§2).
2. The publication record and Release Studio (`RELEASE_STUDIO_PLAN.md`): the migration, `releases.manage` and `releases.publish`, the studio's pages in the Admin Center. The migration needs the owner's approval; nothing in Phase 02 ran SQL.
3. Publishing: a published revision adds its line to `PUBLISHED_FINGERPRINTS` in `catalog.ts` in the same pull request, and its words are then frozen (`validate.ts` refuses a change without a new revision).
4. The production gate (§4).
5. The entry points (§5), then the announcement (§6).
6. `/whats-new` (§7).
7. Tests (§9).

## 4. The production gate

Today `scripts/discover-mode.mjs` turns Discover off in production whatever is set, and the route builds no addresses there (every `/discover` address answers 404; checked on a `VERCEL_ENV=production` build). When a release is published:

- Keep the build switch for previews of drafts, and let production build the addresses of **published** releases only: `generateStaticParams` returns `discoverPaths(published releases)` in production, the whole catalog in a preview.
- `previewLatest` in `view.ts` already prefers a published release; in production, `latest` must be the newest published one or nothing (a 404, never a draft).
- History in production lists published and archived releases only (`releaseHistory`); drafts are a preview's.
- Keep `dynamicParams = false`, so nothing unpublished is ever rendered on demand.

## 5. Entry points

Phase 02 adds none: no menu entry, no dock change, nothing on Home, in Help or in Settings (`tests/discover-integration.test.ts` checks it). Phase 03 adds, following `integration.ts`:

| Entry point | Shows when | Uses |
| --- | --- | --- |
| Home card | a published release is new or unfinished for the account and the card hasn't been closed | `entryPointVisible({ entry: "home-card" })`, `useDiscoverProgress` |
| Help & feedback row | always, once a release is published | a link to `/discover` |
| Settings "What's new" | always, once a release is published | `releaseHistory`, the same links |
| The announcement | `announcementDecision` says yes and Popup Studio delivers it | §6 |
| Search ("What's new") | once a release is published | the palette's own entries |

The dock stays as it is. Load the Home card's logic lazily on idle, as the dock's overlays do: `FREE_TIER_AND_PERFORMANCE.md` budgets ordinary pages at about 5 KB more.

## 6. The announcement

- Popup Studio delivers it, under its own rules (frequency, quiet hours, the Focus and Echo holds); Discover decides only whether this account is due one (`eligibility.ts`).
- Dismissing it applies `dismiss-announcement`; finishing applies `complete`. Both raise `seen` to the release's `announceRevision`, so neither comes back until the owner raises it for a later revision.
- Students on the demo and anyone signed out are never announced to.

## 7. `/whats-new`

A public page per published release, from `publicReleaseView`: public-safe features only, only public destinations, no samples, no progress. Put it under `(marketing)`, add it to the sitemap, and give it the public site's metadata. It must not import the workspace's components.

## 8. Things Phase 02 left for later

- **Echo's engine chunk grew 4.6 KB gzipped** (145.0 → 149.6 KB), because `controller.ts` imports the sample host statically. Everyone who opens Echo loads it. Loading the sample host with `import()` would return those bytes to Echo's own users; it needs the controller to build its host asynchronously.
- **The phone screenshots** of How to fill come from the demo, with its bar on screen; recapture them from a signed-in account if the demo bar's look changes.
- **Real devices.** The browser suite runs Chromium at every width; it doesn't run Safari or a real phone.

## 9. Tests to update deliberately

- `tests/discover-integration.test.ts`: the route assertion lists `discover` and `discover/[[...path]]`; add `/whats-new` when it exists. The entry-point assertion (no link to `/discover` from Home, Settings, Help, the sidebar or the top bar) changes when §5 lands; keep the nav and dock assertions.
- `tests/discover-workspace.test.ts`: History's expectation (one draft) changes once a release is published.
- `tests/e2e/discover.e2e.mjs`: "nothing is linked from the app" changes with §5; add the production-gate scenario of §4.

## 10. Rules that don't change

- The catalog is code, reviewed in pull requests; the publication record only says what's live.
- A manifest names ids, never URLs, components or HTML; `validate.ts` refuses anything else.
- Samples stay registered, synthetic, isolated, lazily loaded and labelled.
- Progress holds ids and times, nothing typed, no counts, and is written only on an explicit action.
- Availability is resolved from the app's own answers and never says more than they do.
