# Echo Continuity · 02 · Intelligence

Every function here is pure and deterministic: the same records, day,
permissions and features always give the same result. Nothing is scored,
predicted or inferred about the student. Each statement carries the records
it rests on (`EvidenceRef`): the record and its collection, what it is about
by id, a figure and its unit, the day or period, how it was worked out, its
provenance, whether it is current, the permission it needs, and the page it
is on.

## The daily briefing

`dailyBriefing(ctx)` answers four questions from the records.

| Question | Answer |
|---|---|
| What did I last record? | The last day before today with something recorded: study hours, completed topics or revision sessions in the journal, revision passes in the queue, or Roadmap work completed that day. It is called "Yesterday" only when it was yesterday; otherwise it is shown with its date and how many days ago. Today's record so far is shown separately. A journal day with nothing studied, completed or revised doesn't count. |
| What remains important? | Revisions due and overdue, planned work dated today or earlier, goals behind their pace. A count of zero is left out. Planned work that is one of the due revisions is counted once, as the revision. |
| What should I do next? | The priority engine's first recommendation. |
| Why? | Its reason, and under "Why?" the records behind it. |

A brand-new account (no journal, revisions, goals or plans) gets a first step
and no claimed history. While the records load, the briefing says only that.

## The priority engine

`prioritize(ctx)` returns `{ ranked, firstSteps, hidden }`.

| Class | What | Where the rule comes from |
|---|---|---|
| 1 | Due and overdue revision, as one recommendation (`echo:revision:due`); planned Roadmap work dated today or earlier (`echo:planned:<plan>:<item>`); a goal whose deadline is today | the revision schedule (`bucketRevisions`); the plan's own dates |
| 2 | Last week's open activities (`carry:<plan>`); this week's next undated activity | the Study Coach's carry rule; the Roadmap's own `nextActivity` (High priority first, then the plan's order) |
| 3 | Goals behind their pace or at risk (`goal:<id>`) | the Study Coach's goal rule on the Goals Engine's figures |
| 4 | Continue the subject of the last day recorded (`echo:continue:<subject>`): the topic in progress, else the next one not started in the syllabus list | the journal and Subject Progress |
| 5 | A first step, only when classes 1–4 have nothing: set up the syllabus (no subjects), tell Echo what you studied, set a first goal, see what Echo can do; or record today when there are records but nothing today | — |

A class always comes before the next, so optional work can't push a fixed
commitment aside. Within a class the order is: the earlier date (an undated
item last), the longer overdue, the plan's priority (High, Medium, Low), the
plan's order, then the id. There is no score anywhere, and no decimal: the
order can be checked by hand from the `order` facts each recommendation
carries.

**One activity, one recommendation.** A plan item that names a due revision in
so many words ("Revise Parliament" on Polity's plan, with Parliament due) is
shown once, as the revision, with both records as evidence. The plan item must
contain a revise word, the topic's whole name, and be in the same subject if
it has one. When the plan's date is later than the schedule's, the
recommendation says so: "You planned “Revise Parliament” for 27 Nov 2026 on
your Roadmap, but your revision schedule has Parliament due since
23 Nov 2026." Nothing is moved or completed by this.

**The revision recommendation** names the longest-waiting topic and, when one
of the due topics was completed yesterday, adds that its first revision is
today. Its actions: Prepare Focus on the first topic (25 minutes, or the time
the student said), View revision, Record a revision.

**Continuing** offers "Continue learning: <topic>", a Focus session prepared
on the topic in progress or the next one in the list, then the subject in the
Learning Map and recording its study.

**Focus** actions appear only where Focus can be opened. Their length is the
student's stated time when given (5 to 240 minutes), else 25 for a revision
and 45 for study.

## The lifecycle

| State | Recorded as | Shown |
|---|---|---|
| Suggested | no decision, or a decision whose evidence key has changed | yes |
| Accepted | `accepted`, recorded when the student takes the main action | yes, marked "You chose this. It counts as done once it's recorded." |
| Dismissed | `dismissed` ("Not now") | no, while the evidence key is unchanged |
| Completed | the records change (the revision is recorded, the plan item marked done), so the recommendation goes or its key changes; `done` or `applied` from the Coach also hides it | no |

There is no snooze: the Coach's log has no such state. A decision is recorded
only if the recommendation on screen still matches the current one
(`stillCurrent`), so a press on a card whose records changed meanwhile does
nothing. Acceptance is not completion, and starting a Focus session completes
nothing (F09).

Evidence keys (fingerprints) are built from what the recommendation stands
on: the set of due items and their buckets for revision; the item's status,
date, priority and due state for planned work; the Coach's own keys for its
recommendations; the day, topic and reason for continuing.

## Learning

`learningSummary(ctx)` gives each subject and topic from the syllabus record,
with its parts kept separate.

| Part | Read from | Never |
|---|---|---|
| Added (subject, topic) | Subject Progress | — |
| Started, studied | journal study rows by subject; Subject Progress status Learning | — |
| Completed | a journal completion of the topic, or the status Revised or Mastered (each follows covering it) | Learning alone; a Focus session; accepting a recommendation |
| Revised | the queue's pass history and the journal's revision sessions, one pass per topic per day; `revisionCount` when no days were kept | time spent |
| Recall | journal revision sessions, read as the schedule reads them: recalled unless recorded as not recalled | hours studied, confidence |
| Confidence | Subject Progress's figure, said to be set by the student and adjusted by revisions, with no day, and not a measure of mastery | a mastery or readiness score |

### Topic states

| State | When |
|---|---|
| Revision due | the topic's queue item is due today or overdue |
| Completed | completed, as above, and not due |
| In progress | status Learning and not completed |
| Not started | otherwise |

### Measurements

| Measure | Definition | When there's nothing to measure |
|---|---|---|
| Syllabus coverage | unique completed topics ÷ every topic in the syllabus (per subject, and in total) | `unavailable`: "There are no topics in this syllabus yet, so there is nothing to measure against." |
| Revision coverage | topics with at least one revision recorded ÷ every topic; over all time, and labelled "since you started" | the same |
| Due, overdue | the canonical schedule (`bucketRevisions`), for items whose topic is still in the syllabus | — |
| Recall | the journal's recorded outcomes, with their days | "nothing recorded", never inferred |

A share is put into words by `measureText()`: "22 of 108 (20%)", "none of 20
yet", or the reason it can't be worked out. A bar is drawn only when there is
something on it, so a new syllabus is never a page of 0% bars.

There is no composite figure. Nothing in `LearningSummary` is named or
computed as mastery, readiness, prediction or score (F16 checks the keys).

### Exact ids

- A topic is matched by its id. A completion or session without one is linked
  only by a name that matches exactly one topic: in its subject when it names
  one, else in the whole syllabus. That is the journal's own rule for older
  entries (`upgradeEntryTopics`). A name two topics share ("Introduction" in
  Polity and in Modern History) is never guessed (F12).
- A rename shows at once everywhere, because names are read from the syllabus
  by id, not from the queue's or the journal's copy (F13).
- A deleted topic or subject leaves no orphan: its queue items are left out of
  every recommendation and count, and the Learning Map says how many queue
  items are for topics no longer in the syllabus (F13).

## The questions

All answered from the shared context by `answerQuestion()`. None writes.

| Question | Answer kind | What it says |
|---|---|---|
| What should I revise today? | `revisionDue` | topics due, overdue first, with their subjects; Record a revision, Prepare Focus, View revision |
| Which topics are overdue? | `revisionDue` | only the overdue ones; "Nothing is overdue. 1 topic is due today." when none |
| Where did I leave Polity? | `leftOff` | the last day the subject was recorded (today, yesterday, or its date and how long ago), its last completion, topics in progress, revisions due, and the next step; See Polity in the Learning Map |
| How much Modern History have I completed? | `subject` | completed of eligible, in progress, not started, revised at least once (since you started), revision due, last studied; what "completed" means |
| Show my Geography preparation | `subject` | the same, read as preparation |
| What have I actually completed? | `completed` | completed of every topic, by subject, what counts as completed, how many are counted from Subject Progress's status, and the latest journal completion |
| What is pending? | `pending` | what remains, then the ranked recommendations with their reasons |
| What should I do next? | `next` | the first three recommendations and their reasons |
| Why is this relevant? | `why` | the recommendation the student last saw (the briefing's first, or an answer's), its reason, its records, its class, and how current they are; if it has since changed, says so and explains the current one |
| I revised Parliament but forgot the important articles. | a record | not a question: it goes through Echo's pipeline as a revision with `recalled: false`, to review and Confirm, and the Learning Map then shows "not recalled" on that day (F21) |
