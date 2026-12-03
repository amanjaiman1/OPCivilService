# Project HORIZON — final report

## Summary

HORIZON replaces the Roadmap page (`/roadmap`). At a94ed0a it was one page with five tabs (Overview, Yearly, Monthly, Weekly, Find) and a plan form in a dialog. It now shows one of five views at a time, chosen by the address: Journey, My plans, Planning Studio, Execution Workspace and Review. The brief asked for a full regeneration with set copy and a path a beginner can follow. The plan records, store actions, calculation rules, database, sync and backup code are unchanged, and no dependency was added. The page is larger: its first load went from 261 kB to 378 kB. Where the code differs from the brief, this report says so (marked **Differs**), and the gaps are listed again at the end.

**Where it is delivered.** At the owner's request, HORIZON is in pull request #112, on top of Project ASCEND (Short Term Goals, the same PR's first four commits), not in a pull request of its own. That branch also includes main's newer PR #111 (the dock's Crown). Line references in this report are to that branch.

## What changed

**Journey** (`/roadmap`, `src/components/roadmap/horizon-journey.tsx`). The heading "Roadmap", with "Every destination begins with a direction." and "Your ambition. Your pace. Your journey." Below it:
- the Living Journey, a drawn road through this week, this month and this year (`horizon-illustration.tsx`, decorative and `aria-hidden`);
- "Your next step": one action chosen by `nextStep` (`src/lib/horizon.ts:366-494`), such as "Continue this week", "Review this week" or "Plan next week";
- "Where you are now": one row each for this week, month and year, which opens the plan or offers to plan that period;
- "Still open from earlier", "Recently updated", **My plans**, **Create a plan** and "See all my plans".

An account with no plans sees only the heading and the empty state (`horizon-empty-state.tsx:28-40`): "A great journey starts with one small plan." and "You don't need to figure out the entire year today. Start with something achievable.", with **Create my first plan** and **Explore how it works**.

**My plans** (`?tab=plans`, `horizon-library.tsx`). A level switch (All, Yearly, Monthly, Weekly), "Find a plan…", the other filters behind **Filters**, sections for now, coming up and earlier, Show archived, and "Weeks start on". Each row's **⋯** menu has Open, Edit plan, Duplicate…, Archive or Restore, and Delete….

**Planning Studio** (`?new=` or `?edit=`, `horizon-studio.tsx`). Four steps under a sticky bar that holds the stepper, the save state and **Finish planning**:
1. Direction: "How far ahead would you like to plan?" with "The next 7 days", "A month" and "A year", then which one. The current period is preselected.
2. Intention: "What would you like to achieve?", with an optional title and examples, a focus, goals, and objectives for a month or a year.
3. Actions: the items the level allows. Enter adds the next row, and pasted lines become rows. The "Starting points" options are here, unticked.
4. Review: a summary and a second **Finish planning**.

**Execution Workspace** (`?plan=<id>`, `horizon-workspace.tsx`, `horizon-work.tsx`). The plan's header with Review and More, a direction card (month and year plans), the path, "My activities" with a tick button per item, a quick-add field and "Carry unfinished forward", milestones, what the journal recorded, the by-subject table and the review card.

**Review** (`?plan=<id>&view=review`, `horizon-review.tsx`, `plan-review-evidence.tsx`). What was planned, done, carried and left open, with the journal's record kept apart, then three optional questions and **Finish review**.

**A beginner's path.** Create my first plan, The next 7 days, a title, one activity, Finish planning. The Journey comes back with "Your plan is saved." and **Open plan** (`horizon-finish.tsx:30,56`). In the plan, one press ticks an activity. Near the end of the week, "Your next step" offers "Review this week", then "Plan next week".

**Copy** (found by grep in `src/`):
- "Roadmap" and the two lines under it: `horizon-journey.tsx:65-71`. The empty state's lines and buttons: `horizon-empty-state.tsx:29-38`. "Your next step": `horizon-journey.tsx:178`.
- "How far ahead would you like to plan?": `horizon-studio.tsx:795` (an edit asks "When is this plan for?"). The three choices: `src/lib/horizon.ts:192`. "What would you like to achieve?": `horizon-studio.tsx:1130`.
- "Finish planning": `horizon-studio.tsx:533,631`. **Differs:** the bar shows "Not saved yet", "Saving…" or "Couldn't save" (`:529`). "Saved on this device" and "Synced" appear only after Finish, in the saved banner (`horizon.ts:1079-1090`, shown by `horizon-finish.tsx:26`).
- "Find a plan…": `horizon-library.tsx:408`. "Finish review": `horizon-review.tsx:265`.
- "Your plans can change as you do.": the carry sheet (`horizon-carry.tsx:108`) and "Still open from earlier" (`horizon-journey.tsx:328`).
- "Choose what you would like to take into your next week.": the carry sheet (`horizon-carry.tsx`), written as "…into {your next | this} {week | month}.", so a month plan reads "your next month", and carrying into the current period reads "this week".

## Decisions and trade-offs

- **Views follow the address.** `parseView` and `viewHref` (`src/lib/horizon.ts:95-173`) turn the address into a view and back, and `horizon-app.tsx:46-47` reads it with `useSearchParams`. A move pushes `{horizon: depth}` (`horizon-app.tsx:124-137`). Some moves replace the entry instead: the level switch, Finish, and the `add` and `carry` clean-up. `leave` uses `history.back()` only when the entry below is the same place (`viewKey`) at the expected depth, and the `backing` ref blocks a second back until `popstate` (`:139-153`). Rejected: local screen state, as the diary (SOLACE) uses, because an address could not reopen a view.
- **Studio steps.** `STEPS` is Direction, Intention, Actions, Review (`horizon-studio.tsx:133`). Finish planning is in the sticky bar on every step (`:531-534`). It needs only a level and a free period; the title is optional. A period in the address skips step 1 (`periodChosen`, `horizon.ts:712-718`), and an edit opens at step 2 (`horizon-studio.tsx:159`). A year's or month's objectives are `plan.objectives`, edited in step 2. Step 3 offers what `KINDS_FOR` allows (`:1254`): for a week, activities, objectives (items shared with Short Term Goals) and milestones; for a month, activities and milestones; for a year, milestones only.
- **Starting points off.** `NO_OPTIONS` (`horizon.ts:709`) leaves children, adopt and carry unticked, and each runs only if ticked (`horizon-studio.tsx:426-438`). At a94ed0a, `plan-form.tsx:117-131` ticked adopt every time, and carry whenever a plan to carry from was given. Rejected because a quick Finish would apply them unseen. The cost is one more press to carry from the Studio.
- **Drafts in memory only.** `horizon-drafts.ts:28` holds one Studio draft and returns it only to the same account (`:50-52`). **Differs:** one slot checked against the account, not one per account. The draft is kept when the Studio closes with changes (`horizon-studio.tsx:248-257`). The Studio's own Back asks first, and Discard plan drops the draft (`:367-381`). The Journey offers Continue planning or Discard (`horizon-journey.tsx:92-107`), and `beforeunload` warns while there are changes (`horizon-studio.tsx:236-245`). For a new plan, changes are measured with `studioWorkSignature` (`horizon.ts:880-893`), which leaves out level, period and parent. Rejected: sessionStorage, so nothing unsaved is written to the device (`horizon-drafts.ts:6-15`). The cost is that a reload loses the draft.
- **Review answers** stay in state until Finish review, and in memory if you leave (`horizon-review.tsx:48-55`, `horizon-drafts.ts:62-69`).
- **Carry sheet.** `carryPlanFor` (`horizon.ts:994-1005`) offers the next period. When the next period has already ended, it also offers the current one and prefers it. Every eligible item starts ticked (`horizon-carry.tsx:43`). Originals become deferred, with `carriedTo` set (`src/lib/roadmap.ts:694`). **Differs:** Undo is a button inside the sheet (`horizon-carry.tsx:85-101,114`), not a toast, and it goes when the sheet closes.
- **Living Journey.** `join` (`horizon-illustration.tsx:120`) draws a stretch of road as `route` when one plan's `parentId` is the other, `apart` when both exist but aren't joined, and `open` otherwise. An empty account lights nothing. The approach to the week is lit whenever this week has a plan. When the week sits straight in the year with no month plan, both stretches up to the year are lit, so the road runs on through the open month.
- **HorizonPath.** `MIN_COLUMN = { months: 60, weeks: 88, days: 42 }` (`horizon-path.tsx:34`). A ResizeObserver measures the width (`:36-49`). The path runs across when each checkpoint gets its minimum (`:87`), and down otherwise. The solid line ends at today's checkpoint, by date (`nowIndex`, `horizon.ts:680-689`).
- **Workspace layout.** The path card sits above `.workspaceGrid` (`horizon-workspace.tsx:371,414`), and the by-subject table is in a closed `<details>` (`:495`). **Differs:** the direction card exists only for month and year plans. A week's focus and expected outcomes are in its header instead (`horizon-week-outcomes`). The grid has two columns only from 1100 px.
- **Own level switch.** The shared `Segmented` (`src/components/ui/misc.tsx:123`, 28 px buttons from `py-1.5 text-xs` at `:197`) was left alone because other pages use it. **Differs:** `.levelSwitchButton` is 2.35rem (about 38 px) with a mouse and 2.75rem (44 px) only under `pointer: coarse` (`horizon.module.css:1471-1497`).
- **Old components.** Deleted: item-list, overview, plan-form, plan-lists, plan-review, plan-view and search. Kept: item-form, plan-dialogs, goal-picker, calendar (MonthCalendar only), dashboard-card, and a trimmed shared.

## Save integrity

**Finish planning** is `finish` in `horizon-studio.tsx:383-464`:
- The `busy` and `finished` refs make repeated presses run once (`:387`).
- The account that was active when the Studio opened must still be active (`:216`, `:393`).
- When editing, `studioConflict` (`horizon.ts:868-874`) stops on a plan that was deleted, archived or changed elsewhere. "Keep my changes" saves over it. "Use the latest version" loads the stored plan without saving. "Save as a new plan" gives the plan a new id for the next Finish.
- `validatePlan` runs. A period that already has a plan shows "You already have a plan for…" with "Open that plan".
- One `batchAccountWrites` call holds `savePlan` and, for a new plan, the ticked `setPlanParent`, `addPlans` and `carryForward` (`:421-439`).
- `landedAsIntended` (`horizon.ts:858-863`) reads the plan back and compares its fields and items.
- If the browser refused the write (`didAccountSnapshotWriteFail()`, outside the demo), `useChronicle.setState({ plans: before })` puts the plans back, and the Studio stays open with Try again (`:449-454`).
- `planToSave` (`horizon.ts:817-837`) starts an edit from the stored items and appends only ids it hasn't seen. Ids are set when a row is made, so a retry adds nothing twice (`tests/horizon.test.ts:348`).

Found in review and fixed before the final runs:
- A failed read-back, or an error thrown part-way, now puts the plans back as they were too, not only a refused write.
- "Saving…" is painted before the write starts (one frame), so the bar shows it while the write holds the page.
- "Save as a new plan" keeps the plan's items as it was opened, without the carry links that pointed at the deleted plan (`planToSave` puts the draft's own items first).
- An edit moved onto a period that already has a plan now says so, with "Open that plan", as a new plan does.

**Finish review** (`horizon-review.tsx:107-147`) has the same guards. It refuses a plan deleted elsewhere, saves with `savePlanReview` in one batch, then reads back `reviewedAt`, the snapshot and the answers. A refused write is rolled back. A failure is shown as a sentence ending "Try again", and you press Finish review again.

**Carry** (`horizon-carry.tsx:57-83`) makes a blank target plan if one is needed and runs `carryForward` in the same batch. A refused write is rolled back. Undo brings back each copy that hasn't been worked on since (`undoCarryForward`). If a blank target is made but nothing moves, the plans are put back, so no empty plan is left behind.

## Data compatibility

From read-only commands, comparing HORIZON's commits with ASCEND's last commit (8977b32):
- `git diff --stat 8977b32 HEAD`: 37 files, 13,017 insertions, 3,290 deletions. Outside the Roadmap's own files, the changed files are `package.json`, the Roadmap page, the four walkthrough files, `tests/e2e/accounts.e2e.mjs` and one scenario of ASCEND's `tests/e2e/goals.e2e.mjs`.
- `git diff 8977b32 HEAD -- package.json`: one added line, `"test:e2e:roadmap": "node tests/e2e/roadmap.e2e.mjs"`. No dependency or lock file changed.
- `git diff --name-only 8977b32 HEAD` over `supabase/`, `src/lib/store.ts`, `src/lib/roadmap.ts`, `src/lib/types.ts`, `src/lib/weekly-goal-items.ts`, `src/lib/sync`, `src/lib/account`, `src/components/layout`, `src/components/goals`, `src/components/auth`, `src/lib/theme.ts`, `tailwind.config.ts` and `package-lock.json` prints nothing. So there are no migrations, and the store, sync, offline, backup, dock, sidebar, theme, auth, Short Term Goals and other pages are as ASCEND left them.

What that means for the data:
- `RoadmapPlan` and `PlanItem` (`src/lib/types.ts:1097-1180`) are unchanged. New rows get ids from `blankItem` (`src/lib/roadmap.ts:321-329`), and edits keep plan and item ids.
- Writes go through the existing store actions. The exceptions are `useChronicle.setState` calls that put plans back after a failed save (Studio, carry, review) and the plan page's save retry. They write the same persisted store, so sync sees them.
- Short Term Goals reads week plans' objective and milestone items through `src/lib/weekly-goal-items.ts:14-27`, which is unchanged. The Studio adds a week's objectives as items and reuses `GoalPicker` (`horizon-studio.tsx:71`).
- The rules in `roadmap.ts` are reused. Every progress ring (Journey, My plans, the workspace and the path) uses `activityShare`: completed activities out of all of them, the rule in `docs/roadmap.md`. A plan with no activities has no percentage, and its ring is drawn empty; its objectives and milestones keep their own counts. (A draft counted objectives and milestones in the rings; that was changed so one plan never shows two percentages.)
- The new files make no network or AI calls (no `fetch` or similar).

## Navigation, deep links and Back/Forward

| Address | View |
| --- | --- |
| `/roadmap` (also `tab=overview` or an unknown tab) | Journey |
| `?tab=plans[&level=year\|month\|week]` | My plans |
| `?tab=years\|months\|weeks` (older addresses) | My plans at that level |
| `?tab=find` | My plans with the search focused |
| `?tab=…&overdue=1` | My plans with the overdue filter on |
| `?new=<year\|month\|week\|any>[&start][&month][&year][&parent][&carry=<id>]` | Studio, new plan |
| `?edit=<id>` | Studio, editing |
| `?plan=<id>[&item=<id>][&add=1][&carry=1]` | Workspace: `item` is highlighted, `add` focuses the add field, `carry` opens the carry sheet |
| `?plan=<id>&view=review` | Review |

- `edit` wins over `new`, `new` over `plan`, and `plan` over `tab` (`horizon.ts:95-135`). `overdue=1` counts only with a `tab`, as before.
- Every parameter the old page read (`plan`, `item`, `tab`, `new`, `start`, `month`, `overdue`) still opens the matching view (`tests/horizon.test.ts:65`). The new views' addresses read back the same (`:82`).
- Links from other pages still resolve, including the dashboard card (`dashboard-card.tsx:34,41,66`) and Short Term Goals (`weekly-goal-list.tsx:20`).
- An unknown plan shows "This plan isn't here any more" with Back to the Roadmap (`horizon-app.tsx:221-238`, and `horizon-studio.tsx:274-285` for `edit`). An unknown `item` is ignored without a message (`horizon-work.tsx:96`).
- Back and Forward are handled inside the page. The view is read again from the address, and scroll is restored per view (`horizon-app.tsx:79-111`; scenario at `tests/e2e/roadmap.e2e.mjs:816`).
- Limits: after a reload the in-memory view stack is empty, so the first leave pushes instead of going back, and Finish lands on the Journey. After Finish goes back, Forward reopens the Studio's address (not tried in a browser). The breadcrumb "Roadmap" pushes a new entry when the plan was opened from My plans (it goes back only when the Journey is the entry below).

## Files

Added:
- `src/lib/horizon.ts`: addresses, next step, Journey picture, paths, Studio, carry and review helpers, save words.
- `src/components/roadmap/horizon-app.tsx`: the five views, history and where Finish lands.
- `src/components/roadmap/horizon-journey.tsx`: Journey.
- `src/components/roadmap/horizon-library.tsx`: My plans.
- `src/components/roadmap/horizon-studio.tsx`: Planning Studio and Finish planning.
- `src/components/roadmap/horizon-finish.tsx`: the saved banner.
- `src/components/roadmap/horizon-workspace.tsx`: Execution Workspace.
- `src/components/roadmap/horizon-work.tsx`: the item list, tick buttons and quick add.
- `src/components/roadmap/horizon-path.tsx`: HorizonPath.
- `src/components/roadmap/horizon-carry.tsx`: carry sheet.
- `src/components/roadmap/horizon-review.tsx`: Review.
- `src/components/roadmap/plan-review-evidence.tsx`: the review's evidence lists.
- `src/components/roadmap/horizon-bits.tsx`: navigation context (`useHorizon`), menus and small parts.
- `src/components/roadmap/horizon-drafts.ts`: in-memory Studio drafts and review answers.
- `src/components/roadmap/horizon-empty-state.tsx`: empty state.
- `src/components/roadmap/horizon-illustration.tsx`: the Living Journey drawing.
- `src/components/roadmap/horizon.module.css`: the Roadmap's styles (4,196 lines).
- `tests/horizon.test.ts`: 28 unit tests.
- `tests/e2e/roadmap.e2e.mjs`: 37 browser scenarios.
- `scripts/horizon/lib.mjs`: helpers shared by the two scripts below.
- `scripts/horizon/baseline.mjs`: screenshots and metrics of a94ed0a.
- `scripts/horizon/evidence.mjs`: screenshots, fit and reach checks, and metrics of the new page.
- `docs/horizon/`: this report and `evidence/before/` (44 screenshots of a94ed0a and `metrics.json`).

Modified:
- `package.json`: adds `test:e2e:roadmap`.
- `src/app/(product)/(app)/roadmap/page.tsx`: renders `HorizonApp` inside `Suspense`.
- `src/components/roadmap/calendar.tsx`: `WeekStrip` removed, `MonthCalendar` kept.
- `src/components/roadmap/item-form.tsx`: navigates through `useHorizon`.
- `src/components/roadmap/shared.tsx`: unused exports removed; `RoadmapTab` gains `"plans"`.
- `src/lib/walkthroughs/registry.ts`, `definitions.ts`, `schema.ts`, `contracts.ts`: the version 2 walkthrough.
- `tests/e2e/accounts.e2e.mjs`: Roadmap steps moved to the new UI. The data checks are the same, and the UI text it waits for is the new copy. ASCEND's changes to the same file merged without conflict.
- `tests/e2e/goals.e2e.mjs` (ASCEND's suite): one scenario archived the month through a top-level Archive button of the old Roadmap. It now uses the plan's More menu, and waits for the Restore button that HORIZON's archived note now offers.

Deleted (lines at a94ed0a): `src/components/roadmap/item-list.tsx` (448), `overview.tsx` (376), `plan-form.tsx` (644), `plan-lists.tsx` (170), `plan-review.tsx` (180), `plan-view.tsx` (828), `search.tsx` (257).

## Walkthrough

The Roadmap walkthrough is now version 2 (`src/lib/walkthroughs/registry.ts:162`; it was 1). Its scenes are in `definitions.ts:498-641`: Start with one small plan, Choose how far ahead, Say what you'd like to achieve, Add the work, Finish planning, Tick it off as you go, Review the week, From plan to daily targets, and a recap. It runs on its own replica ("Nothing here is saved.", `schema.ts:321`), and **Explore how it works** opens it (`horizon-empty-state.tsx:37`). It still starts by itself on `/roadmap` (`registry.ts:167`). Because the version changed, accounts that finished version 1 get an offer card, and accounts that postponed it may see it again (`src/lib/walkthroughs/progress.ts:43-47,87-94`). The label contracts (`contracts.ts:77-94`) now point at the new files.

## Bundle size

| `/roadmap` | a94ed0a | HORIZON |
| --- | --- | --- |
| Route size | 38.5 kB | 76.6 kB |
| First Load JS | 261 kB | 378 kB |
| Shared by all pages | 104 kB | 104 kB |

The a94ed0a figures are from its `next build`; the HORIZON figures from the last build of this branch (with ASCEND and PR #111). The `/roadmap` route of main after PR #111 wasn't built separately. The parts below were measured from an earlier HORIZON build, gzipped the way Next counts:
- The route size is the two chunks only this page uses. The page chunk (`static/chunks/app/(product)/(app)/roadmap/page-71c8337434dc9b6f.js`) is 253,993 bytes raw and 72,541 bytes gzipped, and a second chunk is 3,785 bytes gzipped. All five views are imported statically (`horizon-app.tsx:14-18`), so they arrive together.
- The other 79 kB of first-load growth is chunks that other pages also use and the old Roadmap didn't load. The baseline build's manifest wasn't kept, so these chunks can't be named. One new import is framer-motion (`horizon-studio.tsx:4`); no old Roadmap file imported it.
- The Roadmap's own stylesheet adds 81,324 bytes raw (15,385 gzipped). Next's First Load figure counts only JavaScript, so this is extra. The old Roadmap had no stylesheet of its own.

This is a cost. It was accepted because the five views form one page: moving between them changes only the address and never waits for a download. It was not optimised further. No view, drawing or stylesheet is split out or loaded later.

## Press counts

The After counts were worked out from the code and checked against the steps in `tests/e2e/roadmap.e2e.mjs` and `scripts/horizon/evidence.mjs`. Neither script counts presses: both use deep links and `fill()`, which focuses a field without a click. Rule: each click, tap, Enter, Escape or Tab that is needed counts 1. Typing counts 0. A click into a field counts 1 unless the code focuses it. Each task starts on `/roadmap`, signed in, takes the shortest path on screen, and uses no typed addresses.

| Task | Before | After | After path |
| --- | --- | --- | --- |
| T1 Empty account, first visit: this week's plan with a title and one activity | 5 | 7 | Create my first plan → The next 7 days (this week preselected) → Next: Intention → click the title (not focused) → Next: Actions → Add an activity (the new row is focused, `horizon-studio.tsx:1440`) → Finish planning |
| T2 This week's plan exists: mark one of its activities complete | 2 | 2 | Continue this week, or the This week row → the activity's tick button |
| T3 Open this week's plan | 1 | 1 | The This week row under Where you are now |
| T4 Find a plan by part of its name and open it | 3 | 3 | My plans → click Find a plan… (focused only via `?tab=find`, `horizon-library.tsx:113`) → the result. Enter doesn't open it |
| T5 In this week's plan: write one review answer and save it | 2 | 3 | Review this week → click What went well? (not focused) → Finish review |
| T6 In last week's finished plan: carry unfinished activities into a following week | 2 | 2 | Carry unfinished forward (every item ticked, this week chosen) → Carry N forward |
| T7 Empty account: this year's plan with one objective, and its month plans | 5 | 7 | Create my first plan → A year (this year preselected) → Next: Intention → Add an objective (focused, `horizon-studio.tsx:1116-1122`) → Next: Actions → tick "Also create an empty monthly plan for each of its 12 unplanned months" → Finish planning |
| T8 Archive a plan from the list of plans | 3 | 3 | My plans → ⋯ on the row → Archive (no confirmation; Undo in the toast) |

- Not counted: closing the walkthrough. On a new account's first visit it opens by itself after 850 ms (`src/components/walkthrough/walkthrough-provider.tsx:47-48`; accounts onboarded from 2026-12-01, `registry.ts:42`). Closing it with Learn later or Escape adds one press, so T1 would be 8. The page also did this at a94ed0a. Both scripts switch it off.
- In the Studio, the stepper can replace the Next buttons, and Ctrl+Enter can replace Finish planning, at the same cost. No task needs Enter.
- The Before counts are from `UX_AUDIT.md`, counted the same way from the code at a94ed0a.
- HORIZON costs more presses for T1 (7 against 5), T5 (3 against 2) and T7 (7 against 5). The Studio asks one question per step, and the title and the first review answer aren't focused for you. The other tasks cost the same. Fewer presses wasn't the aim; the counts are reported as they are.

## Verification

Run in this sandbox (Linux, Node 22, Chromium from Playwright), on the branch of PR #112 with HORIZON's commits:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | no errors |
| `npm run lint` | no errors or warnings |
| `npm run check:classes` | "No off-scale opacity utilities in 683 files." |
| `npm test` | 1,103 tests, 1,103 pass (28 in `tests/horizon.test.ts`) |
| `npm run build` (mock Supabase env, as the e2e suites build) | built; `/roadmap` 76.6 kB, 378 kB first load |
| `npm run test:e2e:roadmap -- --no-build` | 37 of 37 scenarios |
| `node tests/e2e/goals.e2e.mjs --no-build` (ASCEND's suite, one scenario adapted) | 34 of 34 |
| `npm run test:e2e -- --no-build` (accounts) | 24 of 24 |
| `npm run test:e2e:theme -- --no-build` | 16 of 16 |
| `npm run test:e2e:dock -- --no-build` | 21 of 21 |
| `npm run test:e2e:diary -- --no-build` | 30 of 30 |
| `npm run test:e2e:intent` (serves its own `next dev`) | 18 passed, 0 failed |
| `npm run test:e2e:echo -- --no-build` | 25 of 25; its WebKit part didn't run (WebKit isn't installed here) |

Notes:
- The echo suite needed its speech model first (`npm run echo:models -- --model whisper-base-int8`).
- The goals, accounts, theme, dock, diary and echo suites ran on the build before one last CSS-only change (an open More menu is lifted above the rows after it; see Evidence). The Roadmap suite was run again on the final build (37 of 37), and the evidence was captured on it.
- Optional suites (loaders, home, release, admin, creator, focus, popups) were not run.

## Evidence

Before: `docs/horizon/evidence/before/` (44 screenshots of a94ed0a, desktop 1440×900 and phone 390×844, and `metrics.json`), from `scripts/horizon/baseline.mjs`. After: `docs/horizon/evidence/after/`, from `scripts/horizon/evidence.mjs --only=states,themes,widths` on the final build:
- `01`–`29`: every state, desktop and phone, with whole-page `-full-` captures: the first visit, each Studio step, the Finish transition frame by frame (`07-finish-*ms-*.png`) and where it lands, a week, a year and a month to work through, a tick, carry forward and its result, the review, a browser refusing to save and the retry, My plans with search and filters, the row menu, archived plans, the walkthrough, and the demo's populated Roadmap.
- `themes/`: the Journey, My plans, a week, a month, the Studio and the Review in Lavender, Light, Dark and Crimson Liquid Glass, desktop and phone.
- `widths/`: the Journey and a week from 320 to 1920 px, and the Studio scrolled to its end at those widths plus 375×667, 1280×720 and 844×390.
- `checks.json`: fit (nothing scrolls sideways) 95 of 96, reach (the main action in view and uncovered) 17 of 18, page errors 0. The two misses: at 320 px the by-subject table scrolls sideways inside its own box (the page doesn't); and in the demo on a 390×844 phone, the demo's bar pushes "Continue this week" under the dock until you scroll.
- `metrics.json`, read the same way as before:

| View | Before: controls / screens | After: controls / screens |
| --- | --- | --- |
| First visit, desktop | 10 / 0.9 | 3 / 0.9 |
| A new week, desktop / phone | 35 / 2.4, 35 / 4.6 | 29 / 2.2, 29 / 4.1 |
| The demo's week, desktop / phone | 80 / 4.1, 74 / 6.8 | 55 / 2.6, 55 / 4.9 |
| The demo's month, desktop / phone | 51 / 3.9, 51 / 6.8 | 38 / 2.8, 38 / 5.2 |
| A year, desktop / phone | 28 / 1.8, 28 / 3.9 | 24 / 1.9, 24 / 3.3 |
| Finding plans, desktop | 22 / 1.0 | 23 / 1.1 |
| The demo's home, desktop / phone | 22 / 1.3, 22 / 2.2 | 19 / 1.8, 19 / 2.7 |

The Journey is longer than the old overview (1.8 screens against 1.3 on a computer), because the Living Journey and "Your next step" come before the lists.

Found by the evidence run and fixed: on My plans, a row's More menu was painted under the rows after it (each row's rise animation makes its own layer). The row, card or section holding an open menu is now lifted above them. The script was also corrected: it measures an open dialog instead of the page behind it, and doesn't count a progress bar's clipped fill as sideways scrolling.

Not captured: the script's `video` part (the beginner's journey on video) wasn't run, to save time.

## Not done or not verified

- **Browsers:** Chromium only.
- **Real devices:** phones were emulated in Chromium, not tried on real phones.
- **People:** there was no testing with real people. The press counts come from the code.
- **Drafts:** unsaved Studio drafts live in memory, so a full reload loses them. `beforeunload` warns while there are changes.
- **Review answers** stay in memory until Finish review.
- **Size:** the bundle grew (see Bundle size).
- **More presses** for a first plan, a review answer and a year with its months (see Press counts).
- **Finding plans:** "Find a plan…" isn't focused when you arrive from My plans, Enter doesn't open a result, and it searches only the selected level.
- **Phone, in the demo:** "Continue this week" starts under the dock on a 390×844 screen, because the demo's bar pushes the page down.
- **Focus after a step change** may go to the outgoing heading, because the old step animates out first (`horizon-studio.tsx`). Not checked in a browser.
- **Back after Finish:** Forward then reopens the Studio's address. Not tried in a browser.
- **No test covers:** the walkthrough starting by itself (the scripts switch it off, `tests/e2e/roadmap.e2e.mjs:183`), the adopt and carry options in the Studio, "Use the latest version", or `beforeunload`. There are no unit tests for `studioWorkSignature` or `horizon-drafts.ts`.
- **Unreachable:** the `first-plan` next step (`horizon.ts:372`), because an empty Journey shows the empty state instead.
- **Video:** the beginner's journey wasn't recorded.
- **Optional suites** (loaders, home, release, admin, creator, focus, popups) weren't run.
