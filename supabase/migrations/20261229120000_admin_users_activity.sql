-- Project PULSE: Admin → Users, activity first
--
-- Admin → Users lists the accounts that used DoOrDie most recently first:
-- those on the site now (latest report first), then everyone else from the
-- most recently active to the least, then the accounts with no recorded
-- activity. Search, the filters (activity, account status, role, when the
-- account joined), the order and the counts are all worked out here, over
-- every matching account, before a page is cut: page two carries on exactly
-- where page one stopped, and the totals are exact. Each row brings its
-- latest visit from the same query, so a page is one call, not two.
--
-- "Last active" is platform_last_active.active_at, the last moment the app
-- was known to be on screen (20261215120000_presence.sql), by the database's
-- clock. Never the sign-up, the last sign-in or the account being enabled.
-- "Online" is exactly what platform_admin_presence() says: the visit hasn't
-- ended and the app reported in the last 150 seconds.
--
-- Read only. One new function, callable only with the service role and only
-- for an actor with users.read (platform_assert), like the rest of Users.
-- Nothing new is stored or collected. platform_admin_list_users() and
-- platform_admin_presence() stay as they are, for an app still running the
-- previous version; the new app falls back to them until this has run.
-- No new index: the overview counts every account on each call anyway, so
-- the list's scan is already paid for (docs in the pull request).
--
-- Needs 20261204120000_platform_admin.sql and 20261215120000_presence.sql.
-- Safe to run more than once. To undo it:
--   drop function if exists public.platform_admin_users_page(uuid, text, text, text, text, text, timestamptz, timestamptz, text, int, int);

create or replace function public.platform_admin_users_page(
  p_actor uuid,
  p_search text default null,
  p_activity text default 'all',
  p_status text default 'all',
  p_role text default 'all',
  p_joined text default 'any',
  p_joined_after timestamptz default null,
  p_joined_before timestamptz default null,
  p_sort text default 'active',
  p_limit int default 25,
  p_offset int default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor_role text := public.platform_assert(p_actor, 'users.read');
  v_now timestamptz := now();
  v_q text := lower(left(public.platform_clean(p_search), 200));
  v_activity text := coalesce(p_activity, 'all');
  v_status text := coalesce(p_status, 'all');
  v_member text := coalesce(p_role, 'all');
  v_joined text := coalesce(p_joined, 'any');
  v_sort text := coalesce(p_sort, 'active');
  v_limit int := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset int := greatest(0, coalesce(p_offset, 0));
  v_pattern text;
  v_total int;
  v_items jsonb;
  v_summary jsonb;
  v_next timestamptz;
begin
  if v_activity not in ('all', 'online', '24h', '7d', '30d', 'inactive_7d', 'inactive_30d', 'none') then
    raise exception 'platform:invalid' using detail = 'Unknown activity filter.';
  end if;
  if v_status not in ('all', 'enabled', 'suspended', 'confirmed', 'unconfirmed') then
    raise exception 'platform:invalid' using detail = 'Unknown account status.';
  end if;
  if v_member not in ('all', 'student', 'staff', 'super_admin', 'admin', 'moderator') then
    raise exception 'platform:invalid' using detail = 'Unknown role.';
  end if;
  if v_joined not in ('any', '7d', '30d', 'range') then
    raise exception 'platform:invalid' using detail = 'Unknown registration period.';
  end if;
  if v_joined = 'range' and p_joined_after is null and p_joined_before is null then
    raise exception 'platform:invalid' using detail = 'Give the date range a start, an end or both.';
  end if;
  if v_joined <> 'range' and (p_joined_after is not null or p_joined_before is not null) then
    raise exception 'platform:invalid' using detail = 'Dates go with a custom date range only.';
  end if;
  if p_joined_after is not null and p_joined_before is not null and p_joined_after >= p_joined_before then
    raise exception 'platform:invalid' using detail = 'The date range has to start before it ends.';
  end if;
  if v_sort not in ('active', 'inactive', 'newest', 'oldest', 'email', 'email_desc') then
    raise exception 'platform:invalid' using detail = 'Unknown order.';
  end if;
  v_pattern := '%' || replace(replace(replace(coalesce(v_q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';

  with base as (
    -- Every account, once, with its role and its latest visit.
    select u.id, u.email, u.created_at, u.last_sign_in_at, u.email_confirmed_at, u.banned_until, m.role,
           l.user_id is not null as seen,
           l.active_at, l.opened_at, l.left_at,
           coalesce(l.left_at is null and l.active_at > v_now - interval '150 seconds', false) as online
      from auth.users u
      left join public.platform_admin_memberships m on m.user_id = u.id
      left join public.platform_last_active l on l.user_id = u.id
  ),
  matched as (
    -- Every group narrows on its own; together they all apply.
    select b.*
      from base b
     where (v_q is null or lower(b.email) like v_pattern or b.id::text = v_q)
       and case v_activity
             when 'online' then b.online
             when '24h' then b.active_at > v_now - interval '24 hours'
             when '7d' then b.active_at > v_now - interval '7 days'
             when '30d' then b.active_at > v_now - interval '30 days'
             -- Quiet for that long: known to have been here, and not since. No record is its own filter.
             when 'inactive_7d' then b.active_at <= v_now - interval '7 days'
             when 'inactive_30d' then b.active_at <= v_now - interval '30 days'
             when 'none' then not b.seen
             else true
           end
       and case v_status
             when 'enabled' then (b.banned_until is null or b.banned_until <= v_now)
             when 'suspended' then b.banned_until > v_now
             when 'confirmed' then b.email_confirmed_at is not null
             when 'unconfirmed' then b.email_confirmed_at is null
             else true
           end
       and case v_member
             when 'all' then true
             when 'student' then b.role is null
             when 'staff' then b.role is not null
             else b.role = v_member
           end
       and case v_joined
             when '7d' then b.created_at > v_now - interval '7 days'
             when '30d' then b.created_at > v_now - interval '30 days'
             when 'range' then (p_joined_after is null or b.created_at >= p_joined_after)
                           and (p_joined_before is null or b.created_at < p_joined_before)
             else true
           end
  ),
  keyed as (
    -- The order, as columns, so the page and its rows use the very same one.
    select mt.*,
           case v_sort
             when 'active' then case when mt.online then 0 when mt.seen then 1 else 2 end
             -- Least recently active: the longest quiet first, those here now after them, no record last.
             when 'inactive' then case when not mt.seen then 2 when mt.online then 1 else 0 end
             else 0
           end as k_group,
           case when v_sort = 'active' then mt.active_at end as k_recent,
           case when v_sort = 'inactive' then mt.active_at end as k_quiet,
           case when v_sort = 'newest' then mt.created_at end as k_newest,
           case when v_sort = 'oldest' then mt.created_at end as k_oldest,
           case when v_sort = 'email' then lower(mt.email) end as k_email,
           case when v_sort = 'email_desc' then lower(mt.email) end as k_email_desc
      from matched mt
  )
  select
    (select count(*) from matched),
    coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id,
               'email', p.email,
               'createdAt', p.created_at,
               'lastSignInAt', p.last_sign_in_at,
               'emailConfirmedAt', p.email_confirmed_at,
               'bannedUntil', p.banned_until,
               'suspended', coalesce(p.banned_until > v_now, false),
               'role', p.role,
               -- As platform_admin_presence() gives it; null when nothing was ever recorded.
               'presence', case when p.seen then jsonb_build_object(
                   'openedAt', p.opened_at,
                   'seenAt', p.active_at,
                   'leftAt', case when p.online then null else coalesce(p.left_at, p.active_at) end,
                   'online', p.online,
                   'onlineUntil', case when p.online then p.active_at + interval '150 seconds' end,
                   'checkedAt', v_now) end)
             -- Ties (the same moment, the same email) go to the newer account, then the id:
             -- the same order on every call, so no account is on two pages or none.
             order by p.k_group, p.k_recent desc nulls last, p.k_quiet nulls last, p.k_newest desc nulls last,
                      p.k_oldest nulls last, p.k_email nulls last, p.k_email_desc desc nulls last, p.created_at desc, p.id)
        from (select k.* from keyed k
               order by k.k_group, k.k_recent desc nulls last, k.k_quiet nulls last, k.k_newest desc nulls last,
                        k.k_oldest nulls last, k.k_email nulls last, k.k_email_desc desc nulls last, k.created_at desc, k.id
               limit v_limit offset v_offset) p
    ), '[]'::jsonb),
    -- The overview: every account, whatever the filters.
    (select jsonb_build_object(
              'total', count(*),
              'online', count(*) filter (where b.online),
              'active24h', count(*) filter (where b.active_at > v_now - interval '24 hours'),
              'inactive30d', count(*) filter (where b.active_at <= v_now - interval '30 days'),
              'noActivity', count(*) filter (where not b.seen))
       from base b),
    -- When the soonest "online" anywhere runs out unless that account reports again.
    (select min(b.active_at) + interval '150 seconds' from base b where b.online)
  into v_total, v_items, v_summary, v_next;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'items', v_items,
    'sort', v_sort,
    'summary', v_summary,
    'checkedAt', v_now,
    'nextExpiryAt', v_next);
end
$$;

revoke all on function public.platform_admin_users_page(uuid, text, text, text, text, text, timestamptz, timestamptz, text, int, int)
  from public, anon, authenticated;
grant execute on function public.platform_admin_users_page(uuid, text, text, text, text, text, timestamptz, timestamptz, text, int, int)
  to service_role;
