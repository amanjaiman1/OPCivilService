# Project INTENT: final report

## Executive summary

Students now create goals and habits by saying what they want. "Study 40 hours this week" becomes a study-hours goal for this week that updates from Daily Journal; "Wake up before 6 AM" becomes a wake-up habit read from My Health; "Read the newspaper daily" becomes a simple check-off, because no record can prove it. When the words could mean two things, the form asks one short question. The sixteen-option measurement dropdown and the Automatic / Hybrid / Manual choice are gone from the default forms; every capability they offered is still reachable under "Change" and "More options". After a save, the toast now lists what genuinely moved ("Study 50 hours this week: 17.5 → 18.5 of 50 hours"), measured by the engines before and after.

Recognition is deterministic and local: regular expressions over at most 200 characters, no paid API, no network, no model. No storage format, metric or record changed.

## Architecture

See `IMPLEMENTATION.md` for detail. In brief:

- **INTENT Engine** (`src/lib/intent/`): `recognizeIntent` reads a sentence into a suggestion or one question; `resolveIntent` applies answers.
- **Capability registry** (`capabilities.ts`): one plain-language description per goal and habit metric, including exact counting rules and limitations; tested against the engines.
- **Adapters** (`goal-adapter.ts`, `habit-adapter.ts`): form plans ⇄ the existing `Goal` and `HabitInput`, never reinterpreting saved records.
- **Recognition rules and ambiguity**: `TRACKING_CAPABILITIES.md`.
- **Connected progress** (`impact.ts`): before/after measurement for save toasts.
- **Related goals** (`related.ts`): evidence-only Roadmap suggestions.

## Application-wide coverage

Every inspected surface and its status is in `USAGE_INVENTORY.md`. Summary:

| Area | Status |
|---|---|
| Goal creation, editing, cards, detail, page copy | Done |
| Habit creation, editing, rows, detail, suggestions | Done |
| Roadmap item form, plan view, weekly targets | Done |
| Daily Capture Goals and Habits tabs, save feedback | Done |
| Save feedback: journal, capture, My Health, revision, mocks, library, current affairs, mistakes | Done |
| Home goals panel, My Health goals, Study Coach, study-planner marketing page | Done |
| Goals and habits walkthroughs (v2), Daily Capture walkthrough text | Done |
| Performance Review, notifications, admin, Data Guardian, native branch | Reviewed, unchanged |
| Personal Diary save feedback; Library quick status changes | Limitation |

## Data compatibility

- No schema change, migration or new persisted field. Old records read and save unchanged (round-trip tests for goals and habits).
- Two deliberate, isolated behaviour changes: a recurring goal past its deadline is judged over the period its deadline closed (**owner sign-off requested**); a weekly-total habit may hold up to seven days' worth of the daily maximum (older clients read such a target as the default until updated).
- Sync, backup and Data Guardian formats untouched; the accounts suite (offline two-device edits, wiped storage, restores) passes.

## User experience: before and after

Measured in a real browser (Chromium, 1280 px, demo sample account) by `scripts/intent/visual-evidence.mjs`; raw numbers in `evidence/measurements.json`. "Fields" are visible text, number, date and select inputs; "choices" are visible radios, checkboxes and toggle buttons (templates, icons, segmented options). Interaction counts are the scripted steps for the representative task, not human timings.

| Task / state | Before | After |
|---|---|---|
| Goal form on open | 7 fields, 3 choices, 830 px of content | 1 field, 8 templates, 324 px |
| Create "Study 40 hours this week" | 3 interactions (name, target, save), with metric, unit, horizon and category shown | 2 interactions (the sentence, save); 4 fields shown, all filled in |
| Habit form on open | 3 fields, 31 choices, 976 px | 1 field, 10 templates, 292 px |
| Create "Study for 6 hours every day" | 3 interactions (name, Automatic, save), 5 fields and 36 choices shown, 1393 px | 2 interactions (the sentence, save); 3 fields, 5 choices, 1013 px |
| Decisions visible when creating a goal | Name, category, priority, what feeds it, target, unit, horizon, date | The sentence; then target and time period, already filled |
| Words a student must understand | What feeds it, Horizon, Unit, Track it myself, Automatic, Hybrid, Manual, Where it reads from, What counts | None of these on the default path |
| Horizontal overflow, 320 to 1920 px (9 widths, both forms) | not measured | none |

Human task completion times were not measured: no user testing was available in this environment. The 15-second targets remain targets.

Before/after screenshots: `evidence/before-goal-create-default.jpg` vs `01-goal-create-default.jpg`; `before-goal-study-hours.jpg` vs `03-goal-study-hours.jpg`; `before-habit-create-default.jpg` vs `12-habit-create-default.jpg`; `before-habit-automatic-study.jpg` vs `13-habit-automatic-study.jpg`; `before-mobile-goal-form.jpg` vs `29-mobile-goal-form-default.jpg`.

## Testing

| Command | Result |
|---|---|
| `npx tsc --noEmit` | Pass |
| `npm run lint` | Pass, no warnings |
| `npm run check:classes` | Pass |
| `npm test` | 596 / 596 pass (541 existing + 55 new in `tests/intent.test.ts`) |
| `npm run build` | Pass |
| `npm run test:e2e:intent` (new) | 18 / 18 scenarios pass (two added with the fix under "Fixed after merge") |
| `npm run test:e2e` (accounts, mock Supabase) | 24 / 24 pass (its goal and habit steps updated to the new forms) |
| `npm run test:e2e:dock` | 18 / 18 pass |
| `npm run test:e2e:theme` | 16 / 16 pass |
| `npm run test:e2e:admin`, `:popups`, `:creator` | Not run (no changes in those areas) |
| `npm run test:db` | Not run (no database or persisted-state change) |
| `npm run seo:audit:local` | Pass: no failures, no warnings (the study-planner page copy changed) |
| Lighthouse, `perf:*` scripts | Not run; bundle sizes measured from builds instead |

Existing tests changed: one walkthrough test now checks the new form's reading against the goal the form would save (the same invariant, new words); the accounts e2e drives the new forms. No test was weakened or skipped.

New unit coverage includes the acceptance table, spelling and unit variations, schedules, 12/24-hour times, ambiguity (compound, subjects, ranges, negation, past dates, missing units), deadlines across month and leap-year boundaries, period semantics, explicit-over-inferred edits, completion-only and checklist plans, edit round-trips, `allowManual` mapping, check-offs never creating hours, weekly totals, the registry agreeing with the engines, connected progress (one record moving two targets, retries, corrections, averages by percentage, weekly habits), related-goal evidence, and bounded input.

## Performance

- `recognizeIntent`: ~38 µs per sentence (20,000 runs).
- `progressFeedback`: ~4.4 ms per save on a two-year account (700 journal and 700 health days, 12 goals, 12 habits).
- First-load JS: `/goals` 321 → 352 kB, `/habits` 248 → 271 kB, `/dashboard` 339 → 345 kB, `/journal` 363 → 370 kB, `/roadmap` 256 → 259 kB, `/wellbeing` 335 → 343 kB, `/revision` 234 → 241 kB, `/mocks` 236 → 244 kB. The forms stay loaded with their pages so they open offline; lazy loading was tried and failed the offline accounts scenario, so it was reverted.

## Visual evidence

All in `docs/intent/evidence/`, captured from real Chromium renders of the demo (synthetic data only):

| # | Required | File |
|---|---|---|
| 1 | New goal, default | `01-goal-create-default.jpg` |
| 2 | Natural-language suggestion | `02-goal-natural-language-suggestion.jpg` |
| 3 | Study-hours goal (full form) | `03-goal-study-hours.jpg` |
| 4 | Subject-specific goal | `04-goal-subject-specific.jpg` |
| 5 | Mock count | `05-goal-mock-count.jpg` |
| 6 | Average mock score | `06-goal-average-mock-score.jpg` |
| 7 | Custom numeric | `07-goal-custom-numeric.jpg` |
| 8 | Checklist | `08-goal-checklist.jpg` |
| 9 | Completion-only | `09-goal-completion-only.jpg` |
| 10 | Goal More options | `10-goal-more-options.jpg` |
| 11 | Editing an existing goal | `11-goal-edit-existing.jpg`, `11b-goal-edit-measurement-change.jpg` |
| 12 | New habit, default | `12-habit-create-default.jpg` |
| 13 | Automatic study habit | `13-habit-automatic-study.jpg` |
| 14 | Sleep | `14-habit-sleep.jpg` |
| 15 | Wake time | `15-habit-wake-time.jpg` |
| 16 | Exercise (asks how often) | `16-habit-exercise-asks-how-often.jpg` |
| 17 | Personal check-off | `17-habit-personal-check-off.jpg` |
| 18 | Optional personal completion | `18-habit-optional-personal-completion.jpg` |
| 19 | Schedule | `19-habit-schedule-selected-days.jpg` |
| 20 | Habit More options | `20-habit-more-options.jpg` |
| 21 | Roadmap related goal | `21-roadmap-related-goal-suggestion.jpg` |
| 22 | Shared weekly objective | `22-roadmap-shared-weekly-objective.jpg` |
| 23 | Daily Capture Goals tab | `23-capture-goals-tab.jpg` |
| 24 | Daily Capture Habits tab | `24-capture-habits-tab.jpg` |
| 25 | Connected progress feedback | `25-connected-progress-feedback.jpg` |
| 26 | Dashboard and cards | `26-dashboard-cards.jpg`, `26b-goal-cards.jpg`, `26c-habit-cards.jpg` |
| 27 | Goal walkthrough | `27-goal-walkthrough.jpg` |
| 28 | Habit walkthrough | `28-habit-walkthrough.jpg` |
| 29 | Phone goal form | `29-mobile-goal-form-default.jpg`, `29b-…suggestion.jpg`, `29c-…scrolled.jpg` |
| 30 | Phone habit form | `30-mobile-habit-form.jpg`, `30b-mobile-habit-form-schedule.jpg` |
| 31 | Reduced motion | `31-reduced-motion.jpg` |
| 32 | Themes | `32-theme-light.jpg`, `32-theme-dark.jpg`, `32-theme-lavender.jpg`, `32-theme-crimson-liquid-glass.jpg`, `32-theme-crimson-reduced-transparency.jpg` |
| — | Clarifications | `goal-clarify-mock-performance.jpg`, `goal-clarify-compound.jpg`, `goal-routine-points-to-habits.jpg`, `habit-clarify-one-time.jpg`, `habit-weekly-total.jpg` |
| — | Widths | `width-320-*.jpg`, `width-768-*.jpg`, `width-1920-*.jpg` (overflow checked at all 9 widths) |
| — | Recordings | `recordings/create-goal-study-40-hours.webm`, `recordings/build-habit-study-6-hours.webm` |

Reproduce with `node scripts/intent/visual-evidence.mjs --base <a main checkout>` and `node scripts/intent/record-workflows.mjs`.

Not covered: every state in every theme (themes were captured on the goal suggestion and a habit), collapsed and expanded sidebars as separate shots, a real phone's on-screen keyboard, and a manual screen-reader pass.

## Known limitations

1. **Week start.** Goals count weeks Monday to Sunday whatever the profile says; habits and the Roadmap follow the profile. Unchanged, to keep historical goal figures; the form shows the exact dates.
2. **Passed deadlines** (behaviour change above) need owner sign-off.
3. **Weekly totals** above one day's maximum read as the default on clients that haven't updated.
4. **"Tomorrow"** in a goal counts from today to tomorrow: the Goals Engine has no single-future-day window.
5. **Subject-specific topics, revision or mocks** can't update automatically (those metrics count every subject); the form asks and offers personal tracking.
6. **Pages read, walking by minutes or steps, the newspaper, answer writing** aren't recorded anywhere, so they're personal progress or check-offs by design.
7. **English only.** Hindi and Hinglish sentences are treated as custom goals.
8. **No progress toast** for Personal Diary saves or Library quick status changes.
9. **Bundle size** grows by 23 to 31 kB on the goals and habits pages (offline reliability chosen over lazy loading).
10. **Open PR #96** (Project Echo) edits `goal-form.tsx`; expect a conflict there. `emptyGoal` and `goalForSave` were added to `lib/goals.ts` exactly as #96 adds them, to keep that file's merge clean.

## Fixed after merge

**The page stopped taking clicks after a goal or habit was saved.** The understood chips under the intention box moved into place with a framer-motion `layout` animation. Inside a dialog, that kept the dialog from finishing its exit: it faded out but stayed over the page, invisible, and took every click until a reload. In the browser runs it happened on Short Term Goals from the first save after typing a sentence key by key, and on My Habits from the second save. Daily Capture wasn't affected, because it removes its goal form outright. The chips now only fade in, which is how `Segmented` was already fixed for the same failure (`ui/misc.tsx`). Two e2e scenarios now save twice in a row, typing key by key, and check that the dialog leaves and the page takes a click. They fail without the fix. The earlier scenarios missed it because they filled the box in one step and reloaded the page between scenarios.

## Delivery

- Pull request: https://github.com/amanjaiman1/OPCivilService/pull/100 (merged into `main` as `b2cec96`). The fix above follows on `fix/intent-dialog-blocks-page`.
- Branch: `feat/intent-intelligent-simplification`, from `main` at `3572d55`.
- Commits, in review order: capability registry → recognition engine and adapters → goals → habits → roadmap → capture and connected feedback → e2e updates → terminology → real-browser polish → browser tests → more feedback surfaces → docs and evidence → fix for the dialog left over the page after a save.
- Recommended review: `docs/intent/IMPLEMENTATION.md`, then `src/lib/intent/` with `tests/intent.test.ts`, then `goal-form.tsx` and `habit-form.tsx` beside screenshots 01–20, then the two behaviour changes in `lib/goals.ts` (`goalWindow`) and `lib/habit-engine.ts` (`targetRange`).
- CI: the "SEO quality" workflow runs on this pull request (it touches `src/app/**`): type check, lint, `npm test` and the local SEO audit, all of which pass here. No workflow runs the end-to-end suites; those results are from this environment.
