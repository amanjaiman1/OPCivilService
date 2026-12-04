-- ════════════════════════════════════════════════════════════════
-- Admin → Users, activity first (Project PULSE)
--
-- Proves inside the database that platform_admin_users_page() puts the
-- accounts on the site now first, then the rest from the most recently
-- active to the least, then those with no recorded activity; that every
-- other order, every filter and their combinations apply to the whole
-- population before a page is cut, with exact totals and the same order on
-- every page; that the overview counts every account whatever the filters;
-- that "online" runs out after 150 seconds as platform_admin_presence()
-- says; that bad input is refused; and that only the service role, for an
-- actor with users.read, can read any of it. Time passing is played by
-- moving stored times back.
--
-- Run it in the Supabase SQL Editor after the migrations, or with
-- `npm run test:db`. One transaction, rolled back: it leaves no trace.
-- Success is one row: "All admin users activity checks passed". A failure
-- stops the script with a message starting "FAIL:".
-- ════════════════════════════════════════════════════════════════

begin;

create function public.test_pulse_expect_error(p_sql text, p_pattern text)
returns void
language plpgsql
as $$
begin
  execute p_sql;
  raise exception 'FAIL: expected an error like "%" from: %', p_pattern, p_sql;
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  if sqlerrm not like p_pattern then
    raise exception 'FAIL: "%" raised "%", expected "%"', p_sql, sqlerrm, p_pattern;
  end if;
end
$$;

-- A page's accounts, as the names before the @, in order: "ada,owner,ben".
create function public.test_pulse_names(p_page jsonb)
returns text
language sql
as $$
  select coalesce(string_agg(split_part(x ->> 'email', '@', 1), ',' order by n), '')
    from jsonb_array_elements(p_page -> 'items') with ordinality as t(x, n);
$$;

-- Throwaway accounts on the reserved .invalid domain, and their latest visits.
insert into auth.users (id, email, created_at, email_confirmed_at, banned_until) values
  ('c0000000-0000-4000-8000-000000000001', 'admin@pulse-check.invalid',     now() - interval '90 days', now(), null),
  ('c0000000-0000-4000-8000-000000000002', 'moderator@pulse-check.invalid', now() - interval '80 days', now(), null),
  ('c0000000-0000-4000-8000-000000000003', 'owner@pulse-check.invalid',     now() - interval '100 days', now(), null),
  ('c1000000-0000-4000-8000-000000000001', 'ada@pulse-check.invalid',       now() - interval '50 days', now(), null),
  ('c1000000-0000-4000-8000-000000000002', 'ben@pulse-check.invalid',       now() - interval '49 days', now(), null),
  ('c1000000-0000-4000-8000-000000000003', 'cyd@pulse-check.invalid',       now() - interval '48 days', now(), null),
  ('c1000000-0000-4000-8000-000000000004', 'dev@pulse-check.invalid',       now() - interval '47 days', now(), null),
  ('c1000000-0000-4000-8000-000000000005', 'eve@pulse-check.invalid',       now() - interval '46 days', now(), null),
  ('c1000000-0000-4000-8000-000000000006', 'fay@pulse-check.invalid',       now() - interval '10 days', now(), null),
  ('c1000000-0000-4000-8000-000000000007', 'gus@pulse-check.invalid',       now() - interval '10 days', now(), null),
  ('c1000000-0000-4000-8000-000000000008', 'hal@pulse-check.invalid',       now() - interval '45 days', now(), now() + interval '7 days'),
  ('c1000000-0000-4000-8000-000000000009', 'ivy@pulse-check.invalid',       now() - interval '44 days', null, null),
  ('c1000000-0000-4000-8000-00000000000a', 'jon@pulse-check.invalid',       now() - interval '3 days', null, null),
  ('c1000000-0000-4000-8000-00000000000b', 'kim@pulse-check.invalid',       now() - interval '5 days', now(), null);
insert into public.platform_admin_memberships (user_id, role) values
  ('c0000000-0000-4000-8000-000000000001', 'admin'),
  ('c0000000-0000-4000-8000-000000000002', 'moderator'),
  ('c0000000-0000-4000-8000-000000000003', 'super_admin');

-- ada, owner and ben are on the site (ben's last report 100 s ago); cyd left 5 s ago, more
-- recently than anyone online last reported; dev's tab vanished 200 s ago without a word;
-- eve, fay and gus were last here at the very same moment, fay and gus joined at the very
-- same moment too. admin, jon and kim have never been seen.
insert into public.platform_last_active (user_id, opened_at, active_at, left_at) values
  ('c1000000-0000-4000-8000-000000000001', now() - interval '20 minutes', now() - interval '10 seconds', null),
  ('c0000000-0000-4000-8000-000000000003', now() - interval '1 hour', now() - interval '30 seconds', null),
  ('c1000000-0000-4000-8000-000000000002', now() - interval '5 minutes', now() - interval '100 seconds', null),
  ('c1000000-0000-4000-8000-000000000003', now() - interval '30 minutes', now() - interval '5 seconds', now() - interval '5 seconds'),
  ('c1000000-0000-4000-8000-000000000004', now() - interval '10 minutes', now() - interval '200 seconds', null),
  ('c0000000-0000-4000-8000-000000000002', now() - interval '4 hours', now() - interval '3 hours', now() - interval '3 hours'),
  ('c1000000-0000-4000-8000-000000000005', null, now() - interval '2 days', now() - interval '2 days'),
  ('c1000000-0000-4000-8000-000000000006', now() - interval '2 days 1 hour', now() - interval '2 days', now() - interval '2 days'),
  ('c1000000-0000-4000-8000-000000000007', now() - interval '2 days 1 hour', now() - interval '2 days', now() - interval '2 days'),
  ('c1000000-0000-4000-8000-000000000008', now() - interval '10 days 1 hour', now() - interval '10 days', now() - interval '10 days'),
  ('c1000000-0000-4000-8000-000000000009', now() - interval '40 days 1 hour', now() - interval '40 days', now() - interval '40 days');
-- Same instant, to the microsecond, for the ties.
update public.platform_last_active set active_at = (select active_at from public.platform_last_active where user_id = 'c1000000-0000-4000-8000-000000000005'),
       left_at = (select active_at from public.platform_last_active where user_id = 'c1000000-0000-4000-8000-000000000005')
 where user_id in ('c1000000-0000-4000-8000-000000000006', 'c1000000-0000-4000-8000-000000000007');
update auth.users set created_at = (select created_at from auth.users where id = 'c1000000-0000-4000-8000-000000000006')
 where id = 'c1000000-0000-4000-8000-000000000007';

-- ── 1. Only the service role can call it, and only for users.read ──
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  perform public.platform_admin_users_page('c0000000-0000-4000-8000-000000000001');
  raise exception 'FAIL: a browser called platform_admin_users_page';
exception when insufficient_privilege then null;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  perform public.platform_admin_users_page('c0000000-0000-4000-8000-000000000001');
  raise exception 'FAIL: a signed-out visitor called platform_admin_users_page';
exception when insufficient_privilege then null;
end $$;
reset role;

set local role service_role;
do $$
begin
  -- A student, a Moderator (no users.read) and nobody at all.
  perform public.test_pulse_expect_error($q$select public.platform_admin_users_page('c1000000-0000-4000-8000-000000000001')$q$, 'platform:forbidden%');
  perform public.test_pulse_expect_error($q$select public.platform_admin_users_page('c0000000-0000-4000-8000-000000000002')$q$, 'platform:forbidden%');
  perform public.test_pulse_expect_error($q$select public.platform_admin_users_page(null)$q$, 'platform:unauthorized%');
end $$;
reset role;

-- A suspended Admin loses it at once.
update auth.users set banned_until = now() + interval '1 day' where id = 'c0000000-0000-4000-8000-000000000001';
set local role service_role;
do $$
begin
  perform public.test_pulse_expect_error($q$select public.platform_admin_users_page('c0000000-0000-4000-8000-000000000001')$q$, 'platform:forbidden%');
end $$;
reset role;
update auth.users set banned_until = null where id = 'c0000000-0000-4000-8000-000000000001';

-- ── 2. The order, across pages ───────────────────────────────────
set local role service_role;
do $$
declare
  adm constant uuid := 'c0000000-0000-4000-8000-000000000001';
  mine constant text := 'pulse-check.invalid';
  want_active constant text := 'ada,owner,ben,cyd,dev,moderator,fay,gus,eve,hal,ivy,jon,kim,admin';
  page jsonb;
  names text;
  joined text := '';
  sort text;
  want text;
begin
  -- Last active first, the default: online by their latest report (even cyd, who left after
  -- ben's last report, comes after everyone online), then the rest by their last moment,
  -- ties to the newer account and then the id, and no record last, newest account first.
  page := public.platform_admin_users_page(adm, mine);
  if public.test_pulse_names(page) <> want_active or (page ->> 'total')::int <> 14 or page ->> 'sort' <> 'active' then
    raise exception 'FAIL: the default order is %', public.test_pulse_names(page);
  end if;

  -- Cut into pages of four: the same order, every account once, the same total on each.
  for i in 0 .. 3 loop
    page := public.platform_admin_users_page(adm, mine, p_limit => 4, p_offset => i * 4);
    if (page ->> 'total')::int <> 14 or (page ->> 'limit')::int <> 4 or (page ->> 'offset')::int <> i * 4 then
      raise exception 'FAIL: page % says %', i, page - 'items';
    end if;
    names := public.test_pulse_names(page);
    if names <> '' then joined := joined || case when joined = '' then '' else ',' end || names; end if;
  end loop;
  if joined <> want_active then
    raise exception 'FAIL: four pages of four read %', joined;
  end if;
  -- Asked again, the same: nothing about the order is left to chance.
  if public.test_pulse_names(public.platform_admin_users_page(adm, mine, p_limit => 4, p_offset => 4)) <> 'dev,moderator,fay,gus' then
    raise exception 'FAIL: page two moved between two calls';
  end if;
  if jsonb_array_length(public.platform_admin_users_page(adm, mine, p_offset => 14) -> 'items') <> 0 then
    raise exception 'FAIL: a page past the end has rows';
  end if;

  -- Every other order.
  foreach sort in array array['inactive', 'newest', 'oldest', 'email', 'email_desc'] loop
    want := case sort
      when 'inactive' then 'ivy,hal,fay,gus,eve,moderator,dev,cyd,ben,owner,ada,jon,kim,admin'
      when 'newest' then 'jon,kim,fay,gus,ivy,hal,eve,dev,cyd,ben,ada,moderator,admin,owner'
      when 'oldest' then 'owner,admin,moderator,ada,ben,cyd,dev,eve,hal,ivy,fay,gus,kim,jon'
      when 'email' then 'ada,admin,ben,cyd,dev,eve,fay,gus,hal,ivy,jon,kim,moderator,owner'
      else 'owner,moderator,kim,jon,ivy,hal,gus,fay,eve,dev,cyd,ben,admin,ada'
    end;
    page := public.platform_admin_users_page(adm, mine, p_sort => sort);
    if public.test_pulse_names(page) <> want or page ->> 'sort' <> sort then
      raise exception 'FAIL: % reads %, expected %', sort, public.test_pulse_names(page), want;
    end if;
    -- The same order cut in pages.
    joined := '';
    for i in 0 .. 4 loop
      names := public.test_pulse_names(public.platform_admin_users_page(adm, mine, p_sort => sort, p_limit => 3, p_offset => i * 3));
      if names <> '' then joined := joined || case when joined = '' then '' else ',' end || names; end if;
    end loop;
    if joined <> want then
      raise exception 'FAIL: % in pages of three reads %', sort, joined;
    end if;
  end loop;
end $$;

-- ── 3. Filters, alone and together, before the page is cut ───────
do $$
declare
  adm constant uuid := 'c0000000-0000-4000-8000-000000000001';
  mine constant text := 'pulse-check.invalid';
  page jsonb;
  c record;
begin
  for c in select * from (values
      ('online',       'all',         'all',         'any', 'ada,owner,ben'),
      ('24h',          'all',         'all',         'any', 'ada,owner,ben,cyd,dev,moderator'),
      ('7d',           'all',         'all',         'any', 'ada,owner,ben,cyd,dev,moderator,fay,gus,eve'),
      ('30d',          'all',         'all',         'any', 'ada,owner,ben,cyd,dev,moderator,fay,gus,eve,hal'),
      ('inactive_7d',  'all',         'all',         'any', 'hal,ivy'),
      ('inactive_30d', 'all',         'all',         'any', 'ivy'),
      ('none',         'all',         'all',         'any', 'jon,kim,admin'),
      ('all',          'suspended',   'all',         'any', 'hal'),
      ('all',          'enabled',     'all',         'any', 'ada,owner,ben,cyd,dev,moderator,fay,gus,eve,ivy,jon,kim,admin'),
      ('all',          'confirmed',   'all',         'any', 'ada,owner,ben,cyd,dev,moderator,fay,gus,eve,hal,kim,admin'),
      ('all',          'unconfirmed', 'all',         'any', 'ivy,jon'),
      ('all',          'all',         'student',     'any', 'ada,ben,cyd,dev,fay,gus,eve,hal,ivy,jon,kim'),
      ('all',          'all',         'staff',       'any', 'owner,moderator,admin'),
      ('all',          'all',         'admin',       'any', 'admin'),
      ('all',          'all',         'moderator',   'any', 'moderator'),
      ('all',          'all',         'super_admin', 'any', 'owner'),
      ('all',          'all',         'all',         '7d',  'jon,kim'),
      ('all',          'all',         'all',         '30d', 'fay,gus,jon,kim'),
      -- Together: every group narrows the others.
      ('7d',           'enabled',     'student',     'any', 'ada,ben,cyd,dev,fay,gus,eve'),
      ('30d',          'suspended',   'student',     'any', 'hal'),
      ('none',         'unconfirmed', 'all',         '7d',  'jon'),
      ('online',       'all',         'staff',       'any', 'owner'),
      ('inactive_7d',  'confirmed',   'all',         'any', 'hal'),
      ('online',       'suspended',   'all',         'any', '')
    ) as t(activity, status, member, joined, want)
  loop
    page := public.platform_admin_users_page(adm, mine, p_activity => c.activity, p_status => c.status, p_role => c.member, p_joined => c.joined);
    if public.test_pulse_names(page) <> c.want
       or (page ->> 'total')::int <> coalesce(array_length(string_to_array(nullif(c.want, ''), ','), 1), 0) then
      raise exception 'FAIL: activity %, status %, role %, joined % reads % (total %), expected %',
        c.activity, c.status, c.member, c.joined, public.test_pulse_names(page), page ->> 'total', c.want;
    end if;
  end loop;

  -- The total counts every match, not just the page.
  page := public.platform_admin_users_page(adm, mine, p_activity => '7d', p_status => 'enabled', p_role => 'student', p_limit => 3, p_offset => 3);
  if public.test_pulse_names(page) <> 'dev,fay,gus' or (page ->> 'total')::int <> 7 then
    raise exception 'FAIL: the second page of a combined filter reads % of %', public.test_pulse_names(page), page ->> 'total';
  end if;

  -- A custom range: from 11 days ago up to (not including) 4 days ago.
  page := public.platform_admin_users_page(adm, mine, p_joined => 'range', p_joined_after => now() - interval '11 days', p_joined_before => now() - interval '4 days');
  if public.test_pulse_names(page) <> 'fay,gus,kim' then
    raise exception 'FAIL: the custom range reads %', public.test_pulse_names(page);
  end if;
  if public.test_pulse_names(public.platform_admin_users_page(adm, mine, p_joined => 'range', p_joined_after => now() - interval '6 days')) <> 'jon,kim' then
    raise exception 'FAIL: a range with only a start is wrong';
  end if;
  if public.test_pulse_names(public.platform_admin_users_page(adm, mine, p_joined => 'range', p_joined_before => now() - interval '95 days')) <> 'owner' then
    raise exception 'FAIL: a range with only an end is wrong';
  end if;

  -- Search: part of an email (case and wildcards taken literally), or an account id.
  if public.test_pulse_names(public.platform_admin_users_page(adm, 'FAY@PULSE')) <> 'fay' then
    raise exception 'FAIL: searching part of an email';
  end if;
  if public.test_pulse_names(public.platform_admin_users_page(adm, 'c1000000-0000-4000-8000-000000000007')) <> 'gus' then
    raise exception 'FAIL: searching an account id';
  end if;
  if (public.platform_admin_users_page(adm, '%') ->> 'total')::int <> 0 or (public.platform_admin_users_page(adm, '_da@') ->> 'total')::int <> 0 then
    raise exception 'FAIL: percent signs and underscores in a search act as wildcards';
  end if;
  if public.test_pulse_names(public.platform_admin_users_page(adm, 'pulse-check', p_activity => 'online', p_role => 'student')) <> 'ada,ben' then
    raise exception 'FAIL: search and filters together';
  end if;
end $$;

-- ── 4. What each row says, and the overview ──────────────────────
-- What the overview must say, counted straight from the tables as the database owner.
reset role;
select set_config('pulse.want', (
  select jsonb_build_object(
           'total', count(*),
           'online', count(*) filter (where l.left_at is null and l.active_at > now() - interval '150 seconds'),
           'active24h', count(*) filter (where l.active_at > now() - interval '24 hours'),
           'inactive30d', count(*) filter (where l.active_at <= now() - interval '30 days'),
           'noActivity', count(*) filter (where l.user_id is null))
    from auth.users u left join public.platform_last_active l on l.user_id = u.id)::text, true);
select set_config('pulse.next', (
  select (min(active_at) + interval '150 seconds')::text from public.platform_last_active
   where left_at is null and active_at > now() - interval '150 seconds'), true);
set local role service_role;
do $$
declare
  adm constant uuid := 'c0000000-0000-4000-8000-000000000001';
  page jsonb;
  r jsonb;
  k text;
  s jsonb;
  want jsonb;
begin
  page := public.platform_admin_users_page(adm, 'pulse-check.invalid');
  for k in select jsonb_object_keys(page -> 'items' -> 0) loop
    if k not in ('id', 'email', 'createdAt', 'lastSignInAt', 'emailConfirmedAt', 'bannedUntil', 'suspended', 'role', 'presence') then
      raise exception 'FAIL: a row carries %', k;
    end if;
  end loop;
  for k in select jsonb_object_keys(page -> 'items' -> 0 -> 'presence') loop
    if k not in ('openedAt', 'seenAt', 'leftAt', 'online', 'onlineUntil', 'checkedAt') then
      raise exception 'FAIL: a visit carries %', k;
    end if;
  end loop;
  if page::text like '%tabs%' then
    raise exception 'FAIL: the answer mentions the tabs';
  end if;

  -- ada: on the site, until 150 s after her last report.
  r := page -> 'items' -> 0;
  if not (r -> 'presence' ->> 'online')::boolean or r -> 'presence' -> 'leftAt' <> 'null'::jsonb
     or (r -> 'presence' ->> 'onlineUntil')::timestamptz <> (r -> 'presence' ->> 'seenAt')::timestamptz + interval '150 seconds'
     or (r -> 'presence' ->> 'checkedAt')::timestamptz <> now() or (r -> 'presence' ->> 'openedAt')::timestamptz <> now() - interval '20 minutes' then
    raise exception 'FAIL: a visit under way reads as %', r;
  end if;
  -- cyd: left 5 s ago. dev: gone without a word, so the visit ended at the last report.
  r := page -> 'items' -> 3;
  if (r -> 'presence' ->> 'online')::boolean or r -> 'presence' -> 'onlineUntil' <> 'null'::jsonb
     or (r -> 'presence' ->> 'leftAt')::timestamptz <> now() - interval '5 seconds' then
    raise exception 'FAIL: a visit that ended reads as %', r;
  end if;
  r := page -> 'items' -> 4;
  if (r -> 'presence' ->> 'online')::boolean or (r -> 'presence' ->> 'leftAt')::timestamptz <> now() - interval '200 seconds' then
    raise exception 'FAIL: a visit whose end never came reads as %', r;
  end if;
  -- No record: no visit, never an invented one.
  if page -> 'items' -> 13 -> 'presence' <> 'null'::jsonb or page -> 'items' -> 13 ->> 'email' <> 'admin@pulse-check.invalid' then
    raise exception 'FAIL: an account never seen reads as %', page -> 'items' -> 13;
  end if;
  -- Status and role as before.
  if not ((page -> 'items' -> 9 ->> 'suspended')::boolean) or page -> 'items' -> 1 ->> 'role' <> 'super_admin' then
    raise exception 'FAIL: status or role is wrong';
  end if;

  -- The overview counts every account in the database, whatever the filters or the search.
  want := current_setting('pulse.want')::jsonb;
  for s in select x -> 'summary' from (values
      (public.platform_admin_users_page(adm)),
      (public.platform_admin_users_page(adm, 'ada@pulse')),
      (public.platform_admin_users_page(adm, null, p_activity => 'none', p_role => 'staff', p_limit => 1, p_offset => 2))) as v(x)
  loop
    if s <> want then
      raise exception 'FAIL: the overview reads %, expected %', s, want;
    end if;
  end loop;
  -- Ours among them: three online, six in 24 hours, one quiet for 30 days, three never seen.
  if (want ->> 'online')::int < 3 or (want ->> 'active24h')::int < 6 or (want ->> 'inactive30d')::int < 1 or (want ->> 'noActivity')::int < 3 then
    raise exception 'FAIL: the overview misses the test accounts: %', want;
  end if;

  -- When the soonest "online" runs out: ben's, 150 s after his report 100 s ago.
  if (page ->> 'nextExpiryAt')::timestamptz <> current_setting('pulse.next')::timestamptz
     or (page ->> 'nextExpiryAt')::timestamptz > now() + interval '50 seconds' then
    raise exception 'FAIL: the next expiry reads %', page ->> 'nextExpiryAt';
  end if;
  if (page ->> 'checkedAt')::timestamptz <> now() then
    raise exception 'FAIL: checkedAt isn''t the database''s time';
  end if;
end $$;

-- ── 5. Bad input is refused ──────────────────────────────────────
do $$
declare
  adm constant text := 'c0000000-0000-4000-8000-000000000001';
begin
  perform public.test_pulse_expect_error(format('select public.platform_admin_users_page(%L, p_activity => %L)', adm, 'recent'), 'platform:invalid%');
  perform public.test_pulse_expect_error(format('select public.platform_admin_users_page(%L, p_status => %L)', adm, 'banned'), 'platform:invalid%');
  perform public.test_pulse_expect_error(format('select public.platform_admin_users_page(%L, p_role => %L)', adm, 'owner'), 'platform:invalid%');
  perform public.test_pulse_expect_error(format('select public.platform_admin_users_page(%L, p_joined => %L)', adm, '90d'), 'platform:invalid%');
  perform public.test_pulse_expect_error(format('select public.platform_admin_users_page(%L, p_sort => %L)', adm, 'id; drop table auth.users'), 'platform:invalid%');
  perform public.test_pulse_expect_error(format('select public.platform_admin_users_page(%L, p_joined => %L)', adm, 'range'), 'platform:invalid%');
  perform public.test_pulse_expect_error(format('select public.platform_admin_users_page(%L, p_joined_after => now())', adm), 'platform:invalid%');
  perform public.test_pulse_expect_error(format('select public.platform_admin_users_page(%L, p_joined => %L, p_joined_after => now(), p_joined_before => now() - interval %L)', adm, 'range', '1 day'), 'platform:invalid%');
  -- Sizes are kept in bounds rather than refused, as in the rest of the Admin Center.
  if (public.platform_admin_users_page(adm::uuid, p_limit => 1000) ->> 'limit')::int <> 100
     or (public.platform_admin_users_page(adm::uuid, p_limit => 0, p_offset => -5) ->> 'offset')::int <> 0 then
    raise exception 'FAIL: page sizes aren''t bounded';
  end if;
end $$;
reset role;

-- ── 6. "Online" runs out on time ─────────────────────────────────
-- ben's report ages past 150 s: he's no longer online, and is ordered by that report.
update public.platform_last_active set active_at = active_at - interval '60 seconds'
 where user_id = 'c1000000-0000-4000-8000-000000000002';
set local role service_role;
do $$
declare
  adm constant uuid := 'c0000000-0000-4000-8000-000000000001';
  page jsonb;
begin
  page := public.platform_admin_users_page(adm, 'pulse-check.invalid');
  if public.test_pulse_names(page) <> 'ada,owner,cyd,ben,dev,moderator,fay,gus,eve,hal,ivy,jon,kim,admin' then
    raise exception 'FAIL: after ben''s time ran out the order is %', public.test_pulse_names(page);
  end if;
  if (page -> 'items' -> 3 -> 'presence' ->> 'online')::boolean
     or (page -> 'items' -> 3 -> 'presence' ->> 'leftAt')::timestamptz <> now() - interval '160 seconds' then
    raise exception 'FAIL: ben still reads as online: %', page -> 'items' -> 3;
  end if;
  if public.test_pulse_names(public.platform_admin_users_page(adm, 'pulse-check.invalid', p_activity => 'online')) <> 'ada,owner' then
    raise exception 'FAIL: the online filter kept ben';
  end if;
end $$;
reset role;

-- Deleting an account takes it, and its visit, out of the list and the counts.
delete from auth.users where id = 'c1000000-0000-4000-8000-000000000001';
set local role service_role;
do $$
begin
  if public.test_pulse_names(public.platform_admin_users_page('c0000000-0000-4000-8000-000000000001', 'pulse-check.invalid', p_activity => 'online')) <> 'owner' then
    raise exception 'FAIL: a deleted account is still listed';
  end if;
end $$;
reset role;

rollback;

select 'All admin users activity checks passed' as result;
