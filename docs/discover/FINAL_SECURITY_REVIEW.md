# Final security and database review

Covers everything DISCOVER adds: the student workspace, the entry points,
`/whats-new`, Release Studio, its Admin API routes and its migration.
Reviewed on 3 December 2026 on the code in PR #113. It builds on
[PRIVACY_AND_SECURITY.md](PRIVACY_AND_SECURITY.md) (Phase 01's threat model)
and [DATABASE_AND_RLS.md](DATABASE_AND_RLS.md) (the schema).

**Result: no open P0, P1 or P2 security issue.** The one thing not verified
is the migration on the hosted project, which only the owner may run.

## Trust boundaries and controls

| Boundary | Control | Checked by |
| --- | --- | --- |
| Browser to Admin API | Each route names its permission; the dispatcher verifies the session token and reads the role fresh before anything runs | `tests/discover-security.test.ts`: no session, a student, a Moderator and an Admin publishing all stop before the database |
| Cross-site requests | Mutations must come from the site's own pages | Same file: a request from another site changes nothing, whoever sends it |
| Forged addresses and actions | A release id must be a UUID or there is no route; an unknown action or revision kind is refused before the database | Same file |
| Stale or careless publication | Publishing needs the current version, the previewed revision and the title typed exactly | Same file; e2e publishing scenario |
| Oversized or malformed bodies | Release routes accept 256 KB at most (64 KB for the rest of the Admin API); bad JSON is refused before any work | Same file |
| Abuse | 120 changes per administrator per 10 minutes (the Admin API's existing limiter) | `mutationLimiter` |
| Admin API to database | Every `platform_admin_discover_*` function starts with `platform_assert(actor, permission)`: the role is checked a second time, inside the database | `test:db`; postflight check 4 |
| Release content | The validator refuses unknown keys, markup, links, backticks, scripts, URLs, `javascript:` and `data:`, unknown features, demonstrations and destinations. Text renders as React text nodes, never HTML | Same file: "content a release can never carry"; `tests/discover-manifest.test.ts` |
| Preview frame | `/release-preview` takes pages only from its own Studio page; the site sends `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN` | Same file |
| Public reads | `platform_public_discover_*` return published revisions only; a draft's words never reach a public read | Same file; `test:db` |
| Where Discover is off | Every Discover address is a real 404 before any page runs (D-02); the client chunks contain none of the catalog's text | Production-env build, searched |
| Students' progress | Ids and times only, in the account's own snapshot (RLS by `auth.uid()`); nothing kept in the browser after sign-out | `progress.ts` tests; e2e offline scenario |
| Analytics | `/discover` is a private segment: Tag Manager never loads there | `tests/analytics-isolation.test.ts` |

## Database audit

Migration `supabase/migrations/20261228120000_discover_release_studio.sql`.

| Item | Finding |
| --- | --- |
| Tables | `platform_discover_releases`, `platform_discover_revisions`, `platform_discover_insights`. Row-level security on, no policies, every table privilege revoked from `anon` and `authenticated` |
| Admin functions (11) | `security definer`, `search_path = ''`, executable by `service_role` only |
| Public functions (3) | `stable`, executable by `anon` and `authenticated`, published revisions only |
| Helpers and triggers | Closed to everyone; `search_path` pinned (the test fails on any function that isn't) |
| New in Phase 04 | `platform_discover_state(status, working)`: `immutable`, pinned path, closed like the other helpers. It only turns a state into words for the audit log (D-07) |
| Writes | Each state change writes its audit entry in the same transaction and records an idempotency key; a save from an older version is refused (`platform:conflict`) |
| Revisions | Frozen by the `platform_discover_revisions_frozen` trigger: a published revision can't be updated or deleted |
| Sizes | Working copy ≤ 200 KB, snapshot ≤ 400 KB, figures ≤ 16 KB; release key `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, ≤ 48 characters, not `history` |
| Permissions | `releases.manage` and `releases.analytics.read` for Super Admin and Admin, `releases.publish` for Super Admin only, none for Moderator. `recovery.manage` stays Super Admin only |
| Re-running | Idempotent: `create … if not exists`, `create or replace`, grants reset by one loop at the end |
| Removing | `supabase/rollback/discover_release_studio_down.sql`, in one transaction: drops the three tables and every Discover function, and puts back Popup Studio's permission matrix exactly. Tested: afterwards the preflight passes again and the migration applies again (D-11) |

### Read-only checks for the hosted project

Two scripts the owner pastes into the Supabase SQL Editor. Each runs inside
`begin transaction read only; … rollback;`, so it can't write even by
mistake. Each returns one row per check with `ok`.

| File | When | Checks |
| --- | --- | --- |
| `supabase/checks/discover_preflight.sql` | Before the migration | 1 `platform_assert` and `platform_live_notify` exist; 2 Popup Studio applied; 3 Data Guardian's `recovery.manage` present; 4 audit log, memberships and `chronicle_state` exist; 5 a Super Admin exists; 6 Release Studio not applied yet (false is fine: the migration can run again); 7 Postgres 15 or later |
| `supabase/checks/discover_postflight.sql` | After the migration | 1 the three tables; 2 RLS on, no policies; 3 no table privileges for `anon` or `authenticated`; 4 11 admin functions, service role only; 5 3 public functions, readable by anyone; 6 the permission matrix; 7 revisions frozen; 8 live-update triggers; 9 nothing published yet |

`tests/discover-sql-checks.test.ts` runs both in PGlite on a copy of the
schema: the preflight passes before the migration and the postflight after
it; each fails plainly when a prerequisite is missing or a grant is wrong;
and neither can write.

## Secrets and configuration

- No new secret. The Admin API uses the existing service-role key on the
  server only.
- One build variable: `NEXT_PUBLIC_DISCOVER_MODE`. It is public by design
  (it decides what the build contains) and holds no secret. In production
  only `live` turns Discover on; `preview` is refused there, and any value
  that isn't `preview`, `live` or `off` means off, with a warning.
- No new dependency. The accessibility audit uses axe-core, already
  installed through `eslint-plugin-jsx-a11y`.

## Findings

| # | Finding | Severity | Status |
| --- | --- | --- | --- |
| S-1 | Off-mode Discover addresses answered 200 with the not-found page | P1 | Resolved (D-02) |
| S-2 | `/whats-new` indexable while the database couldn't answer | P2 | Resolved (D-06) |
| S-3 | Later releases could slip in or retell features from outside their range | P1 (integrity) | Resolved (D-03) |
| S-4 | Release Studio's tables aren't in Data Guardian | P3 | Open, documented (O-05) |
| S-5 | The site's CSP allows inline scripts (an existing, site-wide decision in `docs/quality-audit/SECURITY_REVIEW.md`) | Not new | Unchanged; Discover renders no HTML from content |
| S-6 | The migration's grants and checks on the hosted project | Unverified | The owner runs the pre- and postflight ([OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md)) |
| S-7 | Phase 03's undo instruction (run Data Guardian's `platform_role_permissions` again) would have removed Popup Studio's five permissions from every role | P1 | Resolved (D-11): a tested removal script restores Popup Studio's matrix |
