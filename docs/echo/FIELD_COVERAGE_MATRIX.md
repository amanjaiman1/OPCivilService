# Project Echo — Field Coverage Matrix

Generated from the registry by `scripts/echo-coverage.ts` (`coverageMatrix()` in
`src/lib/echo/registry/coverage.ts`), registry version `2026-12-05.4` (registry v4).
Do not edit by hand: run `npm run echo:coverage`.

Every field ends Phase 03 in exactly one of eight statuses. The first three
are fields a person writes in the app (**eligible**); coverage is measured
against those only.

| Status | Eligible | Meaning |
|---|---|---|
| supported | yes | Echo interprets it and writes it through the trusted store action that owns it; the write is read back from the store and the cloud. |
| partially supported | yes | Supported for some values or operations; the rest is refused with the reason given. |
| unsupported | yes | A person writes it in the app; Echo recognises it and refuses it with the reason given. |
| excluded | no | Kept out of Echo on purpose: files can't be spoken; diary metadata Echo would have to read. |
| derived | no | The app calculates it from other records; never written. |
| system | no | The app's own bookkeeping (Echo's receipts, timestamps). |
| context | no | Read to interpret what was said (time zone, week start); never a destination. |
| legacy | no | Kept so older records load; nothing writes it. |

## Totals

- Registered fields: **128**; eligible: **108**.
- Supported: **59**; partially supported: **29**; unsupported: **20**.
- Coverage of eligible fields: **54.6%** fully, **81.5%** fully or in part.
- Writable by Echo since Phase 01: 27; made writable in Phase 03: 61.
- Not eligible: excluded 5, derived 13, system 1, context 1, legacy 0.
- Writable for a signed-in account: **88**, only through the server's save (echo_commit), while the Admin Center's runtime controls allow it.

## By module

| Module | Registered | Eligible | supported | partially supported | unsupported | excluded | derived | system | context | legacy |
|---|---|---|---|---|---|---|---|---|---|---|
| journal | 22 | 19 | 17 | 0 | 2 | 1 | 2 | 0 | 0 | 0 |
| subjects | 9 | 7 | 2 | 3 | 2 | 0 | 2 | 0 | 0 | 0 |
| revision | 5 | 3 | 2 | 0 | 1 | 0 | 2 | 0 | 0 | 0 |
| roadmap | 19 | 18 | 7 | 3 | 8 | 0 | 1 | 0 | 0 | 0 |
| goals | 15 | 13 | 7 | 5 | 1 | 1 | 1 | 0 | 0 | 0 |
| habits | 9 | 8 | 2 | 3 | 3 | 0 | 1 | 0 | 0 | 0 |
| life | 16 | 14 | 14 | 0 | 0 | 1 | 1 | 0 | 0 | 0 |
| mocks | 5 | 5 | 0 | 4 | 1 | 0 | 0 | 0 | 0 | 0 |
| mistakes | 5 | 4 | 3 | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| currentAffairs | 4 | 4 | 1 | 3 | 0 | 0 | 0 | 0 | 0 | 0 |
| library | 5 | 4 | 2 | 2 | 0 | 0 | 1 | 0 | 0 | 0 |
| diary | 4 | 2 | 1 | 1 | 0 | 2 | 0 | 0 | 0 | 0 |
| reviews | 4 | 3 | 0 | 3 | 0 | 0 | 1 | 0 | 0 | 0 |
| knowledgeGraph | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| profile | 5 | 3 | 1 | 0 | 2 | 0 | 0 | 1 | 1 | 0 |
| **Total** | **128** | **108** | **59** | **29** | **20** | **5** | **13** | **1** | **1** | **0** |

## Every registered field

| Field | Module | Status | Actions | Operations | Privacy | Trusted writer | Notes |
|---|---|---|---|---|---|---|---|
| `journal.date` | journal | unsupported | — | — | standard | saveJournalEntry | Moving a day to another date is done in the journal itself. |
| `journal.study.subject` | journal | supported | `journal.day.apply` | correct | standard | saveJournalEntry | Phase 01 |
| `journal.study.minutes` | journal | supported | `journal.day.apply` | add, set, unspecified | standard | saveJournalEntry | Phase 01 |
| `journal.study.topics` | journal | unsupported | — | — | standard | saveJournalEntry | A study row's topic notes belong to one row of several; Echo records finished topics in the day's completed topics instead, which credit the syllabus. |
| `journal.completedTopics` | journal | supported | `journal.day.apply` | append, mark | standard | saveJournalEntry | Phase 01 |
| `journal.revisionSessions` | journal | supported | `journal.day.apply` | append, mark | standard | saveJournalEntry | Phase 01 |
| `journal.booksStudied` | journal | supported | `journal.day.apply` | set | standard | saveJournalEntry | Phase 03 |
| `journal.mocksAttempted` | journal | supported | `journal.day.apply` | set | standard | saveJournalEntry | Phase 03 |
| `journal.currentAffairs` | journal | supported | `journal.day.apply` | set | standard | saveJournalEntry | Phase 03 |
| `journal.mood` | journal | supported | `journal.day.apply` | set | sensitive | saveJournalEntry | Phase 01 |
| `journal.energy` | journal | supported | `journal.day.apply` | set | sensitive | saveJournalEntry | Phase 01 |
| `journal.motivation` | journal | supported | `journal.day.apply` | set | sensitive | saveJournalEntry | Phase 01 |
| `journal.focus` | journal | supported | `journal.day.apply` | set | sensitive | saveJournalEntry | Phase 01 |
| `journal.wins` | journal | supported | `journal.day.apply` | append | sensitive | saveJournalEntry | Phase 03 |
| `journal.failures` | journal | supported | `journal.day.apply` | append | sensitive | saveJournalEntry | Phase 03 |
| `journal.lessons` | journal | supported | `journal.day.apply` | append | sensitive | saveJournalEntry | Phase 03 |
| `journal.highlights` | journal | supported | `journal.day.apply` | append | sensitive | saveJournalEntry | Phase 03 |
| `journal.reflection` | journal | supported | `journal.day.apply` | append | sensitive | saveJournalEntry | Phase 03 |
| `journal.tags` | journal | supported | `journal.day.apply` | append | standard | saveJournalEntry | Phase 03 |
| `journal.fileIds` | journal | excluded | — | — | standard | saveJournalEntry | Files are uploaded from a device; speech can't carry them. |
| `journal.totalHours` | journal | derived | — | — | standard | saveJournalEntry | Calculated from the study rows by prepareJournalDraft. |
| `journal.sleepTimes` | journal | derived | — | — | standard | saveJournalEntry | Mirrored from the Life Dashboard by upsertLifeEntry and recordSleep. |
| `subjects.subject.name` | subjects | partially supported | `subject.create` | set | standard | upsertSubject | A new subject only; renaming one is done in Subject Progress. |
| `subjects.subject.paper` | subjects | partially supported | `subject.create` | set | standard | upsertSubject | Set when a subject is created; moving one to another paper is done in Subject Progress. |
| `subjects.subject.description` | subjects | unsupported | — | — | standard | upsertSubject | A description is written in Subject Progress; nothing spoken maps to it reliably. |
| `subjects.subject.weightage` | subjects | unsupported | — | — | standard | upsertSubject | Weightage is a planning setting edited in Subject Progress. |
| `subjects.topic.name` | subjects | partially supported | `topic.create` | set | standard | addTopic / updateTopic | A new topic only; renaming one is done in Subject Progress. |
| `subjects.topic.status` | subjects | supported | `topic.progress.set` | set, mark | standard | setTopicProgress | Phase 03 |
| `subjects.topic.confidence` | subjects | supported | `topic.progress.set` | set | standard | setTopicProgress | Phase 03 |
| `subjects.topic.revisionCount` | subjects | derived | — | — | standard | upsertSubject | Recognised but not interpreted. |
| `subjects.topic.lastTouched` | subjects | derived | — | — | standard | upsertSubject | Recognised but not interpreted. |
| `revision.item.create` | revision | supported | `revision.item.add` | set | standard | upsertRevision | Phase 03 |
| `revision.item.review` | revision | unsupported | — | — | standard | reviseItem | Echo records revision through the day's revision sessions, which advance the same schedule. |
| `revision.item.passes` | revision | derived | — | — | standard | upsertRevision | Recognised but not interpreted. |
| `revision.item.schedule` | revision | supported | `revision.item.reschedule` | set | standard | upsertRevision | Phase 03 |
| `revision.item.ladder` | revision | derived | — | — | standard | upsertRevision | The spaced-repetition ladder is worked out by the Revision page and the journal's revision sessions. |
| `roadmap.plan.period` | roadmap | supported | `roadmap.plan.create` | set | standard | savePlan | Phase 03 |
| `roadmap.plan.title` | roadmap | partially supported | `roadmap.plan.create` | set | standard | savePlan | Given when a plan is created; renaming a plan is done in the Roadmap. |
| `roadmap.plan.focus` | roadmap | supported | `roadmap.plan.create`, `roadmap.plan.update` | set, append | standard | savePlan | Phase 03 |
| `roadmap.plan.objectives` | roadmap | unsupported | — | — | standard | savePlan | Objectives of a year or month plan are planned items of their own in Phase 03 (create an objective); the plan's list is edited in the Roadmap. |
| `roadmap.plan.outcomes` | roadmap | unsupported | — | — | standard | savePlan | Outcomes are written when a plan is reviewed, in the Roadmap. |
| `roadmap.plan.notes` | roadmap | supported | `roadmap.plan.update` | append | sensitive | savePlan | Phase 03 |
| `roadmap.plan.goalIds` | roadmap | unsupported | — | — | standard | savePlan | Linking goals to a plan is done in the Roadmap's plan form. |
| `roadmap.plan.parentId` | roadmap | unsupported | — | — | standard | savePlan | The Roadmap places a plan in its year or month itself. |
| `roadmap.plan.archived` | roadmap | unsupported | — | — | standard | setPlanArchived | Archiving hides a plan; Echo makes no changes that hide records. |
| `roadmap.review` | roadmap | unsupported | — | — | sensitive | savePlanReview | A plan's own review is written in the Roadmap; Echo writes Performance Review answers instead. |
| `roadmap.item.title` | roadmap | partially supported | `roadmap.item.create` | set | standard | savePlanItem | A new item only; renaming one is done in the Roadmap. |
| `roadmap.item.kind` | roadmap | supported | `roadmap.item.create` | set | standard | savePlanItem | Phase 03 |
| `roadmap.item.details` | roadmap | unsupported | — | — | standard | savePlanItem | An item's description, notes and category are edited in the Roadmap's item form. |
| `roadmap.item.priority` | roadmap | supported | `roadmap.item.create`, `roadmap.item.update` | set | standard | savePlanItem | Phase 03 |
| `roadmap.item.targetDate` | roadmap | supported | `roadmap.item.create`, `roadmap.item.update` | set | standard | savePlanItem | Phase 03 |
| `roadmap.item.links` | roadmap | partially supported | `roadmap.item.create` | set | standard | savePlanItem | The subject a new item names is linked; linking a goal or milestone is done in the Roadmap. |
| `roadmap.item.status` | roadmap | supported | `roadmap.target.complete`, `roadmap.item.update` | mark, set | standard | completeWeeklyTargets | Phase 01 |
| `roadmap.item.completedOn` | roadmap | derived | — | — | standard | savePlan | Recognised but not interpreted. |
| `roadmap.item.journalDates` | roadmap | unsupported | — | — | standard | savePlan | Recognised but not interpreted. |
| `goals.goal.title` | goals | partially supported | `goal.create` | set | standard | upsertGoal | A new goal only; renaming one is done in Short Term Goals. |
| `goals.goal.horizon` | goals | partially supported | `goal.create` | set | standard | upsertGoal | Set when a goal is created (said, or the window to its deadline); changed later in Short Term Goals. |
| `goals.goal.metric` | goals | partially supported | `goal.create` | set | standard | upsertGoal | A new goal is measured the way the Goal Studio reads the same words (Project Intent's recognizeIntent): a run from My Health, study hours from the journal. Words no record can measure make a goal tracked by hand. |
| `goals.goal.target` | goals | supported | `goal.create`, `goal.update` | set | standard | upsertGoal | Phase 03 |
| `goals.goal.deadline` | goals | supported | `goal.create`, `goal.update` | set | standard | upsertGoal | Phase 03 |
| `goals.goal.category` | goals | partially supported | `goal.create` | set | standard | upsertGoal | The category is set on a new goal; its priority is chosen in the goal form. |
| `goals.goal.linkedSubjectId` | goals | partially supported | `goal.create` | set | standard | upsertGoal | Linked when a new goal names a subject; changed later in the goal form. |
| `goals.goal.status` | goals | supported | `goal.update` | set | standard | setGoalStatus | Phase 03 |
| `goals.reading` | goals | supported | `goal.reading.log` | add, set | standard | applyGoalDraft → logGoalProgress | Phase 01 |
| `goals.goal.current` | goals | derived | — | — | standard | upsertGoal | Measured goals read their figure from the records they name (src/lib/goals.ts). |
| `goals.milestone.done` | goals | supported | `goal.milestone.complete` | mark | standard | applyGoalDraft → toggleGoalMilestone | Phase 01 |
| `goals.milestone.definition` | goals | unsupported | — | — | standard | upsertGoal | Milestones are planned in the goal form; Echo marks them done. |
| `goals.note` | goals | supported | `goal.update` | append | sensitive | addGoalNote | Phase 03 |
| `goals.journalDates` | goals | supported | `goal.link.day` | set | standard | applyGoalLinks → setGoalJournalDates | Phase 03 |
| `goals.fileIds` | goals | excluded | — | — | standard | saveJournalEntry / linkFiles | Files are uploaded from a device; speech can't carry them. |
| `habits.checkin` | habits | supported | `habit.checkin.set`, `habit.correct` | mark, correct | standard | applyHabitDrafts → toggleHabit | Phase 01 |
| `habits.override` | habits | partially supported | `habit.correct` | correct | standard | setHabitOverride | Echo marks a connected habit's day missed; marking one done, or setting an amount, is done on the Habits page. |
| `habits.habit.name` | habits | supported | `habit.create`, `habit.update` | set | standard | addHabit / updateHabit | Phase 03 |
| `habits.habit.settings` | habits | partially supported | `habit.create` | set | standard | addHabit / updateHabit | A new habit's category, from its words; description and icon are set on the Habits page. |
| `habits.habit.source` | habits | unsupported | — | — | standard | addHabit / updateHabit | Connecting a habit to records is chosen in the habit form; habits Echo creates are ticked by hand. |
| `habits.habit.schedule` | habits | partially supported | `habit.create`, `habit.update` | set | standard | addHabit / updateHabit | Schedule and target; a reminder time is set on the Habits page. |
| `habits.archived` | habits | unsupported | — | — | standard | setHabitArchived | Archiving hides a habit; Echo makes no changes that hide records. |
| `habits.pauses` | habits | unsupported | — | — | standard | setHabitPaused | setHabitPaused dates a pause from the device's clock, not the day said; pausing is done on the Habits page. |
| `habits.evidence` | habits | derived | — | — | standard | addHabit / updateHabit | Connected habits fill in from the records they read; Echo never ticks them. |
| `life.waterLiters` | life | supported | `life.day.apply` | add, set, unspecified | health | upsertLifeEntry | Phase 01 |
| `life.runKm` | life | supported | `life.day.apply` | add, set, unspecified | health | upsertLifeEntry | Phase 01 |
| `life.walkKm` | life | supported | `life.day.apply` | add, set, unspecified | health | upsertLifeEntry | Phase 01 |
| `life.exerciseMinutes` | life | supported | `life.day.apply` | add, set, unspecified | health | upsertLifeEntry | Phase 01 |
| `life.meditationMin` | life | supported | `life.day.apply` | add, set, unspecified | health | upsertLifeEntry | Phase 01 |
| `life.screenTimeMin` | life | supported | `life.day.apply` | add, set, unspecified | health | upsertLifeEntry | Phase 01 |
| `life.deepWorkHours` | life | supported | `life.day.apply` | add, set, unspecified | health | upsertLifeEntry | Phase 01 |
| `life.weightKg` | life | supported | `life.day.apply` | set, unspecified | health | upsertLifeEntry | Phase 01 |
| `life.exerciseType` | life | supported | `life.day.apply` | set | health | upsertLifeEntry | Phase 01 |
| `life.sleepHours` | life | supported | `life.day.apply` | set | health | upsertLifeEntry | Phase 01 |
| `life.bedtime` | life | supported | `life.day.apply` | set | health | upsertLifeEntry | Phase 01 |
| `life.wakeTime` | life | supported | `life.day.apply` | set | health | upsertLifeEntry | Phase 01 |
| `life.sleepQuality` | life | supported | `life.day.apply` | set | health | upsertLifeEntry | Phase 01 |
| `life.note` | life | supported | `life.day.apply` | append | sensitive | upsertLifeEntry | Phase 03 |
| `life.fileIds` | life | excluded | — | — | health | saveJournalEntry / linkFiles | Files are uploaded from a device; speech can't carry them. |
| `life.sleepMeta` | life | derived | — | — | health | upsertLifeEntry | Recognised but not interpreted. |
| `mocks.test.identity` | mocks | partially supported | `mock.create` | set | standard | upsertMock | A new mock; editing one is done in Mock Analytics. |
| `mocks.test.marks` | mocks | partially supported | `mock.create` | set | standard | upsertMock | The score and maximum; answer counts are kept per section, as the composer keeps them, so counts for the whole paper are reported and not saved. |
| `mocks.test.marking` | mocks | partially supported | `mock.create` | set | standard | upsertMock | The marking follows the paper (composeMock); the time taken is kept when said. The time allowed is set in the composer. |
| `mocks.test.sections` | mocks | partially supported | `mock.create` | set | standard | upsertMock | Objective papers' sections, from attempts and correct answers; Mains sections are marked by hand in the composer. |
| `mocks.test.notes` | mocks | unsupported | — | — | sensitive | upsertMock | Notes and weak areas are written in the composer after a mock is analysed. |
| `mistakes.mistake.where` | mistakes | partially supported | `mistake.create` | set | standard | upsertMistake | A new mistake; editing one is done in the Mistake Tracker. |
| `mistakes.mistake.category` | mistakes | supported | `mistake.create` | set | standard | upsertMistake | Phase 03 |
| `mistakes.mistake.content` | mistakes | supported | `mistake.create` | set | standard | upsertMistake | Phase 03 |
| `mistakes.mistake.status` | mistakes | supported | `mistake.update` | set | standard | setMistakeStatus | Phase 03 |
| `mistakes.mistake.review` | mistakes | derived | — | — | standard | reviewMistake | Recognised but not interpreted. |
| `currentAffairs.item.content` | currentAffairs | partially supported | `currentAffair.create` | set | standard | upsertCurrentAffair | A new note; editing one is done in Current Affairs. |
| `currentAffairs.item.category` | currentAffairs | supported | `currentAffair.create`, `currentAffair.update` | set | standard | upsertCurrentAffair | Phase 03 |
| `currentAffairs.item.tags` | currentAffairs | partially supported | `currentAffair.create`, `currentAffair.update` | set, append | standard | upsertCurrentAffair | Tags; Prelims and Mains relevance keep the form's defaults, and the linked subject is chosen in the form. |
| `currentAffairs.item.bookmarked` | currentAffairs | partially supported | `currentAffair.create`, `currentAffair.update` | set | standard | toggleBookmark | Echo bookmarks a note; taking a bookmark off is done in Current Affairs. |
| `library.book.currentPage` | library | supported | `book.progress.set` | add, set | standard | updateBookProgress | Phase 01 |
| `library.book.details` | library | partially supported | `book.create` | set | standard | upsertBook | A new book's title, author, pages and subject; editing a book's details is done in the Library, which keeps its reading progress in step. |
| `library.book.status` | library | partially supported | `book.create`, `book.update` | set | standard | upsertBook | Reading, To Read and Reference; a book is completed by its last page (book.progress.set), as the Library does. |
| `library.book.rating` | library | supported | `book.update` | set | standard | upsertBook | Phase 03 |
| `library.book.dates` | library | derived | — | — | standard | upsertBook | finishedOn is stamped by updateBookProgress when the last page is reached. |
| `diary.entry.content` | diary | supported | `diary.entry.create` | append | private | saveDiaryEntry | Phase 01 |
| `diary.entry.details` | diary | partially supported | `diary.entry.create` | append | private | saveDiaryEntry | A new entry's title; prompt, tags and category are chosen in the diary. |
| `diary.entry.flags` | diary | excluded | — | — | private | setDiaryFlag | Echo never reads diary entries, so it can't find one to pin. |
| `diary.entry.fileIds` | diary | excluded | — | — | private | saveDiaryEntry | Files are uploaded from a device; speech can't carry them. |
| `reviews.review.period` | reviews | partially supported | `review.answer.record` | append | sensitive | upsertReview | This or last week's, month's or year's review; a custom range is chosen on the Performance Review page. |
| `reviews.review.answers` | reviews | partially supported | `review.answer.record` | append | sensitive | upsertReview | Answers to the review's questions, with the older lists kept in step; the review's own rating is given on the Performance Review page. |
| `reviews.review.status` | reviews | partially supported | `review.answer.record` | append | sensitive | upsertReview | Echo writes drafts only; completing a review freezes its figures and is done on the Performance Review page. |
| `reviews.review.snapshot` | reviews | derived | — | — | sensitive | upsertReview | Recognised but not interpreted. |
| `knowledgeGraph.link` | knowledgeGraph | partially supported | `graph.link.create` | set | standard | addTopicLink | Creating a link; removing one is done in the Knowledge Graph. |
| `profile.preferences` | profile | context | — | — | standard | updateProfile | Read to interpret dates, times and which readings are tracked; Echo never changes settings. |
| `profile.identity` | profile | unsupported | — | — | standard | updateProfile | Who the person is and what they aim for are set in Settings; Echo never changes settings. |
| `profile.sleepTarget` | profile | unsupported | — | — | health | updateProfile | A setting, chosen on the My Health page; Echo never changes settings. |
| `profile.echo.aliases` | profile | supported | `personal.alias.set` | set | standard | confirmEchoAlias | Phase 03 |
| `profile.echo.receipts` | profile | system | — | — | standard | recordEchoReceipts | Written with each applied change so it can't apply twice (DURABLE_IDEMPOTENCY.md). |
