-- ════════════════════════════════════════════════════════════════
-- Project DISCOVER, Release Studio: product releases, published on purpose
--
-- Applied by the owner in the Supabase SQL Editor, after the earlier
-- migrations, between supabase/checks/discover_preflight.sql and
-- discover_postflight.sql (docs/discover/OWNER_DEPLOYMENT_GUIDE.md). Tested
-- by npm run test:db and the mock Supabase the end-to-end tests run on.
-- Additive and safe to re-run. Nothing existing is dropped or rewritten.
-- Removed, if ever needed, by supabase/rollback/discover_release_studio_down.sql.
-- One existing object grows:
--   platform_role_permissions  three new permissions, the same matrix as
--                              src/lib/platform/roles.ts
--
-- What it adds
--   platform_discover_releases    one row per release: the working copy (a
--                                 draft manifest, src/lib/discover/schema.ts),
--                                 its lifecycle and an optimistic version
--   platform_discover_revisions   every published revision, frozen: the
--                                 manifest, what students read (a snapshot),
--                                 the public page's view, a fingerprint.
--                                 Never updated, never deleted.
--   platform_discover_insights    the last aggregate figures per release, for
--                                 ten minutes, so the Studio doesn't recount
--
-- How access works (as for every platform table)
--   Row Level Security on, no policies, privileges revoked from anon and
--   authenticated.
--     platform_admin_discover*   service role only (the Admin API). Each takes
--                                the actor, checks the permission itself and
--                                audits in the same transaction.
--     platform_public_discover*  anyone (anon, authenticated): published
--                                content only, read-only. Drafts, reviews,
--                                the audit, figures and anything about an
--                                account are never returned.
--   Progress stays in each account's own profile (profile.discover, synced
--   with the rest of chronicle_state). This migration stores nothing per
--   student; the figures are counted from profiles, five or more at a time.
--
-- See docs/discover/DATABASE_AND_RLS.md.
-- ════════════════════════════════════════════════════════════════

-- 1. Permissions ──────────────────────────────────────────────────────
--   releases.manage          see Release Studio, create, edit, preview,
--                            submit, link the announcement campaign
--   releases.publish         publish, roll back, archive (Super Admin)
--   releases.analytics.read  aggregate figures (Super Admin and Admin)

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
      'releases.manage', 'releases.publish', 'releases.analytics.read',
      'settings.manage', 'access.manage', 'audit.read', 'recovery.manage']
    when 'admin' then array[
      'admin.access', 'analytics.read', 'users.read', 'users.suspend', 'reviews.moderate', 'reviews.hide',
      'feedback.manage', 'announcements.manage', 'changelog.manage',
      'popups.manage', 'popups.publish', 'popups.analytics.read',
      'releases.manage', 'releases.analytics.read']
      || case when coalesce((p_flags ->> 'admins_read_audit')::boolean, false) then array['audit.read'] else '{}'::text[] end
    when 'moderator' then array['admin.access', 'reviews.moderate']
      || case when coalesce((p_flags ->> 'moderators_hide_reviews')::boolean, true) then array['reviews.hide'] else '{}'::text[] end
      || case when coalesce((p_flags ->> 'moderators_handle_feedback')::boolean, false) then array['feedback.manage'] else '{}'::text[] end
    else '{}'::text[]
  end
$$;

-- 2. Tables ───────────────────────────────────────────────────────────

-- A release id or address: lower-case words joined by single hyphens, never
-- one of the workspace's own words.
create or replace function public.platform_discover_key_ok(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is not null and char_length(p) <= 48 and p ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' and p <> 'history'
$$;

-- A release's state in words, for the audit log and its refusals ("published, next revision in review").
create or replace function public.platform_discover_state(p_status text, p_working text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_status = 'draft' then 'draft'
    when p_status = 'review' then 'in review'
    when p_status = 'published' and p_working = 'review' then 'published, next revision in review'
    when p_status = 'published' then 'published'
    when p_status = 'archived' then 'archived'
    else coalesce(p_status, 'unknown')
  end
$$;

create table if not exists public.platform_discover_releases (
  id                uuid primary key default gen_random_uuid(),
  -- The release's id in manifests, progress and addresses (/discover/<key>).
  release_key       text not null unique check (public.platform_discover_key_ok(release_key)),
  slug              text not null unique check (public.platform_discover_key_ok(slug)),
  status            text not null default 'draft' check (status in ('draft', 'review', 'published', 'archived')),
  -- The working copy's own state: for a published release, its next revision.
  working_state     text not null default 'draft' check (working_state in ('draft', 'review')),
  working           jsonb not null check (jsonb_typeof(working) = 'object' and octet_length(working::text) <= 200000),
  -- Raised by every change; a save names the version it started from.
  version           integer not null default 1 check (version >= 1),
  current_revision  integer check (current_revision is null or current_revision >= 1),
  announce_revision integer check (announce_revision is null or announce_revision >= 1),
  first_pr          integer not null check (first_pr >= 1),
  last_pr           integer not null check (last_pr >= first_pr),
  -- The announcement, created from the published release; Popup Studio owns it.
  popup_campaign_id uuid references public.platform_popup_campaigns (id) on delete set null,
  -- The last state change's idempotency key: a retried request changes nothing.
  last_action_key   uuid,
  created_by        uuid,
  updated_by        uuid,
  submitted_by      uuid,
  published_by      uuid,
  archived_by       uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  submitted_at      timestamptz,
  published_at      timestamptz,
  revised_at        timestamptz,
  archived_at       timestamptz,
  check ((status in ('published', 'archived')) = (current_revision is not null)),
  check (status in ('published', 'archived') or status = working_state),
  check (current_revision is null or announce_revision <= current_revision)
);

create table if not exists public.platform_discover_revisions (
  id                bigint generated always as identity primary key,
  release_id        uuid not null references public.platform_discover_releases (id) on delete restrict,
  revision          integer not null check (revision >= 1),
  kind              text not null check (kind in ('release', 'correction', 'experience', 'rollback')),
  manifest          jsonb not null check (jsonb_typeof(manifest) = 'object' and octet_length(manifest::text) <= 200000),
  snapshot          jsonb not null check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 400000),
  public_view       jsonb check (public_view is null or (jsonb_typeof(public_view) = 'object' and octet_length(public_view::text) <= 200000)),
  brief             jsonb not null check (jsonb_typeof(brief) = 'object' and octet_length(brief::text) <= 8000),
  fingerprint       text not null check (fingerprint ~ '^[0-9a-f]{16}$'),
  announce_revision integer not null check (announce_revision >= 1 and announce_revision <= revision),
  restored_from     integer check (restored_from is null or restored_from < revision),
  reason            text check (reason is null or char_length(reason) <= 500),
  created_by        uuid,
  created_at        timestamptz not null default now(),
  unique (release_id, revision),
  check ((kind = 'rollback') = (restored_from is not null))
);

create table if not exists public.platform_discover_insights (
  release_id  uuid primary key references public.platform_discover_releases (id) on delete cascade,
  revision    integer not null,
  figures     jsonb not null check (jsonb_typeof(figures) = 'object' and octet_length(figures::text) <= 16000),
  computed_at timestamptz not null default now()
);

create index if not exists platform_discover_releases_status_idx on public.platform_discover_releases (status, last_pr desc);

alter table public.platform_discover_releases enable row level security;
alter table public.platform_discover_revisions enable row level security;
alter table public.platform_discover_insights enable row level security;

revoke all on table
  public.platform_discover_releases,
  public.platform_discover_revisions,
  public.platform_discover_insights
from anon, authenticated;

-- 3. Triggers ─────────────────────────────────────────────────────────

drop trigger if exists platform_discover_releases_touch on public.platform_discover_releases;
create trigger platform_discover_releases_touch before update on public.platform_discover_releases
  for each row execute function public.platform_touch();

-- What students read is frozen once published: a revision is never changed
-- or removed, by anyone. A change is a new revision.
create or replace function public.platform_discover_revision_frozen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'platform:conflict' using detail = 'A published revision never changes. Publish a new revision instead.';
end
$$;

drop trigger if exists platform_discover_revisions_frozen on public.platform_discover_revisions;
create trigger platform_discover_revisions_frozen before update or delete on public.platform_discover_revisions
  for each row execute function public.platform_discover_revision_frozen();

-- 4. Helpers ──────────────────────────────────────────────────────────

-- What's wrong with a manifest at the database's level, or null. The Admin
-- API validated it in full first (src/lib/discover/validate.ts); this only
-- makes sure nothing unreadable or oversized is stored whatever calls it.
create or replace function public.platform_discover_manifest_problem(p jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' then return 'Expected a release manifest.'; end if;
  if (p ->> 'schemaVersion') is distinct from '1' then return 'Unknown manifest format.'; end if;
  if octet_length(p::text) > 200000 then return 'The release is too large.'; end if;
  if not public.platform_discover_key_ok(p ->> 'id') then return 'The release id isn''t valid.'; end if;
  if not public.platform_discover_key_ok(p ->> 'slug') then return 'The release address isn''t valid.'; end if;
  if jsonb_typeof(p -> 'title') is distinct from 'string' or char_length(p ->> 'title') not between 1 and 60 then
    return 'Give the release a title of up to 60 characters.';
  end if;
  if jsonb_typeof(p #> '{source,firstPr}') is distinct from 'number' or jsonb_typeof(p #> '{source,lastPr}') is distinct from 'number'
     or (p #>> '{source,firstPr}')::numeric < 1 or (p #>> '{source,lastPr}')::numeric < (p #>> '{source,firstPr}')::numeric then
    return 'The release needs its range of pull requests.';
  end if;
  if jsonb_typeof(p -> 'chapters') is distinct from 'array' or jsonb_array_length(p -> 'chapters') not between 1 and 12 then
    return 'A release has 1 to 12 chapters.';
  end if;
  return null;
end
$$;

create or replace function public.platform_discover_admin_json(r public.platform_discover_releases)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'key', r.release_key, 'slug', r.slug, 'status', r.status, 'workingState', r.working_state,
    'version', r.version, 'currentRevision', r.current_revision, 'announceRevision', r.announce_revision,
    'firstPr', r.first_pr, 'lastPr', r.last_pr,
    'title', r.working ->> 'title', 'subtitle', r.working ->> 'subtitle', 'name', r.working ->> 'name',
    'category', r.working ->> 'category', 'kind', r.working ->> 'kind',
    'popupCampaignId', r.popup_campaign_id,
    'popup', (select jsonb_build_object('id', c.id, 'name', c.name, 'status', c.status, 'state', public.platform_popup_state(c))
                from public.platform_popup_campaigns c where c.id = r.popup_campaign_id),
    'createdAt', r.created_at, 'updatedAt', r.updated_at, 'submittedAt', r.submitted_at,
    'publishedAt', r.published_at, 'revisedAt', r.revised_at, 'archivedAt', r.archived_at,
    'createdByEmail', (select u.email from auth.users u where u.id = r.created_by),
    'updatedByEmail', (select u.email from auth.users u where u.id = r.updated_by),
    'publishedByEmail', (select u.email from auth.users u where u.id = r.published_by))
$$;

-- The idempotent answer to a retried request: the row as it is now.
create or replace function public.platform_discover_repeat(r public.platform_discover_releases)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.platform_discover_admin_json(r) || '{"repeat": true}'::jsonb
$$;

-- 5. The Admin Center ─────────────────────────────────────────────────

-- Every release, with what the Studio's overview needs: no working copies.
create or replace function public.platform_admin_discover_list(p_actor uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'releases.manage');
begin
  return jsonb_build_object(
    'generatedAt', now(),
    'releases', coalesce((select jsonb_agg(public.platform_discover_admin_json(r) order by r.last_pr desc, r.created_at desc)
                            from public.platform_discover_releases r), '[]'::jsonb),
    'counts', coalesce((select jsonb_object_agg(s.status, s.n) from (
                          select r.status, count(*) as n from public.platform_discover_releases r group by r.status) s), '{}'::jsonb),
    'activity', coalesce((select jsonb_agg(jsonb_build_object(
                            'id', l.id, 'action', l.action, 'targetId', l.target_id, 'reason', l.reason, 'metadata', l.metadata,
                            'createdAt', l.created_at, 'actorRole', l.actor_role,
                            'actorEmail', (select u.email from auth.users u where u.id = l.actor_id)) order by l.id desc)
                          from (select * from public.platform_admin_audit_log a
                                 where a.target_type = 'discover' order by a.id desc limit 20) l), '[]'::jsonb));
end
$$;

-- One release, whole: the working copy, its revisions (without their
-- content), the current revision's manifest, its history, and the other
-- releases' ranges for the order checks.
create or replace function public.platform_admin_discover_get(p_actor uuid, p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'releases.manage');
  r public.platform_discover_releases;
begin
  select * into r from public.platform_discover_releases where id = p_id;
  if r.id is null then
    raise exception 'platform:not_found' using detail = 'No release with that id.';
  end if;
  return public.platform_discover_admin_json(r) || jsonb_build_object(
    'working', r.working,
    'current', (select v.manifest from public.platform_discover_revisions v where v.release_id = r.id and v.revision = r.current_revision),
    'revisions', coalesce((select jsonb_agg(jsonb_build_object(
                     'revision', v.revision, 'kind', v.kind, 'fingerprint', v.fingerprint, 'announceRevision', v.announce_revision,
                     'restoredFrom', v.restored_from, 'reason', v.reason, 'createdAt', v.created_at,
                     'hasPublicPage', v.public_view is not null,
                     'actorEmail', (select u.email from auth.users u where u.id = v.created_by)) order by v.revision desc)
                   from public.platform_discover_revisions v where v.release_id = r.id), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object(
                   'id', l.id, 'action', l.action, 'reason', l.reason, 'metadata', l.metadata, 'createdAt', l.created_at,
                   'actorRole', l.actor_role, 'actorEmail', (select u.email from auth.users u where u.id = l.actor_id)) order by l.id desc)
                 from (select * from public.platform_admin_audit_log a
                        where a.target_type = 'discover' and a.target_id = r.id::text order by a.id desc limit 50) l), '[]'::jsonb),
    'others', coalesce((select jsonb_agg(jsonb_build_object('key', o.release_key, 'status', o.status, 'firstPr', o.first_pr, 'lastPr', o.last_pr))
                  from public.platform_discover_releases o where o.id <> r.id), '[]'::jsonb));
end
$$;

-- One published revision with its content, for a rollback or a download.
create or replace function public.platform_admin_discover_revision(p_actor uuid, p_id uuid, p_revision integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'releases.manage');
  v public.platform_discover_revisions;
begin
  select * into v from public.platform_discover_revisions where release_id = p_id and revision = p_revision;
  if v.id is null then
    raise exception 'platform:not_found' using detail = 'No such revision.';
  end if;
  return jsonb_build_object('revision', v.revision, 'kind', v.kind, 'manifest', v.manifest, 'snapshot', v.snapshot,
                            'fingerprint', v.fingerprint, 'announceRevision', v.announce_revision, 'restoredFrom', v.restored_from,
                            'createdAt', v.created_at);
end
$$;

-- A new release, from a manifest the Admin API validated (a catalog seed or
-- an import). Always a draft.
create or replace function public.platform_admin_discover_create(p_actor uuid, p_manifest jsonb, p_origin text default 'import')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'releases.manage');
  problem text := public.platform_discover_manifest_problem(p_manifest);
  r public.platform_discover_releases;
begin
  if problem is not null then raise exception 'platform:invalid' using detail = problem; end if;
  if coalesce(p_manifest ->> 'status', '') <> 'draft' then
    raise exception 'platform:invalid' using detail = 'A new release starts as a draft.';
  end if;
  if p_origin not in ('catalog', 'import') then
    raise exception 'platform:invalid' using detail = 'Unknown origin.';
  end if;
  if exists (select 1 from public.platform_discover_releases o
              where o.release_key = p_manifest ->> 'id' or o.slug = p_manifest ->> 'slug') then
    raise exception 'platform:conflict' using detail = 'Release Studio already has a release with that id or address.';
  end if;
  insert into public.platform_discover_releases (release_key, slug, working, first_pr, last_pr, created_by, updated_by)
  values (p_manifest ->> 'id', p_manifest ->> 'slug', p_manifest,
          (p_manifest #>> '{source,firstPr}')::integer, (p_manifest #>> '{source,lastPr}')::integer, p_actor, p_actor)
  returning * into r;
  perform public.platform_audit(p_actor, role, 'discover.created', 'discover', r.id::text, null,
    jsonb_build_object('key', r.release_key, 'title', r.working ->> 'title', 'origin', p_origin,
                       'firstPr', r.first_pr, 'lastPr', r.last_pr));
  return public.platform_discover_admin_json(r) || jsonb_build_object('working', r.working);
end
$$;

-- Saving the working copy. Names the version it started from: a stale save
-- is a conflict, and nothing is overwritten.
create or replace function public.platform_admin_discover_save(p_actor uuid, p_id uuid, p_manifest jsonb, p_expected_version integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'releases.manage');
  problem text := public.platform_discover_manifest_problem(p_manifest);
  r public.platform_discover_releases;
  last_audit timestamptz;
begin
  if problem is not null then raise exception 'platform:invalid' using detail = problem; end if;
  select * into r from public.platform_discover_releases where id = p_id for update;
  if r.id is null then
    raise exception 'platform:not_found' using detail = 'No release with that id.';
  end if;
  if r.status = 'archived' then
    raise exception 'platform:invalid' using detail = 'An archived release can''t be edited.';
  end if;
  if p_expected_version is null or p_expected_version <> r.version then
    raise exception 'platform:conflict'
      using detail = format('Someone saved this release after you opened it (it is now at version %s). Load their version, or save yours over it.', r.version);
  end if;
  if r.working_state = 'review' then
    raise exception 'platform:conflict' using detail = 'It''s waiting for review. Return it to draft to edit it.';
  end if;
  if coalesce(p_manifest ->> 'status', '') <> 'draft' then
    raise exception 'platform:invalid' using detail = 'The working copy is always a draft.';
  end if;
  if r.current_revision is not null and (p_manifest ->> 'id' <> r.release_key or p_manifest ->> 'slug' <> r.slug) then
    raise exception 'platform:invalid' using detail = 'A published release keeps its id and address.';
  end if;
  if (p_manifest ->> 'id' <> r.release_key or p_manifest ->> 'slug' <> r.slug) and exists (
       select 1 from public.platform_discover_releases o
        where o.id <> r.id and (o.release_key = p_manifest ->> 'id' or o.slug = p_manifest ->> 'slug')) then
    raise exception 'platform:conflict' using detail = 'Another release already has that id or address.';
  end if;
  update public.platform_discover_releases
     set working = p_manifest, release_key = p_manifest ->> 'id', slug = p_manifest ->> 'slug',
         first_pr = (p_manifest #>> '{source,firstPr}')::integer, last_pr = (p_manifest #>> '{source,lastPr}')::integer,
         version = version + 1, updated_by = p_actor
   where id = p_id
  returning * into r;
  -- Drafts save as they're edited: one entry per administrator every ten minutes says enough.
  select max(l.created_at) into last_audit from public.platform_admin_audit_log l
   where l.target_type = 'discover' and l.target_id = p_id::text and l.actor_id = p_actor and l.action = 'discover.saved';
  if last_audit is null or last_audit < now() - interval '10 minutes' then
    perform public.platform_audit(p_actor, role, 'discover.saved', 'discover', r.id::text, null,
      jsonb_build_object('key', r.release_key, 'version', r.version, 'status', r.status));
  end if;
  return public.platform_discover_admin_json(r) || jsonb_build_object('working', r.working);
end
$$;

-- submit   the working copy → review (and a release never published with it)
-- return   review → draft
-- archive  a published release → archived: off every student surface, kept
-- `p_key` makes a retried request harmless; `p_expected_version` makes sure
-- the change applies to what the administrator last looked at.
create or replace function public.platform_admin_discover_action(
  p_actor uuid, p_id uuid, p_action text, p_expected_version integer, p_reason text default null, p_key uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, case when p_action = 'archive' then 'releases.publish' else 'releases.manage' end);
  r public.platform_discover_releases;
  was text;
  act text;
begin
  select * into r from public.platform_discover_releases where id = p_id for update;
  if r.id is null then
    raise exception 'platform:not_found' using detail = 'No release with that id.';
  end if;
  if p_key is not null and r.last_action_key = p_key then
    return public.platform_discover_repeat(r);
  end if;
  if p_expected_version is null or p_expected_version <> r.version then
    raise exception 'platform:conflict'
      using detail = format('The release changed after you opened it (it is now at version %s). Look at it again first.', r.version);
  end if;
  was := public.platform_discover_state(r.status, r.working_state);
  if p_action = 'submit' and r.status <> 'archived' and r.working_state = 'draft' then
    update public.platform_discover_releases
       set working_state = 'review', status = case when status = 'draft' then 'review' else status end,
           submitted_at = now(), submitted_by = p_actor, version = version + 1, updated_by = p_actor, last_action_key = p_key
     where id = p_id returning * into r;
    act := 'discover.submitted';
  elsif p_action = 'return' and r.status <> 'archived' and r.working_state = 'review' then
    update public.platform_discover_releases
       set working_state = 'draft', status = case when status = 'review' then 'draft' else status end,
           version = version + 1, updated_by = p_actor, last_action_key = p_key
     where id = p_id returning * into r;
    act := 'discover.returned';
  elsif p_action = 'archive' and r.status = 'published' then
    if char_length(btrim(coalesce(p_reason, ''))) < 5 then
      raise exception 'platform:invalid' using detail = 'Say why it''s archived, in at least 5 characters.';
    end if;
    update public.platform_discover_releases
       set status = 'archived', working_state = 'draft', archived_at = now(), archived_by = p_actor,
           version = version + 1, updated_by = p_actor, last_action_key = p_key
     where id = p_id returning * into r;
    act := 'discover.archived';
  else
    raise exception 'platform:invalid' using detail = format('A release that is %s can''t be changed that way.', was);
  end if;
  perform public.platform_audit(p_actor, role, act, 'discover', r.id::text, p_reason,
    jsonb_build_object('key', r.release_key, 'from', was, 'to', public.platform_discover_state(r.status, r.working_state), 'version', r.version));
  return public.platform_discover_admin_json(r);
end
$$;

-- Publishing the reviewed working copy as the next revision. The Admin API
-- planned it (src/lib/discover/studio-check.ts planPublication): the
-- manifest as published, the snapshot students read, the public page's view,
-- the brief and the fingerprint of what the owner previewed. This checks the
-- lifecycle, the version, that the working copy is still exactly what was
-- reviewed, the kind, the revision numbers and the range again, then writes
-- the revision and audits it, all in one transaction.
create or replace function public.platform_admin_discover_publish(
  p_actor uuid, p_id uuid, p_expected_version integer, p_kind text, p_working jsonb, p_manifest jsonb, p_snapshot jsonb,
  p_public jsonb, p_brief jsonb, p_fingerprint text, p_reason text default null, p_key uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'releases.publish');
  r public.platform_discover_releases;
  next_revision integer;
  next_announce integer;
  problem text := public.platform_discover_manifest_problem(p_manifest);
begin
  select * into r from public.platform_discover_releases where id = p_id for update;
  if r.id is null then
    raise exception 'platform:not_found' using detail = 'No release with that id.';
  end if;
  if p_key is not null and r.last_action_key = p_key then
    return public.platform_discover_repeat(r);
  end if;
  if r.status = 'archived' then
    raise exception 'platform:invalid' using detail = 'An archived release can''t be published again.';
  end if;
  if r.working_state <> 'review' then
    raise exception 'platform:conflict' using detail = 'Submit it for review first: only a release in review can be published.';
  end if;
  if p_expected_version is null or p_expected_version <> r.version then
    raise exception 'platform:conflict'
      using detail = format('The release changed after you opened it (it is now at version %s). Look at it again first.', r.version);
  end if;
  if p_working is distinct from r.working then
    raise exception 'platform:conflict' using detail = 'The working copy changed after it was checked. Look at it again first.';
  end if;
  if problem is not null then raise exception 'platform:invalid' using detail = problem; end if;
  if r.current_revision is null and p_kind <> 'release' then
    raise exception 'platform:invalid' using detail = 'The first publication is a new release.';
  end if;
  if r.current_revision is not null and p_kind not in ('correction', 'experience') then
    raise exception 'platform:invalid' using detail = 'A later revision is a content correction or a new experience revision.';
  end if;
  if coalesce(p_fingerprint, '') !~ '^[0-9a-f]{16}$' then
    raise exception 'platform:invalid' using detail = 'Missing the fingerprint of what was previewed.';
  end if;
  next_revision := coalesce(r.current_revision, 0) + 1;
  next_announce := case when p_kind in ('release', 'experience') then next_revision else coalesce(r.announce_revision, next_revision) end;
  if (p_manifest ->> 'status') is distinct from 'published'
     or (p_manifest ->> 'revision') is distinct from next_revision::text
     or (p_manifest #>> '{announcement,announceRevision}') is distinct from next_announce::text
     or (p_snapshot #>> '{release,revision}') is distinct from next_revision::text
     or (p_brief ->> 'revision') is distinct from next_revision::text
     or p_manifest ->> 'id' <> r.release_key or p_snapshot #>> '{release,id}' <> r.release_key then
    raise exception 'platform:conflict' using detail = 'The publication was prepared for another revision. Look at it again first.';
  end if;
  if jsonb_typeof(p_snapshot) is distinct from 'object' or (p_snapshot ->> 'format') is distinct from '1'
     or jsonb_typeof(p_snapshot -> 'features') is distinct from 'object' then
    raise exception 'platform:invalid' using detail = 'Unreadable snapshot.';
  end if;
  if exists (select 1 from public.platform_discover_releases o
              where o.id <> r.id and o.status in ('published', 'archived') and o.first_pr <= r.last_pr and r.first_pr <= o.last_pr) then
    raise exception 'platform:invalid' using detail = 'Its pull requests overlap a release that has been published. Later pull requests belong to a new release.';
  end if;
  insert into public.platform_discover_revisions
    (release_id, revision, kind, manifest, snapshot, public_view, brief, fingerprint, announce_revision, reason, created_by)
  values (r.id, next_revision, p_kind, p_manifest, p_snapshot, p_public, p_brief, p_fingerprint, next_announce,
          left(nullif(btrim(p_reason), ''), 500), p_actor);
  update public.platform_discover_releases
     set status = 'published', working_state = 'draft', current_revision = next_revision, announce_revision = next_announce,
         -- The working copy becomes the next revision's draft, starting from what was published.
         working = jsonb_set(jsonb_set(working, '{revision}', to_jsonb(next_revision + 1)), '{announcement,announceRevision}', to_jsonb(next_announce)),
         published_at = coalesce(published_at, now()), revised_at = now(), published_by = p_actor,
         version = version + 1, updated_by = p_actor, last_action_key = p_key
   where id = p_id returning * into r;
  delete from public.platform_discover_insights where release_id = r.id;
  perform public.platform_audit(p_actor, role, 'discover.published', 'discover', r.id::text, p_reason,
    jsonb_build_object('key', r.release_key, 'revision', next_revision, 'kind', p_kind, 'fingerprint', p_fingerprint,
                       'announceRevision', next_announce));
  return public.platform_discover_admin_json(r);
end
$$;

-- An earlier revision's content, published again as the newest revision.
-- The content is the earlier revision's own (the fingerprints must match);
-- nobody is told again. The working copy is kept, renumbered.
create or replace function public.platform_admin_discover_rollback(
  p_actor uuid, p_id uuid, p_to_revision integer, p_expected_version integer, p_manifest jsonb, p_snapshot jsonb,
  p_public jsonb, p_brief jsonb, p_fingerprint text, p_reason text, p_key uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'releases.publish');
  r public.platform_discover_releases;
  t public.platform_discover_revisions;
  next_revision integer;
  was integer;
begin
  select * into r from public.platform_discover_releases where id = p_id for update;
  if r.id is null then
    raise exception 'platform:not_found' using detail = 'No release with that id.';
  end if;
  if p_key is not null and r.last_action_key = p_key then
    return public.platform_discover_repeat(r);
  end if;
  if r.status <> 'published' then
    raise exception 'platform:invalid' using detail = 'Only a published release can be rolled back.';
  end if;
  if p_expected_version is null or p_expected_version <> r.version then
    raise exception 'platform:conflict'
      using detail = format('The release changed after you opened it (it is now at version %s). Look at it again first.', r.version);
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'platform:invalid' using detail = 'Say why, in at least 5 characters. It''s kept in the audit log.';
  end if;
  select * into t from public.platform_discover_revisions where release_id = r.id and revision = p_to_revision;
  if t.id is null then
    raise exception 'platform:not_found' using detail = 'That revision doesn''t exist.';
  end if;
  if t.revision >= r.current_revision then
    raise exception 'platform:invalid' using detail = 'Choose an earlier revision than the one published.';
  end if;
  if p_fingerprint is distinct from t.fingerprint then
    raise exception 'platform:conflict' using detail = 'That isn''t the earlier revision''s content.';
  end if;
  next_revision := r.current_revision + 1;
  if (p_manifest ->> 'revision') is distinct from next_revision::text or (p_snapshot #>> '{release,revision}') is distinct from next_revision::text
     or (p_brief ->> 'revision') is distinct from next_revision::text or (p_manifest ->> 'status') is distinct from 'published'
     or (p_manifest #>> '{announcement,announceRevision}') is distinct from r.announce_revision::text then
    raise exception 'platform:conflict' using detail = 'The rollback was prepared for another revision. Look at it again first.';
  end if;
  was := r.current_revision;
  insert into public.platform_discover_revisions
    (release_id, revision, kind, manifest, snapshot, public_view, brief, fingerprint, announce_revision, restored_from, reason, created_by)
  values (r.id, next_revision, 'rollback', p_manifest, p_snapshot, p_public, p_brief, p_fingerprint, r.announce_revision,
          t.revision, left(btrim(p_reason), 500), p_actor);
  update public.platform_discover_releases
     set current_revision = next_revision, revised_at = now(), published_by = p_actor,
         working = jsonb_set(working, '{revision}', to_jsonb(next_revision + 1)),
         version = version + 1, updated_by = p_actor, last_action_key = p_key
   where id = p_id returning * into r;
  delete from public.platform_discover_insights where release_id = r.id;
  perform public.platform_audit(p_actor, role, 'discover.rolled_back', 'discover', r.id::text, p_reason,
    jsonb_build_object('key', r.release_key, 'revision', next_revision, 'restored', t.revision, 'replaced', was, 'fingerprint', p_fingerprint));
  return public.platform_discover_admin_json(r);
end
$$;

-- Only a release that was never published can be deleted; anything students
-- may have read is archived instead, and keeps its revisions.
create or replace function public.platform_admin_discover_delete(p_actor uuid, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'releases.manage');
  r public.platform_discover_releases;
begin
  select * into r from public.platform_discover_releases where id = p_id for update;
  if r.id is null then
    raise exception 'platform:not_found' using detail = 'No release with that id.';
  end if;
  if r.current_revision is not null or exists (select 1 from public.platform_discover_revisions v where v.release_id = r.id) then
    raise exception 'platform:invalid' using detail = 'A release that has been published is archived, never deleted.';
  end if;
  delete from public.platform_discover_insights where release_id = r.id;
  delete from public.platform_discover_releases where id = r.id;
  perform public.platform_audit(p_actor, role, 'discover.deleted', 'discover', r.id::text, null,
    jsonb_build_object('key', r.release_key, 'title', r.working ->> 'title'));
  return jsonb_build_object('deleted', true, 'id', r.id);
end
$$;

-- The announcement: a Popup Studio draft made from the published release, and
-- linked to it. Popup Studio's own save checks the campaign and needs
-- popups.manage; publishing it stays in Popup Studio, with its own review.
-- Publishing a release never publishes a campaign.
create or replace function public.platform_admin_discover_link_popup(p_actor uuid, p_id uuid, p_fields jsonb, p_expected_version integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'releases.manage');
  r public.platform_discover_releases;
  c public.platform_popup_campaigns;
  made jsonb;
begin
  perform public.platform_assert(p_actor, 'popups.manage');
  select * into r from public.platform_discover_releases where id = p_id for update;
  if r.id is null then
    raise exception 'platform:not_found' using detail = 'No release with that id.';
  end if;
  if r.status <> 'published' then
    raise exception 'platform:invalid' using detail = 'Publish the release before creating its announcement.';
  end if;
  if p_expected_version is null or p_expected_version <> r.version then
    raise exception 'platform:conflict'
      using detail = format('The release changed after you opened it (it is now at version %s). Look at it again first.', r.version);
  end if;
  if r.popup_campaign_id is not null then
    select * into c from public.platform_popup_campaigns where id = r.popup_campaign_id;
    if c.id is not null and c.status <> 'archived' then
      raise exception 'platform:conflict' using detail = 'This release already has an announcement campaign. Open it in Popup Studio.';
    end if;
  end if;
  if coalesce(p_fields ->> 'templateKey', '') <> 'discover_release' then
    raise exception 'platform:invalid' using detail = 'A release''s announcement starts from the What''s new template.';
  end if;
  made := public.platform_admin_popup_save(p_actor, null, p_fields, null);
  update public.platform_discover_releases
     set popup_campaign_id = (made ->> 'id')::uuid, version = version + 1, updated_by = p_actor
   where id = p_id returning * into r;
  perform public.platform_audit(p_actor, role, 'discover.popup_linked', 'discover', r.id::text, null,
    jsonb_build_object('key', r.release_key, 'campaign', made ->> 'id', 'revision', r.current_revision));
  return public.platform_discover_admin_json(r) || jsonb_build_object('campaign', made);
end
$$;

-- How a release is explored, in aggregate, from students' own profiles:
--   reached     accounts whose profile has a record for the release (they
--               opened it at least once, on a synced account)
--   completed   records marked completed (an explicit finish, or every chapter)
--   inProgress  reached, not completed
--   dismissed   announcement dismissed without finishing (seen at or past
--               the announcement revision, not completed)
--   chapters    per chapter of the current revision, records listing it done
-- Staff accounts are left out. Any count under 5 is returned as null, so no
-- figure can single anyone out; the demo and accounts kept only in a
-- browser never reach the database at all. Kept for ten minutes.
create or replace function public.platform_admin_discover_insights(p_actor uuid, p_id uuid, p_fresh boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_assert(p_actor, 'releases.analytics.read');
  r public.platform_discover_releases;
  cached public.platform_discover_insights;
  k constant integer := 5;
  keep interval;
  figures jsonb;
  chapter_ids text[];
  popup jsonb;
begin
  select * into r from public.platform_discover_releases where id = p_id;
  if r.id is null then
    raise exception 'platform:not_found' using detail = 'No release with that id.';
  end if;
  if r.current_revision is null then
    return jsonb_build_object('available', false, 'reason', 'Figures begin once the release is published.');
  end if;
  select * into cached from public.platform_discover_insights where release_id = r.id;
  -- A fresh count is allowed once a minute; otherwise the last one serves for ten.
  keep := case when p_fresh then interval '1 minute' else interval '10 minutes' end;
  if cached.release_id is not null and cached.revision = r.current_revision and cached.computed_at > now() - keep then
    return cached.figures || jsonb_build_object('cached', true);
  end if;
  select array(select jsonb_array_elements(v.manifest -> 'chapters') ->> 'id') into chapter_ids
    from public.platform_discover_revisions v where v.release_id = r.id and v.revision = r.current_revision;
  with recs as (
    select s.data #> array['profile', 'discover', r.release_key] as rec
      from public.chronicle_state s
     where jsonb_typeof(s.data #> array['profile', 'discover', r.release_key]) = 'object'
       and not exists (select 1 from public.platform_admin_memberships m where m.user_id = s.user_id)
  ), counted as (
    select count(*) as reached,
           count(*) filter (where rec ->> 'status' = 'completed') as completed,
           count(*) filter (where rec ->> 'status' = 'started') as in_progress,
           count(*) filter (where rec ->> 'status' <> 'completed'
                              and jsonb_typeof(rec -> 'seen') = 'number'
                              and (rec ->> 'seen')::numeric >= coalesce(r.announce_revision, 1)) as dismissed
      from recs
  ), per_chapter as (
    select c.id, count(*) as n
      from recs, jsonb_array_elements_text(case when jsonb_typeof(rec -> 'chapters') = 'array' then rec -> 'chapters' else '[]'::jsonb end) as c(id)
     where c.id = any (chapter_ids)
     group by c.id
  )
  select jsonb_build_object(
    'available', true,
    'revision', r.current_revision,
    'minimum', k,
    'reached', case when counted.reached >= k then counted.reached end,
    'completed', case when counted.completed >= k then counted.completed end,
    'inProgress', case when counted.in_progress >= k then counted.in_progress end,
    'dismissed', case when counted.dismissed >= k then counted.dismissed end,
    'chapters', coalesce((select jsonb_object_agg(pc.id, case when pc.n >= k then pc.n end) from per_chapter pc), '{}'::jsonb),
    'asOf', now())
    into figures
    from counted;
  if r.popup_campaign_id is not null then
    select jsonb_build_object('id', c.id, 'name', c.name, 'status', c.status, 'state', public.platform_popup_state(c),
             'reached', case when (f ->> 'reached')::integer >= k then (f ->> 'reached')::integer end,
             'primary', case when (f ->> 'primary')::integer >= k then (f ->> 'primary')::integer end,
             'dismissed', case when (f ->> 'dismissed')::integer >= k then (f ->> 'dismissed')::integer end,
             'snoozedAccounts', case when (f ->> 'snoozedAccounts')::integer >= k then (f ->> 'snoozedAccounts')::integer end)
      into popup
      from public.platform_popup_campaigns c, lateral public.platform_popup_figures(c.id) f
     where c.id = r.popup_campaign_id;
  end if;
  figures := figures || jsonb_build_object('popup', popup);
  insert into public.platform_discover_insights (release_id, revision, figures, computed_at)
  values (r.id, r.current_revision, figures, now())
  on conflict (release_id) do update set revision = excluded.revision, figures = excluded.figures, computed_at = excluded.computed_at;
  return figures || jsonb_build_object('cached', false);
end
$$;

-- 6. What everyone may read ───────────────────────────────────────────
-- Published releases only, each at its current revision. A release whose
-- current revision can't be found (a partial restore) isn't returned at
-- all: the app then shows nothing of it, rather than something broken.

create or replace function public.platform_public_discover_index()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'releases', coalesce((
      select jsonb_agg(v.brief || jsonb_build_object(
               'publishedAt', r.published_at,
               'revisedAt', case when v.revision > 1 then v.created_at end,
               'popupCampaignId', r.popup_campaign_id,
               'hasPublicPage', v.public_view is not null)
             order by r.last_pr desc)
        from public.platform_discover_releases r
        join public.platform_discover_revisions v on v.release_id = r.id and v.revision = r.current_revision
       where r.status = 'published'), '[]'::jsonb),
    -- Announcements of releases taken off the student surfaces: the app never shows them.
    'retiredCampaigns', coalesce((
      select jsonb_agg(r.popup_campaign_id)
        from public.platform_discover_releases r
       where r.status = 'archived' and r.popup_campaign_id is not null), '[]'::jsonb))
$$;

create or replace function public.platform_public_discover_release(p_key text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('snapshot', v.snapshot, 'revision', v.revision, 'publishedAt', r.published_at,
                            'revisedAt', case when v.revision > 1 then v.created_at end)
    from public.platform_discover_releases r
    join public.platform_discover_revisions v on v.release_id = r.id and v.revision = r.current_revision
   where r.status = 'published' and public.platform_discover_key_ok(p_key) and (r.release_key = p_key or r.slug = p_key)
   limit 1
$$;

-- The public page (/whats-new): the releases that have one, newest first,
-- and the view of the one asked for (the newest when none is named).
create or replace function public.platform_public_discover_page(p_key text default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with listed as (
    select r.release_key, r.slug, r.last_pr, r.published_at, v.revision, v.created_at, v.public_view
      from public.platform_discover_releases r
      join public.platform_discover_revisions v on v.release_id = r.id and v.revision = r.current_revision
     where r.status = 'published' and v.public_view is not null
  )
  select jsonb_build_object(
    'releases', coalesce((select jsonb_agg(jsonb_build_object(
                   'key', l.release_key, 'slug', l.slug, 'title', l.public_view ->> 'title', 'subtitle', l.public_view ->> 'subtitle',
                   'publishedAt', l.published_at, 'revisedAt', case when l.revision > 1 then l.created_at end) order by l.last_pr desc)
                 from listed l), '[]'::jsonb),
    'view', (select l.public_view || jsonb_build_object('revisedAt', case when l.revision > 1 then l.created_at end)
               from listed l
              where (p_key is null or (public.platform_discover_key_ok(p_key) and (l.release_key = p_key or l.slug = p_key)))
              order by l.last_pr desc limit 1))
$$;

-- 7. Live updates ─────────────────────────────────────────────────────
-- `discover`: any release changing (the Admin Center); a release students
-- may see being published, revised, rolled back, archived or getting its
-- announcement (every open app, which reloads what it shows).

drop trigger if exists platform_live_discover on public.platform_discover_releases;
create trigger platform_live_discover after insert or update or delete on public.platform_discover_releases
  for each row execute function public.platform_live_notify('platform-admin-updates', 'discover');
drop trigger if exists platform_live_discover_published on public.platform_discover_releases;
create trigger platform_live_discover_published after update on public.platform_discover_releases
  for each row when ((old.status in ('published', 'archived') or new.status in ('published', 'archived'))
                     and (old.status is distinct from new.status or old.current_revision is distinct from new.current_revision
                          or old.popup_campaign_id is distinct from new.popup_campaign_id))
  execute function public.platform_live_notify('platform-updates', 'discover');

-- 8. Who may call what ────────────────────────────────────────────────
-- Everything here is first closed to everyone, then opened to exactly one
-- audience: platform_admin_discover* to the service role, the three
-- platform_public_discover* to anyone. Helpers and triggers stay closed.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and (p.proname like 'platform\_discover\_%' or p.proname like 'platform\_admin\_discover%'
            or p.proname like 'platform\_public\_discover%' or p.proname = 'platform_role_permissions')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname like 'platform\_admin\_discover%' then
      execute format('grant execute on function %s to service_role', f.sig);
    elsif f.proname like 'platform\_public\_discover%' then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    end if;
  end loop;
end
$$;
