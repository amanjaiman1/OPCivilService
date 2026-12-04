-- ════════════════════════════════════════════════════════════════
-- Project DISCOVER — read-only checks AFTER Release Studio's migration
-- (supabase/migrations/20261228120000_discover_release_studio.sql).
--
-- Paste into the Supabase SQL Editor and run. Read only (a read-only
-- transaction, then rollback); one row per check, every `ok` true.
-- tests/discover-sql-checks.test.ts runs it on a copy in memory.
-- ════════════════════════════════════════════════════════════════

begin transaction read only;

with fns as (
  select p.oid, p.proname
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and (p.proname like 'platform_admin_discover%' or p.proname like 'platform_public_discover%')
), perms as (
  select public.platform_role_permissions('super_admin', '{}'::jsonb) as su,
         public.platform_role_permissions('admin', '{}'::jsonb) as ad,
         public.platform_role_permissions('moderator', '{}'::jsonb) as mo
)
select check_name, ok, detail from (
  select 1 as n, 'three tables' as check_name,
         to_regclass('public.platform_discover_releases') is not null
           and to_regclass('public.platform_discover_revisions') is not null
           and to_regclass('public.platform_discover_insights') is not null as ok,
         'platform_discover_releases, platform_discover_revisions, platform_discover_insights' as detail
  union all
  select 2, 'row level security on, no policies',
         (select bool_and(c.relrowsecurity) from pg_class c where c.oid in ('public.platform_discover_releases'::regclass, 'public.platform_discover_revisions'::regclass, 'public.platform_discover_insights'::regclass))
           and not exists (select 1 from pg_policies where schemaname = 'public' and tablename like 'platform_discover%'),
         'Nothing is read or written directly from a browser.'
  union all
  select 3, 'no table privileges for anon or authenticated',
         not exists (
           select 1 from (values ('public.platform_discover_releases'), ('public.platform_discover_revisions'), ('public.platform_discover_insights')) t(name),
                         (values ('anon'), ('authenticated')) r(role),
                         (values ('select'), ('insert'), ('update'), ('delete')) p(priv)
            where has_table_privilege(r.role, t.name, p.priv)),
         'Revoked by the migration.'
  union all
  select 4, '11 admin functions, service role only',
         (select count(*) from fns where proname like 'platform_admin_discover%') = 11
           and not exists (select 1 from fns where proname like 'platform_admin_discover%'
                             and (has_function_privilege('anon', oid, 'execute') or has_function_privilege('authenticated', oid, 'execute') or not has_function_privilege('service_role', oid, 'execute'))),
         'Only the Admin API (service role) calls them; each checks the actor''s permission itself.'
  union all
  select 5, '3 public functions, readable by anyone',
         (select count(*) from fns where proname like 'platform_public_discover%') = 3
           and not exists (select 1 from fns where proname like 'platform_public_discover%' and not has_function_privilege('anon', oid, 'execute')),
         'They return published revisions only.'
  union all
  select 6, 'permissions: Super Admin all three, Admin manage and figures, Moderator none',
         (select 'releases.manage' = any (su) and 'releases.publish' = any (su) and 'releases.analytics.read' = any (su)
                 and 'releases.manage' = any (ad) and not ('releases.publish' = any (ad)) and 'releases.analytics.read' = any (ad)
                 and not (mo && array['releases.manage', 'releases.publish', 'releases.analytics.read'])
                 and 'recovery.manage' = any (su) and not ('recovery.manage' = any (ad))
            from perms),
         'The same matrix as src/lib/platform/roles.ts; recovery.manage still Super Admin only.'
  union all
  select 7, 'published revisions are frozen',
         exists (select 1 from pg_trigger where tgname = 'platform_discover_revisions_frozen' and tgrelid = 'public.platform_discover_revisions'::regclass),
         'A stored revision can''t be updated or deleted.'
  union all
  select 8, 'live updates',
         exists (select 1 from pg_trigger where tgname = 'platform_live_discover')
           and exists (select 1 from pg_trigger where tgname = 'platform_live_discover_published'),
         'Open apps and the Admin Center hear publications.'
  union all
  select 9, 'nothing published yet',
         not exists (select 1 from public.platform_discover_releases where status in ('published', 'archived'))
           and coalesce(jsonb_array_length(public.platform_public_discover_index() -> 'releases'), 0) = 0,
         'Students see nothing until the owner publishes in Release Studio.'
) checks
order by n;

rollback;
