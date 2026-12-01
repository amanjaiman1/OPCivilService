# Final engineering report

Baseline `main` `d3907d0`; branch `refactor/comprehensive-product-quality`. Companion documents: [findings](FINDINGS_REGISTER.md), [architecture](ARCHITECTURE_REVIEW.md), [security](SECURITY_REVIEW.md), [database and sync](DATABASE_AND_SYNC.md), [design](DESIGN_REVIEW.md), [performance](PERFORMANCE_REPORT.md), [testing](TESTING_REPORT.md), [coverage](FEATURE_COVERAGE.md), [release](RELEASE_READINESS.md), [progress](IMPLEMENTATION_PROGRESS.md).

## 1–3. What was wrong, why, and how it was found

| ID | What was wrong | Why | How found |
| --- | --- | --- | --- |
| QA-001 | `next` after sign-in could leave the site | Prefix check; URL parsing strips tabs and newlines | Reading `safeNext`, then a browser probe |
| QA-002 | Server would POST to any registered push endpoint; browsers could write the table directly | No validation; leftover table privileges | Route review; privilege audit of all migrations in PGlite |
| QA-003 | Deletion's freshness rule used `iat` | A background refresh issues a new `iat` | Route review against how supabase-js refreshes |
| QA-004, QA-020 | No framing, sniffing or referrer headers; no resource allow-list | Never configured | `curl -D -` on production |
| QA-005 | Dispatcher: sequential, unpaginated, logged only at the end | Written for a handful of users | Route review (PostgREST's 1,000-row default, function limits) |
| QA-006 | "Today" froze; per-minute redraws | Date read during render; per-component clocks | Search for `toISODate(new Date())`; Playwright clock; React commit counts |
| QA-007 | Tour missing on phones | `{!guide && <TourButton/>}` | Screenshot review, then code |
| QA-008 | Reading marked unseen answers read | Function marks all | Attention-flow review |
| QA-009, QA-010 | Unnamed or invalid controls, small targets, touch-invisible buttons, one title for all pages | Missing labels and sizes in shared components | axe-core on pages and dialogs |
| QA-015 | Nine advisories; deprecated `next lint` on end-of-life ESLint 8 | Lockfile drift; toolchain age | `npm audit`; build output |
| QA-017, QA-018 | Slogans as headings; a guide that showed a toggle instead of an entry | Product voice over wayfinding; guide built as a placeholder | Screenshot review against the brief's guidance model |
| QA-021, QA-022 | `lib/` imported from `components/`; five modules' saves never tested in a browser | Incremental growth | Import graph; coverage matrix |

## 4–5. What was corrected and why it is better

Each fix sits at the root cause and in a shared place: one redirect check, one endpoint rule (plus the privilege that bypassed it), one authentication-time rule, one header set and policy, one dispatch pass with injected I/O, one day clock, one title hook, one `PageHeader` pattern, one guide data source used by the dialog and Daily Capture, and the shared UI components (`Progress`, `ListEditor`, `Heatmap`, the time field, the Capture button, the tour's step bar). The dispatcher records each batch before the next, so a timeout can't cause duplicate notifications; reading feedback can't consume an answer never shown; pages roll over at midnight and stop redrawing every minute; every heading, menu entry and tab names the page the same way; guides show what a good entry looks like and what it updates, never writing anything.

## 6. Files changed

96 files against `main` before the reports: 81 modified, 13 added (5 modules, 2 migrations, 1 database suite, 4 test files, the ESLint config), 1 moved, 1 removed (`.eslintrc.json`); plus the 12 documents and 6 evidence images in `docs/quality-audit/`. No runtime dependency added or upgraded; development dependencies moved to ESLint 9 and gained `@eslint/eslintrc`.

## 7. Behaviour preserved

Sync engine and snapshot contract (untouched); every notification rule and decision; the PWA, its caching strategies and update flow; the global Tour (now on every phone page) and entry guides; all themes and the Liquid Glass dock; Daily Journal not opening the entry form by itself; the Admin Center's API, roles and audit log; static rendering and edge caching of every page; older app versions (both migrations are additive and the feedback route falls back); the pages' slogans (now taglines).

## 8. Performance

Idle React commits over three minutes: 12 → 6 on Home, Roadmap and Habits, 9 → 6 on Coach; idle DOM mutations 18 → 0 on Home and Habits. First Load JS unchanged or up 1 kB per route. Dispatcher bounded by construction (8 accounts in flight, 100 per batch, 40 s budget), not measured against real services.

## 9. Security risks resolved

Open redirect (QA-001); SSRF through push endpoints and the REST write path (QA-002); weak re-authentication for deletion (QA-003); clickjacking and sniffing exposure (QA-004); unrestricted script, connection, frame and worker sources (QA-020); database error disclosure (QA-011); timing-unsafe secret comparison (QA-012); nine vulnerable development packages (QA-015).

## 10–11. Tests executed and results

All passed: types, lint (ESLint 9, 0 warnings), class guard, 361 unit tests, 10 database suites (21 migrations, twice), 24 account and 29 Admin Center Playwright scenarios, production build, `npm audit` at 0, 19 targeted browser checks, a CSP violation probe (0), axe scans before and after. Not executed: Lighthouse and the repository's perf probes, `npm run seo:audit`, real-device push. See [TESTING_REPORT.md](TESTING_REPORT.md).

## 12. Database migrations required

`20261223120000_push_subscription_writes.sql`, `20261224120000_feedback_seen_scope.sql`. Additive, idempotent, no data changes; rollback statements in [DATABASE_AND_SYNC.md](DATABASE_AND_SYNC.md).

## 13. Limitations that remain

Inline scripts allowed by the CSP (nonces would end static rendering; owner decision); per-instance rate limits; new Tag Manager hosts must be added to the policy; marketing screenshots show the old headings; glass-surface contrast needs a manual check; six analytics modules lack unit tests.

## 14. Needs staging or physical devices

Push on Android, installed iOS, macOS and Windows (including the bedtime action); the batched dispatcher against PostgREST; the CSP with the production Supabase project and Tag Manager's Preview mode; installed-PWA upgrade; real concurrent saves; production-sized query plans; Supabase Auth settings.

## 15. Ready for production?

After the staging checks in [RELEASE_READINESS.md](RELEASE_READINESS.md): yes. The changes are small per commit, reversible and covered; the remaining risks were present before this branch or are listed.

## 16. Ready for native development?

Largely. Domain logic and the sync engine are pure TypeScript with injected I/O and can be shared as they are. Before starting, split the store into per-domain slices and isolate the snapshot schema; persistence, push and tab coordination need native adapters ([ARCHITECTURE_REVIEW.md](ARCHITECTURE_REVIEW.md#readiness-for-native-clients)).

## Before and after, by area

Ratings: **Strong** (designed for failure cases and tested end to end), **Adequate** (correct on the main paths, gaps known), **Weak** (confirmed defects in main paths).

| Area | Before | After | Evidence |
| --- | --- | --- | --- |
| Architecture | Strong core, untested dispatcher I/O, one upward import | Strong | ARCHITECTURE_REVIEW |
| Data integrity and sync | Strong | Strong (unchanged) | sync suites, e2e 5, 6, 19–21 |
| Security | Adequate (one P1, four P2) | Strong; nonce decision open | SECURITY_REVIEW |
| Privacy | Strong | Strong | dispatcher trimming, capped logs |
| Functional correctness | Adequate (stale day, over-broad read) | Strong on the changed paths | QA-006, QA-008 |
| UI/UX | Adequate (mixed headings, placeholder guidance) | Strong | DESIGN_REVIEW |
| Accessibility | Weak in shared components (118 + 77 automated nodes) | Adequate (22 + 10, one accepted pattern; manual checks pending) | axe before/after |
| Responsive design | Strong (no overflow at 390/1440) | Strong (320 px checked for the bar and tour) | screenshots |
| Performance | Adequate (needless per-minute work) | Adequate+ (halved idle commits) | probe-idle |
| Production reliability | Adequate (dispatcher risk) | Adequate pending staging | QA-005 tests |
| Testing | Strong in sync/admin, five modules untested in a browser | +24 unit tests, +1 DB suite, +1 browser scenario | TESTING_REPORT |
