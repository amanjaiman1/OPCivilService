# Security and privacy review

Framework: OWASP ASVS 4.0 (V1 architecture, V2–V4 authentication, sessions and access control, V5 validation, V8 data protection, V12 files, V13 API, V14 configuration). Only local builds, the mock Supabase and throwaway accounts were tested; production was read once with `curl` (response headers of two public URLs) and never written to.

## Method

| Check | How |
| --- | --- |
| Database privilege surface | Applied `schema.sql` and all migrations to PGlite with Supabase's roles, then listed every function executable by `anon`/`authenticated`, every table privilege, RLS state and policy (`has_function_privilege`, `has_table_privilege`, `pg_policies`) |
| Server routes | Read all 12 API routes and `lib/platform/server/*` for who the user is, where ids come from, what is validated, what errors leak |
| Client sinks | Searched for `dangerouslySetInnerHTML`, data-driven `href`s, redirects built from input |
| Redirects | Browser probe of `next` with tab, newline, backslash and `//` forms |
| Headers | Production and local responses |
| Dependencies | `npm audit` with and without dev dependencies |
| Content Security Policy | `securitypolicyviolation` events collected in Chromium across public pages (with Tag Manager and GA4 loading), app pages and an account's sync and file flows |

## What holds (verified, unchanged)

- **Account isolation.** `chronicle_state` and every per-account table have RLS on; browser roles have SELECT only on snapshot tables and write through `security definer` functions keyed to `auth.uid()`, each with `search_path = ''`. No `security definer` function lacks a pinned search path. `rls_isolation.sql`, `sync_safety.sql` and account e2e scenarios 3, 4, 7, 14 and 18 pass.
- **Admin Center.** Every `platform_admin_*` function is executable by `service_role` only, takes the actor id from the server after `requireAdmin` (token verified by Supabase Auth, role read fresh, permission checked) and re-checks the role in SQL. Mutations require same-origin and are rate limited per administrator. Admin e2e scenarios 2–4, 16–18 and 27 cover roles and reach.
- **Public functions** (`platform_public_*`) return published content only; the trust suite checks nothing private leaks.
- **Bedtime action credentials** are random 256-bit, stored hashed, bound to subscription, account and night, expiring, single use under row locks.
- **Crash reports and feedback** carry no email; crash reports carry no account; payload sizes are capped.
- **Rendering.** React escaping everywhere; rich text renders text nodes only; user-entered source links must be `http(s)`; JSON-LD escapes `<`.
- **Secrets.** The service-role key is read only in server modules; `.env.example` holds placeholders; no secret appears in the client bundle (`NEXT_PUBLIC_` only for public values).

## Resolved in this audit

| ID | ASVS | Issue | Fix |
| --- | --- | --- | --- |
| QA-001 | V5.1.5 | Open redirect via `next` (`/%09/host`) | Origin-checked parsing in `lib/safe-next.ts` |
| QA-002 | V5.2.6, V12.6.1 | Server-side request forgery through push endpoints; browser REST writes bypassed the API | Endpoint and key validation; INSERT/UPDATE revoked from browser roles; legacy rows skipped |
| QA-003 | V3.7.1 | Re-authentication for deletion read token issue time | Authentication time from `amr` |
| QA-004 | V14.4.3–7 | No framing, sniffing or referrer protection; framework disclosed | Response headers in `next.config.mjs` |
| QA-011 | V7.4.1 | Database error text in push route responses | Generic messages; details logged server-side |
| QA-012 | V2.9 (secret handling) | Cron secret compared non-constant-time | `timingSafeEqual` on digests |
| QA-008 | V4 (integrity of state) | One read acknowledgement cleared answers never shown | Scoped acknowledgement |
| QA-020 | V14.4.3 | No allow-list for scripts, connections, frames or workers | Full Content-Security-Policy (below) |
| QA-015 | V14.2.1 | Nine known-vulnerable development packages; end-of-life ESLint 8 | `npm audit` at 0; ESLint 9 with a flat config |

### The Content Security Policy

Scripts load only from the site and Google Tag Manager; fetches, XHR and WebSockets go only to the site, the configured Supabase project and Google's documented GA4 endpoints; frames only from the site, Supabase (PDF previews) and Tag Manager; workers, the manifest and media only from the site; no plugins, no `<base>`, forms post only to the site, and no other site may frame a page. Images may come from any https host, because changelog entries can show an external image.

What it doesn't do: inline scripts are allowed (`'unsafe-inline'`), so an injected inline script would still run, and an image request could still carry data out. Blocking inline scripts needs a nonce per response, and Next.js applies nonces only to pages rendered on every request, which would end static generation, ISR and edge caching for the whole site ([Next.js](https://nextjs.org/docs/app/guides/content-security-policy)). That trade, more function invocations and slower first loads for a stricter policy, is left for the owner. No XSS sink was found that would need it.

Checked in Chromium: no violations on 9 public pages with consent granted (Tag Manager and GA4 loaded from Google), 20 app pages, and an account signing up, syncing, receiving live updates and previewing an image, a text file and a PDF.

## Open items

- **Nonce-based scripts (owner decision).** See above.
- **Per-instance rate limits (QA-016).** Best effort on serverless; the database bounds the sensitive paths.
- **Supabase project settings** (email confirmation, password policy, redirect allow-list, SMTP) can't be checked from the repository; [RELEASE_READINESS.md](RELEASE_READINESS.md) lists them.
- **Tag Manager tags.** A tag that uses a host outside the policy is blocked until the host is added (`docs/SEO_SETUP_GUIDE.md`, section 6).

## Privacy

- The dispatcher reads trimmed snapshots without diary text, review writing or coach history, and Roadmap completions without titles; its public response now lists at most 100 accounts by an 8-character id prefix.
- Admin screens show account metadata and aggregates, not chronicle content; resource usage shows sizes and counts.
- Push payloads carry titles and bodies built from rules, never diary or sleep readings.
- Account deletion removes Storage files first, then the auth user, cascading to every table.
- The service worker caches only same-origin GETs that aren't API or RSC requests; app pages are the same static shell for everyone and hold no personal data.

## Future paid features

Feature access today is open to everyone (`lib/features.ts`, `docs/feature-access.md`) and enforced only in the UI, which is right while nothing is paid. Before charging for anything:

1. Store entitlements server-side (a table written only by a billing webhook with a verified signature, idempotent per event id).
2. Check them where the value is produced: in the database function or API route that serves a paid capability, not in components.
3. Keep data ownership independent of entitlement: a lapsed plan must never hide or delete a student's own records, only stop new use of the paid capability.
4. Treat the client's view of entitlements as display only.
