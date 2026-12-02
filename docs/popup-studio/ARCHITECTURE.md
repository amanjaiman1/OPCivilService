# Popup Studio: architecture

Popup Studio lets the people who run DoOrDie show students a designed,
interactive message (text, an image or GIF, a YouTube video, a poll or a short
survey, and buttons that open parts of the app) without a code change. This
document records what the app looked like before it was built, what Popup
Studio reuses, and the decisions behind the parts that are new. It was written
from `main` at `02957cb` (2 December 2026) and updated as the build went on.

Related: [Admin guide](ADMIN_GUIDE.md) · [Campaign editor](CAMPAIGN_EDITOR.md) ·
[Delivery engine](DELIVERY_ENGINE.md) · [YouTube](YOUTUBE_INTEGRATION.md) ·
[Media and storage](MEDIA_AND_STORAGE.md) · [Database and RLS](DATABASE_AND_RLS.md) ·
[Security review](SECURITY_REVIEW.md) · [Privacy and retention](PRIVACY_AND_RETENTION.md) ·
[Analytics](ANALYTICS.md) · [Native integration](NATIVE_INTEGRATION.md) ·
[Deployment](DEPLOYMENT_GUIDE.md) · [Rollback](ROLLBACK_PLAN.md) ·
[Testing report](TESTING_REPORT.md) · [Final report](FINAL_REPORT.md).

## 1. What already existed

### Announcements

| Piece | Where | What it does |
| --- | --- | --- |
| Table | `platform_announcements`, `platform_announcement_reads` (`supabase/migrations/20261204120000_platform_admin.sql`) | One row per announcement; one row per account and announcement for read and dismissed state |
| Admin functions | `platform_admin_save_announcement`, `platform_admin_announcement_action` | Draft, publish now or at a time, unpublish, archive, restore; each audited in the same transaction |
| Student functions | `platform_my_announcements`, `platform_mark_announcement` | The newest 30 started announcements with this account's read state; the account always comes from `auth.uid()` |
| Admin page | `src/app/(product)/(admin)/admin/announcements/page.tsx` | List, editor with a write/preview switch, publish dialog |
| Student side | `src/components/platform/inbox.tsx`, `team-notices.tsx`, `src/app/(product)/(app)/announcements/page.tsx` | One call when the app opens, a banner for the newest unread one, the bell, the Announcements page |
| Scheduling | `starts_at`/`ends_at` evaluated at read time, `nextChangeAt` from the database's clock | Nothing runs at the scheduled moment; whoever asks afterwards gets the new state |

Announcements are persistent information: a banner the first time, then the
notification panel and the Announcements page. They can't carry media,
interaction or buttons, and they have no delivery rules beyond "started and not
ended".

### The Admin Center's security model

- `src/lib/platform/roles.ts` holds the permission matrix; the same matrix is
  `platform_role_permissions` in SQL (redefined by later migrations, last by
  `20261225120000_data_guardian.sql`). `tests/e2e/admin.e2e.mjs` compares the
  two for every combination of the permission switches.
- Every Admin API request goes through one dispatcher,
  `src/lib/platform/server/admin-api.ts`: the bearer token is verified by
  Supabase Auth, the role is read fresh with the service role, the route's
  permission is checked, mutations must be same-site and are rate-limited
  (120 per administrator per 10 minutes), and bodies are size-capped and parsed
  by `src/lib/platform/validate.ts`. Data Guardian adds its routes from its own
  file (`src/lib/data-guardian/admin-routes.ts`).
- Every `platform_admin_*` function is granted to the service role only, takes
  the actor's id, calls `platform_assert(actor, permission)` itself and writes
  `platform_admin_audit_log` (append-only, enforced by triggers) in the same
  transaction.
- Every platform table has RLS on, no policies, and privileges revoked from
  `anon` and `authenticated`. Students reach their own rows only through
  `security definer` functions that act on `auth.uid()`, with `search_path`
  pinned to `''`.

### Live updates

`supabase/migrations/20261213120000_live_everywhere.sql` sends a small
Realtime broadcast from database triggers: the areas that changed, never
content. Three private channels: `platform-updates` (every signed-in account),
`platform-admin-updates` (Admin Center roles) and `account:<id>` (one account).
The browser side (`src/lib/platform/live-updates.ts`) keeps one connection per
tab, only while it's on screen, and spreads reloads so open apps don't all ask
at once. `useAdmin` reloads Admin Center views by area; Refresh Data
(`src/lib/platform/admin-refresh.ts`) re-fetches every open view on request.

### Claims that survive devices and tabs

The review invitation (`platform_claim_review_invitation`,
`supabase/migrations/20261219120000_review_invitation_schedule.sql`) already
solves "show this once, on one device, at a safe moment": a random lease id per
attempt, a 45-second reservation, confirmation only when the dialog is on
screen, and release when it couldn't be shown. Its client
(`src/components/platform/review-invitation.tsx`) waits until no dialog, tour,
Daily Capture or text field is in use. Popup Studio's delivery claim follows the
same shape, with a per-account lock added because several campaigns compete.

### Overlays and dialogs

`src/components/ui/modal.tsx` keeps one stack for every modal and every layer
that registers with `useOverlayLayer` (the feature tour, the dock's wheel).
`hasOpenOverlay()` and `subscribeOverlays()` say whether something is open.
The Modal traps Tab, gives Escape to the top-most layer only, locks scrolling
by reference count and puts focus back where it was. The shell's drawer,
flyout, search and Appearance are not on that stack, so `AppShell` passes them
to `ReviewInvitation` as `blocked`; Popup Studio gets the same signal. Daily
Capture (`useCapture()`), the walkthroughs (`useWalkthrough()`) and Help &
feedback (`useHelpFeedback()`) each expose `open` and whether they're open.

### Themes

Four themes (`src/lib/theme.ts`): Lavender (default), Light, Dark and Crimson
Liquid Glass, set by `data-surface` on `<html>`, with Reduce transparency as
`data-transparency="reduced"`. The tokens are attribute selectors, so any
element can carry `data-surface` and draw its subtree in another theme; the
Appearance dialog's previews already do this. Popup Studio's preview uses it to
show a campaign in each theme inside the Admin Center.

### Content Security Policy

`next.config.mjs` builds one static policy for every page (no nonces, so pages
stay static). Before Popup Studio: `frame-src` allowed `'self'`, Supabase, Tag
Manager and DoubleClick; `script-src` allowed `'self'`, `'unsafe-inline'` and
Tag Manager; `img-src` allowed any `https:` host. The Admin Center's layout sets
`referrer: "same-origin"`, which would send no `Referer` to a third-party frame.

### Data Guardian

Data Guardian backs up `public.chronicle_state` only
([`docs/BACKUP_COVERAGE_MATRIX.md`](../BACKUP_COVERAGE_MATRIX.md)); no other
platform table is covered, and widening it needs the owner's approval. Popup
Studio's tables are listed in the matrix as not covered, with what losing each
one means. Data Guardian's behaviour is not changed.

### The native app

The Expo app lives on `feat/phase-05-native-exact-parity` (`apps/mobile`),
not on `main`. It imports shared modules from `src/lib` through `@/`, and a
guard test there refuses web-only packages (`next`, `react-dom`,
`framer-motion`, `lucide-react`), style sheets and browser globals read at load
time. Popup Studio's shared rules live in `src/lib/popups/` under the same
constraints, checked by `tests/popups-shared.test.ts` on this branch. The native
branch itself is not touched.

## 2. Decisions

### Popups are a new module beside Announcements, not a change to them

Announcements stay exactly as they are. A campaign can link to an existing
announcement or changelog entry, so a student can find the information again
after closing the popup. Popup receipts and announcement read state are
separate tables; closing or acknowledging a popup never marks an announcement
read, and opening the linked announcement does what opening Announcements
always does. See [DELIVERY_ENGINE.md](DELIVERY_ENGINE.md#linked-announcements).

### One campaign definition, many presentations

A campaign stores one structured definition (`definition` jsonb): content
fields, an ordered list of typed blocks, at most one hero media item, actions,
dismissal options and design choices. Templates are definitions too, so all
eleven built-in templates and every custom template use the same renderer,
validation and delivery. Nothing is stored as HTML; the renderer turns text
into React text nodes and only builds links from validated addresses.

### The renderer is shared by the student app and the preview

`src/components/popups/popup-card.tsx` draws a campaign. The student dialog and
the Admin Center preview both use it, so the preview can't drift from what
students see. In preview, interactions are simulated locally and nothing is
sent.

### Eligibility is evaluated when asked, never materialised

Publishing writes one row. Nothing is written per student at publication. When
an app opens it calls `platform_my_popups`, which works out from the campaign
rows, the account's own receipts and the clock which campaigns this account
may see now. A receipt row appears only when a campaign is about to be shown
(the claim), and is deleted again if the claim is released without a showing.

### A delivery is claimed, shown, then confirmed

1. `platform_popup_claim` takes a per-account transaction lock, re-checks every
   rule (global pause, state, dates, audience, mode, snooze, daily limits, the
   gap since the last popup) and reserves the campaign for 45 seconds under a
   random lease id. It returns the content only then.
2. The app opens the dialog.
3. When the dialog is on screen, `platform_popup_present` records the
   impression, but only for the lease that is still current.
4. If the dialog couldn't open (a form gained focus, the tab went to the
   background), `platform_popup_release` gives the lease back.

A device that crashes after claiming simply lets the lease expire; another
device or the next opening can claim again. Exactly-once presentation across
devices that are offline from each other is not possible; the limits are in
[DELIVERY_ENGINE.md](DELIVERY_ENGINE.md#limits).

### "Opening the app" is defined on the device

A new opening is the first time a tab shows the signed-in app for this account,
or the app coming back on screen after at least 15 minutes away. A reload,
moving between pages, a theme change or a short switch to another tab is the
same opening. Each opening shows at most one popup (a critical one may follow
later in the same opening). The server adds a per-account gap between popups
(30 minutes by default), which stops two tabs or two devices opened together
from each showing one.

### Live updates are invalidation only

Publishing, pausing, ending or the global pause sends `popups` on
`platform-updates`; an open app then asks `platform_my_popups` again. The
message names the area, never a campaign, an audience or a student. A newly
published campaign waits for the next opening unless its interrupt policy is
"next safe moment" (default for critical), in which case an app that is
already open shows it at the next safe moment, never over a form.

### Permissions

Five new permissions, in the TypeScript matrix and in `platform_role_permissions`:

| Permission | Super Admin | Admin | Moderator |
| --- | --- | --- | --- |
| `popups.manage` (drafts, templates, media, tests, test accounts) | ✓ | ✓ | |
| `popups.publish` (publish, schedule, pause, resume, end, archive, restore, redistribute, edit a live campaign) | ✓ | ✓ | |
| `popups.analytics.read` (results and responses) | ✓ | ✓ | |
| `popups.critical.publish` (publish or resume a critical campaign) | ✓ | | |
| `popups.emergency.manage` (pause every popup, delivery limits) | ✓ | | |

The dispatcher checks the route's permission; the database functions check it
again, including the extra ones (a live edit needs `popups.publish`, a critical
campaign needs `popups.critical.publish`).

### YouTube: privacy-enhanced embed, loaded only on request

No request goes to YouTube until the student presses play and agrees that the
video plays from YouTube. The player is YouTube's own embedded player from
`www.youtube-nocookie.com`; YouTube's IFrame Player API is loaded at the same
moment, only to hear when playback starts, ends or fails. The iframe carries
`referrerpolicy="strict-origin-when-cross-origin"`, so YouTube receives the
site's origin even on Admin Center pages whose documents send no referrer. The
CSP gains exactly two sources: `https://www.youtube-nocookie.com` in
`frame-src` and `https://www.youtube.com` in `script-src` (the API's loader and
the script it injects are both served from there; checked against the live
file). See [YOUTUBE_INTEGRATION.md](YOUTUBE_INTEGRATION.md).

### Media: a public bucket that only the server writes to

Images and GIFs go to a public Storage bucket, `platform-popup-media`, through
an Admin API route that checks the permission, the type, the file's first bytes
and the size, then uploads with the service role. There are no Storage policies
for browsers, so nobody can upload or delete directly. Read access is public
because published content is shown to every student and a public URL can be
cached by the browser and Supabase's CDN; draft media sits under a random,
unguessable name. Photos are re-encoded in the browser before upload, which
also drops their metadata. Directly hosted video is not supported: it would not
fit the free plan's storage and egress. See [MEDIA_AND_STORAGE.md](MEDIA_AND_STORAGE.md).

### Analytics come from receipts, not an event log

Each receipt row (one per account, campaign and delivery version) holds the
first time each interaction happened and the impression count. Unique figures
(reach, acknowledgements, clicks, video started) are counts of rows with a
timestamp; repeated requests set nothing new. There is no unbounded event
table. Test deliveries live in their own table and never touch receipts. See
[ANALYTICS.md](ANALYTICS.md).

### Popup Studio's own configuration

The global pause and the delivery limits are a one-row table,
`platform_popup_config`, rather than Platform settings: they need their own
permission (`popups.emergency.manage`), a reason in the audit log, and they
change what open apps do at once.

### Errors in a campaign never break the app

The student side is wrapped in an error boundary that renders nothing, the
definition is validated again before rendering, and anything unknown (a block,
an action, a video id) is left out rather than shown. The app works the same
with Popup Studio's functions missing (before the migration), offline, or with
the global pause on.

## 3. Files

| Area | Files |
| --- | --- |
| Database | `supabase/migrations/20261226120000_popup_studio.sql`, `supabase/tests/popup_studio.sql` |
| Shared rules (also for the native app) | `src/lib/popups/*.ts` |
| Admin API | `src/lib/popups/server/admin-routes.ts`, wired into `src/lib/platform/server/admin-api.ts` and `src/app/api/admin/[...path]/route.ts` |
| Student delivery | `src/components/popups/popup-host.tsx`, mounted in `src/components/layout/app-shell.tsx` |
| Renderer | `src/components/popups/popup-card.tsx`, `popup-blocks.tsx`, `youtube-video.tsx` |
| Admin Center | `src/app/(product)/(admin)/admin/popups/**`, `src/components/admin/popups/*` |
| Preview | `src/app/popup-preview/*` (framed by the editor) |
| Mock for local runs | `scripts/mock-supabase.mjs` serves public bucket objects |
| Security headers | `next.config.mjs` |
| Tests | `tests/popups-*.test.ts`, `tests/platform-permissions-sql.test.ts`, `tests/e2e/popups.e2e.mjs`, `supabase/tests/popup_studio.sql` |
