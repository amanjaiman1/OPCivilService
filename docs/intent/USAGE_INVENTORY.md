# Usage inventory

Every surface inspected for Project INTENT, what it did before, what it does now, and how it was verified. Found by a repository-wide search for the old terms (What feeds it, Track it myself, Hybrid, Automatic/Manual, Horizon, Count records from, Reading right now, Goal it serves, Journal days, tracked by hand, milestones, fills in, check-in) and by reading each goal, habit, Roadmap and capture surface. Terms in admin, Data Guardian, recovery and analytics code were reviewed and deliberately left alone.

Status: **Done** (changed and verified), **Reviewed** (inspected; no change needed, reason given), **Limitation** (known gap, see the final report).

## Short Term Goals

| Surface | File | Before | Now | Data integrity | Verified by | Status |
|---|---|---|---|---|---|---|
| Create a goal | `components/goals/goal-form.tsx` | Name, category, priority, a 16-option "What feeds it" dropdown, target, unit, horizon, date, milestones, "Reading right now" | "What do you want to achieve?", wrapping templates (hidden once a sentence leads), one-question clarifications, a suggestion card with Change, target + time period, "Updates automatically" sentence, Your current progress, More options (category, priority, deadline, optional steps, notes) | Saves the same `Goal` shape through `goalFromPlan`; no new fields | `intent.test.ts` (plans, periods, templates), `intent.e2e.mjs` | Done |
| Goal types | same | Every metric in one select | Common and "More goal types" lists, each with a one-line summary and module | All 16 metrics plus "Just mark it complete" reachable | registry test | Done |
| Edit a goal | same | The creation form, refilled | Opens on the saved configuration, never re-reads the title; a period no choice matches is kept "as saved"; changing what it measures shows today's numbers before and after and needs a tick | Id, readings, steps, links, notes kept (`editing keeps every saved field…`) | unit + e2e | Done |
| Goal card | `components/goals/goal-card.tsx` | "tracked by hand" / source name; no action for goals without a number | "Updates from Daily Journal" + record action; checklist steps tickable on the card; Mark complete for completion-only goals; plain status labels; time period in words | Reads only | e2e, screenshots 26b | Done |
| Goal detail | `components/goals/goal-detail.tsx` | Fed by, Measured, Readings, Milestones, Journal days, Save reading | Where progress comes from (+ what counts, limitation), Your progress, Progress updates, Steps to complete, Days you worked on this, Save progress | Reads only | build, review | Done |
| Goals page header, stats, empty state | `app/(product)/(app)/goals/page.tsx` | "Name the number and what feeds it…" | "Say what you want to achieve…"; "x of y update automatically"; `?intent=` prefill | — | e2e | Done |
| Weekly objectives in Goals | `components/goals/weekly-goal-list.tsx`, `lib/weekly-goal-items.ts` | Roadmap items shown from their own records | Unchanged: still the one Roadmap record | One record, two screens | existing `goals.test.ts` | Reviewed |
| Goal window after a deadline | `lib/goals.ts` `goalWindow` | A recurring goal past its deadline was read from the *current* period | Read from the period its deadline closed | Measurement change for goals whose deadline passed before the current period; see Data compatibility | `a one-time weekly goal is judged over its own week…` | Done (owner sign-off requested) |

## My Habits

| Surface | File | Before | Now | Data integrity | Verified by | Status |
|---|---|---|---|---|---|---|
| Build a habit | `components/habits/habit-form.tsx` | Presets, name, description, category, icon, Automatic/Hybrid/Manual, four source cards, What counts, Target for the day, When it's due | "What would you like to do consistently?", templates, target as a sentence, How often? (asks when unsaid), "We'll check this automatically" + "Let me also mark it done myself", preview, More options | `planToInput` writes the same `HabitInput` as before | round-trip test, e2e | Done |
| Edit a habit | same | Same form | Opens on saved settings; "Let DoOrDie track this for you" with streak before → after; change on Save only | Id, log, overrides, pauses, countFrom, allowManual kept | `an existing habit round-trips…` | Done |
| Habit rows (Home, My Habits) | `components/habits/habit-ui.tsx` | "From X or your check-in", "You check this off", "Record" | "Updates from X · or mark it done yourself", "You check it off", the capability's own action | Reads only | screenshots | Done |
| Habit card source chip | `lib/habit-engine.ts` `describeSource` | "Your check-in", "From X, or your check-in" | "You check it off", "Updates from X · or mark it done yourself" | — | e2e | Done |
| Connection suggestion | `lib/habit-engine.ts` `suggestConnection`, habits page | Its own regexes; "Connect to X" | The INTENT rules; "We can use the study hours you already record in Daily Journal." / "Let DoOrDie track this" | Suggestion only | unit | Done |
| Habit detail | `components/habits/habit-detail.tsx` | "Count records from", "hybrid habit", "Check off by hand", "check-ins" | "Start counting from", "Mark done myself", "check-offs" | — | build | Done |
| Habits panel | `components/habits/habits-panel.tsx` | "Connect a habit…" | "Build a habit like “Study 6 hours every day”…" | — | review | Done |
| Weekly totals | `lib/habit-engine.ts` `targetRange` | A weekly total was capped at one day's maximum (16 h) | Up to seven days' worth | Older clients read such a target as the default until updated | unit | Done |

## Roadmap

| Surface | File | Before | Now | Verified by | Status |
|---|---|---|---|---|---|
| Item form | `components/roadmap/item-form.tsx` | Goal it serves, One of its milestones, Journal days | Related goal, Related step, Days you worked on this; evidence-based "This may belong to your … goal" (Link / Choose another / Keep separate); weekly objectives say they also appear in Short Term Goals | `related.ts` tests, screenshots 21–22 | Done |
| Plan view | `components/roadmap/plan-view.tsx` | "Journal days:" | "Days you worked on this:" | build | Done |
| Plan milestones | `plan-view.tsx` | "Milestones · x of y reached" | Unchanged: a Roadmap structure, not goal steps | — | Reviewed |
| Plan form goal links | `components/roadmap/plan-form.tsx` | "Linked goals" picker | Unchanged (a plan can serve several goals) | — | Reviewed |
| Weekly targets in the journal | `components/journal/weekly-targets.tsx` | "· Matches a topic you logged" | Also asks "Did you also finish this objective?" with "Yes, mark it done", through the same conflict-checked change | accounts e2e (scenario 12) | Done |
| Carry-forward, archive, journal links | `lib/roadmap.ts` | — | Untouched | existing `roadmap.test.ts` | Reviewed |

## Daily Capture

| Surface | File | Before | Now | Verified by | Status |
|---|---|---|---|---|---|
| Goals tab | `components/capture/goals-tab.tsx` | "New total" with ±1; "This goal counts itself from X"; "Milestones" | "Your new total", −1, +1/+5 (or +10) that add, typing that replaces; Mark complete for no-number goals; "Updates automatically" + "Record it in the Study tab"; "Steps"; time period in words | screenshot 23 | Done |
| Habits tab | `components/capture/habit-tab.tsx` | Check these off / Filled in from your records; a lock icon | Ready to check off / Updating from your records / Completed today (or "on <date>"); the record action switches tab; "Mark … done yourself" only where the engine allows it | screenshot 24 | Done |
| Save | `components/capture/capture-workspace.tsx` | "Habits from this day: …" for any habit with records that day | "Your progress": what genuinely moved, from before/after measurement | `intent.test.ts` impact tests, screenshot 25 | Done |
| Drafts, ordering, conflicts, offline | same | — | Untouched | accounts e2e 6, 19–21 | Reviewed |

## Connected feedback on other saves

| Surface | File | Status |
|---|---|---|
| Journal entry | `components/journal/composer.tsx` | Done |
| My Health day | `components/life/life-form.tsx` | Done |
| Revision pass | `app/(product)/(app)/revision/page.tsx` | Done |
| Mock test | `components/mocks/composer.tsx` | Done |
| Library book | `app/(product)/(app)/books/page.tsx` | Done (the add/edit dialog; quick status changes elsewhere on the page don't show it yet) |
| Current affairs note | `app/(product)/(app)/current-affairs/page.tsx` | Done |
| Mistake | `app/(product)/(app)/mistakes/page.tsx` | Done |
| Personal Diary | `components/diary/diary-editor.tsx` | Limitation: no progress toast; diary-count goals still update |
| Sync from another device | — | Reviewed: no toast, by design (it isn't a new activity) |

## Elsewhere

| Surface | File | Change | Status |
|---|---|---|---|
| Home goals panel | `components/dashboard/widgets.tsx` | Empty-state sentence; "17.5 of 50 hours · Updates from Daily Journal"; "64% of 80%" | Done |
| My Health goals list | `app/(product)/(app)/wellbeing/page.tsx` | "Updates from X" / "You update it" | Done |
| Study Coach | `lib/coach.ts` | "It updates from X…" | Done |
| Performance Review | `lib/performance.ts`, `components/reviews/*` | Frozen snapshots untouched; no tracking jargon found | Reviewed |
| Notifications | `lib/notifications.ts` | Uses `describeTarget`/`describeSchedule`, already plain | Reviewed |
| Walkthroughs | `lib/walkthroughs/*` | Goals and habits replicas, scripts and outcomes rebuilt (version 2); Daily Capture wording; "Updates automatically" labels | Done |
| Public demo | `lib/demo/*` | Unchanged data; new forms verified in the demo; nothing written to storage | Done |
| Marketing: study planner | `app/(marketing)/upsc-study-planner/page.tsx` | "Say what you want to achieve…", "updated by you" | Done |
| Marketing: features, home, trackers | `app/(marketing)/*` | Reviewed: descriptions of connected tracking remain accurate | Reviewed |
| Admin, Data Guardian, recovery | `app/(product)/(admin)/*`, `components/admin/*` | Untouched by design | Reviewed |
| Native app branch | `apps/mobile` (PR #90) | Not on `main`; not changed | Reviewed |
