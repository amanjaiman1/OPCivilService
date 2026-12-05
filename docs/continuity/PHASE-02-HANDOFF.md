# Echo Continuity · Phase 02 (Project HORIZON) handoff

## Where it stands

| | |
|---|---|
| Branch | `feat/echo-continuity` (Phase 01 and Phase 02 together), PR #123 |
| Phase 01 head | `d15730b`; base `main` at `d11dc2e` |
| Blueprint | `ECHO_CONTINUITY_Final_Blueprint.pdf` was still not provided. Built from the brief alone. Anything only in the blueprint (layouts, wording, test numbering, H23 and H24's exact scope) needs a review against this work. |
| Merged or deployed | Neither. Waiting for the owner's review. |

Echo now answers the four questions the brief's completion gate names, from
the records and the time the student gives:

- **What can I realistically accomplish?** The planner fits the work in
  reach into the time given, and says what doesn't fit and why: "Not all of
  it fits", each task's day, and the exact shortfall against a goal.
- **How should I adjust my plan?** The choices, when it doesn't fit: keep the
  target (and see the shortfall), adjust the workload (optional work waits),
  review the target or the deadline (approved on its own), or no change.
- **How can I get back on track?** After three whole days with nothing
  recorded, a calm welcome back on Echo's home: the last activity, at most
  three counts, the time today, and a recovery plan; or the missing day
  recorded through Echo's ordinary review.
- **What happens if my availability changes?** Foresight: as things are
  beside a labelled hypothetical, with the slider, typed time, missed days
  or another deadline, and "Use this plan" to review it as a plan.

## The contracts

| Contract | Where | Notes |
|---|---|---|
| `Availability` | `availability.ts` | today, per day, particular days, days off, rest weekdays; the student's statement for the sitting; 0–16 h a day |
| `Workload`, `WorkloadStatus`, `EligibleDay`, `FixedWork`, `UnitEstimate` | `capacity.ts` | the one workload rule: remaining, pace, capacity, projected, shortfall, left over, more per day |
| `PlanTask`, `Estimates`, `TaskScope` | `work.ts` | the work in reach, one task per piece of work |
| `Allocation`, `DayPlan`, `Slot`, `Unplaced` | `allocate.ts` | the placement and what's left out, with reasons |
| `PlanAsk`, `PlanProposal`, `PlanChange`, `PlanNeed`, `PlanAlternative` | `planner.ts` | `buildPlan(ctx, ask, { availability, estimates })` |
| `Comeback` | `comeback.ts` | `comebackOf(ctx)`: loading, new, continuing, gap, dismissed, planned |
| `ScenarioAsk`, `ScenarioParams`, `ScenarioBase`, `ScenarioResult` | `foresight.ts` | `scenarioBase()` once per records, `runScenario()` per input |
| `PlanningRead` | `plan-words.ts` | what a planning, comeback or what-if request asks for |
| `PlannedOperation` | `src/lib/echo/types.ts` | `EchoRequest.planned`: a plan's changes as data, with what each record looked like |
| `changed_since_plan` | `src/lib/echo/types.ts` | a new reason code, state `invalid` |

`continuity/types.ts` re-exports `PlanProposal` and `ScenarioResult`, and
`EchoAction` gained the kinds `plan`, `foresight` and `comeback`.

## The rules, in short

(Full detail in [02-intelligence.md](02-intelligence.md).)

- **Capacity**: remaining = max(0, target − verified); pace = remaining ÷
  eligible days, none with no days; capacity = the explicit minutes in the
  goal's unit (whole units floored); projected = verified + capacity;
  shortfall = max(0, target − projected). Exact in minutes; the words round
  needs up and capacity down.
- **Eligible days**: today through the window's last day, both included;
  days off, rest days and 0-minute days excluded; a day with nothing said is
  eligible but never counted as time.
- **Availability**: never inferred. Day off, then today's figure, then the
  day's own, then a rest weekday, then the every-day figure, else unknown.
  The latest thing said about a day wins.
- **Fixed work**: a study-time goal counts it as study; anything else gets
  only the time around it, taken out once.
- **Estimates**: only from the student, or the median of at least three
  journal revision sessions with minutes (said as "from your journal").
- **Allocation**: fixed work first on its own day, never moved; then Phase
  01's class order, earliest eligible day with room, not before it's useful,
  not after it belongs; nothing split; unknown days hold nothing; what
  doesn't fit is listed with its reason. Work dated for another day stays
  there.
- **Alternatives**: A keep, B workload (only when different), C target or
  deadline (separate approval), D no change; shown only when it doesn't fit.
- **Comeback**: 3 complete local days, recorded study only; Skip or a saved
  recovery plan holds for the same last record (the Study Coach's log,
  `echo:comeback`).
- **Foresight**: the planner's own `workload()` on a base from the records;
  recorded, said and assumed listed apart; never a write.

## What saving does, and the boundaries

| A plan may | Through | Never |
|---|---|---|
| add an activity to this week's Roadmap plan | `roadmap.item.create` | complete anything, record study or a revision |
| date an activity, or move an overdue one into the period | `roadmap.item.update` (targetDate) | move work the student dated in the period |
| move a revision's next due day to the day it's planned | `revision.item.reschedule` | mark it revised |
| create this week's plan when there is none | `roadmap.plan.create`, saved on its own first | add activities in the same save |
| lower a goal's target, or move a long-term goal's deadline | `goal.update`, approved on its own | change a goal silently, or together with other changes |

Every one of these is Echo's existing action, with its own validation,
review, Confirm, execution and read-back; for a signed-in account the server
commits it or nothing. A record that changed since the plan was made is left
out (`changed_since_plan`); a review made before another device's save is
refused at execution (`stale_precondition`) and checked again on the newer
records. Two engine faults that only showed with two writes to one record in
one request were fixed (distribution and read-back; see
[01-architecture.md](01-architecture.md)).

## The components

| Component | File |
|---|---|
| `StepTrail`, `CapacityBar`, `MinutesInput`, `TimeChoices`, `EstimatePrompt`, `DayList`, `UnplacedList`, `DeferredList`, `Alternatives`, `Figures`, `Verdict` | `src/components/continuity/horizon.tsx`, styled by `horizon.module.css` |
| `EchoPlanPanel` | `src/components/echo/echo-plan.tsx` |
| `EchoForesightPanel` | `src/components/echo/echo-foresight.tsx` |
| `ComebackCard`, `EchoComebackPanel` | `src/components/echo/echo-comeback.tsx` |
| `PlanOutcome` | `src/components/echo/echo-plan-outcome.tsx` |
| `plannedOperations`, `plannedWords`, `changeHolds` | `src/components/echo/plan-bridge.ts` (pure) |

The controller gained `planning` (availability and estimates),
`planReview`, `setAvailability`, `setEstimates`, `proposePlan`, the panels
`plan`, `foresight` and `comeback`, and `runtimeProposer()`. The review's
way back from a plan is "Back to the plan"; the outcome says "Your plan is
saved." Echo's home gained "Plan my day", "What if…" and the welcome back.
See [03-ux.md](03-ux.md).

## Results

1503 of 1503 unit tests (35 new, H01–H23); type-check, lint, class check and
build clean; HORIZON in the browser 11/11 on the demo and 4/4 signed in;
regressions Continuity 10/10, Continuity accounts 3/3, NEXUS 14/14, Echo
25/25, Home 20/20, Discover 28/28, Project ONE 17/17. Timings: a plan
2.4 ms after a change on the demo's sample (16.5 ms on a heavy account),
9–52 µs when nothing changed, a slider step 16–33 µs. Details in
[05-tests.md](05-tests.md); screenshots in `docs/continuity/evidence`
(`horizon-*`).

## Limitations

- **The blueprint** wasn't available; H23 and H24 are named by this phase
  (language; accessibility and layout).
- **Availability isn't saved.** It lasts for the account's sitting in the
  tab: a reload, another device or another account starts again. Saving it
  would need a record in the account and a decision about who may see it.
- **Durations**: there is no duration on a revision, topic or activity in
  the records. Only the student's estimates and the journal's revision
  minutes are used; a topic's time is one figure for every topic.
- **A recurring goal's target** is one figure for every week (or month), so
  lowering it changes every period. The alternative says so.
- **This week's plan** is created on its own first when the week has none;
  its activities are added in a second review.
- **Recall** in a plan still comes only from journal sessions (Phase 01's
  limit); a plan doesn't weigh weak topics.
- **The day** is the device's calendar day, as everywhere else.
- **Home's next step** is still Home's own engine (unchanged from Phase 01);
  the welcome back is Echo's, not Home's.
- **The welcome back** shows the most pressing recommendation below it; a
  stricter reading of the brief might hide that too.
- **Not checked in a browser**: voice input for planning (it goes through
  the same `interpret()` as typed words); the Goals, Habits and Roadmap page
  suites.

## What a next phase needs

- A decision on saving availability (an account record, per day or per
  weekday), and on whether `profile.dailyHourTarget` should ever stand in
  for it (today it never does).
- Durations in the records (a time per Roadmap activity, a revision's usual
  length) so fewer estimates are asked for.
- Revision outcomes from the Revision Tracker page, if plans are to favour
  weak topics.
- Home drawing on `prioritize()` and the comeback, so Home and Echo lead
  with the same thing.
- A review of the welcome back's wording and the alternatives' labels
  against the blueprint.
