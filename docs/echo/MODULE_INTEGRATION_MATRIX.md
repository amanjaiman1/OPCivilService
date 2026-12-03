# Module integration matrix

Field counts come from registry v3 (`npm run echo:coverage`, full table in
FIELD_COVERAGE_MATRIX.md). Actions are the allowlisted ones that may write
each module; every write goes through the store action that already owns
it in the app.

| Module | Eligible fields | Supported / partial / unsupported | Echo actions |
|---|---|---|---|
| journal | 19 | 17 / 0 / 2 | journal.day.apply (study time, topics, revision sessions, wins, lessons, notes, links) |
| subjects (syllabus) | 7 | 2 / 3 / 2 | subject.create, topic.create, topic.progress.set |
| revision | 3 | 2 / 0 / 1 | revision.item.add, revision.item.reschedule |
| roadmap | 18 | 7 / 3 / 8 | roadmap.plan.create, roadmap.plan.update, roadmap.item.create, roadmap.item.update, roadmap.target.complete |
| goals | 13 | 7 / 5 / 1 | goal.create, goal.update, goal.link.day, goal.reading.log, goal.milestone.complete |
| habits | 8 | 2 / 3 / 3 | habit.create, habit.update, habit.correct, habit.checkin.set |
| life | 14 | 14 / 0 / 0 | life.day.apply (water, sleep, exercise, meditation, notes; needs the health permission) |
| mocks | 5 | 0 / 4 / 1 | mock.create (score checked under the paper's marking) |
| mistakes | 4 | 3 / 1 / 0 | mistake.create, mistake.update |
| currentAffairs | 4 | 1 / 3 / 0 | currentAffair.create, currentAffair.update (content, category, tags, bookmark) |
| library | 4 | 2 / 2 / 0 | book.create, book.update, book.progress.set |
| diary | 2 | 1 / 1 / 0 | diary.entry.create (needs the diary permission; never reads an entry) |
| reviews | 3 | 0 / 3 / 0 | review.answer.record (drafts only; a completed review is refused) |
| knowledgeGraph | 1 | 0 / 1 / 0 | graph.link.create |
| profile | — | system | personal.alias.set; receipts written with each change |

Module handlers in Phase 03: 25 (`MODULE_HANDLERS`); the Phase 01 actions are kept.

Totals: 128 registered fields, 108 eligible; 59 supported, 29 partially
supported, 20 unsupported (54.6% fully, 81.5% fully or partly). 27 fields
were writable after Phase 01; Phase 03 made 61 more writable. Not
eligible: 5 excluded, 13 derived, 1 system, 1 context.

Phase 03 changes that "stamp the device's day" (habit.create, a goal
completed, topic progress, graph links, and Phase 01's topic-completing
journal change, weekly target completion and a finished book) run only
when the request's day is the device's day (`device_day_differs`).
