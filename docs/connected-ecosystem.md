# How the modules connect

Each module keeps one kind of record and is the only place that record is
written. The others read it. Nothing is copied between modules, so an edit or
a deletion anywhere is reflected everywhere the next time the screen draws.

## Who owns what

| Module | Source of truth for | Reads | Never does |
| --- | --- | --- | --- |
| Daily Journal (`/journal`) | Study hours by subject, topics finished, revision sessions, mocks and books of the day, the day's own notes | Syllabus, revision queue, roadmap (links) | Count habits itself |
| Life Dashboard (`/wellbeing`) | Sleep, wake-up, bedtime, exercise, walking, running, meditation, water, screen time, weight | | |
| Revision (`/revision`) | The spaced-repetition queue and each item's revision days (`passes`) | Syllabus | |
| Roadmap (`/roadmap`) | Your yearly, monthly and weekly plans, their objectives, activities, milestones and review evidence | Goals and journal days (references only) | Change a goal or a journal day |
| Goals (`/goals`) | What you are chasing, targets, deadlines, goal milestones | Journal, mocks, revision, books, current affairs, mistakes, life, diary entry count (for a goal you set to count them) | |
| My Habits (`/habits`) | Each habit's settings, your check-ins, and your corrections for a day | Journal, Life Dashboard, Revision, Roadmap, through the Habit Engine | Copy a record, or read free text |
| Performance Review (`/performance-review`) | What you wrote about a period, and the figures it was completed with | Journal, Roadmap, goals, revision, habits, life, mocks | Read the diary |
| Personal Diary (`/diary`) | Your private entries | | Feed anything else |
| Study Coach (`/coach`) | What you decided about its suggestions, and its daily briefings | Journal, syllabus, revision, mocks, Roadmap, goals, habits, life | Read the diary; change a plan, goal or the revision queue without your confirmation |
| Home (`/dashboard`) | Nothing of its own (only, on this device, the steps you put off and the moments already shown) | Everything above except the diary's text, through each module's own engine | Create, change or delete a record by itself; show health readings. Its two writes go through their owners: a habit check-in (My Habits' own row) and a coach suggestion dismissed (the Study Coach's own decision). See `docs/genesis/` |

## The shared activity layer

`activityEvents` in `src/lib/habit-engine.ts` reads the journal, the Life
Dashboard, the revision queue and the Roadmap and returns one list of activity
events. Each has a stable id built from the record it comes from:

| Record | Event id | Kind |
| --- | --- | --- |
| Hours on a subject in a journal day | `journal:<date>:study:<subjectId>` | `study` |
| A topic finished in a journal day | `journal:<date>:topic:<topicId>` | `topic` |
| A revision of a queue item on a day (Revision page or journal) | `revision:<itemId>:<date>` | `revisionPass` |
| A journal revision session not tied to a queue item | `journal:<date>:revision:<subject and normalized name>` | `revisionPass` |
| Minutes of a journal revision session | `journal:<date>:revision-minutes:<n>` | `revisionMinutes` |
| A night's sleep, bedtime, wake-up | `life:<date>:sleep`, `:bedtime`, `:wake` | `sleep`, `bedtime`, `wake` |
| Exercise, walk, run, meditation, water, screen time | `life:<date>:<field>` | one kind each |
| A Roadmap activity marked completed | `roadmap:<planId>:<itemId>` | `roadmapActivity` |

Events are de-duplicated by id, so a revision logged in the journal and ticked
on the Revision page is one pass. The layer is recomputed from the records each
time; it is never stored. The Habit Engine, the Performance Review and the
Study Coach all read it, so the three always agree.

## Completing work once

| Action | Records updated together |
| --- | --- |
| Finish a subject topic in Daily Journal or Daily Capture | Journal completion, syllabus progress and the optional revision schedule |
| Log a linked revision | Journal session and revision history, which the shared activity layer counts once |
| Tick weekly targets in Daily Capture | Original Roadmap items and optional links to the journal day |
| Save a plan review | Account-owned reflections and a snapshot of the recorded period evidence |

Goals are optional links from Roadmap. The Goals page groups results by the
existing categories (restored by Project NEXUS, `groupGoalProgress` in
`src/lib/goals.ts`), with a category inferred from the metric, or for a goal
kept by hand from its words (`categoryForGoal`), for older goals. Views,
search, deadlines and progress cards still use the same records.

## Dependency map

```
 Daily Journal ─┐
 Life Dashboard ┤
 Revision ──────┼─► activity layer ─► Habit Engine ─► Habits, dashboard card,
 Roadmap ───────┘   (habit-engine.ts)               reminders, Review, Coach
                                                   │
 Goals ──────────────────────────────────────────► Review, Coach, dashboard
 Mocks, syllabus ────────────────────────────────► Review, Coach, dashboard

 Personal Diary ─► nothing (one count, only for a goal you set to count it)
```

## Privacy

Every record lives in its owner's row of `chronicle_state`, which row level
security limits to that owner; the browser keeps the signed-in account's copy
under keys scoped to that account (`src/lib/account/scope.ts`). There is no
cross-account processing anywhere. The server-side reminder dispatcher reads a
trimmed snapshot that has no diary text, no review writing and no coach history
(`supabase/migrations/20261202120000_diary_coach_privacy.sql`). From the Roadmap
it receives only each plan's completed activities, without titles or notes
(`supabase/migrations/20261203120000_dispatch_completed_activities.sql`).

These relationships are what the [interactive walkthroughs](interactive-walkthroughs.md)
animate in their connected-ecosystem reveal; their outcomes are computed by the
same domain functions described above, so the demonstration never promises an
effect the app doesn't produce.

See also [the Habit Engine](habit-engine.md), [Performance Review](performance-review.md),
[the Personal Diary](personal-diary.md) and [the Study Coach](study-coach.md).
