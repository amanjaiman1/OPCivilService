# Findings register

Baseline: `main` at `d3907d0` (1 Dec 2026). Branch: `refactor/comprehensive-product-quality`.
Severity follows the brief: P0 critical, P1 high, P2 medium, P3 low. One root cause is one finding.
No P0 was found: account isolation, sync safety and admin authorisation held under every test and probe run (see [SECURITY_REVIEW.md](SECURITY_REVIEW.md)).

| ID | Sev | Module | Finding | Status |
| --- | --- | --- | --- | --- |
| QA-001 | P1 | Authentication | Open redirect after sign-in through `next` | Resolved |
| QA-002 | P2 | Push notifications | Server could be pointed at any address (SSRF) | Resolved, migration required |
| QA-003 | P2 | Account deletion | "Recent sign-in" check read the token's issue time | Resolved |
| QA-004 | P2 | Deployment | No clickjacking, nosniff or referrer headers | Resolved |
| QA-005 | P2 | Push dispatcher | One long sequential pass, silent 1,000-row cap, log written only at the end | Resolved, staging check open |
| QA-006 | P2 | All day-based views | "Today" froze until the next redraw (overnight, app resumed) | Resolved |
| QA-007 | P2 | Feature tour | Tour button missing on phones on 16 pages | Resolved |
| QA-008 | P2 | Help & feedback | Opening "Your messages" marked unseen answers read | Resolved, migration required |
| QA-009 | P2 | Accessibility (shared UI) | Unnamed controls, invalid structure, touch-invisible buttons, small targets | Resolved, one accepted residual |
| QA-010 | P2 | App shell | Every app page had the same browser title | Resolved |
| QA-011 | P3 | Push routes | Database error text returned to the browser | Resolved |
| QA-012 | P3 | Push dispatcher | Cron secret compared with `!==` | Resolved |
| QA-013 | P3 | PWA | Asset cache grew with every deploy | Resolved |
| QA-014 | P3 | Documentation | README named Next.js 14; migration list stopped at Phase 02 | Resolved |
| QA-015 | P3 | Dependencies | Dev-toolchain advisories; deprecated `next lint` on end-of-life ESLint 8 | Resolved |
| QA-016 | P3 | Server routes | Rate limits are per serverless instance | Accepted, documented |
| QA-017 | P3 | Design | Page headings mixed module names and slogans | Resolved |
| QA-018 | P3 | Guidance | Entry guide "practice" was a toggle, not a demonstration | Resolved |
| QA-019 | — | Journal ↔ syllabus | Deleting a day keeps topic status and revision schedule | Intentional, documented |
| QA-020 | P3 | Security | No resource allow-list beyond framing rules | Resolved; nonce-based scripts left as an owner decision |
| QA-021 | P3 | Architecture | `lib/` imported a hook from `components/` | Resolved |
| QA-022 | P3 | Testing | Five modules' write paths had no browser test | Resolved |

---

### QA-001 · P1 · Open redirect after sign-in
- **Evidence:** `/login?next=/%09/evil.example/phish` sent a signed-in browser to `evil.example` (Playwright probe against the local build). `new URL("/\t/evil.example", base)` resolves to `https://evil.example/`.
- **Root cause:** `safeNext` checked only the leading characters (`/`, not `//` or `/\`). URL parsing strips tabs and newlines, so `/\t/host` becomes `//host`.
- **Impact:** A link to the real sign-in page could forward a signed-in student straight to a look-alike site. The auth layout forwards signed-in visitors immediately, so no interaction was needed.
- **Correction:** `src/lib/safe-next.ts` resolves the value against a placeholder origin, keeps it only if still on that origin, and refuses control characters and backslashes.
- **Verification:** `tests/safe-next.test.ts`; browser probe: four crafted values stay on the site, `/settings` still works.

### QA-002 · P2 · Push endpoint server-side request forgery
- **Evidence:** `/api/push/subscribe` stored any string as `endpoint`; the dispatcher and `/api/push/test` POST to it from the server. `authenticated` also held INSERT and UPDATE on `chronicle_push_subscriptions` (privilege audit, PGlite), so the API check could be skipped through the REST API.
- **Correction:** `src/lib/push-endpoint.ts` (https only, a hostname rather than an IP literal or local name, default port, no credentials, at most 2,048 characters; p256dh 65 bytes, auth 16 bytes). Migration `20261223120000_push_subscription_writes.sql` revokes browser INSERT/UPDATE. The dispatcher and test route skip stored rows that fail the rule.
- **Verification:** `tests/server-guards.test.ts`; `supabase/tests/rls_isolation.sql`; HTTP check against the mock: four internal addresses refused with 400.

### QA-003 · P2 · Account deletion freshness
- **Evidence:** `/api/account/delete` accepted a token whose `iat` was under 10 minutes old; supabase-js refreshes sessions in the background, issuing new `iat` values without a sign-in.
- **Correction:** `src/lib/account/reauth.ts` reads the newest `amr` timestamp (kept across refreshes), falling back to `iat` only when `amr` is absent. The mock issues `amr` as Supabase does.
- **Verification:** unit tests; account e2e scenario 18.

### QA-004 · P2 · Security headers
- **Evidence:** production responses carried HSTS and `x-powered-by: Next.js` only.
- **Correction:** framing refused (`frame-ancestors 'self'`, `X-Frame-Options`), `nosniff`, `Referrer-Policy`, a restrictive `Permissions-Policy`, `poweredByHeader: false`. The full policy is QA-020.
- **Verification:** headers on `/`, `/dashboard` and an API route of the local production build.

### QA-005 · P2 · Push dispatcher reliability and scale
- **Evidence:** one loop awaited every device in turn; one unpaginated select (PostgREST returns at most 1,000 rows); every subscriber's id in one URL; delivery logs written once, after all sends; no `maxDuration`.
- **Impact:** a run killed after sending but before logging sends the same notices again 15 minutes later; accounts past row 1,000 were never considered.
- **Correction:** `src/lib/push-dispatch-run.ts` (`runDispatch`, dependencies injected): paged reads, batches of 100 accounts, 8 in flight, logs and pruning recorded per batch, a 40 s budget, batch rotation per quarter-hour, a capped public response. The route is wiring only, with a constant-time secret check and `maxDuration = 60`. Decisions (`decideForUser`) are unchanged.
- **Verification:** `tests/push-dispatch-run.test.ts` (8 tests). Not run against real Supabase or push services; staging check in [RELEASE_READINESS.md](RELEASE_READINESS.md).

### QA-006 · P2 · Day rollover
- **Evidence:** 44 files read `toISODate(new Date())`, many during render; an installed app resumed in the morning kept yesterday's date until something redrew. Six components re-rendered every minute only to read the date.
- **Correction:** `useToday()` in `src/lib/hooks.ts`, one shared clock (midnight timer capped at an hour, plus `visibilitychange`, `focus`, `pageshow`), read at 31 call sites in 29 files.
- **Verification:** Playwright clock at 23:59: the countdown changed from 173 to 172 days with no interaction; idle React commits halved (PERFORMANCE_REPORT).

### QA-007 · P2 · Tour on phones
- **Evidence:** the phone's Tour button rendered only `{!guide && …}`, so 16 pages with an entry guide had none, though `docs/feature-tour.md` promises it on every page.
- **Correction:** always shown; the entry guide button shrinks to the bar's 40 px.
- **Verification:** 320 and 390 px on Home, Revision and Journal: both visible, no overflow, the tour opens. [Before](evidence/topbar-before-390.png) · [after](evidence/topbar-after-390.png) · [320 px](evidence/topbar-after-320.png).

### QA-008 · P2 · Feedback answers read too broadly
- **Correction:** `platform_mark_feedback_seen(p_ids uuid[], p_through timestamptz)` (`20261224120000_feedback_seen_scope.sql`) marks only the rows shown, as shown; the route falls back until the migration runs.
- **Verification:** `supabase/tests/feedback_seen.sql`; admin e2e 6 and 24.

### QA-009 · P2 · Accessibility of shared components
- **Evidence:** axe-core 4.14 (WCAG 2.0–2.2 A/AA) on 11 pages × 2 widths: 118 nodes; on Capture, the entry guide and the tour: 77 nodes. `ListEditor` remove buttons were `opacity-0` until hover.
- **Correction:** named progress bars, selects, sliders and buttons; valid list markup; focusable heatmap scroller; 24–32 px targets (bookmark, list editor, tour step bar); names that match visible text (Capture button, week strip, sleep time fields); per-page tab titles (QA-010).
- **Residual (accepted):** the bell's "9+" badge is a status; the button's name, "Notifications, 12 unread", gives the exact count. Contrast on glass is not computable by axe and needs a manual check.
- **Verification:** pages 118 → 22 nodes, dialogs 77 → 10 nodes, all the bell badge.

### QA-010 · P2 · Page titles
- **Correction:** `appPageTitle()` (`lib/nav.ts`) and `useDocumentTitle()` (`lib/hooks.ts`).
- **Verification:** `tests/nav.test.ts`; "Revision · DoOrDie" on load and "Goals · DoOrDie" after in-app navigation.

### QA-011 to QA-014 · P3 · Hygiene
Generic errors from push routes (details logged); constant-time cron secret check; a 400-entry ceiling on the service worker's asset cache; README and docs corrected.

### QA-015 · P3 · Toolchain
- **Evidence:** `npm audit`: 9 findings (7 moderate, 2 high), all development tools; `next lint` deprecated (removed in Next 16) on ESLint 8, which is end-of-life.
- **Correction:** `npm audit fix` within existing ranges (lockfile only) → 0 findings. `npm run lint` runs `eslint src` with `eslint.config.mjs` (flat config, the same Next presets through FlatCompat) on ESLint 9, the newest major `eslint-config-next` 15 supports. Four `eslint-disable` comments for rules that aren't enabled removed.
- **Verification:** the same 98 rules at the same severities on the same 381 files; 0 errors, 0 warnings; `next build` still lints.

### QA-016 · P3 · Per-instance rate limits (accepted)
`/api/report`, `/api/push/bedtime` and admin mutations count in memory per instance; the database bounds the sensitive cases. A shared limiter is the next step if abuse appears.

### QA-017 · P3 · Headings
- **Decision:** the H1 is the module's name as the navigation says it; the slogan stays as the page's voice in a new `PageHeader` `tagline`, the emphasised first sentence under it. Eyebrows that repeated the name are gone; Mock Analytics keeps its personal one and metric pages show their coverage.
- **Verification:** H1s on 8 pages checked in a browser at 390 and 1440 px; [before](evidence/heading-before-390.png) · [after](evidence/heading-after-390.png). Marketing screenshots in `public/product/` still show the old headings until re-taken (`npm run seo:screenshots`), which was left to the owner.

### QA-018 · P3 · Entry guides
- **Decision:** each guide ends with an example of its page's form, field by field, and what saving does elsewhere, marked **Automatic**, **If you choose it** or **Your next step**, with a note where nothing else reads the record. Daily Capture shows the same beside the form, folded away per section, and its guide button follows the open section. Every statement was checked against the code (for example, goals can't measure Life readings, so the Life guide doesn't say they do).
- **Verification:** `tests/capture-routing.test.ts` (every guide has an example and effects with valid kinds; Capture sections map to their pages' guides; guides hold no record-shaped data); account e2e (the guide shows the example and changes no account data); axe: no violations in the guide or Capture. [After](evidence/guide-after-390.png); before: `docs/transformation/phase-02-evidence/after-entry-guide.png`.

### QA-019 · Intentional behaviour, documented
Deleting a journal day keeps the topic's status (a ratchet) and any revision item it scheduled. Habit and analytics counting follow the journal immediately (`journalPasses`).

### QA-020 · P3 · Content Security Policy
- **Correction:** a full policy in `next.config.mjs`: scripts from the site and Tag Manager; connections to the site, the configured Supabase project (HTTP and Realtime) and Google's GA4 endpoints; frames from the site, Supabase and Tag Manager; workers, manifest and media from the site; images from the site, data/blob and https (changelog images can be external).
- **Decision:** inline scripts stay allowed. Next.js applies nonces only to pages rendered per request, which would end static generation, ISR and edge caching for the whole site (Next.js CSP guide); that trade belongs to the owner.
- **Verification:** no violations in Chromium on 9 public pages with GTM and GA4 loading from Google, 20 app pages, and an account's sync, live updates and attachment previews; both e2e suites pass under the policy.

### QA-021 · P3 · Dependency direction
`lib/platform/client.ts` imported `useAdminUpdates` from `components/platform/live-updates.ts`; the module moved to `lib/platform/live-updates.ts` unchanged (`git mv`).

### QA-022 · P3 · Write-path coverage
Account e2e scenario 22 records a mock, a mistake (and its review), a book (read to its end), a tagged and bookmarked note, and a topic link with a fresh account, and checks each in the cloud copy.
