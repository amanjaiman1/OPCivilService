# Project DISCOVER: Phase 02 report

**Phase 02: the immersive Discover experience.** "Discover — What's New in DoOrDie" for **The Next Chapter**: the welcome, the gallery, seven chapters with their samples, All changes, the closing and History. Branch `feat/project-discover`, pull request #113, from `main` at `2be09772b3af60160762af21a9df0bb22f4d0a89`. Nothing is merged, published or switched on in production. No production configuration was changed and no SQL was run. #109 and the native app branch were not touched.

## What was built

| Requirement | Where | Status |
| --- | --- | --- |
| Headline "Discover what's possible.", "Less managing. More preparing." | `overview.tsx` | Done |
| Release scope #86–#111 only | `releases/the-next-chapter.ts` (unchanged boundary) | Done |
| Arrive → Explore → Experience → Understand → Use → Continue | `EXPERIENCE_MAP.md` | Done |
| Guided and independent exploration | the chapter list (resume) and the gallery | Done |
| Welcome: identity, possibilities, reveal, invitation; brief, interruptible, optional, still with reduced motion | `overview.tsx` `Welcome` | Done: under 3 s; Skip, Escape, a click or focus settle it; settled for returning students, a second visit, and reduced motion |
| Gallery with per-feature art direction and the ten headlines | `art.tsx`, the release's `gallery` | Done; Trust promises nothing absolute |
| Chapter structure: what changed, why it matters, experience it, use it yourself, previous and next | `chapter.tsx` | Done |
| Echo sample, real engine, synthetic execution, no microphone or model, no real data | `components/echo/sample-host.ts`, `echo-sample.tsx`, `demos/echo-demo.tsx` | Done |
| Focus: every mode, customisation, pause and resume, breaks, minimised, completion, journal credit, history, insights | `demos/focus-demo.tsx` | Done |
| INTENT: "Study 40 hours this week", "Wake up before 6 AM", "Read the newspaper daily" | `demos/intent-demo.tsx` | Done |
| SOLACE: a miniature diary with fictional entries | `demos/diary-demo.tsx` | Done |
| Dock: Home, Log today, Personal note, the completion indicator, the wheel with Echo, Focus and Help | `demos/dock-demo.tsx` | Done |
| Appearance: four themes, scoped preview only | `demos/appearance-demo.tsx` | Done |
| FLUID: the real loaders | `demos/fluid-demo.tsx` | Done |
| How to fill: the existing walkthroughs | "Use it yourself" opens the real player; `responsive-walkthrough` shows it on a phone | Done |
| Handoff: real actions only on a click, with permissions and availability, accurate when unavailable | `use-discover.ts` `useDiscoverActions` | Done |
| Before and after from real repository evidence only | `lib/discover/evidence.ts`, `public/discover/evidence/` | Done: 5 pairs |
| Progress, resume, release notes, history, completion ("Everything we build begins with your journey." / "Now make it yours."; no badges) | `use-discover.ts`, `release-views.tsx` | Done |
| Direct links, refresh, Back, bookmarks | the route, `[[...path]]`, 12 addresses built ahead | Done |
| Lazy, isolated samples; production students never see it | `demo-stage.tsx`, `mode.ts` | Done: every `/discover` address is a 404 on a production build |
| Widths 320–1920, short and landscape screens, accessibility | the CSS module; the browser suite | Done |
| The dock, dashboard and sidebar unchanged | — | Done: none of their files changed |
| Six documents | `DESIGN_SYSTEM.md`, `EXPERIENCE_MAP.md`, `DEMONSTRATION_IMPLEMENTATION.md`, `FEATURE_COVERAGE.md`, this report, `PHASE_03_INTEGRATION_GUIDE.md` | Done |
| Evidence | `docs/discover/evidence/phase02/` | Done |

## Files

| Area | Files |
| --- | --- |
| Route | `src/app/(product)/(app)/discover/[[...path]]/page.tsx` |
| Workspace | `src/components/discover/`: `discover-page.tsx`, `overview.tsx`, `chapter.tsx`, `release-views.tsx`, `art.tsx`, `before-after.tsx`, `ui.tsx`, `use-discover.ts`, `demo-stage.tsx`, `discover.module.css` |
| Samples | `src/components/discover/demos/`: `use-session.ts`, `echo-demo.tsx`, `focus-demo.tsx`, `intent-demo.tsx`, `diary-demo.tsx`, `dock-demo.tsx`, `appearance-demo.tsx`, `fluid-demo.tsx`, `connected-demo.tsx`, `phone-evidence.tsx` |
| Domain | `src/lib/discover/`: `view.ts`, `mode.ts`, `evidence.ts`, `demos/connected.ts`, `demos/diary.ts`, `demos/dock.ts`; changes to `schema.ts`, `validate.ts`, `integration.ts`, `demonstrations.ts`, `demos/*`, `inventory.ts`, `releases/the-next-chapter.ts` |
| Echo | `sample-host.ts`, `echo-sample.tsx`; small changes to `controller.ts`, `echo-runtime.tsx`, `echo-workspace.tsx`, `echo-tell.tsx`, `echo-review.tsx`, `echo-outcome.tsx`, `echo-settings.tsx`, `echo-provider.tsx` |
| The rest of the app | `lib/types.ts` (`profile.discover`), `lib/sync/merge.ts`, `lib/echo/registry/audit.ts`, `lib/hooks.ts` (`usePageTitle`), `components/layout/app-shell.tsx` (one line), `components/layout/use-radial-actions.ts` (`useEchoOffer`), `lib/analytics-isolation.ts`, `scripts/seo-audit.mjs`, `next.config.mjs`, `scripts/discover-mode.mjs`, `.env.example`, `package.json` |
| Tests | `tests/discover-workspace.test.ts`, `discover-echo-sample.test.ts`, `discover-merge.test.ts`; updated `discover-demonstrations.test.ts`, `discover-integration.test.ts`, `echo-isolation.test.ts`; `tests/e2e/discover.e2e.mjs` |
| Assets and evidence | `public/discover/evidence/*.webp` (12), `scripts/discover/evidence-assets.mjs`, `scripts/discover/evidence.mjs`, `docs/discover/evidence/phase02/` |

## Evidence

### Executed, with results

| Check | Result |
| --- | --- |
| `npm test` | 1,164 of 1,164 pass (115 in the Discover and Echo isolation files) |
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean |
| `npm run check:classes` | no off-scale opacity utilities in 710 files |
| `npm run discover:validate` | no issues: 7 chapters, 51 features, 20 notes, fingerprint `00da273104e248ed` |
| `next build` | passes; `/discover/[[...path]]` builds 12 addresses |
| `npm run test:e2e:discover` | **28 of 28 scenarios** |
| Regression suites (`--no-build` on this build unless noted) | accounts 24/24, theme 16/16, dock 21/21, echo 25/25, focus 15/15, popups 13/13, admin 37/37, diary 30/30, intent 18/18 (its own `next dev`), loaders 23/23, home 19/19 (its own production build), release 20/20 (its own Echo-on build) |
| `npm run seo:audit:local` | no failures, no warnings |
| `npm run test:db` | every check passes |
| A production build (`VERCEL_ENV=production`) | no Discover page prerendered; `/discover`, `/discover/history`, the release, a chapter, All changes and the closing all answer 404 |
| A trial merge with today's `main` (not pushed) | one `package.json` conflict; all Discover browser scenarios pass on the merged code; one unit test needs a follow-up (`PHASE_03_INTEGRATION_GUIDE.md` §2) |

### What the browser suite proves

The welcome plays once in under three seconds and every way of interrupting it works; reduced motion shows it still and runs no animation anywhere in Discover. The gallery's ten exhibits carry the brief's headlines and open their chapter at their feature. A chapter has its four steps, its heading has focus on arrival, the arrow keys move between chapters, and nothing marks it explored except "Mark explored and continue". The record reaches the account's cloud copy through the ordinary sync with no request of Discover's own. Refresh, Back, Forward and bookmarks work; every address answers 200 with `noindex`, and anything else 404.

Each sample does what it says: Echo's reviews and saves the sentence on its copy, with no walkthrough, no links to the account's pages, no change to the account's journal, health log, subjects, books or revisions and no Echo request to the server; Focus runs every mode, a break, the capsule and the summary without making a Focus session; INTENT understands all three sentences and saves nothing; the diary saves 1.2 s after the last key and Finish keeps nothing; the dock's wheel is laid out as the real one, Escape closes it first, and the real dock doesn't change; the themes' preview leaves the page's theme and the account's alone; FLUID's loaders stop on request. "Use it yourself" opens Daily Capture, Focus, the diary walkthrough and the goal and diary forms only on a click, and says "Coming later" or "Not on for your account yet" where the account doesn't have the feature.

Another account starts fresh; the demo keeps progress in memory and stores nothing. From the keyboard alone, Enter starts a sample and picks a theme, and Escape ends the sample and returns focus to its Try it; every visible control in Discover has a name and is at least 32 px tall (most are 40–48 px; WCAG 2.2's minimum is 24 px). From 320 to 1920 px and on short screens nothing scrolls sideways, and on screens 700 px or taller the way in is above the dock. No page error or console error occurred in the run.

### Isolation

- **By source** (`tests/discover-demonstrations.test.ts`): only the workspace imports `lib/discover`; no component reaches the catalog, inventory, validator, release notes, ledger or studio; no sample reaches the store, sync, Supabase, accounts, push, file storage, platform clients, Echo's engine or the demo, nor names a network or storage API; Echo's sample is reached by one `import()` from one file (`tests/echo-isolation.test.ts`).
- **By running** (`tests/discover-demonstrations.test.ts`, `discover-echo-sample.test.ts`): every engine plays a full script with every door trapped and nothing touched; Echo's sample host applies changes only to its copy, leaves the app's store and storage unchanged and makes no request.
- **In the browser**: as above.
- **In the bundle**: no Discover code in the app shell's chunks; no release words in any client chunk of a production build.

### Performance

From `FREE_TIER_AND_PERFORMANCE.md` (gzipped): shared JS 104 kB before and after; the app shell +542 B; ordinary routes between −1.4 KB and +0.5 KB each (chunk regrouping, no Discover code); `/discover` 24.1 kB of its own and 368 kB first load; samples 0.6–8.3 KB each, loaded on "Try it"; Echo's engine chunk +4.6 KB (149.6 KB) for everyone who opens Echo; 12 WebP images, 345 KB, loaded lazily; page data 0.2–45 KB of JSON per page.

### Screenshots

`docs/discover/evidence/phase02/`: `desktop/` (41 at 1440 × 900) and `phone/` (41 at 390 × 844) of every view and sample; `themes/` (the welcome, the gallery and a chapter in Lavender, Light, Dark and Crimson Liquid Glass, on a computer and a phone: 24); `widths/` (the overview and a chapter at 320, 360, 390, 430, 768, 1024, 1440 and 1920 px, 740 × 360 and 1280 × 600: 20) with `checks.json` (40 of 40 fit); `motion/` (the welcome at 150, 700, 1300, 1900 and 3200 ms, and with reduced motion); `source/` (the two phone captures the walkthrough sample shows).

### On GitHub and Vercel (commit `a681406`)

| Check | Result |
| --- | --- |
| Vercel Preview | deployed (status "Deployment has completed"). The preview is behind Vercel's deployment protection: anonymous requests are redirected to sign-in, so `/discover` there is opened by someone signed in to Vercel |
| SEO quality › preview (`deployment_status`) | success: 0 failures, 0 warnings; the preview isn't indexable |
| SEO quality › local-build (`pull_request`) | **not run**: GitHub doesn't run `pull_request` workflows while a pull request conflicts with its base, and #113 conflicts with `main` since #112 merged (`package.json`). The same steps ran locally and pass (the build, the tests, `seo:audit:local`) |
| Mergeable | no: the one `package.json` conflict (§ Remaining limitations) |

### Checked by inspection, not by a test

- The design across the four themes, by looking at every screenshot.
- The copy against the brief and the inventory.

### Not verified

- Safari, Firefox and real phones: the browser suite runs Chromium only.
- Screen readers by ear: names, roles, focus order and live regions are checked; VoiceOver and TalkBack weren't run.
- A Vercel production deployment: the production gate was checked on a local production build.

## Remaining limitations

- **`main` has moved.** #112 merged after the audit. The pull request needs one trivial `package.json` resolution, and the inventory's file reference for `intent-habits` must follow #112's new habit form before it merges (`PHASE_03_INTEGRATION_GUIDE.md` §2). The release still describes #86–#111 only.
- **Nothing links to Discover** in Phase 02, by design: it's reached by its address on a preview. The entry points come with Phase 03's publication.
- **Echo's sample** runs only where the build offers Echo to the demo (Vercel Previews and local builds by default); elsewhere it explains itself in words.
- **Echo's engine chunk is 4.6 KB larger** for everyone who opens Echo, because the controller imports the sample host statically.
- **The goal and habit before-and-after pictures** show the forms as #100 left them; #112 has since regenerated those pages.
- **Admin Center permissions** aren't asked for: no student-facing page needs one, so staff-only features read as "For the DoOrDie team".

## GO / NO-GO for Phase 03

**GO**, with one condition before the pull request merges: bring in `main` (resolve `package.json`, update the `intent-habits` file reference for #112). The workspace is complete, tested in 28 browser scenarios and 115 unit tests of its own, isolated by source, by running and in the bundle, absent from production, and costs ordinary pages nothing measurable. Phase 03 can build Release Studio, the publication record, the entry points and `/whats-new` on it as `PHASE_03_INTEGRATION_GUIDE.md` describes.
