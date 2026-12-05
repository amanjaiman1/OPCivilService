-- ═══════════════════════════════════════════════════════════════════
-- PROJECT SIGNAL — notification events, per-device deliveries and
-- the worker that sends them.
--
-- Additive and safe to re-run. Nothing existing is dropped or rewritten:
-- the push subscriptions keep their rows and ids, the earlier dispatcher
-- keeps working, and SIGNAL serves no one until the platform setting
-- `signal_relay` is changed from 'off' (Admin → Platform settings →
-- Notifications (SIGNAL)): 'staff', then 'everyone'. One switch for the
-- app and for device notifications, so an account is served by SIGNAL or
-- by the earlier notifications, never by both. See docs/signal/ACTIVATION.md.
--
--   signal_accounts     when each account next needs looking at (indexed)
--   signal_events       what was planned, sent or shown, with its identity
--   signal_deliveries   one row per event per device: the delivery job
--   signal_heartbeats   when each scheduler last ran, and what it did
--   signal_campaigns    notifications written by the team
--
-- Browsers never touch these tables directly: everything goes through
-- the functions below, which check who is asking. The worker uses the
-- service role.
--
-- Nothing queued is sent on the strength of how things were when it was
-- queued. Each delivery is checked again when it is claimed (a lease that
-- ran out included), again while its batch goes out, and before a retry:
-- the account not suspended, still in the rollout, its notification
-- settings still allowing it, the device still its own, the event not
-- withdrawn, read or expired (signal_stop_reason). Turning notifications
-- off, muting a kind, or narrowing the rollout stops what is waiting in
-- the same transaction.
-- ═══════════════════════════════════════════════════════════════════

-- 1. Device health, on the existing subscriptions ─────────────────────

alter table public.chronicle_push_subscriptions
  add column if not exists retired_at timestamptz,
  add column if not exists last_success_at timestamptz,
  add column if not exists last_failure_at timestamptz,
  add column if not exists last_failure_class text,
  add column if not exists installed boolean,
  add column if not exists verified_at timestamptz;

comment on column public.chronicle_push_subscriptions.retired_at is 'The push service said the subscription is gone (404/410). Kept 30 days for the device list and the figures, then removed.';
comment on column public.chronicle_push_subscriptions.failure_count is 'Failed sends in a row since the last accepted one.';

create index if not exists chronicle_push_subscriptions_active_user_idx
  on public.chronicle_push_subscriptions (user_id) where retired_at is null;

-- 2. Tables ───────────────────────────────────────────────────────────

create table if not exists public.signal_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  next_plan_at timestamptz not null default now(),
  lease_owner text,
  lease_until timestamptz,
  claimed_at timestamptz,
  dirty_at timestamptz,
  last_planned_at timestamptz,
  last_result text,
  focus_until timestamptz,
  plan_failures integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists signal_accounts_due_idx on public.signal_accounts (next_plan_at);

create table if not exists public.signal_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (key ~ '^[A-Za-z0-9][A-Za-z0-9:._@+#/-]{0,199}$'),
  kind text not null check (kind in ('reminder', 'acknowledgement', 'announcement', 'account', 'test', 'timer')),
  source text not null check (source in ('rules', 'admin', 'system', 'focus', 'test', 'echo')),
  category text not null check (category ~ '^[a-z][a-z-]{0,39}$'),
  priority text not null check (priority in ('critical', 'high', 'normal', 'low')),
  rule_id text check (rule_id ~ '^[a-z][a-z-]{0,39}$'),
  title text not null check (char_length(title) between 1 and 160),
  body text not null default '' check (char_length(body) <= 400),
  action_label text check (char_length(action_label) <= 40),
  href text not null default '/dashboard' check (href ~ '^/' and href !~ '^//' and position(E'\\' in href) = 0),
  push_title text check (char_length(push_title) <= 160),
  push_body text check (char_length(push_body) <= 400),
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
  group_key text check (char_length(group_key) <= 260),
  window_id text check (window_id in ('morning', 'late-morning', 'midday', 'afternoon', 'evening', 'late-evening', 'night')),
  local_day date,
  routine boolean not null default true,
  channel text check (channel in ('push', 'banner', 'page')),
  delivery_state text not null default 'none' check (delivery_state in ('none', 'pending', 'accepted', 'failed')),
  campaign_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  surfaced_at timestamptz,
  read_at timestamptz,
  opened_at timestamptz,
  dismissed_at timestamptz,
  snoozed_until timestamptz,
  cancelled_at timestamptz,
  confirmed_at timestamptz,
  -- The same notice may interrupt again (after "Later", or Accountability's one
  -- follow-up): each time is a round, three at most. Read state follows the key,
  -- so reading any round reads them all.
  round smallint not null default 1 check (round between 1 and 3),
  unique (user_id, key, round)
);
create index if not exists signal_events_user_recent_idx on public.signal_events (user_id, created_at desc);
create index if not exists signal_events_created_idx on public.signal_events (created_at);
create index if not exists signal_events_group_idx on public.signal_events (user_id, group_key) where group_key is not null;
create index if not exists signal_events_campaign_idx on public.signal_events (campaign_id) where campaign_id is not null;

create table if not exists public.signal_deliveries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.signal_events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  subscription_id uuid not null references public.chronicle_push_subscriptions (id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'processing', 'accepted', 'retrying', 'failed', 'expired', 'cancelled')),
  -- 0 tests and critical, 1 high, 2 everyday, 3 the team's broadcasts: claimed in that order.
  priority smallint not null default 2 check (priority between 0 and 3),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease_owner text,
  lease_until timestamptz,
  expires_at timestamptz not null,
  last_status integer,
  -- Why it failed, or why it was stopped before sending (see signal_stop_reason).
  failure_class text check (failure_class in ('gone', 'rate_limited', 'server', 'network', 'auth', 'payload', 'unknown', 'expired', 'cancelled', 'duplicate', 'reassigned', 'suspended', 'rollout', 'withdrawn', 'abandoned')),
  last_error text check (char_length(last_error) <= 200),
  ack_hash text,
  accepted_at timestamptz,
  displayed_at timestamptz,
  opened_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, subscription_id)
);
create index if not exists signal_deliveries_due_idx on public.signal_deliveries (priority, next_attempt_at) where status in ('queued', 'retrying');
create index if not exists signal_deliveries_lease_idx on public.signal_deliveries (lease_until) where status = 'processing';
create index if not exists signal_deliveries_created_idx on public.signal_deliveries (created_at);
create index if not exists signal_deliveries_subscription_idx on public.signal_deliveries (subscription_id, created_at desc);
create unique index if not exists signal_deliveries_ack_idx on public.signal_deliveries (ack_hash) where ack_hash is not null;
-- An account's work still to send: stopped at once when its settings, or the rollout, change.
create index if not exists signal_deliveries_user_pending_idx on public.signal_deliveries (user_id) where status in ('queued', 'retrying', 'processing');
-- Re-run safe: a table made by an earlier version of this file takes the current list of reasons.
alter table public.signal_deliveries drop constraint if exists signal_deliveries_failure_class_check;
alter table public.signal_deliveries add constraint signal_deliveries_failure_class_check
  check (failure_class in ('gone', 'rate_limited', 'server', 'network', 'auth', 'payload', 'unknown', 'expired', 'cancelled', 'duplicate', 'reassigned', 'suspended', 'rollout', 'withdrawn', 'abandoned'));

create table if not exists public.signal_heartbeats (
  source text primary key check (source ~ '^[a-z][a-z0-9_-]{0,30}$'),
  last_run_at timestamptz not null default now(),
  runs bigint not null default 0,
  last_result jsonb not null default '{}'::jsonb
);

create table if not exists public.signal_campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 80),
  body text not null check (char_length(btrim(body)) between 3 and 240),
  action_label text not null default 'Open' check (char_length(btrim(action_label)) between 2 and 24),
  href text not null default '/dashboard' check (href ~ '^/' and href !~ '^//'),
  category text not null default 'general' check (category in ('product_update', 'new_feature', 'maintenance', 'important', 'general')),
  audience jsonb not null default '{"kind": "everyone"}'::jsonb,
  push boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sent', 'cancelled')),
  scheduled_for timestamptz,
  expires_days integer not null default 7 check (expires_days between 1 and 30),
  recipients integer not null default 0,
  push_devices integer not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  published_by uuid references auth.users (id) on delete set null,
  published_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists signal_campaigns_due_idx on public.signal_campaigns (scheduled_for) where status = 'scheduled';

-- Only the functions below, and the service role, reach these.
alter table public.signal_accounts enable row level security;
alter table public.signal_events enable row level security;
alter table public.signal_deliveries enable row level security;
alter table public.signal_heartbeats enable row level security;
alter table public.signal_campaigns enable row level security;
revoke all on table public.signal_accounts, public.signal_events, public.signal_deliveries, public.signal_heartbeats, public.signal_campaigns from public, anon, authenticated;
grant select, insert, update, delete on table public.signal_accounts, public.signal_events, public.signal_deliveries, public.signal_heartbeats, public.signal_campaigns to service_role;

-- 3. Helpers ──────────────────────────────────────────────────────────

-- The same allowlist as safeHref (lib/signal/model.ts): a page of the app, or the home page of it.
create or replace function public.signal_safe_href(p_href text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_href is not null
     and char_length(p_href) <= 300
     and p_href !~ '^//'
     and p_href !~ '[\\[:cntrl:][:space:]]'
     and p_href ~ '^/(dashboard|journal|revision|mistakes|goals|habits|roadmap|wellbeing|mocks|subjects|books|current-affairs|diary|performance-review|coach|heatmap|knowledge-graph|announcements|discover|settings)([/?#]|$)'
    then p_href
    else '/dashboard'
  end
$$;

-- Which accounts the new worker serves: 'off', 'staff' or 'everyone'.
create or replace function public.signal_relay_mode()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when s in ('off', 'staff', 'everyone') then s else 'off' end
    from (select coalesce(public.platform_settings_current() ->> 'signal_relay', 'off') as s) x
$$;

-- An event's delivery state, from its deliveries; shared by every event of its group.
create or replace function public.signal_settle_event(p_event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
  state text;
begin
  select id, user_id, group_key into e from public.signal_events where id = p_event;
  if not found then return; end if;
  -- Withdrawn everywhere (stopped, reassigned) reads as never sent, so it may be planned again.
  select case
           when bool_or(d.status = 'accepted') then 'accepted'
           when bool_or(d.status in ('queued', 'processing', 'retrying')) then 'pending'
           when bool_or(d.status in ('failed', 'expired')) then 'failed'
           else 'none'
         end
    into state
    from public.signal_deliveries d where d.event_id = p_event;
  update public.signal_events x
     set delivery_state = state,
         surfaced_at = case when state = 'accepted' then coalesce(x.surfaced_at, now()) else x.surfaced_at end,
         channel = case when state = 'accepted' then coalesce(x.channel, 'push') else x.channel end
   where x.id = e.id
      or (e.group_key is not null and x.user_id = e.user_id and x.group_key = e.group_key);
end
$$;

create or replace function public.signal_settle_events(p_events uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  eid uuid;
begin
  for eid in select distinct x from unnest(coalesce(p_events, array[]::uuid[])) x where x is not null loop
    perform public.signal_settle_event(eid);
  end loop;
end
$$;

-- Whether the rollout (`signal_relay`, read once by the caller) includes an account.
create or replace function public.signal_in_rollout(p_user uuid, p_mode text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_mode
           when 'everyone' then true
           when 'staff' then exists (select 1 from public.platform_admin_memberships m where m.user_id = p_user)
           else false
         end
$$;

-- Whether an account's notification settings (its synced `notify`, lib/notifications.ts)
-- allow a device notification of this category and rule: notifications on, device
-- notifications on, and neither muted. The planner applies the same settings
-- (lib/signal/settings.ts); this is the check again at the moment of sending.
create or replace function public.signal_consent_in(p_notify jsonb, p_category text, p_rule text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_notify) = 'object'
    and coalesce(p_notify ->> 'enabled', 'true') <> 'false'
    and p_notify ->> 'deliver' = 'true'
    and not coalesce(jsonb_typeof(p_notify -> 'mutedCategories') = 'array' and (p_notify -> 'mutedCategories') ? p_category, false)
    and not coalesce(p_rule is not null and jsonb_typeof(p_notify -> 'mutedRules') = 'array' and (p_notify -> 'mutedRules') ? p_rule, false),
    false)
$$;

-- Asked for there and then (a device test, an admin's test of their own campaign),
-- or the account's own security notice: sent whatever the notification settings.
create or replace function public.signal_consent_exempt(p_kind text, p_source text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_kind in ('test', 'account') or p_source in ('test', 'system')
$$;

create or replace function public.signal_consent(p_user uuid, p_kind text, p_source text, p_category text, p_rule text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
           when public.signal_consent_exempt(p_kind, p_source) then true
           else public.signal_consent_in((select c.data -> 'notify' from public.chronicle_state c where c.user_id = p_user), p_category, p_rule)
         end
$$;

-- Why a delivery may no longer be sent, or null when it still may. Asked
-- before every claim (an expired lease included), again while a batch is
-- being sent, and before a retry is scheduled:
--   gone        the push service retired the device
--   reassigned  the device is signed in to another account now
--   cancelled   the event was withdrawn, or read, opened, dismissed or put off
--   abandoned   a test: sent by the request that asked for it, or not at all
--   expired     too late to be useful
--   suspended   the account is suspended
--   rollout     SIGNAL no longer serves the account (`signal_relay`)
--   withdrawn   notifications, device notifications, or this kind, turned off
-- A security notice (kind 'account') is recorded as read when it is made and
-- ignores the notification settings, but not the rest.
create or replace function public.signal_stop_reason(d public.signal_deliveries, p_mode text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s record;
  e record;
begin
  select x.user_id, x.retired_at into s from public.chronicle_push_subscriptions x where x.id = d.subscription_id;
  if not found or s.retired_at is not null then
    return 'gone';
  end if;
  if s.user_id is distinct from d.user_id then
    return 'reassigned';
  end if;
  select x.kind, x.source, x.category, x.rule_id, x.routine, x.expires_at, x.cancelled_at, x.read_at, x.opened_at, x.dismissed_at, x.snoozed_until
    into e from public.signal_events x where x.id = d.event_id;
  if not found or e.cancelled_at is not null then
    return 'cancelled';
  end if;
  if e.kind = 'test' then
    return 'abandoned';
  end if;
  if d.expires_at <= now() or e.expires_at <= now() then
    return 'expired';
  end if;
  if not exists (select 1 from auth.users u where u.id = d.user_id and (u.banned_until is null or u.banned_until <= now())) then
    return 'suspended';
  end if;
  if not public.signal_in_rollout(d.user_id, p_mode) then
    return 'rollout';
  end if;
  if e.kind <> 'account' and (e.read_at is not null or e.opened_at is not null or e.dismissed_at is not null) then
    return 'cancelled';
  end if;
  if e.routine and e.snoozed_until > now() then
    return 'cancelled';
  end if;
  if not public.signal_consent(d.user_id, e.kind, e.source, e.category, e.rule_id) then
    return 'withdrawn';
  end if;
  return null;
end
$$;

-- Ends a delivery for one of those reasons (or 'exhausted': out of attempts). Returns its event.
create or replace function public.signal_stop_delivery(p_id uuid, p_reason text)
returns uuid
language sql
security definer
set search_path = ''
as $$
  update public.signal_deliveries d
     set status = case p_reason when 'expired' then 'expired' when 'exhausted' then 'failed' else 'cancelled' end,
         failure_class = case p_reason when 'exhausted' then coalesce(d.failure_class, 'unknown') else p_reason end,
         lease_owner = null, lease_until = null, updated_at = now()
   where d.id = p_id
  returning d.event_id;
$$;

-- 4. Settings: who the worker serves ──────────────────────────────────
-- The latest definitions (20261227120000_echo_focus_release.sql), with one more key.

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
    'focus_enabled', false,
    -- Project SIGNAL: which accounts it serves, in the app and on their devices. Off: the earlier notifications for everyone.
    'signal_relay', 'off'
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
  if p_key = 'signal_relay' then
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

-- What the signed-in account may use now (lib/runtime-features.ts): as in
-- 20261227120000_echo_focus_release.sql, plus `signal`: SIGNAL serves it.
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
  live text := public.signal_relay_mode();
  active boolean;
  staff boolean;
  echo_on boolean;
begin
  active := p_user is not null and exists (
    select 1 from auth.users u where u.id = p_user and (u.banned_until is null or u.banned_until <= now()));
  staff := active and exists (select 1 from public.platform_admin_memberships m where m.user_id = p_user);
  echo_on := active and (audience = 'everyone' or (audience = 'staff' and staff));
  return jsonb_build_object(
    'focus', active and coalesce((s ->> 'focus_enabled')::boolean, false),
    'echo', jsonb_build_object(
      'workspace', echo_on,
      'typed', echo_on and coalesce((s ->> 'echo_typed')::boolean, false),
      'voice', echo_on and coalesce((s ->> 'echo_voice')::boolean, false),
      'execution', echo_on and coalesce((s ->> 'echo_execution')::boolean, false)))
    -- Present only when on: an answer without it (older servers too) reads as off.
    || case when active and (live = 'everyone' or (live = 'staff' and staff)) then '{"signal": true}'::jsonb else '{}'::jsonb end;
end
$$;

-- 5. The reminder reader, with the Roadmap's open work ───────────────
-- As 20261217120000_dispatch_activity_completion_date.sql, plus each open
-- activity and milestone dated from two weeks back to four days ahead:
-- ids, kinds, states and dates only. Still nothing anyone wrote.

create or replace function public.chronicle_dispatch_snapshots(p_user_ids uuid[])
returns table (user_id uuid, data jsonb)
language sql
stable
set search_path = ''
as $$
  select s.user_id,
         (s.data - 'files' - 'plans' - 'coach') || jsonb_build_object(
           'journal', public.chronicle_strip_keys(
             s.data -> 'journal',
             array['attachments', 'fileIds', 'reflection', 'highlights', 'wins', 'failures', 'lessons', 'tags']
           ),
           'mistakes', public.chronicle_strip_keys(
             s.data -> 'mistakes',
             array['question', 'userAnswer', 'correctAnswer', 'explanation']
           ),
           'currentAffairs', public.chronicle_strip_keys(
             s.data -> 'currentAffairs',
             array['summary', 'tags']
           ),
           'reflections', public.chronicle_strip_keys(
             s.data -> 'reflections',
             array['content', 'gratitude', 'prompt', 'title', 'tags', 'category', 'pinned', 'important', 'mood', 'fileIds', 'createdAt', 'updatedAt']
           ),
           'reviews', public.chronicle_strip_keys(
             s.data -> 'reviews',
             array['wins', 'struggles', 'lessons', 'nextFocus', 'answers', 'snapshot']
           ),
           'goals', public.chronicle_strip_keys(
             s.data -> 'goals',
             array['notes', 'fileIds', 'progressLog']
           ),
           'lifeLog', public.chronicle_strip_keys(
             s.data -> 'lifeLog',
             array['note', 'fileIds']
           ),
           'habits', public.chronicle_strip_keys(
             s.data -> 'habits',
             '{description}'::text[]
           ),
           -- Each plan's id and work: completed activities, and open activities and milestones near today.
           'plans', coalesce((
             select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'id', p -> 'id',
               'archivedAt', p -> 'archivedAt',
               'items', coalesce((
                 select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                   'id', i -> 'id',
                   'kind', i -> 'kind',
                   'status', i -> 'status',
                   'targetDate', case when i ->> 'status' = 'completed' then null else i -> 'targetDate' end,
                   'completedAt', i -> 'completedAt',
                   'completedOn', i -> 'completedOn',
                   'subjectId', i -> 'subjectId'
                 )))
                 from jsonb_array_elements(
                   case when jsonb_typeof(p -> 'items') = 'array' then p -> 'items' else '[]'::jsonb end
                 ) as i
                 where (i ->> 'kind' = 'activity' and i ->> 'status' = 'completed')
                    or (i ->> 'kind' in ('activity', 'milestone')
                        and i ->> 'status' in ('notStarted', 'inProgress')
                        and not (i ? 'carriedTo')
                        and coalesce(i ->> 'targetDate', '') ~ '^\d{4}-\d{2}-\d{2}$'
                        and i ->> 'targetDate' between to_char(current_date - 15, 'YYYY-MM-DD') and to_char(current_date + 4, 'YYYY-MM-DD'))
               ), '[]'::jsonb)
             )))
             from jsonb_array_elements(
               case when jsonb_typeof(s.data -> 'plans') = 'array' then s.data -> 'plans' else '[]'::jsonb end
             ) as p
             where jsonb_typeof(p) = 'object'
           ), '[]'::jsonb)
         )
    from public.chronicle_state s
   where s.user_id = any (p_user_ids);
$$;

revoke all on function public.chronicle_dispatch_snapshots(uuid[]) from public, anon, authenticated;
grant execute on function public.chronicle_dispatch_snapshots(uuid[]) to service_role;

-- 6. Waking an account when its records change ───────────────────────
-- One small update by primary key per save, and only for accounts that
-- have a device: a change is looked at within ten minutes, so a reminder
-- already waiting for something just done is stopped before it is sent.

-- And whatever the saved notification settings no longer allow, still
-- waiting (queued, or waiting for a retry), is stopped in the same
-- transaction as the save. A push being sent at that moment is left to
-- finish and recorded as it went; it is never retried
-- (signal_finish_deliveries), and the worker checks again, at least once a
-- second, before sending the rest of its batch (signal_recheck_deliveries).
create or replace function public.signal_mark_account_due()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_notify jsonb;
  stopped uuid[];
begin
  update public.signal_accounts
     set next_plan_at = least(next_plan_at, now() + interval '10 minutes'), dirty_at = now(), updated_at = now()
   where user_id = new.user_id
     and (next_plan_at > now() + interval '10 minutes' or lease_until > now());
  -- Most saves have nothing waiting, and read nothing more than this index.
  if exists (select 1 from public.signal_deliveries d where d.user_id = new.user_id and d.status in ('queued', 'retrying')) then
    v_notify := new.data -> 'notify';
    with stop as (
      update public.signal_deliveries d
         set status = 'cancelled', failure_class = 'withdrawn', lease_owner = null, lease_until = null, updated_at = now()
        from public.signal_events e
       where e.id = d.event_id and d.user_id = new.user_id and d.status in ('queued', 'retrying')
         and not public.signal_consent_exempt(e.kind, e.source)
         and not public.signal_consent_in(v_notify, e.category, e.rule_id)
      returning d.event_id
    )
    select array_agg(distinct s.event_id) into stopped from stop s;
    perform public.signal_settle_events(stopped);
  end if;
  return null;
exception when others then
  -- A save never fails for this: what it missed is stopped when the worker next claims.
  return null;
end
$$;

drop trigger if exists signal_chronicle_due on public.chronicle_state;
create trigger signal_chronicle_due after insert or update of data on public.chronicle_state
  for each row execute function public.signal_mark_account_due();

-- The rollout narrowed (Everyone → Staff only → Nobody), or someone left the
-- staff: what is waiting for an account SIGNAL no longer serves is stopped, so
-- widening it again later never sends anything from before. Plans and
-- broadcasts being written at that moment finish first (they hold the same
-- lock, shared) and are stopped too; those that start after see the new
-- setting. A push being sent at this moment is left to finish.
create or replace function public.signal_stop_outside_rollout(p_user uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mode text;
  stopped uuid[];
  n integer;
begin
  perform pg_advisory_xact_lock(hashtext('signal:rollout'));
  v_mode := public.signal_relay_mode();
  with stop as (
    update public.signal_deliveries d
       set status = 'cancelled', failure_class = 'rollout', lease_owner = null, lease_until = null, updated_at = now()
     where (d.status in ('queued', 'retrying') or (d.status = 'processing' and d.lease_until < now()))
       and (p_user is null or d.user_id = p_user)
       and not public.signal_in_rollout(d.user_id, v_mode)
    returning d.event_id
  )
  select array_agg(distinct s.event_id), count(*) into stopped, n from stop s;
  perform public.signal_settle_events(stopped);
  return coalesce(n, 0);
end
$$;

create or replace function public.signal_rollout_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'platform_settings' then
    if (case tg_op when 'DELETE' then old.key else new.key end) = 'signal_relay'
       or (tg_op = 'UPDATE' and old.key = 'signal_relay') then
      perform public.signal_stop_outside_rollout(null);
    end if;
  else
    perform public.signal_stop_outside_rollout(case tg_op when 'DELETE' then old.user_id else new.user_id end);
    if tg_op = 'UPDATE' and old.user_id is distinct from new.user_id then
      perform public.signal_stop_outside_rollout(old.user_id);
    end if;
  end if;
  return null;
end
$$;

drop trigger if exists signal_rollout_setting on public.platform_settings;
create trigger signal_rollout_setting after insert or update or delete on public.platform_settings
  for each row execute function public.signal_rollout_changed();
drop trigger if exists signal_rollout_staff on public.platform_admin_memberships;
create trigger signal_rollout_staff after update or delete on public.platform_admin_memberships
  for each row execute function public.signal_rollout_changed();

-- The account's own open apps hear of new and changed events (live-updates.ts, area 'signal').
-- The team's broadcasts are announced once, on the shared channel, instead of once per account.
drop trigger if exists signal_live_event_insert on public.signal_events;
create trigger signal_live_event_insert after insert on public.signal_events
  for each row when (new.source <> 'admin') execute function public.platform_live_owner('user_id', 'signal');
drop trigger if exists signal_live_event_update on public.signal_events;
create trigger signal_live_event_update after update on public.signal_events
  for each row execute function public.platform_live_owner('user_id', 'signal');
drop trigger if exists signal_live_campaigns on public.signal_campaigns;
-- Row level: a statement trigger would fire for a foreign key's clean-up that touched no row.
create trigger signal_live_campaigns after insert or update or delete on public.signal_campaigns
  for each row execute function public.platform_live_notify('platform-admin-updates', 'signal');

-- 7. The worker ───────────────────────────────────────────────────────

-- Due now (a new device), or sooner than it was.
create or replace function public.signal_touch_account(p_user uuid, p_due timestamptz default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.signal_accounts (user_id, next_plan_at) values (p_user, coalesce(p_due, now()))
  on conflict (user_id) do update
    set next_plan_at = least(public.signal_accounts.next_plan_at, excluded.next_plan_at), updated_at = now();
$$;

-- A device was registered (or registered again). If it belonged to another
-- account before (a shared computer), nothing queued for that account may go
-- to it. A device new to the account gets a line in its history.
create or replace function public.signal_device_registered(p_user uuid, p_subscription uuid, p_new boolean, p_label text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  label text := coalesce(nullif(btrim(left(p_label, 60)), ''), 'this device');
begin
  update public.signal_deliveries d
     set status = 'cancelled', failure_class = 'reassigned', lease_owner = null, lease_until = null, updated_at = now()
   where d.subscription_id = p_subscription and d.user_id <> p_user and d.status in ('queued', 'retrying', 'processing');
  -- Alive again, if the push service had retired it. `verified_at` waits for a test the student says arrived.
  update public.chronicle_push_subscriptions set retired_at = null where id = p_subscription and user_id = p_user;
  perform public.signal_touch_account(p_user, now());
  if p_new then
    insert into public.signal_events (user_id, key, kind, source, category, priority, title, body, action_label, href,
                                      dedupe_key, routine, surfaced_at, read_at, delivery_state, expires_at)
    values (p_user, 'device:' || p_subscription::text, 'account', 'system', 'account', 'normal',
            'Notifications are on for ' || label,
            'Reminders can reach this device even when DoOrDie is closed. You can disconnect it any time in Settings.',
            'Manage devices', '/settings#notifications', 'device:' || p_subscription::text, false, now(), now(), 'none',
            now() + interval '30 days')
    on conflict (user_id, key, round) do nothing;
  end if;
end
$$;

-- Registers one browser's push subscription for an account (/api/push/subscribe),
-- in one statement: whose it was before is read under a row lock, so two
-- registrations at once can't both think the device is new, or miss that it
-- came from another account on a shared computer. The identity is the
-- verified token's, never the request body's.
create or replace function public.signal_register_device(p_user uuid, p_endpoint text, p_p256dh text, p_auth text,
                                                         p_platform text, p_timezone text, p_user_agent text,
                                                         p_installed boolean, p_label text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  prior uuid;
  had boolean;
  sid uuid;
  is_new boolean;
begin
  if p_user is null or coalesce(p_endpoint, '') = '' or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'platform:invalid' using detail = 'That device can''t be registered.';
  end if;
  select s.user_id into prior from public.chronicle_push_subscriptions s where s.endpoint = p_endpoint for update;
  had := found;
  is_new := not had or prior is distinct from p_user;
  insert into public.chronicle_push_subscriptions (user_id, endpoint, key_p256dh, key_auth, platform, timezone, user_agent,
                                                   last_seen_at, failure_count, installed, retired_at)
  values (p_user, p_endpoint, p_p256dh, p_auth, left(p_platform, 400), left(p_timezone, 400), left(p_user_agent, 400),
          now(), 0, p_installed, null)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, key_p256dh = excluded.key_p256dh, key_auth = excluded.key_auth,
        platform = excluded.platform, timezone = excluded.timezone, user_agent = excluded.user_agent,
        last_seen_at = now(), failure_count = 0, installed = excluded.installed, retired_at = null
  returning id into sid;
  perform public.signal_device_registered(p_user, sid, is_new, p_label);
  return jsonb_build_object('id', sid, 'new', is_new);
end
$$;

-- The accounts due for planning, leased to one worker. The audience is the
-- narrower of what the worker read when it started and the setting now.
create or replace function public.signal_claim_accounts(p_owner text, p_limit integer, p_lease_seconds integer, p_audience text)
returns setof uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mode text := public.signal_relay_mode();
  v_audience text;
begin
  if p_audience is null or p_audience not in ('staff', 'everyone') or coalesce(p_owner, '') = '' then
    return;
  end if;
  v_audience := case when v_mode = 'off' then null when v_mode = 'staff' or p_audience = 'staff' then 'staff' else 'everyone' end;
  if v_audience is null then
    return;
  end if;
  return query
  with due as (
    select a.user_id
      from public.signal_accounts a
     where a.next_plan_at <= now()
       and (a.lease_until is null or a.lease_until < now())
       and (v_audience = 'everyone'
            or exists (select 1 from public.platform_admin_memberships m where m.user_id = a.user_id))
       -- A suspended account waits, due, until it is restored.
       and exists (select 1 from auth.users u where u.id = a.user_id and (u.banned_until is null or u.banned_until <= now()))
     order by a.next_plan_at
     limit greatest(1, least(coalesce(p_limit, 50), 500))
     for update skip locked
  )
  update public.signal_accounts a
     set lease_owner = p_owner,
         lease_until = now() + make_interval(secs => greatest(10, least(coalesce(p_lease_seconds, 120), 600))),
         claimed_at = now(),
         updated_at = now()
    from due
   where a.user_id = due.user_id
  returning a.user_id;
end
$$;

-- What planning an account needs besides its records: its devices, what it
-- has been sent or shown this past week, the earlier dispatcher's log, Focus,
-- and whether the app is on screen somewhere right now.
create or replace function public.signal_plan_context(p_users uuid[])
returns table (user_id uuid, devices jsonb, events jsonb, legacy jsonb, focus_until timestamptz, present boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id,
         coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'platform', s.platform, 'timezone', s.timezone) order by s.created_at)
                     from public.chronicle_push_subscriptions s
                    where s.user_id = u.id and s.retired_at is null), '[]'::jsonb),
         coalesce((select jsonb_agg(to_jsonb(x)) from (
                     select e.key, e.round, e.dedupe_key, e.group_key, e.window_id, e.local_day, e.routine, e.channel, e.delivery_state,
                            e.created_at, e.surfaced_at, e.opened_at, e.read_at, e.dismissed_at, e.snoozed_until, e.cancelled_at
                       from public.signal_events e
                      where e.user_id = u.id and e.kind = 'reminder' and e.created_at > now() - interval '8 days'
                      order by e.created_at desc
                      limit 150) x), '[]'::jsonb),
         (select l.log from public.chronicle_push_log l where l.user_id = u.id),
         (select a.focus_until from public.signal_accounts a where a.user_id = u.id),
         coalesce((select p.left_at is null and p.active_at > now() - interval '150 seconds'
                     from public.platform_last_active p where p.user_id = u.id), false)
    from unnest(p_users) as u(id);
$$;

-- Writes one claimed account's plan: its events, a delivery per device for
-- each event to push, the cancellations, and when to look again. Only the
-- worker holding the account's lease can, and a key already planned is left
-- as it is: a second worker, or a replayed call, creates nothing twice.
create or replace function public.signal_plan_commit(p_owner text, p_plans jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan jsonb;
  ev jsonb;
  uid uuid;
  eid uuid;
  acct record;
  nxt timestamptz;
  added integer;
  pushed_groups text[];
  skipped_groups text[];
  stopped_ids uuid[];
  v_mode text;
  n_commit integer := 0;
  n_skipped integer := 0;
  n_events integer := 0;
  n_deliveries integer := 0;
begin
  if jsonb_typeof(p_plans) <> 'array' then
    raise exception 'platform:invalid' using detail = 'Expected a list of plans.';
  end if;
  -- A change to the rollout waits for this to finish, then stops what it wrote
  -- (signal_stop_outside_rollout); read after the lock, the setting is current.
  perform pg_advisory_xact_lock_shared(hashtext('signal:rollout'));
  v_mode := public.signal_relay_mode();
  for plan in select value from jsonb_array_elements(p_plans) loop
    begin
      uid := (plan ->> 'user')::uuid;
    exception when others then
      continue;
    end;
    select * into acct from public.signal_accounts a
     where a.user_id = uid and a.lease_owner = p_owner and a.lease_until > now()
       for update;
    if not found then
      continue;
    end if;
    -- Out of the rollout, or suspended, since it was read: nothing is written.
    if not public.signal_in_rollout(uid, v_mode)
       or not exists (select 1 from auth.users u where u.id = uid and (u.banned_until is null or u.banned_until <= now())) then
      update public.signal_accounts
         set lease_owner = null, lease_until = null, next_plan_at = greatest(next_plan_at, now() + interval '10 minutes'),
             last_result = 'Not served now.', updated_at = now()
       where user_id = uid;
      n_skipped := n_skipped + 1;
      continue;
    end if;

    if jsonb_typeof(plan -> 'cancel') = 'array' and jsonb_array_length(plan -> 'cancel') > 0 then
      with keys as (
        select value as k from jsonb_array_elements_text(plan -> 'cancel') limit 50
      ), stopped as (
        update public.signal_events e
           set cancelled_at = now()
         where e.user_id = uid and e.key in (select k from keys) and e.routine
           and e.surfaced_at is null and e.cancelled_at is null
        returning e.id
      ), halted as (
        update public.signal_deliveries d
           set status = 'cancelled', failure_class = 'cancelled', lease_owner = null, lease_until = null, updated_at = now()
         where d.event_id in (select id from stopped) and d.status in ('queued', 'retrying')
        returning d.id
      )
      select coalesce(array_agg(s.id), array[]::uuid[]) into stopped_ids from stopped s;
      -- A stopped lead leaves the rest of its group free to be planned again.
      foreach eid in array stopped_ids loop
        perform public.signal_settle_event(eid);
      end loop;
    end if;

    pushed_groups := array[]::text[];
    skipped_groups := array[]::text[];
    for ev in select value from jsonb_array_elements(coalesce(plan -> 'events', '[]'::jsonb)) limit 20 loop
      eid := null;
      -- Shown in the open app while this was being worked out: the push isn't needed (nor its group's).
      if ev ->> 'group_key' = any (skipped_groups)
         or exists (select 1 from public.signal_events x
                     where x.user_id = uid and x.key = ev ->> 'key' and x.surfaced_at >= coalesce(acct.claimed_at, now())) then
        if ev ->> 'group_key' is not null then
          skipped_groups := array_append(skipped_groups, ev ->> 'group_key');
        end if;
        continue;
      end if;
      begin
        insert into public.signal_events (user_id, key, round, kind, source, category, priority, rule_id, title, body, action_label, href,
                                          push_title, push_body, dedupe_key, group_key, window_id, local_day, routine, expires_at, payload)
        values (uid, ev ->> 'key', coalesce((ev ->> 'round')::smallint, 1), 'reminder', 'rules', ev ->> 'category', ev ->> 'priority', ev ->> 'rule_id',
                left(ev ->> 'title', 160), left(coalesce(ev ->> 'body', ''), 400), left(ev ->> 'action_label', 40),
                public.signal_safe_href(ev ->> 'href'), left(ev ->> 'push_title', 160), left(ev ->> 'push_body', 400),
                ev ->> 'dedupe_key', ev ->> 'group_key', ev ->> 'window_id', (ev ->> 'local_day')::date,
                coalesce((ev ->> 'routine')::boolean, true), coalesce((ev ->> 'expires_at')::timestamptz, now() + interval '3 hours'),
                case when jsonb_typeof(ev -> 'payload') = 'object' then ev -> 'payload' else '{}'::jsonb end)
        on conflict (user_id, key, round) do nothing
        returning id into eid;
      exception when check_violation or invalid_text_representation or invalid_datetime_format or datetime_field_overflow
                  or not_null_violation or numeric_value_out_of_range then
        -- One malformed event is skipped; the rest of the plan still lands.
        eid := null;
      end;
      if eid is null then
        continue;
      end if;
      n_events := n_events + 1;
      if coalesce((ev ->> 'push')::boolean, false) then
        insert into public.signal_deliveries (event_id, user_id, subscription_id, expires_at, priority)
        select eid, uid, s.id, coalesce((ev ->> 'expires_at')::timestamptz, now() + interval '3 hours'),
               case ev ->> 'priority' when 'critical' then 0 when 'high' then 1 else 2 end
          from public.chronicle_push_subscriptions s
         where s.user_id = uid and s.retired_at is null
        on conflict (event_id, subscription_id) do nothing;
        get diagnostics added = row_count;
        n_deliveries := n_deliveries + added;
        if added > 0 then
          update public.signal_events x set delivery_state = 'pending' where x.id = eid;
          if ev ->> 'group_key' is not null then
            pushed_groups := array_append(pushed_groups, ev ->> 'group_key');
          end if;
        end if;
      end if;
    end loop;
    -- The rest of a pushed group shares its lead's state, in whatever order the events came.
    if cardinality(pushed_groups) > 0 then
      update public.signal_events x set delivery_state = 'pending'
       where x.user_id = uid and x.group_key = any (pushed_groups) and x.delivery_state = 'none';
    end if;

    nxt := coalesce((plan ->> 'next')::timestamptz, now() + interval '1 hour');
    -- Records that changed while this was being worked out are looked at again soon.
    if acct.dirty_at is not null and acct.claimed_at is not null and acct.dirty_at > acct.claimed_at then
      nxt := least(nxt, now() + interval '10 minutes');
    end if;
    update public.signal_accounts
       set next_plan_at = greatest(nxt, now() + interval '1 minute'),
           lease_owner = null, lease_until = null, last_planned_at = now(),
           last_result = left(plan ->> 'result', 120), plan_failures = 0, updated_at = now()
     where user_id = uid;
    n_commit := n_commit + 1;
  end loop;
  return jsonb_build_object('committed', n_commit, 'events', n_events, 'deliveries', n_deliveries, 'skipped', n_skipped);
end
$$;

create or replace function public.signal_release_accounts(p_owner text, p_users uuid[], p_next timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.signal_accounts
     set lease_owner = null, lease_until = null, plan_failures = plan_failures + 1,
         next_plan_at = greatest(coalesce(p_next, now() + interval '5 minutes'), now() + interval '1 minute'), updated_at = now()
   where user_id = any (p_users) and lease_owner = p_owner;
$$;

-- Claims the deliveries that are due, oldest first within each priority,
-- with a fresh acknowledgement token each (only its hash is kept). Every
-- candidate is checked as it is locked, a lease that ran out (a worker that
-- stopped mid-send) as much as one never tried: whatever may no longer be
-- sent (signal_stop_reason), or is out of attempts, is stopped instead, and
-- the claim looks further down the queue for the rest. The rollout is read
-- once, here.
create or replace function public.signal_claim_deliveries(p_owner text, p_limit integer, p_lease_seconds integer)
returns table (delivery_id uuid, event_id uuid, user_id uuid, subscription_id uuid, endpoint text, key_p256dh text, key_auth text,
               platform text, attempts integer, expires_at timestamptz, ack_token text, event jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim integer := greatest(1, least(coalesce(p_limit, 100), 500));
  v_mode text := public.signal_relay_mode();
  d public.signal_deliveries%rowtype;
  why text;
  taken uuid[] := array[]::uuid[];
  stopped uuid[] := array[]::uuid[];
  want integer;
  seen integer;
  passes integer := 0;
begin
  if coalesce(p_owner, '') = '' then
    return;
  end if;
  loop
    passes := passes + 1;
    want := (lim - cardinality(taken)) * 2 + 20;
    seen := 0;
    for d in
      select * from public.signal_deliveries x
       where ((x.status in ('queued', 'retrying') and x.next_attempt_at <= now())
              or (x.status = 'processing' and x.lease_until < now()))
         and x.id <> all (taken)
       order by x.priority, x.next_attempt_at
       limit want
       for update skip locked
    loop
      seen := seen + 1;
      why := case when d.attempts >= 6 then 'exhausted' else public.signal_stop_reason(d, v_mode) end;
      if why is null then
        taken := array_append(taken, d.id);
        exit when cardinality(taken) >= lim;
      else
        perform public.signal_stop_delivery(d.id, why);
        stopped := array_append(stopped, d.event_id);
      end if;
    end loop;
    -- Another pass only when this one was filled by what it stopped.
    exit when cardinality(taken) >= lim or seen < want or passes >= 4;
  end loop;
  perform public.signal_settle_events(stopped);
  if cardinality(taken) = 0 then
    return;
  end if;

  return query
  with tokens as materialized (
    select t.id, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') as token
      from unnest(taken) as t(id)
  ), claimed as (
    update public.signal_deliveries x
       set status = 'processing',
           lease_owner = p_owner,
           lease_until = now() + make_interval(secs => greatest(15, least(coalesce(p_lease_seconds, 120), 600))),
           attempts = x.attempts + 1,
           ack_hash = encode(sha256(convert_to(t.token, 'UTF8')), 'hex'),
           updated_at = now()
      from tokens t
     where x.id = t.id
    returning x.id, x.event_id, x.user_id, x.subscription_id, x.attempts, x.expires_at, t.token
  )
  select c.id, c.event_id, c.user_id, c.subscription_id, s.endpoint, s.key_p256dh, s.key_auth, s.platform,
         c.attempts, c.expires_at, c.token,
         jsonb_build_object(
           'key', e.key, 'kind', e.kind, 'category', e.category, 'priority', e.priority,
           'title', coalesce(e.push_title, e.title), 'body', coalesce(e.push_body, e.body),
           'href', e.href, 'tag', coalesce(e.group_key, e.dedupe_key), 'ruleId', e.rule_id, 'payload', e.payload)
    from claimed c
    join public.chronicle_push_subscriptions s on s.id = c.subscription_id and s.user_id = c.user_id
    join public.signal_events e on e.id = c.event_id;
end
$$;

-- While a batch is being sent, the worker asks again about the deliveries
-- it holds and hasn't sent yet: those that may no longer be sent (the
-- student turned notifications off a moment ago, read it on another device,
-- or the rollout changed) are stopped here and never handed to the push
-- service. Only the worker holding the lease can.
create or replace function public.signal_recheck_deliveries(p_owner text, p_ids uuid[])
returns table (delivery_id uuid, reason text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mode text := public.signal_relay_mode();
  d public.signal_deliveries%rowtype;
  why text;
  stopped uuid[] := array[]::uuid[];
begin
  if coalesce(p_owner, '') = '' or p_ids is null or cardinality(p_ids) = 0 then
    return;
  end if;
  for d in
    select * from public.signal_deliveries x
     where x.id = any (p_ids[1:500]) and x.lease_owner = p_owner and x.status = 'processing'
     for update
  loop
    why := public.signal_stop_reason(d, v_mode);
    if why is not null then
      perform public.signal_stop_delivery(d.id, why);
      stopped := array_append(stopped, d.event_id);
      delivery_id := d.id;
      reason := why;
      return next;
    end if;
  end loop;
  perform public.signal_settle_events(stopped);
end
$$;

-- Records what each send did. Only the worker holding a delivery's lease can.
-- A failure that would be retried is stopped instead when the delivery may
-- no longer be sent, so turning notifications off ends retries too.
create or replace function public.signal_finish_deliveries(p_owner text, p_results jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  did uuid;
  d public.signal_deliveries%rowtype;
  outcome text;
  cls text;
  code integer;
  err text;
  why text;
  retry_at timestamptz;
  v_mode text := public.signal_relay_mode();
  done integer := 0;
begin
  if jsonb_typeof(p_results) <> 'array' then
    return 0;
  end if;
  for r in select value from jsonb_array_elements(p_results) loop
    begin
      did := (r ->> 'id')::uuid;
    exception when others then
      continue;
    end;
    select * into d from public.signal_deliveries x where x.id = did and x.lease_owner = p_owner and x.status = 'processing' for update;
    if not found then
      continue;
    end if;
    outcome := r ->> 'outcome';
    cls := case when r ->> 'class' in ('gone', 'rate_limited', 'server', 'network', 'auth', 'payload', 'unknown', 'expired', 'cancelled', 'duplicate', 'reassigned',
                                       'suspended', 'rollout', 'withdrawn', 'abandoned')
                then r ->> 'class' end;
    code := case when (r ->> 'status') ~ '^\d{1,3}$' then (r ->> 'status')::integer end;
    err := left(r ->> 'error', 200);
    why := case when outcome = 'retry' then public.signal_stop_reason(d, v_mode) end;

    if why is not null then
      -- It failed, and may no longer be sent: stopped, not retried. The device's failure still counts.
      update public.signal_deliveries
         set last_status = code, last_error = err, updated_at = now()
       where id = did;
      perform public.signal_stop_delivery(did, why);
      update public.chronicle_push_subscriptions
         set last_failure_at = now(), last_failure_class = coalesce(cls, 'unknown'), failure_count = failure_count + 1
       where id = d.subscription_id;
    elsif outcome = 'accepted' then
      update public.signal_deliveries
         set status = 'accepted', accepted_at = now(), last_status = code, failure_class = null, last_error = null,
             lease_owner = null, lease_until = null, updated_at = now()
       where id = did;
      update public.chronicle_push_subscriptions set last_success_at = now(), failure_count = 0 where id = d.subscription_id;
    elsif outcome = 'retry' then
      retry_at := coalesce((r ->> 'retryAt')::timestamptz, now() + interval '1 minute');
      update public.signal_deliveries
         set status = 'retrying', next_attempt_at = least(greatest(retry_at, now() + interval '5 seconds'), d.expires_at),
             failure_class = coalesce(cls, 'unknown'), last_status = code, last_error = err,
             lease_owner = null, lease_until = null, updated_at = now()
       where id = did;
      update public.chronicle_push_subscriptions
         set last_failure_at = now(), last_failure_class = coalesce(cls, 'unknown'), failure_count = failure_count + 1
       where id = d.subscription_id;
    elsif outcome = 'gone' then
      update public.signal_deliveries
         set status = 'failed', failure_class = 'gone', last_status = code, last_error = err,
             lease_owner = null, lease_until = null, updated_at = now()
       where id = did;
      -- The push service retired it: nothing more goes to it.
      update public.chronicle_push_subscriptions
         set retired_at = coalesce(retired_at, now()), last_failure_at = now(), last_failure_class = 'gone', failure_count = failure_count + 1
       where id = d.subscription_id;
      update public.signal_deliveries
         set status = 'cancelled', failure_class = 'gone', updated_at = now()
       where subscription_id = d.subscription_id and status in ('queued', 'retrying');
    else
      update public.signal_deliveries
         set status = case outcome when 'expired' then 'expired' when 'cancelled' then 'cancelled' else 'failed' end,
             failure_class = coalesce(cls, case outcome when 'expired' then 'expired' when 'cancelled' then 'cancelled' else 'unknown' end),
             last_status = code, last_error = err, lease_owner = null, lease_until = null, updated_at = now()
       where id = did;
      if outcome = 'failed' then
        update public.chronicle_push_subscriptions
           set last_failure_at = now(), last_failure_class = coalesce(cls, 'unknown'), failure_count = failure_count + 1
         where id = d.subscription_id;
      end if;
    end if;
    perform public.signal_settle_event(d.event_id);
    done := done + 1;
  end loop;
  return done;
end
$$;

-- A service worker reporting a notification shown, opened or swiped away,
-- with the token that came in that push. Opening one counts as reading it,
-- on every device, and stops what is still on its way to the others.
create or replace function public.signal_ack(p_hash text, p_kind text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  d record;
  v_key text;
  v_group text;
begin
  if p_hash !~ '^[a-f0-9]{64}$' or p_kind not in ('displayed', 'opened', 'dismissed', 'later') then
    return 'invalid';
  end if;
  select x.id, x.event_id, x.user_id into d from public.signal_deliveries x
   where x.ack_hash = p_hash and x.created_at > now() - interval '7 days';
  if not found then
    return 'unknown';
  end if;
  if p_kind = 'displayed' then
    update public.signal_deliveries set displayed_at = coalesce(displayed_at, now()), updated_at = now() where id = d.id;
  elsif p_kind = 'dismissed' then
    update public.signal_deliveries set dismissed_at = coalesce(dismissed_at, now()), displayed_at = coalesce(displayed_at, now()), updated_at = now() where id = d.id;
  elsif p_kind = 'later' then
    -- "Later" on the notification: put off for an hour, and it may come back once (lib/signal/policy.ts).
    update public.signal_deliveries set dismissed_at = coalesce(dismissed_at, now()), displayed_at = coalesce(displayed_at, now()), updated_at = now() where id = d.id;
    select e.key, e.group_key into v_key, v_group from public.signal_events e where e.id = d.event_id;
    update public.signal_events e
       set snoozed_until = greatest(coalesce(e.snoozed_until, now()), now() + interval '1 hour')
     where e.user_id = d.user_id and e.routine and e.read_at is null
       and (e.id = d.event_id or e.key = v_key or (v_group is not null and e.group_key = v_group));
    update public.signal_deliveries x
       set status = 'cancelled', failure_class = 'cancelled', updated_at = now()
      from public.signal_events e
     where e.id = x.event_id and e.user_id = d.user_id and x.status in ('queued', 'retrying')
       and (e.id = d.event_id or e.key = v_key or (v_group is not null and e.group_key = v_group));
  else
    update public.signal_deliveries set opened_at = coalesce(opened_at, now()), displayed_at = coalesce(displayed_at, now()), updated_at = now() where id = d.id;
    select e.key, e.group_key into v_key, v_group from public.signal_events e where e.id = d.event_id;
    -- Read everywhere: this notice in every round, and whatever went out with it.
    update public.signal_events e
       set opened_at = case when e.id = d.event_id then coalesce(e.opened_at, now()) else e.opened_at end,
           read_at = coalesce(e.read_at, now()),
           surfaced_at = case when e.id = d.event_id then coalesce(e.surfaced_at, now()) else e.surfaced_at end
     where e.user_id = d.user_id
       and (e.id = d.event_id or e.key = v_key or (v_group is not null and e.group_key = v_group));
    update public.signal_deliveries x
       set status = 'cancelled', failure_class = 'cancelled', updated_at = now()
      from public.signal_events e
     where e.id = x.event_id and e.user_id = d.user_id and x.status in ('queued', 'retrying')
       and (e.id = d.event_id or e.key = v_key or (v_group is not null and e.group_key = v_group));
  end if;
  return 'ok';
end
$$;

create or replace function public.signal_record_run(p_source text, p_result jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.signal_heartbeats (source, last_run_at, runs, last_result)
  values (case when p_source ~ '^[a-z][a-z0-9_-]{0,30}$' then p_source else 'unknown' end, now(), 1,
          case when jsonb_typeof(p_result) = 'object' then p_result else '{}'::jsonb end)
  on conflict (source) do update
    set last_run_at = now(), runs = public.signal_heartbeats.runs + 1, last_result = excluded.last_result;
$$;

-- True for one caller in `p_minutes`: the earlier dispatcher's pass runs at
-- most that often, however many schedulers call, and never twice at once.
create or replace function public.signal_try_slot(p_name text, p_minutes integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  got boolean;
begin
  with up as (
    insert into public.signal_heartbeats as h (source, last_run_at, runs)
    values (p_name, now(), 1)
    on conflict (source) do update
      set last_run_at = now(), runs = h.runs + 1
      where h.last_run_at < now() - make_interval(mins => greatest(1, least(coalesce(p_minutes, 14), 1440)))
    returning 1
  )
  select exists (select 1 from up) into got;
  return got;
end
$$;

-- Bounded clean-up, at most once an hour (the worker asks for the slot first).
create or replace function public.signal_cleanup()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  n_deliveries integer;
  n_events integer;
  n_devices integer;
  n_actions integer;
begin
  delete from public.signal_deliveries where id in (
    select id from public.signal_deliveries where created_at < now() - interval '30 days' limit 5000);
  get diagnostics n_deliveries = row_count;
  delete from public.signal_events where id in (
    select id from public.signal_events where created_at < now() - interval '60 days' limit 5000);
  get diagnostics n_events = row_count;
  delete from public.chronicle_push_subscriptions where id in (
    select id from public.chronicle_push_subscriptions where retired_at < now() - interval '30 days' limit 1000);
  get diagnostics n_devices = row_count;
  delete from public.chronicle_sleep_push_actions where expires_at < now();
  get diagnostics n_actions = row_count;
  return jsonb_build_object('deliveries', n_deliveries, 'events', n_events, 'devices', n_devices, 'bedtimeActions', n_actions);
end
$$;

-- A test notification: its event, a delivery for this device (or every
-- device), claimed at once for the request that asked. At most four in ten
-- minutes and twenty a day for one account. Never counted in the day's budget.
create or replace function public.signal_test_begin(p_user uuid, p_endpoint_hash text, p_owner text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent integer;
  daily integer;
  eid uuid;
  ekey text := 'test:' || replace(gen_random_uuid()::text, '-', '');
  claimed jsonb;
begin
  if coalesce(p_owner, '') = '' then
    raise exception 'platform:invalid' using detail = 'No worker.';
  end if;
  if p_endpoint_hash is not null and p_endpoint_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'platform:invalid' using detail = 'That device isn''t recognised.';
  end if;
  select count(*) filter (where created_at > now() - interval '10 minutes'), count(*)
    into recent, daily
    from public.signal_events where user_id = p_user and kind = 'test' and created_at > now() - interval '1 day';
  if recent >= 4 or daily >= 20 then
    return jsonb_build_object('limited', true, 'deliveries', '[]'::jsonb);
  end if;
  insert into public.signal_events (user_id, key, kind, source, category, priority, title, body, action_label, href,
                                    push_title, push_body, dedupe_key, routine, expires_at)
  values (p_user, ekey, 'test', 'test', 'test', 'high', 'Test notification', 'Your device is connected to DoOrDie.', 'Open', '/settings',
          'Test notification', 'Your device is connected to DoOrDie.', 'chronicle-test', false, now() + interval '10 minutes')
  returning id into eid;

  with targets as materialized (
    select s.id as sid, s.endpoint, s.key_p256dh, s.key_auth, s.platform,
           replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') as token
      from public.chronicle_push_subscriptions s
     where s.user_id = p_user and s.retired_at is null
       and (p_endpoint_hash is null or encode(sha256(convert_to(s.endpoint, 'UTF8')), 'hex') = p_endpoint_hash)
     order by s.created_at desc
     limit 10
  ), added as (
    insert into public.signal_deliveries (event_id, user_id, subscription_id, expires_at, priority, status, attempts, lease_owner, lease_until, ack_hash)
    select eid, p_user, t.sid, now() + interval '10 minutes', 0, 'processing', 1, p_owner, now() + interval '2 minutes',
           encode(sha256(convert_to(t.token, 'UTF8')), 'hex')
      from targets t
    returning id, subscription_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'delivery_id', a.id, 'event_id', eid, 'user_id', p_user, 'subscription_id', t.sid, 'endpoint', t.endpoint,
           'key_p256dh', t.key_p256dh, 'key_auth', t.key_auth, 'platform', t.platform, 'attempts', 1,
           'expires_at', now() + interval '10 minutes', 'ack_token', t.token,
           'event', jsonb_build_object('key', ekey, 'kind', 'test', 'category', 'test', 'priority', 'high',
                                       'title', 'Test notification', 'body', 'Your device is connected to DoOrDie.',
                                       'href', '/settings', 'tag', 'chronicle-test', 'ruleId', null, 'payload', '{}'::jsonb))), '[]'::jsonb)
    into claimed
    from added a join targets t on t.sid = a.subscription_id;

  if jsonb_array_length(claimed) = 0 then
    delete from public.signal_events where id = eid;
  end if;
  return jsonb_build_object('limited', false, 'key', ekey, 'deliveries', claimed);
end
$$;

-- 8. What a signed-in student can ask ───────────────────────────────

-- Their own recent events, newest first, for the notification centre.
create or replace function public.signal_my_feed(p_limit integer default 60, p_before timestamptz default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  lim integer := greatest(1, least(coalesce(p_limit, 60), 100));
  items jsonb;
begin
  if uid is null then
    raise exception 'platform:unauthorized' using detail = 'Sign in first.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'key', x.key, 'round', x.round, 'kind', x.kind, 'source', x.source, 'category', x.category, 'priority', x.priority,
           'ruleId', x.rule_id, 'title', x.title, 'body', x.body, 'actionLabel', x.action_label, 'href', x.href,
           'dedupeKey', x.dedupe_key, 'groupKey', x.group_key, 'windowId', x.window_id, 'localDay', x.local_day,
           'routine', x.routine, 'channel', x.channel, 'deliveryState', x.delivery_state, 'campaignId', x.campaign_id,
           'createdAt', x.created_at, 'surfacedAt', x.surfaced_at, 'readAt', x.read_at, 'openedAt', x.opened_at,
           'dismissedAt', x.dismissed_at, 'snoozedUntil', x.snoozed_until, 'expiresAt', x.expires_at,
           'confirmedAt', x.confirmed_at)
         order by x.ts desc), '[]'::jsonb)
    into items
    from (
      select e.*, coalesce(e.surfaced_at, e.created_at) as ts
        from public.signal_events e
       where e.user_id = uid
         and e.kind <> 'test'
         and (e.cancelled_at is null or e.surfaced_at is not null)
         and e.created_at > now() - interval '60 days'
         and (p_before is null or coalesce(e.surfaced_at, e.created_at) < p_before)
       order by coalesce(e.surfaced_at, e.created_at) desc
       limit lim
    ) x;
  return jsonb_build_object('now', now(), 'items', items, 'more', jsonb_array_length(items) = lim);
end
$$;

-- Read, opened, dismissed, snoozed or confirmed, on every device. Pushes
-- still waiting for an everyday reminder are stopped: the student has it.
create or replace function public.signal_mark(p_keys text[], p_action text, p_until timestamptz default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  n integer;
begin
  if uid is null then
    raise exception 'platform:unauthorized' using detail = 'Sign in first.';
  end if;
  if p_action not in ('read', 'opened', 'dismissed', 'snooze', 'unsnooze', 'confirmed') then
    raise exception 'platform:invalid' using detail = 'Unknown action.';
  end if;
  if p_keys is null or cardinality(p_keys) = 0 then
    return 0;
  end if;
  if cardinality(p_keys) > 100 then
    raise exception 'platform:invalid' using detail = 'Too many at once.';
  end if;
  update public.signal_events e
     set read_at = case when p_action in ('read', 'opened', 'dismissed') then coalesce(e.read_at, now()) else e.read_at end,
         opened_at = case when p_action = 'opened' then coalesce(e.opened_at, now()) else e.opened_at end,
         dismissed_at = case when p_action = 'dismissed' then coalesce(e.dismissed_at, now()) else e.dismissed_at end,
         snoozed_until = case
           when p_action = 'snooze' then least(greatest(coalesce(p_until, now() + interval '1 hour'), now() + interval '5 minutes'), now() + interval '7 days')
           when p_action = 'unsnooze' then null
           else e.snoozed_until end,
         confirmed_at = case when p_action = 'confirmed' then coalesce(e.confirmed_at, now()) else e.confirmed_at end
   where e.user_id = uid and e.key = any (p_keys);
  get diagnostics n = row_count;
  -- "Yes, it arrived" after a test: the devices it reached are known to work.
  if p_action = 'confirmed' then
    update public.chronicle_push_subscriptions s
       set verified_at = now()
      from public.signal_deliveries d
      join public.signal_events e on e.id = d.event_id
     where d.subscription_id = s.id and s.user_id = uid and e.user_id = uid and e.kind = 'test'
       and e.key = any (p_keys) and d.status = 'accepted';
  end if;
  -- Read anywhere: a reminder's waiting pushes, and the team's, aren't needed. Put off: a reminder's.
  if p_action in ('read', 'opened', 'dismissed', 'snooze') then
    update public.signal_deliveries d
       set status = 'cancelled', failure_class = 'cancelled', updated_at = now()
      from public.signal_events e
     where e.id = d.event_id and e.user_id = uid and e.key = any (p_keys)
       and (e.routine or (p_action <> 'snooze' and e.kind = 'announcement'))
       and d.status in ('queued', 'retrying');
  end if;
  return n;
end
$$;

-- What the open app showed (a banner, or a notification from the page),
-- so the other devices and the server count it too. Twenty at a time, sixty
-- a day; everything checked as it would be from the server.
create or replace function public.signal_record_surfaced(p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  it jsonb;
  n integer := 0;
  today_count integer;
  k text;
  r smallint;
  ch text;
  updated integer;
begin
  if uid is null then
    raise exception 'platform:unauthorized' using detail = 'Sign in first.';
  end if;
  if jsonb_typeof(p_items) <> 'array' then
    return 0;
  end if;
  select count(*) into today_count from public.signal_events
   where user_id = uid and channel in ('banner', 'page') and created_at > now() - interval '1 day';
  for it in select value from jsonb_array_elements(p_items) limit 20 loop
    exit when today_count + n >= 60;
    k := it ->> 'key';
    r := case when coalesce(it ->> 'round', '1') ~ '^[1-3]$' then coalesce(it ->> 'round', '1')::smallint else 1 end;
    ch := case when it ->> 'channel' in ('banner', 'page') then it ->> 'channel' else 'banner' end;
    if k is null or k !~ '^[A-Za-z0-9][A-Za-z0-9:._@+#/-]{0,199}$' then
      continue;
    end if;
    update public.signal_events e
       set surfaced_at = coalesce(e.surfaced_at, now()), channel = coalesce(e.channel, ch)
     where e.user_id = uid and e.key = k and e.round = r;
    get diagnostics updated = row_count;
    if updated > 0 then
      -- Seen in the app: its push, if one is still on the way, isn't needed.
      update public.signal_deliveries d
         set status = 'cancelled', failure_class = 'cancelled', updated_at = now()
        from public.signal_events e
       where e.id = d.event_id and e.user_id = uid and e.key = k and e.routine and d.status in ('queued', 'retrying');
      n := n + 1;
      continue;
    end if;
    -- The team's notifications, tests and device notices are only ever marked from here, never made.
    if k ~ '^(campaign|campaign-test|device|test):' then
      continue;
    end if;
    begin
      insert into public.signal_events (user_id, key, round, kind, source, category, priority, rule_id, title, body, action_label, href,
                                        dedupe_key, group_key, window_id, local_day, routine, channel, surfaced_at, expires_at)
      values (uid, k, r,
              case when it ->> 'kind' in ('reminder', 'acknowledgement', 'timer') then it ->> 'kind' else 'reminder' end,
              case when it ->> 'source' = 'focus' then 'focus' else 'rules' end,
              coalesce(it ->> 'category', 'journal'),
              case when it ->> 'priority' in ('critical', 'high', 'normal', 'low') then it ->> 'priority' else 'normal' end,
              it ->> 'ruleId',
              left(coalesce(nullif(it ->> 'title', ''), 'Reminder'), 160),
              left(coalesce(it ->> 'body', ''), 400),
              left(it ->> 'actionLabel', 40),
              public.signal_safe_href(it ->> 'href'),
              left(coalesce(nullif(it ->> 'dedupeKey', ''), k), 200),
              left(it ->> 'groupKey', 260),
              case when it ->> 'windowId' in ('morning', 'late-morning', 'midday', 'afternoon', 'evening', 'late-evening', 'night') then it ->> 'windowId' end,
              case when coalesce(it ->> 'localDay', '') ~ '^\d{4}-\d{2}-\d{2}$' then (it ->> 'localDay')::date end,
              coalesce((it ->> 'routine')::boolean, true),
              ch, now(), now() + interval '2 days')
      on conflict (user_id, key, round) do nothing;
      n := n + 1;
    exception when check_violation or invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
      continue;
    end;
  end loop;
  return n;
end
$$;

-- A Focus session running on one of the account's devices: everyday reminders wait for it.
create or replace function public.signal_set_focus(p_until timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.signal_accounts
     set focus_until = case when p_until is null or p_until <= now() then null else least(p_until, now() + interval '4 hours') end,
         next_plan_at = case when p_until is null or p_until <= now() then least(next_plan_at, now() + interval '2 minutes') else next_plan_at end,
         updated_at = now()
   where user_id = auth.uid();
$$;

-- The account's own devices: what kind, when connected, and how the last delivery went. Never a key.
create or replace function public.signal_my_devices()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v_out jsonb;
begin
  if uid is null then
    raise exception 'platform:unauthorized' using detail = 'Sign in first.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'platform', s.platform, 'installed', s.installed, 'createdAt', s.created_at,
           'lastSeenAt', s.last_seen_at, 'verifiedAt', s.verified_at, 'lastSuccessAt', s.last_success_at,
           'lastFailureAt', s.last_failure_at, 'lastFailureClass', s.last_failure_class, 'failures', s.failure_count,
           'retiredAt', s.retired_at, 'endpointHash', encode(sha256(convert_to(s.endpoint, 'UTF8')), 'hex'),
           'lastDelivery', (select jsonb_build_object('status', d.status, 'at', coalesce(d.accepted_at, d.updated_at), 'class', d.failure_class)
                              from public.signal_deliveries d where d.subscription_id = s.id
                             order by d.created_at desc limit 1))
         order by s.retired_at nulls first, s.last_seen_at desc), '[]'::jsonb)
    into v_out
    from public.chronicle_push_subscriptions s
   where s.user_id = uid and (s.retired_at is null or s.retired_at > now() - interval '30 days');
  return v_out;
end
$$;

-- Disconnects one of the account's own devices, and nothing else.
create or replace function public.signal_forget_device(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if auth.uid() is null then
    raise exception 'platform:unauthorized' using detail = 'Sign in first.';
  end if;
  delete from public.chronicle_push_subscriptions where id = p_id and user_id = auth.uid();
  get diagnostics n = row_count;
  return n > 0;
end
$$;

-- 9. The Control Room and the team's notifications ──────────────────

create or replace function public.signal_admin_overview(p_actor uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r text := public.platform_assert(p_actor, 'analytics.read');
  v_out jsonb;
begin
  select jsonb_build_object(
    'generatedAt', now(),
    'relay', public.signal_relay_mode(),
    'accounts', jsonb_build_object(
      'eligible', (select count(*) from auth.users u where u.banned_until is null or u.banned_until <= now()),
      'withDevices', (select count(distinct s.user_id) from public.chronicle_push_subscriptions s where s.retired_at is null),
      'scheduled', (select count(*) from public.signal_accounts),
      'due', (select count(*) from public.signal_accounts where next_plan_at <= now()),
      'oldestDueAt', (select min(next_plan_at) from public.signal_accounts where next_plan_at <= now()),
      'focusing', (select count(*) from public.signal_accounts where focus_until > now())),
    'devices', jsonb_build_object(
      'active', (select count(*) from public.chronicle_push_subscriptions where retired_at is null),
      'installed', (select count(*) from public.chronicle_push_subscriptions where retired_at is null and installed),
      'byPlatform', (select coalesce(jsonb_object_agg(p, n), '{}'::jsonb) from (
                       select coalesce(platform, 'unknown') as p, count(*) as n
                         from public.chronicle_push_subscriptions where retired_at is null group by 1) x),
      'retired30d', (select count(*) from public.chronicle_push_subscriptions where retired_at > now() - interval '30 days'),
      'failing', (select count(*) from public.chronicle_push_subscriptions where retired_at is null and failure_count >= 3)),
    'events', jsonb_build_object(
      'day', (select count(*) from public.signal_events where created_at > now() - interval '1 day' and kind <> 'test'),
      'week', (select count(*) from public.signal_events where created_at > now() - interval '7 days' and kind <> 'test'),
      'byChannel7d', (select coalesce(jsonb_object_agg(c, n), '{}'::jsonb) from (
                        select coalesce(channel, 'none') as c, count(*) as n from public.signal_events
                         where created_at > now() - interval '7 days' and surfaced_at is not null and kind <> 'test' group by 1) x),
      'read7d', (select count(*) from public.signal_events where created_at > now() - interval '7 days' and read_at is not null and kind <> 'test')),
    'deliveries', jsonb_build_object(
      'queued', (select count(*) from public.signal_deliveries where status in ('queued', 'processing')),
      'retrying', (select count(*) from public.signal_deliveries where status = 'retrying'),
      'oldestPendingAt', (select min(created_at) from public.signal_deliveries where status in ('queued', 'retrying', 'processing')),
      'week', (select jsonb_build_object(
                 'accepted', count(*) filter (where status = 'accepted'),
                 'failed', count(*) filter (where status = 'failed'),
                 'expired', count(*) filter (where status = 'expired'),
                 'cancelled', count(*) filter (where status = 'cancelled'),
                 'displayed', count(*) filter (where displayed_at is not null),
                 'opened', count(*) filter (where opened_at is not null))
                 from public.signal_deliveries where created_at > now() - interval '7 days'),
      'latency', (select jsonb_build_object(
                    'p50', percentile_cont(0.5) within group (order by extract(epoch from accepted_at - created_at)),
                    'p95', percentile_cont(0.95) within group (order by extract(epoch from accepted_at - created_at)),
                    'count', count(*))
                    from public.signal_deliveries where accepted_at > now() - interval '1 day'),
      'failureClasses', (select coalesce(jsonb_object_agg(c, n), '{}'::jsonb) from (
                           select failure_class as c, count(*) as n from public.signal_deliveries
                            where created_at > now() - interval '7 days' and failure_class is not null
                              and failure_class not in ('cancelled', 'reassigned', 'duplicate', 'suspended', 'rollout', 'withdrawn', 'abandoned')
                            group by 1) x),
      -- Stopped on purpose before reaching the push service: not failures.
      'stopped7d', (select coalesce(jsonb_object_agg(c, n), '{}'::jsonb) from (
                      select failure_class as c, count(*) as n from public.signal_deliveries
                       where created_at > now() - interval '7 days'
                         and failure_class in ('cancelled', 'reassigned', 'duplicate', 'suspended', 'rollout', 'withdrawn', 'abandoned')
                       group by 1) x),
      'trend', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'accepted', coalesce(t.accepted, 0), 'failed', coalesce(t.failed, 0)) order by d.day), '[]'::jsonb)
                  from (select (current_date - g)::date as day from generate_series(0, 6) g) d
                  left join (select created_at::date as day,
                                    count(*) filter (where status = 'accepted') as accepted,
                                    count(*) filter (where status in ('failed', 'expired')) as failed
                               from public.signal_deliveries where created_at > current_date - 7 group by 1) t on t.day = d.day)),
    'heartbeats', (select coalesce(jsonb_agg(jsonb_build_object('source', h.source, 'lastRunAt', h.last_run_at, 'runs', h.runs, 'result', h.last_result) order by h.last_run_at desc), '[]'::jsonb)
                     from public.signal_heartbeats h),
    'campaigns', jsonb_build_object(
      'scheduled', (select count(*) from public.signal_campaigns where status = 'scheduled'),
      'sent7d', (select count(*) from public.signal_campaigns where status = 'sent' and published_at > now() - interval '7 days'))
  ) into v_out;
  return v_out;
end
$$;

-- Who a campaign reaches. Suspended accounts never.
create or replace function public.signal_audience_problem(p_audience jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  kind text := p_audience ->> 'kind';
begin
  if jsonb_typeof(p_audience) <> 'object' then return 'Choose who it is for.'; end if;
  if kind not in ('everyone', 'staff', 'selected', 'platform', 'active') then return 'Unknown audience.'; end if;
  if kind = 'selected' then
    if jsonb_typeof(p_audience -> 'users') <> 'array' or jsonb_array_length(p_audience -> 'users') not between 1 and 500 then
      return 'Choose between 1 and 500 accounts.';
    end if;
    if exists (select 1 from jsonb_array_elements(p_audience -> 'users') v
                where jsonb_typeof(v) <> 'string' or (v #>> '{}') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
      return 'An account in the list isn''t valid.';
    end if;
  end if;
  if kind = 'platform' then
    if jsonb_typeof(p_audience -> 'platforms') <> 'array' or jsonb_array_length(p_audience -> 'platforms') = 0
       or exists (select 1 from jsonb_array_elements_text(p_audience -> 'platforms') v where v not in ('ios', 'android', 'macos', 'windows', 'linux')) then
      return 'Choose at least one platform.';
    end if;
  end if;
  if kind = 'active' then
    if jsonb_typeof(p_audience -> 'days') <> 'number' or (p_audience ->> 'days') !~ '^\d{1,2}$' or (p_audience ->> 'days')::integer not between 1 and 90 then
      return 'Between 1 and 90 days.';
    end if;
  end if;
  return null;
end
$$;

create or replace function public.signal_audience_users(p_audience jsonb)
returns table (user_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  kind text := p_audience ->> 'kind';
begin
  if public.signal_audience_problem(p_audience) is not null then
    return;
  end if;
  return query
  select u.id
    from auth.users u
   where (u.banned_until is null or u.banned_until <= now())
     and case kind
       when 'everyone' then true
       when 'staff' then exists (select 1 from public.platform_admin_memberships m where m.user_id = u.id)
       when 'selected' then u.id in (select (v #>> '{}')::uuid from jsonb_array_elements(p_audience -> 'users') v)
       when 'platform' then exists (select 1 from public.chronicle_push_subscriptions s
                                     where s.user_id = u.id and s.retired_at is null
                                       and s.platform in (select jsonb_array_elements_text(p_audience -> 'platforms')))
       when 'active' then exists (select 1 from public.platform_last_active a
                                   where a.user_id = u.id and a.active_at > now() - make_interval(days => (p_audience ->> 'days')::integer))
       else false
     end;
end
$$;

-- Device notifications for the team's messages go only to accounts that
-- have switched device notifications on and haven't muted updates.
create or replace function public.signal_push_consent(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.signal_consent(p_user, 'announcement', 'admin', 'updates', null)
$$;

-- Who a campaign would reach: every account in its audience keeps it in its
-- notifications, those SIGNAL serves now see it at once (`inAppNow`), and
-- only those, if they allow it, get it on their devices.
create or replace function public.signal_admin_estimate(p_actor uuid, p_audience jsonb, p_push boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r text := public.platform_assert(p_actor, 'announcements.manage');
  problem text := public.signal_audience_problem(p_audience);
  v_mode text := public.signal_relay_mode();
  v_out jsonb;
begin
  if problem is not null then
    raise exception 'platform:invalid' using detail = problem;
  end if;
  select jsonb_build_object(
           'users', count(*),
           'inAppNow', count(*) filter (where served),
           'pushUsers', count(*) filter (where pushable and devices > 0),
           'devices', coalesce(sum(devices) filter (where pushable), 0),
           'relay', v_mode)
    into v_out
    -- The settings are read only for an account that would otherwise get the push.
    from (select y.*, case when p_push and y.served and y.devices > 0 then public.signal_push_consent(y.user_id) else false end as pushable
            from (select a.user_id, public.signal_in_rollout(a.user_id, v_mode) as served,
                         (select count(*) from public.chronicle_push_subscriptions s where s.user_id = a.user_id and s.retired_at is null) as devices
                    from public.signal_audience_users(p_audience) a) y) x;
  return v_out;
end
$$;

create or replace function public.signal_campaign_json(c public.signal_campaigns)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'title', c.title, 'body', c.body, 'actionLabel', c.action_label, 'href', c.href, 'category', c.category,
    'audience', c.audience, 'push', c.push, 'status', c.status, 'scheduledFor', c.scheduled_for, 'expiresDays', c.expires_days,
    'recipients', c.recipients, 'pushDevices', c.push_devices, 'publishedAt', c.published_at, 'cancelledAt', c.cancelled_at,
    'createdAt', c.created_at, 'updatedAt', c.updated_at,
    'stats', case when c.status in ('sent', 'cancelled') then (
      select jsonb_build_object(
               'events', count(*),
               'surfaced', count(*) filter (where e.surfaced_at is not null),
               'read', count(*) filter (where e.read_at is not null),
               'accepted', (select count(*) from public.signal_deliveries d join public.signal_events x on x.id = d.event_id
                             where x.campaign_id = c.id and d.status = 'accepted'),
               'failed', (select count(*) from public.signal_deliveries d join public.signal_events x on x.id = d.event_id
                           where x.campaign_id = c.id and d.status in ('failed', 'expired')))
        from public.signal_events e where e.campaign_id = c.id) end)
$$;

create or replace function public.signal_admin_campaigns(p_actor uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r text := public.platform_assert(p_actor, 'announcements.manage');
begin
  return coalesce((select jsonb_agg(public.signal_campaign_json(c) order by c.created_at desc)
                     from public.signal_campaigns c
                    where c.id in (select x.id from public.signal_campaigns x order by x.created_at desc limit 50)), '[]'::jsonb);
end
$$;

create or replace function public.signal_admin_save_campaign(p_actor uuid, p_id uuid, p_fields jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r text := public.platform_assert(p_actor, 'announcements.manage');
  c public.signal_campaigns;
  problem text;
  v_href text := public.signal_safe_href(p_fields ->> 'href');
begin
  if jsonb_typeof(p_fields) <> 'object' then
    raise exception 'platform:invalid' using detail = 'Expected the notification''s fields.';
  end if;
  problem := public.signal_audience_problem(coalesce(p_fields -> 'audience', '{"kind":"everyone"}'::jsonb));
  if problem is not null then
    raise exception 'platform:invalid' using detail = problem;
  end if;
  if char_length(btrim(coalesce(p_fields ->> 'title', ''))) not between 3 and 80 then
    raise exception 'platform:invalid' using detail = 'The title needs 3 to 80 characters.';
  end if;
  if char_length(btrim(coalesce(p_fields ->> 'body', ''))) not between 3 and 240 then
    raise exception 'platform:invalid' using detail = 'The message needs 3 to 240 characters.';
  end if;
  if p_id is null then
    insert into public.signal_campaigns (title, body, action_label, href, category, audience, push, expires_days, created_by, updated_by)
    values (btrim(p_fields ->> 'title'), btrim(p_fields ->> 'body'), coalesce(nullif(btrim(p_fields ->> 'actionLabel'), ''), 'Open'), v_href,
            coalesce(p_fields ->> 'category', 'general'), coalesce(p_fields -> 'audience', '{"kind":"everyone"}'::jsonb),
            coalesce((p_fields ->> 'push')::boolean, false), coalesce((p_fields ->> 'expiresDays')::integer, 7), p_actor, p_actor)
    returning * into c;
    perform public.platform_audit(p_actor, r, 'notification.created', 'notification', c.id::text, null, jsonb_build_object('title', c.title));
  else
    update public.signal_campaigns x
       set title = btrim(p_fields ->> 'title'), body = btrim(p_fields ->> 'body'),
           action_label = coalesce(nullif(btrim(p_fields ->> 'actionLabel'), ''), 'Open'), href = v_href,
           category = coalesce(p_fields ->> 'category', x.category), audience = coalesce(p_fields -> 'audience', x.audience),
           push = coalesce((p_fields ->> 'push')::boolean, x.push), expires_days = coalesce((p_fields ->> 'expiresDays')::integer, x.expires_days),
           updated_by = p_actor, updated_at = now()
     where x.id = p_id and x.status = 'draft'
    returning * into c;
    if not found then
      raise exception 'platform:conflict' using detail = 'Only a draft can be changed. Cancel a scheduled one first.';
    end if;
    perform public.platform_audit(p_actor, r, 'notification.updated', 'notification', c.id::text, null, jsonb_build_object('title', c.title));
  end if;
  return public.signal_campaign_json(c);
end
$$;

-- Sends a campaign: one event per account in its audience, and a delivery
-- per device for the accounts SIGNAL serves now that allow device
-- notifications. An account outside the rollout keeps it in its
-- notifications, and sees it there once SIGNAL serves it; it never gets the
-- push later.
create or replace function public.signal_campaign_fanout(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.signal_campaigns;
  n_users integer;
  n_devices integer := 0;
  v_mode text;
begin
  perform pg_advisory_xact_lock_shared(hashtext('signal:rollout'));
  v_mode := public.signal_relay_mode();
  select * into c from public.signal_campaigns where id = p_id for update;
  if not found then
    return jsonb_build_object('users', 0, 'devices', 0);
  end if;
  insert into public.signal_events (user_id, key, kind, source, category, priority, title, body, action_label, href,
                                    push_title, push_body, dedupe_key, routine, campaign_id, expires_at, payload)
  select a.user_id, 'campaign:' || c.id::text, 'announcement', 'admin', 'updates',
         case when c.category in ('important', 'maintenance') then 'high' else 'normal' end,
         c.title, c.body, c.action_label, c.href, c.title, c.body, 'campaign:' || c.id::text, false, c.id,
         now() + make_interval(days => c.expires_days), jsonb_build_object('category', c.category)
    from public.signal_audience_users(c.audience) a
  on conflict (user_id, key, round) do nothing;
  get diagnostics n_users = row_count;
  if c.push and v_mode <> 'off' then
    insert into public.signal_deliveries (event_id, user_id, subscription_id, expires_at, priority)
    select e.id, e.user_id, s.id, least(e.expires_at, now() + interval '24 hours'), 3
      from public.signal_events e
      join public.chronicle_push_subscriptions s on s.user_id = e.user_id and s.retired_at is null
     where e.campaign_id = c.id
       and public.signal_in_rollout(e.user_id, v_mode)
       and public.signal_push_consent(e.user_id)
    on conflict (event_id, subscription_id) do nothing;
    get diagnostics n_devices = row_count;
    update public.signal_events e set delivery_state = 'pending'
     where e.campaign_id = c.id and exists (select 1 from public.signal_deliveries d where d.event_id = e.id);
  end if;
  update public.signal_campaigns
     set status = 'sent', published_at = coalesce(published_at, now()), recipients = n_users, push_devices = n_devices, updated_at = now()
   where id = c.id;
  perform public.platform_live_send('platform-updates', array['signal']);
  return jsonb_build_object('users', n_users, 'devices', n_devices);
end
$$;

-- Publish now, schedule, unschedule or cancel. A large audience needs its
-- size typed back (`p_confirm`), and no more than six device broadcasts go
-- out in a day.
create or replace function public.signal_admin_campaign_action(p_actor uuid, p_id uuid, p_action text, p_at timestamptz default null, p_confirm integer default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r text := public.platform_assert(p_actor, 'announcements.manage');
  c public.signal_campaigns;
  size integer;
  result jsonb;
begin
  select * into c from public.signal_campaigns where id = p_id for update;
  if not found then
    raise exception 'platform:not_found' using detail = 'That notification no longer exists.';
  end if;
  if p_action in ('publish', 'schedule') then
    if c.status not in ('draft', 'scheduled') then
      raise exception 'platform:conflict' using detail = 'It has already been sent or cancelled.';
    end if;
    select count(*) into size from public.signal_audience_users(c.audience);
    if size = 0 then
      raise exception 'platform:invalid' using detail = 'Nobody is in that audience.';
    end if;
    if size > 100 and p_confirm is distinct from size then
      raise exception 'platform:confirm_required' using detail = format('This reaches %s accounts. Type %s to confirm.', size, size);
    end if;
    if c.push and (select count(*) from public.signal_campaigns x where x.push and x.status = 'sent' and x.published_at > now() - interval '1 day') >= 6 then
      raise exception 'platform:rate_limited' using detail = 'Six device broadcasts have gone out in the last day. Send this one in the app only, or wait.';
    end if;
  end if;
  if p_action = 'publish' then
    result := public.signal_campaign_fanout(c.id);
    update public.signal_campaigns set published_by = p_actor, scheduled_for = null where id = c.id;
    perform public.platform_audit(p_actor, r, 'notification.published', 'notification', c.id::text, null,
                                  result || jsonb_build_object('push', c.push, 'audience', c.audience ->> 'kind'));
  elsif p_action = 'schedule' then
    if p_at is null or p_at < now() + interval '1 minute' or p_at > now() + interval '60 days' then
      raise exception 'platform:invalid' using detail = 'Choose a time from a minute to 60 days ahead.';
    end if;
    update public.signal_campaigns set status = 'scheduled', scheduled_for = p_at, published_by = p_actor, updated_at = now() where id = c.id;
    perform public.platform_audit(p_actor, r, 'notification.scheduled', 'notification', c.id::text, null, jsonb_build_object('at', p_at, 'size', size));
  elsif p_action = 'unschedule' then
    update public.signal_campaigns set status = 'draft', scheduled_for = null, updated_at = now() where id = c.id and status = 'scheduled';
    perform public.platform_audit(p_actor, r, 'notification.unscheduled', 'notification', c.id::text, null, '{}'::jsonb);
  elsif p_action = 'cancel' then
    if c.status = 'cancelled' then
      raise exception 'platform:conflict' using detail = 'It is already cancelled.';
    end if;
    -- What hasn't reached anyone yet is withdrawn; what was already seen stays in their history.
    delete from public.signal_events e where e.campaign_id = c.id and e.surfaced_at is null and e.read_at is null;
    update public.signal_deliveries d set status = 'cancelled', failure_class = 'cancelled', updated_at = now()
      from public.signal_events e
     where e.id = d.event_id and e.campaign_id = c.id and d.status in ('queued', 'retrying');
    update public.signal_campaigns set status = 'cancelled', cancelled_at = now(), scheduled_for = null, updated_at = now() where id = c.id;
    perform public.platform_audit(p_actor, r, 'notification.cancelled', 'notification', c.id::text, null, '{}'::jsonb);
    perform public.platform_live_send('platform-updates', array['signal']);
  else
    raise exception 'platform:invalid' using detail = 'Unknown action.';
  end if;
  select * into c from public.signal_campaigns where id = p_id;
  return public.signal_campaign_json(c);
end
$$;

-- "Send me a test": the campaign as it will look, to the admin's own account
-- only. Asked for there and then, so it ignores the admin's own notification
-- settings; but a device gets it only while SIGNAL serves the admin's account.
create or replace function public.signal_admin_campaign_test(p_actor uuid, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r text := public.platform_assert(p_actor, 'announcements.manage');
  c public.signal_campaigns;
  eid uuid;
  n integer := 0;
  served boolean;
begin
  perform pg_advisory_xact_lock_shared(hashtext('signal:rollout'));
  served := public.signal_in_rollout(p_actor, public.signal_relay_mode());
  select * into c from public.signal_campaigns where id = p_id;
  if not found then
    raise exception 'platform:not_found' using detail = 'That notification no longer exists.';
  end if;
  insert into public.signal_events (user_id, key, kind, source, category, priority, title, body, action_label, href,
                                    push_title, push_body, dedupe_key, routine, expires_at, payload)
  values (p_actor, 'campaign-test:' || c.id::text || ':' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS'), 'announcement', 'system', 'updates',
          case when c.category in ('important', 'maintenance') then 'high' else 'normal' end,
          left('Test: ' || c.title, 160), c.body, c.action_label, c.href, left('Test: ' || c.title, 160), c.body,
          'campaign-test:' || c.id::text, false, now() + interval '1 day', jsonb_build_object('category', c.category))
  returning id into eid;
  if c.push and served then
    insert into public.signal_deliveries (event_id, user_id, subscription_id, expires_at, priority)
    select eid, p_actor, s.id, now() + interval '1 hour', 0
      from public.chronicle_push_subscriptions s where s.user_id = p_actor and s.retired_at is null
    on conflict do nothing;
    get diagnostics n = row_count;
    if n > 0 then
      update public.signal_events set delivery_state = 'pending' where id = eid;
    end if;
  end if;
  perform public.platform_audit(p_actor, r, 'notification.tested', 'notification', c.id::text, null, jsonb_build_object('devices', n, 'served', served));
  return jsonb_build_object('inApp', true, 'devices', n, 'served', served);
end
$$;

-- Emails typed into the composer, as accounts. Unknown ones come back without an id.
create or replace function public.signal_admin_resolve_emails(p_actor uuid, p_emails text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r text := public.platform_assert(p_actor, 'announcements.manage');
begin
  if p_emails is null or cardinality(p_emails) = 0 then
    return '[]'::jsonb;
  end if;
  if cardinality(p_emails) > 500 then
    raise exception 'platform:invalid' using detail = 'At most 500 accounts at once.';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('email', x.e, 'id', u.id) order by x.e)
                     from (select distinct lower(btrim(e)) as e from unnest(p_emails) e where btrim(e) <> '') x
                     left join auth.users u on lower(u.email) = x.e), '[]'::jsonb);
end
$$;

-- The worker publishes a scheduled campaign when its time comes; two workers never both do.
create or replace function public.signal_publish_due_campaigns()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  n integer := 0;
begin
  for c in select id from public.signal_campaigns
            where status = 'scheduled' and scheduled_for <= now()
            order by scheduled_for limit 5
            for update skip locked loop
    perform public.signal_campaign_fanout(c.id);
    n := n + 1;
  end loop;
  return n;
end
$$;

-- 10. Who may call what ──────────────────────────────────────────────

revoke all on function public.signal_safe_href(text) from public, anon;
grant execute on function public.signal_safe_href(text) to authenticated, service_role;

do $$
declare
  f text;
begin
  -- The worker's and the Control Room's functions: the service role only (the
  -- Admin API checks the actor's role first, and each function checks it again).
  foreach f in array array[
    'public.signal_relay_mode()',
    'public.signal_settle_event(uuid)',
    'public.signal_settle_events(uuid[])',
    'public.signal_in_rollout(uuid, text)',
    'public.signal_consent_in(jsonb, text, text)',
    'public.signal_consent_exempt(text, text)',
    'public.signal_consent(uuid, text, text, text, text)',
    'public.signal_stop_reason(public.signal_deliveries, text)',
    'public.signal_stop_delivery(uuid, text)',
    'public.signal_stop_outside_rollout(uuid)',
    'public.signal_rollout_changed()',
    'public.signal_recheck_deliveries(text, uuid[])',
    'public.signal_mark_account_due()',
    'public.signal_touch_account(uuid, timestamptz)',
    'public.signal_device_registered(uuid, uuid, boolean, text)',
    'public.signal_register_device(uuid, text, text, text, text, text, text, boolean, text)',
    'public.signal_claim_accounts(text, integer, integer, text)',
    'public.signal_plan_context(uuid[])',
    'public.signal_plan_commit(text, jsonb)',
    'public.signal_release_accounts(text, uuid[], timestamptz)',
    'public.signal_claim_deliveries(text, integer, integer)',
    'public.signal_finish_deliveries(text, jsonb)',
    'public.signal_ack(text, text)',
    'public.signal_record_run(text, jsonb)',
    'public.signal_try_slot(text, integer)',
    'public.signal_cleanup()',
    'public.signal_test_begin(uuid, text, text)',
    'public.signal_admin_overview(uuid)',
    'public.signal_audience_problem(jsonb)',
    'public.signal_audience_users(jsonb)',
    'public.signal_push_consent(uuid)',
    'public.signal_admin_estimate(uuid, jsonb, boolean)',
    'public.signal_campaign_json(public.signal_campaigns)',
    'public.signal_admin_campaigns(uuid)',
    'public.signal_admin_save_campaign(uuid, uuid, jsonb)',
    'public.signal_campaign_fanout(uuid)',
    'public.signal_admin_campaign_action(uuid, uuid, text, timestamptz, integer)',
    'public.signal_admin_campaign_test(uuid, uuid)',
    'public.signal_admin_resolve_emails(uuid, text[])',
    'public.signal_publish_due_campaigns()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
  -- A signed-in student's own: each checks auth.uid().
  foreach f in array array[
    'public.signal_my_feed(integer, timestamptz)',
    'public.signal_mark(text[], text, timestamptz)',
    'public.signal_record_surfaced(jsonb)',
    'public.signal_set_focus(timestamptz)',
    'public.signal_my_devices()',
    'public.signal_forget_device(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$$;

-- 11. Accounts that already have a device are scheduled from now on ─
-- (The worker serves none of them until `signal_relay` says so.)

insert into public.signal_accounts (user_id, next_plan_at)
select distinct s.user_id, now() from public.chronicle_push_subscriptions s
on conflict (user_id) do nothing;
