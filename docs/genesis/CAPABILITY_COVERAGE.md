# GENESIS — capability coverage

Where everything the old Home did lives now. "Before" is `main` at `24813ef` (`src/app/(product)/(app)/dashboard/page.tsx`, `src/components/dashboard/widgets.tsx`, `roadmap/dashboard-card.tsx`, `habits/habits-panel.tsx`). "After" is this branch.

Checks:

- **unit**: `tests/genesis.test.ts` (28 tests).
- **genesis**: `tests/e2e/genesis.e2e.mjs` (36 scenarios).
- **accounts**: `tests/e2e/accounts.e2e.mjs` (24 scenarios; its route sweep opens Home's How to fill and checks its player at three phone sizes).

| Capability | Before | After | Checked by |
|---|---|---|---|
| Greeting by time of day | Welcome card, four bands ("Burning the midnight oil" before 05:00) | Your World, five phases, each with its own line; updates at the boundary and when the tab returns | unit; genesis (time) |
| Name and date | Welcome card | Your World's top row and greeting; a long name gets a smaller size | genesis (long name) |
| Day of preparation | Welcome card | The ambition sentence, counted as the journal day view counts it | unit (`journeyDay`) |
| Mission | Welcome card | The ambition, two lines at most (one on a narrow phone) | evidence `11-long-name-*` |
| Rotating quotation, when no mission | Welcome card | **Removed.** A line for the time of day instead (the brief asks for no motivational quotations) | — |
| Exam countdown (split-flap) | Welcome card | Your World, top right (top left of the phone strip), compact; rolls once a visit | genesis (exam) |
| Exam day, a passed date, a missing date | "exam day" / "exam passed" under the tiles | Said in words; a passed or missing date links to Settings; no tiles then | genesis (exam); unit (`examState`) |
| "% of preparation time passed" (countdown tooltip) | Tooltip | **Removed.** Elapsed calendar time isn't preparedness | — |
| Log today's study (twice) | Welcome card and Today panel | Your Today's Study row (Record study / Add to today); the next step itself when recording is what matters (a first entry, the evening, continuing the entry); the dock's Log today and Alt+N, unchanged | genesis (Daily Capture, first session) |
| Journal link | Welcome card | The sidebar and dock as before; Explore DoOrDie for a new account; the first-entry moment links to that day | — |
| How to fill | Welcome card, opening Daily Capture's walkthrough | Your World's top row, opening **Home's own walkthrough** (`home`, v1). Daily Capture's How to fill inside Daily Capture is unchanged | accounts (route sweep, player fit); genesis (walkthrough) |
| First-study notice | Separate card (cloud accounts, first week) | The beginning's single step, Record my first study session, by the notice's own rule (no hours, mocks or revision passes). The notice itself is unchanged in the bell and push | unit; genesis (beginning) |
| Study streak, total hours, days studied, average mood | Four tiles | More insights (the same `MetricGrid`); a streak of three days or more is also a Moment of Progress | genesis (More insights) |
| Year of study (heatmap and four figures) | Activity panel | More insights (the same `ActivityPanel`); Study Heatmap link in Your Growth | genesis (More insights) |
| Today's hours against the target | Today panel | Your Today's Study row, with a bar | genesis (Your Today) |
| Today's subjects | Today panel | The Study row's note (top three) | evidence `07-today-*` |
| Today's mood and focus badges | Today panel | **Moved**: the journal day keeps them; the 14-day average mood is in More insights | — |
| Planned for today (Roadmap) | Today panel | The plan row ("Today: …") and the `plan-today` next step, opening the activity in HORIZON | genesis (planned for today) |
| "Accomplished" badge | Today panel | **Moved**: the dock's Logged state and the Day accomplished dialog, both unchanged | dock |
| Revision due, and four topics | Revision panel | Your Today's Revision row (count, overdue, next due) and the `revision-due` step | genesis (revision) |
| Study hours per day, 14 days | Trend panel (bar chart) | Your Growth's Last 14 days (the same `lastNDaysHours`), with the target line | genesis; evidence `08-growth-*` |
| Where the hours went (30 days) | Focus panel (donut) | More insights (unchanged) | genesis (More insights) |
| Mock performance | Mock panel | More insights (unchanged) | genesis (More insights) |
| Short Term Goals | Goals panel (four goals) | Your Today shows the two most urgent (the same `computeGoalProgress` and `byUrgency`, in the Goals page's words); More insights shows the four as before | genesis |
| A goal at its target | "Achieved" badge | The `goal-reached` step (Review the goal) and a Moment of Progress; it is never marked complete for you | genesis (goal); unit |
| This week's plan | `RoadmapWeekCard` (Roadmap users) | The plan row (`ownCounts`), Open plan, or Plan this week with no plan yet | genesis (Your Today) |
| Today's habits, with check-ins | `HabitsPanel` (five rows) | Your Today's My Habits (four rows, My Habits' own `TodayRow`, and "n more today") | genesis (check-in and undo) |
| Coach's read | `CoachNudge`, the first suggestion | The Next Step Engine leads with the coach's suggestions (its ranks, reasons, actions); Not now records the coach's own dismissal; Other suggestions; All suggestions in Study Coach | genesis (Not now) |
| Sleep and health | Nothing on Home (the morning check-in stands before the app) | The My Health row: recorded or not, with no readings; Record sleep opens Daily Capture at Life; the check-in itself is unchanged | genesis (check-in) |
| Performance Review | Not on Home | A Your Growth link; the `review-week` step | unit |
| Focus Mode | Not on Home | The Study row's Focus button, opening the existing workspace | genesis (Focus) |

## New on Home

- The Living Horizon: the hour's light, and this week's recorded days as lanterns.
- One next step, with its reason, Not now and Other suggestions.
- Moments of Progress, from records only.
- Explore DoOrDie for a new account.
- A stage that follows the records: beginning, finding direction, preparation in motion.

## Removed from the code

The old Home's own components, each replaced above:

- `WelcomePanel`, `TodayPanel`, `TrendPanel`, `RevisionPanel` and `CoachNudge` (`widgets.tsx`).
- `FirstStudyEntry` (`page.tsx`).
- `RoadmapWeekCard` (`roadmap/dashboard-card.tsx`).
- `HabitsPanel` (`habits/habits-panel.tsx`).

The rest of `widgets.tsx` (`MetricGrid`, `ActivityPanel`, `FocusPanel`, `MockPanel`, `GoalsPanel`) is unchanged and drawn by More insights.

## Not covered, or covered only partly

- Feature access with a provider that refuses something is unit-tested in the engine; in the browser every feature is open, as the app's only provider makes it.
- Notifications and push are untouched and weren't driven from Home.
- Safari, Firefox and real devices weren't tested.
