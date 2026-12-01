-- ════════════════════════════════════════════════════════════════
-- Account isolation checks
--
-- Proves, inside the database, that one account cannot read, write or delete
-- another account's data, whatever the app does. Run it in the Supabase SQL
-- Editor after applying `schema.sql` and the migrations. It runs in a single
-- transaction and rolls everything back, so it leaves no trace: two throwaway
-- users are created, exercised and discarded.
--
-- Success looks like one row: "All isolation checks passed".
-- Any failure stops the script with a message starting "FAIL:".
--
-- `npm run test:db` runs this same file against a local Postgres (PGlite) with
-- Supabase's roles recreated, so it can be checked without a project.
-- ════════════════════════════════════════════════════════════════

begin;

-- Two throwaway accounts. Fixed ids keep the script readable; the emails use
-- the reserved `.invalid` TLD so they can never collide with a real person.
insert into auth.users (id, email)
values
  ('a0000000-0000-4000-8000-00000000000a', 'isolation-check-a@example.invalid'),
  ('b0000000-0000-4000-8000-00000000000b', 'isolation-check-b@example.invalid');

-- ── Account A saves its first snapshot ────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$
declare r record;
begin
  select * into r from public.save_chronicle_state(
    '{"profile":{"name":"A"},"journal":[{"date":"2026-11-01","totalHours":6,"reflection":"private A","fileIds":["f1"]}],"files":[{"id":"f1","name":"private notes.pdf"}],"plans":[{"id":"wk_a","level":"week","start":"2026-11-02","end":"2026-11-08","items":[{"id":"pa_a","kind":"activity","title":"private A plan","status":"notStarted"},{"id":"pa_done","kind":"activity","title":"private A done","notes":"private A note","status":"completed","completedAt":"2026-11-03T10:00:00Z","completedOn":"2026-11-02","subjectId":"polity"}],"focus":"private A focus"}],"reflections":[{"id":"d1","date":"2026-11-01","title":"private A diary title","content":"private A diary","tags":["private"],"fileIds":["f1"]}],"reviews":[{"id":"rv1","type":"Weekly","startDate":"2026-10-26","endDate":"2026-11-01","answers":{"wentWell":"private A review"},"snapshot":{"studyHours":6}}],"habits":[{"id":"h1","name":"Daily study","description":"private A habit note","source":"journal","metric":"studyHours","target":6,"log":{}}],"coach":{"decisions":[{"id":"cd1","recId":"neglected:economy","status":"dismissed","title":"private A coach","fingerprint":"f","at":"2026-11-01T00:00:00Z"}],"briefings":[]}}'::jsonb, 0);
  if not r.saved or r.version <> 1 then
    raise exception 'FAIL: first save for A should create version 1, got saved=% version=%', r.saved, r.version;
  end if;
end $$;

-- ── Account B saves its own ───────────────────────────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);

do $$
declare r record;
begin
  select * into r from public.save_chronicle_state('{"profile":{"name":"B"},"journal":[]}'::jsonb, 0);
  if not r.saved then raise exception 'FAIL: first save for B was refused'; end if;
end $$;

-- ── B cannot see, change, add or delete A's data ──────────────────
do $$
declare n int;
begin
  select count(*) into n from public.chronicle_state;
  if n <> 1 then raise exception 'FAIL: B can see % snapshots, expected only its own', n; end if;

  select count(*) into n from public.chronicle_state
   where user_id = 'a0000000-0000-4000-8000-00000000000a';
  if n <> 0 then raise exception 'FAIL: B can read A''s snapshot'; end if;

  begin
    update public.chronicle_state set data = '{}'::jsonb
     where user_id = 'a0000000-0000-4000-8000-00000000000a';
    raise exception 'FAIL: B was allowed to UPDATE chronicle_state directly';
  exception when insufficient_privilege then null;
  end;

  begin
    delete from public.chronicle_state where user_id = 'a0000000-0000-4000-8000-00000000000a';
    raise exception 'FAIL: B was allowed to DELETE from chronicle_state directly';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.chronicle_state (user_id, data)
    values ('a0000000-0000-4000-8000-00000000000a', '{}'::jsonb);
    raise exception 'FAIL: B was allowed to INSERT into chronicle_state directly';
  exception when insufficient_privilege then null;
  end;
end $$;

-- B's save function only ever touches B's own row: a stale version is refused
-- and reports B's current version, never A's.
do $$
declare r record;
begin
  select * into r from public.save_chronicle_state('{"profile":{"name":"B2"}}'::jsonb, 99);
  if r.saved then raise exception 'FAIL: a save with a stale version was accepted'; end if;
  if r.version <> 1 then raise exception 'FAIL: conflict reported version %, expected B''s own 1', r.version; end if;

  select * into r from public.save_chronicle_state('{"profile":{"name":"B2"}}'::jsonb, 1);
  if not r.saved or r.version <> 2 then
    raise exception 'FAIL: a save on the current version should give version 2, got saved=% version=%', r.saved, r.version;
  end if;

  begin
    perform public.save_chronicle_state('[]'::jsonb, 2);
    raise exception 'FAIL: a non-object snapshot was accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- ── Push subscriptions and the delivery log stay with their owner ─
-- Devices are registered by the server (service role), after it has checked
-- the endpoint. B's device is set up that way here.
reset role;
insert into public.chronicle_push_subscriptions (user_id, endpoint, key_p256dh, key_auth)
values ('b0000000-0000-4000-8000-00000000000b', 'https://push.example.invalid/b', 'k', 'a');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);

do $$
declare n int;
begin
  -- A browser can't register a device itself, for its own account or another's:
  -- that would skip the server's check of where pushes may be sent.
  begin
    insert into public.chronicle_push_subscriptions (user_id, endpoint, key_p256dh, key_auth)
    values ('b0000000-0000-4000-8000-00000000000b', 'http://169.254.169.254/latest', 'k', 'a');
    raise exception 'FAIL: B registered a device without the server';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.chronicle_push_subscriptions set endpoint = 'http://127.0.0.1:9001/'
     where endpoint = 'https://push.example.invalid/b';
    raise exception 'FAIL: B pointed its own device at another address';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.chronicle_push_subscriptions (user_id, endpoint, key_p256dh, key_auth)
    values ('a0000000-0000-4000-8000-00000000000a', 'https://push.example.invalid/b-as-a', 'k', 'a');
    raise exception 'FAIL: B registered a device on A''s account';
  exception when insufficient_privilege then null;
  end;

  select count(*) into n from public.chronicle_push_subscriptions;
  if n <> 1 then raise exception 'FAIL: B should see its own device, saw %', n; end if;

  begin
    insert into public.chronicle_push_log (user_id, log)
    values ('b0000000-0000-4000-8000-00000000000b', '{}'::jsonb);
    raise exception 'FAIL: a browser wrote to the push delivery log';
  exception when insufficient_privilege then null;
  end;

  -- The dispatcher's reader is for the server only. Whether a browser is refused
  -- outright or merely filtered by RLS, it must never come back with A's data.
  begin
    select count(*) into n from public.chronicle_dispatch_snapshots(
      array['a0000000-0000-4000-8000-00000000000a']::uuid[]);
    if n <> 0 then raise exception 'FAIL: B read A''s snapshot through the dispatcher reader'; end if;
  exception when insufficient_privilege then null;
  end;
end $$;

-- ── A cannot see or touch B's device ──────────────────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$
declare n int;
begin
  select count(*) into n from public.chronicle_push_subscriptions;
  if n <> 0 then raise exception 'FAIL: A can see % of B''s devices', n; end if;

  -- Browsers can't update device rows at all (only the server registers them).
  begin
    update public.chronicle_push_subscriptions set user_id = 'a0000000-0000-4000-8000-00000000000a'
     where endpoint = 'https://push.example.invalid/b';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL: A took over B''s device'; end if;
    raise exception 'FAIL: a browser could update device rows';
  exception when insufficient_privilege then null;
  end;

  delete from public.chronicle_push_subscriptions where endpoint = 'https://push.example.invalid/b';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: A deleted B''s device'; end if;

  select count(*) into n from public.chronicle_state;
  if n <> 1 then raise exception 'FAIL: A can see % snapshots, expected only its own', n; end if;

  -- Everything B did above must have left A's own data exactly as A saved it.
  if (select data -> 'profile' ->> 'name' from public.chronicle_state) is distinct from 'A' then
    raise exception 'FAIL: A''s snapshot was changed by another account';
  end if;
  if (select data -> 'plans' -> 0 -> 'items' -> 0 ->> 'title' from public.chronicle_state) is distinct from 'private A plan' then
    raise exception 'FAIL: A''s roadmap was changed by another account';
  end if;
end $$;

-- ── Attached files: each account's Storage folder is its own ──────
-- These write rows straight into storage.objects, which is how the policies
-- are evaluated; no file is uploaded. Everything is rolled back at the end.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$
begin
  insert into storage.objects (bucket_id, name)
  values ('chronicle-attachments', 'a0000000-0000-4000-8000-00000000000a/' || repeat('a', 64));

  begin
    insert into storage.objects (bucket_id, name)
    values ('chronicle-attachments', 'b0000000-0000-4000-8000-00000000000b/' || repeat('a', 64));
    raise exception 'FAIL: A stored a file in B''s folder';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into storage.objects (bucket_id, name)
    values ('chronicle-attachments', 'a0000000-0000-4000-8000-00000000000a/notes.pdf');
    raise exception 'FAIL: a file name that is not a content hash was accepted';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);

do $$
declare n int;
begin
  insert into storage.objects (bucket_id, name)
  values ('chronicle-attachments', 'b0000000-0000-4000-8000-00000000000b/' || repeat('b', 64));

  select count(*) into n from storage.objects where bucket_id = 'chronicle-attachments';
  if n <> 1 then raise exception 'FAIL: B can see % attached files, expected only its own', n; end if;

  select count(*) into n from storage.objects where name like 'a0000000-%';
  if n <> 0 then raise exception 'FAIL: B can see A''s attached file'; end if;

  -- Attempts on A's file either affect nothing or are refused outright
  -- (Supabase blocks direct deletes from storage tables); both are fine.
  begin
    update storage.objects set name = 'b0000000-0000-4000-8000-00000000000b/' || repeat('c', 64)
     where name like 'a0000000-%';
  exception when others then null;
  end;
  begin
    delete from storage.objects where name like 'a0000000-%';
  exception when others then null;
  end;
end $$;

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$
declare n int;
begin
  select count(*) into n from storage.objects
   where name = 'a0000000-0000-4000-8000-00000000000a/' || repeat('a', 64);
  if n <> 1 then raise exception 'FAIL: A''s attached file was moved or deleted by another account'; end if;

  select count(*) into n from storage.objects where name like 'b0000000-%';
  if n <> 0 then raise exception 'FAIL: A can see B''s attached file'; end if;
end $$;

-- ── Signed-out (anon) callers get nothing ─────────────────────────
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare n int;
begin
  select count(*) into n from storage.objects where bucket_id = 'chronicle-attachments';
  if n <> 0 then raise exception 'FAIL: an anonymous caller can see % attached files', n; end if;

  begin
    perform 1 from public.chronicle_state;
    raise exception 'FAIL: an anonymous caller could read chronicle_state';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.save_chronicle_state('{}'::jsonb, 0);
    raise exception 'FAIL: an anonymous caller could save a snapshot';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ── The service role (server only) sees both, trimmed ─────────────
reset role;
set local role service_role;

do $$
declare n int; j jsonb;
begin
  select count(*) into n from public.chronicle_dispatch_snapshots(
    array['a0000000-0000-4000-8000-00000000000a', 'b0000000-0000-4000-8000-00000000000b']::uuid[]);
  if n <> 2 then raise exception 'FAIL: dispatcher saw % snapshots, expected 2', n; end if;

  select data -> 'journal' -> 0 into j from public.chronicle_dispatch_snapshots(
    array['a0000000-0000-4000-8000-00000000000a']::uuid[]);
  if j ? 'reflection' then raise exception 'FAIL: dispatcher snapshot still carries journal text'; end if;
  if (j ->> 'totalHours')::numeric <> 6 then raise exception 'FAIL: dispatcher snapshot lost study hours'; end if;

  select data into j from public.chronicle_dispatch_snapshots(
    array['a0000000-0000-4000-8000-00000000000a']::uuid[]);
  if j ? 'files' then raise exception 'FAIL: dispatcher snapshot carries file descriptions'; end if;
  -- Plans arrive as ids and completed activities only, for the habit reminders.
  if jsonb_array_length(j -> 'plans') <> 1 or (j -> 'plans' -> 0 ->> 'id') is distinct from 'wk_a' then
    raise exception 'FAIL: dispatcher snapshot lost the plans the habit reminders need';
  end if;
  if jsonb_array_length(j -> 'plans' -> 0 -> 'items') <> 1
     or (j -> 'plans' -> 0 -> 'items' -> 0 ->> 'id') is distinct from 'pa_done'
     or (j -> 'plans' -> 0 -> 'items' -> 0 ->> 'completedAt') is distinct from '2026-11-03T10:00:00Z'
     or (j -> 'plans' -> 0 -> 'items' -> 0 ->> 'completedOn') is distinct from '2026-11-02' then
    raise exception 'FAIL: dispatcher snapshot should carry the completed activity, and only it';
  end if;
  if (j -> 'plans' -> 0) ?| array['title', 'focus', 'objectives', 'notes', 'review', 'level', 'start', 'end']
     or (j -> 'plans' -> 0 -> 'items' -> 0) ?| array['title', 'notes', 'description'] then
    raise exception 'FAIL: dispatcher snapshot carries roadmap text';
  end if;
  if j ? 'coach' then raise exception 'FAIL: dispatcher snapshot carries the study coach history'; end if;
  if (j -> 'reflections' -> 0) ?| array['content', 'title', 'tags', 'fileIds'] then
    raise exception 'FAIL: dispatcher snapshot carries personal diary writing';
  end if;
  if (j -> 'reflections' -> 0 ->> 'date') is distinct from '2026-11-01' then
    raise exception 'FAIL: dispatcher snapshot lost the diary dates the reminder needs';
  end if;
  if (j -> 'reviews' -> 0) ?| array['answers', 'snapshot'] then
    raise exception 'FAIL: dispatcher snapshot carries what was written in a review';
  end if;
  if (j -> 'habits' -> 0) ? 'description' then raise exception 'FAIL: dispatcher snapshot carries habit notes'; end if;
  if (j -> 'habits' -> 0 ->> 'target')::numeric <> 6 then raise exception 'FAIL: dispatcher snapshot lost the habit settings reminders need'; end if;

  -- A write that bypasses the save function still moves the version on, so a
  -- device holding the old version can never silently overwrite it.
  update public.chronicle_state set data = data
   where user_id = 'a0000000-0000-4000-8000-00000000000a';
  select version into n from public.chronicle_state
   where user_id = 'a0000000-0000-4000-8000-00000000000a';
  if n <> 2 then raise exception 'FAIL: a direct update did not bump the version (got %)', n; end if;
end $$;

-- ── A device from before the Roadmap can't erase plans by saving ──
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$
declare r record; v bigint;
begin
  select version into v from public.chronicle_state;
  -- Its snapshot has no `plans` key at all: the rest is saved, the plans stay.
  select * into r from public.save_chronicle_state('{"profile":{"name":"A on an older device"},"journal":[]}'::jsonb, v);
  if not r.saved then raise exception 'FAIL: a save without plans was refused'; end if;
  if (select data -> 'profile' ->> 'name' from public.chronicle_state) is distinct from 'A on an older device' then
    raise exception 'FAIL: a save without plans did not save the rest of the snapshot';
  end if;
  if (select data -> 'plans' -> 0 -> 'items' -> 0 ->> 'title' from public.chronicle_state) is distinct from 'private A plan' then
    raise exception 'FAIL: a save from a device that does not know plans erased them';
  end if;
  if (select data -> 'coach' -> 'decisions' -> 0 ->> 'recId' from public.chronicle_state) is distinct from 'neglected:economy' then
    raise exception 'FAIL: a save from a device that does not know the coach history erased it';
  end if;

  -- A current version removing every plan sends an empty list, which is kept as sent.
  select * into r from public.save_chronicle_state('{"profile":{"name":"A"},"journal":[],"plans":[]}'::jsonb, r.version);
  if not r.saved then raise exception 'FAIL: a save with an empty plan list was refused'; end if;
  if (select jsonb_array_length(data -> 'plans') from public.chronicle_state) is distinct from 0 then
    raise exception 'FAIL: removing every plan on a current version did not stick';
  end if;
end $$;

-- ── Deleting an account removes its data and nothing else ─────────
reset role;

do $$
declare n int;
begin
  delete from auth.users where id = 'a0000000-0000-4000-8000-00000000000a';

  select count(*) into n from public.chronicle_state
   where user_id = 'a0000000-0000-4000-8000-00000000000a';
  if n <> 0 then raise exception 'FAIL: A''s snapshot survived account deletion'; end if;

  select count(*) into n from public.chronicle_state
   where user_id = 'b0000000-0000-4000-8000-00000000000b';
  if n <> 1 then raise exception 'FAIL: deleting A affected B''s snapshot'; end if;

  select count(*) into n from public.chronicle_push_subscriptions
   where user_id = 'b0000000-0000-4000-8000-00000000000b';
  if n <> 1 then raise exception 'FAIL: deleting A affected B''s device'; end if;
end $$;

rollback;

select 'All isolation checks passed' as result;
