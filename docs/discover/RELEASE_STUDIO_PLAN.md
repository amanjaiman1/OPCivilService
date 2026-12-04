# Release Studio plan (Phase 03)

Release Studio will be the Admin Center's place to preview, publish, revise, archive and announce Discover releases. Phase 01 fixes its domain rules in `src/lib/discover/studio.ts`, so the interface and the database can only implement them. This document is the plan for building it.

## The architecture chosen

**Content in code, publication in one small record.**

| | Static catalog + publication record (chosen) | Database-backed content editor (rejected) |
| --- | --- | --- |
| Where the words live | `src/lib/discover/` TypeScript, reviewed in a pull request, validated in CI | New tables, edited in the Admin Center |
| Validation | The same validator for every release, in tests, in CI and at the trust boundary | Needs a second, server-side validator kept equal to the client's |
| Safety of content | No HTML, no URLs, allowlisted ids, all enforced before merge | Every saved draft is untrusted input, needing sanitising and RLS on every table |
| Backups | In git | Not covered by Data Guardian (it backs up `chronicle_state` only) |
| Cost | No reads: the catalog ships with the app's lazily loaded Discover chunk | A read per student per release, on Supabase egress |
| Immutability | A fingerprint per published revision, checked by the validator | Needs versioned rows and triggers |
| Editing a sentence | A pull request (minutes, previewed on Vercel) | Immediate, without review |
| Publishing | The owner, in Release Studio, with no deployment | Same |

The trade-off is that changing words needs a pull request. Release content changes rarely and benefits from review, and the owner still previews and publishes without a developer. It also avoids a second general-purpose content system beside Popup Studio.

## The publication record

`PublicationRecord` holds the release id, revision, fingerprint, state (`published`, `archived` or `withdrawn`), publication time, whether to announce, and the Popup Studio campaign id. `parsePublicationRecord()` reads it strictly: unknown keys, a malformed fingerprint, a bad campaign id or a non-boolean `announce` all mean "no publication".

Phase 03 stores it as one Platform setting:
- **Key:** `discover_publication`, in `platform_settings`.
- **Validation:** a new `SETTINGS` entry in `lib/platform/validate.ts`, of a new kind that runs `parsePublicationRecord`.
- **Write path:** the existing `platform_admin_update_settings`, which checks the role again and audits in the same transaction.
- **Broadcast:** the change goes out on the existing `settings` live area, plus `features` (see below).

That keeps one record per deployment, needs no new table, and reuses the existing audit and live updates.

**How students read it:** `platform_my_features()` gains one field, `discover: { releaseId, revision, fingerprint, announce } | null`. It is public-safe and costs about 80 bytes on a call the app already makes once per opening and after live changes. `parseFeatures` ignores unknown keys, so older clients are unaffected. The Discover provider shows a release only when this record names a catalog release, and the revision and fingerprint match what this app version ships. A mismatch means the app is older or newer than the publication, so it shows the newest published release it has, or nothing.

**How the public page reads it:** `/whats-new` reads it on the server (as `lib/platform/public-content.ts` reads the changelog), so the page stays static and edge-cached, revalidated when it changes. The demo has no server answer. Phase 02 decides between the build's own record and a cached public read; the build's own record is recommended.

## Permissions

`RELEASE_PERMISSIONS`:
- **`releases.manage`**: preview drafts, review availability declarations, link the announcement campaign, read aggregate progress.
- **`releases.publish`**: publish, archive, withdraw.

`PROPOSED_ROLE_GRANTS`: Super Admin both; Admin `releases.manage`; Moderator neither.

The Phase 03 migration redefines `platform_role_permissions` with the two permissions, as the Popup Studio migration did. In the same pull request, `roles.ts` `PERMISSIONS` and `MATRIX` gain them. `tests/platform-permissions-sql.test.ts` and the admin suite compare the two. Until both exist, `canPublishReleases` is false for every role, which is tested.

Ordinary students hold no Admin Center permission. A Super Admin account opens the Admin Center rather than the app. The demo can never publish: `planStudioRequest` refuses demo mode before anything else.

## Requests

`planStudioRequest(request, context)` decides each request before anything is written.

| Request | Needs | Refused when |
| --- | --- | --- |
| `publish` (release, revision, fingerprint, announce) | `releases.publish` | Demo mode, no actor, release not in this app version's catalog, the release doesn't validate, the revision isn't the catalog's, the fingerprint isn't the previewed one ("changed since it was previewed"), a later revision already published, or the same revision already published |
| `archive` / `withdraw` | `releases.publish` | It isn't the published release |
| `link-popup` (campaign id) | `releases.manage` | Not a UUID, or the release isn't published |

Each plan returns the record to write and an audit entry: `discover.publish`, `discover.archive`, `discover.withdraw` or `discover.link_popup`. These fit the audit log's `^[a-z_]+\.[a-z_]+$` check, and their metadata holds revision, fingerprint and campaign only. Nothing publishes on its own: there is no scheduled or automatic publication, and every publication names an administrator.

## Admin API routes (Phase 03)

Added to `ADMIN_ROUTES` in `lib/platform/server/admin-api.ts`, so each one names its permission, is same-origin, is rate-limited, and runs through `platform_admin_*` functions that check the role again:

| Method and path | Permission | Does |
| --- | --- | --- |
| `GET releases` | `releases.manage` | The catalog as this deployment ships it: each release's id, revision, status, fingerprint and validation issues; plus the current publication record |
| `GET releases/:id/preview` | `releases.manage` | The resolved release for the preview, with availability shown for a chosen viewer (student, demo, public, Echo on or off) |
| `POST releases/:id/publish` | `releases.publish` | `planStudioRequest(publish)`, then the setting write |
| `POST releases/:id/archive`, `…/withdraw` | `releases.publish` | The same, for archive or withdraw |
| `POST releases/:id/announcement` | `releases.manage` | Links a Popup Studio campaign id |
| `GET releases/:id/progress` | `releases.manage` | Aggregate counts (below) |

## The interface

A new Admin Center section (Publishing → Releases), built with the existing admin patterns and loaders:

- **Catalog list:** status, revision, validation, and whether published.
- **Preview:** the real Discover workspace in an isolated preview frame, like Popup Studio's `/popup-preview`, at phone, tablet and desktop widths, in every theme and with reduced motion, as student, demo or public viewer. Availability declarations are shown beside each feature.
- **Publish:** shows the fingerprint, the announcement choice and the campaign link, and needs typed confirmation of the release id.
- **History:** published, archived and withdrawn records, from the audit log.

Release Studio isn't a second Popup Studio. The announcement is an ordinary Popup Studio campaign (feature reveal template), built and scheduled there. Release Studio only links it to the release and opens Popup Studio to edit it.

**Importing a reviewed manifest:** with the content in code, "import" means a pull request that adds `releases/<id>.ts`, prepared with `npm run discover:intel` and validated with `npm run discover:validate`. Release Studio lists what the deployment ships. A JSON import into the database is deliberately not offered.

## Aggregate discovery progress

The counts are started, completed and announcement dismissed, per release and revision, read on demand by an admin-only SQL function over `chronicle_state`'s `profile.discover`. That's one scan when asked, cached for the session, with no per-student rows and no event log. Popup Studio's own receipts already count the announcement's reach. `presentAggregate()` shows any count under 5 as "fewer than 5", so no figure can single anyone out.

## Phase 03 migration, outlined

The migration is additive and follows the repository's conventions. Its timestamp must come after `20261227120000`; for example `20261228120000_discover_release_studio.sql`. It would:

1. Redefine `platform_role_permissions` with `releases.manage` and `releases.publish`, granted as above.
2. Add `discover_publication` to the settings `platform_admin_update_settings` accepts, validated in SQL by shape: release id pattern, revision ≥ 1, 16-hex fingerprint, state, timestamp, boolean, optional UUID.
3. Extend `platform_my_features()` with the `discover` field.
4. Add `platform_admin_discover_progress(p_actor, p_release)` (service role only, checks `releases.manage`, returns counts only).
5. Add tests in `supabase/tests/discover_release.sql`: permissions per role, refusal for students and anon, no student-visible field beyond the public-safe record, and counts only.

Nothing in Phase 01 runs SQL. No migration exists yet.
