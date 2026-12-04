# GENESIS — the Next Step Engine

`src/lib/genesis/next-step.ts` picks Home's one next step. It is pure and deterministic: the same records at the same time always give the same step. It runs on the device and calls no service.

It is not a second coach. Home contributes the day's own facts: a first entry, today's revision and planned work, a goal at its target, habits still open, and recording the day. Once an account is established it takes the Study Coach's suggestions as the coach makes them (`buildRecommendations`, `visibleRecommendations` in `lib/coach.ts`), with their ranks, reasons, actions and dismissals.

## Inputs

`NextStepFacts`, read by `components/dashboard/genesis/use-home-model.ts` from the store through each module's own engine:

| Fact | From |
|---|---|
| Study today, the last 14 days, days studied, study on record | journal selectors (`lastNDaysHours`, `currentStreak`); mocks; revision passes |
| Revision due and overdue | revision items (`nextDue`), as the queue counts them |
| Planned work | `activePlans`, `currentPlans`, `ownCounts` (Roadmap) |
| Goals | `computeGoalProgress`, `byUrgency`, `readyToComplete` (Goal Engine) |
| Habits | `todayHabits`, `summarizeToday` (Habit Engine); "open by hand" means no record behind the habit |
| Health | whether last night's sleep is recorded (no readings) |
| Last week's review | `reviewPeriods`, `findReviewFor` (Performance Review) |
| The coach | its suggestions still showing, and the ids of every suggestion it made today |
| The hour | `phaseOf(new Date())`: dawn 05–07, morning 07–12, afternoon 12–17, evening 17–21, night 21–05 |
| The stage | `homeStage`: beginning, direction or motion (below) |
| Access | `canAccessFeature` for each step's feature |
| Put off here | Home's own steps put off with Not now on this device, with their fingerprints |

**Stage** comes from records, never from the account's age:

- **Beginning**: no study on record (hours, mocks or revision passes), and no plan or goal.
- **Direction**: some study, under seven days of it, and fewer than two of these in use: a plan, a goal, a habit kept by hand, a revision queue.
- **Motion**: seven days of study, or two parts of the system in use.

The coach's suggestions join only in motion. Before that, its early suggestions ("bring a subject back into the week" on day one) aren't yet meaningful. They stay on the Study Coach page.

## Candidates

Ranks share the coach's 0–100 scale. "Calm" steps may lead at night.

| Step | When | Rank | Calm | Action | Not now holds while (fingerprint) |
|---|---|---:|:---:|---|---|
| `first-entry` | No study on record | 100 | yes | Daily Capture: Record my first study session | the day |
| `coach:<id>` | Motion, the coach is open to the account, and the coach shows the suggestion | the coach's (50–99) | sleep only | the coach's own action; its "Log today's study" opens Daily Capture in place | the coach's fingerprint, recorded as the coach's own decision |
| `record-today` | Evening or night, study on record, nothing recorded today | 90 at night, 72 in the evening | yes | Daily Capture | the day |
| `revision-due` | Something due, unless the coach has its own overdue-revision suggestion (shown or decided) | 86 with overdue items, 82 otherwise | no | Start revision | the day and the count |
| `plan-today` | Open activities dated today in an active plan | 80 | no | Open the activity, or today's plan | the day and the items |
| `goal-reached` | An active goal measured from records at its target | 78 | no | Review the goal | the goal and its period |
| `continue-entry` | Some hours today, under the target, from the afternoon | 70 in the evening and at night, 64 otherwise | yes | Daily Capture | the day and the hours |
| `habits-pending` | Habits kept by hand still open today | 68 in the evening and at night, 62 otherwise | yes | Go to today's habits (scrolls) | the day and the habits |
| `week-activities` | This week's plan has open activities, none dated today, before the evening | 56 | no | Open this week's plan | the day and the counts |
| `first-plan` | Direction, and no plan | 40 | no | Plan my week (the Planning Studio) | the week |
| `first-goal` | Direction, and no goal | 38 | no | Set a goal (the Goal Studio) | the week |
| `first-habit` | Direction, and no habit | 36 | no | Build a habit (the Habit Studio) | the week |
| `review-week` | Motion; last week had study and has no finished review | 34 | no | Write the review | the week |
| `explore-progress` | Direction, two days or more recorded | 30 | yes | See my progress (scrolls) | the day |
| `sleep-record` | Dawn or morning, sleep is tracked, last night isn't recorded, study on record | 24 | yes | Daily Capture at Life | the day |

The coach's ranks, for reference: overdue revision 90–99, last week's open activities 80–89, a neglected subject 70–90, days not logged 75, a goal behind 72 (at risk 58), behind the week's pace 60–80, a slipping habit 60–70, short sleep 55 and up, mocks 52–67.

## How one step wins

1. The highest rank wins. Equal ranks go by id, so the order never wobbles.
2. **At night only a calm step can lead**: recording the day, continuing the entry, a habit, or sleep. Study pushes wait under Other suggestions, still a press away. With nothing calm left, Home says the day is done.
3. **Other suggestions** are the next three, shown at night too, with a link to all the coach's suggestions.
4. **Nothing relevant means no step.** In the day Home says "You're up to date."; at night "Today is recorded." or "The day is done." Nothing is made up.

Why this order:

- **The first entry comes first.** Until something is recorded, nothing else on Home means anything.
- **Recording leads at night** (rank 90, and the calm rule), because the evening is when the day gets recorded, and late night is no time to start revising.
- **Revision (82–86, or the coach's 90–99) before planned work (80) before a met goal (78).** Revision slips with every day it waits; a plan dated today is a commitment with a date; a goal at its target is good news that can wait an hour.
- **The coach's suggestions keep the coach's own ranks**, so Home and the Study Coach never disagree about what comes first.
- **Continuing the entry and habits (62–70) sit below dated work.** They're the day's routine, and they rise in the evening, when they matter most.
- **The week's activities (56) only when nothing is dated today**, so Home doesn't say both.
- **Setting up (30–40) appears only while finding direction**, and below anything real. It is never shown as a list of homework, only as one step at a time.
- **The review (34) and sleep (24) come last.** They're worth doing but rarely urgent, and the morning check-in has just asked about sleep.

## Not now

There are two kinds, so each module keeps its own decisions:

- **A coach suggestion** is dismissed the way the Study Coach dismisses it (`recordCoachDecision`, status `dismissed`, with its fingerprint). It stays away on Home and on the Study Coach page while its evidence is the same, synced to every device.
- **One of Home's own steps** is put off on this device only (`components/dashboard/genesis/home-memory.ts`, key `upsc-chronicle-home:<account>`), with its fingerprint. It comes back when its facts change: a new day, another topic due, an hour more recorded. Notes older than 21 days are dropped. Sign-out removes the key, it's never synced, and in the demo it lives in memory only.

## Access

A step whose feature the account can't open is never offered. The coach's own steps are checked by the page their action opens, and none appear when the Study Coach itself isn't open to the account.

## What it never does

It never acts by itself. Every step is a link, Daily Capture opened in place, or a scroll to a part of Home. It writes nothing; the only writes behind Home's controls are Not now's two kinds of note, and a habit check-in through My Habits' own row.

## Tests

`tests/genesis.test.ts` covers the phases and their boundaries, each reader, the stages, every rule above (first entry, the coach's place, revision's wording, the night rule, Not now's fingerprints, access, the coach's Log today opening Daily Capture, the documented order, the quiet states, determinism), Moments of Progress and the road's geometry. `tests/e2e/genesis.e2e.mjs` drives the same rules in the browser on synthetic accounts.
