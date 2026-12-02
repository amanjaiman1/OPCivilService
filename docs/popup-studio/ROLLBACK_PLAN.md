# Popup Studio: rollback

From quickest to most thorough.

## 1. Stop every popup (seconds, no deploy)

A Super Admin: Popup Studio → Emergency controls → **Pause every popup**, with
a reason. Or in the SQL Editor:

```sql
update public.platform_popup_config set paused = true, pause_reason = 'Rollback', paused_at = now() where id;
```

One campaign: open it and **Pause** or **End**.

## 2. Roll back the app (minutes)

Redeploy the previous build in Vercel. The app without Popup Studio ignores
its tables. Data stays, so a later redeploy carries on where it stopped.

## 3. Remove the database objects (only if needed)

The migration is additive; leaving it in place is harmless. To remove it,
back up first, then in the SQL Editor:

```sql
begin;
drop function if exists public.platform_my_popups(text, jsonb) cascade;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 'platform\_popup\_%' or p.proname like 'platform\_admin\_popup%')
  loop execute format('drop function if exists %s cascade', f.sig); end loop;
end $$;
drop table if exists public.platform_popup_tests, public.platform_popup_test_accounts, public.platform_popup_media,
  public.platform_popup_templates, public.platform_popup_responses, public.platform_popup_receipts,
  public.platform_popup_revisions, public.platform_popup_campaigns, public.platform_popup_config cascade;
alter table public.platform_last_active drop column if exists previous_active_at;
commit;
```

Then:

- Run again the `platform_role_permissions` definition from
  `20261225120000_data_guardian.sql`, so roles list no popup permissions.
- Empty and delete the `platform-popup-media` bucket in Storage.
- Popup entries stay in the audit log.
