# Executive summary

**Scope.** An independent audit of the DoOrDie web app, PWA, backend and Admin Center at `main` `d3907d0`, with corrections on `refactor/comprehensive-product-quality`. Nothing was deployed and no migration was applied.

**Overall.** The foundation is better than the brief feared. Account isolation, the sync engine (rebuilt after the November 2026 data-loss incident) and Admin Center authorisation are carefully designed and well tested, and no critical (P0) defect was found in them. The weaknesses were at the edges: trust-boundary checks on a few server routes, background-job reliability, missing security headers, and real defects in shared UI, guidance and accessibility.

**Fixed (each verified):**

| | Finding | Severity |
| --- | --- | --- |
| QA-001 | A crafted sign-in link could forward a signed-in student to another site (open redirect) | P1 |
| QA-002 | Any account could make the server send requests to arbitrary addresses through push subscriptions | P2 |
| QA-003 | Account deletion's "recent sign-in" rule was satisfied by any background token refresh | P2 |
| QA-004 | The site could be framed by other sites; no nosniff or referrer policy | P2 |
| QA-005 | The push dispatcher ran sequentially, could time out, and would then resend; accounts past 1,000 rows were never read | P2 |
| QA-006 | Day-based screens kept yesterday's date until something redrew; six components redrew every minute for no reason | P2 |
| QA-007 | The feature Tour was missing from the phone's top bar on 16 pages | P2 |
| QA-008 | Opening "Your messages" could mark answers read that were never shown | P2 |
| QA-009 | Unnamed progress bars, selects and buttons, invisible remove buttons on touch screens, small targets, invalid markup | P2 |
| QA-010 | Every app page had the same browser title | P2 |

The open decisions were taken as well: pages now lead with their module's name, with the slogan kept as a tagline (QA-017); every entry guide shows an example entry and what saving does, also beside the Daily Capture form (QA-018); a full Content Security Policy restricts scripts, connections, frames and workers (QA-020); the toolchain moved to ESLint 9 with `npm audit` at 0 (QA-015). Plus smaller fixes and a new browser test covering five modules' saves.

**Evidence.** 361 unit tests (from 337), 10 database suites with 21 migrations applied twice, 24 account and 29 Admin Center browser scenarios, production build: all pass. Automated accessibility findings fell from 118 to 22 on the 11 heaviest pages and from 77 to 10 in the entry dialogs, all one accepted badge pattern. No CSP violations with Google Tag Manager and GA4 loading. Idle React commits on Home, Roadmap and Habits halved.

**Needs the owner.** Apply two additive migrations (staging first), run the staging checks in [RELEASE_READINESS.md](RELEASE_READINESS.md), merge and deploy. One decision is left open on purpose: blocking inline scripts with nonces would make every page render per request, ending static generation and edge caching, so it is a cost trade-off for the owner.

**Not yet production-proven.** Push delivery on physical devices, the batched dispatcher against real Supabase, installed-PWA upgrades and real concurrent database writes need staging.

Detail: [FINDINGS_REGISTER.md](FINDINGS_REGISTER.md) · [FINAL_REPORT.md](FINAL_REPORT.md).
