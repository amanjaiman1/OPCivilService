# Ecosystem integration (Phase 03)

Where a published release appears, and how each place reads it.

| Place | What it shows | Words |
| --- | --- | --- |
| Home (dashboard) card | The latest release this viewer may open | "WHAT'S NEW", "A new chapter begins." (major releases), then **Explore what's new**, **Continue exploring** (opens where the student left off) or, once explored, a quieter **Revisit the update** |
| Help & feedback (and the demo's help) | One row at the top | "What's new in DoOrDie" / "Explore the latest improvements and discover new ways to prepare.", with "New" while the release is new to this viewer |
| Settings | **Product updates**, with a jump link | The latest release (date, status, action, release notes), then earlier ones |
| Popup (Popup Studio) | The announcement, once | "THE NEXT CHAPTER", "A lot has changed.", "Discover the improvements we have been building around your preparation."; **Explore what's new** and **Maybe later** |
| `/discover` | The workspace (Phase 02) | Published revisions only, where Discover is live |
| `/whats-new` | The public page | Public-safe features and public links only |

The dock and the command wheel are unchanged. No menu entry was added.

## How entry points get the releases

The app's layout (`src/app/(product)/(app)/layout.tsx`) reads the summary once
on the server (`loadDiscoverSummary`) and hands it to every page through
`DiscoverSummaryProvider`: no request of its own, nothing appearing late. The
summary is a few small briefs (about 1 KB each). Where Discover is off the
summary is `null` and nothing draws.

The entry components are reached only through
`src/components/discover/entry/gate.ts`. Each export there is chosen by the
build switch written out on its own line with `require` in the branch that
runs, so webpack drops the other branch while it reads the file: a production
build carries none of their code.

## Updates without a new build

Publishing, rolling back, archiving and linking an announcement clear the
`platform-discover` cache tag (`ctx.deps.revalidate`). Every open app hears
the database's `discover` live event and reloads the layout's answer 1.5 s
later and again at 8 s (the cache is cleared a moment after the event). The
e2e run shows a student's open dashboard gaining the card without a reload.

The cache otherwise lasts a day (`DISCOVER_REVALIDATE_SECONDS`): the day is
only a safety net, kept long because every app page carries the summary.

## The announcement

Release Studio never sends anything. **Create the announcement** makes a
Popup Studio **draft** from the `discover_release` template
(`RELEASE_ANNOUNCEMENT_TEMPLATE`, not in the template picker), linked to the
release (`platform_admin_discover_link_popup` → `platform_admin_popup_save`).
It is reviewed and published in Popup Studio like any campaign: mode once,
at the next opening, "Maybe later" snoozes 24 hours.

The popup host adds the rules Popup Studio can't know (`campaignDecision`):
only the latest release's campaign; never to a student who explored or
dismissed it at the current announcement revision; never to one who
finished setup after the release was published (Home's card is enough);
never during setup, in the demo, in the owner's preview, or for an archived
release. Before showing it, the device takes the account's latest progress
once per opening (`syncAndWait`), so a student who explored it on another
device isn't asked again. It also waits for unsaved work, diary writing and
uploads (`src/lib/work-in-progress.ts`); other campaigns keep their own rules.

## Progress

Each student's progress is in their own synced record,
`profile.discover[<release>]` (`v`, `status`, `at`, `chapters`, `resume`,
`seen`; about 150 bytes), merged across devices by `lib/sync/merge.ts`. The
demo keeps it in memory only.

## Release Studio figures

Counted on request from `chronicle_state` (`platform_admin_discover_insights`):
opened, explored all, still exploring, dismissed, and per chapter. Staff
accounts aren't counted; any figure under 5 is shown as "fewer than 5"; a
count is kept 10 minutes and refreshed at most once a minute.
