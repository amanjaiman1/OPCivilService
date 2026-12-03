# Project ASCEND: UX audit of Short Term Goals (before)

Baseline: `a94ed0a` (main before ASCEND). Audited in a local production build against the mock Supabase, signed in as throwaway synthetic accounts and in the interactive demo. Screenshots and figures: `docs/ascend/evidence/before/` (38 shots, computer 1440×900 and phone 390×844) and `before/measurements.json`, captured by `scripts/ascend/baseline.mjs`.

## What the page asked of a student

| State (computer) | Fields | Choices | Buttons | Page height | Percentages shown |
| --- | --- | --- | --- | --- | --- |
| Landing, populated | 3 | 6 | 28 | 2114 px | 11 |
| Create, recognised sentence (dialog) | 4 | 0 | 7 | 745 px | 1 |
| Goal detail, overview (dialog) | 2 | 8 | 7 | 822 px | 2 |
| Empty account | 0 | 0 | 3 | 802 px | 0 |

On a phone the populated landing was 3130 px tall with 38 buttons, and the first goal sat below the fold.

## Findings

1. **Four summary tiles led the page.** Average progress, active, completed and due soon took the first screen. The goals themselves started below them, so the page opened on statistics rather than on the next thing to do.
2. **Counts mixed two kinds of thing.** Weekly Roadmap objectives and milestones were folded into the Study category and into the tiles, so "Active" counted targets that live and are ticked off in the Roadmap.
3. **A just-created goal looked like a failure.** A weekly study-hours goal created mid-week showed a red "-57 vs pace" straight away, because the engine measures pace from the start of the period. Nothing had gone wrong.
4. **The detail dialog was dense.** Overview, progress, links and notes were tabs inside a modal. A goal with no record yet said "Missed", and focus landed on "Add a step" rather than on the goal.
5. **Pace was said twice.** The card and the detail both showed pace and required-per-day figures in slightly different words.
6. **The empty state had two primary buttons**, and the tile hints were cut off on a phone.
7. **Modals stacked on the page.** Create, edit and detail were dialogs over the list. PR #100 fixed a dialog that faded out but stayed over the page and took every click; the same structure kept that risk.
8. **No single next step.** Nothing on the page said which goal mattered most today or why.

## What already worked and was kept

- The INTENT Engine: one sentence becomes a tracked goal, with one clarifying question when needed, templates, honest personal tracking for what DoOrDie can't see, and a confirmation before the measure of an existing goal changes.
- The Goals Engine's figures (`lib/goals.ts`): every number on the page still comes from `computeGoalProgress`.
- Links to journal days and files, Roadmap references, notes, steps and progress history.

## Not audited

- The HORIZON project: no branch, report or docs exist on the remote, so nothing from it was available to review. The Roadmap files were left unchanged.
- Feature-access toggles per account: the local mock serves one all-access provider, so a goal page with a feature switched off can't be reached in a browser here.
