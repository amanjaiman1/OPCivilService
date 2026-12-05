# Project NEXUS · 03 · Relationships

What each record moves elsewhere in DoOrDie, how a correction travels, and the
connections deliberately not made. A relationship here is always a **reading**:
the reader works its figure out from the source record when it's needed.
Nothing copies a value or keeps a second counter, so a record can't count
twice and a correction can't be missed.

## What reads what

| Source record | Goals (Goals Engine) | Habits (Habit Engine) | Learning (syllabus, revision) | Roadmap | Echo reads it to… |
|---|---|---|---|---|---|
| **Journal: study rows** | `studyHours`, `studyDays`, `studyStreak`, `subjectHours` | `studyHours`, `subjectHours` | — | Shown as evidence in a plan's review; never completes an activity | answer study questions, greet ("Yesterday you studied…"), suggest continuing yesterday's subject, suggest a subject resting for a week or more |
| **Journal: completed topics** | `topicsCompleted`, `subjectTopicsCompleted` | `topicsCompleted` | Credits the topic in Subject Progress and puts its first revision on the queue | None: an activity has no topic link | answer "topics completed", greet ("Yesterday you completed X. Its first revision is due today."), suggest that revision |
| **Revision Tracker: passes, and journal revision sessions** | `revisionPasses` (different topics), `revisionPassesTotal` (every pass), `subjectRevisions` | `revisionPasses`; `revisionMinutes` from session minutes | Moves the spaced-revision schedule. A failed recall goes back to the first rung. A revision done early moves the schedule only when the student says it was early. | — | answer "due for revision" and "revised", suggest the overdue topic that has waited longest |
| **My Health day** | `runKm`, `walkKm`, `exerciseMinutes`, `meditationMinutes` (totals); `waterLiters`, `sleepHours` (averages); `screenTimeHours` (a limit kept); `deepWorkHours` | `runKm`, `walkKm`, `exerciseMinutes`, `meditationMinutes`, `waterLiters`, `sleepHours`, `screenTimeUnder`, `bedtimeBy`, `wakeBy` | — | — | answer health questions, only with the health permission for this sitting |
| **Mock test** | `mocksTaken`, `mockAverage` | — | — | — | answer "mocks attempted", suggest the latest mock's first weak area (within 14 days) |
| **Roadmap: planned activity completed** | `roadmapActivities` (new) | `roadmapActivities` | — | Its own record | suggest this week's open activity (overdue or due today first) |
| **Library: book finished** | `booksCompleted` | — | — | — | — (a book still being read is named in a Discover example) |
| **Current-affairs item** | `currentAffairsLogged` | — | — | — | — |
| **Mistake marked mastered** | `mistakesMastered` | — | — | — | — |
| **Diary entry** | `reflectionsWritten`: the entry's date only | — | — | — | nothing: the diary's words are never read |
| **Goal** | — | — | — | A planned item can reference a goal or milestone. The plan never changes the goal. | answer "goals behind", suggest a goal that is behind its pace |

## One record, every reader: the running example

The brief's journey, as it runs on this branch:

| Step | The one record | Weekly goal "Run 30 km this week" | A daily "Run 3 km" habit |
|---|---|---|---|
| "I want to run 30 km this week" | none: an aim is not a run | created, 0 of 30 km | unchanged |
| "I ran 4 km today" | My Health day: `runKm` 4 | 4 of 30 | done today |
| "Another 2 km" | the same day: 6 | 6 of 30 | done |
| "Actually, I ran only 3 km today" | the same day: 3 | 3 of 30, "after the correction" | done |
| The day deleted | gone | 0 of 30 | not done |

Each row is checked through Echo's real pipeline and the real store in
`tests/nexus-health.test.ts`. The same journey runs in a browser on the demo's
sample account in `tests/e2e/nexus.e2e.mjs`. The sample already has 5.4 km
run today and 4 km earlier in the week, so the browser test checks exact
differences: +4, +2, the day set to 3, and the day cleared in My Health's own
form.

## How a correction travels

- **Changing a value** (a run, study hours, a water reading) replaces it on
  its one record. Every reader works its figure out again from that record, so
  all of them move together and none can be left behind.
- **Deleting a record** removes its contribution everywhere at once.
- **A completed topic removed from a day** stops counting. Its syllabus status
  isn't lowered, because a completion is only one reason a status moves.
- **A planned activity reopened** loses its completion day and stops counting.
- **A book reopened** stops counting, because only books marked Completed
  count. Its finish day stays on the record.
- **The same revision marked in the tracker and in the journal on one day** is
  one pass.

## Connections deliberately not made

| Not connected | Why |
|---|---|
| A completed topic does not complete a Roadmap activity | A planned item can name a subject, a goal or a milestone, but not a topic. A similar title is never enough. |
| Study time never completes a planned activity | Hours show effort, not that the planned work is done. They appear as evidence in the plan's review. |
| A recurring mistake doesn't suggest a revision | Not built. |
| A habit Echo creates doesn't read records | Echo can't choose the record a habit reads (`habits.habit.source`). Those habits are ticked off by hand until connected on My Habits. |
| Pages read don't move a goal | A book keeps only its current page, not the day each page was read. |
| A goal kept by hand is not switched to a record silently | It is offered "Connect to My Health" (or another record), with today's typed figure and the measured one side by side. The typed figures stay in its history. |
| A goal filed under the wrong category is not moved silently | It is offered the category its words fit. A category the student chose changes only when they press it. |
