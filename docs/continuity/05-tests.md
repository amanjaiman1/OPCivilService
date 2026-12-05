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
