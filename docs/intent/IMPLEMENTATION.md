# Project INTENT: implementation

**You decide what to achieve. DoOrDie handles the tracking.**

Creating a goal or a habit used to start with how it is measured: a sixteen-option "What feeds it" dropdown for goals, and an Automatic / Hybrid / Manual choice with four source cards for habits. Project INTENT starts with what the student wants ("Study 40 hours this week"), suggests the existing configuration that tracks it, and says in one sentence how progress will move. Every earlier capability is still there, behind "Change" and "More options". No metric, record type or storage format changed.

Documents in this folder:

- `IMPLEMENTATION.md`: architecture, data compatibility, connected progress, walkthroughs, performance, privacy (this file).
- `TRACKING_CAPABILITIES.md`: the capability registry, recognition rules, and how to add a metric.
- `UX_VOCABULARY.md`: the student-facing words.
- `USAGE_INVENTORY.md`: every surface inspected and its status.
- `FINAL_REPORT.md`: results, measurements, evidence, limitations, delivery.
- `evidence/`: real-browser screenshots, recordings and `measurements.json`.

## Architecture

```
src/lib/intent/
  types.ts         IntentResult, recognition states, answers, plan field types
  text.ts          normalising; quantities, clock times, periods, deadlines, schedules
  labels.ts        period labels (a leaf, so cards don't load the parsers)
  activities.ts    ordered activity rules; also used by the Habit Engine's suggestConnection
  subjects.ts      matching to the student's own subjects, by id
  capabilities.ts  the tracking capability registry (goals and habits)
  recognize.ts     recognizeIntent / resolveIntent: words → suggestion, or one question
  goal-adapter.ts  GoalPlan ⇄ Goal; periods; explanations; status words; progress sentence
  habit-adapter.ts HabitPlan ⇄ HabitInput; habit templates
  templates.ts     goal templates
  impact.ts        what a save moved, measured before and after
  related.ts       which goal a Roadmap item may belong to
src/components/intent/
  intent-ui.tsx    intention box, understood chips, clarification, templates, choices, tracking note, More options
  progress-feedback.ts  progressBefore / progressSince for save toasts
```

The INTENT Engine is not a third engine. It never computes progress: `computeGoalProgress` and the Habit Engine still do, from the records. It only proposes configurations and words.

### Recognition

`recognizeIntent(text, ctx)` is pure and deterministic. It reads a bounded string (200 characters) with regular expressions, in an order that stops words being read twice (deadline before quantities, so "in 40 days" is never a target of 40 days). The result holds the activity, a tidy title, the amount, the time period or schedule, the subject id, the goal or habit configuration, what is still missing, which values are defaults, an optional question, and an optional plain note. See `TRACKING_CAPABILITIES.md` for every rule and question.

Four states, no invented confidence numbers: **recognized**, **clarify**, **custom**, **unsupported**. Ambiguity is always a question: two subjects, a range of targets, two activities in one sentence, mock "performance", "master Polity" with no percentage, walking by minutes, a one-time target typed as a habit, a routine typed as a goal.

`resolveIntent` re-reads the text with every answer given so far, but applies an answer only while its own question is being asked, so a stale answer can't leak into a new sentence.

### Explicit choices win

Both forms keep a set of fields the student set by hand (`explicit`). Each keystroke re-runs recognition and `planFromIntent` / `habitPlanFromIntent` updates only the other fields. The name follows the sentence until it is edited; changing the target or period swaps the number or phrase inside a name the engine wrote, never inside one the student wrote.

### Goals

`GoalPlan` is what the form holds; `goalFromPlan(plan, base, today)` writes the `Goal` the Goals Engine has always read, on top of the goal being edited, so id, status, created day, readings, notes, links and files are carried over untouched.

Time periods:

| Choice | Saved as | Meaning |
|---|---|---|
| Today / This week / This month / This quarter | matching horizon + deadline = the period's last day | One time; answerable by the period's end |
| Every day / week / month / quarter | matching horizon, no deadline | Starts again each period (the old behaviour of a horizon) |
| By a date | `Long-term` + deadline | From the day it was set to the date |
| No end date | `Long-term` | Since it was set |

An edited goal whose horizon and deadline match no choice exactly is shown "as saved" and stays exactly so unless the student picks a period.

Goal kinds are read from what a goal already stores (`goalTypeOf`): a hand-tracked goal with no target is "Just mark it complete"; with a target it is "Your own progress"; `milestones` is "Steps to complete". Completion-only goals show **Not done yet** and a **Mark complete** button and never a percentage. Subject completion ("Complete Modern History") is saved as something to complete, with **Break into steps** offered, including chips for the subject's own topics; steps are never invented.

Editing never re-reads the title. Changing the type (or the subject of a subject goal) shows the current figure under both measures and requires ticking "Change how it's measured" before Save.

### Habits

`HabitPlan` replaces the old `tracking: auto | hybrid | manual` with `mode: records | self` and `alsoManual`. `planToInput` writes the same `HabitInput` the store has always taken: `allowManual` is set only for record-based habits that aren't weekly totals, exactly as the engine honours it. Targets show as sentences in the student's units (screen time in hours, stored in minutes; bedtimes in their clock, stored as minutes after noon). "How often?" is asked for activities with no natural daily rhythm (exercise, walking, running, meditation, topics, revision, planned activities) and defaults to every day otherwise, shown as a suggestion.

Editing a manual habit offers **Let DoOrDie track this for you** with the reason from the same rules (`suggestConnection`), sets it up in the form, and shows the streak before → after in the preview; nothing changes until Save.

### Roadmap

`relatedGoalFor(item, goals, subjects)` suggests an active goal only on real evidence: the same subject (+3) and shared meaningful words (+1 each, filler like "complete" and "chapter" excluded), at least 3 points, with no tie. The item form offers **Link to this goal**, **Choose another goal**, **Keep separate**. Weekly objectives and milestones say they also appear in Short Term Goals, which is how the app already works (one record, `weekly-goal-items.ts`). In the journal's weekly targets, an item matching a logged topic asks "Did you also finish this objective?"; "Yes, mark it done" makes the same conflict-checked change as the checkbox.

## Connected progress

`progressFeedback(before, after, date, today)` measures every active, automatically tracked goal with `computeGoalProgress`, and every record-based habit with `evaluateDay` / `evaluateWeek`, on the store as it was just before a save and as it is after. Only real differences are reported, newly reached targets first, at most three lines plus "and N more":

```
Your progress
Study 50 hours this week: 17.5 → 18.5 of 50 hours
Daily study: 6 h of 6 h · completed
```

- Nothing is stored or added up, so a record can't count twice. One journal day moves the weekly goal and the daily habit and is still one journal day (tested).
- A retry, an unrelated edit or a habit that was already kept says nothing.
- A correction downwards is neutral: "now 28 of 40 hours after the correction".
- A sync from another device triggers no toast: only the save handlers call it.

Wired into the journal composer, Daily Capture, My Health, Revision, Mock Tests, Library, Current Affairs and the Mistake Tracker, through the existing toast (which gained optional `lines`).

## Data compatibility

- **No schema change, no migration, no new persisted field.** Goals, habits and plans save exactly the fields they always had. Older devices read everything written here.
- **Existing records are never reinterpreted.** `planFromGoal → goalFromPlan` and `planFromHabit → planToInput` return the saved values unchanged (tests: `editing keeps every saved field…`, `an existing habit round-trips…`).
- **Two deliberate behaviour changes, both tested and isolated:**
  1. `goalWindow` (`lib/goals.ts`): a recurring goal whose deadline fell before the current period began is judged over the period its deadline closed, instead of the current one. Before, "40 hours this week" read next week's hours (and showed missed) once the week ended. It affects only goals with a passed deadline; goals with no deadline or a running one read exactly as before. **Owner sign-off requested.**
  2. `targetRange` (`lib/habit-engine.ts`): a weekly-total habit may have up to seven days' worth of the daily maximum. An older client still on the previous version would read such a target as the metric's default until it updates.
- **Sync, backups, Data Guardian:** no format changed, so merge, snapshots, export/import and recovery are unaffected. The accounts end-to-end suite (24 scenarios, including offline edits on two devices, wiped storage, empty-backup restores) passes.
- **Demo:** the new forms run in the demo against the sample account; the INTENT e2e checks nothing created there reaches browser storage.
- **Week start:** the Goals Engine's weeks are always Monday to Sunday; the Habit Engine and Roadmap follow the profile's week start. This existing difference is unchanged (changing it would move historical goal figures). The goal form shows the exact dates of "This week" so the window is never a guess.

## Walkthroughs

The goals and habits walkthroughs were rebuilt for the new forms and bumped to version 2, so people who finished version 1 are offered them again without anything auto-replaying (existing rule: an updated version is offered, not forced). Replicas, scripts and outcomes use the real engine: the goal walkthrough types "Study 40 hours this week", shows the engine's understood chips, and its "current progress" line is `progressSentence` on the goal `goalFromPlan` would save, measured by `computeGoalProgress` on the example world (test: `the goal form's live reading is the measured progress of the goal it would save`). The habit walkthrough demonstrates "Let me also mark it done myself". Field contracts point at the new labels, so a future form change breaks the contract test. Daily Capture text and the ecosystem's "Updates automatically" label follow the vocabulary. Simulations never write a record (existing isolation tests pass).

## Performance

- Recognition: about 38 µs per sentence (20,000 runs, this sandbox's CPU); it runs on each keystroke with no debounce needed.
- Save impact: about 4.4 ms on a two-year account (700 journal days, 700 My Health days, 12 goals, 12 habits).
- First-load JavaScript (Next build, against the base commit): `/goals` 321 → 352 kB, `/habits` 248 → 271 kB, other app pages +3 to +8 kB (the shared rules and registry). The forms are deliberately loaded with their pages: a lazily loaded form failed the accounts suite's "phone goes offline, then adds a habit" scenario, so it was reverted. The always-loaded Habit Engine uses the small rules module, not the full registry; cards name periods without loading the parsers.

## Privacy

Recognition reads only the sentence being typed, the student's subject names and the daily hour target. No network request, no model, no analytics or error-report payload contains the sentence. Diary goals use only the count of entries. Health habits treat a missing reading as missing, never zero.
