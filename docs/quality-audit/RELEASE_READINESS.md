# Release readiness

## Verdict

The branch is ready for staging. It is not ready for production until the two migrations are applied and the staging checks below pass. Nothing in it changes stored data, removes a feature or alters the sync contract.

## Order

1. Back up the production database (Supabase → Database → Backups) and note the current app deployment for rollback.
2. **Staging:** apply `supabase/migrations/20261223120000_push_subscription_writes.sql` and `20261224120000_feedback_seen_scope.sql` (any order). Run `supabase/tests/rls_isolation.sql` and `supabase/tests/feedback_seen.sql` in the SQL Editor; each rolls back and ends with its "passed" row.
3. Deploy the branch to a preview pointed at staging and run the checks below.
4. **Production:** apply the same two migrations, then deploy. Deploying before the migrations is safe (subscribe validation works without them; feedback falls back to the old read-all call), but the browser-write gap (QA-002) stays open until the first migration runs.

## Staging checks

| Check | Why | Pass when |
| --- | --- | --- |
| Turn on background push on Android Chrome, desktop Chrome and an installed iOS app | Endpoint validation must accept every real push host | Each device registers; "Send a test" arrives |
| Trigger `/api/push/dispatch` with `CRON_SECRET` with at least two subscribed test accounts | First run of the batched pass against PostgREST | 200 with `users`, `sent`, `skippedCount`; a second run within the hour sends nothing new |
| Bedtime notification "Sleeping now" after 21:00 on Android | Action path unchanged but its wiring moved | Bedtime recorded once; a second click says already recorded |
| Answer a test account's feedback twice, read once in between | QA-008 | The second answer shows a badge after the first was read |
| With a test account signed in for over ten minutes, call `/api/account/delete` with its current access token directly; then delete through Settings | QA-003 | The direct call is refused with code `reauthenticate`; Settings (password re-entered) deletes the account |
| Response headers on the preview | QA-004, QA-020 | `content-security-policy` names the staging Supabase project (`https://…supabase.co` and `wss://…`), `x-frame-options: SAMEORIGIN`, no `x-powered-by` |
| Browser console on the preview, signed in: open Journal, attach and preview an image and a PDF, change a setting on a second device | QA-020 | No "Refused to…" CSP messages; the second device's change arrives live |
| Open the public site in [Tag Assistant](https://tagassistant.google.com) and allow analytics | QA-020 | Tag Manager and GA4 fire; no CSP issue listed |
| Open the installed PWA after the deploy | Service worker update | "A new version is ready" appears; accepting it reloads into the new build |

## Rollback

- App: redeploy the previous Vercel deployment. The previous app works with both migrations applied (it never wrote push rows from the browser, and the old feedback function remains).
- Database: `grant insert, update on public.chronicle_push_subscriptions to authenticated;` and `drop function public.platform_mark_feedback_seen(uuid[], timestamptz);`. Neither is needed to roll back the app.
- The Content Security Policy is one header in `next.config.mjs`; if a production resource turns out to be blocked, the fix is adding its host there, or reverting that commit alone.

## Remaining limitations (known, documented)

| Limitation | Where |
| --- | --- |
| Inline scripts allowed by the CSP; sessions in `localStorage` | SECURITY_REVIEW (owner decision on nonces) |
| A new Tag Manager tag on another host is blocked until added to the policy | `docs/SEO_SETUP_GUIDE.md` §6 |
| Per-instance rate limits | QA-016 |
| Dispatcher verified with fakes, not against real services | QA-005 |
| Marketing screenshots show the previous headings | DESIGN_REVIEW |
| Contrast on glass surfaces needs a manual check per theme | DESIGN_REVIEW |
| Physical-device push and installed-PWA upgrades untested | TESTING_REPORT |
| No unit tests for the analytics behind five modules | TESTING_REPORT |

## Native readiness

Domain logic, the snapshot contract and the sync engine are reusable as they are; persistence, push and coordination need native adapters. See [ARCHITECTURE_REVIEW.md](ARCHITECTURE_REVIEW.md#readiness-for-native-clients). Recommended first step for that project: split `lib/store.ts` into per-domain slices behind the same persisted shape.
