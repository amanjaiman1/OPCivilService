-- ════════════════════════════════════════════════════════════════
-- Data Guardian checks
--
-- Proves inside the database that recovery is Super Admin only, that backup
-- metadata is accepted once and never silently replaced, and that a
-- recovery: refuses missing identities, never touches healthy accounts in
-- missing-snapshot mode, keeps a pre-restore copy first (and refuses
-- without one), loses nothing written after the preview, reads back what it
-- wrote, can be rolled back, and can't be replayed. Also the emergency
-- Super Admin bootstrap from docs/EMERGENCY_ADMIN_RECOVERY.md.
--
-- One transaction, rolled back. Success is one row:
-- "All data guardian checks passed". Run by `npm run test:db`. Synthetic only.
-- ════════════════════════════════════════════════════════════════

begin;

insert into auth.users (id, email, created_at) values
  ('d0000000-0000-4000-8000-000000000001', 'dg-owner@example.invalid', now() - interval '200 days'),
  ('d0000000-0000-4000-8000-000000000002', 'dg-admin@example.invalid', now() - interval '100 days'),
  ('d0000000-0000-4000-8000-000000000003', 'dg-mod@example.invalid', now() - interval '100 days'),
  ('d0000000-0000-4000-8000-00000000000a', 'dg-student-a@example.invalid', now() - interval '90 days'),
  ('d0000000-0000-4000-8000-00000000000b', 'dg-student-b@example.invalid', now() - interval '90 days'),
  ('d0000000-0000-4000-8000-00000000000c', 'dg-student-c@example.invalid', now() - interval '90 days'),
  ('d0000000-0000-4000-8000-00000000000e', 'dg-newowner@example.invalid', now());

-- The documented bootstrap (docs/ADMIN_SETUP.md), exactly.
INSERT INTO public.platform_admin_memberships (user_id, role)
VALUES ('d0000000-0000-4000-8000-000000000001', 'super_admin')
ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin';
insert into public.platform_admin_memberships (user_id, role, granted_by) values
  ('d0000000-0000-4000-8000-000000000002', 'admin', 'd0000000-0000-4000-8000-000000000001'),
  ('d0000000-0000-4000-8000-000000000003', 'moderator', 'd0000000-0000-4000-8000-000000000001');
-- Widen the other roles as far as settings allow: recovery must still be Super Admin only.
insert into public.platform_settings (key, value) values
  ('moderators_handle_feedback', 'true'), ('admins_read_audit', 'true'), ('moderators_hide_reviews', 'true')
on conflict (key) do update set value = excluded.value;

-- Synthetic students: A and B with snapshots, C's snapshot will go missing.
create temporary table fx as select
  '{"profile":{"name":"A","onboardedAt":"2026-06-01"},"journal":[{"date":"2026-10-01","reflection":"PRIVATE-A-1"},{"date":"2026-10-02"},{"date":"2026-10-03"},{"date":"2026-10-04"},{"date":"2026-10-05"},{"date":"2026-10-06"},{"date":"2026-10-07"},{"date":"2026-10-08"},{"date":"2026-10-09"},{"date":"2026-10-10"},{"date":"2026-10-11"},{"date":"2026-10-12"}],"reflections":[{"id":"r1","text":"PRIVATE DIARY A"}],"goals":[{"id":"g1"}],"files":[{"id":"f1","path":"d0000000-0000-4000-8000-00000000000a/aaaa","name":"notes.pdf"}],"big":12345678901234567890}'::text as a_backup,
  '{"profile":{"name":"A","onboardedAt":"2026-06-01"},"journal":[{"date":"2026-10-01"}],"goals":[]}'::text as a_damaged,
  '{"profile":{"name":"C","onboardedAt":"2026-06-01"},"journal":[{"date":"2026-09-01"},{"date":"2026-09-02"}],"reflections":[{"id":"c1","text":"PRIVATE DIARY C"}]}'::text as c_backup;
grant select on fx to authenticated;
insert into public.chronicle_state (user_id, data, schema_version) values
  ('d0000000-0000-4000-8000-00000000000a', (select a_damaged from fx)::jsonb, 19),
  ('d0000000-0000-4000-8000-00000000000b', '{"profile":{"name":"B","onboardedAt":"2026-06-01"},"journal":[{"date":"2026-11-01"}]}', 19),
  ('d0000000-0000-4000-8000-00000000000c', (select c_backup from fx)::jsonb, 19);
delete from public.chronicle_state where user_id = 'd0000000-0000-4000-8000-00000000000c'; -- the incident

do $$
declare
  owner constant uuid := 'd0000000-0000-4000-8000-000000000001';
  adm constant uuid := 'd0000000-0000-4000-8000-000000000002';
  mdr constant uuid := 'd0000000-0000-4000-8000-000000000003';
  a constant uuid := 'd0000000-0000-4000-8000-00000000000a';
  b constant uuid := 'd0000000-0000-4000-8000-00000000000b';
  c constant uuid := 'd0000000-0000-4000-8000-00000000000c';
  manifest jsonb := '{"format":"doordie-dataguardian-manifest","manifestVersion":2,"backupId":"20261202T020621953Z-a15782",
    "createdAt":"2026-12-02T02:06:21.953Z","backupFile":{"name":"dataguardian-20261202T020621953Z-a15782.json.gz.age","bytes":71143,
    "sha256":"fcb09d1453b79b16000000000000000000000000000000000000000000000000","md5":"00000000000000000000000000000000"},
    "content":{"formatVersion":1,"accountCount":3,"accountsDigest":"1111111111111111111111111111111111111111111111111111111111111111",
    "jsonBytes":10,"jsonSha256":"2222222222222222222222222222222222222222222222222222222222222222","gzipBytes":5,
    "gzipSha256":"3333333333333333333333333333333333333333333333333333333333333333"},
    "encryption":{"tool":"age","ageVersion":"v1.4.0","postQuantum":true,"stanzaTypes":["mlkem768x25519"],"recipients":["sha256:x"]},
    "signing":{"algorithm":"ed25519","publicKeyFingerprint":"sha256:abc"},"source":{"label":"doordie","table":"public.chronicle_state"},
    "tool":{"name":"doordie-dataguardian","version":"0.2.1"}}';
  digest constant text := 'sha256:4444444444444444444444444444444444444444444444444444444444444444';
  r jsonb;
  rid uuid;
  rid2 uuid;
  v bigint;
  cnt int;
  ok boolean;
  plan_a jsonb;
  plan_c jsonb;
  snap_a text;
  snap_c text;
  err text;
begin
  select a_backup, c_backup into snap_a, snap_c from fx;

  -- ── permissions ──
  if not ('recovery.manage' = any (public.platform_role_permissions('super_admin'))) then raise exception 'super admin lacks recovery.manage'; end if;
  if 'recovery.manage' = any (public.platform_permissions('admin', true)) or 'recovery.manage' = any (public.platform_permissions('moderator', true))
     or 'recovery.manage' = any (public.platform_role_permissions('admin', '{"admins_read_audit":true,"moderators_handle_feedback":true}')) then
    raise exception 'recovery.manage leaked to a lesser role';
  end if;
  if not ((public.platform_admin_whoami(owner) -> 'permissions') ? 'recovery.manage') then raise exception 'whoami misses recovery.manage'; end if;
  foreach rid in array array[adm, mdr, a, null::uuid] loop
    begin
      perform public.platform_admin_dg_overview(rid);
      raise exception 'overview allowed for %', rid;
    exception when others then
      if sqlerrm not like 'platform:%' then raise; end if;
    end;
  end loop;

  -- ── not configured until something arrives ──
  if public.platform_dg_health() ->> 'state' <> 'recovery_required' then
    -- C's snapshot is missing, which outranks "not configured".
    raise exception 'health should flag the missing snapshot first, got %', public.platform_dg_health() ->> 'state';
  end if;

  -- ── import: recorded once; same manifest again is idempotent; a different one is refused ──
  r := public.platform_admin_dg_import(owner, manifest, digest, 'sha256:abc', true);
  if r ->> 'status' <> 'recorded' or (r #>> '{backup,packageVerifiedAt}') is null then raise exception 'import not recorded: %', r; end if;
  if (r #>> '{backup,decryptionVerifiedAt}') is not null then raise exception 'import must not claim decryption'; end if;
  r := public.platform_admin_dg_import(owner, manifest, digest, 'sha256:abc', false);
  if r ->> 'status' <> 'already_recorded' then raise exception 'second import not idempotent'; end if;
  begin
    perform public.platform_admin_dg_import(owner, manifest, 'sha256:' || repeat('5', 64), 'sha256:abc', true);
    raise exception 'conflicting manifest accepted';
  exception when others then
    if sqlerrm <> 'platform:conflict' then raise; end if;
  end;
  begin
    perform public.platform_admin_dg_import(adm, manifest, digest, 'sha256:abc', true);
    raise exception 'admin imported';
  exception when others then
    if sqlerrm <> 'platform:forbidden' then raise; end if;
  end;

  -- ── signed reports: accepted once (replay is a no-op) ──
  r := public.platform_admin_dg_record_report('{"reportId":"e0000000-0000-4000-8000-000000000001","kind":"backup_failed",
    "sentAt":"2026-12-03T21:48:00Z","sourceLabel":"doordie","toolVersion":"0.2.1","errorCode":"database_auth","detail":{}}');
  if r ->> 'status' <> 'recorded' then raise exception 'report not recorded'; end if;
  r := public.platform_admin_dg_record_report('{"reportId":"e0000000-0000-4000-8000-000000000001","kind":"backup_failed",
    "sentAt":"2026-12-03T21:48:00Z","sourceLabel":"doordie","errorCode":"database_auth","detail":{}}');
  if r ->> 'status' <> 'duplicate' then raise exception 'replayed report accepted'; end if;
  r := public.platform_admin_dg_record_report(jsonb_build_object('reportId', 'e0000000-0000-4000-8000-000000000002', 'kind', 'decryption_verified',
    'backupId', '20261202T020621953Z-a15782', 'sentAt', now(), 'sourceLabel', 'doordie', 'detail', '{}'::jsonb));
  if (select decryption_verified_at from public.platform_dg_backups) is null then raise exception 'decryption report not applied'; end if;
  r := public.platform_admin_dg_overview(owner);
  if (r #>> '{current,missingSnapshots}')::int <> 1 or (r ->> 'failures30d')::int <> 1 then raise exception 'overview wrong: %', r; end if;
  if not ((public.platform_admin_attention(owner) -> 'data-guardian') ? 'state') then raise exception 'no attention badge'; end if;
  if public.platform_admin_attention(adm) ? 'data-guardian' then raise exception 'admin sees the recovery badge'; end if;

  -- ── account lookup: counts only ──
  r := public.platform_admin_dg_account(owner, 'DG-Student-A@example.invalid');
  if (r ->> 'userId')::uuid <> a or (r #>> '{snapshot,counts,journal}')::int <> 1 then raise exception 'lookup wrong: %', r; end if;
  if r::text like '%PRIVATE%' then raise exception 'lookup exposed content'; end if;
  r := public.platform_admin_dg_account(owner, c::text);
  if not (r ->> 'snapshotMissing')::boolean then raise exception 'C not flagged missing'; end if;

  -- ── inventory ──
  r := public.platform_admin_dg_inventory(owner, jsonb_build_array(
    jsonb_build_object('userId', a, 'snapshotVersion', '7', 'updatedAt', to_char((now() + interval '1 hour') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
    jsonb_build_object('userId', b, 'snapshotVersion', '1', 'updatedAt', '2026-01-01T00:00:00Z'),
    jsonb_build_object('userId', c, 'snapshotVersion', '3', 'updatedAt', '2026-12-01T00:00:00Z'),
    jsonb_build_object('userId', 'd0000000-0000-4000-8000-0000000000ff', 'snapshotVersion', '2', 'updatedAt', '2026-12-01T00:00:00Z')));
  if (select string_agg(e ->> 'class', ',' order by ord) from jsonb_array_elements(r -> 'accounts') with ordinality t(e, ord))
     <> 'healthy,newer_data,snapshot_missing,identity_missing' then
    raise exception 'inventory classes wrong: %', r -> 'accounts';
  end if;
  if r::text like '%PRIVATE%' then raise exception 'inventory exposed content'; end if;

  -- ── prepare refusals ──
  plan_a := jsonb_build_object('planId', 'f0000000-0000-4000-8000-00000000000a', 'operation', 'replace', 'accountId', a,
    'backupId', '20261202T020621953Z-a15782', 'manifestSha256', digest, 'snapshotSha256', public.platform_dg_sha256(snap_a),
    'snapshotVersion', 7, 'schemaVersion', 19, 'snapshotUpdatedAt', '2026-12-01T00:00:00.000000Z');
  begin perform public.platform_admin_dg_prepare_recovery(adm, plan_a, snap_a, 'restoring a damaged account', null, 19);
    raise exception 'admin prepared'; exception when others then if sqlerrm <> 'platform:forbidden' then raise; end if; end;
  begin perform public.platform_admin_dg_prepare_recovery(owner, plan_a || '{"accountId":"d0000000-0000-4000-8000-0000000000ff"}', snap_a, 'restoring a deleted account', null, 19);
    raise exception 'missing identity accepted'; exception when others then if sqlerrm <> 'platform:identity_missing' then raise; end if; end;
  begin perform public.platform_admin_dg_prepare_recovery(owner, plan_a, snap_a || ' ', 'restoring with a changed file', null, 19);
    raise exception 'sha mismatch accepted'; exception when others then if sqlerrm <> 'platform:invalid' then raise; end if; end;
  begin perform public.platform_admin_dg_prepare_recovery(owner, plan_a || '{"manifestSha256":"sha256:0000000000000000000000000000000000000000000000000000000000000000"}', snap_a, 'unverified backup', null, 19);
    raise exception 'unregistered manifest accepted'; exception when others then if sqlerrm <> 'platform:invalid' then raise; end if; end;
  begin perform public.platform_admin_dg_prepare_recovery(owner, plan_a || '{"schemaVersion":99}', snap_a, 'restoring a newer schema', null, 19);
    raise exception 'newer schema accepted'; exception when others then if sqlerrm <> 'platform:invalid' then raise; end if; end;
  begin perform public.platform_admin_dg_prepare_recovery(owner, plan_a || '{"operation":"restore_missing"}', snap_a, 'missing mode on a live account', null, 19);
    raise exception 'missing mode overwrote a healthy account'; exception when others then if sqlerrm <> 'platform:snapshot_exists' then raise; end if; end;
  begin perform public.platform_admin_dg_prepare_recovery(owner, plan_a, '{"not json', 'malformed file', null, 19);
    raise exception 'malformed accepted'; exception when others then if sqlerrm <> 'platform:invalid' then raise; end if; end;

  -- ── Mode A: account recovery, with a concurrent edit in between ──
  r := public.platform_admin_dg_prepare_recovery(owner, plan_a, snap_a, 'Journal entries lost after a sync bug', 'INC-2026-001', 19);
  rid := (r ->> 'id')::uuid;
  if (r #>> '{counts,recovered,journal}')::int <> 12 or (r #>> '{counts,current,journal}')::int <> 1
     or (r #>> '{counts,missingFiles}')::int <> 1 or r::text like '%PRIVATE%' then
    raise exception 'preview wrong: %', r;
  end if;
  begin perform public.platform_admin_dg_prepare_recovery(owner, plan_a, snap_a, 'replaying the same plan', null, 19);
    raise exception 'plan replay accepted'; exception when others then if sqlerrm <> 'platform:conflict' then raise; end if; end;

  -- The student edits on a device after the preview: the approval no longer applies.
  update public.chronicle_state set data = data || '{"goals":[{"id":"g-new"}]}' where user_id = a;
  r := public.platform_admin_dg_execute_recovery(owner, rid, snap_a, true);
  if r ->> 'status' <> 'changed' or (select status from public.platform_dg_recoveries where id = rid) <> 'invalidated' then
    raise exception 'stale approval executed: %', r;
  end if;
  if not exists (select 1 from public.chronicle_state where user_id = a and data -> 'goals' @> '[{"id":"g-new"}]') then
    raise exception 'newer student work lost';
  end if;

  -- A fresh preview, then: wrong actor, wrong file, missing acknowledgement, then success.
  plan_a := plan_a || '{"planId":"f0000000-0000-4000-8000-0000000000a2"}';
  r := public.platform_admin_dg_prepare_recovery(owner, plan_a, snap_a, 'Journal entries lost after a sync bug', 'INC-2026-001', 19);
  rid := (r ->> 'id')::uuid;
  select version into v from public.chronicle_state where user_id = a;
  begin perform public.platform_admin_dg_execute_recovery(owner, rid, snap_a || ' ', true);
    raise exception 'different file executed'; exception when others then if sqlerrm <> 'platform:invalid' then raise; end if; end;

  -- A failing pre-restore copy refuses the whole recovery (and changes nothing).
  alter table public.chronicle_state_history add constraint dg_test_no_copies check (reason <> 'before_restore') not valid;
  begin
    perform public.platform_admin_dg_execute_recovery(owner, rid, snap_a, true);
    raise exception 'executed without a safety copy';
  exception when others then
    if sqlerrm not like '%dg_test_no_copies%' then raise; end if;
  end;
  alter table public.chronicle_state_history drop constraint dg_test_no_copies;
  if (select version from public.chronicle_state where user_id = a) <> v then raise exception 'failed recovery changed data'; end if;

  r := public.platform_admin_dg_execute_recovery(owner, rid, snap_a, true);
  if r ->> 'status' <> 'restored' or not (r ->> 'verified')::boolean or (r ->> 'resultingVersion')::bigint <> v + 1 then
    raise exception 'recovery not executed: %', r;
  end if;
  if (select (data ->> 'big') from public.chronicle_state where user_id = a) <> '12345678901234567890' then raise exception 'precision lost'; end if;
  if not (r ->> 'safetyCopyAvailable')::boolean then raise exception 'no safety copy reference'; end if;
  if not exists (select 1 from public.chronicle_state_history h where h.id = (r ->> 'safetyHistoryId')::bigint and h.data -> 'goals' @> '[{"id":"g-new"}]') then
    raise exception 'safety copy is not the pre-restore data';
  end if;
  if not exists (select 1 from public.chronicle_sync_events where user_id = a and event = 'restored' and detail ->> 'source' = 'data_guardian') then
    raise exception 'no sync event';
  end if;
  r := public.platform_admin_dg_execute_recovery(owner, rid, snap_a, true);
  if r ->> 'status' <> 'already_executed' then raise exception 'duplicate execution not idempotent'; end if;
  if exists (select 1 from public.platform_admin_audit_log where metadata::text like '%PRIVATE%' or coalesce(reason, '') like '%PRIVATE%') then
    raise exception 'audit holds content';
  end if;
  if not exists (select 1 from public.platform_admin_audit_log where action = 'data_guardian.recovery_executed' and target_id = a::text) then
    raise exception 'no audit entry';
  end if;

  -- ── an offline device reconnecting with the pre-recovery version cannot overwrite ──
  perform set_config('request.jwt.claims', jsonb_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select (public.chronicle_save('{"profile":{"name":"A","onboardedAt":"2026-06-01"},"journal":[{"date":"2026-10-01"}]}'::jsonb, v, 19, 'stale-phone')).status into err;
  reset role;
  if err <> 'conflict' then raise exception 'stale device was not refused: %', err; end if;
  if (select jsonb_array_length(data -> 'journal') from public.chronicle_state where user_id = a) <> 12 then raise exception 'stale device overwrote recovery'; end if;

  -- ── rollback: refused if the account changed since, works otherwise, only once ──
  select version into v from public.chronicle_state where user_id = a;
  r := public.platform_admin_dg_rollback_recovery(owner, rid, v - 1, 'Wrong recovery point chosen');
  if r ->> 'status' <> 'changed' then raise exception 'rollback ignored the version'; end if;
  r := public.platform_admin_dg_rollback_recovery(owner, rid, v, 'Wrong recovery point chosen');
  if r ->> 'status' <> 'rolled_back' or not exists (select 1 from public.chronicle_state where user_id = a and data -> 'goals' @> '[{"id":"g-new"}]') then
    raise exception 'rollback did not restore the pre-restore data: %', r;
  end if;
  begin perform public.platform_admin_dg_rollback_recovery(owner, rid, v + 1, 'Rolling back twice');
    raise exception 'double rollback'; exception when others then if sqlerrm not in ('platform:conflict', 'platform:invalid') then raise; end if; end;

  -- ── Mode B: missing snapshot; B (healthy) untouched ──
  select version into v from public.chronicle_state where user_id = b;
  plan_c := jsonb_build_object('planId', 'f0000000-0000-4000-8000-00000000000c', 'operation', 'restore_missing', 'accountId', c,
    'backupId', '20261202T020621953Z-a15782', 'manifestSha256', digest, 'snapshotSha256', public.platform_dg_sha256(snap_c),
    'snapshotVersion', 3, 'schemaVersion', 19);
  begin perform public.platform_admin_dg_prepare_recovery(owner, plan_c || '{"operation":"replace"}', snap_c, 'replace on a missing row', null, 19);
    raise exception 'replace on missing row'; exception when others then if sqlerrm <> 'platform:snapshot_missing' then raise; end if; end;
  r := public.platform_admin_dg_prepare_recovery(owner, plan_c, snap_c, 'Snapshot deleted during the incident', 'INC-2026-001', 19);
  rid2 := (r ->> 'id')::uuid;
  r := public.platform_admin_dg_execute_recovery(owner, rid2, snap_c, false);
  if r ->> 'status' <> 'restored' or not exists (select 1 from public.chronicle_state where user_id = c) then raise exception 'missing not restored: %', r; end if;
  if (select version from public.chronicle_state where user_id = b) <> v then raise exception 'healthy account touched'; end if;

  -- ── expiry ──
  plan_c := plan_c || '{"planId":"f0000000-0000-4000-8000-0000000000c2","operation":"replace"}';
  r := public.platform_admin_dg_prepare_recovery(owner, plan_c, snap_c, 'An approval that expires', null, 19);
  update public.platform_dg_recoveries set expires_at = now() - interval '1 second' where id = (r ->> 'id')::uuid;
  r := public.platform_admin_dg_execute_recovery(owner, (r ->> 'id')::uuid, snap_c, true);
  if r ->> 'status' <> 'expired' then raise exception 'expired approval executed'; end if;

  -- ── direct table access is closed to browsers ──
  set local role authenticated;
  begin perform 1 from public.platform_dg_recoveries; raise exception 'recoveries readable'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.platform_dg_backups; raise exception 'backups readable'; exception when insufficient_privilege then null; end;
  begin perform public.platform_admin_dg_overview(owner); raise exception 'browser called an admin function'; exception when insufficient_privilege then null; end;
  reset role;

  -- ── Emergency Super Admin recovery (docs/EMERGENCY_ADMIN_RECOVERY.md) ──
  -- Scenario A: membership lost, identity kept. A plain DELETE of the last
  -- Super Admin is refused by platform_guard_super_admins, so a real loss
  -- comes from something that bypasses row triggers (a TRUNCATE, a bad table
  -- restore). The same bootstrap statement brings it back.
  begin
    delete from public.platform_admin_memberships where user_id = owner and role = 'super_admin';
    raise exception 'the last Super Admin was deleted';
  exception when others then
    if sqlerrm <> 'platform:last_super_admin' then raise; end if;
  end;
  truncate public.platform_admin_memberships;
  if public.platform_admin_whoami(owner) is not null then raise exception 'membership still active'; end if;
  INSERT INTO public.platform_admin_memberships (user_id, role) VALUES (owner, 'super_admin')
  ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin';
  if not ((public.platform_admin_whoami(owner) -> 'permissions') ? 'recovery.manage') then raise exception 'scenario A failed'; end if;
  -- Scenario B: identity deleted: the membership goes with it; a new verified account is bootstrapped.
  delete from auth.users where id = owner;
  if exists (select 1 from public.platform_admin_memberships where user_id = owner) then raise exception 'membership outlived identity'; end if;
  INSERT INTO public.platform_admin_memberships (user_id, role) VALUES ('d0000000-0000-4000-8000-00000000000e', 'super_admin')
  ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin';
  if (public.platform_admin_whoami('d0000000-0000-4000-8000-00000000000e') ->> 'role') <> 'super_admin' then raise exception 'scenario B failed'; end if;
  -- The audit trail kept the old owner's recovery entries (no foreign key, by design).
  if not exists (select 1 from public.platform_admin_audit_log where actor_id = owner and action like 'data_guardian.%') then
    raise exception 'audit lost with the identity';
  end if;
end $$;

rollback;

select 'All data guardian checks passed' as result;
