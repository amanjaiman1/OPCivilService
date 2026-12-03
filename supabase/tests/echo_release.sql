-- ════════════════════════════════════════════════════════════════
-- Echo & Focus release checks
--
-- Proves, inside the database, that the runtime controls start off and
-- fail closed, that an Echo save writes its change and its receipts
-- together or not at all, that a saved operation is never saved again
-- (a retry with the old version, a second press, an overlapping batch),
-- that two devices adding to the same value end on the sum, that a
-- restore anywhere invalidates approvals given before it, that a save
-- removing records is refused with nothing held, and that none of it
-- crosses accounts.
--
-- Runs in one transaction and rolls back. Success is one row:
-- "All Echo release checks passed". Run by `npm run test:db`.
-- ════════════════════════════════════════════════════════════════

begin;

-- S: a Super Admin (staff) with records.  U: a student.  V: another student.
-- B: a suspended account that still holds a role.
insert into auth.users (id, email, created_at, banned_until)
values
  ('e5000000-0000-4000-8000-0000000000a1', 'echo-staff@example.invalid', now() - interval '120 days', null),
  ('e5000000-0000-4000-8000-0000000000a2', 'echo-student@example.invalid', now() - interval '60 days', null),
  ('e5000000-0000-4000-8000-0000000000a3', 'echo-other@example.invalid', now() - interval '60 days', null),
  ('e5000000-0000-4000-8000-0000000000a4', 'echo-banned@example.invalid', now() - interval '60 days', now() + interval '30 days');
insert into public.platform_admin_memberships (user_id, role) values
  ('e5000000-0000-4000-8000-0000000000a1', 'super_admin'),
  ('e5000000-0000-4000-8000-0000000000a4', 'admin');

-- A small account: Polity at three hours (180 minutes) on 2 December, a habit,
-- a diary entry, a link and a personal word.
create temporary table fixture as
select jsonb_build_object(
  'profile', jsonb_build_object('name', 'S', 'onboardedAt', '2026-08-01',
     'echo', jsonb_build_object('aliases', '[{"id":"al1","phrase":"laxmi","kind":"book","recordId":"b1"}]'::jsonb)),
  'journal', '[{"id":"j1","date":"2026-12-01","blocks":[{"subjectId":"polity","hours":1}]},{"id":"j2","date":"2026-12-02","blocks":[{"subjectId":"polity","hours":3}]}]'::jsonb,
  'habits', '[{"id":"h1","name":"Read the paper","log":{}},{"id":"h2","name":"Revise","log":{}}]'::jsonb,
  'reflections', '[{"id":"d1","date":"2026-12-01","content":"private words"}]'::jsonb,
  'topicLinks', '[{"id":"l1","source":"t2","target":"t1","relation":"related"}]'::jsonb,
  'goals', '[{"id":"g1","title":"Finish Polity"}]'::jsonb
) as data;
grant select on fixture to authenticated;

create or replace function pg_temp.hours(d jsonb, day text) returns numeric language sql as $$
  select (b ->> 'hours')::numeric
    from jsonb_array_elements(d -> 'journal') j, jsonb_array_elements(j -> 'blocks') b
   where j ->> 'date' = day and b ->> 'subjectId' = 'polity'
$$;
create or replace function pg_temp.with_hours(d jsonb, h numeric) returns jsonb language sql as $$
  select jsonb_set(d, '{journal,1,blocks,0,hours}', to_jsonb(h))
$$;
create or replace function pg_temp.op(id text) returns jsonb language sql as $$
  select jsonb_build_object('id', id, 'batch', 'eb_test', 'key', 'journal:2026-12-02', 'fingerprint', 'fp_' || id)
$$;
grant execute on function pg_temp.hours(jsonb, text), pg_temp.with_hours(jsonb, numeric), pg_temp.op(text) to authenticated;

-- ── Defaults: everything off ─────────────────────────────────────
do $$
declare s jsonb := public.platform_settings_current();
begin
  if s ->> 'echo_audience' <> 'off' or (s ->> 'echo_typed')::boolean or (s ->> 'echo_voice')::boolean
     or (s ->> 'echo_execution')::boolean or (s ->> 'focus_enabled')::boolean then
    raise exception 'FAIL: Echo and Focus controls should all start off, got %', s;
  end if;
  if public.platform_setting_problem('echo_audience', '"everyone"') is not null
     or public.platform_setting_problem('echo_audience', '"staff"') is not null
     or public.platform_setting_problem('echo_audience', '"Everyone"') is null
     or public.platform_setting_problem('echo_audience', 'true') is null
     or public.platform_setting_problem('echo_typed', '"on"') is null
     or public.platform_setting_problem('focus_enabled', 'true') is not null then
    raise exception 'FAIL: the new settings are not validated as they should be';
  end if;
end $$;

-- Each account's first snapshot.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select public.chronicle_init((select data from fixture), 20, 'staff-laptop', 'auto');
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
select public.chronicle_init(jsonb_set(jsonb_set((select data from fixture), '{profile,name}', '"U"'), '{journal,1,id}', '"u-j2"'), 20, 'student-phone', 'auto');

-- ── Off: nothing is offered and an Echo save is refused ─────────
do $$
declare f jsonb := public.platform_my_features(); r record;
begin
  if f <> '{"focus":false,"echo":{"workspace":false,"typed":false,"voice":false,"execution":false},"recovery":0}'::jsonb then
    raise exception 'FAIL: with everything off the student should get nothing, got %', f;
  end if;
  select * into r from public.echo_commit(pg_temp.with_hours((select data from public.chronicle_state), 3.5), 1, jsonb_build_array(pg_temp.op('u-off')), 'typed', 20, 'student-phone', 0);
  if r.status <> 'disabled' or r.version <> 1 then
    raise exception 'FAIL: an Echo save with Echo off should be disabled, got % %', r.status, r.version;
  end if;
  if exists (select 1 from public.echo_receipts) or pg_temp.hours((select data from public.chronicle_state), '2026-12-02') <> 3 then
    raise exception 'FAIL: a disabled Echo save changed something';
  end if;
end $$;

-- ── The owner turns Echo on for staff, typed and saving ─────────
reset role;
select public.platform_admin_update_settings('e5000000-0000-4000-8000-0000000000a1',
  '{"echo_audience":"staff","echo_typed":true,"echo_execution":true,"focus_enabled":true}'::jsonb);
do $$
begin
  if (select count(*) from public.platform_admin_audit_log where action = 'setting.updated'
        and target_id in ('echo_audience', 'echo_typed', 'echo_execution', 'focus_enabled')) <> 4 then
    raise exception 'FAIL: each control change should be audited';
  end if;
  begin
    perform public.platform_admin_update_settings('e5000000-0000-4000-8000-0000000000a1', '{"echo_audience":"all"}'::jsonb);
    raise exception 'FAIL: an unknown audience was accepted';
  exception when others then
    if sqlerrm not like 'platform:invalid%' then raise; end if;
  end;
end $$;

-- The student is not staff: Focus yes, Echo no.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
do $$
declare f jsonb := public.platform_my_features(); r record;
begin
  if not (f ->> 'focus')::boolean or (f #>> '{echo,workspace}')::boolean or (f #>> '{echo,execution}')::boolean then
    raise exception 'FAIL: a student outside the staff cohort should get Focus only, got %', f;
  end if;
  select * into r from public.echo_commit(pg_temp.with_hours((select data from public.chronicle_state), 3.5), 1, jsonb_build_array(pg_temp.op('u-cohort')), 'typed', 20, 'student-phone', 0);
  if r.status <> 'disabled' then raise exception 'FAIL: a student outside the cohort could save with Echo, got %', r.status; end if;
end $$;

-- ── Staff: a save, then every kind of repeat ────────────────────
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
do $$
declare f jsonb := public.platform_my_features(); r record; base jsonb := (select data from public.chronicle_state);
begin
  if f <> '{"focus":true,"echo":{"workspace":true,"typed":true,"voice":false,"execution":true},"recovery":0}'::jsonb then
    raise exception 'FAIL: staff should get typed Echo with saving, not voice, got %', f;
  end if;
  -- Voice is off: a voice save is refused even for staff.
  select * into r from public.echo_commit(pg_temp.with_hours(base, 3.5), 1, jsonb_build_array(pg_temp.op('a')), 'voice', 20, 'device-a', 0);
  if r.status <> 'disabled' then raise exception 'FAIL: a voice save with voice off should be disabled, got %', r.status; end if;

  -- Device A: 180 + 30 = 210 minutes.
  select * into r from public.echo_commit(pg_temp.with_hours(base, 3.5), 1, jsonb_build_array(pg_temp.op('a')), 'typed', 20, 'device-a', 0);
  if r.status <> 'saved' or r.version <> 2 then raise exception 'FAIL: the first Echo save should be saved as version 2, got % %', r.status, r.version; end if;
  if pg_temp.hours((select data from public.chronicle_state), '2026-12-02') <> 3.5 then raise exception 'FAIL: the save did not store its snapshot'; end if;
  if (select count(*) from public.echo_receipts where operation_id = 'a' and state_version = 2 and source = 'typed' and record_key = 'journal:2026-12-02') <> 1 then
    raise exception 'FAIL: the save should leave exactly one receipt at version 2';
  end if;

  -- The same operation again on the new version (a second press): nothing is written.
  select * into r from public.echo_commit(pg_temp.with_hours(base, 4), 2, jsonb_build_array(pg_temp.op('a')), 'typed', 20, 'device-a', 0);
  if r.status <> 'replayed' or r.version <> 2 or (r.detail #>> '{operations,0,version}')::int <> 2 then
    raise exception 'FAIL: a repeated operation should be replayed with its version, got % % %', r.status, r.version, r.detail;
  end if;
  -- The same request again on the old version (the answer to the first was lost): replayed, not a conflict.
  select * into r from public.echo_commit(pg_temp.with_hours(base, 3.5), 1, jsonb_build_array(pg_temp.op('a')), 'typed', 20, 'device-a', 0);
  if r.status <> 'replayed' then raise exception 'FAIL: a retry after a lost answer should be replayed, got %', r.status; end if;
  -- A batch that overlaps a saved one: nothing of it is written, not even the new part.
  select * into r from public.echo_commit(pg_temp.with_hours(base, 4), 2, jsonb_build_array(pg_temp.op('b'), pg_temp.op('a')), 'typed', 20, 'device-a', 0);
  if r.status <> 'replayed' or exists (select 1 from public.echo_receipts where operation_id = 'b') then
    raise exception 'FAIL: an overlapping batch should be replayed whole, got %', r.status;
  end if;
  if (select version from public.chronicle_state) <> 2 or pg_temp.hours((select data from public.chronicle_state), '2026-12-02') <> 3.5 then
    raise exception 'FAIL: a replayed save changed the snapshot';
  end if;

  -- Device B, still on version 1: 180 + 45 = 225. The cloud moved on: a conflict, nothing written.
  select * into r from public.echo_commit(pg_temp.with_hours(base, 3.75), 1, jsonb_build_array(pg_temp.op('b')), 'typed', 20, 'device-b', 0);
  if r.status <> 'conflict' or r.version <> 2 then raise exception 'FAIL: a save on an old version should conflict, got % %', r.status, r.version; end if;
  if exists (select 1 from public.echo_receipts where operation_id = 'b') then raise exception 'FAIL: a conflicting save left a receipt'; end if;
  -- B rebases the same addition on version 2 (210 + 45) with the same operation: 255.
  select * into r from public.echo_commit(pg_temp.with_hours((select data from public.chronicle_state), 4.25), 2, jsonb_build_array(pg_temp.op('b')), 'typed', 20, 'device-b', 0);
  if r.status <> 'saved' or r.version <> 3 then raise exception 'FAIL: the rebased save should be saved as version 3, got % %', r.status, r.version; end if;
  if pg_temp.hours((select data from public.chronicle_state), '2026-12-02') * 60 <> 255 then
    raise exception 'FAIL: 180 + 30 + 45 should be 255 minutes, got %', pg_temp.hours((select data from public.chronicle_state), '2026-12-02') * 60;
  end if;
  -- B's retry of its first attempt (on version 1) after that: replayed, still 255.
  select * into r from public.echo_commit(pg_temp.with_hours(base, 3.75), 1, jsonb_build_array(pg_temp.op('b')), 'typed', 20, 'device-b', 0);
  if r.status <> 'replayed' or pg_temp.hours((select data from public.chronicle_state), '2026-12-02') * 60 <> 255 then
    raise exception 'FAIL: a retried increment applied twice';
  end if;
  -- The trail has each save, as counts only.
  if (select count(*) from public.chronicle_sync_events where event = 'echo_saved') <> 2 then
    raise exception 'FAIL: each Echo save should be in the sync trail';
  end if;
end $$;

-- ── A save that would remove records is refused, and nothing is held ──
do $$
declare r record; before_version bigint := (select version from public.chronicle_state);
begin
  select * into r from public.echo_commit('{"profile":{"name":"S"},"journal":[]}'::jsonb, before_version, jsonb_build_array(pg_temp.op('wipe')), 'typed', 20, 'device-a', 0);
  if r.status <> 'refused' or r.detail -> 'summary' is null then raise exception 'FAIL: a destructive Echo save should be refused with its summary, got %', r.status; end if;
  if (select version from public.chronicle_state) <> before_version or exists (select 1 from public.echo_receipts where operation_id = 'wipe') then
    raise exception 'FAIL: a refused Echo save changed something';
  end if;
  if exists (select 1 from public.chronicle_sync_events where event = 'save_held') then
    raise exception 'FAIL: a refused Echo save left a held save in the trail';
  end if;
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.chronicle_holds where user_id = 'e5000000-0000-4000-8000-0000000000a1') then
    raise exception 'FAIL: a refused Echo save left a hold waiting';
  end if;
end $$;

-- ── Malformed requests ─────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
do $$
declare v bigint := (select version from public.chronicle_state); d jsonb := (select data from public.chronicle_state);
begin
  begin
    perform public.echo_commit(d, v, '[]'::jsonb, 'typed', 20, 'x', 0);
    raise exception 'FAIL: an Echo save with no operations was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.echo_commit(d, v, jsonb_build_array(pg_temp.op('m'), pg_temp.op('m')), 'typed', 20, 'x', 0);
    raise exception 'FAIL: an operation named twice was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.echo_commit(d, v, '[{"id":"n"}]'::jsonb, 'typed', 20, 'x', 0);
    raise exception 'FAIL: an operation without its record was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.echo_commit(d, v, jsonb_build_array(pg_temp.op('o')), 'speech', 20, 'x', 0);
    raise exception 'FAIL: an unknown source was accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- ── A restore invalidates approvals given before it ─────────────
do $$
declare r record; h bigint; v bigint;
begin
  select id into h from public.chronicle_state_history where reason = 'checkpoint' order by id limit 1;
  v := (select version from public.chronicle_state);
  select * into r from public.chronicle_restore(h, v, 'staff-laptop');
  if r.status <> 'restored' then raise exception 'FAIL: the restore did not run, got %', r.status; end if;
  if (public.platform_my_features() ->> 'recovery')::int <> 1 then
    raise exception 'FAIL: a restore should raise the recovery count to 1, got %', public.platform_my_features();
  end if;
  v := (select version from public.chronicle_state);
  -- An approval from before the restore (count 0) on the current version: refused, not applied.
  select * into r from public.echo_commit(pg_temp.with_hours((select data from public.chronicle_state), 9), v, jsonb_build_array(pg_temp.op('pending')), 'typed', 20, 'device-b', 0);
  if r.status <> 'recovered' or (r.detail ->> 'recovery')::int <> 1 then
    raise exception 'FAIL: an approval from before a restore should be refused as recovered, got % %', r.status, r.detail;
  end if;
  if exists (select 1 from public.echo_receipts where operation_id = 'pending') or (select version from public.chronicle_state) <> v then
    raise exception 'FAIL: a pending operation was applied over a restore';
  end if;
  -- Confirmed again after the restore (count 1): saved.
  select * into r from public.echo_commit(pg_temp.with_hours((select data from public.chronicle_state), 9), v, jsonb_build_array(pg_temp.op('pending')), 'typed', 20, 'device-b', 1);
  if r.status <> 'saved' then raise exception 'FAIL: a fresh approval after the restore should save, got %', r.status; end if;
  -- An operation saved before the restore stays saved: it can't come back through a retry.
  select * into r from public.echo_commit(pg_temp.with_hours((select data from public.chronicle_state), 3.5), r.version, jsonb_build_array(pg_temp.op('a')), 'typed', 20, 'device-a', 1);
  if r.status <> 'replayed' then raise exception 'FAIL: an operation saved before a restore was applied again, got %', r.status; end if;
end $$;

-- Data Guardian's recovery and a confirmed replace count too (both log to the trail).
reset role;
do $$
begin
  perform public.chronicle_log('e5000000-0000-4000-8000-0000000000a1', 'restored', 'Data Guardian recovery', 9, '{"source":"data_guardian"}'::jsonb);
  perform public.chronicle_log('e5000000-0000-4000-8000-0000000000a1', 'replace_confirmed', 'tablet', 10, null);
  perform public.chronicle_log('e5000000-0000-4000-8000-0000000000a1', 'init_created', 'phone', 1, '{"reason":"new_account"}'::jsonb);
  perform public.chronicle_log('e5000000-0000-4000-8000-0000000000a1', 'save_held', 'phone', 1, null);
  if (select recovery from public.chronicle_recovery_marks where user_id = 'e5000000-0000-4000-8000-0000000000a1') <> 3 then
    raise exception 'FAIL: Data Guardian recovery and a confirmed replace should count, ordinary events not; got %',
      (select recovery from public.chronicle_recovery_marks where user_id = 'e5000000-0000-4000-8000-0000000000a1');
  end if;
  perform public.chronicle_log('e5000000-0000-4000-8000-0000000000a2', 'init_created', 'phone', 1, '{"reason":"device_after_missing"}'::jsonb);
  if (select recovery from public.chronicle_recovery_marks where user_id = 'e5000000-0000-4000-8000-0000000000a2') <> 1 then
    raise exception 'FAIL: a snapshot re-created after it went missing should count as a recovery';
  end if;
  -- The trail is pruned; the count never goes down.
  delete from public.chronicle_sync_events where user_id = 'e5000000-0000-4000-8000-0000000000a1';
  if (select recovery from public.chronicle_recovery_marks where user_id = 'e5000000-0000-4000-8000-0000000000a1') <> 3 then
    raise exception 'FAIL: pruning the trail lowered the recovery count';
  end if;
end $$;

-- ── The hourly limit ────────────────────────────────────────────
do $$
declare r record;
begin
  -- 239 in the past hour, counting the saves above.
  insert into public.echo_receipts (user_id, operation_id, batch_id, record_key, fingerprint, source, state_version)
  select 'e5000000-0000-4000-8000-0000000000a1', 'bulk-' || i, 'eb_bulk', 'habit:h1', 'fp', 'typed', 1
    from generate_series(1, 239 - (select count(*) from public.echo_receipts
                                    where user_id = 'e5000000-0000-4000-8000-0000000000a1'
                                      and committed_at > now() - interval '1 hour')) i;
  -- And one a week old, which the next save sweeps away.
  insert into public.echo_receipts (user_id, operation_id, batch_id, record_key, fingerprint, source, state_version, committed_at)
  values ('e5000000-0000-4000-8000-0000000000a1', 'old', 'eb_old', 'habit:h1', 'fp', 'typed', 1, now() - interval '8 days');
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
do $$
declare r record; v bigint := (select version from public.chronicle_state); d jsonb := (select data from public.chronicle_state);
begin
  select * into r from public.echo_commit(d, v, jsonb_build_array(pg_temp.op('over1'), pg_temp.op('over2')), 'typed', 20, 'x', 3);
  if r.status <> 'limited' then raise exception 'FAIL: more than 240 operations an hour should be limited, got %', r.status; end if;
  select * into r from public.echo_commit(d, v, jsonb_build_array(pg_temp.op('within')), 'typed', 20, 'x', 3);
  if r.status <> 'saved' then raise exception 'FAIL: the 240th operation of the hour should save, got %', r.status; end if;
  if exists (select 1 from public.echo_receipts where operation_id = 'old') then raise exception 'FAIL: a week-old receipt was kept'; end if;
end $$;

-- The day's cap: 600, however they are spread over the hours.
reset role;
do $$
begin
  update public.echo_receipts set committed_at = now() - interval '3 hours' where user_id = 'e5000000-0000-4000-8000-0000000000a1';
  insert into public.echo_receipts (user_id, operation_id, batch_id, record_key, fingerprint, source, state_version, committed_at)
  select 'e5000000-0000-4000-8000-0000000000a1', 'day-' || i, 'eb_day', 'habit:h1', 'fp', 'typed', 1, now() - interval '20 hours'
    from generate_series(1, 600 - (select count(*) from public.echo_receipts where user_id = 'e5000000-0000-4000-8000-0000000000a1')) i;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
do $$
declare r record;
begin
  select * into r from public.echo_commit((select data from public.chronicle_state), (select version from public.chronicle_state),
    jsonb_build_array(pg_temp.op('day-over')), 'typed', 20, 'x', 3);
  if r.status <> 'limited' or (r.detail ->> 'perDay')::int <> 600 then
    raise exception 'FAIL: the 601st operation of the day should be limited, got % %', r.status, r.detail;
  end if;
end $$;

-- ── Chosen records ──────────────────────────────────────────────
do $$
declare x jsonb;
begin
  x := public.chronicle_records(array['journal:2026-12-02', 'habit:h2', 'diary:d1', 'link:t1|t2', 'alias:al1', 'goal:g1', 'habits:*', 'journal:1999-01-01']);
  if (x ->> 'version')::bigint <> (select version from public.chronicle_state) then raise exception 'FAIL: chronicle_records should name the version it read'; end if;
  if x #>> '{records,journal:2026-12-02,id}' <> 'j2' or x #>> '{records,habit:h2,name}' <> 'Revise'
     or x #>> '{records,diary:d1,id}' <> 'd1' or x #>> '{records,link:t1|t2,id}' <> 'l1'
     or x #>> '{records,alias:al1,recordId}' <> 'b1' or x #>> '{records,goal:g1,id}' <> 'g1'
     or jsonb_array_length(x #> '{records,habits:*}') <> 2 then
    raise exception 'FAIL: chronicle_records returned the wrong records: %', x;
  end if;
  if not (x -> 'records' ? 'journal:1999-01-01') or jsonb_typeof(x #> '{records,journal:1999-01-01}') <> 'null' then
    raise exception 'FAIL: an absent record should come back as null';
  end if;
  -- Nothing but what was asked for.
  if (select count(*) from jsonb_object_keys(x -> 'records')) <> 8 or x ? 'data' then
    raise exception 'FAIL: chronicle_records returned more than it was asked for';
  end if;
  begin
    perform public.chronicle_records(array['secrets:1']);
    raise exception 'FAIL: an unknown record kind was read';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.chronicle_records((select array_agg('journal:' || i) from generate_series(1, 65) i));
    raise exception 'FAIL: more than 64 records were read in one call';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- ── Accounts stay apart ─────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
do $$
declare x jsonb;
begin
  if exists (select 1 from public.echo_receipts) then raise exception 'FAIL: a student could read another account''s receipts'; end if;
  x := public.chronicle_records(array['journal:2026-12-02']);
  if x #>> '{records,journal:2026-12-02,id}' <> 'u-j2' or (x ->> 'version')::int <> (select version from public.chronicle_state) then
    raise exception 'FAIL: chronicle_records read something other than the caller''s own snapshot';
  end if;
  if (select count(*) from public.chronicle_state) <> 1 then raise exception 'FAIL: a student could see another snapshot'; end if;
  begin
    insert into public.echo_receipts (user_id, operation_id, batch_id, record_key, fingerprint, source, state_version)
    values ('e5000000-0000-4000-8000-0000000000a2', 'forged', 'eb', 'habit:h1', 'fp', 'typed', 1);
    raise exception 'FAIL: a student could write a receipt directly';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.platform_features_for('e5000000-0000-4000-8000-0000000000a1');
    raise exception 'FAIL: a student could ask for another account''s features';
  exception when insufficient_privilege then null;
  end;
end $$;
-- V has no snapshot: nothing to read, nothing to save over.
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
do $$
declare r record;
begin
  if (public.chronicle_records(array['journal:2026-12-02']) -> 'version') <> 'null'::jsonb then
    raise exception 'FAIL: an account without a snapshot read one';
  end if;
end $$;
reset role;

-- Everyone, and a suspended account.
select public.platform_admin_update_settings('e5000000-0000-4000-8000-0000000000a1', '{"echo_audience":"everyone"}'::jsonb);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  if not (public.platform_my_features() #>> '{echo,execution}')::boolean then
    raise exception 'FAIL: with the audience at everyone a student should get Echo';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-0000000000a4","role":"authenticated"}', true);
do $$
begin
  if public.platform_my_features() <> '{"focus":false,"echo":{"workspace":false,"typed":false,"voice":false,"execution":false},"recovery":0}'::jsonb then
    raise exception 'FAIL: a suspended account should get nothing, got %', public.platform_my_features();
  end if;
end $$;

-- Not signed in: none of it.
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  begin
    perform public.platform_my_features();
    raise exception 'FAIL: anon could read features';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.echo_commit('{}'::jsonb, 1, '[]'::jsonb, 'typed', 0, null, 0);
    raise exception 'FAIL: anon could call echo_commit';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.chronicle_records(array['journal:2026-12-02']);
    raise exception 'FAIL: anon could call chronicle_records';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.echo_receipts;
    raise exception 'FAIL: anon could read receipts';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Deleting an account takes its receipts and its recovery count with it.
do $$
begin
  delete from auth.users where id = 'e5000000-0000-4000-8000-0000000000a1';
  if exists (select 1 from public.echo_receipts where user_id = 'e5000000-0000-4000-8000-0000000000a1')
     or exists (select 1 from public.chronicle_recovery_marks where user_id = 'e5000000-0000-4000-8000-0000000000a1') then
    raise exception 'FAIL: deleting an account left its Echo receipts or recovery count behind';
  end if;
end $$;

rollback;

select 'All Echo release checks passed' as result;
