# Phase 04 integration guide

> **Superseded** by [OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md). Step 2 below was done in Phase 04 (production now honours `NEXT_PUBLIC_DISCOVER_MODE=live`), and its undo note was wrong: re-running Data Guardian's `platform_role_permissions` would remove Popup Studio's permissions. Use `supabase/rollback/discover_release_studio_down.sql` instead. Kept as a record.

Phase 03 built Release Studio, the publication lifecycle and the entry
points, and left production untouched. Phase 04 turns them on. Do these in
order; each step can be undone.

## 1. Apply the migration (owner, Supabase SQL Editor)

1. Back up first: `supabase db dump` or the dashboard's backup, kept off-site.
2. Run `supabase/migrations/20261228120000_discover_release_studio.sql` as
   one script. It is idempotent (`create … if not exists`, `create or replace`).
3. Check: `select public.platform_role_permissions('super_admin', '{}'::jsonb)`
   includes `releases.manage`, `releases.publish`, `releases.analytics.read`;
   `select public.platform_public_discover_index()` returns `{"releases": [], …}`.
4. Remove the header line "NOT APPLIED ANYWHERE YET" in the same pull request.

To undo: drop the three tables and the `platform_*discover*` functions, and
run the Data Guardian migration's `platform_role_permissions` again.

## 2. Let production build Discover

`scripts/discover-mode.mjs` forces `off` when `VERCEL_ENV=production`.
Change that rule so production honours `NEXT_PUBLIC_DISCOVER_MODE=live`
(never `preview` in production), update `tests/discover-integration.test.ts`
and the mode comments, then set `NEXT_PUBLIC_DISCOVER_MODE=live` in Vercel's
Production environment and redeploy.

With nothing published, students see nothing.

## 3. Publish

Follow [OWNER_PUBLICATION_GUIDE.md](OWNER_PUBLICATION_GUIDE.md). After the
deploy, open Home as a test student: no card until the release is
published; the card right after.

## 4. Watch

- Vercel → Usage: ISR writes (about 23,000 units a month expected), Fast
  Data Transfer (+0.5 KB a page view on app pages).
- Supabase → Usage: database size (about 100 KB a release, plus revisions).
- Release Studio figures, five students or more at a time.

## Known edges to decide in Phase 04

- An unknown `/discover/<address>` is the not-found page with status 200
  (the app's loading boundary answers first), like `/journal/<not-a-date>`.
- The cache is kept a day when nothing clears it: a build whose database
  read failed shows no entry points until the next publication or deploy,
  or a day.
- Release Studio's tables aren't in Data Guardian; keep the downloads.
