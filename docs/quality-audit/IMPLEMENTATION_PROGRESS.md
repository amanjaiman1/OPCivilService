# Implementation progress

Branch `refactor/comprehensive-product-quality`, from `main` at `d3907d0`. Committed and pushed with the owner's go-ahead; nothing deployed and no migration applied anywhere.

## Milestones

| Milestone | State | Notes |
| --- | --- | --- |
| A · Discovery and baseline | Done | Baseline checks all green (TESTING_REPORT). Screenshots of 21 app routes and 10 public pages at 390/1440 px; axe on 11 pages and 3 dialogs; privilege audit of the database; production headers read |
| B · Critical correctness and security | Done | QA-001 to QA-005, QA-008, QA-011, QA-012, QA-020 |
| C · Architectural refinement | Done, proportionate | Trust-boundary checks and the dispatch pass as tested modules; one shared day clock; QA-021. Store slicing deliberately deferred (below) |
| D · Functional and visual | Done | QA-006, QA-007, QA-009, QA-010, QA-017, QA-018 |
| E · Performance and infrastructure | Done | Idle redraws halved on four pages; dispatcher bounded; asset cache capped; toolchain (QA-015) |
| F · Regression and release | Done locally | All suites green; staging checks in RELEASE_READINESS |

## Commits

| Commit | What |
| --- | --- |
| Close sign-in redirect, push endpoint and re-authentication gaps | QA-001, 002, 003, 005, 008, 011, 012 |
| Keep today current, name every page and fix shared accessibility | QA-006, 007, 009, 010, 013 |
| Refuse framing and sniffing, and stop announcing the framework | QA-004 |
| Lead every page with its name and keep its line of voice | QA-017 |
| Show an example entry and what saving does in every entry guide | QA-018 |
| Restrict where pages load from and send data with a full CSP | QA-020 |
| Lint with the ESLint CLI on ESLint 9 and clear dependency advisories | QA-015 |
| Move the live-update hooks into lib/platform | QA-021 |
| Cover Mocks, Mistakes, Library, Current Affairs and Knowledge Graph saves end to end | QA-022 |
| Give the tour's step bar 24px targets on phones | QA-009 |
| Add the quality audit reports | These documents, README and docs updates |

## Decisions

| Decision | Alternatives considered | Why |
| --- | --- | --- |
| Validate push endpoints by rule (https, public hostname, keys) | Allow-list of FCM, Mozilla, Apple, WNS | Removes the SSRF without risking a browser whose push host isn't listed |
| Revoke browser INSERT/UPDATE on push subscriptions | A CHECK constraint repeating the URL rule in SQL | No client ever wrote the table; one rule in one place |
| Deletion freshness from `amr` | Supabase's reauthentication nonce flow | `amr` needs no UI change and is what Supabase keeps across refreshes |
| `useDocumentTitle` in the shell | Per-route `layout.tsx` metadata | One place, no new route segments; pages are client-rendered and noindex |
| Scoped read acknowledgement as an overload | Changing the existing function's signature | Older clients keep working; no coordinated deploy |
| H1 = module name, slogan as `tagline` | Keep slogans as H1s; drop slogans | Headings, menu and tabs agree and the voice stays |
| Guides: example entry + what saving does, in the dialog and folded into Capture | A practice toggle; inline guidance on all 15 forms | Shows a useful entry and its effects without changing any form's layout or interaction count |
| CSP without nonces | Nonces with every page rendered per request | Keeps static generation, ISR and edge caching; nonces are an owner trade-off (SECURITY_REVIEW) |
| ESLint 9 with FlatCompat | Stay on ESLint 8 with `next lint`; ESLint 10 | 9 is the newest major Next 15's config supports; flat config is what Next 16 and ESLint 10 need |
| Defer splitting `lib/store.ts` into slices | Split now | A 2,000-line code move with no user-facing benefit today; the brief rules out speculative rewrites, and it belongs to the native project's first step |

## Next steps

1. Staging run of RELEASE_READINESS, then merge, migrations and production deploy.
2. Owner decision: nonce-based scripts (SECURITY_REVIEW).
3. Re-take marketing screenshots (`npm run seo:screenshots`) to show the new headings.
4. Unit tests for the analytics modules listed in TESTING_REPORT.
5. Before native work: store slices and a web-free snapshot schema (ARCHITECTURE_REVIEW).
