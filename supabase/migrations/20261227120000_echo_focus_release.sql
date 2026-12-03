-- ════════════════════════════════════════════════════════════════
-- ECHO & FOCUS — the public release
--
--   1. Five runtime controls in Platform settings, every one off by
--      default: who sees Echo (echo_audience: off, staff, everyone),
--      typed Echo, English voice, Echo saving to a real account, and
--      Focus Mode. Changed by a Super Admin in the Admin Center; each
--      change is audited like every other setting.
--   2. platform_my_features(): what the signed-in account may use now,
--      and its recovery count (3).
--   3. chronicle_recovery_marks: how many times, and when last, an
--      account's data was put back (a restore, Data Guardian's recovery
--      or rollback, a confirmed replace, a snapshot re-created after it
--      went missing). Kept by a trigger on the account's sync trail, so
--      every path that logs one counts, Data Guardian's included.
--   4. echo_receipts: one row per Echo operation saved, written only in
--      the same transaction as the change it records.
--   5. echo_commit(): an Echo save. The snapshot goes through
--      chronicle_save (the version check, the destructive-change guard,
--      the schema guard) and its receipts are written with it, or
--      neither is. An operation already saved is never saved again; the
--      recovery count must be the account's own, the approval no more
--      than a day old, the operations in Echo's own forms, and the
--      snapshot may change only what its operations can.
--   6. chronicle_records(): chosen records of the caller's own snapshot,
--      so a read-back doesn't download the whole account.
--
-- Nothing here changes chronicle_state's shape or any existing write
-- path. Data Guardian backs up chronicle_state only; see
-- docs/echo-focus-release/DATA_GUARDIAN.md for what that means for the
-- new tables.
-- ════════════════════════════════════════════════════════════════

-- ── 1. The runtime controls ─────────────────────────────────────

create or replace function public.platform_settings_defaults()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'review_min_days', 14,
    'review_min_usage_days', 5,
    'reviews_open', true,
    'review_invite_enabled', true,
    'review_invite_time', '19:00',
    'review_invite_frequency_days', 1,
    'review_invite_postpone_days', 14,
    'review_edit_policy', 'keep_previous',
    'review_aggregate_min', 5,
    'review_story_min_chars', 600,
    'verified_active_usage_days', 15,
    'established_member_days', 90,
    'testimonials_on_home', true,
    'testimonials_home_count', 3,
    'testimonials_on_feature_pages', true,
    'moderators_handle_feedback', false,
    'moderators_hide_reviews', true,
    'admins_read_audit', false,
    'support_email', '',
    'announcement_default_days', 14,
    'announcement_default_category', 'general',
    'app_notice', jsonb_build_object('enabled', false, 'message', '', 'tone', 'info'),
    -- Echo and Focus: off until the owner turns them on.
    'echo_audience', 'off',
    'echo_typed', false,
    'echo_voice', false,
    'echo_execution', false,
    'focus_enabled', false
  )
$$;

create or replace function public.platform_setting_problem(p_key text, p_value jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  n numeric;
begin
  if p_key in ('reviews_open', 'review_invite_enabled', 'testimonials_on_home', 'testimonials_on_feature_pages',
               'moderators_handle_feedback', 'moderators_hide_reviews', 'admins_read_audit',
               'echo_typed', 'echo_voice', 'echo_execution', 'focus_enabled') then
    return case when jsonb_typeof(p_value) = 'boolean' then null else 'Expected on or off.' end;
  end if;
  if p_key = 'echo_audience' then
    return case when jsonb_typeof(p_value) = 'string' and (p_value #>> '{}') in ('off', 'staff', 'everyone')
                then null else 'Unknown option.' end;
  end if;
  if p_key = 'review_invite_time' then
    return case when jsonb_typeof(p_value) = 'string' and (p_value #>> '{}') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      then null else 'Choose a local time.' end;
  end if;
  if p_key in ('review_invite_frequency_days', 'review_invite_postpone_days', 'review_min_days', 'review_min_usage_days', 'testimonials_home_count', 'announcement_default_days',
               'review_aggregate_min', 'review_story_min_chars', 'verified_active_usage_days', 'established_member_days') then
    if jsonb_typeof(p_value) <> 'number' then return 'Expected a whole number.'; end if;
    n := (p_value #>> '{}')::numeric;
    if n <> trunc(n) then return 'Expected a whole number.'; end if;
    return case
      when p_key in ('review_invite_frequency_days', 'review_invite_postpone_days') and n not between 1 and 90 then 'Between 1 and 90 days.'
      when p_key = 'review_min_days' and n not between 0 and 365 then 'Between 0 and 365 days.'
      when p_key = 'review_min_usage_days' and n not between 1 and 365 then 'Between 1 and 365 days.'
      when p_key = 'testimonials_home_count' and n not between 1 and 6 then 'Between 1 and 6 reviews.'
      when p_key = 'announcement_default_days' and n not between 1 and 90 then 'Between 1 and 90 days.'
      when p_key = 'review_aggregate_min' and n not between 1 and 50 then 'Between 1 and 50 reviews.'
      when p_key = 'review_story_min_chars' and n not between 200 and 3000 then 'Between 200 and 3000 characters.'
      when p_key = 'verified_active_usage_days' and n not between 1 and 365 then 'Between 1 and 365 days.'
      when p_key = 'established_member_days' and n not between 30 and 1095 then 'Between 30 and 1095 days.'
      else null end;
  end if;
  if p_key = 'review_edit_policy' then
    return case when jsonb_typeof(p_value) = 'string' and (p_value #>> '{}') in ('keep_previous', 'remove_until_approved')
                then null else 'Unknown option.' end;
  end if;
  if p_key = 'support_email' then
    if jsonb_typeof(p_value) <> 'string' then return 'Expected an email address.'; end if;
    return case when (p_value #>> '{}') = '' or ((p_value #>> '{}') ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
                     and char_length(p_value #>> '{}') <= 200) then null else 'That isn''t an email address.' end;
  end if;
  if p_key = 'announcement_default_category' then
    return case when (p_value #>> '{}') in ('product_update', 'new_feature', 'maintenance', 'important', 'general')
                     and jsonb_typeof(p_value) = 'string' then null else 'Unknown category.' end;
  end if;
  if p_key = 'app_notice' then
    if jsonb_typeof(p_value) <> 'object' or jsonb_typeof(p_value -> 'enabled') <> 'boolean'
       or jsonb_typeof(p_value -> 'message') <> 'string' or coalesce(p_value ->> 'tone', '') not in ('info', 'warning')
       or exists (select 1 from jsonb_object_keys(p_value) k where k not in ('enabled', 'message', 'tone')) then
      return 'Expected a notice with on or off, a message and a tone.';
    end if;
    if char_length(p_value ->> 'message') > 240 then return 'Keep the notice under 240 characters.'; end if;
    if (p_value ->> 'enabled')::boolean and char_length(btrim(p_value ->> 'message')) < 3 then
      return 'Write the notice before switching it on.';
    end if;
    return null;
  end if;
  return 'Unknown setting.';
end
$$;

-- Every open app hears of a settings change already (the notice, the review
-- settings); now with `features` too, so turning Echo or Focus off reaches
-- open apps at once, without any of them asking on a timer.
drop trigger if exists platform_live_settings on public.platform_settings;
create trigger platform_live_settings after insert or update or delete on public.platform_settings
  for each row execute function public.platform_live_notify(
    'platform-admin-updates', 'settings,access', 'platform-updates', 'notice,reviews,features');

-- ── 2. What an account may use now ──────────────────────────────

-- From the settings as they are this moment. A suspended account, or no
-- account, gets nothing. "staff" is anyone with an Admin Center role: the
-- team tries Echo on its own accounts before students get it.
create or replace function public.platform_features_for(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s jsonb := public.platform_settings_current();
  audience text := coalesce(s ->> 'echo_audience', 'off');
  active boolean;
  echo_on boolean;
begin
  active := p_user is not null and exists (
    select 1 from auth.users u where u.id = p_user and (u.banned_until is null or u.banned_until <= now()));
  echo_on := active and (audience = 'everyone'
    or (audience = 'staff' and exists (select 1 from public.platform_admin_memberships m where m.user_id = p_user)));
  return jsonb_build_object(
    'focus', active and coalesce((s ->> 'focus_enabled')::boolean, false),
    'echo', jsonb_build_object(
      'workspace', echo_on,
      'typed', echo_on and coalesce((s ->> 'echo_typed')::boolean, false),
      'voice', echo_on and coalesce((s ->> 'echo_voice')::boolean, false),
      'execution', echo_on and coalesce((s ->> 'echo_execution')::boolean, false)));
end
$$;

-- ── 3. When an account's data was last put back ─────────────────

create table if not exists public.chronicle_recovery_marks (
  user_id      uuid        primary key references auth.users (id) on delete cascade,
  -- Goes up by one with every recovery. An Echo approval names the count it
  -- was given under; any other count means the records it saw were replaced.
  recovery     bigint      not null default 0,
  recovered_at timestamptz not null default now()
);
alter table public.chronicle_recovery_marks enable row level security;
revoke all on table public.chronicle_recovery_marks from anon, authenticated;

-- Every restore path logs to the sync trail (chronicle_restore, Data
-- Guardian's recovery and rollback: 'restored'; a confirmed replace:
-- 'replace_confirmed'; a snapshot re-created after the row went missing:
-- 'init_created' with a *_after_missing reason). The trail itself is pruned;
-- this count never is.
create or replace function public.chronicle_mark_recovery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.event in ('restored', 'replace_confirmed')
     or (new.event = 'init_created' and coalesce(new.detail ->> 'reason', '') in ('fresh_after_missing', 'device_after_missing')) then
    insert into public.chronicle_recovery_marks as m (user_id, recovery, recovered_at)
    values (new.user_id, 1, new.created_at)
    on conflict (user_id) do update set recovery = m.recovery + 1, recovered_at = excluded.recovered_at;
  end if;
  return null;
end
$$;

drop trigger if exists chronicle_sync_events_mark_recovery on public.chronicle_sync_events;
create trigger chronicle_sync_events_mark_recovery
  after insert on public.chronicle_sync_events
  for each row
  when (new.event in ('restored', 'replace_confirmed', 'init_created'))
  execute function public.chronicle_mark_recovery();

-- Recoveries from before this migration, from the trail and the protective
-- copies they left. Only accounts without a mark yet, so running it again
-- changes nothing.
insert into public.chronicle_recovery_marks (user_id, recovery, recovered_at)
select x.user_id, count(*), max(x.at)
  from (
    select e.user_id, e.created_at as at
      from public.chronicle_sync_events e
     where e.event in ('restored', 'replace_confirmed')
        or (e.event = 'init_created' and coalesce(e.detail ->> 'reason', '') in ('fresh_after_missing', 'device_after_missing'))
    union all
    select h.user_id, h.created_at
      from public.chronicle_state_history h
     where h.reason in ('before_restore', 'before_replace')
  ) x
 where exists (select 1 from auth.users u where u.id = x.user_id)
 group by x.user_id
on conflict (user_id) do nothing;

-- The signed-in account's features, and the recovery count Echo approvals carry.
create or replace function public.platform_my_features()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.platform_features_for(auth.uid())
         || jsonb_build_object('recovery',
              coalesce((select m.recovery from public.chronicle_recovery_marks m where m.user_id = auth.uid()), 0))
$$;

-- ── 4. Echo's receipts ──────────────────────────────────────────

-- One row per Echo operation saved to the account. Written only by
-- echo_commit, in the transaction that saves the change, so a change is
-- never in the account without its row, nor a row without its change.
-- Kept seven days: an approval stands fifteen minutes in the app, and
-- echo_commit takes none more than a day old, so any retry it accepts meets
-- the receipts of the save it repeats.
create table if not exists public.echo_receipts (
  user_id       uuid        not null references auth.users (id) on delete cascade,
  operation_id  text        not null check (char_length(operation_id) between 1 and 200),
  batch_id      text        not null check (char_length(batch_id) between 1 and 200),
  record_key    text        not null check (char_length(record_key) between 1 and 300),
  fingerprint   text        not null check (char_length(fingerprint) between 1 and 200),
  source        text        not null check (source in ('typed', 'voice')),
  state_version bigint      not null,
  committed_at  timestamptz not null default now(),
  primary key (user_id, operation_id)
);
create index if not exists echo_receipts_committed_idx on public.echo_receipts (committed_at);
alter table public.echo_receipts enable row level security;
drop policy if exists "echo_receipts_select_own" on public.echo_receipts;
create policy "echo_receipts_select_own"
  on public.echo_receipts for select
  using (auth.uid() = user_id);
revoke all on table public.echo_receipts from anon, authenticated;
grant select on table public.echo_receipts to authenticated;

-- ── 5. An Echo save ─────────────────────────────────────────────

-- The snapshot Echo built from the version it names, with the operations it
-- applies, the recovery count the approval was given under and when it was
-- given. Checked in this order, under the account row's lock:
--   missing       no snapshot to save over (also an account deleted while
--                 its sign-in still lasts)
--   replayed      every operation was saved before (a retry after a lost
--                 answer, a second press, another tab): nothing is written;
--                 `detail` says when and at which version. Checked before
--                 the switches, so a retry after Echo was turned off still
--                 learns that its first try went through.
--   conflict      some of the operations were saved before and some not
--                 (`detail.replayed`): nothing is written, and the app works
--                 the request out again on the records as they are now,
--                 where the saved part already is
--   disabled      Echo saving is off for this account, or this input is
--   recovered     the recovery count named isn't the account's: its data
--                 was put back since the approval, the database itself was
--                 restored to an earlier point, or the count is made up
--   expired       the approval's time is more than a day from the server's
--   limited       more than 240 operations in the past hour, or 600 in the
--                 past day: what keeps an account's receipts under about a
--                 megabyte, whatever a client sends
--   out_of_scope  the snapshot changes a part of the account that none of
--                 its operations can change (`detail.keys`; see "What a save
--                 may change" below): nothing is written
--   outdated      a newer app version wrote the account (chronicle_save's)
--   conflict      another save came first (chronicle_save's)
--   refused       it would remove much of the account; nothing is held, as
--                 an Echo save never removes records
--   saved         the snapshot and every receipt are in
--
-- What this function is, and what it isn't. It acts as the signed-in user
-- (auth.uid()) on that user's own row and nothing else. The same user can
-- already replace their whole snapshot through chronicle_save, so it grants
-- no write the account didn't have. Its checks keep an honest app from
-- saving what it shouldn't: a save built on records that moved on, repeated,
-- paused, made across a restore, approved long ago, or reaching parts of the
-- account Echo never writes doesn't land. The server never sees the person's
-- words or their approval, and doesn't rebuild the change from them, so a
-- client that misstates its operations can still change the records those
-- operations name: that is the account's own app acting on its own data.
--
-- What a save may change, by what its operations name (every Echo action,
-- run over the Echo corpora's synthetic accounts, stays inside this:
-- tests/echo-commit-scope.test.ts):
--   never        selection, sleep, exercise, milestones, coach, themeMode,
--                reduceTransparency, lastSleepPrompt, notify, notifyState
--   profile      only its `echo` part (receipts and personal words)
--   reflections  only with a diary: operation
--   lifeLog      anything with a life: operation; otherwise only the file
--                links on its days (saving a journal day or a diary entry
--                clears away files no day or entry holds, and links to them)
--   files        only ever fewer: every file record kept is unchanged (the
--                same clearing); Echo never adds or edits one
-- A part the stored snapshot doesn't have yet may be added. chronicle_save
-- removes a part a snapshot leaves out (all but plans and coach), so leaving
-- one of these out counts as changing it.
-- A list's records without their file links: on records it doesn't own,
-- the most saving a journal day or a diary entry changes.
create or replace function public.echo_without_file_links(p_list jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_list) = 'array' then
           coalesce((select jsonb_agg(case when jsonb_typeof(t.e) = 'object' then t.e - 'fileIds' else t.e end order by t.n)
                       from jsonb_array_elements(p_list) with ordinality t(e, n)), '[]'::jsonb)
         else p_list end
$$;

drop function if exists public.echo_commit(jsonb, bigint, jsonb, text, integer, text, bigint);
create or replace function public.echo_commit(
  p_data jsonb,
  p_base_version bigint,
  p_operations jsonb,
  p_source text,
  p_recovery bigint,
  p_approved_at timestamptz,
  p_schema integer default 0,
  p_device text default null
)
returns table (status text, version bigint, updated_at timestamptz, schema_version integer, detail jsonb)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  caller uuid := auth.uid();
  dev text := left(nullif(p_device, ''), 96);
  op jsonb;
  ids text[];
  batches integer;
  cur public.chronicle_state%rowtype;
  features jsonb;
  marked bigint;
  done jsonb;
  done_count integer;
  recent integer;
  recent_day integer;
  diary boolean;
  life boolean;
  outside text[];
  res record;
  held jsonb;
begin
  if caller is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_source is null or p_source not in ('typed', 'voice') then
    raise exception 'unknown Echo source' using errcode = '22023';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'snapshot must be a JSON object' using errcode = '22023';
  end if;
  if p_operations is null or jsonb_typeof(p_operations) <> 'array'
     or jsonb_array_length(p_operations) not between 1 and 48 then
    raise exception 'an Echo save names between 1 and 48 operations' using errcode = '22023';
  end if;
  -- Each operation exactly as Echo makes it, and nothing else: its idempotency
  -- key (22 hex digits), its batch (eb_ and 22), the record it wrote (kind:id,
  -- or the proposal's own id) and that record's fingerprint after the write
  -- (22 hex digits, absent, or unread: Echo never reads a diary entry's words,
  -- so a diary record's fingerprint is always unread).
  for op in select value from jsonb_array_elements(p_operations) loop
    if jsonb_typeof(op) is distinct from 'object'
       or (select count(*) from jsonb_object_keys(op)) <> 4
       or jsonb_typeof(op -> 'id') is distinct from 'string' or (op ->> 'id') !~ '^[0-9a-f]{22}$'
       or jsonb_typeof(op -> 'batch') is distinct from 'string' or (op ->> 'batch') !~ '^eb_[0-9a-f]{22}$'
       or jsonb_typeof(op -> 'key') is distinct from 'string' or char_length(op ->> 'key') > 300
       or ((op ->> 'key') !~ '^[a-z][a-z-]{0,23}:[^[:cntrl:]]+$' and (op ->> 'key') !~ '^ep_[0-9a-f]{22}$')
       or jsonb_typeof(op -> 'fingerprint') is distinct from 'string'
       or (op ->> 'fingerprint') !~ '^([0-9a-f]{22}|absent|unread)$'
       or ((op ->> 'key') like 'diary:%' and (op ->> 'fingerprint') <> 'unread') then
      raise exception 'an Echo operation is an id, a batch, a record key and a fingerprint, in Echo''s own forms'
        using errcode = '22023';
    end if;
  end loop;
  select array_agg(distinct x ->> 'id'), count(distinct x ->> 'batch')
    into ids, batches
    from jsonb_array_elements(p_operations) x;
  if cardinality(ids) <> jsonb_array_length(p_operations) then
    raise exception 'an Echo operation is named twice' using errcode = '22023';
  end if;
  if batches <> 1 then
    raise exception 'an Echo save is one batch' using errcode = '22023';
  end if;

  -- One save at a time per account, Echo's or the ordinary one: the row lock.
  select * into cur from public.chronicle_state s where s.user_id = caller for update;
  if not found then
    return query select 'missing'::text, 0::bigint, null::timestamptz, 0, null::jsonb;
    return;
  end if;

  -- Saved before. All of it: nothing is written, and the answer says so,
  -- whatever else has changed. Part of it: nothing either, as a conflict.
  select jsonb_agg(jsonb_build_object('id', r.operation_id, 'version', r.state_version, 'at', r.committed_at)
                   order by r.operation_id), count(*)
    into done, done_count
    from public.echo_receipts r
   where r.user_id = caller and r.operation_id = any (ids);
  if done_count = cardinality(ids) then
    return query select 'replayed'::text, cur.version, cur.updated_at, cur.schema_version,
      jsonb_build_object('operations', done);
    return;
  end if;
  if done_count > 0 then
    return query select 'conflict'::text, cur.version, cur.updated_at, cur.schema_version,
      jsonb_build_object('replayed', done);
    return;
  end if;

  features := public.platform_features_for(caller);
  if not coalesce((features #>> '{echo,execution}')::boolean, false)
     or not coalesce((features #>> array['echo', p_source])::boolean, false) then
    return query select 'disabled'::text, cur.version, cur.updated_at, cur.schema_version, null::jsonb;
    return;
  end if;

  -- The approval names the recovery count read with the records it was given
  -- on. Any other count, lower (the data was put back since) or higher (made
  -- up, or the database restored to before it), means those records aren't
  -- these.
  select m.recovery into marked from public.chronicle_recovery_marks m where m.user_id = caller;
  if p_recovery is null or coalesce(marked, 0) <> p_recovery then
    return query select 'recovered'::text, cur.version, cur.updated_at, cur.schema_version,
      jsonb_build_object('recovery', coalesce(marked, 0));
    return;
  end if;

  -- When the approval was given, by the approving device's clock. The app
  -- lets an approval stand fifteen minutes on that clock, which the server
  -- can't check; it allows a day either way of its own: wide enough for a
  -- device set to the wrong time zone, and well inside the seven days the
  -- receipts that recognise a retry are kept.
  if p_approved_at is null or p_approved_at < now() - interval '1 day' or p_approved_at > now() + interval '1 day' then
    return query select 'expired'::text, cur.version, cur.updated_at, cur.schema_version,
      jsonb_build_object('serverTime', now());
    return;
  end if;

  select count(*) filter (where r.committed_at > now() - interval '1 hour'), count(*)
    into recent, recent_day
    from public.echo_receipts r
   where r.user_id = caller and r.committed_at > now() - interval '1 day';
  if recent + jsonb_array_length(p_operations) > 240 or recent_day + jsonb_array_length(p_operations) > 600 then
    return query select 'limited'::text, cur.version, cur.updated_at, cur.schema_version,
      jsonb_build_object('perHour', 240, 'perDay', 600);
    return;
  end if;

  -- What a save may change (above), against the snapshot it would replace,
  -- and only when it would replace it: a save on another version, or from an
  -- older app, is chronicle_save's conflict or outdated instead.
  if cur.version = p_base_version and coalesce(p_schema, 0) >= cur.schema_version then
    select coalesce(bool_or(x ->> 'key' like 'diary:%'), false), coalesce(bool_or(x ->> 'key' like 'life:%'), false)
      into diary, life
      from jsonb_array_elements(p_operations) x;
    select array_agg(k order by k) into outside
      from unnest(array['profile', 'reflections', 'files', 'lifeLog', 'selection', 'sleep', 'exercise', 'milestones',
                        'coach', 'themeMode', 'reduceTransparency', 'lastSleepPrompt', 'notify', 'notifyState']) k
     where cur.data ? k
       and not (k = 'reflections' and diary)
       and not (k = 'lifeLog' and life)
       and case
             -- Left out: chronicle_save keeps a stored coach, and drops the rest.
             when not (p_data ? k) then k <> 'coach'
             when k = 'profile' then
               (case when jsonb_typeof(p_data -> k) = 'object' then (p_data -> k) - 'echo' else p_data -> k end)
                 is distinct from
               (case when jsonb_typeof(cur.data -> k) = 'object' then (cur.data -> k) - 'echo' else cur.data -> k end)
             when k = 'lifeLog' then
               public.echo_without_file_links(p_data -> k) is distinct from public.echo_without_file_links(cur.data -> k)
             when k = 'files' then
               jsonb_typeof(p_data -> k) is distinct from 'array'
               or exists (
                 select 1 from jsonb_array_elements(p_data -> k) f
                  where not exists (
                    select 1 from jsonb_array_elements(case when jsonb_typeof(cur.data -> k) = 'array'
                                                            then cur.data -> k else '[]'::jsonb end) g
                     where g = f))
             else (p_data -> k) is distinct from (cur.data -> k)
           end;
    if outside is not null then
      return query select 'out_of_scope'::text, cur.version, cur.updated_at, cur.schema_version,
        jsonb_build_object('keys', to_jsonb(outside));
      return;
    end if;
  end if;

  -- The save itself, with every guard chronicle_save has. A save the guard
  -- would hold is undone here instead (the block rolls the hold back): an
  -- Echo save only adds and changes records, so one that removes many is
  -- refused outright, with nothing left waiting.
  begin
    select * into res from public.chronicle_save(p_data, p_base_version, p_schema, p_device);
    if res.status = 'held' then
      held := res.detail;
      raise exception 'echo save would remove records' using errcode = 'U0001';
    end if;
  exception when sqlstate 'U0001' then
    return query select 'refused'::text, cur.version, cur.updated_at, cur.schema_version,
      jsonb_build_object('summary', held);
    return;
  end;

  if res.status is distinct from 'saved' then
    return query select res.status::text, res.version, res.updated_at, res.schema_version, null::jsonb;
    return;
  end if;

  insert into public.echo_receipts (user_id, operation_id, batch_id, record_key, fingerprint, source, state_version)
  select caller, x ->> 'id', x ->> 'batch', x ->> 'key', x ->> 'fingerprint', p_source, res.version
    from jsonb_array_elements(p_operations) x;

  -- This account's old receipts, then a few of anyone's, so the table stays a week deep.
  delete from public.echo_receipts r where r.user_id = caller and r.committed_at < now() - interval '7 days';
  delete from public.echo_receipts r
   where r.ctid in (select o.ctid from public.echo_receipts o where o.committed_at < now() - interval '7 days' limit 100);

  perform public.chronicle_log(caller, 'echo_saved', dev, res.version,
    jsonb_build_object('operations', jsonb_array_length(p_operations), 'source', p_source));
  return query select 'saved'::text, res.version, res.updated_at, res.schema_version, null::jsonb;
end;
$$;

-- ── 6. Chosen records, for a read-back ──────────────────────────

-- Records of the caller's own snapshot by Echo's record keys
-- (journal:<date>, life:<date>, goal:<id>, habit:<id>, diary:<id>, …), and
-- `habits:*` for the habit list. At most 64 per call. Absent records come
-- back as null. Read-only.
create or replace function public.chronicle_records(p_keys text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  cur public.chronicle_state%rowtype;
  k text;
  kind text;
  rid text;
  coll text;
  hit jsonb;
  records jsonb := '{}'::jsonb;
begin
  if caller is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_keys is null or cardinality(p_keys) not between 1 and 64 then
    raise exception 'ask for between 1 and 64 records' using errcode = '22023';
  end if;
  select * into cur from public.chronicle_state s where s.user_id = caller;
  if not found then
    return jsonb_build_object('version', null, 'records', '{}'::jsonb);
  end if;
  foreach k in array p_keys loop
    if k is null or char_length(k) > 300 or position(':' in k) < 2 then
      raise exception 'unknown record key' using errcode = '22023';
    end if;
    kind := split_part(k, ':', 1);
    rid := substr(k, char_length(kind) + 2);
    hit := null;
    if kind = 'habits' and rid = '*' then
      hit := case when jsonb_typeof(cur.data -> 'habits') = 'array' then cur.data -> 'habits' else '[]'::jsonb end;
    elsif kind = 'alias' then
      select e.value into hit
        from jsonb_array_elements(case when jsonb_typeof(cur.data #> '{profile,echo,aliases}') = 'array'
                                       then cur.data #> '{profile,echo,aliases}' else '[]'::jsonb end) with ordinality e(value, n)
       where e.value ->> 'id' = rid order by e.n limit 1;
    elsif kind = 'link' then
      select e.value into hit
        from jsonb_array_elements(case when jsonb_typeof(cur.data -> 'topicLinks') = 'array'
                                       then cur.data -> 'topicLinks' else '[]'::jsonb end) with ordinality e(value, n)
       where (e.value ->> 'source' = split_part(rid, '|', 1) and e.value ->> 'target' = split_part(rid, '|', 2))
          or (e.value ->> 'source' = split_part(rid, '|', 2) and e.value ->> 'target' = split_part(rid, '|', 1))
       order by e.n limit 1;
    else
      coll := case kind
        when 'journal' then 'journal' when 'life' then 'lifeLog' when 'plan' then 'plans' when 'goal' then 'goals'
        when 'habit' then 'habits' when 'book' then 'books' when 'revision' then 'revisions' when 'subject' then 'subjects'
        when 'mock' then 'mocks' when 'mistake' then 'mistakes' when 'ca' then 'currentAffairs' when 'review' then 'reviews'
        when 'diary' then 'reflections' else null end;
      if coll is null or rid = '' then
        raise exception 'unknown record key' using errcode = '22023';
      end if;
      select e.value into hit
        from jsonb_array_elements(case when jsonb_typeof(cur.data -> coll) = 'array'
                                       then cur.data -> coll else '[]'::jsonb end) with ordinality e(value, n)
       where e.value ->> (case when kind in ('journal', 'life') then 'date' else 'id' end) = rid
       order by e.n limit 1;
    end if;
    records := records || jsonb_build_object(k, hit);
  end loop;
  return jsonb_build_object('version', cur.version, 'records', records);
end;
$$;

-- ── Grants ───────────────────────────────────────────────────────
revoke all on function public.platform_features_for(uuid) from public, anon, authenticated;
revoke all on function public.chronicle_mark_recovery() from public, anon, authenticated;
revoke all on function public.echo_without_file_links(jsonb) from public, anon, authenticated;
revoke all on function public.platform_my_features() from public, anon;
revoke all on function public.echo_commit(jsonb, bigint, jsonb, text, bigint, timestamptz, integer, text) from public, anon;
revoke all on function public.chronicle_records(text[]) from public, anon;
grant execute on function public.platform_my_features() to authenticated;
grant execute on function public.echo_commit(jsonb, bigint, jsonb, text, bigint, timestamptz, integer, text) to authenticated;
grant execute on function public.chronicle_records(text[]) to authenticated;
