# Discover ONE: final report

Branch `feat/discover-one`, rebased on `main` at `54d873a` (the merge of #115).
One pull request; nothing here is merged by this work.

## What changed

| Area | Change |
| --- | --- |
| Creating | **Create a release** (`/admin/releases/new`) asks every time: Express Studio or Creative Studio. The create dialog is gone; `?stage=` links still open Creative Studio |
| Express Studio | Upload a `.discover.json` package → a plain-words report with in-place fixes → **Prepare the preview** → the real Discover pages, the public page and the announcement → publish |
| Packages | The existing manifest in an envelope (`doordie.discover-package`, version 1), plus `release.definitions`: improvements and notes the release describes itself, validated like the code inventory, frozen into the revision with `origin: "package"`. Bare manifests still import |
| Students | A chapter with no sample can show **How it works**: up to five steps from the package |
| Publishing | One step for both modes, "Introduce your new release.": public page, the announcement's words, look, audience and timing with a live preview, then **Publish release only** or **Publish & announce** |
| Partial failure | "Your release is published. The announcement couldn't be activated." with **Retry announcement**, which reuses the same campaign |
| Managing | A page per release: announcement (pause, resume, end, show again, words), insights, revisions, complete-package backup, public page, edit in either mode |
| Prepare with AI | Instructions (17 steps) and a kit generated from this build's validator and registries. No AI service is called |
| Archive | **Also end its announcement**, on by default while the campaign is live |
| Popup host | A campaign whose main button opens Discover is given back, uncounted, when the viewer has no release to open |

No migration, table, RLS change, environment variable or paid service. The
Dock and the Data Guardian were not touched. No real publish or announcement
was made anywhere; every run used the mock Supabase.

## Before and after

| Step | Before | After (Express) |
| --- | --- | --- |
| Facts for new improvements | A code PR to `inventory.ts`, `release-notes.ts`, `pr-ledger.ts` | In the package (`definitions`); no PR |
| Arranging | Six stages by hand, or a hand-written manifest import | Prepared in the package; adjust in the report or **Customize further** |
| Review and preview | Submit, then the Preview stage | **Prepare the preview** (submitted for review when you publish) |
| Publishing | Publish, then **Create the announcement**, then publish it in Popup Studio | **Publish & announce**, one step, with the outcome said as it is |
| Managing the announcement | Popup Studio | The release's own page (Popup Studio still available) |

Creative Studio keeps the explicit Submit → Publish order.

**Do routine releases need code changes?** No. A package can describe new
improvements, notes, chapters, words, order, presets, audiences and the
announcement. **Code is still needed** for a new interactive sample, a new
destination, walkthrough or surface, before-and-after pictures, a new
presentation preset or block, and a new availability rule.

## Tests (on the rebased branch)

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | clean |
| `npm run lint`, `npm run check:classes` | clean (816 files) |
| `npm test` | 1318 / 1318 (includes `discover-package` 12, `discover-one-api` 7) |
| `npm run discover:validate` | no issues; The Next Chapter's fingerprint `72b8f20de636a1c1` unchanged |
| `npm run test:db` | every check passed (25 migrations applied twice) |
| `test:e2e:discover-one` | 11 / 11: scenarios A to H, Prepare with AI, axe on 6 pages × 4 themes (0 violations), no sideways scroll on 6 pages × 5 widths |
| `test:e2e:releases` | 22 / 22 |
| `test:e2e:discover` | 28 / 28 |
| `test:e2e:genesis` | 36 / 36 |
| `test:e2e:popups` | 13 / 13 |
| `test:e2e:admin` | 37 / 37 |
| `test:e2e` (accounts) | 24 / 24 |
| `test:e2e:theme` | 18 / 18 |
| `seo:audit:local` | no failures, no warnings (before the rebase; CI runs it on the PR) |

Production build (`VERCEL_ENV=production`, Discover off): `/admin/releases`,
`/admin/releases/new`, `/admin/releases/prepare`, `/admin/releases/<id>`,
`/discover`, `/whats-new` and `/release-preview` answer 404, and the Admin API
has no release routes. None of Discover ONE's words appear in any chunk a
student page loads (73 entries, 154 chunks in production, 155 in preview);
they are only in the four Release Studio page chunks.

The test harness fix: the Release Studio and Discover ONE suites now clear
Next's data cache before building as well as after. A build reads that cache
when it prerenders, so a previous run's published release could leak into a
"nothing published" build.

## Evidence

[`evidence/`](evidence/): `01` to `20` (landing, mode selection, Creative
Studio, publication, success, announcement management, upload, validation
error and success, the three previews, both mode switches, publish & announce,
partial failure, success, the student's announcement, the release page,
Prepare with AI), `mobile-*` at 390 px, `theme-*` in the four themes,
`a11y.json`, `run.json`.

## Security

- A package is untrusted input. Before anything reads it: size (1 MB file,
  200 KB release), depth 12, 25,000 parts, 120 keys per object, 400 items per
  list, 4,000 characters per string, no `__proto__`, `constructor` or
  `prototype` keys, known envelope keys only.
- Lifecycle fields are reset (draft, revision 1, no publication date, no
  campaign id). A backup's state is never imported.
- Words are plain text only (markup, links and absolute claims refused). Every
  id is checked against this build's allowlists.
- `POST releases/package/check` stores nothing. `POST releases` with a package
  checks it again on the server; the page's checks are advisory.
- Permissions: every route needs `releases.manage`; publishing needs
  `releases.publish`; creating or activating the announcement needs
  `popups.manage` / `popups.publish`, checked again by Popup Studio's database
  functions. Retries are idempotent (`p_key`), and the database refuses a
  second campaign for a release.
- Publishing a release that describes its own improvements requires
  `factsConfirmed`, enforced on the server.
- The kit and instructions contain no secrets or student data (checked in the
  e2e suite).

## Performance

First-load JavaScript from `next build` (`main` at `54d873a` → this branch),
preview build:

| Route | main | branch |
| --- | --- | --- |
| Shared by all | 105 kB | 104 kB |
| `/dashboard` | 31.4 kB / 365 kB | 31.4 kB / 365 kB |
| `/discover` | 3.38 kB / 375 kB | 3.37 kB / 375 kB |
| `/whats-new` | 243 B / 114 kB | 242 B / 114 kB |
| `/admin/releases` | 5.6 kB / 255 kB | 7.81 kB / 256 kB |
| `/admin/releases/[id]` | 19.3 kB / 273 kB | 32.5 kB / 294 kB |
| `/admin/releases/new` | none | 7.11 kB / 262 kB |
| `/admin/releases/prepare` | none | 5.09 kB / 253 kB |
| `/release-preview` | 3.58 kB / 196 kB | 12.7 kB / 210 kB |

The production build gives the same admin figures and an unchanged
`/dashboard` (358 kB) and `/discover` (370 kB). Student pages are unchanged;
the growth is in admin-only pages (`/admin/releases/[id]` +21 kB, the preview
frame +14 kB for the public page view). Checking the example package on the
server takes about 1 ms (median; 2 ms at p95) on the test machine.

## Compatibility

- The Next Chapter's content, snapshot and release fingerprints
  (`6c1b9d79a3316845`, `85a0c4d7fb933ec3`, `72b8f20de636a1c1`) are the same
  as on `main`.
- Scenario F: a release published before Discover ONE, its revision, students'
  progress, its campaign and a draft keep working.
- Popup Studio's What's new template produces the same content as before when
  no words are given.
- Verified in Chromium (Playwright) only.

## Owner setup

None beyond what Discover already needs. No SQL migration, no new environment
variable. Where Discover is `live` (or `preview` with the migration applied),
the new pages appear in Release Studio.

## Limitations

- A package's facts are not checked against GitHub or the code. The report
  says so, and publishing requires the owner's confirmation.
- That confirmation is enforced but not recorded as its own audit entry
  (that would need a migration).
- A package can't add samples, pictures, destinations, walkthroughs or presets.
- O-07 (Phase 04): with Discover live, a campaign that opens Discover is no
  longer shown when the viewer has no release to open (for example, when the
  release summary can't be read). Off builds already left such a campaign out,
  because the Discover page isn't a valid button target there. This rule was
  checked by reading the code and by the live suites (announcements still
  appear when a release exists). It was not exercised with an unreadable
  summary in a browser. Pausing the announcement before turning Discover off
  is still the recommended order.
- Not verified: Firefox, WebKit, physical phones, a hosted Supabase project,
  and the instructions with a real AI assistant.

## Merge recommendation

Safe to merge after the owner's review and a green CI run. Production keeps
Discover off, so students see no change. After merging, try Express Studio
with the example package on a preview deployment before setting Discover to
`live`.
