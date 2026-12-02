# Popup Studio: final report

## What it is

A module of the Admin Center (Publishing → Popup Studio, `/admin/popups`) for
designed, interactive popups in the app, next to Announcements and separate
from them. Administrators build a campaign from templates with a live preview,
choose who sees it and how often, test it on real accounts, publish or
schedule it, and read what students did. Students get at most one per opening
of the app, at a calm moment, and can always close it.

## What was built

| Part | Where | Notes |
| --- | --- | --- |
| Database | `supabase/migrations/20261226120000_popup_studio.sql` | 9 tables, 52 new functions and the redefined `platform_role_permissions`, eligibility worked out when asked, claims under a per-account lock, caps and gaps, retention, live updates. Additive. |
| Permissions | `src/lib/platform/roles.ts`, SQL `platform_role_permissions` | Five new permissions; Moderators get none |
| Shared rules | `src/lib/popups/` | Definition schema, actions, links, text, YouTube, delivery, templates, analytics, client API. No DOM or React, for the native app too |
| Admin API | `src/lib/popups/server/admin-routes.ts` | 20 routes, each with its permission |
| Admin Center | `src/app/(product)/(admin)/admin/popups/**`, `src/components/admin/popups/` | List, editor, results, templates, test list, emergency controls |
| Preview | `src/app/popup-preview/` | The real dialog in a sized frame |
| Student side | `src/components/popups/` | Host, renderer, blocks, YouTube player; mounted in the app shell |
| Security headers | `next.config.mjs` | YouTube's privacy-enhanced embed and API only |
| Docs | `docs/popup-studio/` | This folder |
| Tests | see [TESTING_REPORT.md](TESTING_REPORT.md) | Unit, database and browser |

Not changed: Announcements, the dock and its radial wheel (its 15 browser
scenarios pass unchanged), Data Guardian, and the native app's branch.

## Resource use

- Nothing is written per student at publishing. A student's app makes one
  list request per opening (and on a live update), and a claim, a
  confirmation and the student's acts only when something is shown.
- Live updates carry no content; busy areas reload at most every 4 seconds.
- Images are at most 2 MB (photos are usually far smaller after resizing).
  Videos stream from YouTube, never from Supabase.
- Old per-student rows are compacted after 180 days.

## Known limitations

- Real YouTube playback isn't verified from the sandbox.
- Audiences by platform rely on what the app says it is; Android and iPhone
  reach nobody until the native app reports them.
- "Regular" and "returning" audiences need a second recorded visit, so accounts
  with one visit on record are in neither.
- Images are public to anyone with the address.
- Super Admin accounts can't receive tests: the app sends them to the Admin
  Center.
- Results count each account once per version, not once overall.

## Owner actions

1. Back up, then run `20261226120000_popup_studio.sql` in the Supabase SQL
   Editor and check it ([DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)).
2. Deploy. Confirm `SUPABASE_SERVICE_ROLE_KEY` is set (image uploads).
3. Add a test account to the test list, send it a test, and play a public
   YouTube video in it on a phone and a computer.
4. Read [ROLLBACK_PLAN.md](ROLLBACK_PLAN.md): the global pause stops
   everything at once without a deploy.
