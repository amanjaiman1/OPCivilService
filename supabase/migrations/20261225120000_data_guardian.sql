-- ════════════════════════════════════════════════════════════════
-- Data Guardian: backup monitoring and controlled recovery in the Admin Center
--
-- Run after the earlier migrations, in the Supabase SQL Editor. Additive and
-- safe to re-run. Nothing existing is dropped; chronicle_state is only written
-- by platform_admin_dg_execute_recovery / _rollback_recovery, for one account
-- at a time, under the same rules as chronicle_restore (row lock, expected
-- version, a recovery copy kept first).
--
-- What this stores: backup METADATA from signed Data Guardian manifests and
-- status reports, recovery requests (ids, versions, digests, counts) and the
-- Recovery Settings. Never a backup, a snapshot, a key or a token.
--
-- Who: a new permission, recovery.manage, held by Super Admin only. No
-- platform setting can grant it to an Admin or a Moderator. Every function
-- here is service-role only and checks the actor itself.
--
-- What can be restored: only a snapshot inside a recovery plan signed by the
-- owner's offline recovery key (verified by the server before these functions
-- run), whose backup is already in the verified history, for an account whose
-- identity still exists. See docs/DATA_GUARDIAN_ARCHITECTURE.md.
-- ════════════════════════════════════════════════════════════════

-- 1. Permission: recovery.manage, Super Admin only ─────────────────────

create or replace function public.platform_role_permissions(p_role text, p_flags jsonb default '{}'::jsonb)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_role
    when 'super_admin' then array[
      'admin.access', 'analytics.read', 'users.read', 'users.suspend', 'reviews.moderate', 'reviews.hide',
      'feedback.manage', 'announcements.manage', 'changelog.manage', 'settings.manage', 'access.manage', 'audit.read',
      'recovery.manage']
    when 'admin' then array[
      'admin.access', 'analytics.read', 'users.read', 'users.suspend', 'reviews.moderate', 'reviews.hide',
      'feedback.manage', 'announcements.manage', 'changelog.manage']
      || case when coalesce((p_flags ->> 'admins_read_audit')::boolean, false) then array['audit.read'] else '{}'::text[] end
    when 'moderator' then array['admin.access', 'reviews.moderate']
      || case when coalesce((p_flags ->> 'moderators_hide_reviews')::boolean, true) then array['reviews.hide'] else '{}'::text[] end
      || case when coalesce((p_flags ->> 'moderators_handle_feedback')::boolean, false) then array['feedback.manage'] else '{}'::text[] end
    else '{}'::text[]
  end
$$;

-- 2. Tables ────────────────────────────────────────────────────────────

-- One row per backup whose signed manifest the server verified.
create table if not exists public.platform_dg_backups (
  backup_id              text primary key check (backup_id ~ '^\d{8}T\d{9}Z-[0-9a-f]{6}$'),
  created_at             timestamptz not null,
  account_count          integer not null check (account_count >= 0),
  encrypted_bytes        bigint not null check (encrypted_bytes > 0),
  encrypted_sha256       text not null check (encrypted_sha256 ~ '^[0-9a-f]{64}$'),
  manifest_sha256        text not null check (manifest_sha256 ~ '^sha256:[0-9a-f]{64}$'),
  manifest_version       integer not null,
  format_version         integer not null,
  accounts_digest        text not null check (accounts_digest ~ '^[0-9a-f]{64}$'),
  post_quantum           boolean not null,
  encryption             jsonb not null default '{}'::jsonb,
  source_label           text not null check (char_length(source_label) between 1 and 40),
  tool_version           text check (tool_version is null or char_length(tool_version) <= 20),
  signing_fingerprint    text not null check (char_length(signing_fingerprint) <= 80),
  registered_via         text not null check (registered_via in ('import', 'report')),
  registered_by          uuid,
  registered_at          timestamptz not null default now(),
  -- Distinct verification states. Never inferred from one another.
  signature_verified_at  timestamptz not null default now(), -- the server checked the Ed25519 signature
  upload_verified_at     timestamptz,                       -- the worker reported Drive's checksum matched
  package_verified_at    timestamptz,                       -- the encrypted file was hashed and matched the manifest
  decryption_verified_at timestamptz,                       -- the owner decrypted it locally (signed report)
  recovery_tested_at     timestamptz                        -- the owner recovered an account from it in a drill (signed report)
);
create index if not exists platform_dg_backups_created on public.platform_dg_backups (created_at desc);

-- Signed status reports from the Data Guardian worker or the owner's Mac.
-- report_id is the replay guard: a report is accepted once.
create table if not exists public.platform_dg_reports (
  report_id    uuid primary key,
  kind         text not null check (kind in ('backup_succeeded', 'backup_failed', 'decryption_verified', 'recovery_tested')),
  backup_id    text check (backup_id is null or backup_id ~ '^\d{8}T\d{9}Z-[0-9a-f]{6}$'),
  sent_at      timestamptz not null,
  received_at  timestamptz not null default now(),
  source_label text not null check (char_length(source_label) between 1 and 40),
  tool_version text check (tool_version is null or char_length(tool_version) <= 20),
  error_code   text check (error_code is null or error_code ~ '^[a-z_]{1,40}$'),
  detail       jsonb not null default '{}'::jsonb
);
create index if not exists platform_dg_reports_sent on public.platform_dg_reports (kind, sent_at desc);

-- Recovery requests: planned (previewed), then executed, or invalidated/expired/failed.
-- Ids, versions, digests and counts only. No snapshot content, ever.
create table if not exists public.platform_dg_recoveries (
  id                      uuid primary key default gen_random_uuid(),
  plan_id                 uuid unique,
  incident_id             text check (incident_id is null or incident_id ~ '^[A-Za-z0-9._-]{3,40}$'),
  mode                    text not null check (mode in ('account', 'missing', 'rollback')),
  status                  text not null default 'planned'
                          check (status in ('planned', 'executed', 'failed', 'invalidated', 'expired')),
  actor                   uuid not null,
  target_user             uuid not null,
  reason                  text not null check (char_length(reason) between 10 and 500),
  backup_id               text,
  manifest_sha256         text,
  snapshot_sha256         text not null check (snapshot_sha256 ~ '^[0-9a-f]{64}$'),
  backup_snapshot_version bigint,
  backup_schema_version   integer,
  expected_version        bigint not null,
  previous_version        bigint,
  resulting_version       bigint,
  counts                  jsonb not null default '{}'::jsonb,
  safety_history_id       bigint,
  rollback_of             uuid references public.platform_dg_recoveries (id),
  verified                boolean,
  failure                 text check (failure is null or char_length(failure) <= 200),
  created_at              timestamptz not null default now(),
  expires_at              timestamptz not null,
  executed_at             timestamptz
);
create index if not exists platform_dg_recoveries_recent on public.platform_dg_recoveries (created_at desc);
create index if not exists platform_dg_recoveries_target on public.platform_dg_recoveries (target_user, created_at desc);

-- Recovery Settings: one row. Monitoring stays off until the owner confirms the schedule runs.
create table if not exists public.platform_dg_config (
  id                      boolean primary key default true check (id),
  monitoring_enabled      boolean not null default false,
  expected_interval_hours integer not null default 24 check (expected_interval_hours between 1 and 168),
  grace_hours             integer not null default 6 check (grace_hours between 1 and 72),
  decryption_check_days   integer not null default 30 check (decryption_check_days between 1 and 365),
  schedule_note           text not null default 'Daily at 21:47 UTC (03:17 IST)' check (char_length(schedule_note) <= 120),
  updated_by              uuid,
  updated_at              timestamptz not null default now()
);
insert into public.platform_dg_config (id) values (true) on conflict (id) do nothing;

alter table public.platform_dg_backups enable row level security;
alter table public.platform_dg_reports enable row level security;
alter table public.platform_dg_recoveries enable row level security;
alter table public.platform_dg_config enable row level security;
revoke all on public.platform_dg_backups, public.platform_dg_reports, public.platform_dg_recoveries, public.platform_dg_config
  from public, anon, authenticated;

-- 3. Helpers (no grants) ───────────────────────────────────────────────

-- The actor, who must hold recovery.manage (Super Admin only).
create or replace function public.platform_dg_assert(p_actor uuid)
returns text language sql stable security definer set search_path = '' as $$
  select public.platform_assert(p_actor, 'recovery.manage')
$$;

create or replace function public.platform_dg_sha256(p text)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p, 'UTF8')), 'hex')
$$;

-- Requests past their approval window become expired.
create or replace function public.platform_dg_expire()
returns void language sql security definer set search_path = '' as $$
  update public.platform_dg_recoveries set status = 'expired'
   where status = 'planned' and expires_at < now();
$$;

create or replace function public.platform_dg_backup_json(b public.platform_dg_backups)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'backupId', b.backup_id, 'createdAt', b.created_at, 'accountCount', b.account_count,
    'encryptedBytes', b.encrypted_bytes, 'encryptedSha256', b.encrypted_sha256, 'manifestSha256', b.manifest_sha256,
    'manifestVersion', b.manifest_version, 'formatVersion', b.format_version, 'postQuantum', b.post_quantum,
    'encryption', b.encryption, 'sourceLabel', b.source_label, 'toolVersion', b.tool_version,
    'signingFingerprint', b.signing_fingerprint, 'registeredVia', b.registered_via, 'registeredAt', b.registered_at,
    'signatureVerifiedAt', b.signature_verified_at, 'uploadVerifiedAt', b.upload_verified_at,
    'packageVerifiedAt', b.package_verified_at, 'decryptionVerifiedAt', b.decryption_verified_at,
    'recoveryTestedAt', b.recovery_tested_at)
$$;

create or replace function public.platform_dg_recovery_json(r public.platform_dg_recoveries)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'planId', r.plan_id, 'incidentId', r.incident_id, 'mode', r.mode, 'status', r.status,
    'actorId', r.actor, 'actorEmail', (select u.email from auth.users u where u.id = r.actor),
    'targetUser', r.target_user, 'targetEmail', (select u.email from auth.users u where u.id = r.target_user),
    'reason', r.reason, 'backupId', r.backup_id, 'manifestSha256', r.manifest_sha256, 'snapshotSha256', r.snapshot_sha256,
    'backupSnapshotVersion', r.backup_snapshot_version, 'backupSchemaVersion', r.backup_schema_version,
    'expectedVersion', r.expected_version, 'previousVersion', r.previous_version, 'resultingVersion', r.resulting_version,
    'counts', r.counts, 'safetyHistoryId', r.safety_history_id,
    'safetyCopyAvailable', r.safety_history_id is not null
      and exists (select 1 from public.chronicle_state_history h where h.id = r.safety_history_id and h.user_id = r.target_user),
    'rollbackOf', r.rollback_of,
    'rolledBack', exists (select 1 from public.platform_dg_recoveries x where x.rollback_of = r.id and x.status = 'executed'),
    'verified', r.verified, 'failure', r.failure, 'createdAt', r.created_at, 'expiresAt', r.expires_at, 'executedAt', r.executed_at)
$$;

-- Backup health from what the database knows. The server adds what only it
-- knows (whether a trusted key is configured). Rules in docs/DATA_GUARDIAN_ARCHITECTURE.md.
create or replace function public.platform_dg_health()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cfg public.platform_dg_config%rowtype;
  latest public.platform_dg_backups%rowtype;
  prev public.platform_dg_backups%rowtype;
  fail public.platform_dg_reports%rowtype;
  last_decrypt timestamptz;
  missing integer;
  issues jsonb := '[]'::jsonb;
  state text := 'healthy';
  limit_hours integer;
  next_expected timestamptz;
  add_issue text;
begin
  select * into cfg from public.platform_dg_config where id;
  select * into latest from public.platform_dg_backups order by created_at desc limit 1;
  select * into prev from public.platform_dg_backups where created_at < latest.created_at order by created_at desc limit 1;
  select * into fail from public.platform_dg_reports where kind = 'backup_failed' order by sent_at desc limit 1;
  select max(decryption_verified_at) into last_decrypt from public.platform_dg_backups;
  select count(*) into missing
    from public.chronicle_accounts a
   where not exists (select 1 from public.chronicle_state s where s.user_id = a.user_id);
  limit_hours := cfg.expected_interval_hours + cfg.grace_hours;
  next_expected := latest.created_at + make_interval(hours => cfg.expected_interval_hours);

  if missing > 0 then
    issues := issues || jsonb_build_object('severity', 'critical', 'code', 'snapshots_missing', 'count', missing);
  end if;
  if fail.report_id is not null and (latest.backup_id is null or fail.sent_at > latest.created_at) then
    issues := issues || jsonb_build_object('severity', 'critical', 'code', 'backup_failed', 'error', fail.error_code, 'at', fail.sent_at);
  end if;
  if latest.backup_id is not null and now() - latest.created_at > make_interval(hours => limit_hours) then
    issues := issues || jsonb_build_object('severity', case when cfg.monitoring_enabled then 'critical' else 'warning' end,
      'code', case when cfg.monitoring_enabled then 'backup_overdue' else 'backup_old' end, 'hours', limit_hours);
  end if;
  if latest.backup_id is not null and prev.backup_id is not null
     and prev.account_count - latest.account_count >= 2
     and latest.account_count < prev.account_count * 0.9 then
    issues := issues || jsonb_build_object('severity', 'warning', 'code', 'account_count_drop',
      'previous', prev.account_count, 'current', latest.account_count);
  end if;
  if latest.backup_id is not null and prev.backup_id is not null and latest.encrypted_bytes < prev.encrypted_bytes * 0.5 then
    issues := issues || jsonb_build_object('severity', 'warning', 'code', 'size_drop',
      'previous', prev.encrypted_bytes, 'current', latest.encrypted_bytes);
  end if;
  if latest.backup_id is not null and latest.upload_verified_at is null and latest.package_verified_at is null then
    issues := issues || jsonb_build_object('severity', 'warning', 'code', 'verification_pending');
  end if;
  if latest.backup_id is not null and (last_decrypt is null or last_decrypt < now() - make_interval(days => cfg.decryption_check_days)) then
    issues := issues || jsonb_build_object('severity', 'warning', 'code', 'decryption_check_due', 'days', cfg.decryption_check_days);
  end if;

  -- A student snapshot that existed and is gone outranks everything else.
  if missing > 0 then
    state := 'recovery_required';
  elsif latest.backup_id is null and fail.report_id is null then
    state := 'not_configured';
  elsif issues @> '[{"code":"backup_failed"}]' then
    state := 'failed';
  elsif issues @> '[{"code":"backup_overdue"}]' then
    state := 'overdue';
  elsif issues @> '[{"code":"backup_old"}]' then
    state := 'unknown';
  elsif issues @> '[{"code":"verification_pending"}]' or issues @> '[{"code":"decryption_check_due"}]' then
    state := 'verification_pending';
  end if;

  return jsonb_build_object(
    'state', state, 'issues', issues, 'monitoringEnabled', cfg.monitoring_enabled,
    'expectedIntervalHours', cfg.expected_interval_hours, 'graceHours', cfg.grace_hours,
    'nextExpectedAt', next_expected, 'missingSnapshots', missing, 'lastDecryptionVerifiedAt', last_decrypt,
    'critical', (select count(*) from jsonb_array_elements(issues) i where i ->> 'severity' = 'critical'));
end
$$;

-- Records a backup whose manifest the server has verified. Idempotent: the
-- same manifest again only refreshes verification times. A DIFFERENT
-- manifest for an id already recorded is refused: that is tampering.
create or replace function public.platform_dg_record_backup(
  p_via text, p_actor uuid, p_manifest jsonb, p_manifest_sha256 text, p_signing_fingerprint text,
  p_package_verified boolean, p_upload_verified boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id text := p_manifest ->> 'backupId';
  existing public.platform_dg_backups%rowtype;
  v_row public.platform_dg_backups%rowtype;
  inserted boolean := false;
begin
  if p_via not in ('import', 'report') then raise exception 'platform:invalid'; end if;
  select * into existing from public.platform_dg_backups b where b.backup_id = v_id for update;
  if found then
    if existing.manifest_sha256 <> p_manifest_sha256 then
      raise exception 'platform:conflict' using detail = 'A different manifest for this backup id is already recorded. Treat this package as tampered.';
    end if;
    update public.platform_dg_backups b
       set package_verified_at = case when p_package_verified then now() else b.package_verified_at end,
           upload_verified_at = case when p_upload_verified then coalesce(b.upload_verified_at, now()) else b.upload_verified_at end,
           signature_verified_at = now()
     where b.backup_id = v_id
    returning * into v_row;
  else
    insert into public.platform_dg_backups (
      backup_id, created_at, account_count, encrypted_bytes, encrypted_sha256, manifest_sha256, manifest_version,
      format_version, accounts_digest, post_quantum, encryption, source_label, tool_version, signing_fingerprint,
      registered_via, registered_by, package_verified_at, upload_verified_at)
    values (
      v_id, (p_manifest ->> 'createdAt')::timestamptz, (p_manifest #>> '{content,accountCount}')::integer,
      (p_manifest #>> '{backupFile,bytes}')::bigint, p_manifest #>> '{backupFile,sha256}', p_manifest_sha256,
      (p_manifest ->> 'manifestVersion')::integer, (p_manifest #>> '{content,formatVersion}')::integer,
      p_manifest #>> '{content,accountsDigest}', coalesce((p_manifest #>> '{encryption,postQuantum}')::boolean, false),
      jsonb_build_object('ageVersion', left(p_manifest #>> '{encryption,ageVersion}', 20),
                         'stanzaTypes', coalesce(p_manifest #> '{encryption,stanzaTypes}', '[]'::jsonb),
                         'recipients', jsonb_array_length(coalesce(p_manifest #> '{encryption,recipients}', '[]'::jsonb))),
      left(p_manifest #>> '{source,label}', 40), left(p_manifest #>> '{tool,version}', 20), p_signing_fingerprint,
      p_via, p_actor, case when p_package_verified then now() end, case when p_upload_verified then now() end)
    returning * into v_row;
    inserted := true;
  end if;
  return jsonb_build_object('status', case when inserted then 'recorded' else 'already_recorded' end)
         || jsonb_build_object('backup', public.platform_dg_backup_json(v_row));
end
$$;

-- 4. Admin functions (service role only) ───────────────────────────────

-- Import: the three-file package, after the server verified the signature.
create or replace function public.platform_admin_dg_import(
  p_actor uuid, p_manifest jsonb, p_manifest_sha256 text, p_signing_fingerprint text, p_package_verified boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  out jsonb;
begin
  out := public.platform_dg_record_backup('import', p_actor, p_manifest, p_manifest_sha256, p_signing_fingerprint,
                                          coalesce(p_package_verified, false), false);
  perform public.platform_audit(p_actor, role, 'data_guardian.backup_imported', 'data_guardian_backup', p_manifest ->> 'backupId',
    null, jsonb_build_object('status', out ->> 'status', 'packageVerified', coalesce(p_package_verified, false),
                             'accounts', (p_manifest #>> '{content,accountCount}')::integer));
  return out;
end
$$;

-- A signed status report (the server verified it). Accepted once per report id.
create or replace function public.platform_admin_dg_record_report(
  p_report jsonb, p_manifest jsonb default null, p_manifest_sha256 text default null, p_signing_fingerprint text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  rid uuid := (p_report ->> 'reportId')::uuid;
  v_kind text := p_report ->> 'kind';
  bid text := p_report ->> 'backupId';
  n integer;
  backup_out jsonb := null;
begin
  insert into public.platform_dg_reports (report_id, kind, backup_id, sent_at, source_label, tool_version, error_code, detail)
  values (rid, v_kind, bid, (p_report ->> 'sentAt')::timestamptz, left(p_report ->> 'sourceLabel', 40),
          left(p_report ->> 'toolVersion', 20), p_report ->> 'errorCode', coalesce(p_report -> 'detail', '{}'::jsonb))
  on conflict (report_id) do nothing;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('status', 'duplicate'); end if;

  if v_kind = 'backup_succeeded' then
    if p_manifest is null or p_manifest ->> 'backupId' is distinct from bid then
      raise exception 'platform:invalid' using detail = 'A success report must carry the manifest of its backup.';
    end if;
    backup_out := public.platform_dg_record_backup('report', null, p_manifest, p_manifest_sha256, p_signing_fingerprint,
                                                   false, coalesce((p_report #>> '{detail,uploadVerified}')::boolean, false));
  elsif v_kind in ('decryption_verified', 'recovery_tested') then
    update public.platform_dg_backups b
       set decryption_verified_at = case when v_kind = 'decryption_verified' then now() else b.decryption_verified_at end,
           recovery_tested_at = case when v_kind = 'recovery_tested' then now() else b.recovery_tested_at end
     where b.backup_id = bid;
    if not found then
      raise exception 'platform:not_found' using detail = 'That backup is not in the verified history yet.';
    end if;
  end if;
  return jsonb_build_object('status', 'recorded', 'kind', v_kind) || coalesce(jsonb_build_object('backup', backup_out -> 'backup'), '{}'::jsonb);
end
$$;

create or replace function public.platform_admin_dg_overview(p_actor uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  latest public.platform_dg_backups%rowtype;
begin
  perform public.platform_dg_expire();
  select * into latest from public.platform_dg_backups order by created_at desc limit 1;
  return jsonb_build_object(
    'health', public.platform_dg_health(),
    'latestBackup', case when latest.backup_id is null then null else public.platform_dg_backup_json(latest) end,
    'latestAttempt', (select max(x) from (select max(created_at) as x from public.platform_dg_backups
                                          union all select max(sent_at) from public.platform_dg_reports
                                           where kind in ('backup_succeeded', 'backup_failed')) t),
    'recoveryPoints', (select count(*) from public.platform_dg_backups),
    'failures30d', (select count(*) from public.platform_dg_reports where kind = 'backup_failed' and sent_at > now() - interval '30 days'),
    'lastFailure', (select jsonb_build_object('at', r.sent_at, 'error', r.error_code) from public.platform_dg_reports r
                     where r.kind = 'backup_failed' order by r.sent_at desc limit 1),
    'current', jsonb_build_object(
      'snapshots', (select count(*) from public.chronicle_state),
      'accounts', (select count(*) from auth.users),
      'missingSnapshots', (select count(*) from public.chronicle_accounts a
                            where not exists (select 1 from public.chronicle_state s where s.user_id = a.user_id))),
    'recoveries', jsonb_build_object(
      'executed', (select count(*) from public.platform_dg_recoveries where status = 'executed' and mode <> 'rollback'),
      'rollbacks', (select count(*) from public.platform_dg_recoveries where status = 'executed' and mode = 'rollback'),
      'failed', (select count(*) from public.platform_dg_recoveries where status = 'failed'),
      'planned', (select count(*) from public.platform_dg_recoveries where status = 'planned'),
      'lastExecutedAt', (select max(executed_at) from public.platform_dg_recoveries where status = 'executed'),
      'lastVerifiedExecutedAt', (select max(executed_at) from public.platform_dg_recoveries where status = 'executed' and verified)));
end
$$;

create or replace function public.platform_admin_dg_list_backups(
  p_actor uuid, p_query text default '', p_from timestamptz default null, p_to timestamptz default null,
  p_status text default 'all', p_sort text default 'newest', p_limit integer default 25, p_offset integer default 0)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  q text := left(coalesce(btrim(p_query), ''), 40);
  lim integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  off integer := greatest(coalesce(p_offset, 0), 0);
begin
  if p_status not in ('all', 'decrypted', 'package_verified', 'unverified') or p_sort not in ('newest', 'oldest', 'accounts', 'size') then
    raise exception 'platform:invalid';
  end if;
  return (
    with filtered as (
      select b.* from public.platform_dg_backups b
       where (q = '' or b.backup_id like '%' || q || '%')
         and (p_from is null or b.created_at >= p_from)
         and (p_to is null or b.created_at < p_to)
         and case p_status
               when 'decrypted' then b.decryption_verified_at is not null
               when 'package_verified' then b.package_verified_at is not null or b.upload_verified_at is not null
               when 'unverified' then b.package_verified_at is null and b.upload_verified_at is null
               else true end
    )
    select jsonb_build_object(
      'total', (select count(*) from filtered),
      'limit', lim, 'offset', off,
      'items', coalesce((
        select jsonb_agg(public.platform_dg_backup_json(f) order by
                 case when p_sort = 'oldest' then f.created_at end asc,
                 case when p_sort = 'accounts' then f.account_count end desc,
                 case when p_sort = 'size' then f.encrypted_bytes end desc,
                 f.created_at desc)
          from (select * from filtered
                 order by case when p_sort = 'oldest' then created_at end asc,
                          case when p_sort = 'accounts' then account_count end desc,
                          case when p_sort = 'size' then encrypted_bytes end desc,
                          created_at desc
                 limit lim offset off) f), '[]'::jsonb))
  );
end
$$;

create or replace function public.platform_admin_dg_get_backup(p_actor uuid, p_backup_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  b public.platform_dg_backups%rowtype;
begin
  select * into b from public.platform_dg_backups where backup_id = p_backup_id;
  if not found then raise exception 'platform:not_found' using detail = 'That backup is not in the verified history.'; end if;
  return public.platform_dg_backup_json(b) || jsonb_build_object(
    'reports', coalesce((select jsonb_agg(jsonb_build_object('kind', r.kind, 'sentAt', r.sent_at, 'receivedAt', r.received_at,
                                                             'errorCode', r.error_code) order by r.sent_at desc)
                           from public.platform_dg_reports r where r.backup_id = p_backup_id), '[]'::jsonb),
    'recoveries', coalesce((select jsonb_agg(public.platform_dg_recovery_json(r) order by r.created_at desc)
                              from public.platform_dg_recoveries r where r.backup_id = p_backup_id), '[]'::jsonb));
end
$$;

-- One account's recovery facts: identity, snapshot version and record COUNTS.
-- No snapshot content. Looked up by exact UUID or exact email.
create or replace function public.platform_admin_dg_account(p_actor uuid, p_query text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  q text := lower(btrim(coalesce(p_query, '')));
  uid uuid;
  u auth.users%rowtype;
  s public.chronicle_state%rowtype;
  ledger public.chronicle_accounts%rowtype;
begin
  if q ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    uid := q::uuid;
  elsif q ~ '^[^@\s]+@[^@\s]+$' and char_length(q) <= 254 then
    select id into uid from auth.users where lower(email) = q;
  else
    raise exception 'platform:invalid' using detail = 'Search by the account''s exact UUID or exact email.';
  end if;
  if uid is null then return jsonb_build_object('found', false, 'query', q); end if;

  select * into u from auth.users where id = uid;
  select * into s from public.chronicle_state where user_id = uid;
  select * into ledger from public.chronicle_accounts where user_id = uid;
  perform public.platform_audit(p_actor, role, 'data_guardian.account_inspected', 'user', uid::text, null, '{}'::jsonb);
  return jsonb_build_object(
    'found', u.id is not null,
    'userId', uid,
    'identityExists', u.id is not null,
    'email', u.email,
    'createdAt', u.created_at,
    'lastSignInAt', u.last_sign_in_at,
    'suspended', u.banned_until is not null and u.banned_until > now(),
    'ledger', case when ledger.user_id is null then null else jsonb_build_object('initializedAt', ledger.initialized_at, 'reason', ledger.init_reason) end,
    'snapshot', case when s.user_id is null then null else jsonb_build_object(
      'version', s.version, 'schemaVersion', s.schema_version, 'updatedAt', s.updated_at, 'lastDevice', s.last_device,
      'bytes', octet_length(s.data::text), 'counts', public.chronicle_counts(s.data),
      'files', case when jsonb_typeof(s.data -> 'files') = 'array' then jsonb_array_length(s.data -> 'files') else 0 end,
      'blank', public.chronicle_is_blank(s.data)) end,
    'snapshotMissing', s.user_id is null and ledger.user_id is not null,
    'historyCopies', (select count(*) from public.chronicle_state_history h where h.user_id = uid),
    'lastSyncEventAt', (select max(created_at) from public.chronicle_sync_events e where e.user_id = uid),
    'recoveries', coalesce((select jsonb_agg(public.platform_dg_recovery_json(r) order by r.created_at desc)
                              from (select * from public.platform_dg_recoveries x where x.target_user = uid
                                     order by x.created_at desc limit 10) r), '[]'::jsonb));
end
$$;

-- Mass-recovery inventory. With no list: what the database alone can tell
-- (accounts whose snapshot is gone, blank snapshots). With the account list
-- from the owner's local `index.json` (ids, versions, times; no content),
-- each account is classified against the database. Read-only.
create or replace function public.platform_admin_dg_inventory(p_actor uuid, p_accounts jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  listed integer := case when jsonb_typeof(p_accounts) = 'array' then jsonb_array_length(p_accounts) else 0 end;
begin
  if listed > 5000 then raise exception 'platform:invalid' using detail = 'At most 5,000 accounts at a time.'; end if;
  perform public.platform_audit(p_actor, role, 'data_guardian.inventory_viewed', 'data_guardian_backup', null, null,
    jsonb_build_object('listed', listed));
  return jsonb_build_object(
    'database', jsonb_build_object(
      'accounts', (select count(*) from auth.users),
      'snapshots', (select count(*) from public.chronicle_state),
      'missing', coalesce((select jsonb_agg(jsonb_build_object('userId', a.user_id, 'email', u.email, 'initializedAt', a.initialized_at))
                             from public.chronicle_accounts a join auth.users u on u.id = a.user_id
                            where not exists (select 1 from public.chronicle_state s where s.user_id = a.user_id)), '[]'::jsonb),
      'blank', coalesce((select jsonb_agg(jsonb_build_object('userId', s.user_id, 'version', s.version, 'updatedAt', s.updated_at))
                           from public.chronicle_state s
                          where public.chronicle_is_blank(s.data)
                            and exists (select 1 from public.chronicle_state_history h where h.user_id = s.user_id
                                         and not public.chronicle_is_blank(h.data))), '[]'::jsonb)),
    'accounts', case when listed = 0 then null else coalesce((
      select jsonb_agg(jsonb_build_object(
        'userId', x.uid, 'backupVersion', x.version, 'backupUpdatedAt', x.updated,
        'identityExists', u.id is not null, 'email', u.email,
        'currentVersion', s.version, 'currentUpdatedAt', s.updated_at,
        'class', case
          when x.uid is null then 'invalid'
          when u.id is null then 'identity_missing'
          when s.user_id is null and l.user_id is not null then 'snapshot_missing'
          when s.user_id is null then 'never_synced'
          when public.chronicle_is_blank(s.data) then 'suspected_corrupt'
          when x.updated is not null and s.updated_at > x.updated then 'newer_data'
          else 'healthy' end) order by x.ord)
        from (select case when e ->> 'userId' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                          then (e ->> 'userId')::uuid end as uid,
                     case when e ->> 'snapshotVersion' ~ '^\d{1,15}$' then (e ->> 'snapshotVersion')::bigint end as version,
                     case when e ->> 'updatedAt' ~ '^\d{4}-\d{2}-\d{2}T' then (e ->> 'updatedAt')::timestamptz end as updated,
                     ord
                from jsonb_array_elements(p_accounts) with ordinality as t(e, ord)) x
        left join auth.users u on u.id = x.uid
        left join public.chronicle_state s on s.user_id = x.uid
        left join public.chronicle_accounts l on l.user_id = x.uid), '[]'::jsonb) end);
end
$$;

-- Step 1 of a recovery: the dry run. The server has verified the plan's
-- signature (owner's offline recovery key). This checks everything the
-- database can, computes counts only, and records a request that expires in
-- 15 minutes. Nothing in chronicle_state changes.
create or replace function public.platform_admin_dg_prepare_recovery(
  p_actor uuid, p_plan jsonb, p_snapshot text, p_reason text, p_incident text, p_app_schema integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  v_plan uuid;
  v_target uuid;
  v_op text := p_plan ->> 'operation';
  v_schema integer;
  b public.platform_dg_backups%rowtype;
  cur public.chronicle_state%rowtype;
  recovered jsonb;
  files_missing integer;
  files_total integer;
  destructive jsonb;
  rec public.platform_dg_recoveries%rowtype;
  why text := public.platform_clean(p_reason);
begin
  perform public.platform_dg_expire();
  -- Enough for a mass incident (one preview per account), not for a runaway script.
  if (select count(*) from public.platform_dg_recoveries r where r.actor = p_actor and r.created_at > now() - interval '1 hour') >= 300 then
    raise exception 'platform:rate_limited' using detail = 'At most 300 recovery previews an hour.';
  end if;
  if why is null or char_length(why) < 10 then
    raise exception 'platform:invalid' using detail = 'Give a recovery reason of at least 10 characters.';
  end if;
  if p_incident is not null and p_incident !~ '^[A-Za-z0-9._-]{3,40}$' then
    raise exception 'platform:invalid' using detail = 'Incident ids use letters, digits, dot, dash and underscore (3 to 40).';
  end if;
  if v_op not in ('replace', 'restore_missing') then
    raise exception 'platform:invalid' using detail = 'Unknown recovery operation.';
  end if;
  begin
    v_plan := (p_plan ->> 'planId')::uuid;
    v_target := (p_plan ->> 'accountId')::uuid;
    v_schema := (p_plan ->> 'schemaVersion')::integer;
  exception when others then
    raise exception 'platform:invalid' using detail = 'The recovery plan is malformed.';
  end;
  if exists (select 1 from public.platform_dg_recoveries r where r.plan_id = v_plan) then
    raise exception 'platform:conflict' using detail = 'This recovery plan was already used. Make a new one with the local utility.';
  end if;

  select * into b from public.platform_dg_backups x where x.backup_id = p_plan ->> 'backupId';
  if not found or b.manifest_sha256 <> p_plan ->> 'manifestSha256' then
    raise exception 'platform:invalid' using detail = 'The plan''s backup is not in the verified history with that manifest. Import the backup''s three files first.';
  end if;
  if public.platform_dg_sha256(p_snapshot) <> p_plan ->> 'snapshotSha256' then
    raise exception 'platform:invalid' using detail = 'The snapshot does not match the plan''s SHA-256.';
  end if;
  if octet_length(p_snapshot) > 8388608 then
    raise exception 'platform:invalid' using detail = 'The snapshot is larger than the 8 MB the database accepts.';
  end if;
  begin
    recovered := p_snapshot::jsonb;
  exception when others then
    raise exception 'platform:invalid' using detail = 'The snapshot is not valid JSON.';
  end;
  if jsonb_typeof(recovered) <> 'object' then
    raise exception 'platform:invalid' using detail = 'The snapshot is not a JSON object.';
  end if;
  if v_schema is null or v_schema < 0 or v_schema > coalesce(p_app_schema, 0) then
    raise exception 'platform:invalid' using detail = 'The snapshot''s schema is newer than this app understands. Deploy the matching app version first.';
  end if;
  if not exists (select 1 from auth.users u where u.id = v_target) then
    raise exception 'platform:identity_missing' using detail = 'No account has this UUID. Recovery stops here: records are never moved to another account.';
  end if;

  select * into cur from public.chronicle_state s where s.user_id = v_target;
  if v_op = 'restore_missing' and found then
    raise exception 'platform:snapshot_exists' using detail = 'This account has a snapshot. Missing-snapshot recovery never touches existing data; use account recovery to replace it.';
  end if;
  if v_op = 'replace' and not found then
    raise exception 'platform:snapshot_missing' using detail = 'This account has no snapshot. Use missing-snapshot recovery.';
  end if;

  select count(*), count(*) filter (where not exists (
           select 1 from storage.objects o where o.bucket_id = 'chronicle-attachments' and o.name = f ->> 'path'))
    into files_total, files_missing
    from jsonb_array_elements(case when jsonb_typeof(recovered -> 'files') = 'array' then recovered -> 'files' else '[]'::jsonb end) f;
  destructive := case when cur.user_id is null then null else public.chronicle_destructive_summary(cur.data, recovered) end;

  insert into public.platform_dg_recoveries (
    plan_id, incident_id, mode, actor, target_user, reason, backup_id, manifest_sha256, snapshot_sha256,
    backup_snapshot_version, backup_schema_version, expected_version, previous_version, counts, expires_at)
  values (
    v_plan, p_incident, case v_op when 'replace' then 'account' else 'missing' end, p_actor, v_target, why, b.backup_id,
    b.manifest_sha256, p_plan ->> 'snapshotSha256', nullif(p_plan ->> 'snapshotVersion', '')::bigint, v_schema,
    coalesce(cur.version, 0), cur.version,
    jsonb_build_object(
      'current', case when cur.user_id is null then null else public.chronicle_counts(cur.data) end,
      'recovered', public.chronicle_counts(recovered),
      'currentFiles', case when jsonb_typeof(cur.data -> 'files') = 'array' then jsonb_array_length(cur.data -> 'files') else 0 end,
      'recoveredFiles', files_total, 'missingFiles', files_missing, 'destructive', destructive,
      'currentUpdatedAt', cur.updated_at, 'currentSchema', cur.schema_version,
      'backupUpdatedAt', p_plan ->> 'snapshotUpdatedAt', 'currentBytes', octet_length(cur.data::text),
      'recoveredBytes', octet_length(p_snapshot)),
    now() + interval '15 minutes')
  returning * into rec;

  perform public.platform_audit(p_actor, role, 'data_guardian.recovery_planned', 'user', v_target::text, why,
    jsonb_build_object('recoveryId', rec.id, 'backupId', b.backup_id, 'mode', rec.mode, 'incident', p_incident,
                       'destructive', destructive is not null));
  return public.platform_dg_recovery_json(rec);
end
$$;

-- Step 2: execute an approved, unexpired preview. Same rules as
-- chronicle_restore: row lock, the version seen at preview, a recovery copy
-- of the current data kept FIRST (refused if it can't be), then the write,
-- then a read-back in the same transaction.
create or replace function public.platform_admin_dg_execute_recovery(
  p_actor uuid, p_recovery_id uuid, p_snapshot text, p_acknowledge_destructive boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  rec public.platform_dg_recoveries%rowtype;
  cur public.chronicle_state%rowtype;
  next_data jsonb;
  safety bigint;
  new_version bigint;
  new_updated timestamptz;
  matches boolean;
  device constant text := 'Data Guardian recovery';
begin
  select * into rec from public.platform_dg_recoveries r where r.id = p_recovery_id for update;
  if not found then raise exception 'platform:not_found' using detail = 'No such recovery request.'; end if;
  if rec.status = 'executed' then
    return public.platform_dg_recovery_json(rec) || jsonb_build_object('status', 'already_executed');
  end if;
  if rec.status <> 'planned' or rec.mode = 'rollback' then
    raise exception 'platform:invalid' using detail = 'This request is no longer open. Prepare a new preview.';
  end if;
  if rec.expires_at < now() then
    update public.platform_dg_recoveries set status = 'expired' where id = rec.id;
    return jsonb_build_object('status', 'expired');
  end if;
  if rec.actor <> p_actor then
    raise exception 'platform:forbidden' using detail = 'Only the Super Admin who previewed this recovery can approve it.';
  end if;
  if public.platform_dg_sha256(p_snapshot) <> rec.snapshot_sha256 then
    raise exception 'platform:invalid' using detail = 'This is not the snapshot that was previewed.';
  end if;
  if rec.counts -> 'destructive' is not null and jsonb_typeof(rec.counts -> 'destructive') = 'object'
     and not coalesce(p_acknowledge_destructive, false) then
    raise exception 'platform:invalid' using detail = 'This recovery removes records. Acknowledge that first.';
  end if;
  next_data := p_snapshot::jsonb;

  select * into cur from public.chronicle_state s where s.user_id = rec.target_user for update;
  if coalesce(cur.version, 0) <> rec.expected_version or (rec.mode = 'missing') <> (cur.user_id is null) then
    update public.platform_dg_recoveries
       set status = 'invalidated', failure = 'The account changed after the preview.'
     where id = rec.id;
    return jsonb_build_object('status', 'changed', 'currentVersion', cur.version, 'expectedVersion', rec.expected_version);
  end if;

  if rec.mode = 'account' then
    perform public.chronicle_keep_copy(rec.target_user, cur.version, cur.data, 'before_restore');
    select h.id into safety
      from public.chronicle_state_history h
     where h.user_id = rec.target_user and h.reason <> 'checkpoint' and md5(h.data::text) = md5(cur.data::text)
     order by h.id desc limit 1;
    if safety is null then
      raise exception 'platform:safety_copy_failed' using detail = 'The current snapshot could not be preserved, so nothing was changed.';
    end if;
    update public.chronicle_state as s set data = next_data, last_device = device
     where s.user_id = rec.target_user
    returning s.version, s.updated_at into new_version, new_updated;
  else
    insert into public.chronicle_state as s (user_id, data, schema_version, last_device)
    values (rec.target_user, next_data, greatest(coalesce(rec.backup_schema_version, 0), 0), device)
    on conflict (user_id) do nothing
    returning s.version, s.updated_at into new_version, new_updated;
    if new_version is null then
      update public.platform_dg_recoveries set status = 'invalidated', failure = 'A snapshot appeared after the preview.' where id = rec.id;
      return jsonb_build_object('status', 'changed');
    end if;
  end if;

  select s.data = next_data into matches from public.chronicle_state s where s.user_id = rec.target_user;
  if not coalesce(matches, false) then
    raise exception 'platform:verification_failed' using detail = 'The restored snapshot did not read back identically. Nothing was changed.';
  end if;

  perform public.chronicle_log(rec.target_user, 'restored', device, new_version,
    jsonb_build_object('source', 'data_guardian', 'backupId', rec.backup_id, 'recoveryId', rec.id));
  update public.platform_dg_recoveries
     set status = 'executed', executed_at = now(), previous_version = cur.version, resulting_version = new_version,
         safety_history_id = safety, verified = true
   where id = rec.id
  returning * into rec;
  perform public.platform_audit(p_actor, role, 'data_guardian.recovery_executed', 'user', rec.target_user::text, rec.reason,
    jsonb_build_object('recoveryId', rec.id, 'backupId', rec.backup_id, 'mode', rec.mode,
                       'from', cur.version, 'to', new_version, 'safetyCopy', safety, 'incident', rec.incident_id));
  return public.platform_dg_recovery_json(rec) || jsonb_build_object('status', 'restored', 'updatedAt', new_updated);
end
$$;

-- When execution fails before committing, the server records why (the failed
-- transaction itself left nothing behind).
create or replace function public.platform_admin_dg_mark_failed(p_actor uuid, p_recovery_id uuid, p_failure text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
begin
  update public.platform_dg_recoveries
     set status = 'failed', failure = left(public.platform_clean(p_failure), 200)
   where id = p_recovery_id and status = 'planned' and actor = p_actor;
  if found then
    perform public.platform_audit(p_actor, role, 'data_guardian.recovery_failed', 'data_guardian_recovery', p_recovery_id::text,
      null, jsonb_build_object('failure', left(public.platform_clean(p_failure), 200)));
  end if;
end
$$;

-- Undo an executed account recovery by putting its pre-restore copy back,
-- under the same rules: the version the admin saw, a copy of the current
-- data first, a read-back.
create or replace function public.platform_admin_dg_rollback_recovery(
  p_actor uuid, p_recovery_id uuid, p_expected_version bigint, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  rec public.platform_dg_recoveries%rowtype;
  snap public.chronicle_state_history%rowtype;
  cur public.chronicle_state%rowtype;
  safety bigint;
  new_version bigint;
  matches boolean;
  why text := public.platform_clean(p_reason);
  rb public.platform_dg_recoveries%rowtype;
begin
  if why is null or char_length(why) < 10 then
    raise exception 'platform:invalid' using detail = 'Give a reason of at least 10 characters.';
  end if;
  select * into rec from public.platform_dg_recoveries r where r.id = p_recovery_id for update;
  if not found or rec.status <> 'executed' or rec.mode <> 'account' then
    raise exception 'platform:invalid' using detail = 'Only an executed account recovery can be rolled back.';
  end if;
  if exists (select 1 from public.platform_dg_recoveries x where x.rollback_of = rec.id and x.status = 'executed') then
    raise exception 'platform:conflict' using detail = 'This recovery was already rolled back.';
  end if;
  select * into snap from public.chronicle_state_history h where h.id = rec.safety_history_id and h.user_id = rec.target_user;
  if not found then
    raise exception 'platform:rollback_unavailable' using detail = 'The pre-restore copy no longer exists, so this can''t be rolled back here.';
  end if;
  select * into cur from public.chronicle_state s where s.user_id = rec.target_user for update;
  if not found or cur.version is distinct from p_expected_version then
    return jsonb_build_object('status', 'changed', 'currentVersion', cur.version);
  end if;

  perform public.chronicle_keep_copy(rec.target_user, cur.version, cur.data, 'before_restore');
  select h.id into safety from public.chronicle_state_history h
   where h.user_id = rec.target_user and h.reason <> 'checkpoint' and md5(h.data::text) = md5(cur.data::text)
   order by h.id desc limit 1;
  if safety is null then
    raise exception 'platform:safety_copy_failed' using detail = 'The current snapshot could not be preserved, so nothing was changed.';
  end if;
  update public.chronicle_state as s set data = snap.data, last_device = 'Data Guardian rollback'
   where s.user_id = rec.target_user returning s.version into new_version;
  select s.data = snap.data into matches from public.chronicle_state s where s.user_id = rec.target_user;
  if not coalesce(matches, false) then
    raise exception 'platform:verification_failed' using detail = 'The rollback did not read back identically. Nothing was changed.';
  end if;
  perform public.chronicle_log(rec.target_user, 'restored', 'Data Guardian rollback', new_version,
    jsonb_build_object('source', 'data_guardian_rollback', 'recoveryId', rec.id));

  insert into public.platform_dg_recoveries (
    mode, status, actor, target_user, reason, backup_id, manifest_sha256, snapshot_sha256, expected_version,
    previous_version, resulting_version, safety_history_id, rollback_of, verified, expires_at, executed_at, incident_id)
  values (
    'rollback', 'executed', p_actor, rec.target_user, why, rec.backup_id, rec.manifest_sha256,
    public.platform_dg_sha256(snap.data::text), p_expected_version, cur.version, new_version, safety, rec.id, true,
    now(), now(), rec.incident_id)
  returning * into rb;
  perform public.platform_audit(p_actor, role, 'data_guardian.recovery_rolled_back', 'user', rec.target_user::text, why,
    jsonb_build_object('recoveryId', rb.id, 'rollbackOf', rec.id, 'from', cur.version, 'to', new_version, 'safetyCopy', safety));
  return public.platform_dg_recovery_json(rb) || jsonb_build_object('status', 'rolled_back');
end
$$;

create or replace function public.platform_admin_dg_list_recoveries(
  p_actor uuid, p_target uuid default null, p_limit integer default 25, p_offset integer default 0)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  lim integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  off integer := greatest(coalesce(p_offset, 0), 0);
begin
  perform public.platform_dg_expire();
  return jsonb_build_object(
    'total', (select count(*) from public.platform_dg_recoveries r where p_target is null or r.target_user = p_target),
    'limit', lim, 'offset', off,
    'items', coalesce((select jsonb_agg(public.platform_dg_recovery_json(r) order by r.created_at desc)
                         from (select * from public.platform_dg_recoveries x
                                where p_target is null or x.target_user = p_target
                                order by x.created_at desc limit lim offset off) r), '[]'::jsonb));
end
$$;

create or replace function public.platform_admin_dg_recovery_by_plan(p_actor uuid, p_plan_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  r public.platform_dg_recoveries%rowtype;
begin
  select * into r from public.platform_dg_recoveries x where x.plan_id = p_plan_id;
  return case when found then public.platform_dg_recovery_json(r) else null end;
end
$$;

create or replace function public.platform_admin_dg_get_config(p_actor uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  c public.platform_dg_config%rowtype;
begin
  select * into c from public.platform_dg_config where id;
  return jsonb_build_object('monitoringEnabled', c.monitoring_enabled, 'expectedIntervalHours', c.expected_interval_hours,
    'graceHours', c.grace_hours, 'decryptionCheckDays', c.decryption_check_days, 'scheduleNote', c.schedule_note,
    'updatedAt', c.updated_at, 'updatedBy', (select u.email from auth.users u where u.id = c.updated_by));
end
$$;

create or replace function public.platform_admin_dg_update_config(p_actor uuid, p_values jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.platform_dg_assert(p_actor);
  before public.platform_dg_config%rowtype;
begin
  select * into before from public.platform_dg_config where id for update;
  update public.platform_dg_config c set
    monitoring_enabled = coalesce((p_values ->> 'monitoringEnabled')::boolean, c.monitoring_enabled),
    expected_interval_hours = coalesce((p_values ->> 'expectedIntervalHours')::integer, c.expected_interval_hours),
    grace_hours = coalesce((p_values ->> 'graceHours')::integer, c.grace_hours),
    decryption_check_days = coalesce((p_values ->> 'decryptionCheckDays')::integer, c.decryption_check_days),
    schedule_note = coalesce(left(public.platform_clean(p_values ->> 'scheduleNote'), 120), c.schedule_note),
    updated_by = p_actor, updated_at = now()
   where c.id;
  perform public.platform_audit(p_actor, role, 'data_guardian.settings_changed', 'setting', 'data_guardian', null,
    jsonb_build_object('monitoringEnabled', jsonb_build_object('from', before.monitoring_enabled, 'to', (select monitoring_enabled from public.platform_dg_config where id))));
  return public.platform_admin_dg_get_config(p_actor);
end
$$;

-- 5. Attention: the Data Guardian badge, for roles with recovery.manage ──

create or replace function public.platform_admin_attention(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  role text := public.platform_assert(p_actor,'admin.access');
  perms text[] := public.platform_permissions(role, coalesce((public.platform_settings_current() ->> 'moderators_handle_feedback')::boolean,false));
  result jsonb := '{}'::jsonb;
  current_version bigint;
  seen_version bigint;
  health jsonb;
begin
  if 'reviews.moderate' = any(perms) then
    select v.version, coalesce(a.version,0) into current_version, seen_version
      from public.platform_attention_versions v left join public.platform_attention_seen a on a.section=v.section and a.actor=p_actor
      where v.section='reviews';
    result := result || jsonb_build_object('reviews',jsonb_build_object('cursor',current_version::text,
      'unseen',current_version > seen_version, 'pending',(select count(*) from public.platform_reviews where status='pending')));
  end if;
  if 'feedback.manage' = any(perms) then
    select v.version, coalesce(a.version,0) into current_version, seen_version
      from public.platform_attention_versions v left join public.platform_attention_seen a on a.section=v.section and a.actor=p_actor
      where v.section='feedback';
    result := result || jsonb_build_object('feedback',jsonb_build_object('cursor',current_version::text,
      'unseen',current_version > seen_version,
      'pending',(select count(*) from public.platform_feedback where response is null and status not in ('resolved','closed')),
      'crashes',(select count(*) from public.platform_crash_reports where status='new')));
  end if;
  if 'recovery.manage' = any(perms) then
    health := public.platform_dg_health();
    result := result || jsonb_build_object('data-guardian', jsonb_build_object('cursor', '0', 'unseen', false,
      'pending', (health ->> 'critical')::integer, 'state', health ->> 'state'));
  end if;
  return result;
end
$$;

-- 6. Who may call what ─────────────────────────────────────────────────
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and (p.proname like 'platform\_dg\_%' or p.proname like 'platform\_admin\_dg\_%'
                                     or p.proname in ('platform_role_permissions', 'platform_admin_attention'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname like 'platform\_admin\_%' then
      execute format('grant execute on function %s to service_role', f.sig);
    end if;
  end loop;
end
$$;
