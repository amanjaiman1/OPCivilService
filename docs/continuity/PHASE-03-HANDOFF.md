# Echo Continuity · Phase 03 (Project ONE ECHO) handoff

## Where it stands

| | |
|---|---|
| Branch | `feat/echo-continuity` (Phases 01, 02 and 03 together), PR #123 |
| Phase 02 head | `11631a9` |
| Blueprint | `ECHO_CONTINUITY_Final_Blueprint.pdf` was still not provided. Built from the brief alone. The O-numbers, the journey mapping, the wording and the layout need a review against it. |
| Merged or deployed | Neither. Waiting for the owner's review. |

Echo's intelligence is now one conversation, in one composer, with one
review. A student can ask, imagine, plan, change, correct and undo, and the
words decide which: a question is answered and writes nothing, a what-if is
said to be one and writes nothing, and everything that changes a record goes
through Echo's review and Confirm, as before.

## Capability inventory

| Kind | Echo can… | For example | Writes |
|---|---|---|---|
| Read-only | answer about study, topics, revision, goals, mocks, health (with permission), yesterday, what's next, where a subject was left, what's pending, why a suggestion | "How much Polity have I completed?" | nothing |
| | **say how one goal is going** (new) | "How is my weekly study goal going?" | nothing |
| | **explain why a goal's figure went down** (new), from the records or saying it can't tell | "Why did my goal progress decrease?" | nothing |
| | **explain why a habit isn't done** (new), from the habit engine | "Why hasn't my habit completed?" | nothing |
| Hypothetical | work out a what-if: time a day, a missed day, an amount in so many days, a goal still in reach | "What if I miss tomorrow?" | nothing |
| | **imagine another target** (new) | "What if I increase my target to 40 hours?" | nothing |
| | **follow a what-if up** (new) | "Actually, use five." · "Try 45" | nothing |
| Planning | plan today, the week, a subject, a revision day; pick up after a gap; Foresight | "Plan my day. I have four hours" | nothing until Confirm |
| | **use what's on screen** (new) | "Use that plan" · "Use that" | nothing until Confirm |
| Modification | record what was done, from words, in English, Hindi or Hinglish (typed) or English (spoken) | "Today I studied Polity for two hours" | on Confirm |
| | **change a goal's target, in words** (new) | "Change my weekly goal to 40 hours" · "Make it 40 hours" | on Confirm |
| | **correct a save** (new): its subject, its time, its day, a Focus repeat | "That was History, not Polity." | on Confirm |
| | **undo a save** (new), from History or in words | "Undo that" · "Undo my last save" | on Confirm |
| Clarification | ask about a record it can't settle (in the review) | — | — |
| | **ask which goal** (new), **which day** (new), **whether study is the Focus session's** (new) | "Which goal did you mean?" | — |

## The conversation contract, in short

(Full detail in [02-intelligence.md](02-intelligence.md#phase-03-project-one-echo).)

- **Order**: planned changes; the conversation (`readConversation`); planning
  words; NEXUS's questions; NEXUS's follow-up rewrite (Path A); Echo's record
  pipeline.
- **Memory**: one thing at a time (a goal, a what-if, a plan, a save), by id,
  in the tab's memory, for the same account, session, day and health
  permission, for ten minutes. Never words, never saved, never synced.
- **Resolution**: by id, against the records as they are now, every time.
  Several goals fit: Echo asks. None: Echo says so. Nothing is guessed.

## Corrections and undo, in short

- **Before Confirm** (Path A): the words under review are rewritten and read
  again. Nothing is saved.
- **After Confirm** (Path B): Echo's own contribution to a day's study moves
  (subject, time, day) or is taken out (a Focus repeat), only when Echo's
  save added to the day and the day is as Echo left it. A fresh review with
  old and new values and what stays; never an extra entry to compensate.
- **Safe Undo**: resolve the save, check its scope and that each part is as
  Echo left it, carry the current values as preconditions, preview, Confirm,
  apply the inverse, read back, and record the undo as a save of its own.
  Never a snapshot restore; never over a later change.
- **What can be set back**: study time, a goal's target or deadline, a Roadmap
  activity's date, a revision's due day. Created records, topic completions,
  revision passes, health readings and diary entries are named with where to
  change them. "Unsupported" is an answer; "failed" is an outcome.

## The design decision

The home is **A · conversation first**: greeting, composer, briefing,
shortcuts, Discover. Measured against **B · preparation first** (the
briefing above the composer) at 320 × 640, 390 × 844, 1440 × 900 and with a
phone keyboard open: in B the composer is never in the first screen and
jumps by up to 988 px on the first key typed; in A it is always in the first
screen and never moves. The figures and screenshots are in
[03-ux.md](03-ux.md#the-design-composer-first-or-recommendation-first).

The signature orb moved into the workspace header, so Echo's identity, with
its real state, is there in every step; the home's large orb is gone.

## Journey results

All ten pass: B, D, E, F, G, H and I in the demo; A, C, F, G and J signed in
against the mock Supabase. The table is in
[05-tests.md](05-tests.md#journeys-aj).

## The contracts added or changed

| Contract | Where | Notes |
|---|---|---|
| `ConversationContext`, `ConversationAbout`, `ConversationRead`, `GoalRef`, `GoalPick` | `src/lib/continuity/conversation.ts` | `readConversation`, `resolveGoal`, `contextIsLive`, `targetIn` |
| `EchoSave`, `SavePart`, `UndoPlan`, `StudyCorrection`, `CorrectionResult` | `src/lib/continuity/saves.ts` | `echoSaves`, `undoPlan`, `correctStudy`, `studyReductions` |
| `EchoReceipt.b`, `.a`, `.c`, `.u`; `EchoChange`; `EchoStudyRow` | `src/lib/types.ts` | kept 7 days, at most 200; see [04-privacy-sync.md](04-privacy-sync.md) |
| `PlannedOperation` `journal.study.rows`; `ChangeTarget` `journal.rows`; `EchoRequest.undoOf`, `EchoResult.undoOf` | `src/lib/echo/types.ts` | an undo is checked as `eb_` + 22 hex digits, only with planned changes |
| `PlanChange` `studyRows` | `src/lib/continuity/planner.ts` | bridged in `components/echo/plan-bridge.ts` |
| `ScenarioParams.target` | `src/lib/continuity/foresight.ts` | read only in a what-if |
| `EchoAction` kinds `resolve`, `history`, `ask` | `src/lib/continuity/types.ts` | a clarification's choice; History; a question answered at once |
| `CapabilityId` (seven intentions), `ShortcutId`, `SHORTCUTS` with actions | `src/lib/nexus/suggestions.ts` | replaces the nine categories and the four category shortcuts |
| `PlanReview.origin` `undo`, `correction`; `undoOf`, `understood`, `unchanged` | `src/components/echo/controller.ts` | the review's sentences and its way back |

No server change, no new table, no new collection.

## Limitations

- **The blueprint** wasn't available (above).
- **Undo's scope** is what Echo can set back through its own actions (above).
  Echo never deletes, so a record it created stays until removed on its page.
- **Corrections** are for study time only, and only for a save that added to
  the day. A save that set a total, a day changed since, or a save of several
  subjects (Echo asks which) is explained with where to edit it instead. A
  time correction needs Echo's save to have added a single entry.
- **History** covers the last seven days, and at most 200 changes. Saves made
  before Phase 03 kept no details; they show as "A change Echo saved before
  its history kept details" and can't be undone.
- **The conversation reader is English.** Records typed in Hindi or Hinglish
  still go through Echo's pipeline as before, but "make it 40 hours", "that
  was History" and "undo that" are read in English only (bar "kal" and
  "aaj" for days). Speech is English only, as the composer now says.
- **What-if follow-ups** cover the time a day and the target. A missed day
  or another deadline is changed in Foresight.
- **"Use that" on a time what-if** opens the plan with that time; the plan's
  own review follows, as with Foresight's "Use this plan".
- **The design comparison** reordered the same page in the browser; it is a
  measurement, not a study with students.
- **Accessibility** is checked automatically in the browser (targets, focus,
  labels, live regions, reduced motion, widths). There was no audit with a
  screen reader. The header's round buttons are 41.6 px on screens up to
  380 px wide.
- **The review's heading** is "Here's what I'll update" for corrections and
  undos too.
- **Found, not changed (pre-existing)**: NEXUS's evidence lists link Focus
  records to `/focus` (`src/lib/nexus/awareness.ts`, `PAGES.focus`), which
  isn't a page; Focus Mode is a dialog. The new correction answers link to the
  Journal instead.
- **Not checked in a browser**: corrections and undo by voice (they go
  through the same `interpret()` as typed words); the Goals, Habits and
  Roadmap page suites.

## What Phase 04 needs

- The exhaustive benchmarking the directive reserved for it, including
  History with 200 receipts and the conversation reader on long sessions.
- A decision on undo beyond what Echo can set back: a reviewed delete for
  records Echo created, and setting back a topic's status or a revision pass.
- Corrections beyond study time (a health reading, with the permission; a
  mock's score; a topic).
- The conversation reader in Hindi and Hinglish, with the same tests.
- A link for Focus records that goes somewhere (above).
- A review of the wording, the journey mapping and the layout against the
  blueprint, and of the A/B decision with students if wanted.
- Still open from Phase 02: Home drawing on `prioritize()` and the comeback,
  saving availability, durations in the records.
