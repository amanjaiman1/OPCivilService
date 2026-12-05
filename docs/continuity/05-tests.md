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
| H12 | A review cancelled or never confirmed leaves every record as it was; "No change" (since LUCID: "Leave everything as it is") saves nothing | (`horizon-plan`), and in the browser | pass |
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

## Phase 03: Project ONE ECHO

Run on `feat/echo-continuity` in this sandbox on 5 December 2026. The
blueprint's test list still wasn't available, so O01–O18 and the journey
letters A–J follow the brief's wording in the order it states them. The
mapping needs the owner's review.

### Commands and results

| Check | Command | Result |
|---|---|---|
| Unit tests | `npm test` | **1521 of 1521 passed** (1503 at the start of the phase, 18 added), 20.2 s |
| Type-check | `npx tsc --noEmit -p tsconfig.json` | clean |
| Lint | `npm run lint` | clean |
| Class check | `npm run check:classes` | "No off-scale opacity utilities in 892 files." |
| Demo build | `NEXT_PUBLIC_NEXUS_CONCEPTS=1 npx next build` | succeeds |
| ONE ECHO in the demo | `npm run test:e2e:one-echo` | **13 of 13 scenarios** |
| ONE ECHO, signed in | `npm run test:e2e:one-echo-accounts` | **4 of 4 scenarios** (mock Supabase, its own build) |
| HORIZON in the demo | `npm run test:e2e:horizon` | 11 of 11 |
| HORIZON, signed in | `npm run test:e2e:horizon-accounts -- --no-build` | 4 of 4 |
| Continuity in the demo | `npm run test:e2e:continuity` | 10 of 10 |
| Continuity, signed in | `npm run test:e2e:continuity-accounts -- --no-build` | 3 of 3 |
| NEXUS | `npm run test:e2e:nexus` | 14 of 14 |
| Echo | `npm run test:e2e:echo` | 25 of 25 |
| Home | `npm run test:e2e:home` | 20 of 20 |
| Discover | `npm run test:e2e:discover` | 28 of 28 |
| Project ONE | `npm run test:e2e:project-one -- --no-build` | 17 of 17 |
| Timing | `npm run continuity:bench` | as Phase 02 left it; see [01-architecture.md](01-architecture.md) |

Home, Discover and Continuity in the demo ran on the build just before the
last changes, which touched only Echo's review (where its way back goes, the
wording for a change left out, the notice when nothing is left to save) and
one link. Every other suite ran on the final builds. Not run: the Goals,
Habits and Roadmap page suites (their pages are unchanged).

### O01–O18

| Id | Requirement | File | Result |
|---|---|---|---|
| O01 | A question stays read-only, a what-if hypothetical, a change a review; "Use that plan" needs something on screen | `one-echo-words` | pass |
| O02 | The goal → "Make it 45 hours" → "What if I only study four hours daily?" → "Actually, use five": the what-if changes, the goal doesn't | `one-echo-words` | pass |
| O03 | The context ends with another account, signing out, a new session, the date, the health permission, ten minutes, or a clock gone back | `one-echo-words` | pass |
| O04 | "Which goal did you mean?": two fit, the choice carries the goal's id; one named fits; none is said | `one-echo-words` | pass |
| O05 | Path A: "Actually, it was History" and "I meant 40 minutes" change the words under review; nothing is saved | `one-echo-words` | pass |
| O06 | Path B readings: subject, time, day, the wrong date, a Focus repeat, undo; more study stays a record | `one-echo-words` | pass |
| O07 | A goal's state from the Goals Engine; a what-if target that differs, or is the target already | `one-echo-words` | pass |
| O08 | Why a figure went down: a new period, a reduction through Echo, or "Echo can't tell" | `one-echo-words` | pass |
| O09 | Why a habit isn't done; a hand-ticked habit; a health habit only with the permission | `one-echo-words` | pass |
| O10 | "Change my weekly goal to 40 hours" is a review of the target alone, refused once the goal moved, saved when made again | `one-echo-words` | pass |
| O11 | The conversation keeps ids and a what-if's inputs, never words or records | `one-echo-words` | pass |
| O12 | A save's receipts keep its batch and its changes as values, never the words | `one-echo-actions` | pass |
| O13 | Safe Undo sets back exactly what the save changed, through the review, as a save of its own, not offered twice | `one-echo-actions` | pass |
| O14 | Undo never overwrites a later change; a review gone stale is refused (`stale_precondition`), then left out (`changed_since_plan`) | `one-echo-actions` | pass |
| O15 | A subject corrected: only Echo's time moves; the review names each subject; one entry, never an extra one | `one-echo-actions` | pass |
| O16 | The time and the day corrected; a future day refused; a Focus repeat taken out, the Focus credit kept; no Focus credit said | `one-echo-actions` | pass |
| O17 | A save that set a total, or that has moved on, is explained with where to edit it | `one-echo-actions` | pass |
| O18 | A diary entry and a health reading are kept by kind alone; every link in History is a real page | `one-echo-actions` | pass |

### Journeys A–J

| Journey | Where | Result |
|---|---|---|
| A · a new student | signed in: the greeting claims nothing, "Ways to begin", Create a goal finished, reviewed, saved by the server and verified (`one-echo-accounts`) | pass |
| B · returning | demo: yesterday said, the recommendation's Why?, Not now (`one-echo`) | pass |
| C · interrupted | signed in, six days away: the welcome back, and "Help me get back on track" (`one-echo-accounts`; the recovery plan itself in `horizon-accounts`) | pass |
| D · future planning | demo: the goal, a what-if, "Actually, use five", "Use that" opens the plan; the goal unchanged (`one-echo`; O02) | pass |
| E · a pending correction | demo: "Actually, it was History" before Confirm, then Cancel; nothing saved (`one-echo`; O05) | pass |
| F · a persisted correction | demo and signed in: "That was History, not Polity." reviewed with old and new values and what stays, confirmed, read back; one entry (`one-echo`, `one-echo-accounts`; O15–O17) | pass |
| G · a safe reversal | demo and signed in: from History, the correction undone, then the save; the day as it was; an undo isn't undone; values kept, never words (`one-echo`, `one-echo-accounts`; O13, O14) | pass |
| H · unsupported | demo: a created goal has no Undo ("Echo never deletes"); "Undo my last save" says nothing can be set back, and why; a question outside the records (`one-echo`; O17, O18) | pass |
| I · an ambiguous entity | demo: two monthly goals, "Which goal did you mean?", the choice answers; "Make it 5" reviewed and cancelled (`one-echo`; O04) | pass |
| J · a concurrent update | signed in, two devices: an undo prepared on one, the day changed on the other first; not applied, said so, no Undo in History after (`one-echo-accounts`; O14, O10) | pass |

### In the browser

`tests/e2e/one-echo.e2e.mjs`, on the demo:

1. the home: one orb in the header showing the real state; greeting, composer, one recommendation and at most two more; four shortcuts; Discover by intention
2. the four shortcuts are actions; nothing is saved
3. Discover: an example from each of the seven intentions fills the composer, with what sending it does
4. the design measured: A against B at 320 × 640, 390 × 844, 1440 × 900 and with the keyboard open
5. B · returning
6. D · future planning
7. E · a pending correction
8. F · a persisted correction, and its review at 320 px with Cancel and Confirm in reach
9. G · Safe Undo from History
10. H · what Echo can't do, said
11. I · which goal
12. widths from 320 to 1920 px for the home and History; the home's targets at least 44 px
13. reduced motion: the orb and the home

`tests/e2e/one-echo-accounts.e2e.mjs`, signed in against the mock Supabase:
A, C, F and G in the cloud, and J on two devices (above).

### Found in the browser, and fixed

- A correction's review showed two cards both called "Study time", without
  the subject. Planned changes carried no record; each now names its
  subject, goal, activity or revision.
- History's Open links for My Health and the Library went to `/life` and
  `/library`, which aren't pages (`/wellbeing`, `/books`). Every link is now
  checked against the app's routes (O18).
- History's "→" showed as an empty box in the app's font; the words now say
  "from … to …".
- "Which goal did you mean?" showed its first choice filled in, like an
  answer. The choices are now equal, in a group labelled by the question.
- With the keyboard up on a 320 px phone the composer was focused but half
  hidden; it now brings itself into view.
- On a phone the header's name and subtitle crowded the buttons, and the
  language hint was cut off. The subtitle goes first, then the name (both
  stay for screen readers); the hint wraps under the buttons.
- A page's own placeholder was cut mid-line at 320 px; the composer has one
  placeholder everywhere.
- A stale undo's review offered "Edit my words" and asked to "check it, then
  save" with nothing left to save. Its way back is History, the notice says
  nothing can be saved over the newer change, and the change left out says
  it was prepared as an undo.
- A health reading's receipt named which reading it was (`life.runKm`); it
  now names the module only.
- A target what-if equal to the goal's target read "If : …"; it now says the
  target is already that.
- "What if I only study four hours daily?" wasn't read as a what-if.
- "Change my weekly goal to 40 hours" reached the record pipeline as 40 hours
  of study (found in Node, before the browser).

### Tests changed

- `tests/nexus-discover.test.ts` was rewritten for Discover by intention: the
  seven ids instead of the nine categories, the four shortcuts as actions,
  and every example routed the way the composer routes it (conversation,
  planning, question, pipeline) before what it saves is saved. It still
  runs every example on a brand-new account and on a lived-in fixture.
- `tests/nexus-awareness.test.ts`: one expected sentence gained "Nothing was
  saved yet." (a follow-up before Confirm now says so).
- `tests/e2e/echo.e2e.mjs`: the Focus note is now the Focus question; the
  scenario checks Confirm waits for it and that Already recorded leaves the
  change out.
- `tests/e2e/horizon.e2e.mjs`: "Plan my day" under the briefing is now the
  Plan today shortcut (`data-shortcut="plan"`).

## The final phase: LUCID

### Commands and results (the final code, `3415b02`)

| Check | Command | Result |
|---|---|---|
| Unit tests | `npm test` | **PASS**: 1537 of 1537 (1521 at `9c97bb6`, 16 added in `tests/lucid.test.ts`) |
| Type-check | `npx tsc --noEmit -p tsconfig.json` | **PASS**: clean |
| Lint | `npm run lint` | **PASS**: clean |
| Class check | `npm run check:classes` | **PASS** |
| Production build | `npx next build` | **PASS** |
| LUCID in the browser | `npm run test:e2e:lucid` | **PASS**: 23 of 23 (L02–L20, M01–M04) |
| ONE ECHO | `npm run test:e2e:one-echo` | **PASS**: 13 of 13 |
| ONE ECHO, signed in (with L01 and L11) | `npm run test:e2e:one-echo-accounts` | **PASS**: 4 of 4 |
| HORIZON | `npm run test:e2e:horizon` | **PASS**: 11 of 11 |
| HORIZON, signed in | `npm run test:e2e:horizon-accounts` | **PASS**: 4 of 4 |
| Continuity | `npm run test:e2e:continuity` | **PASS**: 10 of 10 |
| Continuity, signed in | `npm run test:e2e:continuity-accounts` | **PASS**: 3 of 3 |
| NEXUS | `npm run test:e2e:nexus` (build with `NEXT_PUBLIC_NEXUS_CONCEPTS=1`) | **PASS**: 14 of 14 |
| Echo | `npm run test:e2e:echo` | **PASS**: 25 of 25 |
| Home | `npm run test:e2e:home` | **PASS**: 20 of 20 |
| Discover | `npm run test:e2e:discover` | **PASS**: 28 of 28 |
| Project ONE | `npm run test:e2e:project-one` | **PASS**: 17 of 17 |
| Focus | `npm run test:e2e:focus` | **PASS**: 15 of 15 |
| Genesis (the Dashboard) | `npm run test:e2e:genesis` | **PASS**: 36 of 36 |
| Goals | `npm run test:e2e:goals` | accounts and phones **PASS** (26 of 26); demo **FAIL** at "an expired deadline: Needs attention says the date passed…" ("still past its date after the change"), and the demo scenarios after it didn't run (**BLOCKED**) |
| Habits | `npm run test:e2e:habits` | demo and phones **PASS** (9 of 9); accounts **FAIL** at "one question when it's needed: how often?…" (waiting for "0 of 3 days this week"), and the accounts scenarios after it didn't run (**BLOCKED**) |
| Roadmap | `npm run test:e2e:roadmap` | **FAIL** at its first scenario, "the first weekly plan, guided…" ("the next step after a first plan"); the rest didn't run (**BLOCKED**) |
| The audit | `node scripts/lucid-audit.mjs --label after --shots` | ran: [FINAL-REPORT.md](FINAL-REPORT.md) §6 and §11 |
| Timing | `npm run continuity:bench` | ran: [FINAL-REPORT.md](FINAL-REPORT.md) §11 |

The Goals, Habits and Roadmap failures happen identically at `9c97bb6`,
built and run the same way on the same day (Saturday 5 December 2026), so
LUCID didn't cause them. Each involves the week or the clock, and the NEXUS
report notes these suites depend on the weekday they run on. They weren't
investigated in this phase.

Not run: accounts, admin, admin-users, creator, diary, dock, echo-lab,
intent, loaders, popups, release, release-studio, theme and discover-one.
None of them uses a selector LUCID changed (searched).

### In Node (`tests/lucid.test.ts`)

| | What it checks | Result |
|---|---|---|
| LU01 | On a new account, every sentence Record my day can make is read as exactly that record: every subject at six durations, today and yesterday, and every topic of the starting syllabus (except Editorials, which is asked about, never guessed) | PASS |
| LU02 | On a lived-in account, each is that record, or one clear question (add or total; an extra revision or the next one); a revision is the queue's own item | PASS |
| LU03 | More things Echo can do reaches every module Echo can save, except the diary, reviews and personal words, which it never suggests | PASS |
| LU04 | The four starting actions, the ways in without words and the page links save nothing by themselves | PASS |
| A01–A06 | One calculation per figure: due for revision, studied this week, goals, syllabus completed, the next step, whether a goal fits | PASS |
| D01 | Echo and the Dashboard on identical records: the same hours today and goal figures; the one difference in "due" is an item for a removed topic | PASS |
| D02 | The first step: both lead with the overdue revision, each with its own id | PASS |
| D03 | A new account: both start with recording, and neither claims a history | PASS |
| DG01 | Only synthetic accounts; Data Guardian refuses a synthetic backup for production recovery | PASS |
| DG02 | A backup written and restored gives the same briefing, learning totals, progress answers, Echo's History and plan | PASS |
| DG03 | LUCID adds no stored key; the view and the planner's inputs live in memory only | PASS |

### The usability tests in the browser (L01–L20)

| | What it checks | Where | Result |
|---|---|---|---|
| L01 | First opening (a new student, signed in): what Echo is for in one sentence, ways to begin, the four starting actions, at most one filled action, the composer focused, plain words; a goal begun from More things Echo can do, reviewed and saved by the server | `one-echo-accounts` A | PASS |
| L02 | Recording: Record my day, then what, subject and how long, reaches Echo's review of exactly those words in 5 presses; plain words; Cancel saves nothing | `lucid` | PASS |
| L03 | Planning: what to plan first (Today, This week, A specific goal, Continue existing preparation), none pushed, every target 44 px or more | `lucid` | PASS |
| L04 | Availability: 1, 2 or 3 hours or your own; said back in one line with Change; a typed time isn't cut off part-way | `lucid` | PASS |
| L05 | Estimates: one question at a time, each saying which work it's for; the answers said back | `lucid` | PASS |
| L06 | The plan: the time used against the time given, the days in order, each piece of work's time, what doesn't fit and why, what you planned, Review my plan, the arithmetic a press away, the choices in the student's words | `lucid` | PASS |
| L07 | Revision: one press; how many first, the first three, Show all, one action | `lucid` | PASS |
| L08 | Learning progress: three figures, the goals in a sentence, every subject a press away, Back to your progress | `lucid` | PASS |
| L09 | Goal exploration: the answer first, one control, the rest under More options and How this was worked out | `lucid` | PASS |
| L10 | Hypothetical safety: said to change nothing; a tried time drawn as a hypothetical; Use this plan only opens a plan; the goal's target unchanged | `lucid` | PASS |
| L11 | Recovery: Ready to continue?, the last activity named, the time choices as equals, at most three counts, no blame; with a real six-day gap, the welcome back leads alone | `lucid`, `one-echo-accounts` C | PASS |
| L12 | Correction: after a save, "This will update your existing entry.", before and after, what stays, plain words | `lucid` | PASS |
| L13 | Undo: from History, "This sets back what Echo saved. Nothing else changes", then confirmed like any change | `lucid` | PASS |
| L14 | Explanation: Why this? shows the records with links; How Echo knows this shows an answer's sources | `lucid` | PASS |
| L15 | Review: what Echo understood, what will change, one Confirm and Cancel, nothing saved yet, plain words, the orb ready for review | `lucid` | PASS |
| L16 | Outcome: said as far as it is verified; the orb shows saved only once it is; the check mark only for a save that fully landed | `lucid` | PASS |
| L17 | More things Echo can do: eight needs, each with a way in without words; a view opened from one comes back to it | `lucid` | PASS |
| L18 | Opened from a page: Goals offers Can I reach my goal?; Subject Progress offers Record a finished topic, which opens on which subject | `lucid` | PASS |
| L19 | Phones: at 390 × 844 and 320 × 640 (touch), the home, recording, planning and progress fit, with no sideways scrolling, targets of 44 px and the composer in the first screen | `lucid` | PASS |
| L20 | Detail: your progress, Can I reach my goal? and the plan keep how they were worked out (with the records' links) a press away, closed until asked for | `lucid` | PASS |

### Motion (M01–M04)

| | What it checks | Result |
|---|---|---|
| M01 | A view opened from a starting action is in the page 26–51 ms after the press and settles 290–424 ms after it appears (300 ms configured); Back to the home settles 291–366 ms after it appears (240 ms configured). Both measured in headless Chromium, frame timing included | PASS |
| M02 | Layout shift while typing on the home: 0 | PASS |
| M03 | Reduced motion: a view changes at once (settled within 40 ms of appearing) and nothing animates on the home or in the views | PASS |
| M04 | The home and See my progress in Lavender, Light, Dark and Crimson Liquid Glass, with nothing sideways | PASS |

### Tests changed deliberately

- `tests/nexus-discover.test.ts`: the eight needs, their ways in without
  words, and the four starting actions.
- `tests/horizon-plan.test.ts` and `tests/horizon-words.test.ts`: the new
  label "Keep what I've planned", and "as Short Term Goals measures it".
- `one-echo.e2e`: the home, the four starting actions and More things Echo
  can do, as LUCID has them.
- `horizon.e2e`: what to plan first, the time said in a line, one estimate
  at a time, and Can I reach my goal? (opened from your progress, its
  controls under More options).
- `continuity.e2e`: one way to begin on the card (the others under Why
  this?), the counts and today so far in your progress, and the map opened
  from your progress.
- `nexus.e2e`: the page's own next steps instead of Discover on the home.
- The account suites: L01 and L11, the Discover path to a goal, "Skip for
  now", and the welcome back with nothing beside it.
