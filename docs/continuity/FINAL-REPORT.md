# Echo Continuity · the final phase (LUCID APEX and LUCID FLOW) · report

**Status:** review-ready in PR #123, not merged or deployed. The Study Coach
retirement is planned, not started: it waits for the owner's approval
(BLOCKED). The final-phase blueprint, `ECHO_CONTINUITY_Final_Blueprint.pdf`,
isn't in the workspace (BLOCKED), so this work follows the written brief.

Every result below is classified as **PASS**, **FAIL** or **BLOCKED**.

## 1. PR and commits

- PR #123: <https://github.com/amanjaiman1/OPCivilService/pull/123>
  (`feat/echo-continuity` into `main`). This phase starts from `9c97bb6`.
- `1eaf357` fix(echo): a subject's whole name wins over a shorter topic name
  inside it
- `d46d93a` feat(echo): LUCID FLOW: a zero-clutter home, four starting
  actions, guided views and motion
- `8870741` chore(continuity): the LUCID usability and performance audit,
  and the benchmark's LUCID figures
- `3415b02` test(continuity): LUCID in Node and in the browser; suites
  updated for the new home
- the docs commit that adds this report (its SHA is in the PR description)
- The Study Coach retirement PR: not created (BLOCKED: owner approval).

## 2. Capability inventory

Echo does 40 things across NEXUS and Phases 01–03: 15 from Phase 01 (the
briefing, the recommendations and the Learning Map), 11 from Phase 02
(planning, recovery and what-if), 13 from Phase 03 (one conversation,
corrections, Undo, History, Discover) and NEXUS's questions and connected
progress. All 40 are kept. Some are a press further than before (§6):
today's plan (Echo first asks what to plan), the Learning Map, Can I reach my
goal?, creating a goal from a button, and a recommendation's other actions
(now under Why this?). The matrix is in §7.

## 3. Before and after

Screenshots of the demo, before (`9c97bb6`) and after, made the same way by
`scripts/lucid-audit.mjs` (in `docs/continuity/evidence`):

| | Before | After |
|---|---|---|
| The home, 1440 × 900 | `lucid-before-home-1440.jpg` | `lucid-after-home-1440.jpg` |
| The home, 390 × 844 | `lucid-before-home-390.jpg` | `lucid-after-home-390.jpg` |
| Recording, at the review | `lucid-before-record-review.jpg` | `lucid-after-record-review.jpg` |
| Starting today's plan | `lucid-before-plan-start.jpg` | `lucid-after-plan-start.jpg` |
| What to revise | `lucid-before-revise.jpg` | `lucid-after-revise.jpg` |
| Progress | `lucid-before-progress.jpg` | `lucid-after-progress.jpg` |
| Whether a goal fits | `lucid-before-goal-fits.jpg` | `lucid-after-goal-fits.jpg` |

## 4. A first-time student's workflows

Screenshots from the usability tests: `lucid-record-ready-1440`,
`lucid-record-review-1440`, `lucid-plan-objective-1440`,
`lucid-plan-goal-1440`, `lucid-plan-estimate-1440`,
`lucid-plan-result-1440`, `lucid-revise-1440`, `lucid-progress-1440`,
`lucid-goal-1440`, `lucid-goal-moved-1440`, `lucid-comeback-1440`,
`lucid-correction-review-1440`, `lucid-undo-review-1440`,
`lucid-review-1440`, `lucid-outcome-1440`, `lucid-why-1440`,
`lucid-discover-1440`, and a new student's first opening,
`one-echo-a-new-student-1440`. Phones: `lucid-home-390`, `lucid-home-320`,
`lucid-record-390`, `lucid-plan-390`, `lucid-progress-390`. Themes:
`lucid-home-<theme>-1440` and `lucid-progress-<theme>-1440`.

Recordings of the transitions: `lucid-flow-record.webm` (Record my day to
the review), `lucid-flow-plan.webm` (Plan my study to the plan) and
`lucid-flow-progress.webm` (See my progress, Can I reach my goal?, the
slider, and back).

## 5. Phones and desktops

| Check | Where | Result |
|---|---|---|
| 390 × 844 and 320 × 640, touch: the home, recording, planning and progress; no sideways scrolling; targets of 44 px; the composer in the first screen | L19 | PASS |
| Nine widths, 320 to 1920 px: the home and History; what to plan, the plan, your progress, Can I reach my goal? and the welcome back; the briefing and the map | `one-echo`, `horizon`, `continuity`, `nexus` | PASS |
| Lavender, Light, Dark and Crimson Liquid Glass | M04, `horizon`, `continuity`, `nexus` | PASS |
| Reduced motion | M03, `one-echo`, `horizon`, `continuity`, `nexus` | PASS |

## 6. Interaction counts and density

From the home, on the demo, by `scripts/lucid-audit.mjs` (clicks, typed
characters):

| Task | Before | After |
|---|---|---|
| Record a study entry, guided | (no guided way) | **5 clicks, 0 characters** |
| Record a study entry, typed | 2 clicks, 21 characters | 1 click, 37 characters |
| Start today's plan (to the time question) | 1 | 2 (what to plan comes first) |
| See what to revise | 1 | 1 |
| See syllabus coverage | 1 | 1 |
| See every subject (the Learning Map) | 1 | 2 |
| See whether a goal fits | 1 | 2 |
| Create a goal | 2 clicks, 24 characters | 4 clicks, 24 characters (typed in full: 1 click) |
| Record a mock without typing a command | 3 | 4 |
| Undo the last save | 2 | 2 |

A student who doesn't type can now record study time, a finished topic or a
revision. Typed recording takes 16 more characters, because Record my day
opens the guided view instead of pre-filling "Today I studied ". Five tasks
take more presses than before, because they moved off the home: starting
today's plan (+1, Echo first asks what to plan), seeing every subject (+1),
seeing whether a goal fits (+1), recording a mock without typing a command
(+1) and creating a goal from a button (+2; typing it in full takes one
press).

The home as it opens:

| | 1440 × 900, before → after | 390 × 844, before → after |
|---|---|---|
| Controls (in the first screen) | 24 (14) → 18 (18) | 24 (11) → 18 (14) |
| Filled accent actions | 1 → 1 | 1 → 1 |
| Words (in the first screen) | 226 (144) → 136 (136) | 215 (119) → 125 (92) |
| Headings | 6 → 5 | 6 → 5 |
| Recommendation cards | 3 → 1 | 3 → 1 |
| Height of the home's column | 1147 → 705 px | 1519 → 1000 px |

At 1440 × 900 the whole home now fits in the first screen (705 px of
825 px), which is why every control is in it.

## 7. Preservation matrix

| Capability | Phase | Where a student finds it now | Checked by | Result |
|---|---|---|---|---|
| The context, never read from a blank store | 01 | unchanged | F01–F21, DG02 | PASS |
| The last day recorded, named as it was | 01 | the greeting's line | `continuity` | PASS |
| Today so far | 01 | See my progress | `continuity`, `continuity-accounts` | PASS |
| What remains, as counts | 01 | See my progress | `continuity` | PASS |
| One recommendation, at most two more | 01 | the home; "2 more suggestions" | `continuity`, `one-echo` | PASS |
| Why?, the records behind it | 01 | Why this? | `continuity`, L14 | PASS |
| Not now, in the shared decision log | 01 | unchanged | `continuity` | PASS |
| Accepting a recommendation | 01 | its one filled action | F tests | PASS |
| View revision, Open on the Roadmap | 01 | under Why this? ("Other ways") | `continuity` | PASS |
| Prepare Focus from a recommendation | 01 | the filled action | `continuity` | PASS |
| The Learning Map, by keyboard too | 01 | See my progress → See every subject | `continuity`, L08 | PASS |
| The map opened on a subject from an answer | 01 | unchanged | `continuity` | PASS |
| Learning and revision questions, typed | 01 | unchanged | `continuity` | PASS |
| How current the records are, and Refresh | 01 | the home and See my progress | `continuity-accounts` | PASS |
| Empty states, never a bare 0% | 01 | unchanged | `continuity-accounts` | PASS |
| Today's plan | 02 | Plan my study → Today | `horizon`, L03–L06 | PASS |
| The week's plan, days off, time per day | 02 | Plan my study → This week | `horizon` | PASS |
| A goal's plan | 02 | → A specific goal, or Use this plan | L03, `horizon` | PASS |
| Adjusting this week's plan | 02 | → Continue existing preparation; from the Roadmap | L03 | PASS |
| Plans asked for in words | 02 | unchanged | `horizon` | PASS |
| Estimates asked, never assumed | 02 | one at a time | L05, `horizon` | PASS |
| The choices when it doesn't fit | 02 | the same four, in plainer words | `horizon`, H unit tests | PASS |
| A plan reviewed, saved and read back, Focus offered | 02 | unchanged, "Review my plan" | `horizon` | PASS |
| What-if: time, missed days, deadline, time per item, Reset, Use this plan | 02 | Can I reach my goal? (More options, How this was worked out) | `horizon`, L09, L10 | PASS |
| What-if questions, typed | 02 | unchanged | `horizon` | PASS |
| The welcome back after a gap; unrecorded study | 02 | unchanged; "Skip for now" | `horizon-accounts`, `one-echo-accounts` C, L11 | PASS |
| One orb with Echo's real state | 03 | plus an answer, an error and the microphone's level | `one-echo`, L15, L16 | PASS |
| The composer first: English, Hindi, Hinglish, voice | 03 | unchanged | `one-echo`, `echo` | PASS |
| Follow-ups ("Actually, use five", "Use that") | 03 | unchanged | `one-echo` D | PASS |
| A correction before Confirm | 03 | unchanged | `one-echo` E | PASS |
| A correction after Confirm | 03 | plus "This will update your existing entry." | `one-echo` F, L12 | PASS |
| Safe Undo | 03 | plus what it does, said | `one-echo` G, L13 | PASS |
| History of Echo's saves | 03 | the header; Correct something | `one-echo`, L17 | PASS |
| Which goal?, and a target changed in words | 03 | unchanged | `one-echo` I | PASS |
| Discover by intention | 03 | More things Echo can do: eight needs, with ways in without words | `one-echo`, `nexus`, L17, LU03 | PASS |
| The four shortcuts | 03 | the four starting actions; "Create a goal" in Reach a goal and from Short Term Goals | `one-echo`, L01 | PASS |
| Cancel saves nothing | 03 | unchanged | `one-echo` E, L02 | PASS |
| Saves by the server, read back; two devices | 03 | unchanged | `one-echo-accounts`, `horizon-accounts` | PASS |
| Echo paused from the Admin Center (saving refused while paused) | 03 | unchanged | `echo-account` unit tests | PASS |
| Questions about the records, connected progress | NEXUS | unchanged | `nexus` | PASS |

## 8. The Study Coach migration matrix

In [06-coach-retirement.md](06-coach-retirement.md): the seven views and the
nine Suggestions rules, each with where it is in Echo and whether it matches;
what stays out of Echo; the parity tests D01–D03; the exact Dashboard change;
the places that link to the Coach; the gates; and six decisions for the
owner.

## 9. Security and privacy

| Check | Result |
|---|---|
| One write path: guided words go through `EchoController.proposeWords`, which reads them as typed words; plans through `proposePlan`; nothing saves before Confirm (LU01, LU02, LU04, L02, L15) | PASS |
| Nothing new stored or synced: `SNAPSHOT_KEYS` unchanged; the view and the planner's inputs in memory only (DG03) | PASS |
| No network call or browser storage in the new views (searched for `fetch`, storage and cookies) | PASS |
| No HTML injected: no `dangerouslySetInnerHTML` or `innerHTML` in Echo's or Continuity's components (searched) | PASS |
| No new dependency: `package.json` gains two scripts | PASS |
| Permissions: health readings still need Echo's permission in the review; goals measured from My Health are left out of your progress without it, and it says so; the diary is never suggested (LU03) | PASS |
| The existing security and isolation tests (`echo-security`, `echo-isolation`, `discover-security`, `capture-draft-security`, and others) | PASS (in the 1537) |
| The reading fix (`1eaf357`) narrows a subject-and-topic overlap; it adds no input path | PASS (LU01, the Echo corpus tests) |
| A penetration test or a dependency audit | not done in this phase |

## 10. Data Guardian

| | What it shows | Result |
|---|---|---|
| DG01 | Every test account is synthetic (`echo-synthetic:`); Data Guardian refuses a synthetic backup for production recovery | PASS |
| DG02 | A backup written and restored (checked as a Data Guardian recovery file) gives the same briefing, learning totals, progress answers, Echo's History and plan | PASS |
| DG03 | LUCID adds no stored key | PASS |

No production or real student data was used anywhere in this phase.

## 11. Performance

The reference device: Intel Xeon Platinum 8488C, 8 vCPUs, 30 GB of memory,
Linux, Node 22.23.4; the browser figures come from headless Chromium
(Playwright) on a production build of the demo.

**Echo's guidance on the device** (`npm run continuity:bench`, after a change
to the records). Target: under 100 ms at p95.

| What | Demo sample | Heavy account | Result |
|---|---|---|---|
| The home and See my progress (briefing, learning summary, priorities, progress answers) | median 2.7 ms, p95 4.3 ms | median 10.3 ms, p95 15.5 ms | PASS |
| Today's plan and the week's | median 2.7 ms, slowest 4.0 ms | median 18.2 ms, slowest 20.5 ms | PASS |
| A what-if slider step | 30 µs | 16 µs | PASS |

The demo sample has 111 journal days, 108 topics, 26 revision items, 2 plans
and 5 goals. The heavy account has 730 journal days, 1000 topics, 600
revision items, 52 plans and 12 goals.

**In the browser** (`scripts/lucid-audit.mjs`, p50 / p95 in ms; in the rows
with 5 to 8 samples, the p95 is the slowest one):

| | Before | After |
|---|---|---|
| Echo opens | 23.4 / 115.8 | 19.0 / 114.6 |
| A keystroke, the page's own handlers | 1.2 / 2.2 | 1.1 / 2.2 |
| A keystroke, to the next paint (headless, bound by paint) | 144 / 272 | 152 / 216 |
| The planner opens | 90.9 / 138.9 | 84.3 / 199.9 |
| A plan worked out again on a new time | 83.3 / 139.7 | 56.0 / 182.7 |
| The Learning Map opens (before) / See my progress opens (after) | 83.7 / 131.8 | 86.6 / 139.2 |
| A what-if slider step | 63.5 / 66.5 | 67.0 / 70.4 |
| A review from typed words | 124.8 / 132.0 | 118.6 / 128.0 |

The planner's p95 and the recalculated plan's p95 are each the slowest of six
samples; their medians fell. These figures don't show a regression or an
improvement either way.

**Motion** (M01, M02): a view is in the page 26–51 ms after the press and
settles 290–424 ms after it appears (300 ms configured); Back settles
291–366 ms after it appears (240 ms configured). Layout shift while typing
is 0. Nothing waits for an animation.

**Bundle**: Echo's chunks went from 483,018 to 520,654 bytes (+7.8%), and
gzipped from 143,769 to 153,527 (+9,758 bytes, +6.8%). All chunks, gzipped,
went from 2,270,636 to 2,283,431 (+0.6%). Echo's workspace loads only when
Echo opens.

## 12. Tests run

The full table is in [05-tests.md](05-tests.md). In short:

- **PASS:** unit tests 1537 of 1537; type-check, lint, class check, build;
  LUCID 23 of 23 (L02–L20, M01–M04); one-echo 13, one-echo-accounts 4
  (with L01 and L11), horizon 11, horizon-accounts 4, continuity 10,
  continuity-accounts 3, nexus 14, echo 25, home 20, discover 28,
  project-one 17, focus 15, genesis 36; goals (accounts and phones) 26;
  habits (demo and phones) 9.
- **FAIL, also at `9c97bb6`:** one scenario each in goals (demo), habits
  (accounts) and roadmap (the first). They fail the same way on the Phase 03
  code, built and run the same way on the same day, and the NEXUS report
  notes these suites depend on the weekday. Not caused by LUCID; not
  investigated.
- **BLOCKED:** the scenarios after those three failures, which didn't run.
- **Not run:** 14 suites that use none of the selectors LUCID changed
  (listed in 05-tests.md).

## 13. Limitations

1. The blueprint PDF wasn't available, so anything only it says is unchecked.
2. No study with first-time students was possible. L01–L20 are a structured
   evaluation by scripted browsers, and nothing here claims how quickly a
   student understands a screen.
3. The Study Coach isn't retired, and the Dashboard still works out its own
   next step (D01–D02 show where it differs). Both wait for the owner's
   approval.
4. Five tasks take more presses than before (§6), and typed recording takes
   16 more characters.
5. Guided recording can't record the Current Affairs topic "Editorials":
   Echo reads the word as current affairs reading and asks instead of
   guessing.
6. The outcome's title is Phase 03's: "Your progress is recorded.", "Your
   plan is saved.", "Corrected." or "Undone.". It distinguishes saved on this
   device, saved to the account, verified, failed, partly saved and needing
   another look. What was saved, and each goal it moved (a line that reads
   "goal: before → after of target"), are in the lines under the title, not
   in the title itself, so the brief's example "Your study entry is saved."
   isn't used word for word.
7. Echo's chunks grew by 9,758 bytes gzipped.
8. The motion and browser timings come from headless Chromium on a server.
   Students' devices will differ.
9. Six account screenshots weren't refreshed in this phase and show Phase
   03's home: `account-first-device-refreshed`, `account-new-briefing`,
   `account-new-learning-map`, `account-second-device-saved`,
   `horizon-account-plan-made-again` and `horizon-account-stale-review`. The
   suites that make them passed on the final code.
10. Three page suites each fail one scenario that also fails at `9c97bb6`
    (§12).

## 14. Migration and configuration

None needed: no schema change, no migration, no new synced key, no new
environment variable, and no new dependency. The Admin Center's Echo controls
(`echo_audience`, `echo_typed`, `echo_voice`, `echo_execution`) work as
before. Two npm scripts were added: `test:e2e:lucid` and `lucid:audit`.
Details are in [07-rollout.md](07-rollout.md).

## 15. Rollout and rollback

In [07-rollout.md](07-rollout.md): a release staged with `echo_audience`,
checks on the deployed site, and four levels of rollback. Saving can be
stopped (`echo_execution` off) or Echo hidden (`echo_audience`) without a
deployment. Reverting the LUCID commits returns Phase 03's Echo, with
nothing to undo in the data.

## 16. What the owner needs to do

1. Review PR #123: the code, and the screenshots and recordings in
   `docs/continuity/evidence`.
2. Decide on the three page-suite failures that predate this work: re-run
   them on a weekday, or have them looked into.
3. Merge PR #123 when satisfied. Nothing is merged without you.
4. Deploy following [07-rollout.md](07-rollout.md), staged through
   `echo_audience` if you want.
5. Approve or decline retiring the Study Coach, and answer the six questions
   in [06-coach-retirement.md](06-coach-retirement.md). With your approval,
   the dependent PR is opened from `main` once #123 is merged.
6. Arrange a short session with first-time students on the four starting
   actions: the one check this work couldn't make.
7. If the final blueprint PDF exists, share it, so the work can be checked
   against it.

## 17. Go or no-go

- **PR #123 (Echo Continuity with LUCID): go for your review and merge.**
  Every Echo and Continuity check passes; nothing new is stored or sent;
  there is no migration; and rollback is an Admin Center switch or a revert.
  Before merging: your review, and a decision on the three failures that
  predate this work.
- **Retiring the Study Coach: no-go** until you approve it and answer its
  open questions.
- **How first-time students understand Echo: not claimed.** Test it with
  students after release.
