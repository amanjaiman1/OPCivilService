-- ════════════════════════════════════════════════════════════════
-- Project DISCOVER — read-only checks BEFORE Release Studio's migration
-- (supabase/migrations/20261228120000_discover_release_studio.sql).
--
-- Paste into the Supabase SQL Editor and run. It reads only (the whole
-- script runs in a read-only transaction and ends with rollback) and
-- returns one row per check: every `ok` must be true before the
-- migration is applied. tests/discover-sql-checks.test.ts runs it on a
-- copy of the schema in memory.
-- ════════════════════════════════════════════════════════════════

begin transaction read only;

select check_name, ok, detail from (
  -- The migrations this one builds on are applied.
  select 1 as n, 'platform admin functions (platform_assert, platform_live_notify)' as check_name,
         to_regprocedure('public.platform_assert(uuid, text)') is not null
           and to_regprocedure('public.platform_live_notify()') is not null as ok,
         'From the platform migrations; Release Studio checks permissions and announces changes with them.' as detail
  union all
  select 2, 'Popup Studio (20261226120000_popup_studio.sql)',
         to_regclass('public.platform_popup_campaigns') is not null
           and to_regprocedure('public.platform_admin_popup_save(uuid, uuid, jsonb, integer)') is not null,
         'The release''s announcement is a Popup Studio draft.'
  union all
  select 3, 'Data Guardian permission (20261225120000_data_guardian.sql)',
         coalesce('recovery.manage' = any (public.platform_role_permissions('super_admin', '{}'::jsonb)), false),
         'The new permission matrix keeps recovery.manage for Super Admins only.'
  union all
  select 4, 'audit log and memberships',
         to_regclass('public.platform_admin_audit_log') is not null and to_regclass('public.platform_admin_memberships') is not null
           and to_regclass('public.chronicle_state') is not null,
         'Release Studio audits every change and counts progress from chronicle_state.'
  union all
  -- At least one Super Admin can sign in to publish.
  select 5, 'a Super Admin exists',
         exists (select 1 from public.platform_admin_memberships where role = 'super_admin'),
         'Publishing, rollback and archive need the Super Admin role.'
  union all
  -- Not applied yet (or partly): what the migration will add is absent. If this is false, the
  -- migration (or part of it) is already there; it is safe to run again.
  select 6, 'Release Studio not applied yet',
         to_regclass('public.platform_discover_releases') is null
           and to_regclass('public.platform_discover_revisions') is null
           and to_regclass('public.platform_discover_insights') is null,
         'False is fine too: the migration only adds, and can be run again.'
  union all
  select 7, 'Postgres 15 or later',
         current_setting('server_version_num')::int >= 150000,
         'gen_random_uuid() and the jsonb functions it uses.'
) checks
order by n;

rollback;
