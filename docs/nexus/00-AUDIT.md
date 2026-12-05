# Project NEXUS · 00 · Audit

What Echo and the records it connects did before this work, measured rather
than assumed. The starting point is `main` at `7948cef` (Merge pull request
#120). On that commit, 1393 unit tests passed and the type-check and lint were
clean.

## How the audit was done

- Read the code paths that the brief's journeys run through:
  - Echo's pipeline (`src/lib/echo`) and its workspace (`src/components/echo`);
  - the Goals Engine (`src/lib/goals.ts`) and the Habit Engine (`src/lib/habit-engine.ts`);
  - the Goal Studio's reading of words (`src/lib/intent/recognize.ts`);
  - Short Term Goals (`src/components/goals`);
  - the learning records (journal, Subject Progress, Revision Tracker);
  - the Roadmap, Focus Mode, and the store and its sync.
- Ran the brief's sentences through Echo's real pipeline, on the synthetic
  Phase 03 account (`phase03Data()` in `tests/echo/fixtures.ts`). The same
  probe ran on `main` (in a separate worktree) and on this branch. Both
  outputs are quoted below.
- Took "before" pictures on a production build of `main` at `7948cef`, in
  the demo, on 5 December 2026. Echo was opened from the dock's wheel and
  Short Term Goals scrolled to its list. The same steps were then run on
  this branch's build for the "after" pictures
  (`docs/nexus/evidence/before-after`).

## Findings

| # | What was wrong on `main` | Evidence | What changed (commit) |
|---|---|---|---|
| 1 | "I want to run 30 km this week" was **recorded as a 30 km run today**. | Probe: `life.day.apply life.runKm state=valid op=create proposed=30 km` | An intention ("I want to…") is never a record. The same words now propose a goal: `goal.create state=valid`. (941483f) |
| 2 | **Goals could not read My Health.** `GOAL_METRICS` had 16 metrics; the only one from My Health was deep work. The Habit Engine read nine My Health measures: run, walk, exercise, meditation, water, sleep, screen time, bedtime and wake time. A running goal could only be kept by hand, so recording a run never moved it. | `git show main:src/lib/goals.ts` (metric ids) and `main:src/lib/habit-engine.ts` | Seven My Health goal metrics that read the same day through one shared rule (`lifeReading`), used by both engines. (941483f) |
| 3 | "Create a goal to run 30 km this week" stopped at "how will it be measured?", and the only answer offered was "Track it by hand". | Probe: `goal.create state=needs_info reasons=missing_metric` | Echo's goal creation reads the words the way the Goal Studio does (`recognizeIntent`): Health, distance run, weekly, from My Health. (941483f) |
| 4 | The revision goal counted queue items by their **last** revision day. A topic revised last week and again this week dropped out of last week's figure. Revision sessions in the journal on topics not on the queue never counted. | `main:src/lib/goals.ts` lines 467–472 (`r.lastRevised` inside the window) | Topics revised are read from each item's pass history plus the journal's sessions, one pass per topic per day. Added: total passes, and topics revised in one subject. (941483f) |
| 5 | "I completed the Montagu-Chelmsford Reforms under Modern History" offered only "Socio-Religious Reform", a different topic, and gave no way to add the new one. | Probe: `state=ambiguous reasons=fuzzy_match_needs_confirmation options=Socio-Religious Reform` | The choices now include "Add “Montagu-Chelmsford Reforms” to Modern History and mark it completed", made in the same save. (32916df) |
| 6 | Questions about progress were refused. | Probe: "How much have I studied today?" → `nothing_to_record reasons=question_not_a_record` | The pipeline still refuses a question as a record. The workspace now answers it from the records first, and writes nothing. (ed57220, ca9a088) |
| 7 | Follow-ups were misread. "Make it 40 hours instead" became 40 hours of Modern History study, refused as more than 24 hours in a day. "Add another two kilometres" had nothing to record. | Probe: `study.log mode=set … state=invalid reasons=day_total_exceeds_24h`; `nothing_to_record` | A short follow-up is read against what was said last in the same session and shown as the whole sentence before review. With nothing to refer to, Echo says so. (ed57220, 2ede761) |
| 8 | In "Actually, I ran only 3 km today", the word "Actually" became a clause of its own and was listed as not understood. | Probe: `unresolved: "Actually" no_recordable_information` | A lone turn word joins the next clause. "Actually" with an amount, or "only" with a number, means the new total. (941483f) |
| 9 | Short Term Goals was one list. Category existed only as a filter inside Filters. A goal with no recognisable activity defaulted to Study. | `main:src/components/goals/ascend-library.tsx` line 146; [before](evidence/before-after/before-goals-library-desktop.jpg), [after](evidence/before-after/after-goals-library-desktop.jpg) | The list is grouped by category, in the product's order, with quick category choices. One category rule is shared by the Studio, Echo and older goals; a goal nothing measures falls back to Personal. A mis-filed goal is only offered a better category. (941483f) |
| 10 | Echo opened on "How was your study day?", with "Enable voice" and "Start typing". Nothing came from the records: no greeting, no suggestions, no answers. Three example sentences didn't show what else Echo could do. | [before](evidence/before-after/before-echo-first-open-desktop.jpg), [after](evidence/before-after/after-echo-first-open-desktop.jpg) | The home: a greeting from the records, the orb, one composer, up to three suggestions, four shortcuts and Discover Echo. (ca9a088) |
| 11 | Echo opened from three places only: the dock's wheel, inside Your day, and Discover's sample. No page where the work happens offered it, and none could say where it was opened from. | `git grep useEcho main -- src`: `use-radial-actions.ts`, `capture-workspace.tsx`, `discover/integration.ts` | "Ask Echo" on Goals, My Health, Subject Progress, Revision and the Roadmap, through a launch bridge that keeps the pages free of Echo's code. (ca9a088) |

Sentences that already behaved correctly on `main` and still do: "I revised
Parliament today" (a revision session, with the "not on your revision queue"
warning).

## What was kept as it was

These were in place on `main`, are relied on by this work, and are unchanged:

- The confirmation boundary. Echo proposes; only the changes the student ticks
  are saved, after one Confirm.
- Durable idempotency. A save repeated after a failure writes nothing twice.
- Demo isolation. The sample account lives in the tab's memory and writes
  nowhere.
- Permissions asked for when needed: health readings and the diary.
- The rule that nothing outside Echo imports Echo (`tests/echo-isolation.test.ts`).
- No network, no model service and no paid API in interpretation. Speech
  recognition runs on the device.
- The server's save for signed-in accounts (`echo_commit`) and the Admin
  Center's runtime controls.

## Raw probe output

Recorded on 5 December 2026 with `node --import tsx .echo-cache/nexus/probe.ts`
(a scratch script, not committed). The account is the synthetic Phase 03
account.

`main` (7948cef):

```
» I want to run 30 km this week
  proposal: life.day.apply field=life.runKm state=valid op=create   proposed={"kind":"number","value":30,"unit":"km"}
» Create a goal to run 30 km this week
  proposal: goal.create field=goals.goal.title state=needs_info op=create reasons=missing_metric
    options=Track it by hand: you update the figure as you go
» I completed the Montagu-Chelmsford Reforms under Modern History
  proposal: journal.day.apply field=journal.completedTopics state=ambiguous reasons=fuzzy_match_needs_confirmation
    options=Socio-Religious Reform
» How much have I studied today?
  status=nothing_to_record reasons=question_not_a_record
» Make it 40 hours instead
  proposal: journal.day.apply field=journal.study.minutes state=invalid op=replace reasons=day_total_exceeds_24h
» Add another two kilometres
  status=nothing_to_record reasons=no_recordable_information
» Actually, I ran only 3 km today
  unresolved: "Actually" no_recordable_information
  proposal: life.day.apply field=life.runKm state=valid op=create
```

This branch:

```
» I want to run 30 km this week
  proposal: goal.create field=goals.goal.title state=valid op=create
» Create a goal to run 30 km this week
  proposal: goal.create field=goals.goal.title state=valid op=create
» I completed the Montagu-Chelmsford Reforms under Modern History
  proposal: … state=ambiguous
    options=Add “Montagu-Chelmsford Reforms” to Modern History and mark it completed | Socio-Religious Reform
» How much have I studied today?
  status=nothing_to_record reasons=question_not_a_record     (answered by the workspace before the pipeline)
» Make it 40 hours instead
  (pipeline unchanged; the workspace resolves the follow-up first, or says there's nothing recent to change)
» Add another two kilometres
  (pipeline unchanged; the workspace reads it as "I ran another 2 km today" after a run)
» Actually, I ran only 3 km today
  clause: intent=life.measure mode=set     (no unresolved "Actually")
```
