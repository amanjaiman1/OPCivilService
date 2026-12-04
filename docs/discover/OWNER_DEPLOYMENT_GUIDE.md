# Owner's deployment guide

How to merge Project DISCOVER safely, apply Release Studio's migration,
turn Discover on and publish The Next Chapter. It also covers how to switch
it off, roll it back and recover it.

Follow the steps in order. Each step can be undone on its own. Nothing here
was run on the hosted project by this PR: no SQL ran there, no Vercel
setting changed, and nothing was published.

| Stage | Steps | Students see |
| --- | --- | --- |
| Prepare | 1 to 7 | Nothing changes |
| Merge with Discover off | 8 | Nothing: every Discover address is a 404 |
| Activate | 9 to 11 | Nothing until something is published |
| Publish | 12 to 16 | The release, at once, everywhere |
| Run | 17 to 20 | — |

## 1. Backup verification

The project is on the Supabase Free plan, which makes no automatic backups.

1. Take a dump of the whole database with the Supabase CLI. It needs Docker
   running. Use the connection string from the dashboard's **Connect**
   button ([Supabase: backup and restore using the CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)):
   ```bash
   supabase db dump --remote="$DB_URL" -f roles.sql --role-only
   supabase db dump --remote="$DB_URL" -f schema.sql
   supabase db dump --remote="$DB_URL" -f data.sql --use-copy --data-only
   ```
2. Check the files: `schema.sql` contains `create table public.chronicle_state`,
   and `data.sql` is not empty. Keep the files off-site.
3. Admin Center → **Data Guardian**: the latest backup run succeeded today.

## 2. Final PR and CI verification

```bash
gh api repos/amanjaiman1/OPCivilService/pulls/113 --jq '{state, mergeable, head: .head.sha, base: .base.ref}'
gh api "repos/amanjaiman1/OPCivilService/actions/runs?head_sha=<head sha>" --jq '.workflow_runs[] | {name, event, conclusion}'
gh api "repos/amanjaiman1/OPCivilService/commits/<head sha>/status" --jq '.statuses[] | {context, state}'
```

Expect:
- `open`, mergeable, base `main`, and the head SHA the PR description gives.
- **SEO quality** successful for both `pull_request` and `deployment_status`.
- Vercel `success` for the same SHA.

If `main` has moved since `24813ef`, update the branch first and wait for
the checks again.

## 3. Required database prerequisites

Release Studio's migration builds on these, all already in `main`:

| Needed | From |
| --- | --- |
| `chronicle_state` | `20261115120000_multi_user_sync.sql` |
| `platform_assert`, `platform_audit`, `platform_admin_memberships`, `platform_admin_audit_log` | `20261204120000_platform_admin.sql` |
| `platform_live_notify()` | `20261213120000_live_everywhere.sql` |
| `recovery.manage` in the permission matrix | `20261225120000_data_guardian.sql` |
| `platform_popup_campaigns`, `platform_admin_popup_save(uuid, uuid, jsonb, integer)`, and the permission matrix this one extends | `20261226120000_popup_studio.sql` |
| A Super Admin who can sign in | `docs/ADMIN_SETUP.md` |
| Postgres 15 or later | Supabase's default |

Step 5 checks every row.

## 4. Exact migration files and order

There is one file: `supabase/migrations/20261228120000_discover_release_studio.sql`.

- Apply it after every migration in the table above.
- `20261227120000_echo_focus_release.sql` (Echo & Focus) isn't used by it,
  and neither redefines the other's objects, so their relative order doesn't
  matter.
- It is additive and idempotent. It adds three tables and 14 functions plus
  helpers, and redefines one function, `platform_role_permissions`, with
  three new permissions. It drops and rewrites nothing.

## 5. Read-only preflight queries

Supabase → SQL Editor → New query → paste
`supabase/checks/discover_preflight.sql` → **Run**.

It runs in a read-only transaction and ends with `rollback`, so it can't
change anything. It returns seven rows, and every `ok` must be `true`.
Check 6 ("Release Studio not applied yet") may be `false` if the migration
was already run; that is fine.

## 6. Isolated Supabase verification

Before touching production:

- **Minimum (already in CI):** `npm run test:db` and `npm test`. They apply
  every migration to an in-memory Postgres (PGlite) and run Release Studio's
  checks, the preflight, the postflight and the removal script.
- **Recommended:** a second free Supabase project, if the organisation has
  room for one.
  1. Run `supabase/schema.sql`, then every file in `supabase/migrations/` in name order.
  2. Make yourself Super Admin there (`docs/ADMIN_SETUP.md`).
  3. Run the preflight, the migration, then the postflight.
  4. Optionally point a local build at it with `NEXT_PUBLIC_DISCOVER_MODE=live` and walk steps 12 to 16.

  Pause or delete the project afterwards.

## 7. Post-migration queries

1. Paste the whole migration file into a new query → **Run**. If it stops
   with an error, fix the cause and run it again; it is safe to repeat.
2. Paste `supabase/checks/discover_postflight.sql` → **Run**. Nine rows,
   every `ok` `true`:
   - the three tables;
   - RLS on, with no policies;
   - no table privileges for `anon` or `authenticated`;
   - 11 admin functions, service role only;
   - 3 public functions;
   - the permission matrix;
   - frozen revisions;
   - live updates;
   - nothing published.

## 8. Safe merge and deployment order

1. Vercel → Project → Settings → Environment Variables: confirm
   `NEXT_PUBLIC_DISCOVER_MODE` is **not set for Production**, or is `off`.
2. Merge PR #113 into `main`. Vercel deploys production with Discover off.
3. On production, check:
   - `/discover`, `/whats-new` and `/admin/releases` answer **404**;
   - `/dashboard`, the Admin Center and Popup Studio work as before;
   - Home shows no What's new card.
4. Apply the migration (steps 5 to 7), if you haven't yet. It can come
   before or after the merge. Production doesn't use it until step 10.

## 9. Required Vercel variables

| Variable | Environment | Value | When |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_DISCOVER_MODE` | Production | `live` | Step 10, after the migration |
| `NEXT_PUBLIC_DISCOVER_MODE` | Preview | leave unset | Previews show the code catalog's draft, labelled as a preview and kept out of search |

That is the only new variable, and it is not a secret. Release Studio uses
the variables the Admin Center already has: `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only)
and `NEXT_PUBLIC_SITE_URL`.

In production, only exactly `live` turns Discover on. `preview` is refused
there, and any other value means off. Both print a `[discover]` warning in
the build log.

## 10. Runtime activation controls

1. Vercel → Settings → Environment Variables → add
   `NEXT_PUBLIC_DISCOVER_MODE` = `live`, for **Production** only → Save.
2. Deployments → the current production deployment → ⋮ → **Redeploy**. The
   value is read at build time, so nothing changes until this build is live.
3. In the build log: no `[discover]` warning.
4. Check that production now:
   - shows **Release Studio** under Admin Center → Publishing;
   - shows students nothing (nothing is published yet);
   - leaves `/whats-new` empty and out of search.

Discover never offers a feature a student can't use. It follows Echo's and
Focus's build switches and the runtime controls in Admin Center → Platform
settings, so those stay as they are.

## 11. Release Studio access

| Role | Can |
| --- | --- |
| Super Admin | Everything: create, edit, preview, submit, publish, roll back, archive, figures |
| Admin | Create, edit, preview, submit, send back to draft, delete drafts, figures. Not publish |
| Moderator | Nothing in Release Studio |

Roles are given in Admin Center → Admin access. Creating the announcement also
needs `popups.manage`; publishing it in Popup Studio needs `popups.publish`.

## 12. Initial manifest import or draft creation

Release Studio → **Create a release** → **This version's catalog** → The
Next Chapter → **Create the draft**.

Or **Import a manifest** with a JSON file, such as a revision you
downloaded. An import that isn't a valid release is refused whole.

## 13. Preview verification

1. Work through the six stages: Identity, Inventory, Experience,
   Availability, Preview, Publication. Fix anything a stage lists.
2. Publication → **Submit for review**. A release in review can't be edited;
   **Back to draft** to change it.
3. Preview: look at the overview, a chapter, All changes and the closing,
   on a phone and on a desktop (the Device switch), in the four themes.
   **Publish…** stays locked until this exact version has been previewed,
   and it publishes exactly what was previewed: if anyone changes it since,
   nothing is published.

## 14. Explicit publication

Publication → **Publish…** → **New release** → type the release's title →
**Publish now** (Super Admin only).

Students see it at once, with no deploy: Home's card, Help & feedback,
Settings → Product updates, `/discover`, and `/whats-new`. Nothing is
announced yet.

Then download the working copy and revision 1
([FINAL_BACKUP_COMPATIBILITY.md](FINAL_BACKUP_COMPATIBILITY.md)).

## 15. Popup Studio announcement creation

1. Publication → **Create the announcement**. This makes a Popup Studio
   draft from the What's new template, linked to the release.
2. Open it in Popup Studio. Check the words, audience and schedule, then
   publish it there.

It reaches only students who haven't explored the release. It waits for a
quiet moment: never during Focus or Echo, unsaved work, an upload, an
account switch, another popup, or while the diary is open.

## 16. Student-account verification

With an ordinary student account (not staff), on a phone and on a desktop:

1. Home shows the card **Explore what's new**.
2. `/discover`: the overview, a chapter, and **Try it** on a sample (nothing
   of the account changes).
3. **Mark explored and continue**. Back on Home the card says **Continue
   exploring**. Finish, and it says **Revisit the update**.
4. Help & feedback has the entry. Settings → Product updates lists the
   release and its History.
5. The announcement comes once, after a quiet moment, not while the diary is
   open, and not again after exploring.
6. Signed out, `/whats-new` shows public-safe features only, and the
   sitemap lists it.
7. The demo account sees the release and nothing is written.
8. In Release Studio, figures appear once five or more students have
   explored, with staff not counted.

## 17. Monitoring

| Where | What | Act when |
| --- | --- | --- |
| Vercel → Usage | Fast Data Transfer, function invocations, ISR writes (about 23,000 units a month expected) | Any passes half its monthly allowance |
| Vercel → Logs | Errors on `/discover`, `/whats-new`, `/api/admin/releases` | Any repeated error |
| Supabase → Usage | Egress, database size | Egress past 2.5 GB in a month |
| Supabase → Logs | Errors from `platform_admin_discover_*` | Any |
| Admin Center → Audit log | `discover.*` entries | Anything you didn't do |
| Release Studio, Popup Studio | Figures, the announcement's reach | Far fewer than expected: check the entry points |
| Feedback inbox | Students' reports | Anything about What's new |

See [FINAL_FREE_TIER_REPORT.md](FINAL_FREE_TIER_REPORT.md) for the expected
figures.

## 18. Emergency disablement

From the narrowest to the widest. Every one can be undone except the last
([EMERGENCY_DISABLEMENT.md](EMERGENCY_DISABLEMENT.md)).

1. **The announcement only:** pause or end it in Popup Studio.
2. **Wrong words or a bad revision:** publish a content correction, or roll
   back to an earlier revision (step 19). Both take effect at once.
3. **All of Discover:** pause or end the announcement first (it is a Popup
   Studio campaign and would keep showing). Then set
   `NEXT_PUBLIC_DISCOVER_MODE` to `off` in Production, or delete it, and
   redeploy. Every Discover address becomes a
   404, Release Studio included. The release stays published in the
   database and returns when you set `live` again. This takes one build. If
   the previous production deployment was built with Discover off, Vercel's
   Instant Rollback to it is immediate.
4. **For good:** **Archive the release** (Release Studio → Publication, with
   a reason). It leaves every entry point at once, but it is final: an
   archived release can't be published again, and no later release can
   include its pull requests (#86 to #111).

## 19. Rollback

| What | How |
| --- | --- |
| A revision's content | Release Studio → Publication → an earlier revision → **Roll back to this**, with a reason. It becomes a new revision, and nobody is told again |
| The deployment | Vercel → Instant Rollback. On Hobby this goes to the immediately previous production deployment, whose build carries its own Discover mode. Vercel then stops promoting new pushes until you promote one again ([Vercel: Instant Rollback](https://vercel.com/docs/instant-rollback)) |
| The code | A pull request reverting the merge commit (`git revert -m 1 <merge sha>`) |
| The database | Leave the migration in place: unused, it is harmless. Only if it must go: download every release and revision, take a dump (step 1), then run `supabase/rollback/discover_release_studio_down.sql`. It is one transaction: it deletes Release Studio's tables and functions and restores Popup Studio's permission matrix exactly. Then the preflight passes again |

Never undo the migration by re-running Data Guardian's
`platform_role_permissions`. That would remove Popup Studio's permissions
(D-11).

## 20. Recovery

| Lost | Recover with |
| --- | --- |
| Release Studio's tables | Apply the migration again, then **Import a manifest** from the downloaded revision. Submit, preview, publish. Students' progress is in their own records and matches by the release's id ([FINAL_BACKUP_COMPATIBILITY.md](FINAL_BACKUP_COMPATIBILITY.md)) |
| A student's progress | Restored with their snapshot by Data Guardian or Restore from file. If it can't be, they are invited once more; nothing else is affected |
| The announcement | Publication → **Create the announcement** again |
| The whole project | Restore the step 1 dump with `psql` ([Supabase's guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)). Then Data Guardian for students' data, then the downloaded revisions |

Content from Supabase and Vercel documentation was rephrased for compliance
with licensing restrictions.
