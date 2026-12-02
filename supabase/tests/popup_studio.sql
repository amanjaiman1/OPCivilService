-- ════════════════════════════════════════════════════════════════
-- Popup Studio checks
--
-- Proves inside the database that Popup Studio's rules hold whatever the
-- app does: no table is reachable from a browser, each role reaches only its
-- part, the delivery engine shows a campaign when it should and never when
-- it shouldn't (first opening after publication, daily boundaries, snoozes,
-- permanent dismissal, expiry, pausing, audiences, priority, limits), two
-- devices can't both claim one showing, answers are checked against the
-- question, tests never touch the figures, and deleting an account takes
-- its rows with it.
--
-- Run it in the Supabase SQL Editor after the migrations, or with
-- `npm run test:db`. One transaction, rolled back. Success is one row:
-- "All popup studio checks passed". A failure stops at "FAIL: …".
--
-- now() is fixed for a transaction, so time passing is simulated by moving
-- the stored times back.
-- ════════════════════════════════════════════════════════════════

begin;

create function public.pt_expect_error(p_sql text, p_pattern text)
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

-- Acts as a signed-in account for the security definer functions.
create function public.pt_as(p_user uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- A complete campaign definition, as src/lib/popups/schema.ts writes it.
create function public.pt_def(p_headline text default 'Mock week is here')
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'v', 1,
    'content', jsonb_build_object('category', 'announcement', 'eyebrow', null, 'headline', p_headline, 'subtitle', null,
      'media', null, 'blocks', '[{"id":"b1","type":"paragraph","text":"Three full-length mocks this week."}]'::jsonb,
      'footer', null, 'attribution', null, 'summary', null),
    'actions', jsonb_build_object('primary', jsonb_build_object('kind', 'navigate', 'label', 'Open mocks', 'target', 'mocks'),
                                  'secondary', null, 'postVideo', null),
    'dismissal', jsonb_build_object('options', '["remind_later","dismiss_forever"]'::jsonb, 'snoozeHours', 4),
    'design', jsonb_build_object('layout', 'standard', 'radius', 'lg', 'mediaPlacement', 'top', 'align', 'start',
                                 'accent', 'accent', 'animation', 'rise', 'icon', 'sparkles', 'banner', null))
$$;

insert into auth.users (id, email, created_at) values
  ('5a000000-0000-4000-8000-000000000001', 'owner@popup-check.invalid', now() - interval '90 days'),
  ('5b000000-0000-4000-8000-000000000002', 'admin@popup-check.invalid', now() - interval '90 days'),
  ('5c000000-0000-4000-8000-000000000003', 'moderator@popup-check.invalid', now() - interval '90 days'),
  ('5d000000-0000-4000-8000-000000000004', 'student@popup-check.invalid', now() - interval '60 days'),
  ('5e000000-0000-4000-8000-000000000005', 'other@popup-check.invalid', now() - interval '60 days'),
  ('5f000000-0000-4000-8000-000000000006', 'newcomer@popup-check.invalid', now() - interval '2 days'),
  ('50000000-0000-4000-8000-000000000007', 'tester@popup-check.invalid', now() - interval '60 days');
insert into public.platform_admin_memberships (user_id, role) values
  ('5a000000-0000-4000-8000-000000000001', 'super_admin'),
  ('5b000000-0000-4000-8000-000000000002', 'admin'),
  ('5c000000-0000-4000-8000-000000000003', 'moderator');
insert into public.chronicle_state (user_id, data) values
  ('5d000000-0000-4000-8000-000000000004', '{"profile": {"targetExam": "UPSC CSE 2027", "timezone": "Asia/Kolkata"}}'),
  ('5e000000-0000-4000-8000-000000000005', '{"profile": {"targetExam": "UPSC CSE 2028"}}');

-- ── 1. Nothing is reachable from a browser ───────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"5d000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
do $$
declare t text;
begin
  foreach t in array array['platform_popup_campaigns', 'platform_popup_revisions', 'platform_popup_receipts',
    'platform_popup_responses', 'platform_popup_templates', 'platform_popup_media', 'platform_popup_test_accounts',
    'platform_popup_tests', 'platform_popup_config'] loop
    perform public.pt_expect_error(format('select count(*) from public.%I', t), 'permission denied%');
    perform public.pt_expect_error(format('delete from public.%I', t), 'permission denied%');
  end loop;
  perform public.pt_expect_error(
    $q$insert into public.platform_popup_receipts (campaign_id, user_id, delivery_version) values (gen_random_uuid(), '5d000000-0000-4000-8000-000000000004', 1)$q$,
    'permission denied%');
  -- The Admin Center's functions are closed to students, whoever they name as the actor.
  perform public.pt_expect_error($q$select public.platform_admin_popups('5a000000-0000-4000-8000-000000000001')$q$, 'permission denied%');
  perform public.pt_expect_error(
    $q$select public.platform_admin_popup_set_config('5a000000-0000-4000-8000-000000000001', '{"paused": true}', 'student tries')$q$,
    'permission denied%');
  -- Helpers are closed to everyone.
  perform public.pt_expect_error($q$select public.platform_popup_figures(gen_random_uuid())$q$, 'permission denied%');
  perform public.pt_expect_error($q$select public.platform_popup_estimate('{"type":"all"}', 'once')$q$, 'permission denied%');
  -- The student functions are open, and answer for the signed-in account.
  if (public.platform_my_popups('Asia/Kolkata', '{}') ->> 'paused')::boolean then
    raise exception 'FAIL: the list says paused before anything happened';
  end if;
end $$;
reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  perform public.pt_expect_error($q$select public.platform_my_popups()$q$, 'permission denied%');
  perform public.pt_expect_error($q$select public.platform_popup_claim(gen_random_uuid(), gen_random_uuid())$q$, 'permission denied%');
end $$;
reset role;

-- Every function this migration adds opens to exactly its audience.
do $$
declare
  f record;
  student_fn boolean;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 'platform\_popup\_%' or p.proname like 'platform\_admin\_popup%'
                                            or p.proname = 'platform_my_popups') loop
    student_fn := f.proname in ('platform_my_popups', 'platform_popup_claim', 'platform_popup_present', 'platform_popup_release',
                                'platform_popup_act', 'platform_popup_respond', 'platform_popup_test_seen');
    if has_function_privilege('anon', f.oid, 'execute') then raise exception 'FAIL: anon can run %', f.proname; end if;
    if has_function_privilege('authenticated', f.oid, 'execute') is distinct from student_fn then
      raise exception 'FAIL: authenticated execute on % is wrong', f.proname;
    end if;
    if f.proname like 'platform\_admin\_popup%' and not has_function_privilege('service_role', f.oid, 'execute') then
      raise exception 'FAIL: the service role can''t run %', f.proname;
    end if;
    if not exists (select 1 from pg_proc p where p.oid = f.oid and p.proconfig @> array['search_path=""']) then
      raise exception 'FAIL: % has no pinned search_path', f.proname;
    end if;
  end loop;
end $$;

-- ── 2. Permissions: the same matrix as roles.ts ───────────────────────
do $$
declare
  owner uuid := '5a000000-0000-4000-8000-000000000001';
  adm uuid := '5b000000-0000-4000-8000-000000000002';
  modr uuid := '5c000000-0000-4000-8000-000000000003';
begin
  if not (public.platform_role_permissions('super_admin') @> array['popups.manage', 'popups.publish', 'popups.analytics.read',
                                                                 'popups.critical.publish', 'popups.emergency.manage'])
     or not (public.platform_role_permissions('admin') @> array['popups.manage', 'popups.publish', 'popups.analytics.read'])
     or public.platform_role_permissions('admin', '{"admins_read_audit": true}') && array['popups.critical.publish', 'popups.emergency.manage']
     or public.platform_role_permissions('moderator', '{"moderators_handle_feedback": true, "moderators_hide_reviews": true}')
        && array['popups.manage', 'popups.publish', 'popups.analytics.read', 'popups.critical.publish', 'popups.emergency.manage'] then
    raise exception 'FAIL: Popup Studio''s permissions are not what roles.ts says';
  end if;
  perform public.pt_expect_error(format('select public.platform_admin_popups(%L)', modr), 'platform:forbidden');
  perform public.pt_expect_error(format('select public.platform_admin_popup_set_config(%L, %L, %L)', adm, '{"paused": true}', 'Admin tries'),
                                 'platform:forbidden');
  perform public.platform_admin_popups(adm);
  perform public.platform_admin_popups(owner);
end $$;

-- ── 3. Drafts: unfinished is fine, unsafe never ───────────────────────
do $$
declare
  owner uuid := '5a000000-0000-4000-8000-000000000001';
  adm uuid := '5b000000-0000-4000-8000-000000000002';
  d jsonb;
  draft jsonb;
  cid uuid;
begin
  -- An empty headline may be saved while writing; publishing needs one.
  d := public.pt_def('');
  draft := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Unfinished draft', 'definition', d));
  cid := (draft ->> 'id')::uuid;
  if (draft ->> 'revision')::int is distinct from 1 or draft ->> 'problem' is null then
    raise exception 'FAIL: a new draft has revision % and problem %', draft ->> 'revision', draft ->> 'problem';
  end if;
  perform public.pt_expect_error(format('select public.platform_admin_popup_action(%L, %L, %L)', adm, cid, 'publish'), 'platform:invalid');
  -- Saving over someone else's newer save is a conflict, not an overwrite.
  perform public.platform_admin_popup_save(adm, cid, jsonb_build_object('name', 'Unfinished draft', 'definition', public.pt_def()), 1);
  perform public.pt_expect_error(
    format('select public.platform_admin_popup_save(%L, %L, %L::jsonb, 1)', owner, cid,
           jsonb_build_object('name', 'Stale', 'definition', public.pt_def())), 'platform:conflict');
  -- Unsafe content is refused even in a draft.
  perform public.pt_expect_error(format('select public.platform_admin_popup_save(%L, null, %L::jsonb)', adm,
    jsonb_build_object('name', 'Script link', 'definition', jsonb_set(public.pt_def(), '{actions,primary}',
      '{"kind": "external", "label": "Go", "target": "javascript:alert(1)"}'))), 'platform:invalid');
  perform public.pt_expect_error(format('select public.platform_admin_popup_save(%L, null, %L::jsonb)', adm,
    jsonb_build_object('name', 'Plain http', 'definition', jsonb_set(public.pt_def(), '{actions,primary}',
      '{"kind": "external", "label": "Go", "target": "http://example.com/"}'))), 'platform:invalid');
  perform public.pt_expect_error(format('select public.platform_admin_popup_save(%L, null, %L::jsonb)', adm,
    jsonb_build_object('name', 'Unknown action', 'definition', jsonb_set(public.pt_def(), '{actions,primary}',
      '{"kind": "eval", "label": "Run", "target": "x"}'))), 'platform:invalid');
  perform public.pt_expect_error(format('select public.platform_admin_popup_save(%L, null, %L::jsonb)', adm,
    jsonb_build_object('name', 'SVG image', 'definition', jsonb_set(public.pt_def(), '{content,media}',
      '{"kind": "image", "media": {"id": "x", "path": "campaigns/evil.svg"}}'))), 'platform:invalid');
  perform public.pt_expect_error(format('select public.platform_admin_popup_save(%L, null, %L::jsonb)', adm,
    jsonb_build_object('name', 'Bad video', 'definition', jsonb_set(public.pt_def(), '{content,media}',
      '{"kind": "youtube", "video": {"id": "<script>", "start": 0, "short": false}}'))), 'platform:invalid');
  perform public.pt_expect_error(format('select public.platform_admin_popup_save(%L, null, %L::jsonb)', adm,
    jsonb_build_object('name', 'Huge', 'definition', jsonb_set(public.pt_def(), '{content,footer}', to_jsonb(repeat('x', 33000))))),
    'platform:invalid');
  -- A never-published draft can be deleted, and the deletion is audited.
  perform public.platform_admin_popup_delete(adm, cid);
  if not exists (select 1 from public.platform_admin_audit_log where action = 'popup.deleted' and target_id = cid::text) then
    raise exception 'FAIL: deleting a draft was not audited';
  end if;
end $$;

-- ── 4. Publishing, and who may ────────────────────────────────────────
do $$
declare
  owner uuid := '5a000000-0000-4000-8000-000000000001';
  adm uuid := '5b000000-0000-4000-8000-000000000002';
  c jsonb;
  critical jsonb;
  key uuid := gen_random_uuid();
begin
  c := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Mock week', 'definition', public.pt_def()));
  c := public.platform_admin_popup_action(adm, (c ->> 'id')::uuid, 'publish', null, null, (c ->> 'revision')::int, key);
  if c ->> 'state' is distinct from 'live' or c ->> 'status' is distinct from 'published' then raise exception 'FAIL: publishing left it %', c ->> 'state'; end if;
  -- The same request again (a double click, a retry) changes nothing.
  if not (public.platform_admin_popup_action(adm, (c ->> 'id')::uuid, 'publish', null, null, null, key) ? 'repeat') then
    raise exception 'FAIL: a repeated publish was not recognised';
  end if;
  if (select count(*) from public.platform_admin_audit_log where action = 'popup.published' and target_id = c ->> 'id') is distinct from 1 then
    raise exception 'FAIL: one publication should be one audit entry';
  end if;
  if not exists (select 1 from public.platform_popup_revisions v where v.campaign_id = (c ->> 'id')::uuid and v.reason = 'published') then
    raise exception 'FAIL: no copy of what students see was kept';
  end if;
  perform set_config('pt.mock', c ->> 'id', true);
  -- A published campaign can't be deleted, only archived.
  perform public.pt_expect_error(format('select public.platform_admin_popup_delete(%L, %L)', adm, c ->> 'id'), 'platform:invalid');
  -- Critical needs a Super Admin.
  critical := public.platform_admin_popup_save(adm, null,
    jsonb_build_object('name', 'Maintenance tonight', 'priority', 'critical', 'definition', public.pt_def('Maintenance at 23:00')));
  perform public.pt_expect_error(format('select public.platform_admin_popup_action(%L, %L, %L)', adm, critical ->> 'id', 'publish'),
                                 'platform:forbidden');
  -- Publish it later in the run; keep it as a draft for now.
  perform set_config('pt.critical', critical ->> 'id', true);
end $$;

-- ── 5. The first opening after publication ────────────────────────────
do $$
declare
  student uuid := '5d000000-0000-4000-8000-000000000004';
  mock uuid := current_setting('pt.mock')::uuid;
  list jsonb;
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  claim jsonb;
begin
  -- The student opened the app this morning, long before it was published.
  insert into public.platform_last_active (user_id, opened_at, active_at) values (student, now() - interval '6 hours', now() - interval '5 hours');
  perform public.pt_as(student);
  list := public.platform_my_popups('Asia/Kolkata', '{"platform": "web"}');
  if not (list -> 'items') @> jsonb_build_array(jsonb_build_object('id', mock)) then
    raise exception 'FAIL: a newly published campaign is missing for a student who visited earlier today: %', list;
  end if;
  if (list -> 'items' -> 0) ? 'definition' then raise exception 'FAIL: the list carries content'; end if;
  -- Two devices at once: one gets it, the other waits.
  claim := public.platform_popup_claim(mock, a, 'Asia/Kolkata', '{"platform": "web"}');
  if not (claim ->> 'ok')::boolean then raise exception 'FAIL: the first claim failed: %', claim; end if;
  if claim -> 'campaign' ? 'name' or claim -> 'campaign' ? 'audience' or claim -> 'campaign' ? 'createdBy' then
    raise exception 'FAIL: a student received the internal name, the audience or the author';
  end if;
  if claim #>> '{campaign,definition,content,headline}' is distinct from 'Mock week is here' then raise exception 'FAIL: the claim has no content'; end if;
  if (public.platform_popup_claim(mock, b, 'Asia/Kolkata', '{}') ->> 'reason') is distinct from 'busy' then
    raise exception 'FAIL: a second device claimed the same showing';
  end if;
  -- The same attempt again is the same answer.
  if not (public.platform_popup_claim(mock, a, 'Asia/Kolkata', '{}') ->> 'ok')::boolean then
    raise exception 'FAIL: a retried claim was refused';
  end if;
  -- The first device crashed: its lease runs out and the second can claim.
  update public.platform_popup_receipts set claim_until = now() - interval '1 second' where campaign_id = mock and user_id = student;
  claim := public.platform_popup_claim(mock, b, 'Asia/Kolkata', '{"platform": "pwa"}');
  if not (claim ->> 'ok')::boolean then raise exception 'FAIL: an abandoned claim blocked another device: %', claim; end if;
  -- The crashed device's late confirmation doesn't count; the current one does, once.
  if (public.platform_popup_present(mock, a, 'Asia/Kolkata', '{}') ->> 'reason') is distinct from 'stale' then
    raise exception 'FAIL: a stale lease was confirmed';
  end if;
  if not (public.platform_popup_present(mock, b, 'Asia/Kolkata', '{"platform": "pwa"}') ->> 'ok')::boolean then
    raise exception 'FAIL: the current lease could not confirm';
  end if;
  if not (public.platform_popup_present(mock, b, 'Asia/Kolkata', '{}') ? 'repeat') then
    raise exception 'FAIL: confirming twice was not recognised';
  end if;
  if (select shown_count from public.platform_popup_receipts where campaign_id = mock and user_id = student) is distinct from 1
     or (select platform from public.platform_popup_receipts where campaign_id = mock and user_id = student) is distinct from 'pwa' then
    raise exception 'FAIL: one showing should be one impression, on the device that showed it';
  end if;
  -- Shown once: a reload, another page or another device doesn't bring it back.
  list := public.platform_my_popups('Asia/Kolkata', '{}');
  if (list -> 'items') @> jsonb_build_array(jsonb_build_object('id', mock)) then
    raise exception 'FAIL: a once-only campaign came back after it was shown';
  end if;
  if (public.platform_popup_claim(mock, gen_random_uuid(), 'Asia/Kolkata', '{}') ->> 'reason') is distinct from 'shown' then
    raise exception 'FAIL: a once-only campaign could be claimed again';
  end if;
  -- A claim released without a showing leaves no row behind.
  perform public.pt_as('5e000000-0000-4000-8000-000000000005');
  a := gen_random_uuid();
  perform public.platform_popup_claim(mock, a, 'UTC', '{}');
  perform public.platform_popup_release(mock, a);
  if exists (select 1 from public.platform_popup_receipts where campaign_id = mock and user_id = '5e000000-0000-4000-8000-000000000005') then
    raise exception 'FAIL: a released claim left a receipt';
  end if;
end $$;

-- ── 6. Interactions: once each, only after a showing ──────────────────
do $$
declare
  student uuid := '5d000000-0000-4000-8000-000000000004';
  other uuid := '5e000000-0000-4000-8000-000000000005';
  mock uuid := current_setting('pt.mock')::uuid;
  e uuid := gen_random_uuid();
begin
  perform public.pt_as(other);
  if (public.platform_popup_act(mock, 'primary', gen_random_uuid(), 'UTC', '{}') ->> 'reason') is distinct from 'not_shown' then
    raise exception 'FAIL: an interaction was recorded for a campaign never shown';
  end if;
  perform public.pt_as(student);
  perform public.platform_popup_act(mock, 'primary', e, 'Asia/Kolkata', '{}');
  if not (public.platform_popup_act(mock, 'primary', e, 'Asia/Kolkata', '{}') ? 'repeat') then
    raise exception 'FAIL: a retried interaction was not recognised';
  end if;
  perform public.platform_popup_act(mock, 'completed', gen_random_uuid(), 'Asia/Kolkata', '{}');
  if (select count(*) from public.platform_popup_receipts where campaign_id = mock and primary_at is not null and completed_at is not null) is distinct from 1 then
    raise exception 'FAIL: the click and the visit were not recorded';
  end if;
  if (public.platform_popup_act(mock, 'drop_table', gen_random_uuid(), 'UTC', '{}') ->> 'reason') is distinct from 'invalid' then
    raise exception 'FAIL: an unknown interaction was accepted';
  end if;
end $$;

-- ── 7. Daily, snoozes, until acknowledged, don't show again ───────────
do $$
declare
  adm uuid := '5b000000-0000-4000-8000-000000000002';
  student uuid := '5d000000-0000-4000-8000-000000000004';
  daily jsonb;
  ack jsonb;
  l uuid;
  r jsonb;
begin
  -- No limits in the way of this section: they're checked on their own below.
  update public.platform_popup_config set min_gap_minutes = 5, daily_cap_normal = 3, daily_cap_high = 3 where id;
  daily := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Daily reminder', 'mode', 'daily',
    'priority', 'high', 'definition', public.pt_def('Log today''s hours')));
  daily := public.platform_admin_popup_action(adm, (daily ->> 'id')::uuid, 'publish');
  perform set_config('pt.daily', daily ->> 'id', true);
  update public.platform_popup_receipts set last_shown_at = last_shown_at - interval '1 hour' where user_id = student;
  perform public.pt_as(student);
  l := gen_random_uuid();
  if not (public.platform_popup_claim((daily ->> 'id')::uuid, l, 'Asia/Kolkata', '{}') ->> 'ok')::boolean then
    raise exception 'FAIL: the daily campaign could not be claimed';
  end if;
  perform public.platform_popup_present((daily ->> 'id')::uuid, l, 'Asia/Kolkata', '{}');
  if (public.platform_popup_claim((daily ->> 'id')::uuid, gen_random_uuid(), 'Asia/Kolkata', '{}') ->> 'reason') is distinct from 'shown_today' then
    raise exception 'FAIL: a daily campaign showed twice in one day';
  end if;
  -- The next local day: it comes back.
  update public.platform_popup_receipts set last_shown_day = last_shown_day - 1, last_shown_at = last_shown_at - interval '1 day'
   where campaign_id = (daily ->> 'id')::uuid;
  if (public.platform_popup_claim((daily ->> 'id')::uuid, gen_random_uuid(), 'Asia/Kolkata', '{}') ->> 'ok')::boolean is not true then
    raise exception 'FAIL: a daily campaign didn''t come back the next day';
  end if;
  update public.platform_popup_receipts set claim_id = null, claim_until = null where campaign_id = (daily ->> 'id')::uuid;

  -- Until acknowledged: offered again after a while, never once acknowledged.
  ack := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Read the new rules', 'mode', 'until_ack',
    'priority', 'high', 'delivery', '{"reofferHours": 8, "maxShows": 3}'::jsonb, 'definition', public.pt_def('New sync rules')));
  ack := public.platform_admin_popup_action(adm, (ack ->> 'id')::uuid, 'publish');
  update public.platform_popup_receipts set last_shown_at = last_shown_at - interval '2 hours', last_shown_day = last_shown_day - 1
   where user_id = student;
  l := gen_random_uuid();
  perform public.platform_popup_claim((ack ->> 'id')::uuid, l, 'Asia/Kolkata', '{}');
  perform public.platform_popup_present((ack ->> 'id')::uuid, l, 'Asia/Kolkata', '{}');
  perform public.platform_popup_act((ack ->> 'id')::uuid, 'close', gen_random_uuid(), 'Asia/Kolkata', '{}');
  if (public.platform_popup_claim((ack ->> 'id')::uuid, gen_random_uuid(), 'Asia/Kolkata', '{}') ->> 'reason') is distinct from 'too_soon' then
    raise exception 'FAIL: an unacknowledged campaign came straight back';
  end if;
  update public.platform_popup_receipts set last_shown_at = now() - interval '9 hours', last_shown_day = last_shown_day - 1
   where user_id = student;
  l := gen_random_uuid();
  if not (public.platform_popup_claim((ack ->> 'id')::uuid, l, 'Asia/Kolkata', '{}') ->> 'ok')::boolean then
    raise exception 'FAIL: an unacknowledged campaign wasn''t offered again';
  end if;
  perform public.platform_popup_present((ack ->> 'id')::uuid, l, 'Asia/Kolkata', '{}');
  perform public.platform_popup_act((ack ->> 'id')::uuid, 'acknowledge', gen_random_uuid(), 'Asia/Kolkata', '{}');
  update public.platform_popup_receipts set last_shown_at = now() - interval '30 hours', last_shown_day = last_shown_day - 2
   where user_id = student;
  if (public.platform_popup_claim((ack ->> 'id')::uuid, gen_random_uuid(), 'Asia/Kolkata', '{}') ->> 'reason') is distinct from 'acknowledged' then
    raise exception 'FAIL: an acknowledged campaign was offered again';
  end if;

  -- Remind me later: gone until the snooze ends, then owed one more showing.
  update public.platform_popup_receipts set last_shown_day = last_shown_day - 1 where campaign_id = (daily ->> 'id')::uuid;
  l := gen_random_uuid();
  perform public.platform_popup_claim((daily ->> 'id')::uuid, l, 'Asia/Kolkata', '{}');
  perform public.platform_popup_present((daily ->> 'id')::uuid, l, 'Asia/Kolkata', '{}');
  r := public.platform_popup_act((daily ->> 'id')::uuid, 'remind_later', gen_random_uuid(), 'Asia/Kolkata', '{}');
  if (r ->> 'snoozed')::boolean is not true or (r ->> 'snoozedUntil')::timestamptz is distinct from now() + interval '4 hours' then
    raise exception 'FAIL: Remind me later didn''t snooze for the campaign''s four hours: %', r;
  end if;
  if (public.platform_popup_claim((daily ->> 'id')::uuid, gen_random_uuid(), 'Asia/Kolkata', '{}') ->> 'reason') is distinct from 'snoozed' then
    raise exception 'FAIL: a snoozed campaign could be claimed';
  end if;
  update public.platform_popup_receipts set snoozed_until = now() - interval '1 minute' where campaign_id = (daily ->> 'id')::uuid;
  l := gen_random_uuid();
  if not (public.platform_popup_claim((daily ->> 'id')::uuid, l, 'Asia/Kolkata', '{}') ->> 'ok')::boolean then
    raise exception 'FAIL: a snooze that ran out didn''t bring the campaign back the same day';
  end if;
  perform public.platform_popup_present((daily ->> 'id')::uuid, l, 'Asia/Kolkata', '{}');
  if (select snoozed_until from public.platform_popup_receipts where campaign_id = (daily ->> 'id')::uuid) is not null then
    raise exception 'FAIL: showing a snoozed campaign didn''t settle the snooze';
  end if;
  -- Remind me tomorrow: the student's next local midnight.
  r := public.platform_popup_act((daily ->> 'id')::uuid, 'remind_tomorrow', gen_random_uuid(), 'Asia/Kolkata', '{}');
  if (r ->> 'snoozedUntil')::timestamptz is distinct from (((now() at time zone 'Asia/Kolkata')::date + 1)::timestamp at time zone 'Asia/Kolkata') then
    raise exception 'FAIL: Remind me tomorrow isn''t the next local day: %', r;
  end if;
  -- Three snoozes at most; a fourth is a plain close.
  update public.platform_popup_receipts set snooze_count = 3 where campaign_id = (daily ->> 'id')::uuid;
  if (public.platform_popup_act((daily ->> 'id')::uuid, 'remind_later', gen_random_uuid(), 'Asia/Kolkata', '{}') ->> 'snoozed')::boolean then
    raise exception 'FAIL: snoozing went past three';
  end if;
  -- Don't show again: never, even when the campaign is shown again as a new version.
  update public.platform_popup_receipts set snoozed_until = null where campaign_id = (daily ->> 'id')::uuid;
  perform public.platform_popup_act((daily ->> 'id')::uuid, 'dismiss_forever', gen_random_uuid(), 'Asia/Kolkata', '{}');
  update public.platform_popup_receipts set last_shown_day = last_shown_day - 3, last_shown_at = now() - interval '3 days'
   where campaign_id = (daily ->> 'id')::uuid;
  perform public.platform_admin_popup_action(adm, (daily ->> 'id')::uuid, 'redistribute');
  if (public.platform_popup_claim((daily ->> 'id')::uuid, gen_random_uuid(), 'Asia/Kolkata', '{}') ->> 'reason') is distinct from 'dismissed' then
    raise exception 'FAIL: a dismissed campaign came back as a new version';
  end if;
end $$;

-- ── 8. A new version for everyone; an edit for no one ────────────────
do $$
declare
  adm uuid := '5b000000-0000-4000-8000-000000000002';
  student uuid := '5d000000-0000-4000-8000-000000000004';
  mock uuid := current_setting('pt.mock')::uuid;
  c jsonb;
  l uuid;
begin
  -- Editing the live campaign keeps everyone's state.
  c := public.platform_admin_popup_get(adm, mock);
  c := public.platform_admin_popup_save(adm, mock, jsonb_build_object('name', 'Mock week', 'definition', public.pt_def('Mock week: new times')),
                                        (c ->> 'revision')::int);
  if (c ->> 'deliveryVersion')::int is distinct from 1 or (c ->> 'revision')::int is distinct from 2 then
    raise exception 'FAIL: an edit changed the delivery version: %', c;
  end if;
  update public.platform_popup_receipts set last_shown_at = now() - interval '2 days', last_shown_day = last_shown_day - 2 where user_id = student;
  perform public.pt_as(student);
  if (public.platform_popup_claim(mock, gen_random_uuid(), 'Asia/Kolkata', '{}') ->> 'reason') is distinct from 'shown' then
    raise exception 'FAIL: editing a live campaign showed it again';
  end if;
  -- A new version is shown again, with the new content.
  c := public.platform_admin_popup_action(adm, mock, 'redistribute');
  if (c ->> 'deliveryVersion')::int is distinct from 2 then raise exception 'FAIL: redistributing didn''t make a new version'; end if;
  l := gen_random_uuid();
  c := public.platform_popup_claim(mock, l, 'Asia/Kolkata', '{}');
  if not (c ->> 'ok')::boolean or c #>> '{campaign,definition,content,headline}' is distinct from 'Mock week: new times' then
    raise exception 'FAIL: the new version wasn''t offered: %', c;
  end if;
  perform public.platform_popup_release(mock, l);
  if not exists (select 1 from public.platform_admin_audit_log where action = 'popup.redistributed' and target_id = mock::text) then
    raise exception 'FAIL: redistribution was not audited';
  end if;
end $$;

-- ── 9. Expiry, scheduling, pausing ────────────────────────────────────
do $$
declare
  owner uuid := '5a000000-0000-4000-8000-000000000001';
  adm uuid := '5b000000-0000-4000-8000-000000000002';
  other uuid := '5e000000-0000-4000-8000-000000000005';
  c jsonb;
  later jsonb;
  list jsonb;
begin
  update public.platform_popup_receipts set last_shown_at = now() - interval '2 days', last_shown_day = last_shown_day - 2;
  c := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Ending soon', 'definition', public.pt_def('Last call')));
  c := public.platform_admin_popup_action(adm, (c ->> 'id')::uuid, 'publish', null, now() + interval '1 hour');
  later := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Next week', 'definition', public.pt_def('Coming soon')));
  later := public.platform_admin_popup_action(adm, (later ->> 'id')::uuid, 'publish', now() + interval '2 days');
  if later ->> 'state' is distinct from 'scheduled' then raise exception 'FAIL: a future start isn''t scheduled'; end if;
  perform public.pt_as(other);
  list := public.platform_my_popups('UTC', '{}');
  if (list -> 'items') @> jsonb_build_array(jsonb_build_object('id', later ->> 'id')) then
    raise exception 'FAIL: a scheduled campaign is offered before its start';
  end if;
  if (list ->> 'nextChangeAt')::timestamptz > now() + interval '1 hour' then
    raise exception 'FAIL: the list doesn''t say when the next change comes: %', list ->> 'nextChangeAt';
  end if;
  -- Its start arrives: nothing ran at that moment, and it's offered.
  update public.platform_popup_campaigns set starts_at = now() - interval '1 minute' where id = (later ->> 'id')::uuid;
  if not (public.platform_my_popups('UTC', '{}') -> 'items') @> jsonb_build_array(jsonb_build_object('id', later ->> 'id')) then
    raise exception 'FAIL: a scheduled campaign didn''t start';
  end if;
  -- Its end passes: never offered again.
  update public.platform_popup_campaigns set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 second'
   where id = (c ->> 'id')::uuid;
  if (public.platform_popup_claim((c ->> 'id')::uuid, gen_random_uuid(), 'UTC', '{}') ->> 'reason') is distinct from 'not_live' then
    raise exception 'FAIL: an expired campaign was claimed';
  end if;
  if (select public.platform_popup_state(x) from public.platform_popup_campaigns x where x.id = (c ->> 'id')::uuid) is distinct from 'expired' then
    raise exception 'FAIL: an ended window isn''t "expired"';
  end if;
  -- Paused: not offered, and the list says it's no longer running.
  perform public.platform_admin_popup_action(adm, (later ->> 'id')::uuid, 'pause', null, null, null, null, 'Wrong date in it');
  list := public.platform_my_popups('UTC', '{}');
  if (list -> 'items') @> jsonb_build_array(jsonb_build_object('id', later ->> 'id')) or (list -> 'live') ? (later ->> 'id') then
    raise exception 'FAIL: a paused campaign is still offered or listed as running';
  end if;
  if (public.platform_popup_claim((later ->> 'id')::uuid, gen_random_uuid(), 'UTC', '{}') ->> 'reason') is distinct from 'not_live' then
    raise exception 'FAIL: a paused campaign was claimed';
  end if;
  perform public.platform_admin_popup_action(adm, (later ->> 'id')::uuid, 'end');
  -- The global pause: nothing at all, until it's lifted.
  perform public.pt_expect_error(format('select public.platform_admin_popup_set_config(%L, %L::jsonb, null)', owner, '{"paused": true}'),
                                 'platform:invalid');
  perform public.platform_admin_popup_set_config(owner, '{"paused": true}', 'A campaign links to the wrong page');
  list := public.platform_my_popups('UTC', '{}');
  if not (list ->> 'paused')::boolean or jsonb_array_length(list -> 'items') is distinct from 0 then
    raise exception 'FAIL: the global pause didn''t empty the list';
  end if;
  if (public.platform_popup_claim(current_setting('pt.mock')::uuid, gen_random_uuid(), 'UTC', '{}') ->> 'reason') is distinct from 'paused' then
    raise exception 'FAIL: a claim got through the global pause';
  end if;
  if not exists (select 1 from public.platform_admin_audit_log where action = 'popup.paused_all' and reason = 'A campaign links to the wrong page') then
    raise exception 'FAIL: the global pause wasn''t audited with its reason';
  end if;
  perform public.platform_admin_popup_set_config(owner, '{"paused": false}', null);
  if (public.platform_my_popups('UTC', '{}') ->> 'paused')::boolean then raise exception 'FAIL: lifting the pause didn''t'; end if;
  -- Limits stay within what Popup Studio allows.
  perform public.pt_expect_error(format('select public.platform_admin_popup_set_config(%L, %L::jsonb)', owner, '{"dailyCapNormal": 50}'),
                                 'platform:invalid');
end $$;

-- ── 10. Audiences ─────────────────────────────────────────────────────
do $$
declare
  adm uuid := '5b000000-0000-4000-8000-000000000002';
  student uuid := '5d000000-0000-4000-8000-000000000004';
  other uuid := '5e000000-0000-4000-8000-000000000005';
  newcomer uuid := '5f000000-0000-4000-8000-000000000006';
  c jsonb;
  cid uuid;
begin
  update public.platform_popup_receipts set last_shown_at = now() - interval '3 days', last_shown_day = last_shown_day - 3;
  -- Chosen accounts only.
  c := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Just for one', 'audience',
    jsonb_build_object('type', 'accounts', 'accounts', jsonb_build_array(other)), 'definition', public.pt_def()));
  cid := (public.platform_admin_popup_action(adm, (c ->> 'id')::uuid, 'publish') ->> 'id')::uuid;
  perform public.pt_as(student);
  if (public.platform_popup_claim(cid, gen_random_uuid(), 'UTC', '{}') ->> 'reason') is distinct from 'audience' then
    raise exception 'FAIL: an account outside a chosen audience could claim';
  end if;
  perform public.pt_as(other);
  if not (public.platform_my_popups('UTC', '{}') -> 'items') @> jsonb_build_array(jsonb_build_object('id', cid)) then
    raise exception 'FAIL: the chosen account isn''t offered it';
  end if;
  perform public.platform_admin_popup_action(adm, cid, 'end');
  -- New accounts.
  c := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Welcome', 'mode', 'welcome',
    'delivery', '{"maxAccountAgeDays": 7}'::jsonb, 'definition', public.pt_def('Welcome to DoOrDie')));
  cid := (public.platform_admin_popup_action(adm, (c ->> 'id')::uuid, 'publish') ->> 'id')::uuid;
  perform public.pt_as(student);
  if (public.platform_popup_claim(cid, gen_random_uuid(), 'UTC', '{}') ->> 'reason') is distinct from 'not_new' then
    raise exception 'FAIL: a two-month-old account got the welcome campaign';
  end if;
  perform public.pt_as(newcomer);
  if not (public.platform_popup_claim(cid, gen_random_uuid(), 'UTC', '{}') ->> 'ok')::boolean then
    raise exception 'FAIL: a new account didn''t get the welcome campaign';
  end if;
  update public.platform_popup_receipts set claim_id = null, claim_until = null where user_id = newcomer;
  perform public.platform_admin_popup_action(adm, cid, 'end');
  -- Exam years come from the profile when claiming, whatever the app says.
  c := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'CSE 2027 only', 'audience',
    '{"type": "all", "examYears": ["2027"]}'::jsonb, 'definition', public.pt_def('Prelims 2027 in 180 days')));
  cid := (public.platform_admin_popup_action(adm, (c ->> 'id')::uuid, 'publish') ->> 'id')::uuid;
  perform public.pt_as(other);
  if (public.platform_popup_claim(cid, gen_random_uuid(), 'UTC', '{"examYear": "2027"}') ->> 'reason') is distinct from 'audience' then
    raise exception 'FAIL: an app claiming another exam year got through';
  end if;
  perform public.pt_as(student);
  if not (public.platform_popup_claim(cid, gen_random_uuid(), 'UTC', '{"examYear": "2027"}') ->> 'ok')::boolean then
    raise exception 'FAIL: the 2027 student didn''t get the 2027 campaign';
  end if;
  update public.platform_popup_receipts set claim_id = null, claim_until = null where user_id = student;
  perform public.platform_admin_popup_action(adm, cid, 'end');
  -- Returning after a break: from the gap before the current visit.
  c := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Welcome back', 'audience',
    '{"type": "inactive", "days": 14}'::jsonb, 'definition', public.pt_def('Welcome back')));
  cid := (public.platform_admin_popup_action(adm, (c ->> 'id')::uuid, 'publish') ->> 'id')::uuid;
  insert into public.platform_last_active (user_id, opened_at, active_at) values (other, now() - interval '40 days', now() - interval '30 days');
  -- A new visit begins (as platform_mark_presence does): the trigger keeps the gap.
  update public.platform_last_active set opened_at = now(), active_at = now() where user_id = other;
  if (select previous_active_at from public.platform_last_active where user_id = other) is distinct from now() - interval '30 days' then
    raise exception 'FAIL: the gap before a visit wasn''t kept';
  end if;
  perform public.pt_as(other);
  if not (public.platform_popup_claim(cid, gen_random_uuid(), 'UTC', '{}') ->> 'ok')::boolean then
    raise exception 'FAIL: a student back after 30 days didn''t get the returning campaign';
  end if;
  update public.platform_popup_receipts set claim_id = null, claim_until = null where user_id = other;
  perform public.pt_as(student);
  if (public.platform_popup_claim(cid, gen_random_uuid(), 'UTC', '{}') ->> 'reason') is distinct from 'audience' then
    raise exception 'FAIL: a student with no known gap was treated as returning';
  end if;
  perform public.platform_admin_popup_action(adm, cid, 'end');
end $$;

-- ── 11. Priority, and no popup storms ─────────────────────────────────
do $$
declare
  owner uuid := '5a000000-0000-4000-8000-000000000001';
  adm uuid := '5b000000-0000-4000-8000-000000000002';
  other uuid := '5e000000-0000-4000-8000-000000000005';
  low jsonb;
  normal1 jsonb;
  normal2 jsonb;
  high jsonb;
  items jsonb;
  l uuid;
begin
  update public.platform_popup_config set min_gap_minutes = 30, daily_cap_normal = 1, daily_cap_high = 1 where id;
  update public.platform_popup_receipts set last_shown_at = now() - interval '3 days', last_shown_day = last_shown_day - 3;
  update public.platform_popup_campaigns set status = 'ended', ended_at = now() where status in ('published', 'paused');
  low := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Low one', 'priority', 'low', 'definition', public.pt_def('Low')));
  normal1 := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Normal one', 'definition', public.pt_def('Normal 1')));
  normal2 := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Normal two', 'definition', public.pt_def('Normal 2')));
  high := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'High one', 'priority', 'high', 'definition', public.pt_def('High')));
  perform public.platform_admin_popup_action(adm, (low ->> 'id')::uuid, 'publish');
  perform public.platform_admin_popup_action(adm, (normal2 ->> 'id')::uuid, 'publish');
  perform public.platform_admin_popup_action(adm, (normal1 ->> 'id')::uuid, 'publish');
  perform public.platform_admin_popup_action(adm, (high ->> 'id')::uuid, 'publish');
  -- Same priority: the one that started first goes first.
  update public.platform_popup_campaigns set starts_at = now() - interval '2 hours' where id = (normal1 ->> 'id')::uuid;
  update public.platform_popup_campaigns set starts_at = now() - interval '1 hour' where id = (normal2 ->> 'id')::uuid;
  perform public.platform_admin_popup_action(owner, (current_setting('pt.critical'))::uuid, 'publish');
  perform public.pt_as(other);
  items := public.platform_my_popups('UTC', '{}') -> 'items';
  if items -> 0 ->> 'id' is distinct from current_setting('pt.critical') or items -> 1 ->> 'id' is distinct from high ->> 'id'
     or items -> 2 ->> 'id' is distinct from normal1 ->> 'id' or items -> 3 ->> 'id' is distinct from normal2 ->> 'id' or items -> 4 ->> 'id' is distinct from low ->> 'id' then
    raise exception 'FAIL: the order isn''t critical, high, normal by start, low: %', items;
  end if;
  if items -> 0 ->> 'interrupt' is distinct from 'safe_moment' or items -> 2 ->> 'interrupt' is distinct from 'next_opening' then
    raise exception 'FAIL: critical should interrupt at the next safe moment, others wait for the next opening';
  end if;
  -- A low campaign that has waited three days counts as normal, ahead of newer ones.
  update public.platform_popup_campaigns set starts_at = now() - interval '4 days' where id = (low ->> 'id')::uuid;
  items := public.platform_my_popups('UTC', '{}') -> 'items';
  if items -> 2 ->> 'id' is distinct from low ->> 'id' then raise exception 'FAIL: a waiting low campaign was starved: %', items; end if;
  -- One shown: nothing else for 30 minutes (critical waits only 5).
  l := gen_random_uuid();
  perform public.platform_popup_claim((low ->> 'id')::uuid, l, 'UTC', '{}');
  perform public.platform_popup_present((low ->> 'id')::uuid, l, 'UTC', '{}');
  items := public.platform_my_popups('UTC', '{}') -> 'items';
  if jsonb_array_length(items) is distinct from 0 then raise exception 'FAIL: another popup was offered straight after one: %', items; end if;
  if (public.platform_popup_claim((normal1 ->> 'id')::uuid, gen_random_uuid(), 'UTC', '{}') ->> 'reason') is distinct from 'gap' then
    raise exception 'FAIL: the gap between popups wasn''t enforced';
  end if;
  -- An hour later: normal has had its one for the day, high hasn't.
  update public.platform_popup_receipts set last_shown_at = now() - interval '1 hour' where user_id = other;
  if (public.platform_popup_claim((normal1 ->> 'id')::uuid, gen_random_uuid(), 'UTC', '{}') ->> 'reason') is distinct from 'capped' then
    raise exception 'FAIL: a second normal popup on the same day got through';
  end if;
  l := gen_random_uuid();
  if not (public.platform_popup_claim((high ->> 'id')::uuid, l, 'UTC', '{}') ->> 'ok')::boolean then
    raise exception 'FAIL: high priority has an allowance of its own';
  end if;
  perform public.platform_popup_release((high ->> 'id')::uuid, l);
end $$;

-- ── 12. Polls and ratings ─────────────────────────────────────────────
do $$
declare
  adm uuid := '5b000000-0000-4000-8000-000000000002';
  student uuid := '5d000000-0000-4000-8000-000000000004';
  other uuid := '5e000000-0000-4000-8000-000000000005';
  d jsonb := public.pt_def('What should we build next?');
  c jsonb;
  cid uuid;
  l uuid;
  r jsonb;
begin
  update public.platform_popup_receipts set last_shown_at = now() - interval '3 days', last_shown_day = last_shown_day - 3;
  update public.platform_popup_campaigns set status = 'ended', ended_at = now() where status in ('published', 'paused');
  d := jsonb_set(d, '{content,blocks}', '[
    {"id": "p1", "type": "poll", "question": "Next feature?", "description": null, "multiple": true, "maxSelections": 2,
     "closesAt": null, "results": "after_vote", "allowChange": false,
     "options": [{"id": "a", "label": "Answer writing"}, {"id": "b", "label": "Flashcards"}, {"id": "c", "label": "Groups"}]},
    {"id": "r1", "type": "rating", "question": "How was this week?", "scale": "stars", "followUp": {"prompt": "Why?", "maxLength": 40}}
  ]');
  d := jsonb_set(d, '{actions,primary}', '{"kind": "submit", "label": "Send answers", "target": null}');
  c := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Roadmap poll', 'definition', d));
  cid := (public.platform_admin_popup_action(adm, (c ->> 'id')::uuid, 'publish') ->> 'id')::uuid;
  perform public.pt_as(student);
  if (public.platform_popup_respond(cid, 'p1', '{"choices": ["a"]}') ->> 'reason') is distinct from 'not_shown' then
    raise exception 'FAIL: an answer was taken before the poll was shown';
  end if;
  l := gen_random_uuid();
  perform public.platform_popup_claim(cid, l, 'UTC', '{}');
  perform public.platform_popup_present(cid, l, 'UTC', '{}');
  if (public.platform_popup_respond(cid, 'p1', '{"choices": ["a", "zzz"]}') ->> 'reason') is distinct from 'choices'
     or (public.platform_popup_respond(cid, 'p1', '{"choices": ["a", "b", "c"]}') ->> 'reason') is distinct from 'choices'
     or (public.platform_popup_respond(cid, 'p1', '{"choices": ["a", "a"]}') ->> 'reason') is distinct from 'choices'
     or (public.platform_popup_respond(cid, 'p1', '{"choices": []}') ->> 'reason') is distinct from 'choices'
     or (public.platform_popup_respond(cid, 'r1', '{"value": 6}') ->> 'reason') is distinct from 'invalid'
     or (public.platform_popup_respond(cid, 'r1', ('{"value": 4, "text": "' || repeat('x', 41) || '"}')::jsonb) ->> 'reason') is distinct from 'text'
     or (public.platform_popup_respond(cid, 'nope', '{"choices": ["a"]}') ->> 'reason') is distinct from 'invalid' then
    raise exception 'FAIL: an answer the question doesn''t allow was accepted';
  end if;
  r := public.platform_popup_respond(cid, 'p1', '{"choices": ["b", "a"]}');
  if not (r ->> 'ok')::boolean or (r #>> '{results,total}')::int is distinct from 1 or (r #>> '{results,counts,a}')::int is distinct from 1 then
    raise exception 'FAIL: a valid vote wasn''t counted: %', r;
  end if;
  -- The same vote again is harmless; a different one isn't allowed here.
  if not (public.platform_popup_respond(cid, 'p1', '{"choices": ["a", "b"]}') ->> 'ok')::boolean then
    raise exception 'FAIL: repeating the same vote was refused';
  end if;
  if (public.platform_popup_respond(cid, 'p1', '{"choices": ["c"]}') ->> 'reason') is distinct from 'answered' then
    raise exception 'FAIL: a vote was changed where changes aren''t allowed';
  end if;
  if not (public.platform_popup_respond(cid, 'r1', '{"value": 4, "text": "  Good mocks  "}') ->> 'ok')::boolean then
    raise exception 'FAIL: a valid rating was refused';
  end if;
  if (select count(*) from public.platform_popup_responses where campaign_id = cid) is distinct from 2
     or (select answer ->> 'text' from public.platform_popup_responses where campaign_id = cid and block_id = 'r1') is distinct from 'Good mocks' then
    raise exception 'FAIL: one answer per question and account, trimmed';
  end if;
  perform set_config('pt.poll', cid::text, true);
end $$;

-- ── 13. Tests: to the sender or the test list, never in the figures ───
do $$
declare
  adm uuid := '5b000000-0000-4000-8000-000000000002';
  student uuid := '5d000000-0000-4000-8000-000000000004';
  tester uuid := '50000000-0000-4000-8000-000000000007';
  c jsonb;
  list jsonb;
begin
  c := public.platform_admin_popup_save(adm, null, jsonb_build_object('name', 'Test me', 'definition', public.pt_def('Test headline')));
  perform public.pt_expect_error(format('select public.platform_admin_popup_test_send(%L, %L, %L::uuid[])', adm, c ->> 'id',
                                        array[student]), 'platform:forbidden');
  perform public.platform_admin_popup_test_account_add(adm, 'TESTER@popup-check.invalid', 'QA phone');
  if (public.platform_admin_popup_test_send(adm, (c ->> 'id')::uuid, array[tester, adm]) ->> 'sent')::int is distinct from 2 then
    raise exception 'FAIL: a test to the test list and the sender wasn''t sent';
  end if;
  perform public.pt_as(tester);
  list := public.platform_my_popups('UTC', '{}');
  if jsonb_array_length(list -> 'tests') is distinct from 1 or list #>> '{tests,0,campaign,definition,content,headline}' is distinct from 'Test headline'
     or not (list #> '{tests,0,campaign,test}')::boolean then
    raise exception 'FAIL: the test didn''t reach the tester: %', list -> 'tests';
  end if;
  perform public.platform_popup_test_seen((list #>> '{tests,0,testId}')::uuid, 'shown');
  if jsonb_array_length(public.platform_my_popups('UTC', '{}') -> 'tests') is distinct from 0 then raise exception 'FAIL: a shown test came back'; end if;
  if exists (select 1 from public.platform_popup_receipts where campaign_id = (c ->> 'id')::uuid) then
    raise exception 'FAIL: a test created a receipt';
  end if;
  -- Someone else can't mark another account's test.
  perform public.pt_as(student);
  if (public.platform_popup_test_seen((list #>> '{tests,0,testId}')::uuid, 'closed') ->> 'ok')::boolean then
    raise exception 'FAIL: another account marked a test';
  end if;
end $$;

-- ── 14. Figures, written answers, upkeep ──────────────────────────────
do $$
declare
  owner uuid := '5a000000-0000-4000-8000-000000000001';
  adm uuid := '5b000000-0000-4000-8000-000000000002';
  modr uuid := '5c000000-0000-4000-8000-000000000003';
  poll uuid := current_setting('pt.poll')::uuid;
  a jsonb;
  t jsonb;
  m jsonb;
  done jsonb;
begin
  a := public.platform_admin_popup_analytics(adm, poll);
  if (a #>> '{totals,reached}')::int is distinct from 1 or (a #>> '{totals,impressions}')::int is distinct from 1 or (a #>> '{totals,responded}')::int is distinct from 1 then
    raise exception 'FAIL: the figures don''t match what happened: %', a -> 'totals';
  end if;
  if (a #>> '{blocks,0,counts,a}')::int is distinct from 1 or (a #>> '{blocks,1,average}')::numeric is distinct from 4 then
    raise exception 'FAIL: the answers aren''t counted: %', a -> 'blocks';
  end if;
  t := public.platform_admin_popup_responses(adm, poll, 'r1');
  if (t ->> 'total')::int is distinct from 1 or t #>> '{items,0,text}' is distinct from 'Good mocks' or (t -> 'items' -> 0) ? 'userId' or t::text like '%5d000000%' then
    raise exception 'FAIL: written answers come with the words only: %', t;
  end if;
  perform public.pt_expect_error(format('select public.platform_admin_popup_analytics(%L, %L)', modr, poll), 'platform:forbidden');
  -- An image nothing uses, a day old, is listed for removal; one in use isn't.
  m := public.platform_admin_popup_media_add(adm, 'campaigns/00000000-0000-4000-8000-0000000000aa.webp', 'image/webp', 1200, 800, 450);
  perform public.platform_admin_popup_media_add(adm, 'campaigns/00000000-0000-4000-8000-0000000000bb.png', 'image/png', 900, 400, 400);
  perform public.pt_expect_error(format('select public.platform_admin_popup_media_add(%L, %L, %L, 10)', adm, 'campaigns/x.svg', 'image/svg+xml'),
                                 '%violates check constraint%');
  update public.platform_popup_media set created_at = now() - interval '2 days';
  update public.platform_popup_campaigns set definition = jsonb_set(definition, '{content,media}', jsonb_build_object('kind', 'image',
    'media', jsonb_build_object('id', m ->> 'id', 'path', m ->> 'path'), 'alt', 'Mock calendar', 'aspect', '16:9'))
   where id = poll;
  -- An ended campaign from long ago keeps its totals and loses its per-student rows.
  update public.platform_popup_campaigns set status = 'ended', ended_at = now() - interval '200 days' where id = poll;
  update public.platform_popup_config set maintained_at = null where id;
  done := public.platform_admin_popup_maintain(adm);
  if not (done ->> 'ran')::boolean or (done ->> 'compacted')::int < 1 then raise exception 'FAIL: upkeep didn''t run: %', done; end if;
  if done::text not like '%0000000000bb%' or done::text like '%0000000000aa%' then
    raise exception 'FAIL: upkeep listed the wrong images: %', done -> 'orphans';
  end if;
  if exists (select 1 from public.platform_popup_receipts where campaign_id = poll)
     or exists (select 1 from public.platform_popup_responses where campaign_id = poll) then
    raise exception 'FAIL: compaction kept per-student rows';
  end if;
  a := public.platform_admin_popup_analytics(adm, poll);
  if not (a ->> 'compacted')::boolean or (a #>> '{totals,reached}')::int is distinct from 1 or (a #>> '{blocks,0,total}')::int is distinct from 1 then
    raise exception 'FAIL: compaction lost the totals: %', a;
  end if;
  if (public.platform_admin_popup_maintain(adm) ->> 'ran')::boolean then raise exception 'FAIL: upkeep ran twice in six hours'; end if;
  -- The dashboard, as the Admin Center asks for it.
  a := public.platform_admin_popups(owner, '{"state": "all"}', 25, 0);
  if coalesce((a #>> '{summary,reached}')::int, 0) < 2 or jsonb_array_length(a -> 'activity') = 0 or a -> 'config' ->> 'paused' is distinct from 'false' then
    raise exception 'FAIL: the dashboard is missing figures: %', a -> 'summary';
  end if;
  perform public.pt_expect_error(format('select public.platform_admin_popups(%L, %L::jsonb)', owner, '{"state": "everything"}'), 'platform:invalid');
end $$;

-- ── 15. The audit log stays append-only, and deleting an account cleans up ─
do $$
declare
  other uuid := '5e000000-0000-4000-8000-000000000005';
begin
  perform public.pt_expect_error($q$update public.platform_admin_audit_log set reason = 'x' where action like 'popup%'$q$, 'platform:audit_append_only');
  if not exists (select 1 from public.platform_popup_receipts where user_id = other) then
    raise exception 'FAIL: the fixture account has no receipts to delete';
  end if;
  delete from auth.users where id = other;
  if exists (select 1 from public.platform_popup_receipts where user_id = other)
     or exists (select 1 from public.platform_popup_responses where user_id = other)
     or exists (select 1 from public.platform_popup_tests where user_id = other) then
    raise exception 'FAIL: a deleted account left Popup Studio rows behind';
  end if;
end $$;

rollback;

select 'All popup studio checks passed' as result;
