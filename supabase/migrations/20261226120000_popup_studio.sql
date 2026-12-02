-- ════════════════════════════════════════════════════════════════
-- Popup Studio: designed, interactive campaigns inside the app
--
-- Run after the earlier migrations, in the Supabase SQL Editor. Additive and
-- safe to re-run. Nothing existing is dropped or rewritten. Two existing
-- objects grow:
--   platform_role_permissions  five new permissions, the same matrix as
--                              src/lib/platform/roles.ts
--   platform_last_active       one column, previous_active_at, filled by a
--                              trigger here when a new visit begins (for the
--                              "regular" and "returning after a break"
--                              audiences). The presence functions are not
--                              changed.
--
-- How access works (as for every platform table)
--   Every table below has Row Level Security on, no policies, and its
--   privileges revoked from anon and authenticated.
--     platform_admin_popup*   service role only (the Admin API). Each takes
--                             the actor, checks the permission itself and
--                             audits in the same transaction.
--     platform_my_popups, platform_popup_claim, _present, _release, _act,
--     _respond, _test_seen    signed-in students, always on auth.uid().
--   Nothing is written per student when a campaign is published: whether a
--   student may see a campaign is worked out when their app asks. A receipt
--   row appears only when a campaign is about to be shown.
--
-- Media: a public Storage bucket, platform-popup-media, with no policies for
-- browsers. Only the server uploads and deletes, after the Admin API checked
-- the permission and the file.
--
-- See docs/popup-studio/DATABASE_AND_RLS.md and DELIVERY_ENGINE.md.
-- ════════════════════════════════════════════════════════════════

-- 1. Permissions ──────────────────────────────────────────────────────
--   popups.manage            drafts, templates, media, tests, test accounts
--   popups.publish           publish, schedule, pause, resume, end, archive,
--                            restore, redistribute, edit a live campaign
--   popups.analytics.read    results and responses
--   popups.critical.publish  publish or resume a critical campaign (Super Admin)
--   popups.emergency.manage  pause every popup, delivery limits (Super Admin)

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

-- 2. Tables ───────────────────────────────────────────────────────────

-- One row per campaign. `definition` is the structured content the app
-- renders (src/lib/popups/schema.ts): never HTML. Drafts may hold a planned
-- start and end; they mean nothing until the campaign is published.
create table if not exists public.platform_popup_campaigns (
  id                     uuid primary key default gen_random_uuid(),
  name                   text not null check (char_length(name) between 3 and 120),
  status                 text not null default 'draft'
                         check (status in ('draft', 'published', 'paused', 'ended', 'archived')),
  priority               text not null default 'normal' check (priority in ('low', 'normal', 'high', 'critical')),
  mode                   text not null default 'once'
                         check (mode in ('once', 'daily', 'until_ack', 'welcome', 'window', 'contextual', 'test')),
  definition             jsonb not null
                         check (jsonb_typeof(definition) = 'object' and octet_length(definition::text) <= 32000),
  audience               jsonb not null default '{"type": "all"}'::jsonb
                         check (jsonb_typeof(audience) = 'object' and octet_length(audience::text) <= 24000),
  delivery               jsonb not null default '{}'::jsonb
                         check (jsonb_typeof(delivery) = 'object' and octet_length(delivery::text) <= 4000),
  starts_at              timestamptz,
  ends_at                timestamptz,
  -- Every saved edit. Students see the newest; receipts don't care.
  revision               integer not null default 1 check (revision >= 1),
  -- Receipts are kept per delivery version: a new version is shown again.
  delivery_version       integer not null default 1 check (delivery_version >= 1),
  published_revision     integer,
  template_key           text check (template_key is null or template_key ~ '^[a-z][a-z0-9_]{1,40}$'),
  linked_announcement_id uuid references public.platform_announcements (id) on delete set null,
  linked_changelog_id    uuid references public.platform_changelog_entries (id) on delete set null,
  -- The last state change's idempotency key: a retried request changes nothing.
  last_action_key        uuid,
  created_by             uuid,
  updated_by             uuid,
  published_by           uuid,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  published_at           timestamptz,
  paused_at              timestamptz,
  ended_at               timestamptz,
  archived_at            timestamptz,
  -- Totals kept when the per-student rows of an old campaign are removed.
  stats_archive          jsonb,
  compacted_at           timestamptz,
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check (status not in ('published', 'paused', 'ended') or starts_at is not null)
);

-- What students saw: a copy of the campaign each time it is published,
-- updated while live or redistributed. At most 30 per campaign.
create table if not exists public.platform_popup_revisions (
  id               bigint generated always as identity primary key,
  campaign_id      uuid not null references public.platform_popup_campaigns (id) on delete cascade,
  revision         integer not null,
  delivery_version integer not null,
  reason           text not null check (reason in ('published', 'scheduled', 'updated', 'redistributed')),
  snapshot         jsonb not null,
  created_by       uuid,
  created_at       timestamptz not null default now()
);

-- One row per account, campaign and delivery version, created only when the
-- campaign is about to be shown (the claim). It holds the lease, the
-- impression count and the first time each interaction happened, so every
-- figure Popup Studio reports is a count of rows: retries add nothing.
create table if not exists public.platform_popup_receipts (
  campaign_id        uuid not null references public.platform_popup_campaigns (id) on delete cascade,
  user_id            uuid not null references auth.users (id) on delete cascade,
  delivery_version   integer not null,
  claim_id           uuid,
  claim_until        timestamptz,
  last_claim_id      uuid,
  shown_count        integer not null default 0 check (shown_count between 0 and 1000),
  first_shown_at     timestamptz,
  last_shown_at      timestamptz,
  -- The account's local date of the latest showing.
  last_shown_day     date,
  acknowledged_at    timestamptz,
  dismissed_at       timestamptz,
  closed_at          timestamptz,
  snoozed_until      timestamptz,
  snooze_count       integer not null default 0 check (snooze_count between 0 and 100),
  primary_at         timestamptz,
  secondary_at       timestamptz,
  post_video_at      timestamptz,
  completed_at       timestamptz,
  responded_at       timestamptz,
  video_requested_at timestamptz,
  video_started_at   timestamptz,
  video_ended_at     timestamptz,
  video_failed_at    timestamptz,
  video_error        integer check (video_error is null or video_error between 0 and 1000),
  video_external_at  timestamptz,
  watch_later_at     timestamptz,
  platform           text check (platform is null or platform in ('web', 'pwa', 'android', 'ios')),
  last_event         uuid,
  updated_at         timestamptz not null default now(),
  primary key (campaign_id, user_id, delivery_version)
);

-- Answers to a poll or a rating question. One per account and question;
-- changed in place when the question allows it.
create table if not exists public.platform_popup_responses (
  campaign_id uuid not null references public.platform_popup_campaigns (id) on delete cascade,
  block_id    text not null check (block_id ~ '^[a-z0-9]{1,12}$'),
  user_id     uuid not null references auth.users (id) on delete cascade,
  answer      jsonb not null check (jsonb_typeof(answer) = 'object' and octet_length(answer::text) <= 2000),
  edits       integer not null default 0 check (edits between 0 and 100),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (campaign_id, block_id, user_id)
);

-- The team's own templates. The built-in ones are in src/lib/popups/templates.ts.
create table if not exists public.platform_popup_templates (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 3 and 80),
  description text check (description is null or char_length(description) <= 200),
  base        text check (base is null or base ~ '^[a-z][a-z0-9_]{1,40}$'),
  priority    text not null default 'normal' check (priority in ('low', 'normal', 'high', 'critical')),
  mode        text not null default 'once'
              check (mode in ('once', 'daily', 'until_ack', 'welcome', 'window', 'contextual', 'test')),
  definition  jsonb not null check (jsonb_typeof(definition) = 'object' and octet_length(definition::text) <= 32000),
  delivery    jsonb not null default '{}'::jsonb check (jsonb_typeof(delivery) = 'object' and octet_length(delivery::text) <= 4000),
  created_by  uuid,
  updated_by  uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz
);

-- Every uploaded image, so files no campaign uses can be found and removed.
create table if not exists public.platform_popup_media (
  id         uuid primary key default gen_random_uuid(),
  path       text not null unique check (path ~ '^campaigns/[0-9a-f-]{36}\.(webp|png|jpg|gif)$'),
  mime       text not null check (mime in ('image/webp', 'image/png', 'image/jpeg', 'image/gif')),
  bytes      integer not null check (bytes between 1 and 2097152),
  width      integer check (width is null or width between 1 and 10000),
  height     integer check (height is null or height between 1 and 10000),
  created_by uuid,
  created_at timestamptz not null default now()
);

-- Accounts a test may go to, besides the administrator sending it.
create table if not exists public.platform_popup_test_accounts (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  label      text check (label is null or char_length(label) <= 60),
  added_by   uuid,
  created_at timestamptz not null default now()
);

-- Tests: a copy of a campaign as it stood, for one account, for a day.
-- Never a receipt, never in the figures.
create table if not exists public.platform_popup_tests (
  id          uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.platform_popup_campaigns (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  revision    integer not null,
  snapshot    jsonb not null check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 40000),
  sent_by     uuid,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  shown_at    timestamptz,
  closed_at   timestamptz,
  unique (campaign_id, user_id)
);

-- One row: the global pause and the delivery limits.
create table if not exists public.platform_popup_config (
  id                 boolean primary key default true check (id),
  paused             boolean not null default false,
  pause_reason       text check (pause_reason is null or char_length(pause_reason) <= 300),
  paused_at          timestamptz,
  paused_by          uuid,
  -- Popups shown to one account on one local day: low and normal together, high, critical.
  daily_cap_normal   integer not null default 1 check (daily_cap_normal between 1 and 3),
  daily_cap_high     integer not null default 1 check (daily_cap_high between 0 and 3),
  daily_cap_critical integer not null default 2 check (daily_cap_critical between 1 and 4),
  -- Least time between two popups for one account (critical ones: 5 minutes).
  min_gap_minutes    integer not null default 30 check (min_gap_minutes between 5 and 240),
  updated_by         uuid,
  updated_at         timestamptz not null default now(),
  maintained_at      timestamptz
);
insert into public.platform_popup_config (id) values (true) on conflict (id) do nothing;

create index if not exists platform_popup_campaigns_live_idx
  on public.platform_popup_campaigns (starts_at) where status = 'published';
create index if not exists platform_popup_campaigns_status_idx on public.platform_popup_campaigns (status, updated_at desc);
create index if not exists platform_popup_revisions_campaign_idx on public.platform_popup_revisions (campaign_id, id desc);
create index if not exists platform_popup_receipts_user_idx on public.platform_popup_receipts (user_id, last_shown_at desc);
create index if not exists platform_popup_responses_block_idx on public.platform_popup_responses (campaign_id, block_id);
create index if not exists platform_popup_tests_user_idx on public.platform_popup_tests (user_id, expires_at);

alter table public.platform_popup_campaigns enable row level security;
alter table public.platform_popup_revisions enable row level security;
alter table public.platform_popup_receipts enable row level security;
alter table public.platform_popup_responses enable row level security;
alter table public.platform_popup_templates enable row level security;
alter table public.platform_popup_media enable row level security;
alter table public.platform_popup_test_accounts enable row level security;
alter table public.platform_popup_tests enable row level security;
alter table public.platform_popup_config enable row level security;

revoke all on table
  public.platform_popup_campaigns,
  public.platform_popup_revisions,
  public.platform_popup_receipts,
  public.platform_popup_responses,
  public.platform_popup_templates,
  public.platform_popup_media,
  public.platform_popup_test_accounts,
  public.platform_popup_tests,
  public.platform_popup_config
from anon, authenticated;

-- Campaign images and GIFs: public to read (what a published campaign shows
-- every student), written only by the server. 2 MB, raster images only:
-- never SVG, which can carry script.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('platform-popup-media', 'platform-popup-media', true, 2097152,
        array['image/webp', 'image/png', 'image/jpeg', 'image/gif'])
on conflict (id) do nothing;

-- 3. Triggers ─────────────────────────────────────────────────────────

drop trigger if exists platform_popup_campaigns_touch on public.platform_popup_campaigns;
create trigger platform_popup_campaigns_touch before update on public.platform_popup_campaigns
  for each row execute function public.platform_touch();
drop trigger if exists platform_popup_receipts_touch on public.platform_popup_receipts;
create trigger platform_popup_receipts_touch before update on public.platform_popup_receipts
  for each row execute function public.platform_touch();
drop trigger if exists platform_popup_responses_touch on public.platform_popup_responses;
create trigger platform_popup_responses_touch before update on public.platform_popup_responses
  for each row execute function public.platform_touch();
drop trigger if exists platform_popup_templates_touch on public.platform_popup_templates;
create trigger platform_popup_templates_touch before update on public.platform_popup_templates
  for each row execute function public.platform_touch();
drop trigger if exists platform_popup_config_touch on public.platform_popup_config;
create trigger platform_popup_config_touch before update on public.platform_popup_config
  for each row execute function public.platform_touch();

-- The gap before a visit, for "regular" and "returning after a break". When
-- presence starts a new visit (platform_mark_presence sets a new opened_at),
-- the last moment the previous visit was seen is kept here. Only on that
-- change, so the once-a-minute report costs nothing extra.
alter table public.platform_last_active add column if not exists previous_active_at timestamptz;
comment on column public.platform_last_active.previous_active_at is
  'When the visit before the latest one was last seen (Popup Studio audiences). Null until a second visit.';

create or replace function public.platform_popup_note_visit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.previous_active_at := old.active_at;
  return new;
end
$$;

drop trigger if exists platform_popup_visit_gap on public.platform_last_active;
create trigger platform_popup_visit_gap before update on public.platform_last_active
  for each row when (new.opened_at is distinct from old.opened_at and old.opened_at is not null)
  execute function public.platform_popup_note_visit();

-- 4. Helpers (not callable from outside) ──────────────────────────────

-- A time zone the database knows, or the platform's fallback.
create or replace function public.platform_popup_zone(p_zone text)
returns text
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_zone is null or char_length(p_zone) > 64 or p_zone !~ '^[A-Za-z][A-Za-z0-9_+/-]*$' then
    return 'Asia/Kolkata';
  end if;
  perform now() at time zone p_zone;
  return p_zone;
exception when others then
  return 'Asia/Kolkata';
end
$$;

-- What the app says about itself: which platform, and the exam year in its
-- profile. Anything else is dropped. Used to narrow the list only; the
-- exam year is checked again from the profile when a campaign is claimed.
create or replace function public.platform_popup_context(p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'platform', case when coalesce(p ->> 'platform', '') in ('web', 'pwa', 'android', 'ios') then p ->> 'platform' else 'web' end,
    'examYear', case when coalesce(p ->> 'examYear', '') ~ '^20[0-9]{2}$' then p ->> 'examYear' end)
$$;

create or replace function public.platform_popup_rank(p_priority text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_priority when 'critical' then 3 when 'high' then 2 when 'normal' then 1 else 0 end
$$;

-- The order campaigns compete in: priority, with a low one counted as normal
-- once it has waited three days, so a steady stream of normal campaigns
-- can't keep it out for ever. Critical is never reached by waiting.
create or replace function public.platform_popup_effective_rank(c public.platform_popup_campaigns, p_now timestamptz)
returns integer
language sql
immutable
set search_path = ''
as $$
  select public.platform_popup_rank(c.priority)
       + case when c.priority = 'low' and c.starts_at <= p_now - interval '3 days' then 1 else 0 end
$$;

-- draft, scheduled, live, paused, ended, expired or archived.
create or replace function public.platform_popup_state(c public.platform_popup_campaigns)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when c.status = 'draft' then 'draft'
    when c.status = 'archived' then 'archived'
    when c.status = 'ended' then 'ended'
    when c.ends_at is not null and c.ends_at <= now() then 'expired'
    when c.status = 'paused' then 'paused'
    when c.starts_at > now() then 'scheduled'
    else 'live'
  end
$$;

-- When an app that is already open may show it: at its next opening (the
-- default), or at the next safe moment (critical by default, and tests).
create or replace function public.platform_popup_interrupt(c public.platform_popup_campaigns)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when c.delivery ->> 'interrupt' in ('next_opening', 'safe_moment') then c.delivery ->> 'interrupt'
    when c.priority = 'critical' then 'safe_moment'
    else 'next_opening'
  end
$$;

-- A whole number from a jsonb field, kept within bounds.
create or replace function public.platform_popup_int(p jsonb, p_default integer, p_min integer, p_max integer)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  n numeric;
begin
  if p is null or jsonb_typeof(p) <> 'number' then return p_default; end if;
  n := (p #>> '{}')::numeric;
  if n <> trunc(n) then return p_default; end if;
  return greatest(p_min, least(p_max, n::integer));
end
$$;

-- The exam year in the account's profile ("UPSC CSE 2027" → "2027"), read
-- only when a campaign targets exam years.
create or replace function public.platform_popup_exam_year(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select substring(s.data #>> '{profile,targetExam}' from '(20[0-9]{2})')
    from public.chronicle_state s where s.user_id = p_user
$$;

-- Whether the campaign's audience includes this account. `p_verify` reads
-- what can be read on the server (the profile's exam year) instead of
-- trusting the app; the platform is always what the app says it is.
create or replace function public.platform_popup_audience_ok(
  c public.platform_popup_campaigns, p_user uuid, p_ctx jsonb, p_now timestamptz, p_verify boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a jsonb := c.audience;
  kind text := coalesce(c.audience ->> 'type', 'all');
  plats jsonb := c.audience -> 'platforms';
  years jsonb := c.audience -> 'examYears';
  year text;
  created timestamptz;
  opened timestamptz;
  previous timestamptz;
  days integer;
begin
  if c.mode = 'test' or kind = 'test_accounts' then
    return exists (select 1 from public.platform_popup_test_accounts t where t.user_id = p_user);
  end if;
  if jsonb_typeof(plats) = 'array' and jsonb_array_length(plats) > 0
     and not (plats ? coalesce(p_ctx ->> 'platform', 'web')) then
    return false;
  end if;
  if jsonb_typeof(years) = 'array' and jsonb_array_length(years) > 0 then
    year := case when p_verify then public.platform_popup_exam_year(p_user) else p_ctx ->> 'examYear' end;
    if year is null or not (years ? year) then return false; end if;
  end if;
  if kind = 'all' then return true; end if;
  if kind = 'accounts' then
    return jsonb_typeof(a -> 'accounts') = 'array' and (a -> 'accounts') ? p_user::text;
  end if;
  if kind = 'new' then
    days := public.platform_popup_int(a -> 'withinDays', 14, 1, 90);
    select u.created_at into created from auth.users u where u.id = p_user;
    return created > p_now - make_interval(days => days);
  end if;
  if kind in ('active', 'inactive') then
    days := public.platform_popup_int(a -> 'days', case when kind = 'active' then 7 else 14 end, 1, 365);
    select l.opened_at, l.previous_active_at into opened, previous from public.platform_last_active l where l.user_id = p_user;
    -- Unknown until a second visit has been seen: in neither group.
    if previous is null then return false; end if;
    if kind = 'active' then
      return previous > coalesce(opened, p_now) - make_interval(days => days);
    end if;
    return previous <= coalesce(opened, p_now) - make_interval(days => days);
  end if;
  return false;
end
$$;

-- "Don't show again" lasts for the campaign, including later versions.
create or replace function public.platform_popup_dismissed(p_campaign uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_popup_receipts r
                  where r.campaign_id = p_campaign and r.user_id = p_user and r.dismissed_at is not null)
$$;

-- Whether a "scheduled reminder" campaign's daily window is open now.
create or replace function public.platform_popup_in_window(p_delivery jsonb, p_local timestamp)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  w jsonb := p_delivery -> 'window';
  t time := p_local::time;
  f time;
  u time;
  dow integer := extract(dow from p_local)::integer;
begin
  if jsonb_typeof(w) <> 'object' or coalesce(w ->> 'from', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or coalesce(w ->> 'to', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    return false;
  end if;
  if jsonb_typeof(w -> 'days') = 'array' and jsonb_array_length(w -> 'days') > 0
     and not ((w -> 'days') @> to_jsonb(dow)) then
    return false;
  end if;
  f := (w ->> 'from')::time;
  u := (w ->> 'to')::time;
  if u > f then return t >= f and t < u; end if;
  -- A window across midnight, 21:00 to 01:00.
  return t >= f or t < u;
end
$$;

-- Null when the campaign's delivery mode lets this account see it now;
-- otherwise why not. `r` is the account's receipt for the current delivery
-- version, or null.
create or replace function public.platform_popup_due(
  c public.platform_popup_campaigns, r public.platform_popup_receipts, p_user uuid, p_zone text, p_now timestamptz)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  local_now timestamp := p_now at time zone p_zone;
  today date := (p_now at time zone p_zone)::date;
  d jsonb := c.delivery;
  shown integer := coalesce(r.shown_count, 0);
  -- A snooze that has run out: one more showing is owed.
  owed boolean := r.snoozed_until is not null and r.snoozed_until <= p_now;
  created timestamptz;
  age numeric;
begin
  if r.snoozed_until is not null and r.snoozed_until > p_now then return 'snoozed'; end if;
  if c.mode in ('once', 'test') or (c.mode = 'contextual' and coalesce(d ->> 'repeat', 'once') <> 'daily') then
    return case when shown > 0 and not owed then 'shown' end;
  end if;
  if c.mode = 'welcome' then
    if shown > 0 and not owed then return 'shown'; end if;
    if shown = 0 then
      select u.created_at into created from auth.users u where u.id = p_user;
      age := extract(epoch from p_now - created) / 86400;
      if age < public.platform_popup_int(d -> 'minAccountAgeDays', 0, 0, 59)
         or age > public.platform_popup_int(d -> 'maxAccountAgeDays', 7, 1, 60) then
        return 'not_new';
      end if;
    end if;
    return null;
  end if;
  if c.mode in ('daily', 'contextual') then
    return case when r.last_shown_day = today and not owed then 'shown_today' end;
  end if;
  if c.mode = 'window' then
    if not public.platform_popup_in_window(d, local_now) then return 'outside_window'; end if;
    return case when r.last_shown_day = today and not owed then 'shown_today' end;
  end if;
  if c.mode = 'until_ack' then
    if r.acknowledged_at is not null then return 'acknowledged'; end if;
    if owed then return null; end if;
    if shown >= public.platform_popup_int(d -> 'maxShows', 5, 2, 10) then return 'max_shows'; end if;
    if r.last_shown_at > p_now - make_interval(hours => public.platform_popup_int(d -> 'reofferHours', 20, 4, 168)) then
      return 'too_soon';
    end if;
    return null;
  end if;
  return 'unknown_mode';
end
$$;

-- Null when the account's limits allow another popup of this priority now;
-- otherwise 'gap' or 'capped'. Test campaigns neither count nor are limited.
create or replace function public.platform_popup_capped(
  p_user uuid, p_priority text, p_campaign uuid, p_zone text, p_now timestamptz)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cfg public.platform_popup_config;
  today date := (p_now at time zone p_zone)::date;
  cls text := case when p_priority in ('low', 'normal') then 'normal' else p_priority end;
  cap integer;
  gap interval;
begin
  select * into cfg from public.platform_popup_config where id;
  cap := case cls when 'normal' then coalesce(cfg.daily_cap_normal, 1) when 'high' then coalesce(cfg.daily_cap_high, 1)
              else coalesce(cfg.daily_cap_critical, 2) end;
  gap := case when p_priority = 'critical' then interval '5 minutes'
              else make_interval(mins => coalesce(cfg.min_gap_minutes, 30)) end;
  if exists (select 1 from public.platform_popup_receipts r
               join public.platform_popup_campaigns x on x.id = r.campaign_id
              where r.user_id = p_user and r.campaign_id <> p_campaign and x.mode <> 'test'
                and r.last_shown_at > p_now - gap) then
    return 'gap';
  end if;
  if cap = 0 then return 'capped'; end if;
  if (select count(distinct r.campaign_id) from public.platform_popup_receipts r
        join public.platform_popup_campaigns x on x.id = r.campaign_id
       where r.user_id = p_user and r.campaign_id <> p_campaign and x.mode <> 'test'
         and r.last_shown_day = today and r.last_shown_at > p_now - interval '36 hours'
         and (case when x.priority in ('low', 'normal') then 'normal' else x.priority end) = cls) >= cap then
    return 'capped';
  end if;
  return null;
end
$$;

-- What's wrong with a button, or null. The Admin API checks every rule
-- (src/lib/popups/schema.ts); this is the second fence for what matters to
-- safety: known actions and https-only links. A draft may leave a label or
-- a destination empty for now, never fill it with something unsafe.
create or replace function public.platform_popup_action_problem(a jsonb, p_draft boolean default false)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when a is null or jsonb_typeof(a) <> 'object' then 'Unreadable button.'
    when coalesce(a ->> 'kind', '') not in ('acknowledge', 'close', 'navigate', 'open_appearance', 'open_capture', 'open_help',
         'open_announcement', 'open_changelog', 'external', 'youtube', 'submit', 'remind_later', 'remind_tomorrow',
         'watch_later', 'dismiss_forever') then 'Unknown button action.'
    when char_length(coalesce(a ->> 'label', '')) > 32 then 'Button labels are up to 32 characters.'
    when not p_draft and char_length(btrim(coalesce(a ->> 'label', ''))) < 1 then 'Every button needs a label.'
    when a ->> 'kind' = 'external' and (not p_draft or coalesce(a ->> 'target', '') <> '')
         and (coalesce(a ->> 'target', '') !~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[^\s"''<>\\]*)?$'
              or char_length(a ->> 'target') > 300) then 'Links must be https:// addresses.'
    when a ->> 'kind' = 'navigate' and (not p_draft or coalesce(a ->> 'target', '') <> '')
         and coalesce(a ->> 'target', '') !~ '^[a-zA-Z]{2,40}$' then 'Choose the page it opens.'
    when a ->> 'kind' = 'open_announcement' and (not p_draft or coalesce(a ->> 'target', '') <> '')
         and coalesce(a ->> 'target', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         then 'Choose the announcement it opens.'
    when a ->> 'kind' = 'open_changelog' and (not p_draft or coalesce(a ->> 'target', '') <> '')
         and coalesce(a ->> 'target', '') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then 'Choose the changelog entry it opens.'
    else null
  end
$$;

-- What's wrong with a campaign's content, or null. With `p_draft`, only what
-- would be unsafe or unreadable: a draft may be unfinished.
create or replace function public.platform_popup_definition_problem(p jsonb, p_draft boolean default false)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  b jsonb;
  o jsonb;
  m jsonb;
  a jsonb;
  ids text[] := '{}';
  options text[];
  questions integer := 0;
  problem text;
  headline text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return 'The campaign has no content.'; end if;
  if (p ->> 'v') is distinct from '1' then return 'Unknown campaign format.'; end if;
  if octet_length(p::text) > 32000 then return 'The campaign is too large.'; end if;
  if jsonb_typeof(p -> 'content') is distinct from 'object' or jsonb_typeof(p -> 'design') is distinct from 'object'
     or jsonb_typeof(p -> 'actions') is distinct from 'object' or jsonb_typeof(p -> 'dismissal') is distinct from 'object' then
    return 'The campaign is incomplete.';
  end if;
  headline := btrim(coalesce(p #>> '{content,headline}', ''));
  if jsonb_typeof(p #> '{content,headline}') is distinct from 'string' or char_length(headline) > 90
     or (not p_draft and char_length(headline) < 3) then
    return 'Give it a headline of 3 to 90 characters.';
  end if;
  if jsonb_typeof(p #> '{content,blocks}') is distinct from 'array' or jsonb_array_length(p #> '{content,blocks}') > 12 then
    return 'A campaign holds up to 12 blocks.';
  end if;
  for b in select value from jsonb_array_elements(p #> '{content,blocks}') loop
    if jsonb_typeof(b) <> 'object' or coalesce(b ->> 'id', '') !~ '^[a-z0-9]{1,12}$' or (b ->> 'id') = any (ids) then
      return 'Every block needs an id of its own.';
    end if;
    ids := ids || (b ->> 'id');
    if coalesce(b ->> 'type', '') not in ('heading', 'paragraph', 'list', 'callout', 'divider', 'image', 'poll', 'rating',
                                          'countdown', 'button') then
      return 'Unknown block.';
    end if;
    if b ->> 'type' = 'image' and coalesce(b #>> '{media,path}', '') !~ '^campaigns/[0-9a-f-]{36}\.(webp|png|jpg|gif)$' then
      return 'Images must be uploaded in Popup Studio.';
    end if;
    if b ->> 'type' = 'button' then
      problem := public.platform_popup_action_problem(b -> 'action', p_draft);
      if problem is not null then return problem; end if;
    end if;
    if b ->> 'type' = 'poll' then
      if jsonb_typeof(b -> 'options') is distinct from 'array' or jsonb_array_length(b -> 'options') > 8
         or (not p_draft and jsonb_array_length(b -> 'options') < 2) then
        return 'A poll needs 2 to 8 answers.';
      end if;
      options := '{}';
      for o in select value from jsonb_array_elements(b -> 'options') loop
        if coalesce(o ->> 'id', '') !~ '^[a-z0-9]{1,12}$' or (o ->> 'id') = any (options)
           or char_length(coalesce(o ->> 'label', '')) > 80
           or (not p_draft and char_length(btrim(coalesce(o ->> 'label', ''))) < 1) then
          return 'Each poll answer needs a label and an id of its own.';
        end if;
        options := options || (o ->> 'id');
      end loop;
    end if;
    if b ->> 'type' = 'rating' and coalesce(b ->> 'scale', '') not in ('stars', 'emoji', 'yesno') then
      return 'Unknown rating scale.';
    end if;
    if b ->> 'type' in ('poll', 'rating') then questions := questions + 1; end if;
  end loop;
  if questions > 4 then return 'A campaign asks up to 4 questions.'; end if;
  m := p #> '{content,media}';
  if m is not null and jsonb_typeof(m) <> 'null' then
    if coalesce(m ->> 'kind', '') in ('image', 'gif') then
      if (not p_draft or jsonb_typeof(m -> 'media') = 'object') and coalesce(m #>> '{media,path}', '') !~ '^campaigns/[0-9a-f-]{36}\.(webp|png|jpg|gif)$' then
        return 'Images must be uploaded in Popup Studio.';
      end if;
    elsif m ->> 'kind' = 'youtube' then
      if (not p_draft or jsonb_typeof(m -> 'video') = 'object') and coalesce(m #>> '{video,id}', '') !~ '^[A-Za-z0-9_-]{11}$' then
        return 'Add a YouTube video link.';
      end if;
      if jsonb_typeof(m #> '{video,start}') = 'number'
         and ((m #>> '{video,start}')::numeric < 0 or (m #>> '{video,start}')::numeric > 43200) then
        return 'The start time must be within 12 hours.';
      end if;
      if m ->> 'poster' = 'media' and (not p_draft or jsonb_typeof(m -> 'posterMedia') = 'object')
         and coalesce(m #>> '{posterMedia,path}', '') !~ '^campaigns/[0-9a-f-]{36}\.(webp|png|jpg|gif)$' then
        return 'Upload the poster image in Popup Studio.';
      end if;
    elsif coalesce(m ->> 'kind', '') <> 'illustration' then
      return 'Unknown media.';
    end if;
  end if;
  for a in select value from jsonb_each(p -> 'actions') loop
    if jsonb_typeof(a) <> 'null' then
      problem := public.platform_popup_action_problem(a, p_draft);
      if problem is not null then return problem; end if;
    end if;
  end loop;
  return null;
end
$$;

-- Votes per option for a poll (with the number of people who voted).
create or replace function public.platform_popup_poll_results(p_campaign uuid, p_block text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'total', (select count(*) from public.platform_popup_responses r where r.campaign_id = p_campaign and r.block_id = p_block),
    'counts', coalesce((select jsonb_object_agg(x.choice, x.n) from (
        select c.choice, count(*) as n
          from public.platform_popup_responses r
          cross join lateral jsonb_array_elements_text(case when jsonb_typeof(r.answer -> 'choices') = 'array'
                                                            then r.answer -> 'choices' else '[]'::jsonb end) as c(choice)
         where r.campaign_id = p_campaign and r.block_id = p_block
         group by c.choice) x), '{}'::jsonb))
$$;

-- The campaign as a student's app receives it: what it renders and how it
-- is delivered. Never the internal name, the audience or who wrote it.
create or replace function public.platform_popup_student_json(c public.platform_popup_campaigns, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'deliveryVersion', c.delivery_version, 'revision', c.revision,
    'priority', c.priority, 'mode', c.mode, 'interrupt', public.platform_popup_interrupt(c),
    'definition', c.definition,
    'linkedAnnouncementId', (select a.id from public.platform_announcements a
                              where a.id = c.linked_announcement_id and a.status = 'published' and a.starts_at <= now()),
    'linkedChangelogSlug', (select e.slug from public.platform_changelog_entries e
                             where e.id = c.linked_changelog_id and e.status = 'published' and e.published_at <= now()),
    'receipt', (select jsonb_build_object('shownCount', r.shown_count, 'snoozeCount', r.snooze_count)
                  from public.platform_popup_receipts r
                 where r.campaign_id = c.id and r.user_id = p_user and r.delivery_version = c.delivery_version),
    'responses', coalesce((select jsonb_object_agg(x.block_id, x.answer) from public.platform_popup_responses x
                            where x.campaign_id = c.id and x.user_id = p_user), '{}'::jsonb),
    'results', coalesce((select jsonb_object_agg(b ->> 'id', public.platform_popup_poll_results(c.id, b ->> 'id'))
                           from jsonb_array_elements(c.definition #> '{content,blocks}') b
                          where b ->> 'type' = 'poll' and b ->> 'results' = 'after_vote'
                            and exists (select 1 from public.platform_popup_responses x
                                         where x.campaign_id = c.id and x.user_id = p_user and x.block_id = b ->> 'id')), '{}'::jsonb))
$$;

-- Counts from receipts: what the analytics and the list show.
create or replace function public.platform_popup_figures(p_campaign uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'reached', count(*) filter (where r.shown_count > 0),
    'impressions', coalesce(sum(r.shown_count), 0),
    'acknowledged', count(r.acknowledged_at),
    'primary', count(r.primary_at),
    'secondary', count(r.secondary_at),
    'postVideo', count(r.post_video_at),
    'completed', count(r.completed_at),
    'dismissed', count(r.dismissed_at),
    'snoozedAccounts', count(*) filter (where r.snooze_count > 0),
    'snoozes', coalesce(sum(r.snooze_count), 0),
    'watchLater', count(r.watch_later_at),
    'responded', count(r.responded_at),
    'videoRequested', count(r.video_requested_at),
    'videoStarted', count(r.video_started_at),
    'videoEnded', count(r.video_ended_at),
    'videoFailed', count(r.video_failed_at),
    'videoExternal', count(r.video_external_at))
  from public.platform_popup_receipts r
  where r.campaign_id = p_campaign
$$;

-- The figures for a list row: from receipts, or from the totals kept when
-- an old campaign's per-student rows were removed.
create or replace function public.platform_popup_brief(c public.platform_popup_campaigns)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name,
    'headline', c.definition #>> '{content,headline}',
    'category', c.definition #>> '{content,category}',
    'mediaKind', c.definition #>> '{content,media,kind}',
    'layout', c.definition #>> '{design,layout}',
    'status', c.status, 'state', public.platform_popup_state(c), 'priority', c.priority, 'mode', c.mode,
    'audienceType', coalesce(c.audience ->> 'type', 'all'),
    'startsAt', c.starts_at, 'endsAt', c.ends_at, 'revision', c.revision, 'deliveryVersion', c.delivery_version,
    'createdAt', c.created_at, 'updatedAt', c.updated_at, 'publishedAt', c.published_at, 'templateKey', c.template_key,
    'figures', case
      when c.compacted_at is not null then c.stats_archive -> 'totals'
      when c.published_at is null and c.mode <> 'test' then null
      else public.platform_popup_figures(c.id) end)
$$;

-- Everything the editor needs about one campaign.
create or replace function public.platform_popup_admin_json(c public.platform_popup_campaigns)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'status', c.status, 'state', public.platform_popup_state(c),
    'priority', c.priority, 'mode', c.mode, 'definition', c.definition, 'audience', c.audience, 'delivery', c.delivery,
    'startsAt', c.starts_at, 'endsAt', c.ends_at, 'revision', c.revision, 'deliveryVersion', c.delivery_version,
    'publishedRevision', c.published_revision, 'templateKey', c.template_key,
    'linkedAnnouncementId', c.linked_announcement_id, 'linkedChangelogId', c.linked_changelog_id,
    'createdAt', c.created_at, 'updatedAt', c.updated_at, 'publishedAt', c.published_at,
    'pausedAt', c.paused_at, 'endedAt', c.ended_at, 'archivedAt', c.archived_at, 'compactedAt', c.compacted_at,
    'createdByEmail', (select u.email from auth.users u where u.id = c.created_by),
    'updatedByEmail', (select u.email from auth.users u where u.id = c.updated_by),
    'problem', public.platform_popup_definition_problem(c.definition))
$$;

-- How many accounts an audience reaches today, as far as the database can
-- tell: an estimate, never a promise that they'll open the app.
create or replace function public.platform_popup_estimate(p_audience jsonb, p_mode text, p_delivery jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  kind text := coalesce(p_audience ->> 'type', 'all');
  days integer;
  n bigint;
  notes text[] := '{}';
  basis text;
begin
  if p_mode = 'test' or kind = 'test_accounts' then
    select count(*) into n from public.platform_popup_test_accounts;
    return jsonb_build_object('estimate', n, 'basis', 'Accounts on the test list', 'notes', '[]'::jsonb);
  end if;
  -- Eligible accounts: not suspended, and not Super Admins (they open the Admin Center, never the app).
  if kind = 'accounts' then
    select count(*) into n from auth.users u
     where jsonb_typeof(p_audience -> 'accounts') = 'array' and (p_audience -> 'accounts') ? u.id::text
       and (u.banned_until is null or u.banned_until <= now());
    basis := 'The accounts chosen, those that still exist and aren''t suspended';
  elsif kind = 'new' or p_mode = 'welcome' then
    days := case when p_mode = 'welcome' then public.platform_popup_int(p_delivery -> 'maxAccountAgeDays', 7, 1, 60)
                 else public.platform_popup_int(p_audience -> 'withinDays', 14, 1, 90) end;
    select count(*) into n from auth.users u
     where u.created_at > now() - make_interval(days => days) and (u.banned_until is null or u.banned_until <= now())
       and not exists (select 1 from public.platform_admin_memberships m where m.user_id = u.id and m.role = 'super_admin');
    basis := format('Accounts created in the last %s days. New accounts keep arriving while it runs', days);
  elsif kind = 'active' then
    days := public.platform_popup_int(p_audience -> 'days', 7, 1, 365);
    select count(*) into n from public.platform_last_active l join auth.users u on u.id = l.user_id
     where l.active_at > now() - make_interval(days => days) and (u.banned_until is null or u.banned_until <= now());
    basis := format('Accounts seen in the app in the last %s days', days);
  elsif kind = 'inactive' then
    days := public.platform_popup_int(p_audience -> 'days', 14, 1, 365);
    select count(*) into n from auth.users u
      left join public.platform_last_active l on l.user_id = u.id
     where l.active_at <= now() - make_interval(days => days) and (u.banned_until is null or u.banned_until <= now());
    basis := format('Accounts not seen for %s days or more. They see it only if they come back while it runs', days);
  else
    select count(*) into n from auth.users u
     where (u.banned_until is null or u.banned_until <= now())
       and not exists (select 1 from public.platform_admin_memberships m where m.user_id = u.id and m.role = 'super_admin');
    basis := 'Every account that isn''t suspended, Super Admins left out';
  end if;
  if jsonb_typeof(p_audience -> 'platforms') = 'array' and jsonb_array_length(p_audience -> 'platforms') > 0 then
    notes := notes || 'Counted before the platform filter: an app says which platform it is when it opens.'::text;
  end if;
  if jsonb_typeof(p_audience -> 'examYears') = 'array' and jsonb_array_length(p_audience -> 'examYears') > 0 then
    notes := notes || 'Counted before the exam-year filter, which is read from each student''s profile when their app opens.'::text;
  end if;
  return jsonb_build_object('estimate', n, 'basis', basis, 'notes', to_jsonb(notes));
end
$$;

-- Keeps the newest 30 copies of what students saw.
create or replace function public.platform_popup_snapshot(c public.platform_popup_campaigns, p_reason text, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.platform_popup_revisions (campaign_id, revision, delivery_version, reason, snapshot, created_by)
  values (c.id, c.revision, c.delivery_version, p_reason, jsonb_build_object(
    'name', c.name, 'priority', c.priority, 'mode', c.mode, 'definition', c.definition, 'audience', c.audience,
    'delivery', c.delivery, 'startsAt', c.starts_at, 'endsAt', c.ends_at), p_actor);
  delete from public.platform_popup_revisions v
   where v.campaign_id = c.id
     and v.id not in (select x.id from public.platform_popup_revisions x where x.campaign_id = c.id order by x.id desc limit 30);
end
$$;

-- Each block's answers, for the results page and for the totals kept after
-- compaction. Counts only: no account, no text.
create or replace function public.platform_popup_block_figures(c public.platform_popup_campaigns)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.b ->> 'id', 'type', e.b ->> 'type', 'question', e.b ->> 'question', 'scale', e.b ->> 'scale',
      'options', e.b -> 'options', 'multiple', e.b -> 'multiple',
      'total', (select count(*) from public.platform_popup_responses x where x.campaign_id = c.id and x.block_id = e.b ->> 'id'),
      'counts', case when e.b ->> 'type' = 'poll' then public.platform_popup_poll_results(c.id, e.b ->> 'id') -> 'counts'
                     else coalesce((select jsonb_object_agg(y.v, y.n) from (
                            select x.answer ->> 'value' as v, count(*) as n from public.platform_popup_responses x
                             where x.campaign_id = c.id and x.block_id = e.b ->> 'id' and x.answer ? 'value'
                             group by 1) y), '{}'::jsonb) end,
      'average', case when e.b ->> 'type' = 'rating' and e.b ->> 'scale' in ('stars', 'emoji') then
                   (select round(avg((x.answer ->> 'value')::numeric), 2) from public.platform_popup_responses x
                     where x.campaign_id = c.id and x.block_id = e.b ->> 'id' and jsonb_typeof(x.answer -> 'value') = 'number') end,
      'texts', (select count(*) from public.platform_popup_responses x
                 where x.campaign_id = c.id and x.block_id = e.b ->> 'id' and coalesce(x.answer ->> 'text', '') <> ''))
    order by e.n), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(c.definition #> '{content,blocks}') = 'array'
                                 then c.definition #> '{content,blocks}' else '[]'::jsonb end) with ordinality as e(b, n)
  where e.b ->> 'type' in ('poll', 'rating')
$$;

create or replace function public.platform_popup_config_json(cfg public.platform_popup_config)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'paused', coalesce(cfg.paused, false), 'pauseReason', cfg.pause_reason, 'pausedAt', cfg.paused_at,
    'pausedByEmail', (select u.email from auth.users u where u.id = cfg.paused_by),
    'dailyCapNormal', coalesce(cfg.daily_cap_normal, 1), 'dailyCapHigh', coalesce(cfg.daily_cap_high, 1),
    'dailyCapCritical', coalesce(cfg.daily_cap_critical, 2), 'minGapMinutes', coalesce(cfg.min_gap_minutes, 30),
    'updatedAt', cfg.updated_at)
$$;

-- 5. The Admin Center (service role only) ─────────────────────────────

-- Popup Studio's front page: figures, one page of campaigns, what's coming
-- up, what needs attention and the latest administrative actions.
create or replace function public.platform_admin_popups(
  p_actor uuid, p_filters jsonb default '{}'::jsonb, p_limit integer default 25, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
  st text := coalesce(nullif(p_filters ->> 'state', ''), 'all');
  q text := lower(nullif(btrim(coalesce(p_filters ->> 'q', '')), ''));
  pr text := nullif(p_filters ->> 'priority', '');
  lim integer := greatest(1, least(coalesce(p_limit, 25), 50));
  off integer := greatest(0, coalesce(p_offset, 0));
  cfg public.platform_popup_config;
  t timestamptz := now();
begin
  if st not in ('all', 'live', 'scheduled', 'draft', 'paused', 'ended', 'archived') then
    raise exception 'platform:invalid' using detail = 'Unknown state.';
  end if;
  if pr is not null and pr not in ('low', 'normal', 'high', 'critical') then
    raise exception 'platform:invalid' using detail = 'Unknown priority.';
  end if;
  select * into cfg from public.platform_popup_config where id;
  return jsonb_build_object(
    'generatedAt', t,
    'config', public.platform_popup_config_json(cfg),
    'counts', coalesce((select jsonb_object_agg(x.s, x.n) from (
        select public.platform_popup_state(c) as s, count(*) as n from public.platform_popup_campaigns c group by 1) x), '{}'::jsonb),
    'summary', jsonb_build_object(
      'campaigns', (select count(*) from public.platform_popup_campaigns c where c.status <> 'archived'),
      'reached', (select count(distinct r.user_id) from public.platform_popup_receipts r
                    join public.platform_popup_campaigns c on c.id = r.campaign_id
                   where r.shown_count > 0 and c.mode <> 'test'),
      'reached30', (select count(distinct r.user_id) from public.platform_popup_receipts r
                      join public.platform_popup_campaigns c on c.id = r.campaign_id
                     where r.shown_count > 0 and c.mode <> 'test' and r.last_shown_at > t - interval '30 days'),
      'shown7', (select count(*) from public.platform_popup_receipts r join public.platform_popup_campaigns c on c.id = r.campaign_id
                  where c.mode <> 'test' and r.last_shown_at > t - interval '7 days'),
      'clicked7', (select count(*) from public.platform_popup_receipts r join public.platform_popup_campaigns c on c.id = r.campaign_id
                    where c.mode <> 'test' and (r.primary_at > t - interval '7 days' or r.secondary_at > t - interval '7 days')),
      'dismissed7', (select count(*) from public.platform_popup_receipts r join public.platform_popup_campaigns c on c.id = r.campaign_id
                      where c.mode <> 'test' and r.dismissed_at > t - interval '7 days'),
      'responses7', (select count(*) from public.platform_popup_responses x join public.platform_popup_campaigns c on c.id = x.campaign_id
                      where c.mode <> 'test' and x.updated_at > t - interval '7 days')),
    'total', (select count(*) from public.platform_popup_campaigns c
               where (case st when 'all' then c.status <> 'archived'
                              when 'ended' then public.platform_popup_state(c) in ('ended', 'expired')
                              else public.platform_popup_state(c) = st end)
                 and (pr is null or c.priority = pr)
                 and (q is null or position(q in lower(c.name)) > 0
                      or position(q in lower(coalesce(c.definition #>> '{content,headline}', ''))) > 0)),
    'items', coalesce((select jsonb_agg(public.platform_popup_brief(x.c) order by x.o, (x.c).updated_at desc) from (
        select c, case public.platform_popup_state(c) when 'live' then 0 when 'scheduled' then 1 when 'paused' then 2
                      when 'draft' then 3 when 'expired' then 4 when 'ended' then 4 else 5 end as o
          from public.platform_popup_campaigns c
         where (case st when 'all' then c.status <> 'archived'
                        when 'ended' then public.platform_popup_state(c) in ('ended', 'expired')
                        else public.platform_popup_state(c) = st end)
           and (pr is null or c.priority = pr)
           and (q is null or position(q in lower(c.name)) > 0
                or position(q in lower(coalesce(c.definition #>> '{content,headline}', ''))) > 0)
         order by 2, c.updated_at desc
         limit lim offset off) x), '[]'::jsonb),
    'limit', lim,
    'offset', off,
    'upcoming', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'priority', c.priority,
                            'startsAt', c.starts_at, 'endsAt', c.ends_at) order by c.starts_at)
                           from (select * from public.platform_popup_campaigns x
                                  where x.status = 'published' and x.starts_at > t order by x.starts_at limit 6) c), '[]'::jsonb),
    'attention', coalesce((select jsonb_agg(a.j order by a.o, a.at) from (
        select 0 as o, cfg.paused_at as at, jsonb_build_object('kind', 'paused_all', 'at', cfg.paused_at, 'reason', cfg.pause_reason) as j
         where cfg.paused
        union all
        select 1, c.ends_at, jsonb_build_object('kind', 'critical_live', 'id', c.id, 'name', c.name, 'at', c.ends_at)
          from public.platform_popup_campaigns c
         where c.status = 'published' and c.priority = 'critical' and c.starts_at <= t and (c.ends_at is null or c.ends_at > t)
        union all
        select 2, c.ends_at, jsonb_build_object('kind', 'video_failing', 'id', c.id, 'name', c.name, 'count', f.n)
          from public.platform_popup_campaigns c
          cross join lateral (select count(*) as n from public.platform_popup_receipts r
                               where r.campaign_id = c.id and r.video_failed_at is not null) f
         where c.status = 'published' and f.n >= 3
        union all
        select 3, c.ends_at, jsonb_build_object('kind', 'ending_soon', 'id', c.id, 'name', c.name, 'at', c.ends_at)
          from public.platform_popup_campaigns c
         where c.status = 'published' and c.starts_at <= t and c.ends_at > t and c.ends_at <= t + interval '48 hours'
        union all
        select 4, c.paused_at, jsonb_build_object('kind', 'paused_long', 'id', c.id, 'name', c.name, 'at', c.paused_at)
          from public.platform_popup_campaigns c
         where c.status = 'paused' and c.paused_at < t - interval '3 days' and (c.ends_at is null or c.ends_at > t)
        limit 10) a), '[]'::jsonb),
    'activity', coalesce((select jsonb_agg(jsonb_build_object(
          'id', l.id, 'action', l.action, 'targetType', l.target_type, 'targetId', l.target_id, 'reason', l.reason,
          'metadata', l.metadata, 'createdAt', l.created_at, 'actorRole', l.actor_role,
          'actorEmail', (select u.email from auth.users u where u.id = l.actor_id)) order by l.id desc)
        from (select * from public.platform_admin_audit_log a
               where a.action like 'popup%' order by a.id desc limit 8) l), '[]'::jsonb));
end
$$;

-- One campaign for the editor, with its history, the copies students saw,
-- tests sent, what it may link to, the test accounts and its reach estimate.
create or replace function public.platform_admin_popup_get(p_actor uuid, p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
  c public.platform_popup_campaigns;
begin
  select * into c from public.platform_popup_campaigns where id = p_id;
  if c.id is null then
    raise exception 'platform:not_found' using detail = 'No campaign with that id.';
  end if;
  return public.platform_popup_admin_json(c) || jsonb_build_object(
    'estimate', public.platform_popup_estimate(c.audience, c.mode, c.delivery),
    'history', public.platform_history('popup', c.id::text, 40),
    'revisions', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'revision', v.revision, 'deliveryVersion', v.delivery_version,
                     'reason', v.reason, 'createdAt', v.created_at,
                     'actorEmail', (select u.email from auth.users u where u.id = v.created_by)) order by v.id desc)
                   from public.platform_popup_revisions v where v.campaign_id = c.id), '[]'::jsonb),
    'tests', coalesce((select jsonb_agg(jsonb_build_object('userId', x.user_id, 'email', u.email, 'revision', x.revision,
                 'sentAt', x.created_at, 'expiresAt', x.expires_at, 'shownAt', x.shown_at) order by x.created_at desc)
               from public.platform_popup_tests x join auth.users u on u.id = x.user_id where x.campaign_id = c.id), '[]'::jsonb),
    'testAccounts', coalesce((select jsonb_agg(jsonb_build_object('userId', t.user_id, 'email', u.email, 'label', t.label,
                       'role', (select m.role from public.platform_admin_memberships m where m.user_id = t.user_id)) order by u.email)
                     from public.platform_popup_test_accounts t join auth.users u on u.id = t.user_id), '[]'::jsonb),
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('userId', u.id, 'email', u.email) order by u.email)
                 from auth.users u
                where jsonb_typeof(c.audience -> 'accounts') = 'array' and (c.audience -> 'accounts') ? u.id::text), '[]'::jsonb),
    'linkable', jsonb_build_object(
      'announcements', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title) order by a.starts_at desc)
                        from (select * from public.platform_announcements x where x.status = 'published'
                               order by x.starts_at desc limit 30) a), '[]'::jsonb),
      'changelog', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'slug', e.slug, 'title', e.title) order by e.published_at desc)
                    from (select * from public.platform_changelog_entries x where x.status = 'published'
                           order by x.published_at desc limit 30) e), '[]'::jsonb)),
    'overlaps', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'priority', o.priority,
                   'mode', o.mode, 'state', public.platform_popup_state(o), 'startsAt', o.starts_at, 'endsAt', o.ends_at) order by o.starts_at)
                 from public.platform_popup_campaigns o
                where o.id <> c.id and o.status in ('published', 'paused') and o.mode <> 'test'
                  and (o.ends_at is null or o.ends_at > now())
                  and (c.ends_at is null or o.starts_at < c.ends_at)), '[]'::jsonb));
end
$$;

-- Creates a draft (no id) or saves one. `p_expected_revision` is the
-- revision the editor started from: someone else's save in between is a
-- conflict, never overwritten silently. A campaign that has been published
-- needs popups.publish, and stays complete; a draft may be unfinished.
create or replace function public.platform_admin_popup_save(
  p_actor uuid, p_id uuid, p_fields jsonb, p_expected_revision integer default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
  c public.platform_popup_campaigns;
  nm text := public.platform_clean(p_fields ->> 'name');
  pr text := coalesce(nullif(p_fields ->> 'priority', ''), 'normal');
  md text := coalesce(nullif(p_fields ->> 'mode', ''), 'once');
  def jsonb := p_fields -> 'definition';
  aud jsonb := coalesce(p_fields -> 'audience', '{"type": "all"}'::jsonb);
  del jsonb := coalesce(p_fields -> 'delivery', '{}'::jsonb);
  tk text := nullif(p_fields ->> 'templateKey', '');
  la uuid := nullif(p_fields ->> 'linkedAnnouncementId', '')::uuid;
  lc uuid := nullif(p_fields ->> 'linkedChangelogId', '')::uuid;
  starts timestamptz := nullif(p_fields ->> 'startsAt', '')::timestamptz;
  ends timestamptz := nullif(p_fields ->> 'endsAt', '')::timestamptz;
  problem text;
  live boolean;
  last_audit timestamptz;
begin
  if nm is null or char_length(nm) not between 3 and 120 then
    raise exception 'platform:invalid' using detail = 'Name the campaign in 3 to 120 characters. Students never see the name.';
  end if;
  if pr not in ('low', 'normal', 'high', 'critical') then
    raise exception 'platform:invalid' using detail = 'Unknown priority.';
  end if;
  if md not in ('once', 'daily', 'until_ack', 'welcome', 'window', 'contextual', 'test') then
    raise exception 'platform:invalid' using detail = 'Unknown delivery mode.';
  end if;
  if jsonb_typeof(aud) <> 'object' or coalesce(aud ->> 'type', '') not in ('all', 'new', 'active', 'inactive', 'accounts', 'test_accounts')
     or (jsonb_typeof(aud -> 'accounts') = 'array' and jsonb_array_length(aud -> 'accounts') > 500)
     or octet_length(aud::text) > 24000 then
    raise exception 'platform:invalid' using detail = 'Unreadable audience.';
  end if;
  if jsonb_typeof(del) <> 'object' or octet_length(del::text) > 4000 then
    raise exception 'platform:invalid' using detail = 'Unreadable delivery settings.';
  end if;
  if tk is not null and tk !~ '^[a-z][a-z0-9_]{1,40}$' then
    raise exception 'platform:invalid' using detail = 'Unknown template.';
  end if;
  if ends is not null and starts is not null and ends <= starts then
    raise exception 'platform:invalid' using detail = 'The end has to come after the start.';
  end if;
  if la is not null and not exists (select 1 from public.platform_announcements a where a.id = la) then
    raise exception 'platform:invalid' using detail = 'That announcement no longer exists.';
  end if;
  if lc is not null and not exists (select 1 from public.platform_changelog_entries e where e.id = lc) then
    raise exception 'platform:invalid' using detail = 'That changelog entry no longer exists.';
  end if;

  if p_id is null then
    problem := public.platform_popup_definition_problem(def, true);
    if problem is not null then raise exception 'platform:invalid' using detail = problem; end if;
    insert into public.platform_popup_campaigns
      (name, priority, mode, definition, audience, delivery, template_key, linked_announcement_id, linked_changelog_id,
       starts_at, ends_at, created_by, updated_by)
    values (nm, pr, md, def, aud, del, tk, la, lc, starts, ends, p_actor, p_actor)
    returning * into c;
    perform public.platform_audit(p_actor, role, 'popup.created', 'popup', c.id::text, null,
      jsonb_build_object('name', c.name, 'template', tk));
    return public.platform_popup_admin_json(c) || jsonb_build_object('estimate', public.platform_popup_estimate(c.audience, c.mode, c.delivery));
  end if;

  select * into c from public.platform_popup_campaigns where id = p_id for update;
  if c.id is null then
    raise exception 'platform:not_found' using detail = 'No campaign with that id.';
  end if;
  if c.status = 'archived' then
    raise exception 'platform:invalid' using detail = 'Restore it as a draft before editing.';
  end if;
  if p_expected_revision is not null and p_expected_revision <> c.revision then
    raise exception 'platform:conflict'
      using detail = format('Someone saved this campaign after you opened it (it is now at revision %s). Load their version, or save yours over it.', c.revision);
  end if;
  live := c.status <> 'draft';
  problem := public.platform_popup_definition_problem(def, not live);
  if problem is not null then raise exception 'platform:invalid' using detail = problem; end if;
  if live then
    -- Editing what students may already be seeing is publishing.
    perform public.platform_assert(p_actor, 'popups.publish');
    if pr = 'critical' and c.priority <> 'critical' then
      perform public.platform_assert(p_actor, 'popups.critical.publish');
    end if;
    if c.status in ('published', 'paused') then
      -- A start that has passed can't move; a scheduled one can, but not into the past.
      starts := case when c.starts_at <= now() then c.starts_at else greatest(coalesce(starts, c.starts_at), now()) end;
      if ends is not null and ends <= greatest(starts, now()) then
        raise exception 'platform:invalid' using detail = 'The end has to be in the future.';
      end if;
    else
      starts := c.starts_at;
      if ends is not null and ends <= starts then
        raise exception 'platform:invalid' using detail = 'The end has to come after the start.';
      end if;
    end if;
  end if;
  update public.platform_popup_campaigns
     set name = nm, priority = pr, mode = md, definition = def, audience = aud, delivery = del,
         template_key = coalesce(tk, template_key), linked_announcement_id = la, linked_changelog_id = lc,
         starts_at = starts, ends_at = ends, revision = revision + 1, updated_by = p_actor
   where id = p_id
  returning * into c;
  if live then
    perform public.platform_popup_snapshot(c, 'updated', p_actor);
    perform public.platform_audit(p_actor, role, 'popup.updated', 'popup', c.id::text, null,
      jsonb_build_object('name', c.name, 'status', c.status, 'revision', c.revision, 'deliveryVersion', c.delivery_version));
  else
    -- Drafts save as they're typed: one entry per administrator every ten minutes says enough.
    select max(l.created_at) into last_audit from public.platform_admin_audit_log l
     where l.target_type = 'popup' and l.target_id = p_id::text and l.actor_id = p_actor and l.action = 'popup.updated';
    if last_audit is null or last_audit < now() - interval '10 minutes' then
      perform public.platform_audit(p_actor, role, 'popup.updated', 'popup', c.id::text, null,
        jsonb_build_object('name', c.name, 'status', c.status, 'revision', c.revision));
    end if;
  end if;
  return public.platform_popup_admin_json(c) || jsonb_build_object('estimate', public.platform_popup_estimate(c.audience, c.mode, c.delivery));
end
$$;

-- publish       draft → published from p_starts_at (later schedules it; none is now)
-- redistribute  a campaign that has run → published as a new delivery
--               version, so everyone in the audience can see it again
-- pause/resume  published ↔ paused
-- end           published or paused → ended
-- archive       anything → archived (hidden everywhere, kept)
-- restore       archived → draft
-- `p_key` makes a retried request harmless; `p_expected_revision` makes
-- sure what is published is what the administrator last looked at.
create or replace function public.platform_admin_popup_action(
  p_actor uuid, p_id uuid, p_action text, p_starts_at timestamptz default null, p_ends_at timestamptz default null,
  p_expected_revision integer default null, p_key uuid default null, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.publish');
  c public.platform_popup_campaigns;
  starts timestamptz;
  ends timestamptz := p_ends_at;
  act text;
  was text;
  problem text;
begin
  select * into c from public.platform_popup_campaigns where id = p_id for update;
  if c.id is null then
    raise exception 'platform:not_found' using detail = 'No campaign with that id.';
  end if;
  if p_key is not null and c.last_action_key = p_key then
    return public.platform_popup_admin_json(c) || '{"repeat": true}'::jsonb;
  end if;
  if p_expected_revision is not null and p_expected_revision <> c.revision then
    raise exception 'platform:conflict'
      using detail = format('The campaign changed after you opened it (it is now at revision %s). Look at it again first.', c.revision);
  end if;
  was := public.platform_popup_state(c);
  if p_action in ('publish', 'redistribute', 'resume') and c.priority = 'critical' then
    perform public.platform_assert(p_actor, 'popups.critical.publish');
  end if;
  if p_action in ('publish', 'redistribute') then
    problem := public.platform_popup_definition_problem(c.definition, false);
    if problem is not null then raise exception 'platform:invalid' using detail = problem; end if;
    if c.mode = 'contextual' and (jsonb_typeof(c.delivery -> 'sections') is distinct from 'array'
                                  or jsonb_array_length(c.delivery -> 'sections') = 0) then
      raise exception 'platform:invalid' using detail = 'Choose at least one section of the app it opens in.';
    end if;
    if c.mode = 'window' and not (coalesce(c.delivery #>> '{window,from}', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
                                  and coalesce(c.delivery #>> '{window,to}', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
                                  and c.delivery #>> '{window,from}' <> c.delivery #>> '{window,to}') then
      raise exception 'platform:invalid' using detail = 'Set the reminder''s daily time window.';
    end if;
    if c.audience ->> 'type' = 'accounts' and (jsonb_typeof(c.audience -> 'accounts') is distinct from 'array'
                                               or jsonb_array_length(c.audience -> 'accounts') = 0) then
      raise exception 'platform:invalid' using detail = 'Choose at least one account.';
    end if;
    starts := greatest(coalesce(p_starts_at, now()), now());
    if ends is not null and ends <= starts then
      raise exception 'platform:invalid' using detail = 'The end has to come after the start.';
    end if;
  end if;

  if p_action = 'publish' then
    if c.status <> 'draft' then
      raise exception 'platform:invalid' using detail = 'Only a draft can be published. A campaign that has run is shown again as a new version.';
    end if;
    update public.platform_popup_campaigns
       set status = 'published', starts_at = starts, ends_at = ends, published_by = p_actor,
           published_at = coalesce(published_at, now()), published_revision = revision,
           paused_at = null, ended_at = null, updated_by = p_actor, last_action_key = p_key
     where id = p_id returning * into c;
    act := case when starts > now() then 'popup.scheduled' else 'popup.published' end;
    perform public.platform_popup_snapshot(c, case when starts > now() then 'scheduled' else 'published' end, p_actor);
  elsif p_action = 'redistribute' then
    if c.status not in ('published', 'paused', 'ended') and not (c.status = 'draft' and c.published_at is not null) then
      raise exception 'platform:invalid' using detail = 'Only a campaign that has been published can be shown again.';
    end if;
    update public.platform_popup_campaigns
       set status = 'published', delivery_version = delivery_version + 1, starts_at = starts, ends_at = ends,
           published_by = p_actor, published_revision = revision, paused_at = null, ended_at = null,
           updated_by = p_actor, last_action_key = p_key
     where id = p_id returning * into c;
    act := 'popup.redistributed';
    perform public.platform_popup_snapshot(c, 'redistributed', p_actor);
  elsif p_action = 'pause' and c.status = 'published' then
    update public.platform_popup_campaigns set status = 'paused', paused_at = now(), updated_by = p_actor, last_action_key = p_key
     where id = p_id returning * into c;
    act := 'popup.paused';
  elsif p_action = 'resume' and c.status = 'paused' then
    if c.ends_at is not null and c.ends_at <= now() then
      raise exception 'platform:invalid' using detail = 'Its end has passed. Show it again as a new version, or duplicate it.';
    end if;
    update public.platform_popup_campaigns set status = 'published', paused_at = null, updated_by = p_actor, last_action_key = p_key
     where id = p_id returning * into c;
    act := 'popup.resumed';
  elsif p_action = 'end' and c.status in ('published', 'paused') then
    update public.platform_popup_campaigns set status = 'ended', ended_at = now(), paused_at = null, updated_by = p_actor,
           last_action_key = p_key
     where id = p_id returning * into c;
    act := 'popup.ended';
  elsif p_action = 'archive' and c.status <> 'archived' then
    update public.platform_popup_campaigns set status = 'archived', archived_at = now(), updated_by = p_actor, last_action_key = p_key
     where id = p_id returning * into c;
    act := 'popup.archived';
  elsif p_action = 'restore' and c.status = 'archived' then
    update public.platform_popup_campaigns
       set status = 'draft', starts_at = null, ends_at = null, paused_at = null, ended_at = null, archived_at = null,
           updated_by = p_actor, last_action_key = p_key
     where id = p_id returning * into c;
    act := 'popup.restored';
  else
    raise exception 'platform:invalid' using detail = format('A campaign that is %s can''t be changed that way.', was);
  end if;
  perform public.platform_audit(p_actor, role, act, 'popup', c.id::text, p_reason,
    jsonb_build_object('name', c.name, 'from', was, 'to', public.platform_popup_state(c), 'revision', c.revision,
                       'deliveryVersion', c.delivery_version, 'priority', c.priority, 'startsAt', c.starts_at, 'endsAt', c.ends_at));
  return public.platform_popup_admin_json(c);
end
$$;

-- Only a draft that was never published can be deleted; anything students
-- may have seen is archived instead, and keeps its figures and history.
create or replace function public.platform_admin_popup_delete(p_actor uuid, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
  c public.platform_popup_campaigns;
begin
  select * into c from public.platform_popup_campaigns where id = p_id for update;
  if c.id is null then
    raise exception 'platform:not_found' using detail = 'No campaign with that id.';
  end if;
  if c.status <> 'draft' or c.published_at is not null then
    raise exception 'platform:invalid' using detail = 'It has been published. Archive it instead, which keeps its figures.';
  end if;
  delete from public.platform_popup_campaigns where id = p_id;
  perform public.platform_audit(p_actor, role, 'popup.deleted', 'popup', p_id::text, null, jsonb_build_object('name', c.name));
  return jsonb_build_object('deleted', true);
end
$$;

create or replace function public.platform_admin_popup_duplicate(p_actor uuid, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
  c public.platform_popup_campaigns;
  copy public.platform_popup_campaigns;
begin
  select * into c from public.platform_popup_campaigns where id = p_id;
  if c.id is null then
    raise exception 'platform:not_found' using detail = 'No campaign with that id.';
  end if;
  insert into public.platform_popup_campaigns
    (name, priority, mode, definition, audience, delivery, template_key, linked_announcement_id, linked_changelog_id,
     created_by, updated_by)
  values (left('Copy of ' || c.name, 120), c.priority, c.mode, c.definition, c.audience, c.delivery, c.template_key,
          c.linked_announcement_id, c.linked_changelog_id, p_actor, p_actor)
  returning * into copy;
  perform public.platform_audit(p_actor, role, 'popup.created', 'popup', copy.id::text, null,
    jsonb_build_object('name', copy.name, 'duplicateOf', c.id));
  return public.platform_popup_admin_json(copy);
end
$$;

-- Results: counts from receipts and responses, never anyone's identity.
create or replace function public.platform_admin_popup_analytics(p_actor uuid, p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.analytics.read');
  c public.platform_popup_campaigns;
  z text := 'Asia/Kolkata';
  d0 date;
  d1 date;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select * into c from public.platform_popup_campaigns where id = p_id;
  if c.id is null then
    raise exception 'platform:not_found' using detail = 'No campaign with that id.';
  end if;
  if c.compacted_at is not null then
    return jsonb_build_object('campaign', public.platform_popup_brief(c), 'generatedAt', now(), 'compacted', true,
      'compactedAt', c.compacted_at, 'test', c.mode = 'test', 'totals', c.stats_archive -> 'totals',
      'blocks', coalesce(c.stats_archive -> 'blocks', '[]'::jsonb), 'estimate', null, 'series', '[]'::jsonb,
      'versions', '[]'::jsonb, 'platforms', '{}'::jsonb, 'videoErrors', '{}'::jsonb);
  end if;
  d1 := least(coalesce((c.ends_at at time zone z)::date, today), today);
  d0 := greatest(coalesce((c.starts_at at time zone z)::date, today), d1 - 59);
  return jsonb_build_object(
    'campaign', public.platform_popup_brief(c),
    'generatedAt', now(),
    'compacted', false,
    'test', c.mode = 'test',
    'estimate', case when c.status in ('published', 'paused') then public.platform_popup_estimate(c.audience, c.mode, c.delivery) end,
    'totals', public.platform_popup_figures(c.id),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('version', v.delivery_version, 'reached', v.reached,
                   'impressions', v.impressions) order by v.delivery_version)
                 from (select r.delivery_version, count(*) filter (where r.shown_count > 0) as reached,
                              coalesce(sum(r.shown_count), 0) as impressions
                         from public.platform_popup_receipts r where r.campaign_id = c.id group by 1) v), '[]'::jsonb),
    'platforms', coalesce((select jsonb_object_agg(x.p, x.n) from (
                   select coalesce(r.platform, 'unknown') as p, count(*) as n from public.platform_popup_receipts r
                    where r.campaign_id = c.id and r.shown_count > 0 group by 1) x), '{}'::jsonb),
    'videoErrors', coalesce((select jsonb_object_agg(x.e, x.n) from (
                     select coalesce(r.video_error::text, 'unknown') as e, count(*) as n from public.platform_popup_receipts r
                      where r.campaign_id = c.id and r.video_failed_at is not null group by 1) x), '{}'::jsonb),
    'series', case when d1 < d0 then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object(
                   'day', g.d, 'reached', coalesce(a.n, 0), 'dismissed', coalesce(b.n, 0), 'responded', coalesce(rs.n, 0)) order by g.d)
                 from (select gs::date as d from generate_series(d0::timestamp, d1::timestamp, interval '1 day') gs) g
                 left join (select (r.first_shown_at at time zone z)::date as d, count(*) as n from public.platform_popup_receipts r
                             where r.campaign_id = c.id and r.first_shown_at is not null group by 1) a on a.d = g.d
                 left join (select (r.dismissed_at at time zone z)::date as d, count(*) as n from public.platform_popup_receipts r
                             where r.campaign_id = c.id and r.dismissed_at is not null group by 1) b on b.d = g.d
                 left join (select (r.responded_at at time zone z)::date as d, count(*) as n from public.platform_popup_receipts r
                             where r.campaign_id = c.id and r.responded_at is not null group by 1) rs on rs.d = g.d), '[]'::jsonb) end,
    'blocks', public.platform_popup_block_figures(c));
end
$$;

-- Written answers to one question, newest first: the words and when, never who.
create or replace function public.platform_admin_popup_responses(
  p_actor uuid, p_id uuid, p_block text, p_limit integer default 20, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.analytics.read');
  lim integer := greatest(1, least(coalesce(p_limit, 20), 50));
  off integer := greatest(0, coalesce(p_offset, 0));
begin
  if not exists (select 1 from public.platform_popup_campaigns c where c.id = p_id) then
    raise exception 'platform:not_found' using detail = 'No campaign with that id.';
  end if;
  return jsonb_build_object(
    'total', (select count(*) from public.platform_popup_responses x
               where x.campaign_id = p_id and x.block_id = p_block and coalesce(x.answer ->> 'text', '') <> ''),
    'limit', lim, 'offset', off,
    'items', coalesce((select jsonb_agg(jsonb_build_object('text', x.answer ->> 'text', 'value', x.answer -> 'value',
                 'at', x.updated_at) order by x.updated_at desc)
               from (select * from public.platform_popup_responses r
                      where r.campaign_id = p_id and r.block_id = p_block and coalesce(r.answer ->> 'text', '') <> ''
                      order by r.updated_at desc limit lim offset off) x), '[]'::jsonb));
end
$$;

create or replace function public.platform_admin_popup_templates(p_actor uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'description', t.description, 'base', t.base,
      'priority', t.priority, 'mode', t.mode, 'definition', t.definition, 'delivery', t.delivery,
      'createdAt', t.created_at, 'updatedAt', t.updated_at,
      'updatedByEmail', (select u.email from auth.users u where u.id = t.updated_by)) order by t.updated_at desc)
    from public.platform_popup_templates t where t.archived_at is null), '[]'::jsonb);
end
$$;

create or replace function public.platform_admin_popup_template_save(p_actor uuid, p_id uuid, p_fields jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
  t public.platform_popup_templates;
  nm text := public.platform_clean(p_fields ->> 'name');
  ds text := public.platform_clean(p_fields ->> 'description');
  bs text := nullif(p_fields ->> 'base', '');
  pr text := coalesce(nullif(p_fields ->> 'priority', ''), 'normal');
  md text := coalesce(nullif(p_fields ->> 'mode', ''), 'once');
  def jsonb := p_fields -> 'definition';
  del jsonb := coalesce(p_fields -> 'delivery', '{}'::jsonb);
  problem text;
begin
  if nm is null or char_length(nm) not between 3 and 80 then
    raise exception 'platform:invalid' using detail = 'Name the template in 3 to 80 characters.';
  end if;
  if ds is not null and char_length(ds) > 200 then
    raise exception 'platform:invalid' using detail = 'Keep the description under 200 characters.';
  end if;
  if bs is not null and bs !~ '^[a-z][a-z0-9_]{1,40}$' then raise exception 'platform:invalid' using detail = 'Unknown base template.'; end if;
  if pr not in ('low', 'normal', 'high', 'critical') or md not in ('once', 'daily', 'until_ack', 'welcome', 'window', 'contextual', 'test') then
    raise exception 'platform:invalid' using detail = 'Unknown priority or delivery mode.';
  end if;
  if jsonb_typeof(del) <> 'object' or octet_length(del::text) > 4000 then
    raise exception 'platform:invalid' using detail = 'Unreadable delivery settings.';
  end if;
  problem := public.platform_popup_definition_problem(def, true);
  if problem is not null then raise exception 'platform:invalid' using detail = problem; end if;
  if p_id is null then
    insert into public.platform_popup_templates (name, description, base, priority, mode, definition, delivery, created_by, updated_by)
    values (nm, ds, bs, pr, md, def, del, p_actor, p_actor) returning * into t;
    perform public.platform_audit(p_actor, role, 'popup_template.created', 'popup_template', t.id::text, null, jsonb_build_object('name', t.name));
  else
    update public.platform_popup_templates
       set name = nm, description = ds, base = bs, priority = pr, mode = md, definition = def, delivery = del, updated_by = p_actor
     where id = p_id and archived_at is null returning * into t;
    if t.id is null then raise exception 'platform:not_found' using detail = 'No template with that id.'; end if;
    perform public.platform_audit(p_actor, role, 'popup_template.updated', 'popup_template', t.id::text, null, jsonb_build_object('name', t.name));
  end if;
  return jsonb_build_object('id', t.id, 'name', t.name, 'description', t.description, 'base', t.base, 'priority', t.priority,
    'mode', t.mode, 'definition', t.definition, 'delivery', t.delivery, 'createdAt', t.created_at, 'updatedAt', t.updated_at);
end
$$;

create or replace function public.platform_admin_popup_template_archive(p_actor uuid, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
  t public.platform_popup_templates;
begin
  update public.platform_popup_templates set archived_at = now(), updated_by = p_actor
   where id = p_id and archived_at is null returning * into t;
  if t.id is null then raise exception 'platform:not_found' using detail = 'No template with that id.'; end if;
  perform public.platform_audit(p_actor, role, 'popup_template.archived', 'popup_template', t.id::text, null, jsonb_build_object('name', t.name));
  return jsonb_build_object('archived', true);
end
$$;

-- An image the server has just stored, after it checked the file.
create or replace function public.platform_admin_popup_media_add(
  p_actor uuid, p_path text, p_mime text, p_bytes integer, p_width integer default null, p_height integer default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
  m public.platform_popup_media;
begin
  insert into public.platform_popup_media (path, mime, bytes, width, height, created_by)
  values (p_path, p_mime, p_bytes, p_width, p_height, p_actor) returning * into m;
  return jsonb_build_object('id', m.id, 'path', m.path, 'mime', m.mime, 'bytes', m.bytes, 'width', m.width, 'height', m.height);
end
$$;

-- Upkeep, at most every six hours: campaigns that ended more than 180 days
-- ago keep their totals and lose their per-student rows; claims that never
-- became a showing and tests a week past their day go; and images nothing
-- uses (a day after upload) are listed for the server to delete.
create or replace function public.platform_admin_popup_maintain(p_actor uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
  cfg public.platform_popup_config;
  c public.platform_popup_campaigns;
  compacted integer := 0;
begin
  select * into cfg from public.platform_popup_config where id for update;
  if cfg.maintained_at is not null and cfg.maintained_at > now() - interval '6 hours' then
    return jsonb_build_object('ran', false, 'compacted', 0, 'orphans', '[]'::jsonb);
  end if;
  for c in select * from public.platform_popup_campaigns x
            where x.compacted_at is null
              and ((x.status in ('ended', 'archived') and coalesce(x.ended_at, x.archived_at, x.updated_at) < now() - interval '180 days')
                   or (x.status in ('published', 'paused') and x.ends_at < now() - interval '180 days')) loop
    update public.platform_popup_campaigns
       set stats_archive = jsonb_build_object('totals', public.platform_popup_figures(c.id),
                                              'blocks', public.platform_popup_block_figures(c), 'at', now()),
           compacted_at = now()
     where id = c.id;
    delete from public.platform_popup_receipts where campaign_id = c.id;
    delete from public.platform_popup_responses where campaign_id = c.id;
    compacted := compacted + 1;
  end loop;
  delete from public.platform_popup_receipts
   where shown_count = 0 and acknowledged_at is null and dismissed_at is null and snoozed_until is null
     and (claim_until is null or claim_until < now() - interval '1 day') and updated_at < now() - interval '1 day';
  delete from public.platform_popup_tests where expires_at < now() - interval '7 days';
  update public.platform_popup_config set maintained_at = now() where id;
  return jsonb_build_object('ran', true, 'compacted', compacted,
    'orphans', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'path', m.path)) from (
        select * from public.platform_popup_media x
         where x.created_at < now() - interval '1 day'
           and not exists (select 1 from public.platform_popup_campaigns k where position(x.path in k.definition::text) > 0)
           and not exists (select 1 from public.platform_popup_templates k where position(x.path in k.definition::text) > 0)
           and not exists (select 1 from public.platform_popup_tests k where position(x.path in k.snapshot::text) > 0)
         limit 50) m), '[]'::jsonb));
end
$$;

-- After the server deleted their files: forget the images, if nothing has
-- started using them meanwhile.
create or replace function public.platform_admin_popup_media_forget(p_actor uuid, p_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
  n integer;
begin
  delete from public.platform_popup_media x
   where x.id = any (coalesce(p_ids, '{}'::uuid[]))
     and not exists (select 1 from public.platform_popup_campaigns k where position(x.path in k.definition::text) > 0)
     and not exists (select 1 from public.platform_popup_templates k where position(x.path in k.definition::text) > 0)
     and not exists (select 1 from public.platform_popup_tests k where position(x.path in k.snapshot::text) > 0);
  get diagnostics n = row_count;
  return jsonb_build_object('forgotten', n);
end
$$;

create or replace function public.platform_admin_popup_test_accounts(p_actor uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
begin
  return coalesce((select jsonb_agg(jsonb_build_object('userId', t.user_id, 'email', u.email, 'label', t.label,
      'addedAt', t.created_at, 'addedByEmail', (select a.email from auth.users a where a.id = t.added_by),
      'role', (select m.role from public.platform_admin_memberships m where m.user_id = t.user_id)) order by u.email)
    from public.platform_popup_test_accounts t join auth.users u on u.id = t.user_id), '[]'::jsonb);
end
$$;

create or replace function public.platform_admin_popup_test_account_add(p_actor uuid, p_email text, p_label text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
  uid uuid;
  lb text := public.platform_clean(p_label);
begin
  select u.id into uid from auth.users u where lower(u.email) = lower(btrim(coalesce(p_email, '')));
  if uid is null then
    raise exception 'platform:not_found' using detail = 'No account uses that email. It needs to sign up first.';
  end if;
  if lb is not null and char_length(lb) > 60 then
    raise exception 'platform:invalid' using detail = 'Keep the label under 60 characters.';
  end if;
  insert into public.platform_popup_test_accounts (user_id, label, added_by) values (uid, lb, p_actor)
  on conflict (user_id) do update set label = excluded.label;
  perform public.platform_audit(p_actor, role, 'popup.test_account_added', 'user', uid::text, null, jsonb_build_object('list', 'popup_tests'));
  return public.platform_admin_popup_test_accounts(p_actor);
end
$$;

create or replace function public.platform_admin_popup_test_account_remove(p_actor uuid, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
begin
  delete from public.platform_popup_test_accounts where user_id = p_user;
  if found then
    perform public.platform_audit(p_actor, role, 'popup.test_account_removed', 'user', p_user::text, null, jsonb_build_object('list', 'popup_tests'));
  end if;
  return public.platform_admin_popup_test_accounts(p_actor);
end
$$;

-- A test: the campaign as it stands now, for the sender or accounts on the
-- test list, shown at their next safe moment within a day. No receipt, no
-- figures, no answers kept. The campaign doesn't need to be published.
create or replace function public.platform_admin_popup_test_send(p_actor uuid, p_id uuid, p_users uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.manage');
  c public.platform_popup_campaigns;
  problem text;
  u uuid;
  n integer := 0;
begin
  select * into c from public.platform_popup_campaigns where id = p_id;
  if c.id is null then raise exception 'platform:not_found' using detail = 'No campaign with that id.'; end if;
  if c.status = 'archived' then raise exception 'platform:invalid' using detail = 'Restore it before sending a test.'; end if;
  problem := public.platform_popup_definition_problem(c.definition, false);
  if problem is not null then raise exception 'platform:invalid' using detail = problem; end if;
  if p_users is null or cardinality(p_users) not between 1 and 10 then
    raise exception 'platform:invalid' using detail = 'Choose 1 to 10 accounts to send the test to.';
  end if;
  foreach u in array p_users loop
    if not exists (select 1 from auth.users a where a.id = u and (a.banned_until is null or a.banned_until <= now())) then
      raise exception 'platform:not_found' using detail = 'One of the accounts no longer exists or is suspended.';
    end if;
    if u <> p_actor and not exists (select 1 from public.platform_popup_test_accounts t where t.user_id = u) then
      raise exception 'platform:forbidden' using detail = 'Tests go to you or to an account on the test list.';
    end if;
    insert into public.platform_popup_tests (campaign_id, user_id, revision, snapshot, sent_by, expires_at)
    values (c.id, u, c.revision, public.platform_popup_student_json(c, null) || '{"test": true, "interrupt": "safe_moment"}'::jsonb,
            p_actor, now() + interval '24 hours')
    on conflict (campaign_id, user_id) do update
      set revision = excluded.revision, snapshot = excluded.snapshot, sent_by = excluded.sent_by,
          created_at = now(), expires_at = excluded.expires_at, shown_at = null, closed_at = null;
    n := n + 1;
  end loop;
  perform public.platform_audit(p_actor, role, 'popup.test_sent', 'popup', c.id::text, null,
    jsonb_build_object('name', c.name, 'recipients', n, 'revision', c.revision));
  return jsonb_build_object('sent', n, 'recipients', coalesce((select jsonb_agg(jsonb_build_object('userId', a.id, 'email', a.email,
      'role', (select m.role from public.platform_admin_memberships m where m.user_id = a.id)) order by a.email)
    from auth.users a where a.id = any (p_users)), '[]'::jsonb));
end
$$;

-- The global pause and the delivery limits. Super Admin only. Pausing needs
-- a reason; every change is in the audit log.
create or replace function public.platform_admin_popup_set_config(p_actor uuid, p_values jsonb, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'popups.emergency.manage');
  cfg public.platform_popup_config;
  k text;
  v jsonb;
  n integer;
  changes jsonb := '{}'::jsonb;
  why text := public.platform_clean(p_reason);
begin
  if p_values is null or jsonb_typeof(p_values) <> 'object' or p_values = '{}'::jsonb then
    raise exception 'platform:invalid' using detail = 'Nothing to change.';
  end if;
  select * into cfg from public.platform_popup_config where id for update;
  for k, v in select key, value from jsonb_each(p_values) loop
    if k = 'paused' then
      if jsonb_typeof(v) <> 'boolean' then raise exception 'platform:invalid' using detail = 'Expected on or off.'; end if;
    elsif k in ('dailyCapNormal', 'dailyCapHigh', 'dailyCapCritical', 'minGapMinutes') then
      if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric <> trunc((v #>> '{}')::numeric) then
        raise exception 'platform:invalid' using detail = 'Expected a whole number.';
      end if;
      n := (v #>> '{}')::integer;
      if (k = 'dailyCapNormal' and n not between 1 and 3) or (k = 'dailyCapHigh' and n not between 0 and 3)
         or (k = 'dailyCapCritical' and n not between 1 and 4) or (k = 'minGapMinutes' and n not between 5 and 240) then
        raise exception 'platform:invalid' using detail = 'That limit is outside what Popup Studio allows.';
      end if;
    else
      raise exception 'platform:invalid' using detail = 'Unknown setting.';
    end if;
  end loop;

  if p_values ? 'paused' and (p_values ->> 'paused')::boolean and not cfg.paused then
    if why is null or char_length(why) < 5 then
      raise exception 'platform:invalid' using detail = 'Say why, in at least 5 characters. It goes in the audit log.';
    end if;
    update public.platform_popup_config set paused = true, pause_reason = left(why, 300), paused_at = now(), paused_by = p_actor,
           updated_by = p_actor where id;
    perform public.platform_audit(p_actor, role, 'popup.paused_all', 'popup_config', 'global', why, '{}'::jsonb);
  elsif p_values ? 'paused' and not (p_values ->> 'paused')::boolean and cfg.paused then
    update public.platform_popup_config set paused = false, pause_reason = null, paused_at = null, paused_by = null,
           updated_by = p_actor where id;
    perform public.platform_audit(p_actor, role, 'popup.resumed_all', 'popup_config', 'global', why,
      jsonb_build_object('pausedFor', extract(epoch from now() - cfg.paused_at)::integer));
  end if;

  if p_values ?| array['dailyCapNormal', 'dailyCapHigh', 'dailyCapCritical', 'minGapMinutes'] then
    if p_values ? 'dailyCapNormal' and (p_values ->> 'dailyCapNormal')::integer <> cfg.daily_cap_normal then
      changes := changes || jsonb_build_object('dailyCapNormal', jsonb_build_object('from', cfg.daily_cap_normal, 'to', (p_values ->> 'dailyCapNormal')::integer));
    end if;
    if p_values ? 'dailyCapHigh' and (p_values ->> 'dailyCapHigh')::integer <> cfg.daily_cap_high then
      changes := changes || jsonb_build_object('dailyCapHigh', jsonb_build_object('from', cfg.daily_cap_high, 'to', (p_values ->> 'dailyCapHigh')::integer));
    end if;
    if p_values ? 'dailyCapCritical' and (p_values ->> 'dailyCapCritical')::integer <> cfg.daily_cap_critical then
      changes := changes || jsonb_build_object('dailyCapCritical', jsonb_build_object('from', cfg.daily_cap_critical, 'to', (p_values ->> 'dailyCapCritical')::integer));
    end if;
    if p_values ? 'minGapMinutes' and (p_values ->> 'minGapMinutes')::integer <> cfg.min_gap_minutes then
      changes := changes || jsonb_build_object('minGapMinutes', jsonb_build_object('from', cfg.min_gap_minutes, 'to', (p_values ->> 'minGapMinutes')::integer));
    end if;
    if changes <> '{}'::jsonb then
      update public.platform_popup_config
         set daily_cap_normal = coalesce((p_values ->> 'dailyCapNormal')::integer, daily_cap_normal),
             daily_cap_high = coalesce((p_values ->> 'dailyCapHigh')::integer, daily_cap_high),
             daily_cap_critical = coalesce((p_values ->> 'dailyCapCritical')::integer, daily_cap_critical),
             min_gap_minutes = coalesce((p_values ->> 'minGapMinutes')::integer, min_gap_minutes),
             updated_by = p_actor
       where id;
      perform public.platform_audit(p_actor, role, 'popup.limits_changed', 'popup_config', 'global', why, changes);
    end if;
  end if;
  select * into cfg from public.platform_popup_config where id;
  return public.platform_popup_config_json(cfg);
end
$$;

-- 6. Students: always the signed-in account ──────────────────────────

-- When a "scheduled reminder" campaign's window next opens.
create or replace function public.platform_popup_next_window(c public.platform_popup_campaigns, p_zone text, p_now timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  w jsonb := c.delivery -> 'window';
  local_now timestamp := p_now at time zone p_zone;
  f time;
  candidate timestamp;
begin
  if coalesce(w ->> 'from', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then return null; end if;
  f := (w ->> 'from')::time;
  for i in 0 .. 7 loop
    candidate := (local_now::date + i) + f;
    if candidate > local_now and (coalesce(jsonb_typeof(w -> 'days'), '') <> 'array' or jsonb_array_length(w -> 'days') = 0
                                  or (w -> 'days') @> to_jsonb(extract(dow from candidate)::integer)) then
      return candidate at time zone p_zone;
    end if;
  end loop;
  return null;
end
$$;

-- What this account may be shown now, best first, without the content:
-- that comes with a claim. `live` lists every running campaign's id, so an
-- app showing one that was paused or ended can take it down. Read only.
create or replace function public.platform_my_popups(p_zone text default null, p_context jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  t timestamptz := now();
  zone text := public.platform_popup_zone(p_zone);
  ctx jsonb := public.platform_popup_context(p_context);
  cfg public.platform_popup_config;
  items jsonb;
  tests jsonb;
  live jsonb;
  next_at timestamptz;
begin
  if uid is null then
    raise exception 'platform:unauthorized' using detail = 'Sign in first.';
  end if;
  if not exists (select 1 from auth.users u where u.id = uid and (u.banned_until is null or u.banned_until <= t)) then
    return jsonb_build_object('now', t, 'zone', zone, 'paused', false, 'items', '[]'::jsonb, 'tests', '[]'::jsonb, 'live', '[]'::jsonb);
  end if;
  select * into cfg from public.platform_popup_config where id;
  live := coalesce((select jsonb_agg(x.id) from (
            select c.id from public.platform_popup_campaigns c
             where c.status = 'published' and c.starts_at <= t and (c.ends_at is null or c.ends_at > t)
             order by c.starts_at desc limit 50) x), '[]'::jsonb);
  if coalesce(cfg.paused, false) then
    return jsonb_build_object('now', t, 'zone', zone, 'paused', true, 'items', '[]'::jsonb, 'tests', '[]'::jsonb, 'live', live);
  end if;

  select coalesce(jsonb_agg(x.j order by x.rank desc, x.starts_at, x.id), '[]'::jsonb) into items
    from (select c.id, c.starts_at, public.platform_popup_effective_rank(c, t) as rank,
                 jsonb_build_object('id', c.id, 'deliveryVersion', c.delivery_version, 'revision', c.revision,
                   'priority', c.priority, 'mode', c.mode, 'interrupt', public.platform_popup_interrupt(c),
                   'sections', case when c.mode = 'contextual' then c.delivery -> 'sections' end,
                   'endsAt', c.ends_at) as j
            from public.platform_popup_campaigns c
            left join public.platform_popup_receipts r
              on r.campaign_id = c.id and r.user_id = uid and r.delivery_version = c.delivery_version
           where c.status = 'published' and c.starts_at <= t and (c.ends_at is null or c.ends_at > t)
             and not coalesce(r.claim_until > t, false)
             and public.platform_popup_audience_ok(c, uid, ctx, t, false)
             and not public.platform_popup_dismissed(c.id, uid)
             and public.platform_popup_due(c, r, uid, zone, t) is null
             and (c.mode = 'test' or public.platform_popup_capped(uid, c.priority, c.id, zone, t) is null)
           order by 3 desc, c.starts_at, c.id
           limit 20) x;

  select coalesce(jsonb_agg(jsonb_build_object('testId', x.id, 'campaignId', x.campaign_id, 'revision', x.revision,
           'campaign', x.snapshot, 'expiresAt', x.expires_at) order by x.created_at), '[]'::jsonb) into tests
    from public.platform_popup_tests x
   where x.user_id = uid and x.shown_at is null and x.expires_at > t;

  -- The next moment something here changes by itself, by the database's clock.
  select min(n.v) into next_at from (
    select min(c.starts_at) as v from public.platform_popup_campaigns c where c.status = 'published' and c.starts_at > t
    union all
    select min(c.ends_at) from public.platform_popup_campaigns c where c.status = 'published' and c.ends_at > t
    union all
    select min(r.snoozed_until) from public.platform_popup_receipts r where r.user_id = uid and r.snoozed_until > t
    union all
    select min(public.platform_popup_next_window(c, zone, t)) from public.platform_popup_campaigns c
     where c.status = 'published' and c.mode = 'window' and c.starts_at <= t and (c.ends_at is null or c.ends_at > t)) n;

  return jsonb_build_object('now', t, 'zone', zone, 'paused', false, 'items', items, 'tests', tests, 'live', live,
                            'nextChangeAt', next_at);
end
$$;

-- Reserves one campaign for this account for 45 seconds under `p_claim`, a
-- random id the app makes for this attempt, after checking every rule again
-- under a per-account lock, so two tabs or devices can't both get it.
-- Returns the content only then.
create or replace function public.platform_popup_claim(
  p_campaign uuid, p_claim uuid, p_zone text default null, p_context jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  t timestamptz := now();
  zone text := public.platform_popup_zone(p_zone);
  ctx jsonb := public.platform_popup_context(p_context);
  c public.platform_popup_campaigns;
  r public.platform_popup_receipts;
  why text;
begin
  if uid is null then
    raise exception 'platform:unauthorized' using detail = 'Sign in first.';
  end if;
  if p_campaign is null or p_claim is null then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if not exists (select 1 from auth.users u where u.id = uid and (u.banned_until is null or u.banned_until <= t)) then
    return jsonb_build_object('ok', false, 'reason', 'suspended');
  end if;
  perform pg_advisory_xact_lock(724501, hashtext(uid::text));
  if coalesce((select x.paused from public.platform_popup_config x where x.id), false) then
    return jsonb_build_object('ok', false, 'reason', 'paused');
  end if;
  select * into c from public.platform_popup_campaigns where id = p_campaign;
  if c.id is null or c.status <> 'published' or c.starts_at > t or (c.ends_at is not null and c.ends_at <= t) then
    return jsonb_build_object('ok', false, 'reason', 'not_live');
  end if;
  if not public.platform_popup_audience_ok(c, uid, ctx, t, true) then
    return jsonb_build_object('ok', false, 'reason', 'audience');
  end if;
  if public.platform_popup_dismissed(c.id, uid) then
    return jsonb_build_object('ok', false, 'reason', 'dismissed');
  end if;
  select * into r from public.platform_popup_receipts
   where campaign_id = c.id and user_id = uid and delivery_version = c.delivery_version for update;
  -- The same attempt asking again: the same answer.
  if coalesce(r.claim_id = p_claim and r.claim_until > t, false) then
    return jsonb_build_object('ok', true, 'campaign', public.platform_popup_student_json(c, uid),
                              'leaseUntil', r.claim_until, 'now', t);
  end if;
  -- Another tab or device of this account is showing something right now.
  if exists (select 1 from public.platform_popup_receipts x
              where x.user_id = uid and x.claim_until > t and x.claim_id is distinct from p_claim) then
    return jsonb_build_object('ok', false, 'reason', 'busy');
  end if;
  why := public.platform_popup_due(c, r, uid, zone, t);
  if why is null and c.mode <> 'test' then
    why := public.platform_popup_capped(uid, c.priority, c.id, zone, t);
  end if;
  if why is not null then return jsonb_build_object('ok', false, 'reason', why); end if;
  insert into public.platform_popup_receipts (campaign_id, user_id, delivery_version, claim_id, claim_until)
  values (c.id, uid, c.delivery_version, p_claim, t + interval '45 seconds')
  on conflict (campaign_id, user_id, delivery_version)
  do update set claim_id = excluded.claim_id, claim_until = excluded.claim_until;
  return jsonb_build_object('ok', true, 'campaign', public.platform_popup_student_json(c, uid),
                            'leaseUntil', t + interval '45 seconds', 'now', t);
end
$$;

-- The dialog is on screen: one impression, for the lease that is still the
-- campaign's own. A lease another device took over in the meantime is
-- refused ('stale'); the same lease confirmed twice counts once.
create or replace function public.platform_popup_present(
  p_campaign uuid, p_claim uuid, p_zone text default null, p_context jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  t timestamptz := now();
  zone text := public.platform_popup_zone(p_zone);
  ctx jsonb := public.platform_popup_context(p_context);
  r public.platform_popup_receipts;
begin
  if uid is null then
    raise exception 'platform:unauthorized' using detail = 'Sign in first.';
  end if;
  if p_campaign is null or p_claim is null then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  perform pg_advisory_xact_lock(724501, hashtext(uid::text));
  select * into r from public.platform_popup_receipts
   where campaign_id = p_campaign and user_id = uid and (claim_id = p_claim or last_claim_id = p_claim)
   order by delivery_version desc limit 1 for update;
  if r.campaign_id is null then return jsonb_build_object('ok', false, 'reason', 'stale'); end if;
  if r.last_claim_id = p_claim and r.claim_id is distinct from p_claim then
    return jsonb_build_object('ok', true, 'repeat', true);
  end if;
  update public.platform_popup_receipts
     set shown_count = least(shown_count + 1, 1000), first_shown_at = coalesce(first_shown_at, t), last_shown_at = t,
         last_shown_day = (t at time zone zone)::date, claim_id = null, claim_until = null, last_claim_id = p_claim,
         snoozed_until = null, platform = coalesce(platform, ctx ->> 'platform')
   where campaign_id = r.campaign_id and user_id = uid and delivery_version = r.delivery_version;
  return jsonb_build_object('ok', true);
end
$$;

-- The dialog couldn't open after all: the lease goes back, and a receipt
-- that only ever held a lease goes with it.
create or replace function public.platform_popup_release(p_campaign uuid, p_claim uuid)
returns jsonb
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
  update public.platform_popup_receipts set claim_id = null, claim_until = null
   where campaign_id = p_campaign and user_id = uid and claim_id = p_claim;
  get diagnostics n = row_count;
  delete from public.platform_popup_receipts
   where campaign_id = p_campaign and user_id = uid and shown_count = 0 and claim_id is null
     and acknowledged_at is null and dismissed_at is null and snoozed_until is null;
  return jsonb_build_object('ok', n > 0);
end
$$;

-- What the student did with a campaign they were shown. Every field is set
-- the first time only, and `p_event` (a random id per action) makes a retry
-- count once. Snoozing stops after three, and becomes a plain close.
create or replace function public.platform_popup_act(
  p_campaign uuid, p_action text, p_event uuid default null, p_zone text default null, p_detail jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  t timestamptz := now();
  zone text := public.platform_popup_zone(p_zone);
  c public.platform_popup_campaigns;
  r public.platform_popup_receipts;
  v integer;
  hours integer;
  tomorrow timestamptz;
  code integer;
  snooze boolean := false;
  until timestamptz;
begin
  if uid is null then
    raise exception 'platform:unauthorized' using detail = 'Sign in first.';
  end if;
  if p_action is null or p_action not in ('close', 'acknowledge', 'dismiss_forever', 'remind_later', 'remind_tomorrow',
      'watch_later', 'primary', 'secondary', 'post_video', 'completed', 'video_requested', 'video_started', 'video_ended',
      'video_failed', 'video_external') then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  select * into c from public.platform_popup_campaigns where id = p_campaign;
  if c.id is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  v := public.platform_popup_int(p_detail -> 'deliveryVersion', c.delivery_version, 1, c.delivery_version);
  select * into r from public.platform_popup_receipts
   where campaign_id = c.id and user_id = uid and delivery_version = v for update;
  if r.campaign_id is null or r.shown_count = 0 then
    return jsonb_build_object('ok', false, 'reason', 'not_shown');
  end if;
  if p_event is not null and r.last_event = p_event then
    return jsonb_build_object('ok', true, 'repeat', true);
  end if;
  hours := public.platform_popup_int(c.definition #> '{dismissal,snoozeHours}', 4, 1, 72);
  tomorrow := ((((t at time zone zone)::date) + 1)::timestamp) at time zone zone;
  code := public.platform_popup_int(p_detail -> 'code', null, 0, 1000);
  if p_action in ('remind_later', 'remind_tomorrow', 'watch_later') and r.snooze_count < 3 then
    snooze := true;
    until := case when p_action = 'remind_later' then t + make_interval(hours => hours) else tomorrow end;
  end if;
  update public.platform_popup_receipts
     set closed_at = case when p_action in ('close', 'acknowledge', 'dismiss_forever', 'remind_later', 'remind_tomorrow', 'watch_later')
                          then t else closed_at end,
         acknowledged_at = case when p_action = 'acknowledge' then coalesce(acknowledged_at, t) else acknowledged_at end,
         dismissed_at = case when p_action = 'dismiss_forever' then coalesce(dismissed_at, t) else dismissed_at end,
         snoozed_until = case when snooze then until else snoozed_until end,
         snooze_count = snooze_count + case when snooze then 1 else 0 end,
         watch_later_at = case when p_action = 'watch_later' then coalesce(watch_later_at, t) else watch_later_at end,
         -- A button that also closes (Got it, Remind me later) says which button it was in `slot`.
         primary_at = case when p_action = 'primary' or p_detail ->> 'slot' = 'primary' then coalesce(primary_at, t) else primary_at end,
         secondary_at = case when p_action = 'secondary' or p_detail ->> 'slot' = 'secondary' then coalesce(secondary_at, t) else secondary_at end,
         post_video_at = case when p_action = 'post_video' or p_detail ->> 'slot' = 'post_video' then coalesce(post_video_at, t) else post_video_at end,
         completed_at = case when p_action = 'completed' then coalesce(completed_at, t) else completed_at end,
         video_requested_at = case when p_action = 'video_requested' then coalesce(video_requested_at, t) else video_requested_at end,
         video_started_at = case when p_action = 'video_started' then coalesce(video_started_at, t) else video_started_at end,
         video_ended_at = case when p_action = 'video_ended' then coalesce(video_ended_at, t) else video_ended_at end,
         video_external_at = case when p_action = 'video_external' then coalesce(video_external_at, t) else video_external_at end,
         video_failed_at = case when p_action = 'video_failed' then coalesce(video_failed_at, t) else video_failed_at end,
         video_error = case when p_action = 'video_failed' then coalesce(video_error, code) else video_error end,
         last_event = coalesce(p_event, last_event)
   where campaign_id = c.id and user_id = uid and delivery_version = v;
  return jsonb_build_object('ok', true, 'snoozed', snooze, 'snoozedUntil', until);
end
$$;

-- An answer to a poll or a rating question in a campaign the account was
-- shown, checked against the question itself: real options, the number
-- allowed, the scale, the follow-up's length, the closing time, and whether
-- an answer may be changed. One per account and question.
create or replace function public.platform_popup_respond(p_campaign uuid, p_block text, p_answer jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  t timestamptz := now();
  c public.platform_popup_campaigns;
  b jsonb;
  ans jsonb;
  existing public.platform_popup_responses;
  choices jsonb;
  n integer;
  most integer;
  val jsonb;
  txt text;
  lim integer;
  shown_version integer;
begin
  if uid is null then
    raise exception 'platform:unauthorized' using detail = 'Sign in first.';
  end if;
  select * into c from public.platform_popup_campaigns where id = p_campaign;
  if c.id is null or c.status not in ('published', 'paused') or (c.ends_at is not null and c.ends_at <= t) then
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;
  select max(r.delivery_version) into shown_version from public.platform_popup_receipts r
   where r.campaign_id = c.id and r.user_id = uid and r.shown_count > 0;
  if shown_version is null then return jsonb_build_object('ok', false, 'reason', 'not_shown'); end if;
  select e.value into b from jsonb_array_elements(c.definition #> '{content,blocks}') e
   where e.value ->> 'id' = p_block and e.value ->> 'type' in ('poll', 'rating') limit 1;
  if b is null or p_answer is null or jsonb_typeof(p_answer) <> 'object' or octet_length(p_answer::text) > 2000 then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if b ->> 'type' = 'poll' then
    if coalesce(b ->> 'closesAt', '') <> '' and (b ->> 'closesAt')::timestamptz <= t then
      return jsonb_build_object('ok', false, 'reason', 'poll_closed');
    end if;
    choices := p_answer -> 'choices';
    if jsonb_typeof(choices) is distinct from 'array' then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
    n := jsonb_array_length(choices);
    most := case when coalesce((b ->> 'multiple')::boolean, false) then public.platform_popup_int(b -> 'maxSelections', 2, 1, 8) else 1 end;
    if n < 1 or n > most
       or exists (select 1 from jsonb_array_elements(choices) x where jsonb_typeof(x) <> 'string')
       or (select count(distinct x) from jsonb_array_elements_text(choices) x) <> n
       or exists (select 1 from jsonb_array_elements_text(choices) x
                   where not exists (select 1 from jsonb_array_elements(b -> 'options') o where o ->> 'id' = x)) then
      return jsonb_build_object('ok', false, 'reason', 'choices');
    end if;
    ans := jsonb_build_object('choices', (select jsonb_agg(x order by x) from jsonb_array_elements_text(choices) x));
  else
    val := p_answer -> 'value';
    if b ->> 'scale' = 'yesno' then
      if jsonb_typeof(val) is distinct from 'string' or (val #>> '{}') not in ('yes', 'no') then
        return jsonb_build_object('ok', false, 'reason', 'invalid');
      end if;
    elsif jsonb_typeof(val) is distinct from 'number' or (val #>> '{}')::numeric not in (1, 2, 3, 4, 5) then
      return jsonb_build_object('ok', false, 'reason', 'invalid');
    end if;
    txt := public.platform_clean(p_answer ->> 'text');
    lim := case when jsonb_typeof(b -> 'followUp') = 'object' then public.platform_popup_int(b #> '{followUp,maxLength}', 280, 20, 500) else 0 end;
    if txt is not null and char_length(txt) > lim then
      return jsonb_build_object('ok', false, 'reason', 'text');
    end if;
    ans := jsonb_build_object('value', val) || case when txt is not null then jsonb_build_object('text', txt) else '{}'::jsonb end;
  end if;

  select * into existing from public.platform_popup_responses
   where campaign_id = c.id and block_id = p_block and user_id = uid for update;
  if existing.campaign_id is not null and existing.answer <> ans then
    if b ->> 'type' <> 'poll' or not coalesce((b ->> 'allowChange')::boolean, false) then
      return jsonb_build_object('ok', false, 'reason', 'answered', 'answer', existing.answer,
        'results', case when b ->> 'results' = 'after_vote' then public.platform_popup_poll_results(c.id, p_block) end);
    end if;
    update public.platform_popup_responses set answer = ans, edits = least(edits + 1, 100)
     where campaign_id = c.id and block_id = p_block and user_id = uid;
  elsif existing.campaign_id is null then
    insert into public.platform_popup_responses (campaign_id, block_id, user_id, answer) values (c.id, p_block, uid, ans);
  end if;
  update public.platform_popup_receipts set responded_at = coalesce(responded_at, t)
   where campaign_id = c.id and user_id = uid and delivery_version = shown_version;
  return jsonb_build_object('ok', true, 'answer', ans,
    'results', case when b ->> 'type' = 'poll' and b ->> 'results' = 'after_vote' then public.platform_popup_poll_results(c.id, p_block) end);
end
$$;

-- A test was shown, or closed. Only the account's own.
create or replace function public.platform_popup_test_seen(p_test uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'platform:unauthorized' using detail = 'Sign in first.';
  end if;
  if p_action = 'shown' then
    update public.platform_popup_tests set shown_at = coalesce(shown_at, now()) where id = p_test and user_id = uid;
  elsif p_action = 'closed' then
    update public.platform_popup_tests set shown_at = coalesce(shown_at, now()), closed_at = coalesce(closed_at, now())
     where id = p_test and user_id = uid;
  else
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  return jsonb_build_object('ok', found);
end
$$;

-- 7. Live updates ─────────────────────────────────────────────────────
-- `popups`: campaigns, templates, tests, the global pause (Admin Center);
-- a campaign students may be shown changing state, or the global pause
-- (every open app, which then asks again what it may show); the account's
-- own receipts, answers and tests (its other devices).
-- `popup_activity`: receipts and answers, for the Admin Center's figures,
-- which reload at most every few seconds however busy it gets.

drop trigger if exists platform_live_popups on public.platform_popup_campaigns;
create trigger platform_live_popups after insert or update or delete on public.platform_popup_campaigns
  for each row execute function public.platform_live_notify('platform-admin-updates', 'popups');
drop trigger if exists platform_live_popups_published on public.platform_popup_campaigns;
create trigger platform_live_popups_published after update on public.platform_popup_campaigns
  for each row when (old.status in ('published', 'paused') or new.status in ('published', 'paused'))
  execute function public.platform_live_notify('platform-updates', 'popups');
drop trigger if exists platform_live_popup_revisions on public.platform_popup_revisions;
create trigger platform_live_popup_revisions after insert on public.platform_popup_revisions
  for each row execute function public.platform_live_notify('platform-admin-updates', 'popups');
-- Not for upkeep (maintained_at), which changes nothing anyone sees.
drop trigger if exists platform_live_popup_config on public.platform_popup_config;
create trigger platform_live_popup_config after update on public.platform_popup_config
  for each row when (old.paused is distinct from new.paused or old.daily_cap_normal is distinct from new.daily_cap_normal
                     or old.daily_cap_high is distinct from new.daily_cap_high
                     or old.daily_cap_critical is distinct from new.daily_cap_critical
                     or old.min_gap_minutes is distinct from new.min_gap_minutes)
  execute function public.platform_live_notify('platform-admin-updates', 'popups', 'platform-updates', 'popups');
drop trigger if exists platform_live_popup_templates on public.platform_popup_templates;
create trigger platform_live_popup_templates after insert or update or delete on public.platform_popup_templates
  for each row execute function public.platform_live_notify('platform-admin-updates', 'popups');
drop trigger if exists platform_live_popup_test_accounts on public.platform_popup_test_accounts;
create trigger platform_live_popup_test_accounts after insert or update or delete on public.platform_popup_test_accounts
  for each row execute function public.platform_live_notify('platform-admin-updates', 'popups');
drop trigger if exists platform_live_popup_tests on public.platform_popup_tests;
create trigger platform_live_popup_tests after insert or update or delete on public.platform_popup_tests
  for each row execute function public.platform_live_notify('platform-admin-updates', 'popups');
drop trigger if exists platform_live_popup_tests_owner on public.platform_popup_tests;
create trigger platform_live_popup_tests_owner after insert or update or delete on public.platform_popup_tests
  for each row execute function public.platform_live_owner('user_id', 'popups');
drop trigger if exists platform_live_popup_receipts on public.platform_popup_receipts;
create trigger platform_live_popup_receipts after insert or update or delete on public.platform_popup_receipts
  for each row execute function public.platform_live_notify('platform-admin-updates', 'popup_activity');
drop trigger if exists platform_live_popup_receipts_owner on public.platform_popup_receipts;
create trigger platform_live_popup_receipts_owner after insert or update or delete on public.platform_popup_receipts
  for each row execute function public.platform_live_owner('user_id', 'popups');
drop trigger if exists platform_live_popup_responses on public.platform_popup_responses;
create trigger platform_live_popup_responses after insert or update or delete on public.platform_popup_responses
  for each row execute function public.platform_live_notify('platform-admin-updates', 'popup_activity');
drop trigger if exists platform_live_popup_responses_owner on public.platform_popup_responses;
create trigger platform_live_popup_responses_owner after insert or update or delete on public.platform_popup_responses
  for each row execute function public.platform_live_owner('user_id', 'popups');

-- 8. Who may call what ────────────────────────────────────────────────
-- Everything here is first closed to everyone, then opened to exactly one
-- audience: platform_admin_popup* to the service role, the seven student
-- functions to signed-in accounts. Helpers and trigger functions stay closed.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and (p.proname like 'platform\_popup\_%' or p.proname like 'platform\_admin\_popup%'
            or p.proname in ('platform_my_popups', 'platform_role_permissions'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname like 'platform\_admin\_popup%' then
      execute format('grant execute on function %s to service_role', f.sig);
    elsif f.proname in ('platform_my_popups', 'platform_popup_claim', 'platform_popup_present', 'platform_popup_release',
                        'platform_popup_act', 'platform_popup_respond', 'platform_popup_test_seen') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end
$$;
