# Echo Continuity · 01 · Architecture

Continuity is a read-only layer over the records NEXUS already keeps. It adds
no store, no collection and no sync. Every write still goes through the
actions that existed before: Echo's review and Confirm, Focus, and the pages'
own forms.

## The flow

```
the account's records (the store's arrays: journal, subjects, revisions, plans, goals, habits, Focus, the Coach's log)
  → buildContext()          one account, one day, what may be read          lib/continuity/context.ts
  → evidence selectors      bounded reads by id, shared by everything below lib/continuity/selectors.ts
  → intelligence            prioritize(), dailyBriefing(), learningSummary() priority.ts, briefing.ts, learning.ts
  → Recommendation / LearningSummary, each with its EvidenceRef[]           types.ts
  → Echo's presentation     the home's briefing, the Learning Map, answers  components/continuity, components/echo
  → the trusted actions     Echo's review and Confirm, Focus, a page, the Coach's decision log
```

Nothing between the first and the last line writes. The only thing
Continuity itself records is the student's decision about a recommendation
("Not now", accepted), and it does that through the store's existing
`recordCoachDecision`, into the Study Coach's own log.

## Where the code is

| Path | What it holds |
|---|---|
| `src/lib/continuity/types.ts` | The contracts: `ContextSnapshot`, `EvidenceRef`, `Provenance`, `EchoAction`, `Recommendation`, `LearningSummary` (with `SubjectLearning`, `TopicLearning`, `Measure`), `ActionOutcome`, and (re-exported from Phase 02's planner and Foresight) `PlanProposal`, `ScenarioResult` |
| `context.ts` | `buildContext()`: scope, day and week, sync and provenance, features, permissions, availability, what was withheld, source versions, and the records it may read |
| `fingerprint.ts` | A key per source collection (FNV-1a over the fields the intelligence reads), cached per array |
| `selectors.ts` | Completions, revision passes and recall by topic id; the last recorded day; the revision workload; the Roadmap's open commitments; goal progress; continuing a subject; `memo()` |
| `priority.ts` | The five-class priority engine |
| `briefing.ts` | The daily briefing |
| `learning.ts` | Learning states and measurements |
| `lifecycle.ts` | Decisions about recommendations: `withDecisions`, `decisionFor`, `stillCurrent` |
| `src/components/continuity/*` | The shared component language (see [03-ux.md](03-ux.md)). Presentational only; no Echo imports |
| `src/components/echo/use-continuity.ts` | The context as Echo's workspace reads it, and the "Not now" and accept handlers |
| `src/components/echo/echo-learning.tsx` | The Learning Map inside Echo's workspace |

The library lives outside `src/lib/echo` on purpose. `tests/echo-isolation.test.ts`
forbids any module outside Echo's own components from importing Echo's
engine, even for types. Continuity is read by NEXUS's awareness
(`src/lib/nexus`) and could be read by Home, so it imports nothing of Echo's.

## Contracts, and what was reused rather than copied

- **`EchoAction`** was NEXUS's (in `lib/nexus/awareness.ts`). It moved to
  `continuity/types.ts` and is re-exported from where it was, so every
  existing import still works. It gained one kind, `map` (the Learning Map,
  optionally on a subject).
- **`Recommendation`**: NEXUS had a small one (`id`, `title`, `reason`,
  `action`). It is replaced by Continuity's, which carries a list of actions,
  its class, its evidence, its evidence key and the student's decision.
  `recommendations()` and `suggestionCards()` keep their names and return the
  new shape; there are no two versions.
- **Decisions** are the Study Coach's `CoachDecision` records, in the same log
  (`coach.decisions`, synced with the account). A recommendation that stands
  on one of the Coach's keeps the Coach's id and evidence key, so one decision
  holds in both places, and the Coach's History tab lists Echo's decisions
  with its own.
- **`ActionOutcome`** is Echo's execution report status with NEXUS's
  `ProgressFeedback`; nothing new is measured.
- **`PlanProposal`** and **`ScenarioResult`** were types only in Phase 01.
  Phase 02 builds them (`planner.ts`, `foresight.ts`, below); `types.ts`
  re-exports them from there.

## The context

`buildContext(input)` takes the store's own arrays and returns a
`ContextSnapshot`. Nothing is copied: `ctx.records.journal` is the store's
array. Filtered collections (live plans, visible goals, Focus records) are
cached per source array, so an unchanged collection keeps its identity.

| Part | Contents |
|---|---|
| `scope` | `accountId` and mode: `cloud`, `local`, `demo` or `sample` |
| `phase` | `loading` until the store has hydrated; nothing is worked out until `ready` |
| `day` | today, yesterday, the time zone (the profile's, else the device's), the week's first day and the week |
| `sync` | state, provenance and the words to show (below) |
| `features` | journal, subjects, revision, roadmap, goals, Focus, Coach, My Health; a closed feature's collection is empty in the context |
| `permissions` | `health`: Echo's permission for this sitting, and My Health open as a feature |
| `availability` | minutes the student said they have, as an estimate |
| `withheld` | goals left out because they're read from My Health (no permission) or counted from the Personal Diary (never read) |
| `versions` | one key per source and one for all of them with the account, day, permissions and features |
| `records` | journal, subjects, revisions, live plans, active visible goals, habits, Focus records, the Coach's log, and the collections goals are measured from |

The Personal Diary (`reflections`) and files are not in the context at all.
My Health's readings (`lifeLog`) are there only with the health permission,
and only for measuring health goals: no recommendation reads them.

### Provenance

| Situation | State | Provenance | Shown as |
|---|---|---|---|
| Demo, or Discover's sample | `sample` | `local` | Sample records in this tab |
| A local-only account | `device` | `local` | Kept on this device |
| Signed in, in step | `synced` | `verified` | Up to date |
| Signed in, a save pending or syncing | `pending` | `local` | Saved on this device, syncing |
| Offline | `offline` | `local` | Offline: showing what's on this device |
| Sync held, failed or outdated | `paused` | `local` | Not syncing just now: showing this device's copy |

A student's own figure ("I have 45 minutes") is an `estimate`, something taken
as given is an `assumption`, and anything not recorded is `missing`. Missing
is never turned into zero: a measure with nothing to measure against is
`unavailable`, with the reason.

## When it is worked out again

The result for a context is cached by `memo()`, a tree of `WeakMap`s keyed by
the source arrays, a stable object for the day, and a key for the rest
(phase, versions, availability, provenance). The store replaces an array when
it changes, so:

| Event | Why it is seen |
|---|---|
| A journal change, Focus credit, revision done, topic renamed or deleted, Roadmap change, goal change | that collection is a new array, with a new version key |
| Another device's sync, a restored backup | both arrive through `applyCloudSnapshot`, which replaces the arrays |
| The day rolling over | `useToday()` changes at midnight; the day is part of every key |
| A permission or a feature | part of the context's key |
| Another account | Echo's provider is keyed by the account, so its controller and hooks start again; the account is part of the key |
| A keystroke in the composer | none of the above: the hook's `useMemo` doesn't run, and if it did, every `memo()` would hit |

`npm run continuity:bench` measures the briefing and the Learning Map
together. In this sandbox, on a heavy synthetic account (730 journal days,
1000 topics, 600 revision items, 52 weekly plans, 12 goals) they take a median
of 12.6 ms after a change (slowest 23.6 ms) and 0.31 ms when nothing changed.
On the demo's sample: 3.2 ms and 0.05 ms. The figures vary a little from run
to run.

While the store hydrates, `phase` is `loading`: the briefing says the records
are loading, the Learning Map shows the app's wait, and `prioritize()` returns
nothing, not even a first step. A blank store is never read as an empty
account.

## Integration

| With | How |
|---|---|
| **Echo's answers** (`lib/nexus/awareness.ts`) | Every answer that is about progress or what's next builds the same context (`contextFor`) and reads the same selectors: what to do next, what's completed, what's pending, where a subject was left, a subject's preparation, due and overdue revision, and why a suggestion is relevant. The controller passes the home's scope (sync, features) and the recommendation on screen, so a typed question agrees with the briefing. |
| **Echo's home** | The suggestion cards are the briefing (`dailyBriefing`); see [03-ux.md](03-ux.md). |
| **Study Coach** | Its rules are reused, not copied: `carryRecommendation`, `coachWeeks` and `goalRecommendation` were extracted from `buildRecommendations` as exported functions, which still calls them; its output is unchanged (F20). Its decisions log is shared. Its route, its tabs and its History are untouched. |
| **Mentor / briefing** | The Coach's daily briefing (`coach.briefings`) is not read: it is the Coach's own text, not a record. |
| **Home (Genesis next step)** | Home keeps its own Next Step Engine (`lib/genesis/next-step.ts`). It takes the Study Coach's recommendations with their decisions, as Continuity does, so a "Not now" on a Coach-backed suggestion in Echo is respected on Home and the other way round. Home's own steps (first entry, recording the day, habits, night-time calm steps) and their put-off state on the device are Home's, and Continuity doesn't read them. Making Home draw from `prioritize()` is a Phase 02 decision (see the handoff). |
| **Revision Tracker, Home's revision count** | They count every queue item. Continuity leaves out items whose topic or subject is gone, and says how many. With no such items the counts agree. |
| **Focus** | A Focus action is `prepareFocusPreset()` and opening Focus once Echo has closed. Nothing starts by itself. Discover's sample never prepares the account's Focus. |

## Phase 02: Project HORIZON (planning, recovery, what-if)

HORIZON adds three things to Echo's workspace: a **planner**, a **comeback**
(picking up after days with nothing recorded) and **Foresight** (what if).
All three read the same `ContextSnapshot` and share one capacity engine. None
writes. A plan the student chooses to save becomes Echo's ordinary review,
approval, execution and read-back; a what-if is never saved at all.

```
the student's own time (said to Echo, this sitting only)   + the context (Phase 01)
  → availability.ts      the time per day, cleaned (0–16 h), never inferred
  → capacity.ts          eligible days, fixed work, workload(): remaining, pace, capacity, projected, shortfall
  → work.ts              the tasks in reach for the period, one per piece of work, with the student's estimates
  → allocate.ts          fixed work on its day, the rest earliest-deadline-first, nothing split, nothing guessed
  → planner.ts           buildPlan(): the plan, its changes, alternatives A–D, the first action for Focus
  → comeback.ts          comebackOf(): new, continuing, gap, dismissed, planned
  → foresight.ts         scenarioBase() once per records; runScenario() per slider step
  → plan-words.ts        "I have three hours today" read as planning, before Echo's record pipeline
  → components           the plan, Foresight and the comeback panels, the welcome-back card
  → Echo's trusted path  EchoRequest.planned → reconcile → validate → review → Confirm → execute → read back
```

### Where the code is

| Path | What it holds |
|---|---|
| `src/lib/continuity/quantity.ts` | What a goal counts (time, topics, pages, revisions, passes, activities, days, a count) and its words: `formatMinutes` (rounded up for what's needed, down for what's available), `formatAmount`, `formatPace` |
| `availability.ts` | `Availability` (today, per day, particular days, days off, rest weekdays), `cleanAvailability`, `dayMinutes`, `withAvailability`, `availabilityWords`, `availabilityKey`; `MAX_DAY_MINUTES` = 960 |
| `capacity.ts` | `planDays` (eligible and excluded days, each day's fixed work, free time and overcommitment), `workload` (the one formula), `dayCovering`, `datesIn` |
| `work.ts` | `collectTasks` (steps 1–3 and 6 of allocation), `datedElsewhere`, `revisionEstimate`, `recordedRevisionMinutes`, `weekPlanFor` |
| `allocate.ts` | `allocate` (steps 4–8), `placedIds` |
| `planner.ts` | `buildPlan` (memoised), `planPeriod`, the changes a plan makes, alternatives, `workloadWords`, `shortfallWords` |
| `comeback.ts` | `comebackOf`, `lastActivityWords`, `missingDayWords`, `comebackDecision`; `GAP_DAYS` = 3 |
| `foresight.ts` | `scenarioGoals`, `scenarioBase` (memoised), `scenarioAvailability`, `runScenario`, `compareScenarios` |
| `plan-words.ts` | `readPlanningWords`, `readMinutes`, `readNumber` |
| `src/lib/echo/agents/plan-agent.ts` | A plan's changes as Echo's own mapped changes (`mapPlanned`), with `changed_since_plan` |
| `src/components/continuity/horizon.tsx`, `horizon.module.css` | The step trail, capacity bar, time choices and inputs, estimate prompt, day list, unplaced and deferred lists, alternatives, figures, verdict |
| `src/components/echo/echo-plan.tsx` | The planner panel |
| `src/components/echo/echo-foresight.tsx` | The Foresight panel |
| `src/components/echo/echo-comeback.tsx` | The welcome-back card on Echo's home and the comeback panel |
| `src/components/echo/echo-plan-outcome.tsx` | A saved plan read back from the records, and Focus for its first activity |
| `src/components/echo/plan-bridge.ts` | Pure: a plan's changes as Echo's planned operations and words, and `changeHolds` (is a change in the records now) |

### Saving a plan: Echo's own path, with the plan as data

A plan's changes are never turned into sentences for Echo to read again. An
early probe showed why: "Add Revise Parliament to this week's Roadmap on
Thursday" lost its date, and "Move…" or "Change my weekly study goal…" were
misread. Instead, `EchoRequest.planned` carries the changes as structured
operations, and the orchestrator maps them (`plan-agent.ts`) into the same
`MappedChange` the Field Mapping Agent makes from words. From there they take
the path every Echo change takes: reconciliation, validation, the
confirmation contract, the student's approval, execution through the trusted
module actions, and read-back.

| Operation | Echo action | What the plan saw (checked again) |
|---|---|---|
| `roadmap.plan.create` (this week's plan, when there is none) | `roadmap.plan.create` | — |
| `roadmap.item.create` (an activity on a day) | `roadmap.item.create` | the action's own check: an item with the same title on that plan is `already_exists` |
| `roadmap.item.update` (an activity's date) | `roadmap.item.update` | title, status and date |
| `revision.item.reschedule` (a revision's next due day) | `revision.item.reschedule` | the due day |
| `goal.update` (a target or a deadline, on its own) | `goal.update` | the target or the deadline, and that the goal is active |

When a record no longer looks as the plan saw it (another device moved the
activity, it was completed, the goal was edited), the change gets the reason
`changed_since_plan` and the state `invalid`: it is left out of the save and
the review says so ("This changed after the plan was made, so it's left out.
Make the plan again to include it."). A review made before another device's
save is refused by Echo's own precondition (`stale_precondition`); for a
signed-in account the server's commit is refused, the device catches up, and
the same operations are checked again on the newer records. Both cases are
tested (H20), in Node and in the browser on two devices.

`PlanReview` in the controller remembers which plan a review came from, so
"Back to the plan" (in place of "Edit my words") returns to it, the outcome
says "Your plan is saved." rather than "Your progress is recorded.", and
`PlanOutcome` reads each change back from the records before saying it is on
the Roadmap.

**A week without a Roadmap plan.** `roadmap.item.create` can't see a plan
created in the same request, so the plan for that week is saved on its own
first, and the activities wait ("held") until it exists.

### Two fixes in Echo's engine

Saving a plan was the first time one request wrote twice to the same record
in different groups (a date and a new activity on one week's plan). Two
latent faults showed:

- **Distribution** (`distribution-agent.ts`): the second write's precondition
  saw the first write's fingerprint and refused it as stale. It now accepts a
  fingerprint left by the same run's earlier writes (`ours`), and nothing else.
- **Read-back** (`readback.ts`, `verification-agent.ts`): a write was checked
  as if it were the only one to touch its record, so the first write's
  read-back saw the second write's change as a mismatch. The clean check now
  allows the union of the run's own module touches.

Echo's own suites (unit and browser) pass with both.

### The availability and estimates live in the controller

`EchoController.state.planning` holds `{ availability, estimates }` for the
account's sitting. It is not saved anywhere: there is no availability record
in the account, and none is invented. Closing and opening Echo in the same
tab keeps it; signing out, another account or a reload starts again.
Everything worked out from it (plans, what-ifs, answers) is worked out again
when it changes.

### Words about the future

`readPlanningWords()` runs in the controller's `interpret()` before NEXUS's
questions and before Echo's record pipeline. A planning request opens the
planner with the time said; a comeback request opens the comeback panel; a
what-if is answered by `answerQuestion()` (answer kind `scenario`). Past
study ("I studied", "I revised"), a Roadmap plan to create and NEXUS's "What
should I study next?" are left to the pipelines that already handle them.
Words that only opened a panel are cleared when the panel closes, so Echo's
home shows its briefing again.

### Performance

`buildPlan` and `scenarioBase` are memoised on the source arrays, the day and
a key of everything else they read (the account, the versions, the
availability, the estimates, the request). Foresight works the base out once
per records and runs only the window's arithmetic for each slider step.
`npm run continuity:bench` in this sandbox:

| | Demo sample | Heavy synthetic account |
|---|---|---|
| Today's plan and the week's, after a change | median 2.4 ms (slowest 4.4) | median 16.5 ms (slowest 18.7) |
| The same plan with nothing changed | 9 µs | 52 µs |
| A what-if's base (once per records) | 0.65 ms | 0.16 ms |
| Each slider step | 33 µs | 16 µs |
| Phase 01's briefing and Learning Map, after a change, for comparison | 3.1 ms | 13.4 ms |

The figures vary a little from run to run.
