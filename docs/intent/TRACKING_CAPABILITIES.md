# Tracking capabilities and recognition rules

Project INTENT keeps one description of every way DoOrDie can track a goal or a habit: `src/lib/intent/capabilities.ts`. Forms, cards, explanations, Daily Capture, the save toasts and the walkthroughs read from it, so a metric is described the same way everywhere. The engines still compute every number: the Goals Engine (`src/lib/goals.ts`) and the Habit Engine (`src/lib/habit-engine.ts`). A capability only names a metric those engines already measure, and `tests/intent.test.ts` fails if the registry and the engines disagree.

## Goal capabilities

Each goal type is a `GoalMetric`, plus `done` (a goal saved as `metric: "manual"` with no target). "Window" means the time period the student picks; "snapshot" means a reading of right now that no period changes.

| Type | Name shown | Updates from | Record action | Unit | Aggregation | Period | What exactly counts | Known limitation |
|---|---|---|---|---|---|---|---|---|
| `studyHours` | Study hours | Daily Journal | Log study hours | hours | sum | window | Study hours of every journal day inside the period; future days never count | — |
| `subjectHours` | Hours on one subject | Daily Journal | Log study hours | hours | sum | window | Only study blocks logged against the chosen subject | Hours logged without a subject don't count |
| `topicsCompleted` | Topics finished | Daily Journal | Log a finished topic | topics | sum | window | Topics marked completed in journal entries inside the period | Counts all subjects |
| `revisionPasses` | Topics revised | Revision Tracker | Record a revision | topics | sum | window | Different topics revised inside the period, read from each topic's **pass history** and journal revision sessions (Project NEXUS; it used to read only the latest revision, so a past period lost topics revised again later) | Counts topics revised, not sessions: a topic revised twice in the period counts once |
| `mocksTaken` | Mock tests attempted | Mock Tests | Record a mock | mock tests | sum | window | Mocks dated inside the period | Counts all subjects |
| `mockAverage` | Average mock score | Mock Tests | Record a mock | % | average | window | Mean of each mock's score ÷ its own maximum, inside the period | An average over the period, not one test's score; no mocks means no average yet |
| `booksCompleted` | Books finished | Library | Update your Library | books | sum | window | Books marked finished inside the period | Pages read and time spent reading don't move it |
| `milestones` | Steps to complete | This goal | — | steps | steps | none | Share of the goal's steps ticked off | — |
| `manual` | Your own progress | You | — | the student's unit | personal | window (pace only) | The latest number the student entered; every update is kept in the history | — |
| `done` | Just mark it complete | You | — | — | none | none | Nothing: there is no number, so there is no percentage | — |
| `studyDays` | Days studied | Daily Journal | Log study hours | days | sum | window | Days inside the period that have study hours | Days, not days in a row |
| `studyStreak` | Study streak | Daily Journal | Log study hours | days | snapshot | none | The current run of consecutive study days, counted back from today | The period doesn't apply |
| `deepWorkHours` | Deep-work hours | My Health | Record deep work | hours | sum | window | Deep-work hours recorded in My Health | — |
| `subjectMastery` | Subject confidence | Syllabus Tracker | Update topic confidence | % | snapshot | none | Average confidence of the subject's topics, today | Confidence, not syllabus coverage; "Complete 100% of Polity" is never mapped here |
| `currentAffairsLogged` | Current affairs logged | Current Affairs | Add current affairs | items | sum | window | Items dated inside the period | It can't tell whether the newspaper was read |
| `reflectionsWritten` | Diary entries | Personal Diary | Write in your diary | entries | sum | window | Diary entries dated inside the period; only the count | Diary text is never read |
| `mistakesMastered` | Mistakes mastered | Mistake Tracker | Review mistakes | mistakes | snapshot | none | Every mistake marked mastered, at any time | A lifetime count: mistakes mastered before the goal count too |
| `revisionPassesTotal` | Revision passes | Revision Tracker | Record a revision | passes | sum | window | Every revision inside the period, one per topic per day; the same revision marked in the tracker and the journal is one | — |
| `subjectTopicsCompleted` | Topics finished in one subject | Daily Journal | Log a finished topic | topics | sum | window | Different topics of the chosen subject marked completed inside the period | Needs a subject |
| `subjectRevisions` | Topics revised in one subject | Revision Tracker | Record a revision | topics | sum | window | Different topics of the chosen subject revised inside the period | Needs a subject |
| `roadmapActivities` | Planned activities finished | Roadmap | Open Roadmap | activities | sum | window | Roadmap activities completed on a day inside the period, as the habit counts them | Milestones and objectives don't count |
| `runKm` / `walkKm` | Distance run / walked | My Health | Record a run / a walk | km | sum | window | Kilometres recorded in My Health on each day inside the period | Steps aren't recorded |
| `exerciseMinutes` / `meditationMinutes` | Exercise / Meditation time | My Health | Record exercise / meditation | minutes | sum | window | Minutes recorded in My Health on each day inside the period | — |
| `sleepHours` | Sleep a night | My Health | Record sleep | hours | average | window | The average of the nights recorded inside the period | An average: a nightly minimum is a habit |
| `waterLiters` | Water a day | My Health | Record water | litres | average | window | The average of the days water was recorded inside the period | Days not recorded aren't in the average |
| `screenTimeHours` | Screen time limit | My Health | Record screen time | hours | average, at most | window | The average daily screen time inside the period, kept at or under the limit; met only when the period ends within it | Less is better: it isn't "reached" mid-period |

Missing data: a period with nothing recorded adds nothing; the goal shows **No record yet** when a measured goal has nothing to measure (for example an average with no mocks), never a zero it can't justify.

## Habit capabilities

Each habit capability is a `HabitMetric` of the Habit Engine. "Sentence" is how the form shows the target; the stored value keeps the engine's own encoding (bedtimes as minutes after noon, wake-ups as minutes after midnight, screen time in minutes).

| Metric | Updates from | Sentence | Record action | Weekly total allowed | Missing data |
|---|---|---|---|---|---|
| `check` | You | — | — | no | A day not checked off isn't done |
| `studyHours` | Daily Journal | Study at least [6] hours | Log study time | yes | No hours logged means nothing studied yet |
| `subjectHours` | Daily Journal | Study the subject for at least [1] hour | Log study time | yes | Hours without this subject don't count |
| `topicsCompleted` | Daily Journal | Finish at least [1] topic | Log a finished topic | yes | — |
| `sleepHours` | My Health | Sleep at least [7] hours | Record sleep | yes (engine parity) | A night not recorded is neither enough nor too little |
| `bedtimeBy` | My Health | Go to bed by [11:00 PM] | Record bedtime | no | A night with no bedtime isn't counted |
| `wakeBy` | My Health | Wake up by [6:30 AM] | Record wake-up time | no | A morning with no wake-up time isn't counted |
| `exerciseMinutes` | My Health | Exercise for at least [30] minutes | Record exercise | yes | — |
| `walkKm` / `runKm` | My Health | Walk / Run at least [3] km | Record a walk / a run | yes | Distance only: minutes or steps are asked about |
| `meditationMinutes` | My Health | Meditate for at least [10] minutes | Record meditation | yes | — |
| `waterLiters` | My Health | Drink at least [2.5] litres | Record water | yes | — |
| `screenTimeUnder` | My Health | Keep screen time within [2] hours | Record screen time | no | A day with no reading isn't counted, even if it was low |
| `revisionPasses` | Revision | Revise at least [1] topic ("One revision completes this habit automatically on a scheduled day.") | Record a revision | yes | — |
| `revisionMinutes` | Daily Journal (revision sessions) | Revise for at least [30] minutes | Log revision time | yes | Counts all subjects |
| `roadmapActivities` | Roadmap | Finish at least [1] planned activity | Open Roadmap | yes | Planned or unfinished activities never count |

"Let me also mark it done myself" is the engine's existing `allowManual`. A check-off settles the day as done **by you**; it never writes hours, minutes or kilometres into any record (tested in `a check-off never becomes study hours`). A weekly total adds up recorded amounts, so it has no daily check-off.

A weekly total may now be up to seven days' worth of the daily maximum (so "40 hours a week" is kept). See `targetRange` in the Habit Engine.

## Recognition rules (`recognizeIntent`)

All of it is local, deterministic and bounded: the text is cut at 200 characters, lower-cased, and read by regular expressions. There is no network call, no model and no telemetry. The same words always read the same way.

Order of reading, each step blanking what it read so the next can't misread it:

1. **Compound check.** Split on *and / plus / then / also / , ; +*. If two parts name different recognised activities, the result is a `compound` clarification listing the parts. Nothing is saved as two records.
2. **Clock times.** `6:30 AM`, `6 am`, `11 PM`, `23:15`, `noon`, `midnight`. A bare `by 6` is left to the activity: mornings for waking, nights for bed (1 to 4 is after midnight), and the assumed AM/PM is marked as a suggestion (`defaults: ["time"]`).
3. **Goals:** deadline first (`in 40 days` counts today as day 1, so the goal has exactly 40 days; `within 2 weeks`; `by 15 Dec`; `before Friday` means Thursday; `by 2027-03-31`; `by the end of the year`; `by March`), then the period (`today`, `this week`, `this month`, `this quarter`, `every day/week/month/quarter`, `daily`, `weekly`, `a week`). "This week, by Friday" keeps the calendar week and ends it on Friday.
   **Habits:** schedule first (`every day`, `daily`, `every morning`, `every weekday`, `on weekends`, `on Mondays and Thursdays`, `3 times a week`, `twice a week`; seven days a week is daily), then a one-time period (asked about: repeat it, or make it a goal), then a weekly total (`40 hours a week`, `a total of … each week`).
4. **Quantities.** Number + unit: hours (`h`, `hr`, `hrs`, `hour`), minutes (`min`, `mins`), km, litres (`L`, `ml` converted), `%`, and counted nouns (`130 lectures`, `5 mock tests`). Spelled numbers (`two hours`, `an hour`, `half an hour`). `6 hours 30 minutes` is 6.5 hours. A range (`6 to 8 hours`) is asked about. A number with no noun asks *What are you counting?*
5. **Activity.** An ordered rule list in `src/lib/intent/activities.ts` (most specific first: the newspaper before reading, bedtime before sleep, mock score before mock count). The Habit Engine's `suggestConnection` uses the same rules.
6. **Subject.** Matched against the student's own subjects only, by id (`src/lib/intent/subjects.ts`): full names, names without filler words, distinctive single words, and short forms (`geo`, `ir`, `csat`, `socio`, `s&t`). A word shared by several subjects ("history" with Ancient and Modern History) is asked about. A subject word the student has no subject for is asked about; no subject is ever created.
7. **Negation.** "Don't", "never", "stop", "avoid", "quit": kept as a personal check-off or completion, never connected to a record.

### Recognition states

| State | Meaning | Example |
|---|---|---|
| `recognized` | A supported activity with what it needs (or a visible suggested default) | Study 40 hours this week |
| `clarify` | One question decides between real readings | Improve my mock performance |
| `custom` | Nothing recorded can track it; the student updates or completes it | Finish 130 lectures in 40 days |
| `unsupported` | A recognised activity no record proves; offered as a check-off or personal progress | Read the newspaper daily |

There are no confidence percentages.

### Questions the engine can ask

| Id | When | Options |
|---|---|---|
| `compound` | Two activities in one sentence | Each part, to create one at a time |
| `subject` | Several subjects match, or a subject word isn't one of yours | The candidates, plus "All my study hours" |
| `subject-scope` | A subject named for a metric that counts all subjects (topics, revision, mocks) | Count all subjects automatically / Track it myself |
| `mock-aim` | Mock "performance" with no number | Attempt more mocks / Improve my average score / Something else |
| `mastery-kind` | "Master Polity" with no percentage | Raise confidence to a target / Finish it step by step / Mark it complete |
| `range` | Two targets | Each target |
| `distance` | Walking or running by time or steps | Track kilometres / Check it off myself |
| `habit-or-goal` | A routine typed as a goal, a daily thing with no number typed as a goal, or a one-time period typed as a habit | Make it a habit / Keep it as a goal, or Repeat it / Make it a goal |

Answers are applied only while the same question is being asked (`resolveIntent`), so an old answer never leaks into a different sentence.

## Explicit choices win

The forms keep a set of fields the student set by hand. Typing more of the sentence refines only the other fields. A typed target survives a change of period; a typed name survives any change; changing the target renames a goal only while the name is still the engine's own, by swapping the number in it.

## Adding a capability

1. Add the metric to the engine first (`GOAL_METRICS` in `goals.ts` or `HABIT_METRICS` in `habit-engine.ts`) with its measurement and tests.
2. Add an entry to `GOAL_CAPABILITIES` or `HABIT_CAPABILITIES` with every field filled in honestly: what exactly is counted, what an empty record means, and what it can't do. If it has a known edge case, write it in `limitation`.
3. If people will type it, add a rule to `activities.ts` and a mapping in `recognize.ts`, and acceptance cases to `tests/intent.test.ts`.
4. Run `npm test`: the registry test checks every engine metric has a capability, with matching source and weekly-total support.
5. Add the plain words to `UX_VOCABULARY.md` if the capability introduces a new concept.
