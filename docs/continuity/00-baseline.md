# Echo Continuity · 00 · Baseline

Phase 01 is built on Project NEXUS. Before anything was built, NEXUS was
checked to be merged and to hold the six properties the brief requires.

## The starting point

| | |
|---|---|
| Base commit | `d11dc2e` on `main`: "Merge pull request #121 from amanjaiman1/feat/project-nexus", merged 5 December 2026 |
| NEXUS head inside it | `702899c` (the last commit of PR #121) |
| Branch | `feat/echo-continuity`, created from `d11dc2e` |
| Unit tests on `d11dc2e` | 1439 of 1439 passed (`npm test`, 19.3 s) |
| Type-check, lint | clean (`npx tsc --noEmit -p tsconfig.json`, `npm run lint`) |
| Class check | "No off-scale opacity utilities in 857 files." (`npm run check:classes`) |

## The blueprint was not available

The brief names `ECHO_CONTINUITY_Final_Blueprint.pdf` as mandatory. It was not
attached to the request and is not in the repository or the sandbox. This
phase was built from the brief's own text. Its six "Specifically prove" items
are used as the gates below. **Anything the blueprint says that the brief
doesn't is not reflected here**: its test identifiers, page numbers, wording
or layouts included. The F01–F21 tests are named after the brief's
requirements (see [05-tests.md](05-tests.md)); if the blueprint numbers them
differently, the mapping needs the owner's review.

## The NEXUS gates

Each gate runs on the real store, through Echo's orchestrator and the
journal's own save (`saveJournalEntry`), and is then read through
Continuity. All six are in `tests/continuity-baseline.test.ts` and pass.

| Gate | The brief's words | What the test does | Result |
|---|---|---|---|
| G1 | Manual Journal and Echo actions produce identical derived outcomes. | The journal's form saves Parliament completed and Fundamental Rights revised; separately, Echo is told "I completed Parliament in Polity today" and "I revised Fundamental Rights today". Everything Continuity derives is compared: every topic's state, status, confidence, completion day, pass days and recall; the revision queue; the counts; the recommendations with their keys; today's record; goal progress. | Identical |
| G2 | Activity creation, correction and deletion update connected progress accurately. | 2 h of Economy through Echo, corrected to 3 h in the journal's form, then the day deleted. A weekly study-hours goal is read by Continuity and by the Goals Engine after each step. | +2, then +3 (not +5), then minus the whole day; both readings agree each time |
| G3 | A newly completed topic enters the revision lifecycle exactly once. | Parliament completed through Echo, said again, saved again in the form, and completed on another day. | One queue item, first due after the day it was finished; shown once in the revision recommendation when due |
| G4 | Focus sessions receive appropriate credit without duplicate activity. | A 45-minute Focus session on Parliament is credited, then credited again. | 45 minutes once, one credit marker; the second plan is refused `already_credited`. Continuity shows 0.75 h of Polity today, and Parliament is neither completed nor revised by it |
| G5 | Goals and habits derive progress from canonical records. | Every visible goal's figure from Continuity against `computeGoalProgress`; a goal recommendation's measure against the same; every habit's `evaluateDay` before and after Continuity reads the records. | Equal; habits untouched; the context holds the store's own habit array |
| G6 | Relevant permission and stale-action protections remain effective. | "I ran 4 km today" without the health permission; a proposal whose journal day changed in another tab; a health goal without the permission. | Nothing valid to save; `refused` with `stale_precondition`; the goal is left out of Continuity until the permission is given |

## A prerequisite fixed on the way

The Study Coach measured goals without the account's Roadmap: its
`goalData` (in `src/lib/coach.ts`) passed every collection but `plans`. A goal
counted from completed Roadmap activities (`roadmapActivities`) therefore read
as unmeasurable in the Coach while Short Term Goals measured it. Continuity
reuses the Coach's goal rule, so this was fixed first, in that one line. The
Coach's tests (35 with Genesis) pass unchanged.

## What the records don't hold

Found during the audit, and treated as limits rather than worked around:

- **Revision outcomes from the Revision Tracker page aren't kept.** Marking a
  queue item "recalled" or "comes back sooner" there moves its schedule but
  stores no outcome. Recall is therefore read only from journal revision
  sessions.
- **Confidence has no day and no author.** `Topic.confidence` is set by the
  student and nudged by revisions; nothing records which, or when. It is shown
  as Subject Progress keeps it, with that said.
- **Deleting a topic keeps its revision items.** `deleteTopic` removes the
  topic and its knowledge-graph links, not its queue items. The Revision
  Tracker and Home still count them; Continuity leaves them out of everything
  it recommends and says how many there are (see
  [02-intelligence.md](02-intelligence.md)).
- **A journal completion leaves the topic at Learning.** Saving a completed
  topic raises its status to at least Learning (`creditFinishedTopics`), not
  further. Continuity counts it completed because the journal records the
  completion, and shows the status beside it.
- **A revision session without `recalled` means recalled.** That is the
  canonical reading (`RevisionSession.recalled` in `src/lib/types.ts`), and the
  one the schedule uses. Echo writes `recalled: false` only when the student
  says they forgot; the journal's form writes `true` or `false`. Continuity
  reads both the schedule's way, which is what makes G1 hold.

## Phase 02 (Project HORIZON): the starting point

| | |
|---|---|
| Branch | `feat/echo-continuity`, continued (no new branch), PR #123 still open |
| Phase 01 head | `d15730b` |
| Unit tests at the start | 1468 of 1468 passed (`npm test`) |
| Type-check, lint | clean |
| Phase 01 regressions | the Continuity, NEXUS and Study Coach tests passed before any change |
| Blueprint | `ECHO_CONTINUITY_Final_Blueprint.pdf` was still not in the request, the repository or the sandbox. Phase 02 was built from the brief's text alone, like Phase 01. |

What the records don't hold, found while building the planner:

- **No availability record.** Nothing in the account says how much time the
  student has on a day. `profile.dailyHourTarget` is a target, not time
  available, so it is not used as one. Time comes only from what the student
  says to Echo, and is kept for the sitting (see
  [02-intelligence.md](02-intelligence.md)).
- **No duration on a revision, a topic or a Roadmap activity.** The only
  recorded durations are journal revision sessions with minutes. Their median
  (at least three sessions) is offered as "from your journal"; otherwise Echo
  asks.
- **No page metric.** A goal counted in pages exists only as a manual goal in
  that unit; there is no page record to plan from beyond the goal itself.
- **No login, sleep or habit signal is a study record**, and none is used to
  decide that the student is back.

## The final phase (LUCID APEX and LUCID FLOW): the starting point

Pinned at `9c97bb6`, the head of Phase 03 on `feat/echo-continuity` (PR #123,
open). The final phase's blueprint, `ECHO_CONTINUITY_Final_Blueprint.pdf`, is
still not in the workspace: a search of the whole file system found nothing.
This phase follows the written brief in the session, and anything only the
blueprint says can't be checked here (BLOCKED).

What Echo's home showed before LUCID, measured on the demo build of `9c97bb6`
by `node scripts/lucid-audit.mjs --label before` (the sample account, Echo
opened from Subject Progress):

| On the home | 1440 × 900 | 390 × 844 |
|---|---|---|
| Controls (in the first screen) | 24 (14) | 24 (11) |
| Filled accent actions | 1 | 1 |
| Words (in the first screen) | 226 (144) | 215 (119) |
| Headings | 6 | 6 |
| Recommendation cards (in the first screen) | 3 (2) | 3 (2) |
| Height of the home's column | 1147 px | 1519 px |

Tasks from the home, in clicks and typed characters: record a study entry 2
and 21; start today's plan 1; see what to revise 1; see syllabus coverage 1;
see whether a goal fits 1; create a goal 2 and 24; record a mock without
typing a command 3; undo the last save 2.

In-page timings (p50 / p95, ms): Echo opens 23.4 / 115.8; a composer
keystroke, the page's own handlers 1.2 / 2.2, and to the next paint 144 / 272
(headless Chromium, bound by paint); the planner opens 90.9 / 138.9; a plan
worked out again on a new time 83.3 / 139.7; the Learning Map opens
83.7 / 131.8; a what-if slider step 63.5 / 66.5; a review from typed words
124.8 / 132. Echo's JavaScript chunks: 483,018 bytes (143,769 gzipped).

Screenshots: `evidence/lucid-before-*.jpg`. The same measures after LUCID, and
the comparison, are in [FINAL-REPORT.md](FINAL-REPORT.md).

Also found at the start:

- The Dashboard and the Study Coach keep their own calculations of the next
  step and of what's due (the audit and the plan are in
  [06-coach-retirement.md](06-coach-retirement.md)).
- Echo's workspace now sets reduced motion itself (`MotionConfig
  reducedMotion="user"`), so it holds wherever Echo opens, Discover's sample
  included.
