# Project ASCEND: design system for Short Term Goals

Decide. Begin. Progress. Achieve.

## Structure: one view at a time

`/goals` shows one of three views, each a browser history entry, so Back and Forward move between them inside the page (`components/goals/ascend-app.tsx`):

| View | Address | Purpose |
| --- | --- | --- |
| Achievement Space | `/goals` | The goal in focus, My goals, From your weekly Roadmap, At a glance |
| Goal Workspace | `/goals?goal=<id>` | One goal: progress, what remains, steps, history, links, notes, manage |
| Goal Studio | `/goals?studio=new`, `/goals?edit=<id>` | Decide a goal, or edit one, and Finish |

There are no modals on `/goals` for creating, editing or reading a goal. That removes the overlay class of bug PR #100 fixed. Confirmations (leave without saving, delete) still use the shared confirm dialog. Daily Capture keeps its own goal dialog (`goal-form.tsx`), which renders the same fields and saves through the same saver.

Links from elsewhere still work: `/goals?new=1&intent=…` opens the Studio with the sentence filled in, and `&from=habits` or `&from=wellbeing` makes Finish return there.

## The Achievement Space

- **Hero:** "Short Term Goals", "Small victories. Extraordinary destinations.", "Make today count towards something that matters.", one primary button (New goal) and How to fill.
- **Your focus right now:** one goal, chosen by `chooseFocus` (`lib/ascend.ts`) in this order: target reached, due within 7 days (a deadline or the end of a repeating period), High priority, behind or at risk, then the most urgent, then overdue. The reason is said in words ("This week ends in 3 days."). The goal in focus isn't repeated in the unfiltered list.
- **My goals:** Active · Completed · All goals, "Find a goal…" (names, steps and notes), and Filters (Needs attention, Overdue, Paused, a category, and the sort: most urgent, highest priority, nearest target date, furthest along). Filters in use show as chips that clear one at a time or together.
- **Needs attention:** overdue, missed, or unmeasurable goals always; behind or at risk only once a goal is 2 days old, so a new goal is never flagged on day one. The card says what happened in the goal's own figures and offers Continue working, Update the goal, Adjust the date and Pause. Nothing changes until one is pressed.
- **From your weekly Roadmap:** shared objectives and milestones in their own section, opening the Roadmap. They are not counted with personal goals. With no personal goals yet, open and completed targets show together, since there is no list to switch views.
- **Achievements:** the Completed view, headed "Look how far you've come."

## The Goal Studio

1. "What would you like to achieve?" is the page's heading and its only required input. Templates wait below it until something is typed.
2. "Here's how we'll track it": what is counted, the name, target, time period and how progress moves, each editable in place. "How this goal progresses" explains exactly what counts.
3. More options holds category, priority, deadline, optional steps and notes.
4. The review ("You're creating") says what Finish will save.
5. Finish stays in reach in a sticky bar above the dock: **Finish & create goal** or **Finish editing**.

Finish validates, saves once through the store (`use-goal-saver.ts`, batched writes, a three-way merge over changes made in another tab, read back to verify), returns to where the Studio was opened from, brings the goal into view through any filter, and marks it. The states are Saving, Saved on this device, Synced (only once a sync has confirmed it) and Couldn't save, with Try again. Repeated presses keep one goal. Leaving with unsaved work asks first, whether by Back, Cancel, Escape, a link, the browser's back button or closing the tab. An account switched while the Studio is open is never written to.

## Components

| Component | File | Notes |
| --- | --- | --- |
| AchievementRing | `ascend-achievement-ring.tsx` | Shows the real percentage, uncapped (120% when 48 of 40 hours are done). Eases from its last drawn value, remembered per goal, so it never re-animates from zero on each render. Drawn at once with reduced motion. |
| StatusPill | `ascend-parts.tsx` | "Not started", "No record yet" and "Not done yet" use a calm tone, never alarm red. |
| AscendBar, StepBar | `ascend-parts.tsx` | Progress bars for amounts and for checklists. |
| ProgressUpdater | `ascend-parts.tsx` | Update progress: a new total or +N, then save. Two presses. A same-day update replaces that day's. |
| Celebration | `ascend-celebration.tsx` | "You did it." / "Another promise to yourself, fulfilled." Shown once, with Undo. |
| AscendMark | `ascend-illustration.tsx` | The hero's rising-steps mark. |
| GoalStudioFields, GoalReview | `goal-studio-fields.tsx` | The INTENT form, shared by the Studio and Daily Capture's dialog. |

## Tokens, themes and motion

All colours come from the theme variables (`--card`, `--ink`, `--accent` and the rest) through local `--a-*` aliases in `ascend.module.css`. Lavender, Light, Dark and Crimson Liquid Glass each draw the page in their own colours. Reduced transparency and lite graphics make the glass surfaces solid. With reduced motion nothing on the page animates.

## Layout

Grids use `minmax(0, 1fr)` so long titles wrap instead of widening the page. Checked with nothing scrolling sideways at 320, 375, 390, 430, 768, 1024, 1280, 1440 and 1920 px, and on short screens (375×667, 1280×720). The Finish bar sits above the dock using `--bottom-nav-h`, which now includes the Crown's rise.

## Accessibility

The Studio's question is the page's `h1`. Every view has a labelled landmark. Goal titles are buttons named "Open goal: …". Step ticks are `role="checkbox"`. Status is never colour alone. Save states are announced through `role="status"` and problems through `role="alert"`. Touch targets are at least 44 px on phones.
