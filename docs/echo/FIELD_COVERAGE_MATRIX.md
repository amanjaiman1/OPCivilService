# Project Echo — Field Coverage Matrix

Generated from the registry and the audit (`coverageSummary()` and
`auditedProperties()` in `src/lib/echo/registry/index.ts`), registry version
`2026-12-01.1`. "Interpreted" means Echo can turn speech or text into a
proposal for the field and has an allowlisted adapter for it. Nothing is
executable in production in Phase 01.

## By module

| Module | Registered | Interpreted | Not interpreted |
|---|---|---|---|
| journal | 22 | 8 | 14 |
| subjects | 9 | 0 | 9 |
| revision | 4 | 0 | 4 |
| roadmap | 19 | 1 | 18 |
| goals | 15 | 2 | 13 |
| habits | 9 | 1 | 8 |
| life | 16 | 13 | 3 |
| mocks | 5 | 0 | 5 |
| mistakes | 5 | 0 | 5 |
| currentAffairs | 4 | 0 | 4 |
| library | 4 | 1 | 3 |
| diary | 4 | 1 | 3 |
| reviews | 4 | 0 | 4 |
| knowledgeGraph | 1 | 0 | 1 |
| profile | 3 | 0 | 3 |
| **Total** | **124** | **27** | **97** |

Life Dashboard readings are the most covered (13 of 16): they are numbers in
known units, written through one validated path. The journal's free writing,
the syllabus, revision schedules, plans, mocks, mistakes, current affairs,
reviews and the knowledge graph are recognised and refused with a reason.

## Every registered field

| Field | Module | Writability | Privacy | Echo |
|---|---|---|---|---|
| `journal.date` | journal | identity | standard | no: Moving a day to another date is done in the journal itself. |
| `journal.study.subject` | journal | reference | standard | yes (`journal.day.apply`) |
| `journal.study.minutes` | journal | direct | standard | yes (`journal.day.apply`) |
| `journal.study.topics` | journal | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `journal.completedTopics` | journal | direct | standard | yes (`journal.day.apply`) |
| `journal.revisionSessions` | journal | direct | standard | yes (`journal.day.apply`) |
| `journal.booksStudied` | journal | direct | standard | no: Echo records reading as Library progress; the day's book list isn't linked to it by the app. |
| `journal.mocksAttempted` | journal | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `journal.currentAffairs` | journal | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `journal.mood` | journal | direct | sensitive | yes (`journal.day.apply`) |
| `journal.energy` | journal | direct | sensitive | yes (`journal.day.apply`) |
| `journal.motivation` | journal | direct | sensitive | yes (`journal.day.apply`) |
| `journal.focus` | journal | direct | sensitive | yes (`journal.day.apply`) |
| `journal.wins` | journal | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `journal.failures` | journal | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `journal.lessons` | journal | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `journal.highlights` | journal | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `journal.reflection` | journal | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `journal.tags` | journal | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `journal.fileIds` | journal | reference | standard | no: Files are uploaded from a device; speech can't carry them. |
| `journal.totalHours` | journal | derived | standard | no: Calculated from the study rows by prepareJournalDraft. |
| `journal.sleepTimes` | journal | derived | standard | no: Mirrored from the Life Dashboard by upsertLifeEntry and recordSleep. |
| `subjects.subject.name` | subjects | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `subjects.subject.paper` | subjects | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `subjects.subject.description` | subjects | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `subjects.subject.weightage` | subjects | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `subjects.topic.name` | subjects | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `subjects.topic.status` | subjects | direct | standard | no: Echo credits topics through the journal, as Daily Capture does; setting a status by hand isn't interpreted yet. |
| `subjects.topic.confidence` | subjects | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `subjects.topic.revisionCount` | subjects | derived | standard | no: Recognised but not interpreted in Phase 01. |
| `subjects.topic.lastTouched` | subjects | derived | standard | no: Recognised but not interpreted in Phase 01. |
| `revision.item.create` | revision | direct | standard | no: Echo puts a finished topic on the queue the way the journal does; adding an item directly isn't interpreted yet. |
| `revision.item.review` | revision | direct | standard | no: Echo records revision through the day's revision sessions, which advance the same schedule. |
| `revision.item.passes` | revision | derived | standard | no: Recognised but not interpreted in Phase 01. |
| `revision.item.schedule` | revision | derived | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.plan.period` | roadmap | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.plan.title` | roadmap | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.plan.focus` | roadmap | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.plan.objectives` | roadmap | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.plan.outcomes` | roadmap | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.plan.notes` | roadmap | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `roadmap.plan.goalIds` | roadmap | reference | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.plan.parentId` | roadmap | reference | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.plan.archived` | roadmap | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.review` | roadmap | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `roadmap.item.title` | roadmap | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.item.kind` | roadmap | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.item.details` | roadmap | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.item.priority` | roadmap | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.item.targetDate` | roadmap | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.item.links` | roadmap | reference | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.item.status` | roadmap | direct | standard | yes (`roadmap.target.complete`) |
| `roadmap.item.completedOn` | roadmap | derived | standard | no: Recognised but not interpreted in Phase 01. |
| `roadmap.item.journalDates` | roadmap | reference | standard | no: Recognised but not interpreted in Phase 01. |
| `goals.goal.title` | goals | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `goals.goal.horizon` | goals | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `goals.goal.metric` | goals | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `goals.goal.target` | goals | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `goals.goal.deadline` | goals | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `goals.goal.category` | goals | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `goals.goal.linkedSubjectId` | goals | reference | standard | no: Recognised but not interpreted in Phase 01. |
| `goals.goal.status` | goals | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `goals.reading` | goals | direct | standard | yes (`goal.reading.log`) |
| `goals.goal.current` | goals | derived | standard | no: Measured goals read their figure from the records they name (src/lib/goals.ts). |
| `goals.milestone.done` | goals | direct | standard | yes (`goal.milestone.complete`) |
| `goals.milestone.definition` | goals | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `goals.note` | goals | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `goals.journalDates` | goals | reference | standard | no: Linking a day to a goal is recognised (a link request) but not proposed in Phase 01. |
| `goals.fileIds` | goals | reference | standard | no: Recognised but not interpreted in Phase 01. |
| `habits.checkin` | habits | direct | standard | yes (`habit.checkin.set`) |
| `habits.override` | habits | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `habits.habit.name` | habits | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `habits.habit.settings` | habits | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `habits.habit.source` | habits | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `habits.habit.schedule` | habits | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `habits.archived` | habits | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `habits.pauses` | habits | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `habits.evidence` | habits | derived | standard | no: Connected habits fill in from the records they read; Echo never ticks them. |
| `life.waterLiters` | life | direct | health | yes (`life.day.apply`) |
| `life.runKm` | life | direct | health | yes (`life.day.apply`) |
| `life.walkKm` | life | direct | health | yes (`life.day.apply`) |
| `life.exerciseMinutes` | life | direct | health | yes (`life.day.apply`) |
| `life.meditationMin` | life | direct | health | yes (`life.day.apply`) |
| `life.screenTimeMin` | life | direct | health | yes (`life.day.apply`) |
| `life.deepWorkHours` | life | direct | health | yes (`life.day.apply`) |
| `life.weightKg` | life | direct | health | yes (`life.day.apply`) |
| `life.exerciseType` | life | direct | health | yes (`life.day.apply`) |
| `life.sleepHours` | life | direct | health | yes (`life.day.apply`) |
| `life.bedtime` | life | direct | health | yes (`life.day.apply`) |
| `life.wakeTime` | life | direct | health | yes (`life.day.apply`) |
| `life.sleepQuality` | life | direct | health | yes (`life.day.apply`) |
| `life.note` | life | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `life.fileIds` | life | reference | health | no: Recognised but not interpreted in Phase 01. |
| `life.sleepMeta` | life | derived | health | no: Recognised but not interpreted in Phase 01. |
| `mocks.test.identity` | mocks | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `mocks.test.marks` | mocks | direct | standard | no: A mock's score is worked out from its sections and negative marking by the composer; Echo recognises the module only. |
| `mocks.test.marking` | mocks | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `mocks.test.sections` | mocks | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `mocks.test.notes` | mocks | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `mistakes.mistake.where` | mistakes | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `mistakes.mistake.category` | mistakes | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `mistakes.mistake.content` | mistakes | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `mistakes.mistake.status` | mistakes | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `mistakes.mistake.review` | mistakes | derived | standard | no: Recognised but not interpreted in Phase 01. |
| `currentAffairs.item.content` | currentAffairs | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `currentAffairs.item.category` | currentAffairs | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `currentAffairs.item.tags` | currentAffairs | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `currentAffairs.item.bookmarked` | currentAffairs | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `library.book.currentPage` | library | direct | standard | yes (`book.progress.set`) |
| `library.book.details` | library | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `library.book.status` | library | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `library.book.rating` | library | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `diary.entry.content` | diary | direct | private | yes (`diary.entry.create`) |
| `diary.entry.details` | diary | direct | private | no: Recognised but not interpreted in Phase 01. |
| `diary.entry.flags` | diary | direct | private | no: Recognised but not interpreted in Phase 01. |
| `diary.entry.fileIds` | diary | reference | private | no: Recognised but not interpreted in Phase 01. |
| `reviews.review.period` | reviews | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `reviews.review.answers` | reviews | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `reviews.review.status` | reviews | direct | sensitive | no: Recognised but not interpreted in Phase 01. |
| `reviews.review.snapshot` | reviews | derived | sensitive | no: Recognised but not interpreted in Phase 01. |
| `knowledgeGraph.link` | knowledgeGraph | reference | standard | no: Recognised but not interpreted in Phase 01. |
| `profile.preferences` | profile | context | standard | no: Read to interpret dates, times and which readings are tracked; Echo never changes settings. |
| `profile.identity` | profile | direct | standard | no: Recognised but not interpreted in Phase 01. |
| `profile.sleepTarget` | profile | direct | health | no: Recognised but not interpreted in Phase 01. |

## The audit, by record type

Every property of every record type in `src/lib/types.ts`, classified. A
destination is a property a registered field writes; the others are ids,
derived figures, legacy fields, system stamps or context.

| Record type | Properties | Destinations | Not destinations |
|---|---|---|---|
| Profile | 18 | 14 | 4 |
| SleepTarget | 2 | 2 | 0 |
| Subject | 6 | 5 | 1 |
| Topic | 6 | 5 | 1 |
| JournalEntry | 26 | 21 | 5 |
| StudyBlock | 3 | 3 | 0 |
| TopicCompletion | 4 | 3 | 1 |
| BookRead | 4 | 4 | 0 |
| RevisionSession | 5 | 5 | 0 |
| MockRef | 4 | 4 | 0 |
| CARef | 3 | 3 | 0 |
| MockTest | 20 | 19 | 1 |
| MockSection | 8 | 8 | 0 |
| RevisionItem | 12 | 11 | 1 |
| CurrentAffair | 11 | 10 | 1 |
| Mistake | 15 | 14 | 1 |
| Habit | 20 | 16 | 4 |
| HabitOverride | 3 | 2 | 1 |
| HabitPause | 2 | 2 | 0 |
| SleepLog | 6 | 0 | 6 |
| ExerciseLog | 6 | 0 | 6 |
| LifeEntry | 19 | 17 | 2 |
| Goal | 20 | 17 | 3 |
| GoalMilestone | 4 | 3 | 1 |
| GoalProgressEntry | 4 | 3 | 1 |
| GoalNote | 3 | 2 | 1 |
| Book | 12 | 10 | 2 |
| Milestone | 6 | 0 | 6 |
| Reflection | 14 | 9 | 5 |
| Review | 18 | 12 | 6 |
| TopicLink | 5 | 3 | 2 |
| SelectionStage | 7 | 0 | 7 |
| FileRecord | 9 | 0 | 9 |
| RoadmapPlan | 17 | 14 | 3 |
| PlanItem | 18 | 14 | 4 |
| PlanReview | 5 | 3 | 2 |
| CoachDecision | 7 | 0 | 7 |
| CoachBriefingRecord | 3 | 0 | 3 |
| Snapshot | 27 | 14 | 13 |
| **Total (39 types)** | **382** | **272** | **110** |

Types with no destinations are retired or system records: the old sleep and
exercise logs (`SleepLog`, `ExerciseLog`), the Selection Archive, the old
milestone list, files (written only by uploads), and the coach's own log.
