# Database and row-level security (Phase 03)

Migration: `supabase/migrations/20261228120000_discover_release_studio.sql`.
**Not applied to any project yet.** The owner applies it between read-only
checks ([OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md) steps 3 to 7);
`supabase/rollback/discover_release_studio_down.sql` removes it. The final
review is [FINAL_SECURITY_REVIEW.md](FINAL_SECURITY_REVIEW.md).

## Permissions

`platform_role_permissions` is redefined with three new permissions:

| Permission | Super Admin | Admin | Moderator |
| --- | --- | --- | --- |
| `releases.manage` (create, edit, submit, return, delete drafts, preview, announcement draft) | Yes | Yes | No |
| `releases.publish` (publish, roll back, archive) | Yes | No | No |
| `releases.analytics.read` (figures) | Yes | Yes | No |

Every other permission is unchanged (`supabase/tests/platform_admin.sql`
expects 21 for a Super Admin; `tests/platform-permissions-sql.test.ts`
compares the SQL and TypeScript matrices for every role and switch).
Creating the announcement also needs `popups.manage`.

## Tables

| Table | Holds | Limits |
| --- | --- | --- |
| `platform_discover_releases` | One row per release: key and address, status, the working copy and its state, version, current and announcement revision, PR range, the linked campaign, who and when | Working copy ≤ 200 KB; key `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, ≤ 48, not `history` |
| `platform_discover_revisions` | Every published revision: kind, manifest, frozen snapshot, public view, brief, fingerprint, announcement revision, restored-from, reason | Snapshot ≤ 400 KB; frozen by trigger |
| `platform_discover_insights` | The last count of the figures per release | ≤ 16 KB |

Row-level security is on for all three with **no policies**, and every table
privilege is revoked from `anon` and `authenticated`. Nothing is read or
written directly from a browser.

## Functions

- Admin (`platform_admin_discover_{list,get,revision,create,save,action,publish,rollback,delete,link_popup,insights}`):
  `security definer`, `search_path = ''`, each starting with
  `platform_assert(p_actor, '<permission>')`; executable by `service_role`
  only (the Admin API calls them with the service key after verifying the
  session). Each state change writes its audit entry in the same transaction
  and records an idempotency key.
- Public (`platform_public_discover_{index,release,page}`): `stable`,
  executable by `anon` and `authenticated`, returning published revisions
  only (an archived release's campaign id is returned so the app can skip it).
- Live: `platform_live_discover` and `platform_live_discover_published` broadcast the `discover` area.

## Checks

`npm run test:db` runs `supabase/tests/discover_release.sql` in PGlite with
every migration: permissions per role, the lifecycle and its refusals,
version conflicts, frozen revisions, rollback rules, the public functions'
published-only answers, the figures' threshold and staff exclusion, and
privileges (anon and authenticated may execute the public functions only).
Mutations of the migration (removed checks) were caught by it.
