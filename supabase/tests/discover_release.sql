-- ════════════════════════════════════════════════════════════════
-- Release Studio checks (Project DISCOVER, Phase 03)
--
-- Proves inside the database that Release Studio's rules hold whatever the
-- app does: no table is reachable from a browser, each role reaches only its
-- part, a stale save is a conflict, only a reviewed working copy publishes
-- and only exactly as reviewed, published revisions never change, a
-- correction never announces again, a rollback brings back an earlier
-- revision's own content, the public functions return published content
-- only (and nothing at all for a release a partial restore left without its
-- revision), the announcement is created as a Popup Studio draft and never
-- published by Release Studio, and the figures never show fewer than five.
--
-- Run it in the Supabase SQL Editor after the migrations, or with
-- `npm run test:db`. One transaction, rolled back. Success is one row:
-- "All release studio checks passed". A failure stops at "FAIL: …".
-- ════════════════════════════════════════════════════════════════

begin;

create function public.dr_expect_error(p_sql text, p_pattern text)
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

-- A release manifest, as src/lib/discover/schema.ts writes it (the database
-- checks only its outline; the Admin API validates it in full).
create function public.dr_manifest(p_key text, p_first integer, p_last integer, p_title text default 'The Next Chapter')
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'id', p_key, 'schemaVersion', 1, 'revision', 1, 'slug', p_key, 'kind', 'major', 'title', p_title,
    'subtitle', 'Discover what''s new in DoOrDie', 'summary', 'Seven chapters on what changed.', 'status', 'draft',
    'source', jsonb_build_object('repository', 'owner/repo', 'firstPr', p_first, 'lastPr', p_last,
      'baseCommit', repeat('a', 40), 'targetCommit', repeat('b', 40), 'auditedAt', '2026-12-01T00:00:00Z',
      'includedPrs', jsonb_build_array(p_first, p_last), 'excludedPrs', '[]'::jsonb),
    'chapters', '[{"id":"one","title":"One","headline":"First.","introduced":"Something new.","matters":"It helps.",
                   "features":[{"feature":"f1","role":"lead"}],
                   "presentation":{"layout":"editorial","art":"notebook","motion":"calm"},"actions":[]}]'::jsonb,
    'availability', '{"students":true,"demo":true,"public":true}'::jsonb,
    'announcement', '{"enabled":true,"announceRevision":1}'::jsonb,
    'releaseNotes', '[]'::jsonb)
$$;

-- What the Admin API sends to publish revision `p_revision`.
create function public.dr_published(p_working jsonb, p_revision integer, p_announce integer)
returns jsonb
language sql
as $$
  select p_working || jsonb_build_object('status', 'published', 'revision', p_revision, 'publishedAt', '2026-12-10T05:00:00Z',
                                         'announcement', jsonb_build_object('enabled', true, 'announceRevision', p_announce))
$$;

create function public.dr_snapshot(p_manifest jsonb)
returns jsonb
language sql
as $$
  select jsonb_build_object('format', 1, 'release', p_manifest,
    'features', jsonb_build_object('f1', jsonb_build_object('id', 'f1', 'name', 'Feature one', 'summary', 'It does one thing.')),
    'more', '[]'::jsonb, 'notes', '[]'::jsonb)
$$;

create function public.dr_brief(p_manifest jsonb)
returns jsonb
language sql
as $$
  select jsonb_build_object('id', p_manifest ->> 'id', 'slug', p_manifest ->> 'slug', 'revision', (p_manifest ->> 'revision')::integer,
    'announceRevision', (p_manifest #>> '{announcement,announceRevision}')::integer, 'title', p_manifest ->> 'title',
    'status', 'published', 'chapterIds', '["one"]'::jsonb)
$$;

insert into auth.users (id, email, created_at) values
  ('7a000000-0000-4000-8000-000000000001', 'owner@discover-check.invalid', now() - interval '90 days'),
  ('7b000000-0000-4000-8000-000000000002', 'admin@discover-check.invalid', now() - interval '90 days'),
  ('7c000000-0000-4000-8000-000000000003', 'moderator@discover-check.invalid', now() - interval '90 days'),
  ('7d000000-0000-4000-8000-000000000004', 'student@discover-check.invalid', now() - interval '60 days');
insert into public.platform_admin_memberships (user_id, role) values
  ('7a000000-0000-4000-8000-000000000001', 'super_admin'),
  ('7b000000-0000-4000-8000-000000000002', 'admin'),
  ('7c000000-0000-4000-8000-000000000003', 'moderator');

-- ── 1. Nothing is reachable from a browser ───────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"7d000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
do $$
declare t text;
begin
  foreach t in array array['platform_discover_releases', 'platform_discover_revisions', 'platform_discover_insights'] loop
    perform public.dr_expect_error(format('select count(*) from public.%I', t), 'permission denied%');
    perform public.dr_expect_error(format('delete from public.%I', t), 'permission denied%');
  end loop;
  perform public.dr_expect_error(
    $q$insert into public.platform_discover_releases (release_key, slug, working, first_pr, last_pr) values ('x', 'x', '{}', 1, 2)$q$,
    'permission denied%');
  -- The Admin Center's functions are closed to students, whoever they name as the actor.
  perform public.dr_expect_error($q$select public.platform_admin_discover_list('7a000000-0000-4000-8000-000000000001')$q$, 'permission denied%');
  perform public.dr_expect_error(
    $q$select public.platform_admin_discover_create('7a000000-0000-4000-8000-000000000001', public.dr_manifest('sneaky', 1, 2))$q$,
    'permission denied%');
  -- Helpers are closed to everyone.
  perform public.dr_expect_error($q$select public.platform_discover_manifest_problem('{}')$q$, 'permission denied%');
  -- What anyone may read is open, and empty while nothing is published.
  if jsonb_array_length(public.platform_public_discover_index() -> 'releases') <> 0 then
    raise exception 'FAIL: the public index lists something before anything is published';
  end if;
end $$;
reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  perform public.dr_expect_error($q$select count(*) from public.platform_discover_revisions$q$, 'permission denied%');
  perform public.dr_expect_error($q$select public.platform_admin_discover_insights(gen_random_uuid(), gen_random_uuid())$q$, 'permission denied%');
  if public.platform_public_discover_release('the-next-chapter') is not null then
    raise exception 'FAIL: a release is readable before it is published';
  end if;
  if public.platform_public_discover_page(null) ->> 'view' is not null then
    raise exception 'FAIL: the public page has a view before anything is published';
  end if;
end $$;
reset role;

-- Every function this migration adds opens to exactly its audience, with a pinned search path.
do $$
declare
  f record;
  public_fn boolean;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 'platform\_discover\_%' or p.proname like 'platform\_admin\_discover%'
                                            or p.proname like 'platform\_public\_discover%') loop
    public_fn := f.proname like 'platform\_public\_discover%';
    if has_function_privilege('anon', f.oid, 'execute') is distinct from public_fn then raise exception 'FAIL: anon execute on % is wrong', f.proname; end if;
    if has_function_privilege('authenticated', f.oid, 'execute') is distinct from public_fn then
      raise exception 'FAIL: authenticated execute on % is wrong', f.proname;
    end if;
    if f.proname like 'platform\_admin\_discover%' and not has_function_privilege('service_role', f.oid, 'execute') then
      raise exception 'FAIL: the service role can''t run %', f.proname;
    end if;
    if not exists (select 1 from pg_proc p where p.oid = f.oid and p.proconfig @> array['search_path=""']) then
      raise exception 'FAIL: % has no pinned search_path', f.proname;
    end if;
  end loop;
end $$;

-- ── 2. Permissions: the same matrix as roles.ts ───────────────────────
do $$
begin
  if not (public.platform_role_permissions('super_admin') @> array['releases.manage', 'releases.publish', 'releases.analytics.read'])
     or not (public.platform_role_permissions('admin') @> array['releases.manage', 'releases.analytics.read'])
     or 'releases.publish' = any (public.platform_role_permissions('admin', '{"admins_read_audit": true}'))
     or public.platform_role_permissions('moderator', '{"moderators_handle_feedback": true, "moderators_hide_reviews": true}')
        && array['releases.manage', 'releases.publish', 'releases.analytics.read']
     or cardinality(public.platform_role_permissions('student')) <> 0 then
    raise exception 'FAIL: Release Studio''s permissions are not what roles.ts says';
  end if;
end $$;

-- ── 3. Creating and saving: valid drafts only, stale saves refused ────
set local role service_role;
do $$
declare
  owner uuid := '7a000000-0000-4000-8000-000000000001';
  adm uuid := '7b000000-0000-4000-8000-000000000002';
  modr uuid := '7c000000-0000-4000-8000-000000000003';
  r jsonb;
  rid uuid;
  m jsonb;
begin
  perform public.dr_expect_error(format('select public.platform_admin_discover_list(%L)', modr), 'platform:forbidden');
  perform public.dr_expect_error(format('select public.platform_admin_discover_create(%L, %L)', modr, public.dr_manifest('the-next-chapter', 86, 111)), 'platform:forbidden');
  -- Malformed manifests never reach the table.
  perform public.dr_expect_error(format('select public.platform_admin_discover_create(%L, %L)', adm, '[]'), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_create(%L, %L)', adm, public.dr_manifest('the-next-chapter', 86, 111) || '{"schemaVersion": 2}'), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_create(%L, %L)', adm, public.dr_manifest('Not A Key', 86, 111)), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_create(%L, %L)', adm, public.dr_manifest('history', 86, 111)), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_create(%L, %L)', adm, public.dr_manifest('the-next-chapter', 111, 86)), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_create(%L, %L)', adm,
    public.dr_manifest('the-next-chapter', 86, 111) || jsonb_build_object('chapters', (select jsonb_agg(c) from jsonb_array_elements(public.dr_manifest('a', 1, 2) -> 'chapters') c, generate_series(1, 13)))), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_create(%L, %L)', adm,
    public.dr_manifest('the-next-chapter', 86, 111) || jsonb_build_object('summary', repeat('x', 210000))), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_create(%L, %L)', adm, public.dr_manifest('the-next-chapter', 86, 111) || '{"status": "published"}'), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_create(%L, %L, %L)', adm, public.dr_manifest('the-next-chapter', 86, 111), 'github'), 'platform:invalid');

  -- An Admin prepares; the release is a draft at version 1.
  r := public.platform_admin_discover_create(adm, public.dr_manifest('the-next-chapter', 86, 111), 'catalog');
  rid := (r ->> 'id')::uuid;
  if r ->> 'status' <> 'draft' or r ->> 'workingState' <> 'draft' or (r ->> 'version')::integer <> 1 or r ->> 'currentRevision' is not null then
    raise exception 'FAIL: a new release isn''t a draft at version 1: %', r;
  end if;
  perform public.dr_expect_error(format('select public.platform_admin_discover_create(%L, %L)', adm, public.dr_manifest('the-next-chapter', 86, 111)), 'platform:conflict');

  -- Two editors start from version 1: the first save wins, the second is a conflict and changes nothing.
  m := public.dr_manifest('the-next-chapter', 86, 111) || '{"subtitle": "First editor''s words"}';
  r := public.platform_admin_discover_save(adm, rid, m, 1);
  if (r ->> 'version')::integer <> 2 or r #>> '{working,subtitle}' <> 'First editor''s words' then raise exception 'FAIL: the save didn''t take: %', r; end if;
  perform public.dr_expect_error(format('select public.platform_admin_discover_save(%L, %L, %L, 1)', owner, rid,
    public.dr_manifest('the-next-chapter', 86, 111) || '{"subtitle": "Second editor''s words"}'), 'platform:conflict');
  perform public.dr_expect_error(format('select public.platform_admin_discover_save(%L, %L, %L, null)', owner, rid, m), 'platform:conflict');
  if (select working ->> 'subtitle' from public.platform_discover_releases where release_key = 'the-next-chapter') <> 'First editor''s words' then
    raise exception 'FAIL: a stale save overwrote the newer one';
  end if;
  perform public.dr_expect_error(format('select public.platform_admin_discover_save(%L, %L, %L, 2)', adm, rid, m || '{"status": "published"}'), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_save(%L, %L, %L, 2)', modr, rid, m), 'platform:forbidden');
  perform public.dr_expect_error(format('select public.platform_admin_discover_save(%L, %L, %L, 2)', adm, gen_random_uuid(), m), 'platform:not_found');
end $$;

-- ── 4. Review and publication ─────────────────────────────────────────
do $$
declare
  owner uuid := '7a000000-0000-4000-8000-000000000001';
  adm uuid := '7b000000-0000-4000-8000-000000000002';
  rid uuid := (select x.id from public.platform_discover_releases x where x.release_key = 'the-next-chapter');
  working jsonb := (select x.working from public.platform_discover_releases x where x.release_key = 'the-next-chapter');
  key uuid := gen_random_uuid();
  pub jsonb;
  r jsonb;
begin
  -- Only a release in review publishes.
  pub := public.dr_published(working, 1, 1);
  perform public.dr_expect_error(format('select public.platform_admin_discover_publish(%L, %L, 2, %L, %L, %L, %L, %L, %L, %L)', owner, rid, 'release',
    working, pub, public.dr_snapshot(pub), '{}', public.dr_brief(pub), '0123456789abcdef'), 'platform:conflict');
  r := public.platform_admin_discover_action(adm, rid, 'submit', 2, null, key);
  if r ->> 'status' <> 'review' or r ->> 'workingState' <> 'review' or (r ->> 'version')::integer <> 3 then raise exception 'FAIL: submit: %', r; end if;
  -- The same request again changes nothing.
  r := public.platform_admin_discover_action(adm, rid, 'submit', 2, null, key);
  if (r ->> 'repeat')::boolean is not true or (r ->> 'version')::integer <> 3 then raise exception 'FAIL: a retried submit did something: %', r; end if;
  -- In review, nobody edits; return it to draft first.
  perform public.dr_expect_error(format('select public.platform_admin_discover_save(%L, %L, %L, 3)', adm, rid, working), 'platform:conflict');
  r := public.platform_admin_discover_action(adm, rid, 'return', 3);
  if r ->> 'status' <> 'draft' then raise exception 'FAIL: return: %', r; end if;
  r := public.platform_admin_discover_action(adm, rid, 'submit', 4);
  -- An Admin prepares but doesn't publish.
  perform public.dr_expect_error(format('select public.platform_admin_discover_publish(%L, %L, 5, %L, %L, %L, %L, %L, %L, %L)', adm, rid, 'release',
    working, pub, public.dr_snapshot(pub), '{}', public.dr_brief(pub), '0123456789abcdef'), 'platform:forbidden');
  -- Exactly what was reviewed, as the right kind, at the right revision, at the version looked at.
  perform public.dr_expect_error(format('select public.platform_admin_discover_publish(%L, %L, 4, %L, %L, %L, %L, %L, %L, %L)', owner, rid, 'release',
    working, pub, public.dr_snapshot(pub), '{}', public.dr_brief(pub), '0123456789abcdef'), 'platform:conflict');
  perform public.dr_expect_error(format('select public.platform_admin_discover_publish(%L, %L, 5, %L, %L, %L, %L, %L, %L, %L)', owner, rid, 'release',
    working || '{"subtitle": "Not what was reviewed"}', pub, public.dr_snapshot(pub), '{}', public.dr_brief(pub), '0123456789abcdef'), 'platform:conflict');
  perform public.dr_expect_error(format('select public.platform_admin_discover_publish(%L, %L, 5, %L, %L, %L, %L, %L, %L, %L)', owner, rid, 'correction',
    working, pub, public.dr_snapshot(pub), '{}', public.dr_brief(pub), '0123456789abcdef'), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_publish(%L, %L, 5, %L, %L, %L, %L, %L, %L, %L)', owner, rid, 'release',
    working, public.dr_published(working, 2, 2), public.dr_snapshot(public.dr_published(working, 2, 2)), '{}', public.dr_brief(public.dr_published(working, 2, 2)), '0123456789abcdef'), 'platform:conflict');
  perform public.dr_expect_error(format('select public.platform_admin_discover_publish(%L, %L, 5, %L, %L, %L, %L, %L, %L, %L)', owner, rid, 'release',
    working, pub, public.dr_snapshot(pub), '{}', public.dr_brief(pub), 'not-a-fingerprint'), 'platform:invalid');

  r := public.platform_admin_discover_publish(owner, rid, 5, 'release', working, pub, public.dr_snapshot(pub),
    jsonb_build_object('format', 1, 'id', 'the-next-chapter', 'title', 'The Next Chapter', 'subtitle', 'Discover what''s new in DoOrDie'),
    public.dr_brief(pub), '0123456789abcdef', 'Ready for students', gen_random_uuid());
  if r ->> 'status' <> 'published' or (r ->> 'currentRevision')::integer <> 1 or (r ->> 'announceRevision')::integer <> 1
     or r ->> 'workingState' <> 'draft' or r ->> 'publishedAt' is null then
    raise exception 'FAIL: publish: %', r;
  end if;
  -- The working copy becomes the next revision's draft.
  if (select (x.working ->> 'revision')::integer from public.platform_discover_releases x where x.id = rid) <> 2 then
    raise exception 'FAIL: the working copy wasn''t renumbered for the next revision';
  end if;
  if not exists (select 1 from public.platform_admin_audit_log where action = 'discover.published' and target_id = rid::text
                  and actor_id = owner and actor_role = 'super_admin' and metadata ->> 'kind' = 'release' and reason = 'Ready for students') then
    raise exception 'FAIL: the publication wasn''t audited';
  end if;
  -- A later release, still a draft, and one in review: neither may show anywhere public.
  perform public.platform_admin_discover_create(adm, public.dr_manifest('a-later-release', 112, 120, 'A Later Release'), 'import');
  r := public.platform_admin_discover_create(adm, public.dr_manifest('in-review', 121, 125, 'In Review'), 'import');
  perform public.platform_admin_discover_action(adm, (r ->> 'id')::uuid, 'submit', 1);
end $$;
reset role;

-- ── 5. What everyone may read: published content only ─────────────────
set local role anon;
do $$
declare
  idx jsonb := public.platform_public_discover_index();
  rel jsonb := public.platform_public_discover_release('the-next-chapter');
  k text;
begin
  if jsonb_array_length(idx -> 'releases') <> 1 or idx #>> '{releases,0,id}' <> 'the-next-chapter'
     or (idx #>> '{releases,0,revision}')::integer <> 1 or idx #>> '{releases,0,publishedAt}' is null then
    raise exception 'FAIL: the public index: %', idx;
  end if;
  if rel is null or (rel ->> 'revision')::integer <> 1 or rel #>> '{snapshot,release,status}' <> 'published' then
    raise exception 'FAIL: the published release: %', rel;
  end if;
  if rel::text like '%"version"%' or idx::text like '%workingState%' or idx::text like '%Email%' then
    raise exception 'FAIL: the public answer carries Studio details';
  end if;
  if public.platform_public_discover_release('../admin') is not null or public.platform_public_discover_release(null) is not null then
    raise exception 'FAIL: an odd key read something';
  end if;
  if public.platform_public_discover_page(null) #>> '{view,id}' <> 'the-next-chapter' then
    raise exception 'FAIL: the public page''s view';
  end if;
  foreach k in array array['a-later-release', 'in-review'] loop
    if public.platform_public_discover_release(k) is not null or idx::text like '%' || k || '%'
       or public.platform_public_discover_page(k) ->> 'view' is not null or public.platform_public_discover_page(null)::text like '%' || k || '%' then
      raise exception 'FAIL: % is public before it is published', k;
    end if;
  end loop;
end $$;
reset role;

-- ── 6. Revisions never change; corrections never announce again ────────
set local role service_role;
do $$
declare
  owner uuid := '7a000000-0000-4000-8000-000000000001';
  adm uuid := '7b000000-0000-4000-8000-000000000002';
  rid uuid := (select x.id from public.platform_discover_releases x where x.release_key = 'the-next-chapter');
  r jsonb;
  v integer;
  working jsonb;
  pub jsonb;
begin
  perform public.dr_expect_error('update public.platform_discover_revisions set fingerprint = ''ffffffffffffffff''', 'platform:conflict');
  perform public.dr_expect_error('delete from public.platform_discover_revisions', 'platform:conflict');
  perform public.dr_expect_error(format('select public.platform_admin_discover_delete(%L, %L)', owner, rid), 'platform:invalid');
  -- A published release keeps its id and address.
  v := (select x.version from public.platform_discover_releases x where x.id = rid);
  working := (select w.working from public.platform_discover_releases w where w.release_key = 'the-next-chapter');
  perform public.dr_expect_error(format('select public.platform_admin_discover_save(%L, %L, %L, %s)', adm, rid,
    working || '{"slug": "another-address"}', v), 'platform:invalid');

  -- Revision 2: a content correction. The announcement revision stays 1.
  r := public.platform_admin_discover_save(adm, rid, working || '{"subtitle": "Better words"}', v);
  r := public.platform_admin_discover_action(adm, rid, 'submit', (r ->> 'version')::integer);
  working := (select w.working from public.platform_discover_releases w where w.release_key = 'the-next-chapter');
  pub := public.dr_published(working, 2, 1);
  perform public.dr_expect_error(format('select public.platform_admin_discover_publish(%L, %L, %s, %L, %L, %L, %L, %L, %L, %L)', owner, rid,
    (r ->> 'version')::integer, 'release', working, pub, public.dr_snapshot(pub), null, public.dr_brief(pub), '1111111111111111'), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_publish(%L, %L, %s, %L, %L, %L, %L, %L, %L, %L)', owner, rid,
    (r ->> 'version')::integer, 'correction', working, public.dr_published(working, 2, 2), public.dr_snapshot(public.dr_published(working, 2, 2)), null,
    public.dr_brief(public.dr_published(working, 2, 2)), '1111111111111111'), 'platform:conflict');
  r := public.platform_admin_discover_publish(owner, rid, (r ->> 'version')::integer, 'correction', working, pub, public.dr_snapshot(pub), null,
    public.dr_brief(pub), '1111111111111111');
  if (r ->> 'currentRevision')::integer <> 2 or (r ->> 'announceRevision')::integer <> 1 then raise exception 'FAIL: a correction announced again: %', r; end if;

  -- Revision 3: a new experience revision. Announced again.
  r := public.platform_admin_discover_action(adm, rid, 'submit', (r ->> 'version')::integer);
  working := (select w.working from public.platform_discover_releases w where w.release_key = 'the-next-chapter');
  pub := public.dr_published(working, 3, 3);
  r := public.platform_admin_discover_publish(owner, rid, (r ->> 'version')::integer, 'experience', working, pub, public.dr_snapshot(pub), null,
    public.dr_brief(pub), '2222222222222222');
  if (r ->> 'currentRevision')::integer <> 3 or (r ->> 'announceRevision')::integer <> 3 then raise exception 'FAIL: experience revision: %', r; end if;
  if (select count(*) from public.platform_discover_revisions where release_id = rid) <> 3 then raise exception 'FAIL: revisions kept'; end if;
end $$;

-- ── 7. Rollback: an earlier revision's own content, never announced again ─
do $$
declare
  owner uuid := '7a000000-0000-4000-8000-000000000001';
  adm uuid := '7b000000-0000-4000-8000-000000000002';
  rid uuid := (select x.id from public.platform_discover_releases x where x.release_key = 'the-next-chapter');
  v integer := (select x.version from public.platform_discover_releases x where x.release_key = 'the-next-chapter');
  old jsonb := (select manifest from public.platform_discover_revisions where release_id = rid and revision = 1 limit 1);
  back jsonb;
  r jsonb;
begin
  back := old || jsonb_build_object('revision', 4, 'announcement', jsonb_build_object('enabled', true, 'announceRevision', 3));
  perform public.dr_expect_error(format('select public.platform_admin_discover_rollback(%L, %L, 1, %s, %L, %L, null, %L, %L, %L)', adm, rid, v,
    back, public.dr_snapshot(back), public.dr_brief(back), '0123456789abcdef', 'Revision 3 broke a chapter'), 'platform:forbidden');
  perform public.dr_expect_error(format('select public.platform_admin_discover_rollback(%L, %L, 1, %s, %L, %L, null, %L, %L, %L)', owner, rid, v,
    back, public.dr_snapshot(back), public.dr_brief(back), '0123456789abcdef', 'no'), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_rollback(%L, %L, 1, %s, %L, %L, null, %L, %L, %L)', owner, rid, v,
    back, public.dr_snapshot(back), public.dr_brief(back), '9999999999999999', 'Revision 3 broke a chapter'), 'platform:conflict');
  perform public.dr_expect_error(format('select public.platform_admin_discover_rollback(%L, %L, 3, %s, %L, %L, null, %L, %L, %L)', owner, rid, v,
    back, public.dr_snapshot(back), public.dr_brief(back), '2222222222222222', 'Revision 3 broke a chapter'), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_rollback(%L, %L, 9, %s, %L, %L, null, %L, %L, %L)', owner, rid, v,
    back, public.dr_snapshot(back), public.dr_brief(back), '0123456789abcdef', 'Revision 3 broke a chapter'), 'platform:not_found');
  r := public.platform_admin_discover_rollback(owner, rid, 1, v, back, public.dr_snapshot(back), null, public.dr_brief(back),
    '0123456789abcdef', 'Revision 3 broke a chapter');
  if (r ->> 'currentRevision')::integer <> 4 or (r ->> 'announceRevision')::integer <> 3 then raise exception 'FAIL: rollback: %', r; end if;
  if not exists (select 1 from public.platform_discover_revisions where release_id = rid and revision = 4 and kind = 'rollback' and restored_from = 1) then
    raise exception 'FAIL: the rollback isn''t recorded as one';
  end if;
  if not exists (select 1 from public.platform_admin_audit_log where action = 'discover.rolled_back' and target_id = rid::text
                  and (metadata ->> 'restored')::integer = 1 and (metadata ->> 'replaced')::integer = 3) then
    raise exception 'FAIL: the rollback wasn''t audited';
  end if;
end $$;

-- ── 8. Ranges: a later release can't take a published one's pull requests ─
do $$
declare
  owner uuid := '7a000000-0000-4000-8000-000000000001';
  adm uuid := '7b000000-0000-4000-8000-000000000002';
  r jsonb;
  rid uuid;
  working jsonb;
  pub jsonb;
begin
  r := public.platform_admin_discover_create(adm, public.dr_manifest('overlapping', 100, 120, 'Overlapping'), 'import');
  rid := (r ->> 'id')::uuid;
  r := public.platform_admin_discover_action(adm, rid, 'submit', 1);
  working := (select w.working from public.platform_discover_releases w where w.id = rid);
  pub := public.dr_published(working, 1, 1);
  perform public.dr_expect_error(format('select public.platform_admin_discover_publish(%L, %L, 2, %L, %L, %L, %L, null, %L, %L)', owner, rid, 'release',
    working, pub, public.dr_snapshot(pub), public.dr_brief(pub), '3333333333333333'), 'platform:invalid');
  -- A draft that was never published can be deleted; its row goes.
  r := public.platform_admin_discover_action(adm, rid, 'return', 2);
  r := public.platform_admin_discover_delete(adm, rid);
  if exists (select 1 from public.platform_discover_releases where release_key = 'overlapping') then raise exception 'FAIL: delete'; end if;
  if not exists (select 1 from public.platform_admin_audit_log where action = 'discover.deleted' and target_id = rid::text) then
    raise exception 'FAIL: the deletion wasn''t audited';
  end if;
end $$;

-- ── 9. The announcement: a Popup Studio draft, never published here ────
do $$
declare
  owner uuid := '7a000000-0000-4000-8000-000000000001';
  adm uuid := '7b000000-0000-4000-8000-000000000002';
  modr uuid := '7c000000-0000-4000-8000-000000000003';
  rid uuid := (select x.id from public.platform_discover_releases x where x.release_key = 'the-next-chapter');
  v integer := (select x.version from public.platform_discover_releases x where x.release_key = 'the-next-chapter');
  fields jsonb := jsonb_build_object('name', 'The Next Chapter announcement', 'priority', 'normal', 'mode', 'once',
    'templateKey', 'discover_release', 'audience', '{"type":"all"}'::jsonb, 'delivery', '{"interrupt":"next_opening"}'::jsonb,
    'definition', jsonb_build_object('v', 1,
      'content', jsonb_build_object('category', 'feature', 'eyebrow', 'THE NEXT CHAPTER', 'headline', 'A lot has changed.',
        'subtitle', 'Discover the improvements we have been building around your preparation.', 'media', null, 'blocks', '[]'::jsonb,
        'footer', null, 'attribution', 'The DoOrDie team', 'summary', null),
      'actions', jsonb_build_object('primary', jsonb_build_object('kind', 'navigate', 'label', 'Explore what''s new', 'target', 'discover'),
        'secondary', jsonb_build_object('kind', 'remind_later', 'label', 'Maybe later', 'target', null), 'postVideo', null),
      'dismissal', '{"options": [], "snoozeHours": 24}'::jsonb,
      'design', jsonb_build_object('layout', 'large', 'radius', 'lg', 'mediaPlacement', 'top', 'align', 'start', 'accent', 'accent',
        'animation', 'rise', 'icon', 'sparkles', 'banner', null)));
  r jsonb;
  c uuid;
begin
  perform public.dr_expect_error(format('select public.platform_admin_discover_link_popup(%L, %L, %L, %s)', modr, rid, fields, v), 'platform:forbidden');
  perform public.dr_expect_error(format('select public.platform_admin_discover_link_popup(%L, %L, %L, %s)', adm, rid, fields || '{"templateKey": "feature_reveal"}', v), 'platform:invalid');
  perform public.dr_expect_error(format('select public.platform_admin_discover_link_popup(%L, %L, %L, %s)', adm, rid, fields, v - 1), 'platform:conflict');
  r := public.platform_admin_discover_link_popup(adm, rid, fields, v);
  c := (r ->> 'popupCampaignId')::uuid;
  if c is null or r #>> '{campaign,status}' <> 'draft' then raise exception 'FAIL: the announcement wasn''t made as a draft: %', r; end if;
  if (select status from public.platform_popup_campaigns where platform_popup_campaigns.id = c) <> 'draft' then
    raise exception 'FAIL: Release Studio published a campaign';
  end if;
  perform public.dr_expect_error(format('select public.platform_admin_discover_link_popup(%L, %L, %L, %s)', adm, rid, fields, (r ->> 'version')::integer), 'platform:conflict');
  if (public.platform_public_discover_index() #>> '{releases,0,popupCampaignId}')::uuid is distinct from c then
    raise exception 'FAIL: the index doesn''t name the announcement';
  end if;
end $$;
reset role;

-- ── 10. Figures: five or more, from profiles, staff left out ───────────
insert into auth.users (id, email) select ('7e000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, format('s%s@discover-check.invalid', n)
  from generate_series(1, 8) n;
-- Six completed, two in progress (one of them dismissed the announcement), and a staff account's own record.
insert into public.chronicle_state (user_id, data)
select ('7e000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       jsonb_build_object('profile', jsonb_build_object('discover', jsonb_build_object('the-next-chapter',
         case when n <= 6 then jsonb_build_object('v', 4, 'status', 'completed', 'at', '2026-12-11T00:00:00Z', 'chapters', '["one"]'::jsonb, 'seen', 3)
              when n = 7 then jsonb_build_object('v', 4, 'status', 'started', 'at', '2026-12-11T00:00:00Z', 'chapters', '[]'::jsonb, 'seen', 3)
              else jsonb_build_object('v', 4, 'status', 'started', 'at', '2026-12-11T00:00:00Z', 'chapters', '"not a list"'::jsonb, 'seen', 'x') end)))
  from generate_series(1, 8) n;
insert into public.chronicle_state (user_id, data) values
  ('7b000000-0000-4000-8000-000000000002', '{"profile": {"discover": {"the-next-chapter": {"v": 4, "status": "completed", "at": "2026-12-11T00:00:00Z", "chapters": ["one"]}}}}'),
  ('7d000000-0000-4000-8000-000000000004', '{"profile": {"discover": "not an object"}}');

set local role service_role;
do $$
declare
  owner uuid := '7a000000-0000-4000-8000-000000000001';
  modr uuid := '7c000000-0000-4000-8000-000000000003';
  rid uuid := (select x.id from public.platform_discover_releases x where x.release_key = 'the-next-chapter');
  f jsonb;
begin
  perform public.dr_expect_error(format('select public.platform_admin_discover_insights(%L, %L)', modr, rid), 'platform:forbidden');
  f := public.platform_admin_discover_insights(owner, rid);
  if (f ->> 'reached')::integer <> 8 or (f ->> 'completed')::integer <> 6 then raise exception 'FAIL: figures: %', f; end if;
  -- Under five is never shown.
  if f ->> 'inProgress' is not null or f ->> 'dismissed' is not null then raise exception 'FAIL: a count under five was shown: %', f; end if;
  if (f #>> '{chapters,one}')::integer <> 6 then raise exception 'FAIL: chapter figures: %', f; end if;
  if (f ->> 'cached')::boolean then raise exception 'FAIL: the first count was cached'; end if;
  if not (public.platform_admin_discover_insights(owner, rid) ->> 'cached')::boolean then raise exception 'FAIL: the second count wasn''t cached'; end if;
  if f::text like '%7e000000%' or f::text like '%@%' then raise exception 'FAIL: the figures name someone'; end if;
end $$;

-- ── 11. Archiving takes a release off every student surface ───────────
do $$
declare
  owner uuid := '7a000000-0000-4000-8000-000000000001';
  adm uuid := '7b000000-0000-4000-8000-000000000002';
  rid uuid := (select x.id from public.platform_discover_releases x where x.release_key = 'the-next-chapter');
  v integer := (select x.version from public.platform_discover_releases x where x.release_key = 'the-next-chapter');
  r jsonb;
begin
  perform public.dr_expect_error(format('select public.platform_admin_discover_action(%L, %L, %L, %s, %L)', adm, rid, 'archive', v, 'Superseded by the next one'), 'platform:forbidden');
  perform public.dr_expect_error(format('select public.platform_admin_discover_action(%L, %L, %L, %s)', owner, rid, 'archive', v), 'platform:invalid');
  r := public.platform_admin_discover_action(owner, rid, 'archive', v, 'Superseded by the next one');
  if r ->> 'status' <> 'archived' then raise exception 'FAIL: archive: %', r; end if;
  perform public.dr_expect_error(format('select public.platform_admin_discover_save(%L, %L, %L, %s)', adm, rid, '{}', (r ->> 'version')::integer), 'platform:invalid');
end $$;
reset role;

set local role anon;
do $$
declare idx jsonb := public.platform_public_discover_index();
begin
  if jsonb_array_length(idx -> 'releases') <> 0 or public.platform_public_discover_release('the-next-chapter') is not null then
    raise exception 'FAIL: an archived release is still public: %', idx;
  end if;
  if jsonb_array_length(idx -> 'retiredCampaigns') <> 1 then raise exception 'FAIL: the archived release''s announcement isn''t marked retired'; end if;
end $$;
reset role;

-- ── 12. A partial restore: a release without its revision shows nothing ─
-- As if the releases table came back and the revisions didn't.
insert into public.platform_discover_releases (release_key, slug, status, working_state, working, current_revision, announce_revision, first_pr, last_pr)
values ('restored', 'restored', 'published', 'draft', public.dr_manifest('restored', 200, 210), 7, 1, 200, 210);
set local role anon;
do $$
begin
  if jsonb_array_length(public.platform_public_discover_index() -> 'releases') <> 0
     or public.platform_public_discover_release('restored') is not null
     or public.platform_public_discover_page('restored') ->> 'view' is not null then
    raise exception 'FAIL: a release without its revision was returned';
  end if;
end $$;
reset role;

-- ── 13. Deleting an account takes nothing of the releases with it ──────
delete from auth.users where id = '7b000000-0000-4000-8000-000000000002';
do $$
begin
  if (select count(*) from public.platform_discover_revisions) < 4 then raise exception 'FAIL: revisions went with an account'; end if;
end $$;

rollback;

select 'All release studio checks passed' as result;
