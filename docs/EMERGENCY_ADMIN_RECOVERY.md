# Emergency Super Admin recovery

What to do when nobody can open the Admin Center as Super Admin. Keep an
offline copy of this page: it must work when the website doesn't.

There is no emergency login, master password, recovery code or bypass in
DoOrDie, by design. The only way to grant Super Admin is SQL run by whoever
controls the Supabase project, in the Supabase Dashboard. If you can't sign
in to the Supabase Dashboard, start with Supabase's own account recovery;
nothing in DoOrDie can replace it.

## Before you run anything: check the facts

Supabase Dashboard → the project → **SQL Editor**:

```sql
-- Who holds a role now?
select m.user_id, u.email, m.role, m.created_at
  from public.platform_admin_memberships m
  left join auth.users u on u.id = m.user_id
 order by m.created_at;

-- The account you mean to restore (use the owner's real email).
select id, email, email_confirmed_at, created_at, last_sign_in_at, banned_until
  from auth.users
 where email = 'OWNER_EMAIL';
```

Go on only if the account is the owner's: the email is one you control,
`email_confirmed_at` is set, and `banned_until` is empty. Never grant Super
Admin to an account because someone asked for it in a message.

## Scenario A: the role is gone, the account still exists

The account appears in `auth.users` but has no `super_admin` row (a table
was truncated or restored badly, or a row was changed outside the app; the
app and a plain `DELETE` can't remove the last Super Admin).

Run, with the account's `id` in place of the placeholder:

```sql
INSERT INTO public.platform_admin_memberships (user_id, role)
VALUES ('VERIFIED_OWNER_ACCOUNT_UUID', 'super_admin')
ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin';
```

Then:

1. Run the first query again: the row shows `super_admin`.
2. Sign in at `/login`. A Super Admin goes straight to the Admin Center.
3. Admin Center → **Audit log**: the grant shows as made in the Supabase SQL
   Editor. Look for anything else unexpected around the time the role
   disappeared.
4. **Admin access**: remove roles that shouldn't be there.

## Scenario B: the account was deleted

The owner's account is not in `auth.users`. Its role went with it (deleting
an account deletes its membership).

1. On the website, **sign up again** with an email you control, and confirm
   it from the email Supabase sends.
2. Find the new account: Supabase → **Authentication → Users**, or the
   second query above. Copy its `id`; it is a new UUID.
3. Run the scenario A statement with the new UUID.
4. Sign in, check the **Audit log** and **Admin access**.

A Super Admin account has no student data, so there is nothing to restore
for it. If someone deleted it, treat the incident as a possible compromise:
change the Supabase, GitHub, Google and Vercel passwords and review who has
access to each.

## Scenario C: the whole Supabase project is gone

Follow [DISASTER_RECOVERY_RUNBOOK.md](DISASTER_RECOVERY_RUNBOOK.md),
"Scenario 4". In short: create a new project, run `supabase/schema.sql` and
every migration in order, point Vercel at it, sign up, confirm, and run the
scenario A statement with the new account's UUID.

Data Guardian's backups hold student snapshots only. They can't recreate
sign-in identities, roles or platform settings
([BACKUP_COVERAGE_MATRIX.md](BACKUP_COVERAGE_MATRIX.md)).

## Tested

`supabase/tests/data_guardian.sql` runs scenarios A and B on every
`npm run test:db`: a plain `DELETE` of the last Super Admin is refused
(`platform:last_super_admin`), a `TRUNCATE` removes it, the statement above
brings it back with `recovery.manage`, and after the account is deleted the
same statement works for a new account. The Admin Center's **Data Guardian →
Emergency recovery** page shows the same statement, for convenience only.

## What not to do

- Don't disable row-level security, triggers or the last-Super-Admin guard
  to "get in".
- Don't put the service-role key anywhere a browser can reach it.
- Don't run this SQL from a script or an AI tool connected to production.
  Type or paste it yourself in the SQL Editor, after the checks above.
