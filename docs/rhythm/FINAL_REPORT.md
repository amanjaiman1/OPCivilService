# Project RHYTHM: final report

My Habits (`/habits`), regenerated. Begin. Repeat. Recover. Continue.

At the owner's request this work is in PR #112 (branch `feat/project-ascend-short-term-goals`, with Projects ASCEND and HORIZON), not on a branch of its own. It sits on top of the PR's latest commits (HORIZON, `2edcbb4`), and every suite below was run on that combined code. Nothing is merged or deployed.

Companion documents: [UX audit](UX_AUDIT.md), [design system](DESIGN_SYSTEM.md), [capability coverage](CAPABILITY_COVERAGE.md).

## What changed

- **One view at a time instead of dialogs.** `/habits` is Today's Rhythm with the collection below it, a Habit Journey (`?habit=<id>`) or the Habit Studio (`?studio=new`, `?edit=<id>`), each a history entry. No dialog stands over the list, which removes the overlay class of bug PR #100 fixed.
- **Today first.** The Rhythm Ring counts habits done out of due ("1/4 today"), and "Nothing due today" when nothing is. The list says each habit's real state, gives the one action that fits it, and keeps done habits, rest days and paused habits apart and quiet.
- **The Rhythm Calendar.** Every day in the engine's own state, with a mark as well as a colour. Missed is a plain ring, rest a dash, paused two bars. Weekly habits get each week's result.
- **The Habit Studio.** "What would you like to do consistently?", then "Here's your habit" in three lines (Your habit, When, Progress), the few values that matter, a preview on real records, More options, and **Finish & build habit** / **Finish editing**.
- **The Habit Journey.** Today, the next action, streaks, the month, the records behind any day, corrections (with the note that the source record never changes), the last eight weeks, and settings.
- **One save path.** `use-habit-saver.ts`: validates, writes once in a batch, writes only the changed fields for an edit, reads the habit back, and reports Saving, Saved on this device, Synced (only once a sync confirms it) or Couldn't save, with Try again.
- **Cheaper on a long history.** Each habit's figures are worked out once per habit and set of records (`lib/rhythm.ts` `statsOf`); a check-in works out one habit again, not all of them.
- **Recovery, not guilt.** One quiet line after a missed day; no figure, streak or definition changes.
- **Walkthrough v3**, Begin · Repeat · Recover · Continue, on an isolated replica.

The Habit Engine and the INTENT Engine are unchanged. The old dialog's form logic moved into `use-habit-draft.ts` without changing its rules.

## Files

New: `src/lib/rhythm.ts`, `src/lib/save-state.ts` (the save-state words, shared with ASCEND, so the habits page doesn't load the goals code); `src/components/habits/rhythm-{app,today,ring,calendar,collection,journey,studio,parts}.tsx`, `use-habit-draft.ts`, `use-habit-saver.ts`, `rhythm.module.css`; `tests/rhythm.test.ts`; `tests/e2e/habits.e2e.mjs`; `scripts/rhythm/{lib,baseline,evidence}.mjs`, `scripts/rhythm/perf.ts`; `docs/rhythm/`.

Changed: `src/app/(product)/(app)/habits/page.tsx` (a Suspense wrapper around `RhythmApp`); `src/lib/ascend.ts` (its save-state words moved to `save-state.ts` and re-exported, no change to what they say for goals); `src/lib/walkthroughs/{registry,schema,definitions,outcomes,contracts}.ts`; `tests/e2e/{intent,accounts}.e2e.mjs` (new labels, same checks); `package.json` (`test:e2e:habits`); `docs/interactive-walkthroughs-coverage.md`.

Removed: `src/components/habits/habit-form.tsx` and `habit-detail.tsx`, which only `/habits` used. `habit-ui.tsx` (`TodayRow`, the icons) and `habits-panel.tsx` stay, unchanged, for the dashboard and Daily Capture.

Not touched: the Habit Engine, the INTENT Engine, the store and its data model, Daily Capture, the dashboard, the dock, the sidebar, themes, auth, admin, subscriptions and Data Guardian.

## Before and after

From `evidence/before/measurements.json` and `evidence/after/measurements.json`, computer 1440×900 unless noted.

| | Before | After |
| --- | --- | --- |
| Populated page (demo): percentages shown | 18 | 0 |
| Populated page (demo): buttons | 22 | 19 |
| Populated page (demo): height | 1967 px | 1806 px |
| Phone, populated page: height | 2971 px | 2553 px |
| Phone: anything scrolling sideways | the consistency table, on every state | nothing (57 of 57 fit checks) |
| After one check-in: percentages shown | 6 | 0 |
| Recognised sentence: fields shown | 3 | 3 |
| A habit in full: choices (the month's days) and buttons | 31 and 12 | 31 and 13 |

Interaction counts, by the steps each flow takes in the browser suites:

| Flow | Before | After |
| --- | --- | --- |
| Build a straightforward habit | Create a habit, type, Create habit | New habit, type, Finish & build habit |
| Check off a manual habit | 1 press | 1 press |
| Correct a past day | open the habit, pick the day, choose | open the habit, pick the day, choose |
| Leave with unsaved work | closed the dialog without asking | asks first (Back, Cancel, Escape, a link, the browser's back) |

The flows take the same number of presses; what changed is what each screen shows and asks. The 15 to 30 seconds for a beginner's first habit is a design target, not a measured result: the suite types a first habit key by key and finishes it, but nothing timed real students.

## Data integrity

All checked in the browser suite:

- One habit per Finish, however many times it's pressed.
- An edit keeps the id and history, and writes only what changed: every other stored field is identical.
- An edit doesn't overwrite a check-in made in another tab, and a habit deleted elsewhere isn't written back.
- A refused write keeps everything and saves once on Try again.
- Nothing is written to the next account after a switch.
- A correction never changes the journal day.
- Building a habit never checks it off.
- The walkthrough changes no stored habit.

## Test results

All run on the combined code of PR #112 (ASCEND, HORIZON and RHYTHM), Chromium, local mock Supabase.

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean |
| `npm run check:classes` | clean (693 files) |
| `npm test` | 1115 / 1115 (12 new for RHYTHM) |
| `npm run build` | passes |
| `npm run test:e2e:habits` (new) | 35 / 35, including the PR #100 overlay checks on computer and phone |
| `npm run test:e2e` | 24 / 24, plus `--phase-01` and `--web-route-smoke` |
| `npm run test:e2e:intent` | 18 / 18 |
| `npm run test:e2e:goals` | 34 / 34 |
| `npm run test:e2e:roadmap` | 37 / 37 |
| `npm run test:e2e:theme` / `dock` / `echo` | 16 / 21 / 25, all passing (Echo: Firefox and WebKit not installed, not run) |
| `npm run test:e2e:diary` | 30 / 30. One earlier run, before the HORIZON commits were merged in, failed "distraction-free writing" on a typed-text mismatch in the diary editor; the diary code is untouched and the rerun passed. |
| `npm run test:e2e:loaders` (not in the required list) | 22 / 23: the same failure PR #112 already reports, a brief loader on the way to `/goals`. See Known issues. |

## Performance

The page's computation, measured with `scripts/rhythm/perf.ts` on a synthetic account with 20 habits kept for two years (median of 15 runs, Node 22, this machine; `evidence/perf.json`):

| | Before | After |
| --- | --- | --- |
| First render | 130.3 ms | 53.9 ms |
| A check-in | 107.5 ms | 2.5 ms |
| The next day | 132.8 ms | 53.3 ms |
| Habits worked out again per check-in | every habit, three to four times | 1 |

In the browser, on the demo's four habits, a check-in showed its new state in 7 to 22 ms before and 5 to 15 ms after (`measurements.json`, `checkIn`). At that size there's no visible difference; the gain is on long histories.

Bundle: the page's own JS went from 33 kB to 44.3 kB. Next's First Load figure for `/habits` went from 274 kB to 368 kB. Most of that rise is the account session, the auth client and a buffer polyfill, which the page now imports for its save states and account switching. The app layout already loads those same chunks on every page (they're in the `(app)` layout's chunk list), so they aren't downloaded again.

## Evidence

- `evidence/before/`: 29 screenshots and `measurements.json` from the page before RHYTHM.
- `evidence/after/`: every state at 1440×900 and 390×844; a check-in frame by frame (`check-*.png`); `themes/` (four themes and reduced transparency, computer and phone, 26 shots); `widths/` (320 to 1920 px and two short screens, 33 shots); `video/` (a beginner's journey, computer and phone); `measurements.json`; `checks.json` (fit 57/57, reach 15/15, no page errors); `perf.json`.

## Known issues

- **A brief loader on the way to My Habits.** Like `/goals` (reported in PR #112) and the Personal Diary on main, `/habits` now has its own stylesheet. Going there from another page shows the route's Three-Body loader for about 300 ms while the stylesheet loads. The loaders suite only checks `/goals`. The fixes for both pages are the same and are a decision for review.
- **The INTENT evidence scripts** (`scripts/intent/record-workflows.mjs`, `visual-evidence.mjs`) still drive the old habit dialog. They're Project INTENT's historical evidence and aren't part of any suite.

## Limitations

- Week periods and streak rules are the engine's own; nothing was added or relaxed (no grace days).
- Creating a habit from Daily Capture's link opens the Studio on My Habits, and Finish stays on My Habits; it doesn't reopen Daily Capture.
- Feature access per account, reminders and Echo's habit check-ins aren't driven in the browser (see the coverage document).
- The 15 to 30 second target for a first habit wasn't timed with real students.
