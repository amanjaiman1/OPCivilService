-- ════════════════════════════════════════════════════════════════
-- Project DISCOVER — removing Release Studio's migration
-- (supabase/migrations/20261228120000_discover_release_studio.sql).
--
-- ONLY for a full rollback, once Discover is off in production
-- (NEXT_PUBLIC_DISCOVER_MODE unset or "off", and redeployed) or the code
-- is rolled back. Leaving the migration applied is harmless while
-- Discover is off, so prefer that.
--
-- This DELETES every release, working copy, revision and figure. Download
-- them first (docs/discover/OWNER_DEPLOYMENT_GUIDE.md, step 19).
-- Students' progress lives in their own records and is not touched; the
-- audit log keeps its discover.* entries.
--
-- One transaction: all of it happens, or none. Afterwards the permission
-- matrix is exactly Popup Studio's (20261226120000_popup_studio.sql), as
-- before the migration, and discover_preflight.sql passes again.
-- tests/discover-sql-checks.test.ts runs it on a copy in memory.
-- ════════════════════════════════════════════════════════════════

begin;

-- 1. The three tables, with their indexes and triggers. The helpers that
--    take a release row depend on the table's type and go with it.
drop table if exists public.platform_discover_insights, public.platform_discover_revisions, public.platform_discover_releases cascade;

-- 2. The remaining functions: helpers, the 11 admin functions, the 3 public ones.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and (p.proname like 'platform\_discover\_%' or p.proname like 'platform\_admin\_discover%'
            or p.proname like 'platform\_public\_discover%')
  loop
    execute format('drop function %s', f.sig);
  end loop;
end
$$;

-- 3. The permission matrix as Popup Studio left it: releases.manage,
--    releases.publish and releases.analytics.read go; nothing else changes.
--    (Not Data Guardian's matrix: that one predates Popup Studio's permissions.)
create or replace function public.platform_role_permissions(p_role text, p_flags jsonb default '{}'::jsonb)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_role
    when 'super_admin' then array[
      'admin.access', 'analytics.read', 'users.read', 'users.suspend', 'reviews.moderate', 'reviews.hide',
      'feedback.manage', 'announcements.manage', 'changelog.manage',
      'popups.manage', 'popups.publish', 'popups.analytics.read', 'popups.critical.publish', 'popups.emergency.manage',
      'settings.manage', 'access.manage', 'audit.read', 'recovery.manage']
    when 'admin' then array[
      'admin.access', 'analytics.read', 'users.read', 'users.suspend', 'reviews.moderate', 'reviews.hide',
      'feedback.manage', 'announcements.manage', 'changelog.manage',
      'popups.manage', 'popups.publish', 'popups.analytics.read']
      || case when coalesce((p_flags ->> 'admins_read_audit')::boolean, false) then array['audit.read'] else '{}'::text[] end
    when 'moderator' then array['admin.access', 'reviews.moderate']
      || case when coalesce((p_flags ->> 'moderators_hide_reviews')::boolean, true) then array['reviews.hide'] else '{}'::text[] end
      || case when coalesce((p_flags ->> 'moderators_handle_feedback')::boolean, false) then array['feedback.manage'] else '{}'::text[] end
    else '{}'::text[]
  end
$$;

commit;
