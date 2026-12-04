# Release Studio: implementation (Phase 03)

> **Updated by Discover ONE.** The create dialog is replaced by
> `/admin/releases/new`; the editor below is now **Creative Studio**, beside
> Express Studio and a page per release; the Admin API has 20 release routes
> (package checks, the kit, the complete package, the announcement). See
> [../discover-one/README.md](../discover-one/README.md).

Release Studio is the Admin Center page where the team prepares a release of
DoOrDie as something students can explore, and publishes it on purpose. It
lives at `/admin/releases`, in the Admin Center's **Publishing** section,
beside Popup Studio and the Changelog. The journey reads
**Prepare → Design → Review → Publish → Understand**, and the page has one
primary action: **Create a release**.

Nothing here is active in production. Production builds resolve
`NEXT_PUBLIC_DISCOVER_MODE` to `off` unless it is exactly `live`
(`scripts/discover-mode.mjs`, Phase 04), and the migration has not been
applied to any project. See [OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md).

## Modes

`src/lib/discover/mode.ts`, resolved at build time by `next.config.mjs`:

| Mode | Where | What students see | Release Studio |
| --- | --- | --- | --- |
| `off` | Production unless `NEXT_PUBLIC_DISCOVER_MODE=live` is set there, or set explicitly | Nothing: `/discover`, `/whats-new`, `/admin/releases` and `/release-preview` are 404s; no entry point draws; the Admin API has no `releases` routes | No page, no menu entry |
| `preview` | Vercel Previews, local builds, development, the tests (the default outside production) | The code catalog's draft (The Next Chapter), marked **Preview**, kept out of search; the announcement never shows | Present; works once the migration is applied to that project |
| `live` | Set explicitly outside production | Only releases published in Release Studio, read from the database | Present |

## Where the code is

| Part | Files |
| --- | --- |
| Rules shared by the Studio, the API and the tests | `src/lib/discover/studio.ts` (stages, permissions, editing operations, labels), `studio-check.ts` (import, normalise, check, plan publication and rollback), `snapshot.ts` (frozen snapshots, fingerprints), `summary.ts` (what entry points read), `announcement.ts`, `public-view.ts`, `view.ts` |
| Admin API | `src/lib/release-studio/admin-routes.ts` (13 routes, each naming its permission; registered in `src/lib/platform/server/admin-api.ts` only where Discover is on) |
| Published reads | `src/lib/release-studio/published.ts` (`loadDiscoverSummary`, `loadDiscoverView`, `loadWhatsNew`) |
| Database | `supabase/migrations/20261228120000_discover_release_studio.sql`, checked by `supabase/tests/discover_release.sql` |
| Studio UI | `src/components/admin/releases/*` (overview, create dialog, editor and its six stages), `src/app/(product)/(admin)/admin/releases/` |
| Preview frame | `src/app/release-preview/` (the real workspace components, fed by `postMessage`) |
| Entry points | `src/components/discover/entry/*`, reached through `gate.ts` |
| Public page | `src/app/(marketing)/whats-new/`, `src/components/marketing/whats-new.tsx` |

## The six stages

1. **Identity**: name (team only), campaign title, subtitle, category, summary, previous release; facts from the audit (PR range, commits) read-only.
2. **Inventory**: the chapters and their improvements (lead or supporting, moved, taken out, added from the range), the smaller improvements listed under All changes (left out, or marked as replaced), what is left out by itself, and the release notes.
3. **Experience**: each chapter's title, headline and words, the gallery (order, size, removal), and the closing.
4. **Availability**: signed-in students, the demo, the public page, the announcement; a row per feature saying who can use it in this version.
5. **Preview**: every page of the release, drawn by the server from the working copy, in a frame sized to a phone, a tablet or a desktop, in any of the four themes, with Reduce transparency and reduced motion. Previewing is what lets it be published: the publication names the previewed fingerprint.
6. **Publication**: the checklist (saved, passing, previewed, in review), Submit for review, Return to draft, Publish (typing the title), the announcement, archive, delete (never-published drafts only), revisions with download and rollback, and the release's history.

Every problem the checks find belongs to exactly one stage (`stageOfIssue`),
listed at the top of that stage and counted on the rail.

## Categories

`Major release`, `Feature update`, `Experience refinement`, `Reliability update`,
`Seasonal update`. A major release is announced ("A new chapter begins." on
Home and the popup); the others are told quietly (Home's card names them).

## Saving and conflicts

A draft saves itself four seconds after typing stops, at most once every ten
seconds (`use-release-editor.ts`). Every save names the version it started
from; the database refuses a save from an older version (409), and the
editor offers **Load their version** or **Save mine over it**. Nothing is
overwritten silently. While the working copy has unsaved changes, the checks
come from `POST releases/:id/check`, a read that the change limiter doesn't
count.

## Not offered

Scheduling: a release goes live when the owner publishes it. Rich text: every
field is plain text, checked for markup, links and absolute claims.
