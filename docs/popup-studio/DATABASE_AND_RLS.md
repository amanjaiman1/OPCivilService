# Popup Studio: database and access

One additive migration: `supabase/migrations/20261226120000_popup_studio.sql`.
Tests: `supabase/tests/popup_studio.sql` (run by `npm run test:db`) and
`tests/platform-permissions-sql.test.ts` (the TypeScript and SQL permission
matrices agree).

## Tables

| Table | Holds |
| --- | --- |
| `platform_popup_campaigns` | Each campaign: name, status, priority, mode, `definition` (jsonb, ≤ 32,000 bytes), audience, delivery, dates, `revision`, `delivery_version`, links, totals kept after compaction |
| `platform_popup_revisions` | The newest 30 copies of what students saw (publish, schedule, live edits, show again) |
| `platform_popup_receipts` | One row per campaign, account and delivery version: first and last showing, counts, the first time of each action, snooze, platform, video error, the current claim |
| `platform_popup_responses` | One answer per campaign, question and account |
| `platform_popup_templates` | Templates the team saved |
| `platform_popup_media` | Uploaded images |
| `platform_popup_test_accounts` | The test list |
| `platform_popup_tests` | Tests sent: a snapshot of the campaign, for 24 hours |
| `platform_popup_config` | One row: the global pause and the delivery limits |

`platform_last_active` gains `previous_active_at`, set by a `BEFORE UPDATE`
trigger when `opened_at` changes, so "regular" and "returning" audiences can
compare this visit with the one before. The presence function is unchanged.

## Access

- Row-level security is on for every table, and every table is revoked from
  `anon` and `authenticated`. Browsers read and write only through functions.
- `platform_admin_popup*` functions: **service role only** (the Admin API).
  Each takes the actor, checks the permission with `platform_assert`, and
  writes the audit log in the same transaction.
- Seven student functions, granted to `authenticated`, always on
  `auth.uid()`: `platform_my_popups`, `platform_popup_claim`,
  `platform_popup_present`, `platform_popup_release`, `platform_popup_act`,
  `platform_popup_respond`, `platform_popup_test_seen`. A suspended account
  gets nothing.
- Helper and trigger functions are executable by no client role.
- All 53 functions set `search_path = ''`; the 40 that read or write tables
  are `security definer`, the rest (pure helpers) run as the caller.

## Permissions

`platform_role_permissions` is redefined to add five permissions (the rest is
as `20261225120000_data_guardian.sql` left it):

| Permission | Super Admin | Admin | Moderator |
| --- | --- | --- | --- |
| `popups.manage` | ✓ | ✓ | |
| `popups.publish` | ✓ | ✓ | |
| `popups.analytics.read` | ✓ | ✓ | |
| `popups.critical.publish` | ✓ | | |
| `popups.emergency.manage` | ✓ | | |

Editing a published campaign also needs `popups.publish`; making it critical
needs `popups.critical.publish`.

## Integrity

- Saves name the revision they started from (`platform:conflict` otherwise);
  actions take an idempotency key (`last_action_key`).
- Definitions are checked again in SQL (`platform_popup_definition_problem`):
  known blocks and actions, https-only links, uploaded media paths only,
  lengths and counts.
- Claims use `pg_advisory_xact_lock(724501, hashtext(user))` and a 45-second
  lease, as `platform_claim_review_invitation` does.
- Audit actions: `popup.*` and `popup_template.*`; target types `popup`,
  `popup_template`, `popup_config` and `user` (the test list). Draft autosaves
  are audited at most once per administrator every 10 minutes.

## Live updates

Triggers on the popup tables broadcast on the `popups` and `popup_activity`
areas (and to the account concerned for receipts, responses and tests). They
carry no content: they tell open pages to ask again.
