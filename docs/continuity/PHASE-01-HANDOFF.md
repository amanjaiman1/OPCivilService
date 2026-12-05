# Echo Continuity · Phase 01 handoff

## Where it stands

| | |
|---|---|
| Baseline | `main` at `d11dc2e` (NEXUS, PR #121; NEXUS head `702899c`) |
| Branch | `feat/echo-continuity` |
| Blueprint | `ECHO_CONTINUITY_Final_Blueprint.pdf` was not provided. Built from the brief; its six "Specifically prove" items are the gates G1–G6. Anything only in the blueprint needs a review against this work. |
| Merged or deployed | Neither. Waiting for the owner's review. |

Echo now answers the four questions the completion gate names, from the
records and with the records shown:

- **What have I actually completed?** "You've completed 40 of the 108 topics
  in your syllabus", by subject, with what counts as completed.
- **What is pending?** Revisions due and overdue, planned work, goals behind,
  then the ranked recommendations.
- **What should I do next?** The briefing's first recommendation, and "What
  should I do next?" in words.
- **Why is this relevant?** "Why?" on any card, or the question typed: the
  reason, the records, the class, and how current they are.

## The contracts (`src/lib/continuity/types.ts`)

| Contract | Status |
|---|---|
| `ContextSnapshot` | built by `buildContext()`; the one input to everything |
| `EvidenceRef`, `Provenance` | on every recommendation, topic and answer that states a fact |
| `EchoAction` | NEXUS's, moved here and re-exported; `map` added |
| `Recommendation` | replaces NEXUS's; `recommendations()` and `suggestionCards()` return it |
| `LearningSummary`, `SubjectLearning`, `TopicLearning`, `Measure`, `TopicState` | built by `learningSummary()` |
| `ActionOutcome` | type only: Echo's execution status with NEXUS's `ProgressFeedback` |
| `PlanProposal` | type only, for Phase 02 |
| `ScenarioResult` | type only, for Phase 04; `ScenarioCard` renders it |

## The functions (`src/lib/continuity/index.ts`)

| Function | Gives |
|---|---|
| `buildContext(input)` | the context; `syncOf(mode, sync)` for provenance alone |
| `dailyBriefing(ctx)` | `{ phase, sync, last, today, important, primary, others, hidden, isNew, withheldHealthGoals }` |
| `prioritize(ctx)` | `{ ranked, firstSteps, hidden }` |
| `learningSummary(ctx)`, `subjectLearning(ctx, id)` | the Learning Map's record |
| `withDecisions`, `decisionFor`, `stillCurrent` | the lifecycle on the Coach's log |
| `lastRecorded`, `dayRecord`, `daySummary`, `dayWords` | the last day recorded, in words |
| `revisionWorkload`, `revisionPlannedAs`, `roadmapCommitments` | revision due and overdue; planned work; the two joined |
| `completionIndex`, `passIndex`, `recallIndex` | learning events by topic id |
| `goalData`, `goalProgress` | goals as the Goals Engine measures them |
| `continuation` | the subject and topic to pick up |
| `measureText`, `ratio` | a measure and its words |
| `memo`, `dayKey`, `sourceVersions`, `versionOf`, `hashText` | caching and keys |

NEXUS's `lib/nexus/awareness.ts` adds `contextFor()`, `AnswerScope` and
`AnswerOptions`, and five answer kinds: `completed`, `pending`, `leftOff`,
`subject`, `why`.

## The rules, in short

(Full detail in [02-intelligence.md](02-intelligence.md).)

- **Priority**: class 1 due revision and today's or overdue planned work and
  a goal due today; 2 committed open work; 3 goals behind; 4 continue; 5 a
  first step only when 1–4 are empty. Ties by date, overdue days, plan
  priority, plan order, id. No score.
- **Lifecycle**: suggested, accepted (still shown), dismissed (hidden while
  the evidence key holds), completed (the records change). No snooze. Every
  decision goes through `recordCoachDecision` into the Coach's log, after a
  `stillCurrent` check.
- **Completed**: a journal completion, or Revised or Mastered. Learning is in
  progress. Focus time and acceptance complete nothing.
- **Coverage**: unique completed ÷ every topic; unavailable with no topics.
  Revision coverage over all time, labelled so. Due and overdue from
  `bucketRevisions`, for topics still in the syllabus.
- **Recall**: journal sessions only, read as the schedule reads them.
  Confidence: Subject Progress's figure, said to be self-set and undated, not
  mastery.
- **Ids**: by id; by a name only when exactly one topic has it.

## The components (`src/components/continuity/`)

`RecommendationCard`, `LastRecorded`, `Remaining`, `EvidenceList`,
`FreshnessIndicator`, `ProvenanceTag`, `LearningStateBadge`, `MeasureView`,
`EmptyState`, `LearningMap`, `ScenarioCard`; styles in
`continuity.module.css`. Echo's wiring: `use-continuity.ts` (the context, Not
now, accept) and `echo-learning.tsx` (the map in the workspace). The
controller gained `panel`, `openPanel`, `closePanel`, `noteRecommendation`
and `setScope`. See [03-ux.md](03-ux.md).

## Study Coach dependencies

| Continuity uses | From `src/lib/coach.ts` | Notes |
|---|---|---|
| last week's open activities | `carryRecommendation(plans, weeks)` | extracted from `buildRecommendations`, which calls it |
| this week and last | `coachWeeks(plans, today, weekStart)` | extracted the same way |
| goals behind | `goalRecommendation(goal, progress, today)` | extracted the same way |
| decisions | `latestDecisions(log)`; the store's `recordCoachDecision` | the Coach's own log, synced |

The Coach's `goalData` now passes the account's plans (a prerequisite fix,
[00-baseline.md](00-baseline.md)). The Coach's route, tabs, list and History
are otherwise unchanged; its History now also lists decisions made in Echo.
The Coach page's own "Readiness" figure is the Coach's and is not used by
Continuity.

## Test results

1468 of 1468 unit tests (29 new: G1–G6 and F01–F21); type-check, lint, class
check and build clean; browser suites Continuity 10/10, Continuity accounts
3/3, NEXUS 14/14, Echo 25/25, Home 20/20, Discover 28/28, Project ONE 17/17.
Details in [05-tests.md](05-tests.md).

## Limitations

- **The blueprint** wasn't available; layouts, wording and test numbering
  follow the brief alone.
- **Revision outcomes from the Revision Tracker page aren't stored**, so recall
  comes from journal sessions only.
- **Confidence has no day and no author**; it can't be shown as "self-reported
  on <date>". It's shown with that said.
- **Deleting a topic keeps its revision items** in the store. Continuity
  leaves them out and counts them; the Revision Tracker and Home still count
  them as due, so their numbers can be higher than Echo's when such items
  exist.
- **Home's next step is still Home's own engine.** It shares the Coach's
  recommendations and decisions with Continuity, but not Home's own steps or
  their put-off state on the device, so Home and Echo can lead with different
  things.
- **Snooze** isn't offered: the Coach's log has no such state.
- **Recommendations from Echo's own rules** (`echo:` ids) appear in the Coach's
  History when the student decides on them; the Coach's list ignores them.
- **Not checked in a browser this phase**: the Goals, Habits and Roadmap
  suites (Continuity doesn't change those pages); how soon the first device
  shows another device's save without Refresh (the test presses Refresh
  until it shows); voice input (unchanged).
- **The day is the device's calendar day**, as everywhere else in the app
  (`useToday()`; the controller's clock for typed questions). The profile's
  time zone is carried in the context but doesn't shift the day.

## What Phase 02 needs

- **`PlanProposal`**: each item to become an ordinary Echo proposal, reviewed
  and confirmed; `recommendationId` ties an item to the recommendation it came
  from. Time the student gives arrives as `availability` (an estimate).
- **`prioritize(ctx)`** as the source of what to plan, in its class order, and
  `roadmapCommitments(ctx)` for what's already planned.
- **`revisionWorkload(ctx)`** and `revisionPlannedAs()` to place revision
  without planning it twice.
- **`withDecisions` / `decisionFor`** so a plan doesn't bring back what the
  student set aside.
- **A decision about Home**: whether Home's next step draws from
  `prioritize()`, which would make Home and Echo lead with the same thing.
- **A decision about deleted topics**: whether `deleteTopic` should remove or
  re-link their revision items, after which every count agrees.
- **Storing revision outcomes** from the Revision Tracker page, if recall is
  to include them.
