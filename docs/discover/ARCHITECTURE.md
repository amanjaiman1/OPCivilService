# Project DISCOVER: architecture

Phase 01 builds the foundation for **Discover: What's New in DoOrDie**: a verified record of what changed from PR #86 to PR #111, a validated release format, and the rules that decide what any viewer may be shown or allowed to try. It adds no page, route, menu entry or dock change, so nothing changes for students. This report covers what the investigation found in the existing code, the decisions taken, and the alternatives rejected.

The code is in `src/lib/discover/`, the tooling in `scripts/discover/` and the tests in `tests/discover-*.test.ts`.

## 1. What already exists, and what Discover reuses

### Application

| Area | Where | What Discover takes from it |
| --- | --- | --- |
| Routes and layouts | `src/app/(marketing)` (public, statically rendered), `src/app/(product)/(app)` (student app), `(product)/(admin)` (Admin Center), `(product)/(auth)` | Phase 02 adds `/discover` under `(app)` and `/whats-new` under `(marketing)`; `integration.ts` fixes their URL shapes |
| Account modes | `lib/account/session.ts`: `cloud`, `local`, `demo` | Availability and progress take the mode as given; the demo never persists |
| Account-scoped storage | `lib/account/scope.ts`: one key per account, writes off during a switch | Progress lives inside the account's own profile; Discover itself never touches storage |
| Sync | `lib/sync/*`: whole-snapshot saves (`chronicle_save`), three-way merge (`lib/sync/merge.ts`) | Progress rides the existing sync; its merge rule mirrors walkthrough records |
| Product feature access | `lib/features.ts`: one provider, every feature for every account today | Every `feature` requirement asks the provider; a withheld feature is never offered |
| Runtime controls | `lib/runtime-features.ts`, `components/features/runtime-features.tsx` (PR #107): `focus_enabled`, `echo_audience`, `echo_typed`, `echo_voice`, `echo_execution`, answered by `platform_my_features()` and refreshed on the `features` live area | Echo and Focus requirements read the same answer, fail closed while it's unknown |
| Build switches | `components/echo/availability.ts` (`NEXT_PUBLIC_ECHO_MODE`, `NEXT_PUBLIC_ECHO_VOICE`), `lib/focus/availability.ts` (`NEXT_PUBLIC_FOCUS_MODE`) | Passed in by the caller; never re-derived |
| Admin roles | `lib/platform/roles.ts` and `platform_role_permissions` in SQL, compared by `tests/platform-permissions-sql.test.ts` | Release Studio's permissions are defined in `studio.ts` and added to both in Phase 03 |
| Admin API | `app/api/admin/[...path]` → `lib/platform/server/admin-api.ts`: every route names its permission; mutations same-origin and rate-limited; `platform_admin_*` functions re-check and audit | Release Studio adds routes there; `studio.ts` decides each request first |
| Platform settings | `platform_settings` (key, jsonb), validated by `lib/platform/validate.ts` `SETTINGS` | The publication record becomes one setting (`discover_publication`) in Phase 03 |
| Audit log | `platform_admin_audit_log`, action names `^[a-z_]+\.[a-z_]+$`, append-only | `discover.publish`, `discover.archive`, `discover.withdraw`, `discover.link_popup` |
| Live updates | `lib/platform/live.ts`, `live-updates.ts`: areas such as `features`, `settings`, `popups` | Publication changes broadcast on an existing area; no polling |
| Overlay coordination | `components/ui/modal.tsx` (`hasOpenOverlay`, `subscribeOverlays`), `components/platform/interruptions.ts` | Part of the announcement holds |
| Navigation lifecycle | `components/layout/route-transition.tsx` (FLUID) | Discover routes are ordinary pages, so they get it for free |
| Offline | `public/sw.js` (cache `v18`) | Phase 02 decides whether `/discover` is cached for offline use |

### Experience systems

| System | Relevant to Discover |
| --- | --- |
| ECHO (`lib/echo`, `components/echo`) | Echo's engine may be imported only by Echo's own components (`tests/echo-isolation.test.ts`). Its demo host (`components/echo/demo-host.ts`) already runs on the sample account in memory. Discover's Echo demonstration must go through that host, so it is a contract entry in Phase 01 |
| FOCUS (`lib/focus`) | `engine.ts` is pure and takes the time as an argument, so Discover runs it on a virtual clock (`demos/focus.ts`). The controller, which stores and syncs real sessions, is never reached |
| INTENT (`lib/intent`) | `recognizeIntent` is pure and bounded to 200 characters. Discover's goal and habit demonstrations use the real recogniser on made-up subjects |
| FLOW, SOLACE, FLUID, CROWN | Screens to demonstrate; their walkthroughs (v2) are reusable as they are |
| Walkthroughs (`lib/walkthroughs`, `components/walkthrough/player`) | The precedent for isolation (a sandbox with no path to the store) and for progress (`profile.walkthroughs`, written only on state changes, merged by `lib/sync/merge.ts`) |
| Popup Studio (`lib/popups`) | `delivery.ts` `holdReason` is the safe-moment rule; Discover's announcement adds holds on top and is delivered as a campaign |
| Announcements, Help & feedback, Settings, Home | Entry points only (`integration.ts`); none changes in Phase 01 |
| Demo (`lib/demo/mode.ts`) | No account active, nothing stored, server calls refused. Discover progress in the demo stays in memory |
| Themes (`lib/theme.ts`) | Tokens are on `[data-surface]` without `:root`, so a preview is an attribute on one element; `applyThemeMode` is never called |

### Data protection

| Area | Finding |
| --- | --- |
| Backups | Data Guardian backs up `chronicle_state` (the snapshots) only (`docs/BACKUP_COVERAGE_MATRIX.md`). `platform_settings` isn't backed up |
| Privacy boundaries | The diary is read by nothing but the diary; Echo refuses extra fields such as the words said, and diary fingerprints are `unread` |
| Tag Manager | Only on public pages after consent; `lib/analytics-isolation.ts` lists every private route, and a test requires every app folder to be on that list |

## 2. Decisions

### 2.1 Content is a static, code-controlled catalog

A release is TypeScript data (`releases/the-next-chapter.ts`), validated in tests and by `npm run discover:validate`, reviewed in a pull request and versioned with the app. Each feature's words live once, in `inventory.ts`; a release only arranges inventory ids into chapters.

**Rejected: a database-backed content editor.** It would need its own tables, row-level security, sanitising, backups (Data Guardian doesn't cover new tables), and an egress cost on every read, plus a second content system next to Popup Studio. Release content changes rarely and benefits from code review and the CI checks. The trade-off is that editing a sentence needs a pull request. The owner can still preview and publish without a developer (Phase 03).

### 2.2 Publication is one small runtime record

Whether a release is live is a separate record (`studio.ts` `PublicationRecord`: release, revision, fingerprint, state, time, announce, campaign). Phase 03 stores it as the platform setting `discover_publication`, which the Admin API already validates, audits and broadcasts. Publishing must name the catalog's exact fingerprint, so what was previewed is what goes live. Students read it through `platform_my_features()` (one small field on a call already made), and the public page reads it on the server.

### 2.3 Published revisions are frozen

The fingerprint covers the release as students read it: the manifest plus the inventory words and release notes it shows (`catalog.ts` `resolveRelease`). `PUBLISHED_FINGERPRINTS` records each published revision. Changing any of those words without a new revision fails validation, and a draft can't reuse a published revision number.

### 2.4 Availability is resolved, never assumed

`availability.ts` turns a requirement (`feature`, `background`, `public`, `echo`, `focus`, `permission`, `unreleased`, `archived`) and a context (viewer, mode, access provider, runtime controls, build switches, device, permissions) into one of nine states. The Echo and Focus rules are the providers' own formulas, and a test compares them over every combination (360 for Echo, 72 for Focus). Unknown requirements, a runtime answer not yet in, and a missing permission list are never "available". No new authorization system is introduced: the resolver only reads existing answers, and the server still enforces what it enforces.

### 2.5 Demonstrations are registered, pure and isolated

`demonstrations.ts` is an allowlist: a manifest names an id, never a module. Engine-ready demonstrations run pure engines (INTENT, Focus, themes, loaders) through `demo-runtime.ts`: synthetic fixtures, a virtual clock, deep-frozen state, reset, dispose, and self-disposal when the account changes. Isolation is proven twice: by reading the import graph (nothing under `src/lib/discover` reaches the store, sync, Supabase, account storage, Echo's engine, React or Next) and by running every engine-ready script with every browser door trapped.

### 2.6 Progress is a profile field, like walkthrough progress

`progress.ts` keeps one record per release: revision, started or completed, finished chapter ids, resume point, highest announcement seen. Phase 02 stores it in `profile.discover`, exactly as `profile.walkthroughs` is stored.

- **No new table and no new request**: the record rides the existing sync.
- **Account isolation**: each account's profile is its own storage key and cloud row.
- **Backups**: it is inside the snapshot, so Data Guardian and Restore from file carry it.
- **Older devices**: they keep profile fields they don't know.

The demo and the public page keep progress in memory.

**Rejected:**
- **Device-local storage**: a release finished on the phone would be announced again on the laptop.
- **A new table**: rows per student, its own RLS, not backed up, and a request per change.

### 2.7 Announcements go through Popup Studio

`eligibility.ts` adds the holds a release announcement needs to Popup Studio's `holdReason`:
- a Focus session (even minimised);
- Echo open or listening;
- unsaved work;
- a pending upload;
- an account transition;
- a popup already showing.

It also decides whether to announce at all:
- only the latest major release;
- never in the demo or during setup;
- a quiet card instead of a popup for students who joined after publication;
- never again after dismissal or completion, unless the owner raises `announceRevision`.

Manual entry points are never held.

**Rejected:** Discover's own scheduler, which would compete with Popup Studio's one-popup-per-opening rule.

## 3. What Phase 01 deliberately doesn't do

- No route, page, component, menu entry, dock change or Home change. A test asserts this.
- No change to an existing source file except `package.json`, which gains two scripts (`discover:validate`, `discover:intel`).
- No migration, no SQL, no new dependency, no new environment variable, no network call.
- No permission added to `roles.ts`. The TS and SQL tables are compared by a test, so the two must change together in Phase 03.
- Nothing published: `latestRelease()` is `null`, so every entry point shows nothing.

## 4. Module map

| File | Role |
| --- | --- |
| `schema.ts` | Types and constants: release, chapter, action, inventory entry, release note, ledger record |
| `boundary.ts` | The first release's exact range |
| `inventory.ts` | 59 entries: 55 live and 4 superseded |
| `release-notes.ts` | 39 smaller fixes and engineering notes, 20 of them shown to students |
| `pr-ledger.ts` | 26 audited pull requests, dispositions, coverage |
| `releases/the-next-chapter.ts` | The initial manifest (draft, revision 1, 7 chapters) |
| `validate.ts` | The trust-boundary validator; inventory validator; claim checks |
| `fingerprint.ts` | Canonical JSON and the content fingerprint |
| `catalog.ts` | The catalog, resolution, history, latest, catalog validation |
| `destinations.ts` | The allowlist of places an action may open |
| `availability.ts` | The availability resolver and plain-language states |
| `demonstrations.ts` | The demonstration registry and its shared isolation |
| `demo-runtime.ts`, `demos/*` | Sessions, the virtual clock, and five pure engines |
| `progress.ts` | Records, transitions, merge, and the per-account store |
| `eligibility.ts` | Announcement holds and policy |
| `studio.ts` | Release Studio permissions, publication record, request planning, aggregate display |
| `integration.ts` | Entry points, surfaces, routes, the public projection |
| `presentation.ts` | The Phase 02 presentation contract |

## 5. Phase 02: the workspace

Phase 02 added the experience the foundation was built for, without changing the decisions above:

| Layer | Modules | Runs |
| --- | --- | --- |
| Route | `src/app/(product)/(app)/discover/[[...path]]/page.tsx` | on the server, at build time: every address of every release, nothing else (`dynamicParams = false`), and none unless `NEXT_PUBLIC_DISCOVER_MODE` is `preview` |
| Page model | `lib/discover/view.ts` | on the server: validates the catalog, then builds one page's words (`DiscoverView`) |
| Workspace | `components/discover/discover-page.tsx`, `overview.tsx`, `chapter.tsx`, `release-views.tsx`, `art.tsx`, `before-after.tsx`, `ui.tsx` | in the browser, behind the account gate |
| The account's view | `components/discover/use-discover.ts` | availability, progress (`profile.discover`) and "Use it yourself" |
| Samples | `components/discover/demo-stage.tsx`, `components/discover/demos/*` | loaded with `import()` on "Try it" |
| Echo's sample | `components/echo/sample-host.ts`, `components/echo/echo-sample.tsx` | Echo's own workspace and engine over a copy of the sample account |

The rest of the app changed in four small places: the profile has a `discover` field (merged like walkthrough records), the Echo provider reports what the build offers (`useEchoOffer`), a page can name its tab through the shell (`usePageTitle`), and `/discover` is a private segment for analytics and the SEO audit. The design is `DESIGN_SYSTEM.md`, the journey `EXPERIENCE_MAP.md`, the samples `DEMONSTRATION_IMPLEMENTATION.md`.

