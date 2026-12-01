-- ════════════════════════════════════════════════════════════════
-- Reading answers marks only what was shown
--
-- `platform_mark_feedback_seen(ids, through)` marks the answers a list
-- showed, as they were when it showed them. An answer to another message,
-- one that arrived later, one edited since, or one on another account stays
-- unread. Runs in one transaction and rolls back.
-- Success looks like one row: "All feedback seen checks passed".
-- ════════════════════════════════════════════════════════════════

begin;

insert into auth.users (id, email) values
  ('fe000000-0000-4000-8000-00000000000a', 'seen-a@example.invalid'),
  ('fe000000-0000-4000-8000-00000000000b', 'seen-b@example.invalid');

-- Three answered messages for A (one answered after the list was drawn), one for B.
insert into public.platform_feedback (id, user_id, category, message, response, response_at) values
  ('fe100000-0000-4000-8000-000000000001', 'fe000000-0000-4000-8000-00000000000a', 'bug', 'The first thing that broke.', 'Fixed.', now() - interval '30 minutes'),
  ('fe100000-0000-4000-8000-000000000002', 'fe000000-0000-4000-8000-00000000000a', 'bug', 'The second thing that broke.', 'Also fixed.', now() - interval '25 minutes'),
  ('fe100000-0000-4000-8000-000000000003', 'fe000000-0000-4000-8000-00000000000a', 'feature', 'A thing I would like to have.', 'Planned.', now() - interval '20 minutes'),
  ('fe100000-0000-4000-8000-000000000004', 'fe000000-0000-4000-8000-00000000000b', 'bug', 'B has a thing that broke.', 'Fixed for B.', now() - interval '30 minutes');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fe000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$
declare
  marked int;
begin
  -- The list showed the first two answers (the newest 25 minutes ago), and B's id is
  -- smuggled in; the third answer came after the list was drawn.
  marked := (public.platform_mark_feedback_seen(
    array['fe100000-0000-4000-8000-000000000001', 'fe100000-0000-4000-8000-000000000002',
          'fe100000-0000-4000-8000-000000000004', 'fe100000-0000-4000-8000-000000000003']::uuid[],
    now() - interval '25 minutes') ->> 'marked')::int;
  if marked <> 2 then raise exception 'FAIL: expected the two answers shown to be marked, got %', marked; end if;

  -- Nothing at all is no change; a hundred and one ids are refused.
  if (public.platform_mark_feedback_seen(array[]::uuid[], now()) ->> 'marked')::int <> 0 then
    raise exception 'FAIL: an empty list marked something';
  end if;
  begin
    perform public.platform_mark_feedback_seen(array_fill(gen_random_uuid(), array[101]), now());
    raise exception 'FAIL: an oversized list was accepted';
  exception when raise_exception then
    if sqlerrm not like 'platform:invalid%' then raise; end if;
  end;
end $$;

reset role;
do $$
begin
  if exists (select 1 from public.platform_feedback where id = 'fe100000-0000-4000-8000-000000000003' and response_seen_at is not null) then
    raise exception 'FAIL: an answer that arrived after the list was drawn was marked read';
  end if;
  if exists (select 1 from public.platform_feedback where id = 'fe100000-0000-4000-8000-000000000004' and response_seen_at is not null) then
    raise exception 'FAIL: another account''s answer was marked read';
  end if;
  -- The team edits an answer A has read: it is unread again, and a list drawn
  -- before the edit can't mark the new version read.
  -- (now() is fixed for a transaction, so the edit is dated a minute on.)
  update public.platform_feedback set response = 'Fixed, and here is how.', response_at = now() + interval '1 minute'
   where id = 'fe100000-0000-4000-8000-000000000001';
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fe000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
do $$
begin
  if (public.platform_mark_feedback_seen(array['fe100000-0000-4000-8000-000000000001']::uuid[], now() - interval '25 minutes') ->> 'marked')::int <> 0 then
    raise exception 'FAIL: a stale list marked an edited answer read';
  end if;
  if (public.platform_mark_feedback_seen(array['fe100000-0000-4000-8000-000000000001']::uuid[], now() + interval '1 minute') ->> 'marked')::int <> 1 then
    raise exception 'FAIL: the edited answer, once shown, could not be marked read';
  end if;
end $$;
reset role;

-- Browsers may run it; visitors may not.
do $$
begin
  if has_function_privilege('anon', 'public.platform_mark_feedback_seen(uuid[], timestamptz)', 'execute') then
    raise exception 'FAIL: a visitor can mark answers read';
  end if;
  if not has_function_privilege('authenticated', 'public.platform_mark_feedback_seen(uuid[], timestamptz)', 'execute') then
    raise exception 'FAIL: a signed-in account can''t mark its answers read';
  end if;
end $$;

rollback;

select 'All feedback seen checks passed' as result;
