# Feature coverage

"Render + axe" means the route was opened at 390 and 1440 px in demo mode, screenshotted, probed for overflow and scanned with axe. E2E numbers refer to `tests/e2e/accounts.e2e.mjs` (A) and `tests/e2e/admin.e2e.mjs` (M) scenarios, all passing after the changes. Confidence: **High** = the write path tested end to end and the logic by unit or database tests; **Medium** = one of the two; **Low** = rendered only.

| Module | Weaknesses found | Corrected here | Remaining | Desktop / mobile | Security | Tests | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Authentication, sign-up, reset | Open redirect via `next` (QA-001) | Yes | Supabase project settings unverifiable from repo | Render + browser probe | Probe, unit | A1, A-reset, safe-next | High |
| Onboarding | — | — | — | E2E | — | A1, A17 | High |
| Home | Stale "today" (QA-006); unnamed progress (QA-009) | Yes | — | Render + axe | — | A2, unit | High |
| Daily Capture / Journal | Week strip and time names; `ListEditor` buttons; guide was a toggle (QA-018) | Yes | — | Render + axe (4 tabs) | — | A2, A8, A9, phase tests, capture-routing | High |
| Subject Progress | Unnamed select, progress; slogan H1 (QA-017) | Yes | — | Render + axe | — | unit (topics, phase-01) | Medium |
| Revision | Unnamed select; stale today | Yes | — | Render + axe | — | unit (journal-save, habit-engine), A guide check | High |
| Roadmap, weekly/monthly/yearly | Per-minute redraws | Yes (shared clock) | — | Render + axe | — | A12, A13, roadmap tests | High |
| Goals | Stale today | Yes | — | Render + axe | — | A13, goals tests | High |
| Habits | Per-minute ring replays | Yes | — | Render + axe | — | habit-engine tests | Medium |
| Life Dashboard, Sleep | Time-field names | Yes | Physical-device push actions | Render + axe | DB sleep actions | A9, sleep and life tests, `sleep_push_actions.sql` | High |
| Study Coach | Invalid list markup | Yes | — | Render + axe | — | coach tests | Medium |
| Performance Review | ARIA on spans | Yes | — | Render + axe | — | performance tests | Medium |
| Mock Analytics | No write-path test | Yes (A22) | No unit tests for `mock-analytics.ts` | Render + axe | — | A22 | Medium |
| Current Affairs | 16 px targets; no write-path test | Yes (A22) | — | Render + axe | Link scheme checked | A22 | Medium |
| Library | Unlabelled sliders; no write-path test | Yes (A22) | — | Render + axe | — | A22 | Medium |
| Mistake Tracker | Unfocusable heatmap; no write-path test | Yes (A22) | No unit tests for `mistakes.ts` | Render + axe | — | A22 | Medium |
| Knowledge Graph | Unnamed select; no write-path test | Yes (A22) | No unit tests for `graph.ts` | Render + axe | — | A22 | Medium |
| Study Heatmap | Unfocusable scroller | Yes | — | Render + axe | — | — | Low |
| Personal Diary | — | — | — | Render + axe | Excluded from dispatcher | diary tests | Medium |
| Announcements, notifications inbox | — | — | — | Render + axe | Read state per account | M7, notifications tests | High |
| Help & feedback, attention | Over-broad "read" (QA-008) | Yes | — | E2E | DB grants | M6, M24, `feedback_seen.sql` | High |
| Product reviews, invitation | — | — | — | E2E | Trust suite | M5, M13, M14, M20 | High |
| Settings, account, data, recovery | Deletion freshness (QA-003) | Yes | — | E2E | Unit, e2e | A15, A18, A21 | High |
| Push notifications | SSRF (QA-002); dispatcher (QA-005) | Yes | Real push services, staging | — | Unit, DB, HTTP | server-guards, push-dispatch(-run) | Medium |
| PWA, service worker | Unbounded asset cache (QA-013) | Yes | Installed-app upgrade on devices | — | Same-origin only; CSP | pwa-safety, worker tests | Medium |
| Feature tour, entry guides | Tour missing on phones (QA-007); guide content (QA-018); small step targets | Yes | — | Browser 320/390/1440 | Guides write nothing | A, capture-routing, browser check | High |
| Demo | — | — | — | Render (all routes) | Never touches accounts | M21, M22, demo tests | High |
| Admin Center | Hook imported upward (QA-021) | Yes | — | E2E incl. phone | Roles, grants, audit | M1–M4, M9–M12, M16–M19, M25–M29 | High |
| Public site, SEO | Missing security headers and CSP (QA-004, QA-020) | Yes | Marketing screenshots show old headings | Render + axe (10 pages) | Headers, CSP probe | seo audit not re-run | Medium |
