# Project ASCEND: final report

Short Term Goals (`/goals`), regenerated. Baseline `a94ed0a`; the branch `feat/project-ascend-short-term-goals` was brought up to date with main at `2be0977` (PR #111, the Crown dock) before the final test run. Nothing is merged or deployed.

Companion documents: [UX audit](UX_AUDIT.md), [design system](DESIGN_SYSTEM.md), [capability coverage](CAPABILITY_COVERAGE.md).

## What changed

- **One view at a time instead of dialogs.** `/goals` is now the Achievement Space, a Goal Workspace (`?goal=<id>`) or the Goal Studio (`?studio=new`, `?edit=<id>`), each a history entry. No create, edit or detail modal sits over the page, which removes the overlay class of bug PR #100 fixed.
- **A single next step.** "Your focus right now" picks one goal by a fixed rule (`chooseFocus`) and says why. The four summary tiles moved to a small "At a glance" at the bottom.
- **The Goal Studio.** "What would you like to achieve?", then "Here's how we'll track it", More options, a review, and Finish & create goal / Finish editing in a sticky bar above the dock.
- **One save path.** `use-goal-saver.ts` validates, writes once in a batch, merges over changes made in another tab, reads the goal back, and reports Saving, Saved on this device, Synced or Couldn't save. Synced is shown only after a sync confirms it.
- **The INTENT Engine is unchanged.** Its form logic moved out of `goal-form.tsx` into `use-goal-draft.ts` without behaviour changes, and both the Studio and Daily Capture's dialog render it through `goal-studio-fields.tsx`.
- **Honest figures.** The ring shows the real percentage, uncapped. A goal under 2 days old isn't flagged as behind. "Not started" and "No record yet" are calm, not red.
- **Weekly Roadmap targets** have their own section, aren't counted as goals, and open the Roadmap.
- **Walkthrough v3**, Decide · Begin · Progress · Achieve, on an isolated replica.
- **Return to origin:** goals started from My Habits or My Health go back there after Finish (`&from=habits`, `&from=wellbeing`).

## Files

New: `src/lib/ascend.ts`; `src/components/goals/ascend-*.tsx`, `ascend.module.css`, `goal-sections.tsx`, `goal-studio-fields.tsx`, `use-goal-draft.ts`, `use-goal-saver.ts`; `tests/ascend.test.ts`; `tests/e2e/goals.e2e.mjs`; `scripts/ascend/{lib,baseline,evidence}.mjs`; `docs/ascend/`.

Changed: `src/app/(product)/(app)/goals/page.tsx` (now a Suspense wrapper around `AscendApp`); `src/components/goals/goal-form.tsx` (Daily Capture's dialog, shared fields); `src/components/intent/intent-ui.tsx` (three optional props, backward compatible); `src/lib/intent/recognize.ts` (`&from=habits` appended to the habit-to-goal link); `src/app/(product)/(app)/wellbeing/page.tsx` (`&from=wellbeing`); `src/lib/walkthroughs/{registry,schema,definitions,outcomes,contracts}.ts`; `tests/e2e/{intent,accounts}.e2e.mjs` (new labels, same checks); `package.json` (`test:e2e:goals`); `docs/interactive-walkthroughs-coverage.md`.

Removed: `goal-card.tsx`, `goal-detail.tsx`, `weekly-goal-list.tsx` (only `/goals` used them).

Not touched: the dock, sidebar, themes, auth, sync, the store's data model, the Goals Engine (`lib/goals.ts`) and the Roadmap.

## Before and after

From `evidence/before/measurements.json` and `evidence/after/measurements.json`, computer 1440×900 unless noted.

| | Before | After |
| --- | --- | --- |
| Populated landing: buttons | 28 | 24 |
| Populated landing: percentages shown | 11 | 7 |
| Populated landing: page height | 2114 px | 1970 px |
| Phone landing: buttons / height | 38 / 3130 px | 24 / 2895 px |
| Create a goal: required input | 1 sentence | 1 sentence |
| Recognised sentence: fields shown | 4 | 4 |

Update progress on a goal you track takes 2 presses from its card (checked in the goals suite); the baseline's count wasn't recorded.

The Studio is a page, so its measured height includes the hero, the review and the Finish bar and isn't comparable with the old dialog's height.

The 15-second goal is a design target, not a measured claim. The goals suite types a first goal key by key and finishes it; nothing timed real students.

## Data integrity

- One goal per Finish, however many times it's pressed (checked).
- An edit keeps the goal's id, history, steps, notes and links (checked).
- An edit is merged over a change made in another tab, and a goal deleted in another tab isn't written back (checked).
- A refused write keeps everything on screen and offers Try again, which saves once (checked).
- An account switch writes nothing to the next account (checked).
- The demo writes nothing to this browser's storage (checked).

## Test results

All run on this branch, Chromium, local mock Supabase.

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean |
| `npm run check:classes` | clean (674 files) |
| `npm test` | 1075 / 1075 |
| `npm run build` | passes |
| `npm run test:e2e:goals` | 34 / 34 |
| `npm run test:e2e` | 24 / 24, plus `--phase-01` and `--web-route-smoke` |
| `npm run test:e2e:intent` | 18 / 18 |
| `npm run test:e2e:theme` | 16 / 16 |
| `npm run test:e2e:dock` | 21 / 21 |
| `npm run test:e2e:diary` | 30 / 30 |
| `npm run test:e2e:echo` | 25 / 25 (Firefox and WebKit not installed: not run) |
| `npm run test:e2e:loaders` (not in the required list) | **22 / 23: see Known issue** |

## Known issue: a brief loader on the way to Goals

`test:e2e:loaders`, "a quick page change shows nothing", fails on this branch and passes on main. Going from another page to `/goals` now shows the route's Three-Body loader for about 300 ms.

Cause, measured with a probe: no network request and no long task happens after the click. The only difference is that `/goals` now has its own stylesheet (`ascend.module.css`, in a 12 kB gzipped chunk), and the page waits for it to load before it appears. The Personal Diary on main behaves the same way for the same reason (its `diary.module.css`): the probe shows the same loader when going to `/diary` on main.

Possible fixes, each with a cost, left for review:

1. Load the goals stylesheet with the app's layout, so it's already there: about 12 kB more CSS on every page.
2. Move the page's styles into shared global CSS: the same cost, and less local.
3. Accept the loader on Goals as the diary already has it, and change the test's page: weakens a check, so not done here.

## Evidence

- `evidence/before/`: 38 screenshots and `measurements.json` from the baseline.
- `evidence/after/`: every state at 1440×900 and 390×844, the Finish transition frame by frame, `themes/` (four themes and reduced transparency, computer and phone), `widths/` (320 to 1920 px and short screens), `video/` (the beginner's journey, computer and phone), `measurements.json`, and `checks.json` / `checks-themes-widths-video.json` (nothing scrolls sideways: 24/24 and 43/43; Finish and New goal in reach: 8/8 and 11/11; no page errors).

## Performance

| | Main | ASCEND |
| --- | --- | --- |
| `/goals` page JS | 34.5 kB | 60 kB |
| `/goals` first load JS | 356 kB | 397 kB |
| `/goals` page stylesheet | none of its own | 12 kB gzipped |

The page does more on its own (Studio, workspace, ring, celebration), which is where the extra 25 kB comes from. Every figure is still the Goals Engine's; no computation was added to it.

## Limitations

- Goal periods keep the engine's Monday-to-Sunday weeks.
- The 2-day grace before "behind" applies to the Needs attention callout and filter only; the engine's own health figure is unchanged.
- HORIZON: no branch, report or docs exist on the remote, so it couldn't be taken into account.
- Feature access per account can't be exercised locally (one all-access provider).
- Return to My Health uses the same path as My Habits, which is tested; My Health itself isn't driven in the browser suite.
