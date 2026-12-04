# Project GENESIS — final report

**Arrive. Understand. Act. Grow.** The authenticated Home (`/dashboard`), regenerated as three zones: Your World, Your Today and Your Growth.

- **Baseline**: `main` at `24813ef` (the merge of #114).
- **Branch**: `feat/project-genesis-living-home`.
- **Companion documents**: [UX_AUDIT.md](UX_AUDIT.md), [PRODUCT_PHILOSOPHY.md](PRODUCT_PHILOSOPHY.md), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), [NEXT_STEP_ENGINE.md](NEXT_STEP_ENGINE.md), [CAPABILITY_COVERAGE.md](CAPABILITY_COVERAGE.md), [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md).

Everything below was measured in Chromium against the local mock Supabase, on synthetic accounts and the interactive demo. No production record was used, and no student was tested: "a beginner understands what to do within five seconds" is a design target, not a measured result.

## Summary

The old Home showed 13 panels on 14–15 surfaces at one weight, with two to four accent buttons on its first screen. It gave a new account a dashboard of zeros.

GENESIS shows **three surfaces** and **one dominant action**, the next step, with its reason:

- A **new account** sees a beginning: one step, Record my first study session, and Explore DoOrDie.
- An **established account** sees today in sentences (study, revision, plan, goals, habits, health), the last fourteen days, and the Moments of Progress its records hold. Every analysis the old Home had is one press away under **More insights**, drawn by the same components and calculations as before.

The **Living Horizon**, a layered landscape drawn from each theme's own tokens, follows the local hour (dawn, morning, afternoon, evening, night) without touching the chosen theme. Its lanterns are the days of this week with study recorded, and the traveller always stands at today.

**Measured** (five-month sample account):

- Home got shorter: on a phone from 6.7 screens to 4.0, on a computer from 3.2 to 2.7.
- Figures fell from 95 to 40.
- First-load JavaScript rose by 2.5% (+8.7 kB gzipped).
- The slowed phone's main thread is blocked 191–209 ms less.
- Home appears at the same moment as before.

**Tests**: 1143/1143 unit tests, and every browser suite run passes, with one exception. The loaders suite's "a quick page change shows nothing" fails identically on `main`; it is ASCEND's documented route-stylesheet loader on Goals.

## What changed

- **Your World** (`genesis-world.tsx`): Home's title and the date, How to fill, a greeting for the time of day and its line, the ambition sentence ("Day 150 of your preparation for UPSC CSE 2027, on 23 May 2027", and the mission), the split-flap countdown (exam day and a passed date said in words), the next step, and the Living Horizon.
- **The Next Step Engine** (`lib/genesis/next-step.ts`): one deterministic step from the records and the hour.
  - From the established stage it takes the Study Coach's own suggestions.
  - At night only a calm step leads.
  - Not now: a coach suggestion is dismissed the coach's way; one of Home's own steps is put off on this device until its facts change.
  - Up to three other suggestions are a press away.
  - With nothing relevant, Home says so.
- **Your Today** (`genesis-today.tsx`): one ledger of sentences ("4 of 6 planned activities completed", "2 of 4 habits completed", "Last night's sleep is recorded."), each leading to its module. Recording opens Daily Capture in place, Focus opens Focus Mode, and habit check-ins use My Habits' own row.
- **Your Growth** (`genesis-growth.tsx`, `recent-effort.tsx`): the last 14 days of recorded study against the target; Moments of Progress, from records only, lit once when first seen; More insights, a lazily loaded chunk fetched while idle; and links to the Study Heatmap, Performance Review and Study Coach.
- **The beginner's journey**: the stage (beginning, finding direction, preparation in motion) comes from records, never age, and locks nothing. Explore DoOrDie stands in for Your Growth until there's something to grow from.
- **The Living Horizon** (`living-horizon.tsx`, `lib/genesis/journey.ts`, `living-horizon.module.css`): one SVG, no filters, colour mixed from theme tokens per phase. It rises in once per visit, changes light at a boundary, and today's lantern brightens when study is recorded. Nothing loops.
- **Home's walkthrough** (`home`, v1): Your World, Your next step, Your Today, Your Growth and Daily Capture, on the walkthrough sandbox's replica. Like Daily Capture's before it, it never opens by itself on Home, so a first visit isn't met by a tutorial and two never follow each other.
- **Time** (`use-day-phase.ts`): one shared timer for the next boundary, re-checked when the tab returns. Midnight moves the date and today's figures (`useToday`).
- **Home's look loads with the app's layout**, so returning to Home doesn't wait for a stylesheet (PERFORMANCE_REPORT.md).

## Design decisions

- **One next step, not a dashboard of cards.** The coach's suggestion was the most useful thing on the old Home and it came last. Now it leads, with the day's own facts ranked alongside it on the coach's own scale.
- **Sentences over charts.** Your Today says "7 topics due" rather than drawing them. One chart remains on Home, the last 14 days, because a fortnight's shape is easier to see than to read.
- **Relocation, not removal.** Every analysis is under More insights on the same page, unchanged. Nothing requires navigating several levels.
- **The coach only from the established stage.** On day one its "bring a subject back into the week" isn't meaningful, so a beginner gets one clear step instead.
- **Two kinds of Not now.** The coach keeps its own synced decisions. Home's own steps are put off on the device only, so Home adds no synced field and no migration.
- **Moments are lit when seen.** Acknowledging on render lit a moment behind the day's own celebration dialog; now the moment waits until it's on screen and uncovered. A backlog is acknowledged quietly.
- **Calm at night.** Recording the day ranks 90 at night, and only calm steps may lead. Study waits under Other suggestions.

## Alternatives rejected

- **Career personalisation** (IAS, IPS and IFS imagery, an aspiration question). Removed from the brief's scope before anything was built; see PRODUCT_PHILOSOPHY.md.
- **A time-based theme**, for example dark at night. Rejected: time sets the picture's light, never the app's theme.
- **Three tabs for the zones.** Rejected for one page in reading order, so nothing is hidden behind a tab.
- **A combined preparation score, or readiness from calendar time.** Rejected: there is no valid calculation behind either. The countdown's "% of preparation time passed" was removed.
- **Separate desktop and phone components.** Rejected for one DOM laid out by Home's own width (container queries).
- **The year heatmap on the first screen.** It moved to More insights. A year of zeros in the first week said nothing.
- **A WebGL or video landscape.** Rejected: one static SVG, animated with CSS only.

## Files

**New**

- `src/components/dashboard/genesis/`: `genesis-home.tsx`, `genesis-world.tsx`, `genesis-next-step.tsx`, `genesis-today.tsx`, `genesis-growth.tsx`, `recent-effort.tsx`, `genesis-insights.tsx`, `genesis-explore.tsx`, `living-horizon.tsx`, `step-action.tsx`, `use-home-model.ts`, `use-day-phase.ts`, `home-memory.ts`, `genesis.module.css`, `living-horizon.module.css`
- `src/lib/genesis/`: `next-step.ts`, `home-context.ts`, `day-atmosphere.ts`, `moments.ts`, `journey.ts`
- `tests/genesis.test.ts` (28 tests) and `tests/e2e/genesis.e2e.mjs` (36 scenarios; `npm run test:e2e:genesis`)
- `scripts/genesis/`: `accounts.ts`, `lib.mjs`, `baseline.mjs`, `evidence.mjs`, `perf.mjs`, `peek.mjs`, `walkthrough-diff.mjs`
- `docs/genesis/`: these documents, `perf/` and `evidence/`

**Changed**

- `src/app/(product)/(app)/dashboard/page.tsx`: renders `GenesisHome`.
- `src/app/(product)/(app)/layout.tsx`: imports Home's two stylesheets.
- `src/components/dashboard/widgets.tsx`: keeps `MetricGrid`, `ActivityPanel`, `FocusPanel`, `MockPanel` and `GoalsPanel` unchanged for More insights; the old Home's own panels are gone.
- `src/components/dashboard/exam-countdown.tsx`: drops the elapsed-time tooltip.
- `src/lib/walkthroughs/` (`types`, `registry`, `schema`, `definitions`, `outcomes`, `contracts`): the `home` walkthrough. `/dashboard` maps to it; Daily Capture's keeps its form and its own How to fill.
- `src/lib/account/scope.ts`: `upsc-chronicle-home` joins the keys sign-out removes.
- `package.json`: the `test:e2e:genesis` script.
- `docs/connected-ecosystem.md` and `docs/interactive-walkthroughs.md`: Home's row and its How to fill.

**Removed**: `src/components/roadmap/dashboard-card.tsx` and `src/components/habits/habits-panel.tsx`, used only by the old Home.

**Not touched**: the dock and its Crown, the sidebar, the topbar, authentication, subscriptions, the Admin Center, Data Guardian, environment variables, database policies, SEO, the theme registry and the default theme, the public homepage, the native app, and every other regenerated page.

## Capability mapping

See CAPABILITY_COVERAGE.md: every capability the old Home had, where it is now, and what checks it.

## Recommendation ordering

See NEXT_STEP_ENGINE.md: each candidate's conditions, rank, calm flag, action and fingerprint, and why the order is what it is.

## Data compatibility

- **No migration, no new synced field, no new record type.** Home writes nothing of its own.
- **Its controls write only through the owning modules**: a habit check-in (`toggleHabit`, via My Habits' `TodayRow`) and a coach suggestion dismissed (`recordCoachDecision`, the Study Coach's own decision).
- **Home's device memory** lives under `upsc-chronicle-home:<account>` in this browser only: steps put off with their fingerprints, and moments already shown. It is never synced, sign-out removes it, and the demo keeps it in memory.
- **The walkthrough changes no record.** Field by field (`scripts/genesis/walkthrough-diff.mjs`), playing it changes only its own progress record (`profile.walkthroughs.home`) and the sync bookkeeping that records that save. Ten idle seconds change nothing.
- **Account isolation** is checked in the browser: one account's Not now never reaches the next, and sign-out removes it.
- **Backups, restore and Data Guardian** are untouched: there is no new data to back up.

## Before and after

### Visual density

| State | Length (screens) | Surfaces | Accent actions | Charts (first screen) | Progress bars | Figures (first screen) | Words |
|---|---|---|---|---|---|---|---|
| New account, computer | 2.7 → **1.8** | 14 → **3** | 4 → **1** | 1 (1) → **0** | 3 → **0** | 36 (15) → **7 (7)** | 389 → **199** |
| A few days, computer | 2.4 → **1.7** | 14 → **3** | 3 → **1** | 3 (3) → **1 (0)** | 2 → **0** | 41 (17) → **17 (7)** | 362 → **175** |
| Five months, computer | 3.2 → **2.7** | 15 → **3** | 2 → **1** | 4 (3) → **1 (0)** | 11 → **4** | 95 (26) → **40 (15)** | 530 → **294** |
| New account, phone | 5.0 → **2.7** | 14 → **3** | 4 → **1** | 0 → 0 | 1 → **0** | 34 (12) → **7 (5)** | 383 → **198** |
| Five months, phone | 6.7 → **4.0** | 15 → **3** | 2 → **1** | 1 (0) → 1 (0) | 9 → **4** | 93 (15) → **40 (10)** | 531 → **293** |

The demo shows one more accent button in both versions: the demo bar's Create free account.

**Length by width** (five months), before → after:

| Width | Screens |
|---|---|
| 320 px | 7.8 → 4.9 |
| 360 px | 7.3 → 4.5 |
| 375 px | 7.3 → 4.4 |
| 390 px | 7.1 → 4.3 |
| 430 px | 6.8 → 4.2 |
| 768 px | 4.4 → 3.0 |
| 1024 px | 4.3 → 2.7 |
| 1280 px | 4.4 → 2.7 |
| 1440 px | 3.2 → 2.7 |
| 1920 px | 3.0 → 2.6 |

Visible actions are about the same in number (five months, computer: 26 before, 26 after). Before, 2–4 of them shouted. After, one does, and the others are quiet links to the owning pages.

### Interactions

| Task | Before | After |
|---|---|---|
| Record study | One press: Log today's study, 0.4 screens down | One press: Your Today's Study row, 0.78 screens down on a computer (first screen) and 0.99 on a 390×844 phone (its top at the first screen's edge, so a short scroll). It is the dominant action itself for a first entry, in the evening and at night, and when continuing today's entry. Alt+N and the dock's Log today are unchanged |
| Reach revision | One press after a scroll: Queue, 1.6 screens down | One press: the Revision row's link, 0.91 screens down on a computer and 1.18 on a phone. It is the dominant action at 0.45 / 0.6 screens whenever revision is the next step |
| Put off a suggestion | Only on the Study Coach page | Not now, beside the step |
| See every analysis | Scroll a 3.2–6.7-screen page | More insights, one press, on the same page |

## Verification

All runs below are in this sandbox, in Chromium (Playwright 1.65), against the mock Supabase.

| Command | Result |
|---|---|
| `npx tsc --noEmit` | passes |
| `npm run lint` | passes, no warnings |
| `npm run check:classes` | passes (709 files) |
| `npm test` | 1143/1143 (28 new: `tests/genesis.test.ts`) |
| `npm run build` | passes: mock environment, and Focus on |
| `npm run test:e2e:genesis` | **36/36** (new; final code) |
| `npm run test:e2e` (accounts) | 24/24 (final code) |
| `npm run test:e2e:theme` | 18/18 (final code) |
| `npm run test:e2e:dock` | 21/21 (final code) |
| `npm run test:e2e:loaders` | 22/23 (final code). "A quick page change shows nothing" fails **identically on `main` 24813ef**: the Goals route's stylesheet briefly shows a loader, ASCEND's known issue (docs/ascend/FINAL_REPORT.md) |
| `npm run test:e2e:intent` | 18/18 |
| `npm run test:e2e:diary` | 30/30 |
| `npm run test:e2e:echo` | 25/25 (Firefox and WebKit not installed, so not run) |
| `npm run test:e2e:focus` | 15/15 |
| `npm run test:e2e:goals` (ASCEND) | 34/34 |
| `npm run test:e2e:habits` (RHYTHM) | 35/35 |
| `npm run test:e2e:roadmap` (HORIZON) | 37/37 |
| `npm run test:e2e:popups` | 13/13 |
| `npm run test:e2e:home` (the public homepage) | 19/19 |

The intent, diary, echo, focus, goals, habits, roadmap, popups and home suites ran on the branch before its last two changes: the road's geometry (decorative SVG paths only) and Home's stylesheets moving into the app layout. The suites rerun after those changes were genesis, accounts, theme, dock and loaders, plus tsc, lint, the class check and the unit tests.

`npm run test:e2e:admin` and `test:e2e:creator` don't touch Home and weren't run. VITALIS (My Health) and CHRONICLE (Daily Journal) don't exist as projects or suites in the repository.

**What the GENESIS suite covers**:

- **States**: a new account, one finding direction, and an established one.
- **The time of day**: all five phases; a boundary crossed with Home open; a tab brought back hours later; midnight; the night rule.
- **The next step**: the first session recorded from Home in one press; revision, planned work, a goal at its target, an open habit; Not now of both kinds, held after a reload; Other suggestions; the quiet states in the day and at night.
- **The exam**: approaching, the day itself, a passed date, and none set.
- **Layout and input**: a long name and exam title at 320 px; phones from 320 to 768 px (overflow, first screen, WCAG 2.5.8 target spacing); desktop widths with the sidebar docked and collapsed; keyboard order and focus rings.
- **Other features**: the morning check-in, then Record sleep; Daily Capture (address unchanged, focus returns, nothing invisible left over, twice without reloading); Focus Mode; More insights.
- **Appearance**: every theme drawing its own sky; Crimson's cards with nothing grey; reduced transparency; reduced motion.
- **Accounts and storage**: isolation and sign-out; offline; the demo (nothing written to storage); the walkthrough (isolated, ends on its finale).

## Browser evidence

Made by `scripts/genesis/baseline.mjs` (on a build of `main`) and `scripts/genesis/evidence.mjs`. All of it was inspected; what it caught and fixed is listed under "Found by looking" below.

- `evidence/before/`: the old Home at both sizes in every state; Daily Capture from Home; all four themes and reduced transparency; widths from 320 to 1920 px and 844×390; the sidebar collapsed; `measurements.json`.
- `evidence/after/`, at 1440×900 and 390×844:
  - `01`–`04`: the states (new, a few days, five months, demo), with full-page views.
  - `05`: Daily Capture from Home.
  - `06`: the next step, Other suggestions, and after Not now.
  - `07`, `08`, `09`: Your Today, Your Growth, More insights.
  - `10`: the sidebar docked at 1280 and collapsed at 1440.
  - `11`: a long name on a computer and at 320 px.
  - `12-moment-*`: a Moment of Progress lighting, frame by frame, and Home after the first entry.
  - `13-walkthrough-*`: the walkthrough's steps.
  - `14`: offline.
  - `15`: the quiet states, day and night.
  - `phases/`: dawn to night, both sizes, with the hero alone.
  - `exam/`: approaching, the day, passed, missing.
  - `themes/`: four themes at both sizes, reduced transparency, and Dark at night, Crimson at dawn, Light in the evening.
  - `widths/`: 320–1920 px, 320×568 and 844×390.
  - `measurements.json`: the same counts as before, plus checks and axe results.
- `evidence/recordings/`:
  - Workflow A, first-time user, computer and phone (`workflow-a-first-time-*.webm`): Home, then the step, then the first session, then back on Home with the progress.
  - Workflow B, established user (`workflow-b-established-desktop.webm`): today's priorities, a habit, recording, and the updated Home.
  - Workflow C, the living Home (`workflow-c-living-desktop.webm`): dawn to night, then the four themes.

**Found by looking, and fixed**:

- The landscape's road sat at the picture's centre, under the words; the road, the light and the planes moved to the visible right.
- The phone strip's countdown covered the road; it moved to the strip's left.
- The road's edges folded back on its bend; it got a fold-free width, now a unit test.
- A pale wedge between the fields and the road; the fields are now drawn to the road's centre line.
- A long name pushed the next step off a 320 px screen; the greeting now has a smaller size for long names, and the line under it gives way on short screens.
- Not now and Other suggestions wrapped untidily.
- A lone half-width ledger row; study and habits now take a full row.
- "A 8-day streak"; it now reads "An 8-day streak".
- A Moment of Progress was acknowledged behind the day's celebration dialog; moments now light when seen.

## Performance

See PERFORMANCE_REPORT.md. In short:

| | Before | After |
|---|---|---|
| `/dashboard` First Load JS | 347 kB | 356 kB (+2.5%, +8.7 kB gzipped) |
| CSS with every app page | 6.1 kB gzip | 13.1 kB gzip (+7.0 kB) |
| Time to Home's heading | | the same (desktop 844 → 846 ms; mobile 4,387 → 4,389 ms) |
| Total blocking time, mobile | 673 / 831 ms | 464 / 640 ms |
| DOM nodes | about 1,540 | about 930 |
| A minute untouched | | renders nothing new |
| Offline | works | works, More insights included |

## Accessibility

- **axe-core 4.12** (WCAG 2.0, 2.1 and 2.2 A and AA, plus best practice) on Home's main region: **no violations** for the new, few-days and five-month accounts at both sizes. It also found none before.
- **Checked in the browser**:
  - Heading order: Home, then Your World, Your Today and Your Growth.
  - Keyboard order and visible focus rings.
  - Focus on the step's label after Not now, with a polite status.
  - Reduced motion: nothing animates.
  - Reduced transparency: solid cards.
  - Target size and spacing (WCAG 2.5.8) from 320 to 768 px.
  - Nothing sideways at any tested width.
- **Decorative and visual**: the landscape is `aria-hidden`; the 14 days are an image with a full sentence; completion is never shown by colour alone.
- **Limits**: axe can't judge reading order, meaning or wording, and no screen reader was used by a person.

## Known limitations

- **Recording on a phone.** When the next step isn't itself a recording step (for example, revision leads in the afternoon), Your Today's Record study sits at the first screen's edge on a 390×844 phone, so it takes a short scroll. The dock's Log today (two presses) and Alt+N remain.
- **The CSS trade-off.** Home's stylesheets load with the app's layout: +7.0 kB gzipped once, for every app page, cached thereafter. This is in exchange for an instant return to Home.
- **Putting off is per device.** A step put off with Not now stays put off on that device only; a coach suggestion's dismissal syncs, as the Study Coach's does.
- **Browsers and devices.** Chromium only. Real phones, Safari and Firefox weren't tested.
- **Daily Capture's first open** from Home lands on the slow side of its bimodal time more often: about 860 ms instead of about 450 ms, in 3 of 4 probe runs against 1 of 4 before. It depends on whether the idle prefetch has fetched Daily Capture's code by the time of the press. Not investigated further; later opens are quicker than before.
- **The loaders suite's** pre-existing failure (Goals' route stylesheet) is unchanged.

## Not verified

- Real students: understanding within five seconds is a design target.
- Feature access with a provider that refuses something, in the browser. The app's only provider opens everything; the engine's checks are unit-tested.
- Push notifications and the bell, which are unchanged and weren't driven from Home.
- Behaviour over a long session (hours) beyond the boundary, return and midnight checks.

## Integration risks

- **Open PR #113 (Project DISCOVER)** adds a `WhatsNewCard` into the old `dashboard/page.tsx` grid and changes `app-shell.tsx`. Merging both will conflict in `page.tsx`. The fix: render DISCOVER's `HomeCard` from `GenesisHome`, between Your World and Your Today, or inside Your Growth's quiet links. `app-shell.tsx` isn't changed here.
- **The walkthrough.** `/dashboard` now opens the `home` walkthrough. Accounts that watched Daily Capture's from Home will see How to fill's dot again, because Home's is new. Daily Capture's still opens from Daily Capture itself.
- **Other branches** that edit `widgets.tsx`'s removed panels, `habits-panel.tsx` or `dashboard-card.tsx` will conflict.

## Deployment

- No migration, environment variable or configuration is needed.
- The service worker's caches pick up the new chunks as usual.
- Not merged and not deployed: for review.
