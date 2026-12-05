# Project NEXUS · 04 · Activity registry

Every measurable activity DoOrDie keeps, described once. For each one: the
record that owns it (the only source of truth), the day it counts on, its
unit, how goals and habits add it up, the permission Echo needs, and what a
correction does.

This page is rendered from `ACTIVITY_REGISTRY` in
[`src/lib/nexus/activity-registry.ts`](../../src/lib/nexus/activity-registry.ts).
The registry is a description, not a store or a calculation: the numbers are
always worked out by the Goals Engine (`src/lib/goals.ts`) and the Habit
Engine (`src/lib/habit-engine.ts`). `tests/nexus-goals.test.ts` holds the
registry to those engines:

- every metric named here exists in an engine;
- every measured goal metric is described here;
- the health permission is asked for exactly where the record is My Health.

If the source file changes, update this page from it.

## Summary

| Activity | Owning record | Unit | Goal metrics | Habit metrics | Permission |
|---|---|---|---|---|---|
| `study.hours` Study time | Daily Journal (`JournalEntry`) | hours | `studyHours`, `studyDays`, `studyStreak` | `studyHours` | none |
| `study.subjectHours` Study time on one subject | Daily Journal (`JournalEntry`) | hours | `subjectHours` | `subjectHours` | none |
| `study.deepWork` Deep-work hours | My Health (`LifeEntry`) | hours | `deepWorkHours` | none | health |
| `learning.topicCompleted` Topics completed | Daily Journal (`JournalEntry`) | topics | `topicsCompleted`, `subjectTopicsCompleted` | `topicsCompleted` | none |
| `revision.pass` Revision passes | Revision Tracker (`RevisionItem and JournalEntry`) | passes (one per topic per day) | `revisionPasses`, `revisionPassesTotal`, `subjectRevisions` | `revisionPasses` | none |
| `revision.minutes` Revision time | Daily Journal (`JournalEntry`) | minutes | none | `revisionMinutes` | none |
| `health.run` Running distance | My Health (`LifeEntry`) | km | `runKm` | `runKm` | health |
| `health.walk` Walking distance | My Health (`LifeEntry`) | km | `walkKm` | `walkKm` | health |
| `health.exercise` Exercise duration | My Health (`LifeEntry`) | minutes | `exerciseMinutes` | `exerciseMinutes` | health |
| `health.meditation` Meditation duration | My Health (`LifeEntry`) | minutes | `meditationMinutes` | `meditationMinutes` | health |
| `health.water` Water intake | My Health (`LifeEntry`) | litres | `waterLiters` | `waterLiters` | health |
| `health.sleep` Sleep duration | My Health (`LifeEntry`) | hours | `sleepHours` | `sleepHours`, `bedtimeBy`, `wakeBy` | health |
| `health.screen` Screen time | My Health (`LifeEntry`) | minutes (goals show hours) | `screenTimeHours` | `screenTimeUnder` | health |
| `mocks.attempt` Mock attempts and scores | Mock Tests (`MockTest`) | mocks; percent of the paper's maximum | `mocksTaken`, `mockAverage` | none | none |
| `mistakes.mastered` Mistakes mastered | Mistake Tracker (`Mistake`) | mistakes | `mistakesMastered` | none | none |
| `currentAffairs.logged` Current affairs logged | Current Affairs (`CurrentAffair`) | items | `currentAffairsLogged` | none | none |
| `library.bookFinished` Books finished | Library (`Book`) | books | `booksCompleted` | none | none |
| `roadmap.activityCompleted` Planned activities completed | Roadmap (`RoadmapPlan.items[]`) | activities | `roadmapActivities` | `roadmapActivities` | none |
| `reflection.diaryEntry` Diary entries | Personal Diary (`Reflection`) | entries | `reflectionsWritten` | none | diary |

### `study.hours`: Study time

- **Owned by:** Daily Journal, `JournalEntry`, field blocks[].hours, totalHours (page `/journal`). Nothing else is authoritative.
- **Counts on:** The journal day (JournalEntry.date), one entry per day.
- **Unit:** hours
- **Goals:** Sum of the days' total hours in the period (studyHours); days with hours (studyDays); consecutive days (studyStreak).
- **Habits:** The day's hours against the target, or the week's total.
- **Belongs to:** subject
- **Roadmap:** Supporting evidence only: study time on a subject never completes a planned activity by itself.
- **Comes from:** The journal form; Daily Capture; Echo (journal.day.apply); Focus Mode credit (once per session per day, marked on the day)
- **Permission:** none
- **Correction or deletion:** Editing a day's rows replaces its hours; deleting the day removes them. A Focus credit is marked on the day, so it is never credited twice.

### `study.subjectHours`: Study time on one subject

- **Owned by:** Daily Journal, `JournalEntry`, field blocks[].subjectId, blocks[].hours (page `/subjects`). Nothing else is authoritative.
- **Counts on:** The journal day.
- **Unit:** hours
- **Goals:** Sum of the subject's rows in the period.
- **Habits:** The subject's hours on the day, or in the week.
- **Belongs to:** subject
- **Roadmap:** Supporting evidence for activities on that subject; never a completion.
- **Comes from:** The journal form; Daily Capture; Echo; Focus Mode credit
- **Permission:** none
- **Correction or deletion:** Moving hours to another subject (Echo's study correction or the journal) moves them in every reader.

### `study.deepWork`: Deep-work hours

- **Owned by:** My Health, `LifeEntry`, field deepWorkHours (page `/wellbeing`). Nothing else is authoritative.
- **Counts on:** The My Health day (LifeEntry.date).
- **Unit:** hours
- **Goals:** Sum of the days in the period.
- **Habits:** Not read by habits.
- **Belongs to:** the day only
- **Roadmap:** None.
- **Comes from:** My Health form; Daily Capture; Echo (life.day.apply)
- **Permission:** health
- **Correction or deletion:** The day holds one value. Correcting it replaces the value, so every goal and habit reading the day moves to the new figure; clearing it or deleting the day removes the day's contribution everywhere. Nothing keeps a copy.

### `learning.topicCompleted`: Topics completed

- **Owned by:** Daily Journal, `JournalEntry`, field completedTopics[] (topicId, subjectId) (page `/subjects`). Nothing else is authoritative.
- **Counts on:** The journal day the completion is recorded on.
- **Unit:** topics
- **Goals:** Count of completions in the period (topicsCompleted); different topics of one subject (subjectTopicsCompleted).
- **Habits:** Completions on the day, or in the week.
- **Belongs to:** topic
- **Roadmap:** None. A planned activity can name a subject, a goal or a milestone, but not a topic, so finishing a topic completes no activity; a similar title never does either.
- **Comes from:** The journal form (existing or new topic of a subject); Daily Capture; Echo, including a new topic created in the same reviewed save
- **Permission:** none
- **Correction or deletion:** One completion per topic per day (id tc_<topicId>). Removing it from the day removes it from every count; the topic's syllabus status is not lowered, since a completion is only one reason a status moves.

### `revision.pass`: Revision passes

- **Owned by:** Revision Tracker, `RevisionItem and JournalEntry`, field RevisionItem.passes[] (each day revised); JournalEntry.revisionSessions[] (page `/revision`). Nothing else is authoritative.
- **Counts on:** Each day a topic was revised: the item's pass history, and the journal day of a session.
- **Unit:** passes (one per topic per day)
- **Goals:** Different topics revised in the period (revisionPasses), every pass (revisionPassesTotal), different topics of one subject (subjectRevisions). All read the pass history, so a past period keeps its count after a topic is revised again.
- **Habits:** Passes on the day, or in the week.
- **Belongs to:** topic
- **Roadmap:** None automatically.
- **Comes from:** Revision Tracker; Journal revision sessions; Echo (linked to the queue item when the topic has one)
- **Permission:** none
- **Correction or deletion:** The same revision marked in the Revision Tracker and in the journal is one pass. A failed recall is still a pass; it moves the schedule back to the first rung.

### `revision.minutes`: Revision time

- **Owned by:** Daily Journal, `JournalEntry`, field revisionSessions[].minutes (page `/journal`). Nothing else is authoritative.
- **Counts on:** The journal day.
- **Unit:** minutes
- **Goals:** Not read by goals.
- **Habits:** Sum of the day's sessions, or the week's.
- **Belongs to:** topic
- **Roadmap:** None.
- **Comes from:** The journal form
- **Permission:** none
- **Correction or deletion:** Editing the session edits the minutes.

### `health.run`: Running distance

- **Owned by:** My Health, `LifeEntry`, field runKm (page `/wellbeing`). Nothing else is authoritative.
- **Counts on:** The My Health day.
- **Unit:** km
- **Goals:** Sum of the days in the period: a cumulative distance.
- **Habits:** The day's distance against the target, or the week's total.
- **Belongs to:** the day only
- **Roadmap:** None.
- **Comes from:** My Health form; Daily Capture; Echo: 'I ran 4 km' (asks add or total when a run is already recorded; 'another' adds, 'actually' and 'only' correct)
- **Permission:** health
- **Correction or deletion:** The day holds one value. Correcting it replaces the value, so every goal and habit reading the day moves to the new figure; clearing it or deleting the day removes the day's contribution everywhere. Nothing keeps a copy.

### `health.walk`: Walking distance

- **Owned by:** My Health, `LifeEntry`, field walkKm (page `/wellbeing`). Nothing else is authoritative.
- **Counts on:** The My Health day.
- **Unit:** km
- **Goals:** Sum of the days in the period.
- **Habits:** The day's distance, or the week's total.
- **Belongs to:** the day only
- **Roadmap:** None.
- **Comes from:** My Health form; Daily Capture; Echo
- **Permission:** health
- **Correction or deletion:** The day holds one value. Correcting it replaces the value, so every goal and habit reading the day moves to the new figure; clearing it or deleting the day removes the day's contribution everywhere. Nothing keeps a copy.
- **Limitation:** Steps aren't recorded.

### `health.exercise`: Exercise duration

- **Owned by:** My Health, `LifeEntry`, field exerciseMinutes (exerciseType names it) (page `/wellbeing`). Nothing else is authoritative.
- **Counts on:** The My Health day.
- **Unit:** minutes
- **Goals:** Sum of the days in the period.
- **Habits:** The day's minutes, or the week's total.
- **Belongs to:** the day only
- **Roadmap:** None.
- **Comes from:** My Health form; Daily Capture; Echo ('ran for 30 minutes' is exercise time)
- **Permission:** health
- **Correction or deletion:** The day holds one value. Correcting it replaces the value, so every goal and habit reading the day moves to the new figure; clearing it or deleting the day removes the day's contribution everywhere. Nothing keeps a copy.

### `health.meditation`: Meditation duration

- **Owned by:** My Health, `LifeEntry`, field meditationMin (page `/wellbeing`). Nothing else is authoritative.
- **Counts on:** The My Health day.
- **Unit:** minutes
- **Goals:** Sum of the days in the period.
- **Habits:** The day's minutes, or the week's total.
- **Belongs to:** the day only
- **Roadmap:** None.
- **Comes from:** My Health form; Daily Capture; Echo
- **Permission:** health
- **Correction or deletion:** The day holds one value. Correcting it replaces the value, so every goal and habit reading the day moves to the new figure; clearing it or deleting the day removes the day's contribution everywhere. Nothing keeps a copy.

### `health.water`: Water intake

- **Owned by:** My Health, `LifeEntry`, field waterLiters (page `/wellbeing`). Nothing else is authoritative.
- **Counts on:** The My Health day.
- **Unit:** litres
- **Goals:** Average of the days recorded in the period: a daily intake, so a week isn't added up.
- **Habits:** The day's litres against the target.
- **Belongs to:** the day only
- **Roadmap:** None.
- **Comes from:** My Health form; Daily Capture; Echo
- **Permission:** health
- **Correction or deletion:** The day holds one value. Correcting it replaces the value, so every goal and habit reading the day moves to the new figure; clearing it or deleting the day removes the day's contribution everywhere. Nothing keeps a copy.
- **Limitation:** A day not recorded is unknown, not zero, so it isn't in the average.

### `health.sleep`: Sleep duration

- **Owned by:** My Health, `LifeEntry`, field sleepHours (reported, or worked out from bedtime and wake time) (page `/wellbeing`). Nothing else is authoritative.
- **Counts on:** The morning of the My Health day the night ends on.
- **Unit:** hours
- **Goals:** Average of the nights recorded in the period (sleepHours). A nightly minimum is a habit, which judges each night on its own.
- **Habits:** The night's hours against the target (sleepHours); bedtime and wake time by a clock time (bedtimeBy, wakeBy).
- **Belongs to:** the day only
- **Roadmap:** None.
- **Comes from:** My Health form and the sleep prompt; Daily Capture; Echo
- **Permission:** health
- **Correction or deletion:** The day holds one value. Correcting it replaces the value, so every goal and habit reading the day moves to the new figure; clearing it or deleting the day removes the day's contribution everywhere. Nothing keeps a copy.
- **Limitation:** A bedtime or wake-up time is a time of day: only a habit keeps it.

### `health.screen`: Screen time

- **Owned by:** My Health, `LifeEntry`, field screenTimeMin (page `/wellbeing`). Nothing else is authoritative.
- **Counts on:** The My Health day.
- **Unit:** minutes (goals show hours)
- **Goals:** Average of the days recorded, kept at or under a limit (screenTimeHours, direction 'at most'): met only when the period ends within it.
- **Habits:** The day's minutes at or under the limit (screenTimeUnder).
- **Belongs to:** the day only
- **Roadmap:** None.
- **Comes from:** My Health form; Daily Capture; Echo
- **Permission:** health
- **Correction or deletion:** The day holds one value. Correcting it replaces the value, so every goal and habit reading the day moves to the new figure; clearing it or deleting the day removes the day's contribution everywhere. Nothing keeps a copy.
- **Limitation:** Zero is a real reading here: a day with no screen time keeps any limit.

### `mocks.attempt`: Mock attempts and scores

- **Owned by:** Mock Tests, `MockTest`, field date, score, max (page `/mocks`). Nothing else is authoritative.
- **Counts on:** The mock's date.
- **Unit:** mocks; percent of the paper's maximum
- **Goals:** Count in the period (mocksTaken); mean of score/max (mockAverage).
- **Habits:** Not read by habits.
- **Belongs to:** the day only
- **Roadmap:** None automatically.
- **Comes from:** The mock composer; Echo (mock.create)
- **Permission:** none
- **Correction or deletion:** Editing a mock's score or date changes its contribution; deleting it removes it.

### `mistakes.mastered`: Mistakes mastered

- **Owned by:** Mistake Tracker, `Mistake`, field status (page `/mistakes`). Nothing else is authoritative.
- **Counts on:** None: a reading of today.
- **Unit:** mistakes
- **Goals:** All-time count of mistakes marked mastered.
- **Habits:** Not read by habits.
- **Belongs to:** topic
- **Roadmap:** None. A recurring mistake doesn't suggest a revision either: that connection isn't built.
- **Comes from:** Mistake Tracker; Echo (mistake.create, mistake.update)
- **Permission:** none
- **Correction or deletion:** Changing a mistake's status changes the count.
- **Limitation:** Reviews aren't dated, so mistakes reviewed in a period can't be counted.

### `currentAffairs.logged`: Current affairs logged

- **Owned by:** Current Affairs, `CurrentAffair`, field date (page `/current-affairs`). Nothing else is authoritative.
- **Counts on:** The item's date.
- **Unit:** items
- **Goals:** Count in the period.
- **Habits:** Not read by habits.
- **Belongs to:** subject
- **Roadmap:** None.
- **Comes from:** Current Affairs; Echo (currentAffair.create)
- **Permission:** none
- **Correction or deletion:** Editing or deleting the item changes the count.
- **Limitation:** It counts items logged; it can't tell whether the newspaper was read.

### `library.bookFinished`: Books finished

- **Owned by:** Library, `Book`, field status, finishedOn (page `/books`). Nothing else is authoritative.
- **Counts on:** The day the book was finished (Book.finishedOn).
- **Unit:** books
- **Goals:** Count of books finished in the period.
- **Habits:** Not read by habits.
- **Belongs to:** book
- **Roadmap:** None.
- **Comes from:** Library; Echo (book.progress.set reaching the last page)
- **Permission:** none
- **Correction or deletion:** A book counts only while it is marked Completed: reopening it stops it counting. Its finish day stays on the record.
- **Limitation:** Pages read in a period can't be measured: a book keeps only its current page, not the day each page was read, so no pages-read goal is offered. A reading goal is tracked by hand.

### `roadmap.activityCompleted`: Planned activities completed

- **Owned by:** Roadmap, `RoadmapPlan.items[]`, field status 'completed', completedOn (page `/roadmap`). Nothing else is authoritative.
- **Counts on:** The day the activity was completed (completedOn).
- **Unit:** activities
- **Goals:** Count of activities completed in the period.
- **Habits:** Activities completed on the day, or in the week.
- **Belongs to:** plan item
- **Roadmap:** This is the Roadmap's own record.
- **Comes from:** Roadmap; Daily Capture weekly targets; Echo (roadmap.target.complete)
- **Permission:** none
- **Correction or deletion:** Reopening an activity clears its completion day, so it stops counting.

### `reflection.diaryEntry`: Diary entries

- **Owned by:** Personal Diary, `Reflection`, field date (never the text) (page `/diary`). Nothing else is authoritative.
- **Counts on:** The entry's date.
- **Unit:** entries
- **Goals:** Count in the period; nothing an entry says is read.
- **Habits:** Not read by habits.
- **Belongs to:** the day only
- **Roadmap:** None.
- **Comes from:** Personal Diary; Echo (diary.entry.create, with the diary permission)
- **Permission:** diary
- **Correction or deletion:** Deleting an entry removes it from the count.

## Goal metrics no activity is behind

These read no activity: a figure the student keeps, a checklist of steps, or an average of the syllabus confidence they set.

- `manual` (I'll update my progress): You update the number yourself. Use this for anything the app can't see.
- `subjectMastery` (Subject mastery): Average confidence across the linked subject's topics.
- `milestones` (Steps to complete): Progress is the share of this goal's steps you've ticked off.
