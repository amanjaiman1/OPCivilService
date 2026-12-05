# Project NEXUS · 02 · Feature parity

Parity means one thing can be done, and counted, the same way wherever a
student meets it: on its own page, by telling Echo, by asking Echo, and in
every goal and habit that should read it. This matrix shows where that holds
on this branch and where it doesn't.

Sources: the engines' metric lists (`GOAL_METRICS` in `src/lib/goals.ts`,
`HABIT_METRICS` in `src/lib/habit-engine.ts`), Echo's field registry
([FIELD_COVERAGE_MATRIX.md](../echo/FIELD_COVERAGE_MATRIX.md), registry
`2026-12-05.4`), the questions in `src/lib/nexus/awareness.ts`, and probes of
the pipeline.

- ✓ means it works and a unit or browser test covers it.
- "untested" means it is implemented and was tried by hand, but no test
  checks what it says.
- "New" means it was added in NEXUS.

## Recording and measuring each activity

| Activity | Recorded on a page | Told to Echo | Asked of Echo | A goal measures it | A habit measures it |
|---|---|---|---|---|---|
| Study time | Daily Journal, Daily Capture, Focus credit | ✓ "Today I studied Polity for two hours" (add, set, correct) | ✓ New: today and this week; yesterday (untested) | ✓ `studyHours`, `studyDays`, `studyStreak` | ✓ `studyHours` |
| Study time on one subject | the same | ✓ | ✓ New: "How much Polity have I studied this week?" | ✓ `subjectHours` | ✓ `subjectHours` |
| Deep work | My Health | ✓ | ✗ not answered | ✓ `deepWorkHours` | ✗ none |
| Topics completed | Daily Journal, Daily Capture | ✓, and new: a topic not yet in the syllabus is added and completed in one save | New: "How many topics have I completed this month?" (untested) | ✓ `topicsCompleted`; new: `subjectTopicsCompleted` | ✓ `topicsCompleted` |
| Revision passes | Revision Tracker, journal sessions | ✓; new: early revision choices, failed recall, and joining the queue from a pass | ✓ New: due, overdue, revised by subject | ✓ `revisionPasses` (fixed to read pass history); new: `revisionPassesTotal`, `subjectRevisions` | ✓ `revisionPasses` |
| Revision time | Daily Journal (session minutes) | Partly: "revised Parliament for 30 minutes" saves the session plus 30 minutes of study on the subject, not session minutes | ✗ | ✗ none | ✓ `revisionMinutes` |
| Running | My Health, Daily Capture | ✓ asks "add or total?" when a run is already there; "another" adds; "actually" and "only" correct | ✓ New, with the health permission | ✓ New `runKm` | ✓ `runKm` |
| Walking | My Health, Daily Capture | ✓ | New, with the health permission (untested) | ✓ New `walkKm` | ✓ `walkKm` |
| Exercise | My Health, Daily Capture | ✓ ("ran for 30 minutes" is exercise time) | New, with the health permission (untested) | ✓ New `exerciseMinutes` | ✓ `exerciseMinutes` |
| Meditation | My Health, Daily Capture | ✓ | New, with the health permission (untested) | ✓ New `meditationMinutes` | ✓ `meditationMinutes` |
| Water | My Health, Daily Capture | ✓ | New: average a day, with the health permission (untested) | ✓ New `waterLiters` (average of the days recorded) | ✓ `waterLiters` |
| Sleep | My Health, the sleep prompt | ✓ | New: average a night, with the health permission (untested) | ✓ New `sleepHours` (average) | ✓ `sleepHours`; bedtime and wake time: `bedtimeBy`, `wakeBy` |
| Screen time | My Health, Daily Capture | ✓ | New: average a day, with the health permission (untested) | ✓ New `screenTimeHours`: a limit kept, met only when the period ends within it | ✓ `screenTimeUnder` |
| Mocks | Mock Tests | ✓ `mock.create` | ✓ New: "How many mocks have I attempted?" | ✓ `mocksTaken`, `mockAverage` | ✗ none |
| Mistakes | Mistake Tracker | ✓ `mistake.create`, `mistake.update` | ✗ | ✓ `mistakesMastered` | ✗ none |
| Current affairs | Current Affairs | ✓ `currentAffair.create` | ✗ | ✓ `currentAffairsLogged` | ✗ none |
| Books | Library | ✓ `book.progress.set` (finishing at the last page) | ✗ | ✓ `booksCompleted` | ✗ none |
| Pages read | Library (current page only) | ✓ moves the page on | ✗ | ✗ No dated page history, so no goal can measure it | ✗ |
| Planned activities | Roadmap | ✓ `roadmap.target.complete` | Indirectly: "What should I focus on next?" lists this week's open activity | ✓ New `roadmapActivities` | ✓ `roadmapActivities` |
| Diary entries | Personal Diary | ✓ `diary.entry.create`, with the diary permission | ✗ Never read | ✓ `reflectionsWritten` (counts dates, never words) | ✗ none |

A test holds the main parity rule: every My Health measure a habit reads, a
goal can read too, except a time of day (bedtime and wake time are habits
only). It is `every My Health measurement a habit reads, a goal can read too
(except a time of day)` in `tests/nexus-goals.test.ts`.

## Setting things up: the page and Echo

| What is set up | On its page | Through Echo | Difference that remains |
|---|---|---|---|
| A goal | Goal Studio (reads the words with `recognizeIntent`) | `goal.create` now reads the same words with the same function, so it gets the same metric, category, horizon and target. A missing target is asked for, offering the Studio's suggested amount. | Priority, notes and milestones are set in the Studio. |
| A habit | Habit Studio (chooses the record it reads) | `habit.create`: name, schedule and target | **A habit Echo creates is ticked off by hand.** Connecting it to records (`habits.habit.source`) is done on My Habits. "Create a habit for that goal" has the same limit. |
| A topic | Subject Progress | `topic.create`, and new: a topic added as it is completed | Renaming is done on the page. |
| A revision item | Revision Tracker | `revision.item.add`, `revision.item.reschedule`; new: adding a topic revised today starts it from that pass | Reviewing a queue item directly is done through journal sessions. |
| A plan or planned item | Roadmap Studio | `roadmap.plan.create`, `roadmap.item.create` and `update` | Objectives lists, outcomes, goal links and archiving are done in the Roadmap. |
| A book, mock, mistake or current-affairs item | Each page | ✓ | — |
| A category for a goal | Goal Studio | Set by the same rule (`categoryForGoal`) | Re-filing a goal is only offered, on the goal's page. |
| A goal kept by hand, connected to a record | New: offered on the goal's page, with both figures shown | — | — |

## Field coverage

Echo's field coverage is unchanged in count from registry v3 on `main`
(`2026-12-02.3`). NEXUS changed what some fields do, not which fields Echo
may write: 128 registered fields; 108 eligible; 59 supported, 29 partly,
20 not (54.6% fully, 81.5% fully or in part). The per-module table is in
[FIELD_COVERAGE_MATRIX.md](../echo/FIELD_COVERAGE_MATRIX.md). The note on
`goals.goal.metric` now says a new goal is measured the way the Goal Studio
reads the same words.

## Gaps left open

- Habits don't read mocks, mistakes, current affairs, books or the diary.
  Only goals do. This was already so on `main`.
- No goal measures revision time.
- Echo can't connect a habit to records, so habits it creates are ticked off
  by hand.
- Deep work, mistakes, current affairs, books and the diary aren't answered
  as questions.
- Pages read can't be measured over a period, because a book keeps only its
  current page.
