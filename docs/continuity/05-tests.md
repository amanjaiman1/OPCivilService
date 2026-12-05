# Echo Continuity · 05 · Tests

Everything below was run on `feat/echo-continuity` in this sandbox on
5 December 2026. The blueprint's own test list wasn't available (see
[00-baseline.md](00-baseline.md)), so F01–F21 are numbered from the brief's
requirements, in the order the brief states them.

## Commands and results

| Check | Command | Result |
|---|---|---|
| Unit tests | `npm test` | **1468 of 1468 passed** (1439 before this work, 29 added), 19.4 s |
| Type-check | `npx tsc --noEmit -p tsconfig.json` | clean |
| Lint | `npm run lint` | clean |
| Class check | `npm run check:classes` | "No off-scale opacity utilities in 873 files." |
| Production build | `npx next build` | succeeds |
| Continuity in the demo | `npm run test:e2e:continuity` | **10 of 10 scenarios** |
| Continuity, signed in | `npm run test:e2e:continuity-accounts` | **3 of 3 scenarios** (mock Supabase) |
| NEXUS | `npm run test:e2e:nexus` (build with `NEXT_PUBLIC_NEXUS_CONCEPTS=1`) | 14 of 14 |
| Echo | `npm run test:e2e:echo` | 25 of 25 |
| Home | `npm run test:e2e:home` | 20 of 20 |
| Discover | `npm run test:e2e:discover` | 28 of 28 |
| Project ONE (Your day with Echo, signed in) | `npm run test:e2e:project-one` | 17 of 17 |
| Timing | `npm run continuity:bench` | see [01-architecture.md](01-architecture.md) |

Not run this phase: the Goals, Habits and Roadmap browser suites. Continuity
changes nothing on those pages; the NEXUS report notes they depend on the
weekday they run on.

## The NEXUS gates (`tests/continuity-baseline.test.ts`)

| Id | Test | Result |
|---|---|---|
| G1 | the journal's form and Echo give identical derived outcomes: a completed topic and a revision | pass |
| G2 | an activity created, corrected and deleted moves connected progress by exactly that much | pass |
| G3 | a newly completed topic enters the revision lifecycle exactly once | pass |
| G4 | a Focus session is credited once, as time on its day, and nothing else is invented | pass |
| G5 | goals and habits read their progress from the canonical records, and Continuity reads the same figures | pass |
| G6 | permission and stale-action protections still hold, in Echo and in Continuity | pass |

## F01–F21

| Id | The brief's requirement | Test (file) | Result |
|---|---|---|---|
| F01 | Account-scoped context: local date, time zone, week boundaries, source versions; the diary excluded | the context is one account's and one day's… (`continuity-context`) | pass |
| F02 | A loading state during hydration; nothing worked out from a blank store | while the records load nothing is worked out… (`continuity-context`) | pass |
| F03 | Evidence: record, entity, measure, date, basis, provenance, current, link; provenance follows sync | every recommendation stands on evidence… (`continuity-context`) | pass |
| F04 | Yesterday, else the actual last date, never mislabelled | the last day recorded is named as it was… (`continuity-briefing`) | pass |
| F05 | A new account gets a first step, no invented history | a brand-new account gets a first step… (`continuity-briefing`) | pass |
| F06 | Priority classes 1–5; deterministic tie-breaking; no scores | the five classes come in order… (`continuity-briefing`) | pass |
| F07 | A revision also on the Roadmap is one recommendation; schedule conflicts said honestly | a revision on the Roadmap is one recommendation… (`continuity-briefing`) | pass |
| F08 | Suggested, accepted, dismissed, completed; a dismissal holds while evidence is unchanged; stale protection | accepted stays and isn't done; Not now holds… (`continuity-briefing`) | pass |
| F09 | Acceptance is not completion; starting Focus is not completion | accepting a recommendation, or a Focus session on a topic, completes nothing (`continuity-briefing`) | pass |
| F10 | Reuse the Coach's decision records; one decision on both | a Study Coach recommendation keeps its id and key in Echo… (`continuity-briefing`) | pass |
| F11 | Learning states distinguished: add, start, study, complete, revise, recall, confidence, status | learning states come from the records… (`continuity-learning`) | pass |
| F12 | Exact ids; same-named topics never associated | topics are matched by id… (`continuity-learning`) | pass |
| F13 | Renames and deletes leave no orphans | a rename shows everywhere at once… (`continuity-learning`) | pass |
| F14 | Syllabus coverage = unique completed ÷ eligible; unavailable at 0 | syllabus coverage… (`continuity-learning`) | pass |
| F15 | Revision coverage labelled lifetime; due and overdue from the canonical schedule | revision coverage is over all time… (`continuity-learning`) | pass |
| F16 | Recall from recorded outcomes only; confidence self-reported, not mastery; no composite | recall is only what the journal recorded… (`continuity-learning`) | pass |
| F17 | Recompute on journal, Focus credit, goal, revision, rename/delete, Roadmap, rollover, permission, another device's sync, backup restore, account change; not on unrelated changes | worked out again when a source changes, and only then; another device's sync and a restored backup… (`continuity-context`) | pass |
| F18 | Features and permissions respected; health data permission-controlled and never used for inference | a closed feature's records aren't surfaced… (`continuity-context`) | pass |
| F19 | Account isolation | one account's records never answer for another's (`continuity-context`) | pass |
| F20 | Study Coach and its consumers keep working; Coach history kept | the Study Coach's own list is unchanged… (`continuity-briefing`), and the Coach's and Genesis's own tests (35) | pass |
| F21 | The revision questions, from one context; "I revised Parliament but forgot…" through the NEXUS pipeline | the revision questions are answered from the context…; 'I revised Parliament but forgot the important articles' is a record… (`continuity-learning`) | pass |

## In the browser

`tests/e2e/continuity.e2e.mjs`, on the demo:

1. the briefing: the last day as it was, what remains, one recommendation first and at most two more
2. Why? opens the records behind the recommendation, each with where to see it
3. Not now puts it away until its records change; it stays away, and the Study Coach's history shows it
4. View revision opens the Revision Tracker; Prepare Focus prepares Focus Mode and starts nothing
5. the Learning Map: a row per subject, the arrow keys between subjects, a topic's evidence, and back
6. the revision questions, typed: answered from the records, and the map opened on Geography
7. widths from 320 to 1920: the briefing and the map, nothing sideways or cut off
8. every theme paints the briefing and the map: Lavender, Light, Dark and Crimson Liquid Glass
9. a phone: the composer stays in reach at 320 px with the briefing
10. reduced motion: nothing in the briefing or the Learning Map animates

`tests/e2e/continuity-accounts.e2e.mjs`, signed in against the mock Supabase:

1. a brand-new account: a way to begin, no history claimed, and a Learning Map with nothing shown as 0%
2. one account on two devices: a day Echo saves on one reaches the other's briefing after Refresh
3. another account on another browser sees none of it

Screenshots: `docs/continuity/evidence` (run either suite with
`-- --screenshots`).

## Tests changed

One NEXUS assertion changed on purpose. `tests/nexus-awareness.test.ts`
expected the first suggestion card to be "Revise Parliament" when Parliament,
completed yesterday, is due today while two other topics are overdue. The
cards now come from the priority engine, where everything due is one
revision recommendation and the longest-waiting topic leads. The test now
checks that card's id, that its reason says "Parliament, completed yesterday,
has its first revision today.", and that its evidence includes Parliament; a
second case checks that with nothing else due the card is "Revise Parliament"
with "You completed it yesterday, and its first revision is due today."
`tests/flow-echo.test.ts` gained the controller's new `panel` field.

## Phase 02: Project HORIZON

Run on `feat/echo-continuity` in this sandbox on 5 December 2026. The
blueprint's own test list still wasn't available. H01–H22 follow the brief's
numbered requirements. **H23 and H24 are this phase's names** for the
language and the browser checks: the brief's own wording for those two
numbers couldn't be checked again during the work, so the mapping needs the
owner's review.

### Commands and results

| Check | Command | Result |
|---|---|---|
| Unit tests | `npm test` | **1503 of 1503 passed** (1468 at the start of the phase, 35 added) |
| Type-check | `npx tsc --noEmit -p tsconfig.json` | clean |
| Lint | `npm run lint` | clean |
| Class check | `npm run check:classes` | "No off-scale opacity utilities in 889 files." |
| Demo build | `NEXT_PUBLIC_NEXUS_CONCEPTS=1 npx next build` | succeeds |
| HORIZON in the demo | `npm run test:e2e:horizon` | **11 of 11 scenarios** |
| HORIZON, signed in | `npm run test:e2e:horizon-accounts` | **4 of 4 scenarios** (mock Supabase, its own build) |
| Continuity in the demo | `npm run test:e2e:continuity` | 10 of 10 |
| Continuity, signed in | `npm run test:e2e:continuity-accounts -- --no-build` | 3 of 3 |
| NEXUS | `npm run test:e2e:nexus` | 14 of 14 |
| Echo | `npm run test:e2e:echo` | 25 of 25 |
| Home | `npm run test:e2e:home` | 20 of 20 |
| Discover | `npm run test:e2e:discover` | 28 of 28 |
| Project ONE | `npm run test:e2e:project-one -- --no-build` | 17 of 17 |
| Timing | `npm run continuity:bench` | see [01-architecture.md](01-architecture.md) |

Not run this phase: the Goals, Habits and Roadmap page suites. HORIZON
writes to the Roadmap, revisions and goals only through Echo's existing
actions, which the Echo suites cover; the pages themselves are unchanged.

### H01–H24

| Id | Requirement | Test (file) | Result |
|---|---|---|---|
| H01 | The capacity formulas, on the 40-hour reference: 22 h remaining, 18 h capacity, 36 h at most, 4 h short, 7 h 20 min a day | the 40-hour reference…; the same reference through Foresight… (`horizon-capacity`) | pass |
| H02 | A completed or exceeded goal: nothing remaining, nothing to plan | (`horizon-capacity`) | pass |
| H03 | No eligible day: no division by zero; a closed window; the last day counts; one day left said as "that day" | (`horizon-capacity`) | pass |
| H04 | Days off, rest days and 0-minute days aren't eligible; a plan whose only day is off asks for time, and giving it time plans it | (`horizon-capacity`, `horizon-plan`) | pass |
| H05 | Dated work stays on its day and is never moved; an overdue commitment moves only as an approved change, saying from where | (`horizon-plan`) | pass |
| H06 | Planned time is part of a day's time, taken out once; never out of study time | (`horizon-capacity`) | pass |
| H07 | A revision the Roadmap names is one task with both records; an activity studying the topic being learnt is that topic's task | (`horizon-plan`) | pass |
| H08 | No duration invented: work counted and an estimate asked for; the journal's median used and said; dated work without time asked about | (`horizon-plan`) | pass |
| H09 | A non-time target needs the student's minutes per unit; incompatible goals refused; whole units floored | (`horizon-capacity`) | pass |
| H10 | An infeasible workload shows its exact shortfall; partly unknown time is a question; rounding never makes it fit | (`horizon-capacity`) | pass |
| H11 | Alternatives A–D: no near-duplicates; the goal changes only in its own, separately approved alternative; a long-term goal's later deadline | (`horizon-plan`) | pass |
| H12 | A review cancelled or never confirmed leaves every record as it was; "No change" saves nothing | (`horizon-plan`), and in the browser | pass |
| H13 | A gap is 3 complete local days with nothing recorded; today never counts; new and loading states; at most 3 counts; the topic said for what it is | (`horizon-plan`), and on a signed-in account in the browser | pass |
| H14 | Signing in, the sleep prompt, health readings and habit ticks don't close a gap | (`horizon-plan`), and in the browser (sign-in and the sleep prompt) | pass |
| H15 | Study recorded afterwards through Echo's review closes the gap at once; Echo starts the sentence on the right day and fills in nothing else | (`horizon-plan`), and in the browser | pass |
| H16 | Skip holds while the last record is the same, and only then; a saved recovery plan settles it, on another device too | (`horizon-plan`), and in the browser | pass |
| H17 | Recovery never brings back finished, deferred, carried, archived or past work | (`horizon-plan`) | pass |
| H18 | A what-if never writes | (`horizon-plan`), and "Use this plan saves nothing" in the browser | pass |
| H19 | Missing tomorrow takes exactly tomorrow's time out of a hypothetical only | (`horizon-capacity`) | pass |
| H20 | Stale protection: a changed record makes a new plan; an old change is left out (`changed_since_plan`) or refused (`stale_precondition`), never applied over the newer one; the day, the time or the account changing makes a new plan | (`horizon-plan`), and on two signed-in devices in the browser | pass |
| H21 | Preparing Focus for the plan's first activity completes nothing | (`horizon-plan`), and Focus offered after saving in the browser | pass |
| H22 | A plan's changes go through Echo's review, approval, execution and read-back and land exactly; in the app's own path (session → controller's proposer → runtime) they arrive as data, never re-read as study | (`horizon-plan`), and saved, read back and verified by the server in the browser | pass |
| H23 | Words: the brief's planner requests and what-if questions are read as planning, records stay records, time and numbers read exactly, and the answers keep recorded, said and supposed apart | (`horizon-words`), and typed in the browser | pass |
| H24 | Accessibility and layout: keyboard on the slider and the choices, labelled controls and live regions, reduced motion, 320–1920 px with nothing sideways or cut off, four themes, a 320 px phone | (`tests/e2e/horizon.e2e.mjs`) | pass |

### In the browser

`tests/e2e/horizon.e2e.mjs`, on the demo:

1. Plan my day: the time is asked first and nothing is timed before it; then a plan from the records
2. "I have six hours available today", typed, is time to plan with: its change is reviewed by Echo as a Roadmap change, saved and read back
3. the rest of the week: time per day typed, a day marked unavailable leaves the plan, the choices with the keyboard
4. Foresight: as things are beside a labelled hypothetical; the slider, typed time and a missed day; Use this plan saves nothing
5. the brief's what-if questions, typed: each answered from the records, nothing proposed
6. the brief's planner requests, typed: each opens the planner for its days
7. coming back, asked in words: Ready to continue?, the time choices, and four ways for study that wasn't recorded
8. widths from 320 to 1920: the plan, Foresight and the comeback panel, nothing sideways or cut off
9. every theme paints the plan and Foresight: Lavender, Light, Dark and Crimson Liquid Glass
10. a phone: the time choices and Review are in reach at 320 px
11. reduced motion: nothing in the plan or Foresight animates

`tests/e2e/horizon-accounts.e2e.mjs`, signed in against the mock Supabase,
with each account's records saved to the cloud first (the last study six
days ago, a revision overdue, a Roadmap activity past its date):

1. a real gap: signing in and the sleep prompt don't close it; Echo's home welcomes the student back, calmly
2. a recovery plan: three hours, reviewed, saved to the account by the server, read back; the welcome stays away after, on another device too
3. Skip holds when Echo opens again; the missing day, recorded through Echo's ordinary review, closes the gap
4. two devices: a review made before the other device saved a different date isn't applied over it; the plan is made again

### Found in the browser, and fixed

- The controller's proposer rebuilt each request without `planned`, so a
  plan saved from the screen was read back as words ("More than one day was
  said for one thing"). The adapter is now `runtimeProposer()`, exported and
  tested through the session (H22, second test).
- A plan saved, then the same plan asked for tomorrow: the revision dated
  today was listed as "planned for a day you marked unavailable". Work dated
  for another day now stays out of the period (`datedElsewhere`), with a
  note.
- An overdue revision planned for today was reported as a conflict with the
  schedule. It isn't: today is the soonest it can be.
- A day marked unavailable couldn't be given time again; a plan whose only
  day was off called every task "longer than any of your days".
- "Record what you studied" from the comeback panel left the words hidden
  behind the panel, and its sentence lost its last space.
- The saved plan's read-back card and the home's welcome-back card were
  missing their theme tokens outside a panel (no border, a faint button).
- Foresight started with a hypothetical that differed from things as they
  are; Reset didn't return to them; a day already unavailable could be
  "missed" again; an answer's large figure was a projection; "If sun 6 Dec
  missed"; "on each of the 1 day".
- Words that opened a panel stayed in the composer after "Back to Echo",
  which hid the briefing.

### Tests changed

`tests/flow-echo.test.ts` gained the controller's new `planning` and
`planReview` fields in its view fixture. No other existing test changed.
