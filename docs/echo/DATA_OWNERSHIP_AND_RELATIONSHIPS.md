# Project Echo — Data Ownership and Relationships

Echo owns no data. Every record it changes belongs to a module of the app,
is written by that module's trusted store action, and is then read by the
rest of the app exactly as if the person had typed it. Echo keeps nothing of
its own beyond two in-memory structures that live only as long as the
orchestrator: the idempotency ledger and the personal aliases.

## Who owns what Echo writes

| Record | Owner | Store action | Echo's adapter |
|---|---|---|---|
| A journal day (study rows, completed topics, revision sessions, ratings) | Daily Journal | `saveJournalEntry` | `applyJournalDay`, after `prepareJournalDraft` |
| A Life Dashboard day (readings, the night) | My Health | `upsertLifeEntry` | `applyLifeDay`, after `entryFromDraft` |
| A weekly plan item's status | Roadmap | `saveJournalEntry({ weeklyTargets })` or `completeWeeklyTargets` | `applyWeeklyTargets` or folded into the journal write |
| A hand-tracked goal's reading, a milestone | Short Term Goals | `logGoalProgress`, `toggleGoalMilestone` via `applyGoalDraft` | `applyGoal` |
| A manual habit's check-in | My Habits | `toggleHabit` via `applyHabitDrafts` | `applyHabits` |
| A book's current page | Library | `updateBookProgress` | `applyBookPage` |
| A new diary entry | Personal Diary | `saveDiaryEntry` | `applyDiaryEntry` |

`applyGoalDraft` and `applyHabitDrafts` are Daily Capture's appliers. They
compare the wanted state with the current one first, so the store's toggles
run only where something differs, and applying the same draft twice changes
nothing.

## What the app works out by itself

Each proposal lists its `downstream` effects from the registry. Echo never
writes these; the app derives them from the record Echo wrote.

| Effect | Set off by | Done by |
|---|---|---|
| `syllabus_credit` | A completed topic or a recalled revision | `creditFinishedTopics`, `journalRevisionChanges` (an untouched topic becomes "learning") |
| `revision_scheduled` | A topic completed for the first time | `queueFinishedTopics` (first due the next day) |
| `revision_advanced` | A revision session linked to a queue item | `journalRevisionChanges` (once per item per day) |
| `habit_evidence` | Study, readings, nights, revision, completed planned activities | The Habit Engine (`activityEvents`) |
| `goal_measure`, `goal_current_figure` | Records a measured goal reads; a hand-tracked reading | `measureGoal`, `logGoalProgress` |
| `performance_review_figures`, `coach_evidence` | Journal and Life Dashboard records | Performance Review and Study Coach, when they next read |
| `journal_sleep_mirrored` | A night on the Life Dashboard | `upsertLifeEntry` copies bedtime and wake-up onto the journal day |
| `sleep_hours_derived` | Bedtime and wake-up | `entryFromDraft` (time in bed, marked "estimated") |
| `accomplished_day` | A day's first journal entry | `markAccomplished`, called as the composer calls it |
| `weekly_target_journal_link` | A weekly item completed on a journal day | `applyWeeklyTargets` adds the day to the item's journal dates |
| `book_status` | A page | `updateBookProgress` sets Reading or Completed |

`tests/echo-execution.test.ts` checks several of these after an Echo write:
the revision item moves to its next due date, the plan item links the day,
and the Habit Engine sees the study and the revision pass.

## Relationships Echo respects

| Relationship | How |
|---|---|
| A topic belongs to a subject | A completed topic carries its subject; a topic named without a subject implies it (warning `subject_from_topic`) |
| A revision item belongs to a topic | Found by topic id, else by subject and name, as `journalRevisionChanges` matches |
| A weekly item belongs to a week plan | Only items of unarchived week plans whose dates hold the day; deferred and carried items are refused |
| A milestone belongs to a goal | Matched within the goal when the goal is named |
| A book belongs to a subject | "An hour of Laxmikanth" logs the book's subject |
| A habit or goal may read other records | A connected habit or measured goal is never written: Echo returns a notice instead |
| A night belongs to the day you woke | `life:<wake date>`, as the app keeps it |
| A journal day's rows have no ids | Rows are added, or one row is replaced; Echo never merges or deletes rows |

## What Echo never writes

- Derived fields (12 in the registry), such as a day's total hours, a
  measured goal's figure, revision schedules or a connected habit's days.
- Ids, timestamps and system stamps: the store sets them.
- Anything outside the allowlist: subjects, topics, plans, goal or habit
  settings, mocks, mistakes, current affairs, reviews, files, the profile.
- Deletions. No action in the allowlist removes a record or a row.
