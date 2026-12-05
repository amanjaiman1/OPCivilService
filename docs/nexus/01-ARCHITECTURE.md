# Project NEXUS · 01 · Architecture

NEXUS makes Echo the place where a student records, sets up and asks about
their preparation, and makes every record count wherever it belongs. It adds
no store, no collection and no server code. Every number is still worked out
by the engine that already owned it, from the one record that holds the
fact.

## Rules the design keeps

1. **One record per fact.** A run is one value on one My Health day. A weekly
   running goal and a daily running habit both read that value, and neither
   keeps a copy. Correcting or deleting the day changes both at once.
2. **The engines own the numbers.** Goals are measured by `computeGoalProgress`
   (`src/lib/goals.ts`) and habits by the Habit Engine (`src/lib/habit-engine.ts`).
   NEXUS added metrics to the Goals Engine and gave both engines one shared
   reading rule (`src/lib/nexus/readings.ts`). Nothing else adds anything up.
3. **Echo proposes and the student confirms.** Every write goes through Echo's
   existing pipeline, the review, one Confirm, and the store action that owns
   the record. Answers, suggestions, the greeting and follow-up reading are
   pure reads.
4. **Nothing outside Echo imports Echo.** `tests/echo-isolation.test.ts` reads
   every import in `src/`. Pages reach Echo through a small bridge
   (`src/lib/echo-launch.ts`) that Echo's provider registers with, so a page
   loads none of Echo's engine.
5. **Reading is cheap and pure.** Everything Echo reads to greet, suggest or
   answer is a pure function of the account's records, memoised on them
   (timings in [11-PERFORMANCE-REPORT.md](11-PERFORMANCE-REPORT.md)).

## The picture

```mermaid
flowchart TB
  subgraph pages["Pages"]
    G["Short Term Goals"]
    H["My Health"]
    SP["Subject Progress"]
    RV["Revision"]
    RM["Roadmap"]
  end
  AE["AskEcho button\ncomponents/nexus/ask-echo.tsx"]
  BR["Launch bridge\nlib/echo-launch.ts"]
  subgraph echo["Echo (components/echo, lib/echo)"]
    PR["EchoProvider\nregisters the opener"]
    CT["EchoController\nanswer · follow-up · launch · save"]
    HM["Home\necho-home.tsx"]
    RVW["Review + connected preview"]
    OUT["Outcome + connected progress"]
    PIPE["Pipeline: language → intent → entity →\nmapping → reconciliation → validation"]
    FU["Follow-ups\nlib/echo/conversation/followup.ts"]
  end
  subgraph read["Read-only intelligence (lib/nexus)"]
    AW["awareness.ts\nanswers · memory · recommendations"]
    SG["suggestions.ts\ngreeting · cards · Discover"]
    GC["goal-connection.ts\nconnect a hand-kept goal"]
    REG["activity-registry.ts\n(description, held to the engines by tests)"]
  end
  subgraph engines["Engines"]
    GE["Goals Engine\nlib/goals.ts"]
    HE["Habit Engine\nlib/habit-engine.ts"]
    RD["lifeReading\nlib/nexus/readings.ts"]
    IMP["progressFeedback\nlib/intent/impact.ts"]
  end
  ST[("Store: one account's records\njournal · lifeLog · revisions · subjects ·\nplans · goals · habits · mocks · books …")]

  G & H & SP & RV & RM --> AE --> BR --> PR --> CT
  CT --> HM
  CT -->|question| AW
  CT -->|short follow-up| FU --> PIPE
  CT -->|words| PIPE --> RVW -->|Confirm| ST
  ST --> OUT
  HM --> SG --> AW
  AW & SG & GC --> GE & HE
  GE & HE --> RD
  GE & HE & RD --> ST
  RVW & OUT --> IMP --> GE & HE
```

## The parts

| Part | File | What it does |
|---|---|---|
| Reading rule | `src/lib/nexus/readings.ts` | `lifeReading(day, kind)`: a real reading of one My Health measure, or null. A blank, zero distance or NaN is not a reading. Zero screen time is. Both engines use it. |
| Goals Engine | `src/lib/goals.ts` | 11 new metrics: 7 from My Health, plus total revision passes, topics finished in one subject, topics revised in one subject, and planned activities finished. `revisionPasses` now reads pass history. Also `categoryForGoal`, `suggestedRecategorisation` and `atTarget`, which handles a limit kept ("at most"). |
| Habit Engine | `src/lib/habit-engine.ts` | `activityEvents` reads My Health through `lifeReading`. This is a pure refactor: the same values as before. |
| Activity registry | `src/lib/nexus/activity-registry.ts` | 19 activities, each with its owning record, the day it counts on, its unit, how goals and habits add it up, its permission, and what a correction does. A description only. `tests/nexus-goals.test.ts` holds it to the engines' metric lists. Rendered in [04-ACTIVITY-REGISTRY.md](04-ACTIVITY-REGISTRY.md). |
| Goal connection | `src/lib/nexus/goal-connection.ts` | `connectionOffer`: a goal kept by hand that a record can now measure, with both figures to compare. Shown in the goal's workspace by `components/goals/nexus-goal-offers.tsx`. Nothing changes until the student presses Connect. |
| Awareness | `src/lib/nexus/awareness.ts` | `answerQuestion`, `learningMemory`, `recommendations`, `periodOf`. Answers questions from the records, and needs the health permission for health readings. It never reads diary text. |
| Suggestions | `src/lib/nexus/suggestions.ts` | `greetingOf`, `suggestionCards` (up to three, each with its reason), `discoverCatalogue` (nine categories of tested examples), `SHORTCUTS` (four). |
| Follow-ups | `src/lib/echo/conversation/followup.ts` | `resolveFollowUp`: turns "make it 40 hours instead" into the whole sentence, from the last turn of this account and session (kept 10 minutes, in memory). |
| Pipeline changes | `src/lib/echo/language`, `agents`, `modules`, `registry` | The intention guard, turn words, goal creation through `recognizeIntent`, a new topic completed in one save, early revision choices, the queue joined from a pass, and registry version `2026-12-05.4`. |
| Controller | `src/components/echo/controller.ts` | `interpret()` answers a question, then resolves a follow-up, then proposes. Added `ask`, `setLaunch`, `dismissAnswer`, `rememberTurn`, and `SaveState.before` (the records when Save was pressed). |
| Home | `src/components/echo/echo-home.tsx` | The greeting, the signature orb, the composer, suggestions, shortcuts and Discover. The orb's state is read from the controller (`signatureStateOf`). |
| Answer card | `src/components/echo/echo-answer.tsx` | The question as Echo understood it, the answer, what it's made of, its sources and its actions. Writes nothing. |
| Actions | `src/components/echo/echo-actions.tsx` | Puts words in the composer, opens a page, or prepares a Focus session (`src/lib/focus/preset.ts`) that Focus Setup reads once. |
| Connected progress | `src/components/echo/connected-progress.tsx` | In the review, `previewState` applies the ticked changes to a copy with the same pure functions Echo writes with, then measures every goal and habit. In the outcome, it measures before and after the save. |
| Launch bridge | `src/lib/echo-launch.ts`, `src/components/nexus/ask-echo.tsx` | "Ask Echo" on five pages. It shows only while Echo can open, and passes only the area (and optionally a subject, topic or starting words). |
| Short Term Goals | `src/components/goals/ascend-library.tsx` | Goals grouped by category, with quick category choices (`categoryCounts` in `src/lib/ascend.ts`). |
| Concepts | `src/app/nexus-concepts` | The three design concepts. A 404 in production unless `NEXT_PUBLIC_NEXUS_CONCEPTS=1`. |

## What happens to a sentence

1. **The words reach the controller** from the home's composer, a voice
   transcript, a suggestion or a Discover example. Examples and suggestions
   only fill the composer. Nothing is sent until Review.
2. **A question is answered.** `isAccountQuestion` → `answerQuestion` →
   an `AnswerCard`. The stage stays on Tell, and nothing is proposed or
   written. A question Echo can't answer gets a reply that says so and lists
   questions it can.
3. **A follow-up is resolved.** When the last turn of this account and session
   is live, `resolveFollowUp` either rewrites the words into a whole sentence,
   shown to the student, or says it can't tell what they refer to.
4. **Otherwise the pipeline proposes**, as before NEXUS, with the new rules
   described in [05-ECHO-INTELLIGENCE.md](05-ECHO-INTELLIGENCE.md) and
   [06-LEARNING-LIFECYCLE.md](06-LEARNING-LIFECYCLE.md).
5. **The review** shows each change, any questions, and "Saving this would
   also move": every goal and habit the ticked changes would move, measured by
   their own engines on the records as they would be.
6. **Confirm** saves through the store action that owns each record. For a
   signed-in account, this goes through the server's `echo_commit`, unchanged.
7. **The outcome** shows "Connected progress": the engines run on the records
   as they were when Save was pressed and as they are now. Only real
   differences are listed.

## Operations and the components that carry them

| The student… | Understood by | Written by (store action) | Measured by | Shown in |
|---|---|---|---|---|
| "I want to run 30 km this week" | `capture.ts` intention cue → `goal.create` → `planning.ts` `readGoalWords` (`recognizeIntent`) | `upsertGoal` | Goals Engine `runKm` → `lifeReading` | Review card ("New goal"), Short Term Goals → Health |
| "I ran 4 km today" | `life.measure` → `life.runKm` → reconciliation: create, add, or ask "add or total?" | `life.day.apply` → `upsertLifeEntry` | Goals `runKm` and Habits `runKm`, both through `lifeReading` | `ConnectedPreview`, then `ConnectedOutcome` |
| "Add another two kilometres" | `resolveFollowUp` → "I ran another 2 km today" → pipeline (add) | `upsertLifeEntry` | the same | Follow-up notice in the review |
| "Actually, I ran only 3 km today" | `segment.ts` turn word; "actually" or "only" with an amount → replace | `upsertLifeEntry` | the same | "Replaces what's there", "now 7 of 30 km after the correction" |
| Saves or clears a day in My Health's form | `life-form.tsx` | `upsertLifeEntry` / `deleteLifeEntry` | the same | The goal card and the save notice |
| "I completed X in Modern History" (new topic) | Entity agent: subject resolved beside the unknown topic; `newTopicName` → choice `create=topic` | `journal.day.apply` with `topic.create` → `saveJournalEntry` (`customTopicId`) | `topicsCompleted`, `subjectTopicsCompleted`, the topics habit | Review |
| Revises a topic before its day | Reconciliation → choice: an extra revision, or the revision done early | `journal.day.apply` (revision session) | `revisionPasses`, `revisionPassesTotal`, `subjectRevisions`, the revision habit | Review |
| "How much have I studied this week?" | `answerQuestion` (study) | nothing | the journal, read directly | `AnswerCard` |
| "What should I focus on next? I have 45 minutes" | `answerQuestion` (next) → `recommendations` | nothing; a Focus preset waits in memory for one minute | — | `AnswerCard` → Focus Setup, prefilled |
| Presses "Set a goal with Echo" on Goals | `AskEcho` → `launchEcho({ area: "goals" })` → `open(from)` → `setLaunch` | nothing | — | Home with the Goals placeholder and Discover open on Goals |
| Connects a hand-kept goal to My Health | `connectionOffer` | `upsertGoal`, after Connect | Goals Engine | Goal workspace, both figures shown first |
| Accepts a better category | `suggestedRecategorisation` | `upsertGoal`, after the press | — | Goal workspace |
