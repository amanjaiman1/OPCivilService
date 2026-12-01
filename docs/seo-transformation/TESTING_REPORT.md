# Testing report

Every check run for this branch on 1 December 2026, its result, and what could
not be run. Commands ran on Node 22.23 in a Linux sandbox; production requests
went to `https://itsdoordie.site` from US East. Nothing was run against
production that writes anything.

## Repository checks

| Command | Result |
| --- | --- |
| `npm ci` | Installed (493 packages, then 11 more for `node-html-parser`) |
| `npx tsc --noEmit` | No errors |
| `npm run lint` | No warnings or errors |
| `npm run check:classes` | "No off-scale opacity utilities in 388 files" (one off-scale class, `bg-negative/…`, was caught during development and fixed: the token is `danger`) |
| `npm test` | **401 of 401 pass** (361 before this branch; 40 new) |
| `npm run test:db` | All checks pass: schema and 21 migrations twice; isolation, platform, trust, help, live updates, presence, sync safety, sleep push, web release, feedback |
| `npm run test:e2e` | **24 of 24 scenarios pass** (registration, account isolation, two devices, simultaneous edits, RLS, attachments, sleep, themes, roadmap, sign-out, notifications, account deletion, password reset, expired links, storage loss, offline start, empty backup, mocks and mistakes) |
| `npm run test:e2e:admin` | Not run on the SEO branch alone, wrongly: the suite also checks the public sitemap. Run later on the combined branch (see below), where scenario 15 failed because it still expected `/changelog` in the sitemap with nothing published (finding F-16). The test was updated; all 29 scenarios pass |
| `npm run build` | Succeeded four times: inside `seo:audit:local` (branch), as a Vercel preview (`VERCEL_ENV=preview`), for e2e, and `main` in a separate worktree for the performance baseline |

New unit tests:

| File | Tests | Covers |
| --- | --- | --- |
| `tests/seo-site-origin.test.ts` | 11 | Production, preview, local and self-hosted resolution; missing, malformed, `http`, local, credential and trailing-dot values; www/bare aliases; host matcher escaping |
| `tests/seo-sitemap.test.ts` | 10 | No duplicates or private routes; changelog index only when not empty; drafts, future dates and bad slugs excluded; review stories dated correctly; no invented dates; unique titles, descriptions and keywords; route inventory against the registry; guides and bodies match |
| `tests/public-content.test.ts` | 6 | ok / off / absent / failed outcomes; throwing at runtime; building without content during `next build`; "known empty"; pagination; partial reads |
| `tests/negative-marking.test.ts` | 5 | GS and CSAT scoring with exact thirds, the 33% CSAT line, invalid input, formatting |
| `tests/seo-social-cards.test.ts` | 4 | Card files exist and are reasonably sized; every feature page, tool and guide has one; metadata uses it; titles name the brand once |
| `tests/analytics.test.ts` | 4 | dataLayer pushes only with Tag Manager loaded; every `track()` call sends only allowed parameters; analytics never mounted in the app |

## SEO audits

| Run | Result | Report |
| --- | --- | --- |
| `npm run seo:audit` (old script) on `main`, before any change | 27 URLs, 0 failures, 0 warnings (the old checks couldn't see the live-site problems) | – |
| `npm run seo:audit:production` against the live site, before deploy | **3 failures** (the `www` duplicate), 64 warnings (`lang="en"` and 6 font preloads on every page, 5 titles naming the brand twice, a heading jump, a long title, 2 new pages not deployed yet) | [`evidence/audit-production-2026-12-01-before.md`](evidence/audit-production-2026-12-01-before.md) |
| `npm run seo:audit:local` on the branch | **29 URLs, 0 failures, 0 warnings** | [`evidence/audit-local-2026-12-01-after.md`](evidence/audit-local-2026-12-01-after.md) |
| `npm run seo:audit:preview` against a real Vercel preview | 0 failures: behind Vercel Authentication (302 to SSO, `x-robots-tag: noindex`) | [`evidence/audit-preview-vercel-2026-12-01.md`](evidence/audit-preview-vercel-2026-12-01.md) |
| `npm run seo:audit:preview` against a local build with `VERCEL_ENV=preview` (no protection) | 0 failures: robots.txt `Disallow: /`; `X-Robots-Tag: noindex, nofollow` on `/`, `/features`, `/og/doordie.png` and `/sitemap.xml`; meta noindex; canonical on `https://itsdoordie.site` | [`evidence/audit-preview-local-build-2026-12-01.md`](evidence/audit-preview-local-build-2026-12-01.md) |
| `next.config.mjs` with `VERCEL_ENV=production NEXT_PUBLIC_SITE_URL=http://localhost:3000` | Throws: "This production build would publish the wrong canonical address" | – |
| `next.config.mjs` with `VERCEL_ENV=production` and no `NEXT_PUBLIC_SITE_URL` | Warning printed; `www.itsdoordie.site` → `https://itsdoordie.site/:path*` (308); `*.vercel.app` noindex header | – |

## Continuous integration (GitHub Actions, pull request #91)

| Job | Trigger | Result |
| --- | --- | --- |
| `local-build` (type check, lint, `npm test`, `seo:audit:local`) | `pull_request` | Passed on `ubuntu-latest` in about 2.5 minutes ([run 46723336304](https://github.com/amanjaiman1/OPCivilService/actions/runs/46723336304)) |
| `preview` (`seo:audit:preview` against the PR's Vercel preview) | `deployment_status` | Passed: the preview built on Vercel and is behind Vercel Authentication with `x-robots-tag: noindex` ([run 46723588751](https://github.com/amanjaiman1/OPCivilService/actions/runs/46723588751)) |
| `production` | `schedule`, `workflow_dispatch` | Not yet run; runs daily from the first scheduled time after merge |

## Performance

| Run | Result | Report |
| --- | --- | --- |
| Lighthouse 12.8 mobile, production, 4 pages | Performance 98–99; accessibility, best practices and SEO 100; CLS 0 | [`evidence/lighthouse-production-2026-12-01-before.md`](evidence/lighthouse-production-2026-12-01-before.md) |
| Lighthouse mobile, local `main` vs local branch, 3 pages × 3 runs | Home 93 → 94, LCP −97 ms, −8 KB; others unchanged within noise | [`evidence/lighthouse-local-main-2026-12-01.md`](evidence/lighthouse-local-main-2026-12-01.md), [`evidence/lighthouse-local-branch-2026-12-01.md`](evidence/lighthouse-local-branch-2026-12-01.md) |

## Browser checks

Playwright Chromium screenshots at 390 px and 1280 px of the home page, the mock
test tracker, the negative marking calculator, the resources hub and the new
guide (branch, local build) and of the live home page (before). No horizontal
overflow at either width. Selected screenshots are in [`evidence/`](evidence/);
the 17 social cards are in `public/og/`.

## Combined branch (#88 + #89 + #91)

`feat/combined-themes-walkthroughs-seo` merges the three-themes, form-walkthroughs
and SEO branches. Run on 1 December 2026:

| Command | Result |
| --- | --- |
| `npm ci`, `npx tsc --noEmit`, `npm run lint`, `npm run check:classes` | Clean (403 files checked for classes) |
| `npm test` | **445 of 445 pass** |
| `npm run test:db` | All 12 checks pass |
| `npm run seo:audit:local` | **29 URLs, 0 failures, 0 warnings**; the empty changelog index is out of the sitemap and says `noindex, follow` |
| `npm run test:e2e` | **24 of 24 scenarios pass**; `--phase-01`, `--phase-02`, `--phase-03` and `--web-route-smoke` pass |
| `npm run test:e2e:dock` | **15 of 15 scenarios pass** |
| `npm run test:e2e:admin` | **29 of 29 scenarios pass**, after scenario 15's sitemap expectation was updated for the changelog rule (F-16); it failed before that |

The browser suites ran on commit `42d528b`. The one commit after it changes
only the wording of the contact, trust and privacy pages (where Help &
feedback is now) and their dates; it was checked with `npm test` and
`npm run seo:audit:local`.

## Could not be run, and why

| Check | Why | Who can run it |
| --- | --- | --- |
| Search Console URL Inspection, Pages, Performance, Core Web Vitals | Needs the owner's Google account | Owner ([`SEARCH_CONSOLE_SETUP.md`](SEARCH_CONSOLE_SETUP.md)) |
| Bing Webmaster Tools | Needs the owner's account | Owner |
| Google Rich Results Test on the new pages | Needs the pages to be live | Owner, after deploy ([`STRUCTURED_DATA_REPORT.md`](STRUCTURED_DATA_REPORT.md)) |
| PageSpeed Insights / CrUX field data | The API answered 429 without a key; the site has no CrUX entry yet | Owner, in a browser at pagespeed.web.dev |
| The production audit after deploy | The branch isn't deployed | The `SEO quality` workflow (Run workflow) or the owner |
| WebPageTest | Not available here | Optional |
| Google search results | Can't be queried without breaking Google's terms; the audit's search tool isn't Google | Owner, in Search Console |
