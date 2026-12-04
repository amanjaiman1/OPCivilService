# Phase 02 integration guide

> **Superseded** Phase 03 implemented what it asked for ([PHASE_03_REPORT.md](PHASE_03_REPORT.md)). Kept as a record.

> **Status: implemented in Phase 02** (`PHASE_02_REPORT.md`). Where the build differs from this plan, it says why there:
> - the switch is `NEXT_PUBLIC_DISCOVER_MODE` (`preview` or `off`), resolved in `next.config.mjs`, not `NEXT_PUBLIC_DISCOVER_PREVIEW`;
> - there is no provider in the app shell: the workspace builds its context with hooks (`components/discover/use-discover.ts`), and its stores live beside the page, because the app remounts a page on every navigation;
> - the route is a server page that builds each page from the catalog (`lib/discover/view.ts`), so the catalog never reaches a browser;
> - `daily-capture-connected` and `responsive-walkthrough` don't open the walkthrough player (it records the account's walkthrough progress): the first runs the walkthrough's own outcome, the second shows phone screenshots, and the player is offered under "Use it yourself";
> - Echo's sample runs on a third host over a copy of the sample account (`components/echo/sample-host.ts`), not the demo host, which reads the app's store;
> - each sample imports its own engine, not `lib/discover/demos`;
> - the entry points (§7) wait for Phase 03: nothing is published, so there is nothing to point at;
> - Home and End move between chapters in the rail only, so they still scroll the page everywhere else.

This guide is for whoever builds the immersive Discover experience. Phase 01 built and tested the parts that don't depend on how Discover looks. Use them as they are; if one has to change, change it with its tests.

Read `ARCHITECTURE.md` first. The phase-one gates in the tests (listed at the end) are meant to be updated deliberately, never deleted.

## 1. What you have

| Need | Use | Notes |
| --- | --- | --- |
| The release to show | `latestRelease()`, `findRelease(idOrSlug)`, `releaseHistory()` from `catalog.ts` | Phase 01 publishes nothing, so `latestRelease()` is `null` until Phase 03's record (or a published catalog entry) exists. Build against `THE_NEXT_CHAPTER` behind the dev flag below |
| The words, resolved | `resolveRelease(release)` → `ResolvedRelease` with chapters (features carry `name`, `summary`, `detail`, `problem`, `benefit`, `limitations`, `availability`, `destination`, `demonstration`, `walkthrough`, `visual`) and `allChanges` | Render as text nodes only, never as HTML |
| What a viewer can use | `resolveAvailability(requirement, ctx)`, `offersAction`, `isPlainlyAvailable`, `describeAvailability` from `availability.ts`; `actionAvailability(action, ctx)` from `integration.ts` | Section 3 shows how to build `ctx` |
| Where a button goes | `DESTINATIONS` (`destinations.ts`) for pages; `SURFACE_REQUIREMENTS` (`integration.ts`) for `capture`, `focus`, `echo`, `help`, `appearance`; walkthroughs by id | Never build an href from manifest text |
| Demonstrations | `DEMONSTRATIONS`, `demonstration(id)`, `demonstrationRunnable(def, { echoDemoHost })` from `demonstrations.ts`; `startDemonstration(id, { owner })` from `demos/index.ts` (load it with `import()`) | Five are engine-ready; six are contracts for you to implement (section 6) |
| Progress | `createProgressStore`, `nextDiscoverRecord`, `discoverStatus`, `resumeChapter`, `parseDiscoverRecords`, `mergeDiscoverRecords` from `progress.ts` | Wire it to the profile (section 4) |
| When to announce | `discoverHold(signals, now)`, `announcementDecision(input)` from `eligibility.ts` | Section 5 |
| Routes | `discoverHref(route)`, `parseDiscoverPath(path)` from `integration.ts` | `/discover`, `/discover/<release>`, `/discover/<release>/<chapter>`, `/discover/<release>/all-changes`, `/whats-new[/<release>]` |
| The public page | `publicReleaseView(resolved)` from `integration.ts` | Public-safe features, public links, no demonstrations |
| Design limits | `presentation.ts`: `DISCOVER_THEMES`, `STORY_STEPS`, `MOTION`, `REDUCED_MOTION`, `LAYOUT_RULES`, `DISCOVER_WIDTHS`, `MIN_TOUCH_TARGET_PX`, `KEYS`, `ART_IS_DRAWN` | The visual specification is Phase 02's; these are the rules it works within |

## 2. Order of work

1. A `components/discover/discover-provider.tsx` that builds the availability context, the progress store and the current release, keyed by account the way `RuntimeFeaturesProvider` is. Mount it in the app shell, beside the other providers. It must import only the small modules (`availability`, `progress`, `integration`), never the catalog.
2. Progress wiring (section 4).
3. The workspace route `src/app/(product)/(app)/discover/[[...path]]/page.tsx`, a client page that lazy-loads `components/discover/workspace.tsx`, which imports the catalog.
4. Chapters, features, availability labels and All changes.
5. Demonstrations: the five engine-ready ones first, then the replicas and the two walkthrough entries, then Echo's.
6. Entry points (section 7).
7. `/whats-new` (section 8).
8. The completion experience and release history.

Keep Discover hidden in production until Phase 03 publishes:
- Show it only when `latestRelease()` or the Phase 03 record names a release.
- For development, use `NEXT_PUBLIC_DISCOVER_PREVIEW=on`. It is read only in non-production builds and fails closed when unknown, like the Echo and Focus switches. Document it in `.env.example`.

## 3. The availability context

```tsx
import { echoAvailable, echoRuntimeBase, echoVoiceOffered } from "@/components/echo/availability";
import { useAccount } from "@/components/account/account-session";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useRuntimeFeatures } from "@/components/features/runtime-features";
import { focusAvailable } from "@/lib/focus/availability";
import { permissionsFor } from "@/lib/platform/roles";
import type { AvailabilityContext } from "@/lib/discover/availability";

const { accountId, mode } = useAccount();
const access = useFeatureAccess();
const runtime = useRuntimeFeatures();
const ctx: AvailabilityContext = {
  viewer: mode === "demo" ? "demo" : "student",
  mode,
  accountId,
  access,
  runtime: { features: runtime.features, known: runtime.known, server: runtime.server },
  build: {
    echoWorkspace: echoAvailable(mode),
    echoForAccounts: echoAvailable("cloud"),
    echoVoice: echoVoiceOffered() && echoRuntimeBase() !== "",
    focus: focusAvailable(mode),
    focusForAccounts: focusAvailable("cloud"),
  },
  // "supported" or "unsupported" only from Echo's own capability report, once Echo has looked. Never probe from Discover.
  device: { echoVoice: "unknown" },
  // From platform_my_role (lib/platform/my-role.ts). permissionsFor without the widening switches gives fewer
  // permissions, never more: the safe direction for a display decision.
  permissions: role ? permissionsFor(role) : null,
};
```

On the public page, use `closedContext("public")` with `build.echoForAccounts` and `build.focusForAccounts` set from the same functions. Leave everything else closed.

`tests/discover-availability.test.ts` compares the resolver with the Echo and Focus providers' formulas over every combination. **If either provider's rule changes, update `availability.ts` and that test in the same pull request.**

## 4. Progress: wiring `profile.discover`

Phase 01 doesn't touch the profile. Phase 02 needs three small changes, mirroring `profile.walkthroughs`:

1. **`lib/types.ts`.** Add `discover?: DiscoverRecords` to `Profile`, with a comment like the walkthroughs one: "written only when it changes; synced; merged by `lib/sync/merge.ts`". Import the type from `lib/discover/progress` as a type-only import.
2. **`lib/sync/merge.ts`.** Add `discoverRecordOf(path, a, b)` beside `walkthroughRecordOf`, for `^profile\.discover\.[^.[\]]+$`, implementing `mergeDiscoverRecords`'s rule:
   - the newer `v`;
   - the union of chapters (sorted);
   - completed if either side is completed at that `v`;
   - the later `resume`;
   - the higher `seen`.

   `merge.ts` takes no imports, so write the rule inline, as the walkthrough rule is. Add a test that the inline rule and `mergeDiscoverRecords` agree on generated pairs.
3. **The port.** In the provider:
   ```ts
   createProgressStore({
     mode,
     accountId,
     activeAccount: getActiveAccountId,
     port: { read: () => profile.discover, write: (records) => updateProfile({ discover: records }) },
   })
   ```
   `getActiveAccountId` comes from `lib/account/scope`; `updateProfile` from the store. In the demo, pass no port: progress stays in memory.

Write on `chapter-done`, `complete`, `dismiss-announcement`, `replay-*` and the first `open`, and never while a chapter plays. `nextDiscoverRecord` returns the same object when nothing changed, so skip the write then. A newer app's records for releases this version doesn't know are kept (`parseDiscoverRecords`).

## 5. Announcements

The announcement is a **Popup Studio campaign**, linked in Phase 03. Don't add a scheduler.

- **Before the campaign shows**, the popup host (or a Discover-aware check it calls for campaigns linked to a release) must see `discoverHold(signals, now) === null`. The signals are Popup Studio's `SafetySignals` plus:
  - `focusActive`: `useFocus().status !== null`;
  - `echoActive`: Echo open or listening;
  - `unsavedWork`: a dirty form or a diary entry in the writing view;
  - `uploadsPending`: the attachment tray's `onPendingChange`;
  - `accountTransition`: the account session's switching or signing-out state;
  - `popupShowing`.
- **Whether to announce at all:** `announcementDecision({ release, latestId, record, viewer, onboardedAt })`.
  - `"announce"` lets the campaign through.
  - `"offer"` (the student joined after publication) shows only the Home card.
  - `"none"` holds it back.
- **Dismissing** the popup calls `dismiss-announcement`; finishing the release calls `complete`. Either stops the announcement for that `announceRevision`. Help & feedback and Settings always open the release.

## 6. Demonstrations to implement

| Id | What to build | Must |
| --- | --- | --- |
| `intent-goal`, `intent-habit`, `focus-session-preview`, `appearance-preview`, `fluid-loaders` | Components over the existing engines (`startDemonstration`) | Load engines with `import("@/lib/discover/demos")`; drive Focus's `advance` only from visible frames; spread `appearance` state's `scope` on the preview element only |
| `solace-diary-writing` | A replica of the diary's writing page over synthetic state | Import no store, sync, attachment or diary-saver module |
| `personal-note-navigation`, `dock-interaction` | Replicas of the dock and wheel | Never import `bottom-nav.tsx`'s stateful parts that open real surfaces; reuse its CSS modules and glyphs |
| `daily-capture-connected`, `responsive-walkthrough` | Open the existing walkthrough player with `useWalkthrough()` | Nothing new: the player has its own sandbox |
| `echo-instruction-to-proposal` | Open Echo's demo host only | Gate with `demonstrationRunnable(def, { echoDemoHost: echoAvailable("demo") })`; elsewhere show the chapter's still explanation; never construct the account host (add a test) |

Extend `tests/discover-demonstrations.test.ts` to cover `components/discover/replicas/**`: the same forbidden-import walk, and a browser test that runs each replica with network, storage and timers watched.

Every demonstration:
- is labelled as an example;
- keeps "Use it yourself" buttons outside it;
- leaves with Escape (never the page);
- with reduced motion, shows each step's final state.

## 7. Entry points

Use `entryPointVisible(input)` for each. **Don't change the dock and don't add a menu item.**

| Entry | Where | Rule |
| --- | --- | --- |
| Home card | `app/(product)/(app)/dashboard/page.tsx` | Compact, dismissible (store the dismissal on the release record: `dismiss-announcement` does it); shown while the latest release is new or unfinished |
| Help & feedback | `components/help/help-feedback.tsx` | A permanent "What's new" row that opens `/discover` |
| Settings | `app/(product)/(app)/settings/page.tsx` | A new `SettingsSection id="whats-new"` listing `releaseHistory()`; add `settings-whats-new` to `DESTINATIONS` if a release links to it |
| Search | `components/layout/command-palette.tsx` | Optional: "What's new" opening `/discover` |
| Popup Studio | Phase 03 | The linked campaign's primary action opens `/discover/<release>` (a Popup Studio action already supports app paths) |

## 8. Routes, analytics, offline

- **Routes.** `/discover` lives under `src/app/(product)/(app)/` (private). Add `"discover"` to `PRIVATE_SEGMENTS` in `lib/analytics-isolation.ts`: `tests/analytics-isolation.test.ts` will require it, which keeps Tag Manager off the page. `/whats-new` lives under `src/app/(marketing)/` (public, consent rules apply). Statically render it from `publicReleaseView`; add it to the sitemap only once a release is published, as the changelog does.
- **History and bookmarks.** Use real URLs for chapters (`discoverHref`), with `router.push` for chapter changes, so refresh, bookmarks and the phone's back gesture work. Treat unknown paths (`parseDiscoverPath` returns null) as `notFound()`.
- **Offline.** Decide whether `/discover` joins the service worker's page cache. If its shell changes, bump `CACHE_VERSION`. The catalog is static code, so a cached chunk works offline.
- **Feature key.** If Discover should be withheld by the access provider, add `discover` to `FEATURES` (routes `["/discover"]`) in the same pull request as the route. `featureForPath` then covers it.

## 9. Tests to update deliberately

| Test | Phase 01 gate | Phase 02 change |
| --- | --- | --- |
| `discover-demonstrations.test.ts` › nothing outside lib/discover imports it | No importer at all | Allow `components/discover/**` and the Discover routes; keep every other page and component out. Keep the ordinary routes' first-load JS within budget (`FREE_TIER_AND_PERFORMANCE.md`) |
| `discover-integration.test.ts` › Phase 01 changes nothing a student can reach | No `discover` or `whats-new` route; nav and dock untouched | Keep the nav and dock assertions; replace the route assertion with one that the route renders nothing until a release is published (or the preview flag is on) |
| `discover-integration.test.ts` › nothing is published in Phase 01 | `latestRelease()` is null | Keep until Phase 03 publishes |

Add browser suites in the style of `tests/e2e/diary.e2e.mjs`:
- every chapter at the widths in `DISCOVER_WIDTHS`, in all four themes, with reduced motion and reduced transparency;
- keyboard (`KEYS`), screen-reader names and the landmark per chapter;
- no sideways scroll;
- demonstrations leave nothing in storage and make no request (watch the network);
- progress survives a reload and syncs to a second device;
- demo progress never reaches an account;
- an account switch during a demonstration disposes it.

## 10. Rules that don't change

- No external AI, no paid service, no new dependency without a reason written down, no video.
- No change to the dock, the dashboard's design or existing theme tokens; no fifth theme.
- Nothing presented as available that `resolveAvailability` doesn't say is available.
- No new tracking: no events, beacons or event logs, and no demonstration input collected.
- Words come from the inventory and pass `validate.ts`. A new or changed sentence is a pull request.
