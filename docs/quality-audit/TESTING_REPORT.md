# Testing report

Environment: Linux sandbox, Node 22.23.4, npm 11.4.2, Playwright Chromium (headless shell 1255), the repository's mock Supabase (PGlite running the real schema, migrations and RLS). No test touched a real Supabase project or real users.

## Results

| Check | Command | Baseline (`d3907d0`) | Final |
| --- | --- | --- | --- |
| Types | `npx tsc --noEmit` | Pass | Pass |
| Lint | `npm run lint` | `next lint` (ESLint 8): 0 warnings | `eslint src` (ESLint 9, flat config): 0 errors, 0 warnings, same 98 rules and 381 files |
| Tailwind opacity guard | `npm run check:classes` | Pass (376 files) | Pass (381 files) |
| Unit tests | `npm test` | 337 / 337 | 361 / 361 |
| Database | `npm run test:db` | 19 migrations × 2, 9 suites | 21 migrations × 2, 10 suites |
| Account browser suite | `npm run test:e2e` | 23 / 23 | 24 / 24 |
| Admin browser suite | `npm run test:e2e:admin` | 29 / 29 | 29 / 29 |
| Production build | `npm run build` | Pass | Pass; First Load JS within 1 kB per route |
| Dependency audit | `npm audit` | 9 (7 moderate, 2 high, development only); 0 in production | 0 |

The last code change, a wider tap target in the tour's step bar, came after the final browser-suite runs; types, the class guard, a rebuild and the tour's accessibility scan were re-run on it, and its layout was checked at 320 and 390 px.

## Added tests

| File | What it proves |
| --- | --- |
| `tests/safe-next.test.ts` | Paths on the site survive with query and fragment; every spelling of another site (tab, newline, backslash, `//`) falls back to the dashboard |
| `tests/server-guards.test.ts` | Deletion needs a recent sign-in by `amr`, not a refreshed token; push endpoints must be public HTTPS services with valid key sizes; batching and the concurrency cap |
| `tests/push-dispatch-run.test.ts` | A dispatch pass against fakes: logs recorded per batch before the next, internal addresses never sent to, ineligible accounts skipped, the time budget stops between batches, rotation, gone endpoints pruned, failed sends not logged, paused batches keep earlier records, short ids in the public response |
| `tests/nav.test.ts` | Every page names its browser tab |
| `tests/capture-routing.test.ts` (extended) | Every guide has an example and effects with valid kinds; each Capture section has its page's guide; guides hold no record-shaped data |
| `supabase/tests/feedback_seen.sql` | Reading marks only the answers shown, as shown; other messages, later or edited answers and other accounts stay unread; grants |
| `supabase/tests/rls_isolation.sql` (extended) | Browsers can't insert or update push device rows for themselves or anyone else |
| `tests/e2e/accounts.e2e.mjs` scenario 22 | A fresh account records a mock, a mistake and its review, a book read to its last page, a tagged and bookmarked note, and a topic link; each reaches the cloud copy, with the right dates and schedule, and the link changes nothing else |

## Changed tests (and why)

- `tests/e2e/*.mjs`: the Capture button is found by its new accessible name, "Log entry" (it matches the visible text now); the Roadmap heading is "Roadmap" (QA-017); the guide check reads the example and "Automatic" labels instead of pressing the retired practice toggle, and still proves the guide changes no account data (QA-018). No assertion was removed.
- `supabase/tests/rls_isolation.sql`: B's device is set up by the server role, as the app does; "update matched no rows" became "update is refused", which is stronger.
- `scripts/mock-supabase.mjs`: tokens carry `amr`, kept on refresh, as Supabase's do.

## Browser verification outside the suites

Audit scripts (kept out of the repository) on the final build:

- **Targeted fixes, 19/19:** security headers on `/`, `/dashboard` and an API route, no `X-Powered-By`; crafted `next` values stay on the site; tab titles on load and after navigation; Tour and entry guide both visible at 320 and 390 px with no overflow, and the tour opens; the exam countdown rolls over at midnight with no interaction.
- **Content Security Policy:** no `securitypolicyviolation` events on 9 public pages with analytics consent (Tag Manager and GA4 loaded from Google), 20 app pages in the demo, and an account's sign-up, sync, live updates and image, text and PDF previews.
- **Headings and guides:** the H1 on 8 pages at 390 and 1440 px; the guide's last step and the Capture disclosure with no axe violations; Capture's guide button follows the open section.
- **Push routes against the mock:** four internal addresses and malformed keys refused by `/api/push/subscribe`; a wrong cron secret refused. A full dispatch pass needs a real PostgREST (the mock has no generic table API) and is covered by the fakes-based tests.
- **Accessibility (axe-core 4.14, WCAG 2.0–2.2 A/AA):** see [DESIGN_REVIEW.md](DESIGN_REVIEW.md). Automated results only; screen-reader and keyboard walkthroughs by a person were not performed.

## Coverage now

Strong: sync under wiped storage, offline and conflicting devices; account isolation in the database and the browser; admin roles in TypeScript and SQL agreeing; trust and review rules; sleep action credentials; every module's main write path in the browser.

Gaps: no real concurrent PostgreSQL connections; no installed-PWA upgrade test; no physical-device push; the dispatcher's queries verified through fakes; no unit tests for `lib/mock-analytics.ts`, `lib/mistakes.ts`, `lib/graph.ts`, `lib/metrics.ts`, `lib/metric-series.ts` or `lib/journal-analysis.ts` (the analytics behind Mock Analytics, the Mistake Tracker, the Knowledge Graph, metric pages and Journal analysis).

## Needs physical devices or staging

Web Push delivery and notification actions on Android, iOS (installed), macOS and Windows; installed-PWA update from an older service worker; two devices editing during a network partition on real networks; production-sized query plans; the Content Security Policy with the production Supabase project and Tag Manager's Preview mode; Supabase Auth settings.
