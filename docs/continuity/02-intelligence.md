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

## Phase 02: Project HORIZON

The planner, the comeback and Foresight are pure functions of the context,
the student's stated time and the student's stated durations. They read no
login, sleep, habit or health signal, and they never infer that a day is
free. Nothing in them writes.

### The capacity and workload engine (`capacity.ts`)

One rule, shared by the planner, recovery and Foresight, so a plan and a
what-if can't disagree:

| Figure | Definition |
|---|---|
| remaining | max(0, target − verified). Verified is the Goals Engine's own figure for the goal's window. |
| eligible days | from today (or the window's first day, if later) to the window's last day, inclusive, without days marked unavailable, rest days and days given 0 minutes |
| pace | remaining ÷ eligible days; none when there are no eligible days (never a division by zero) |
| capacity | the explicit minutes on eligible days, in the goal's unit: hours for a study-time goal; minutes ÷ the student's own minutes-per-unit for anything else, whole items only (7.5 topics is 7) |
| projected | verified + capacity: the most the target can reach |
| shortfall | max(0, target − projected) |
| left over | max(0, capacity − remaining) |
| more per day | shortfall ÷ eligible days, in the goal's unit and in minutes |

The statuses: `achieved` (nothing remains), `fits`, `shortfall`,
`noDaysLeft`, `closed` (the window ended), `unknownProgress` (the Goals
Engine can't measure it), `needsAvailability` (a day in the window has no
time given, and the known time doesn't cover it: a question, never a
shortfall), `needsEstimate` (the target isn't time and there's no
minutes-per-unit).

**Today counts.** Eligible days include today, and the window's last day.
The Goals Engine's own "days left" doesn't count today; the planner does,
because the student can still plan today. Recorded study today is already in
"verified"; the time asked for today is what's still free from now.

**Rounding.** Everything is worked out exactly, in minutes. Only the words
round, and against the student: what's needed rounds up (a pace of 7 h 20 min
is never shown as 7 h), what's available rounds down. 597 minutes is "3 min
short" of 10 hours, never "fits".

**The 40-hour reference** (H01): a weekly goal of 40 h with 18 h recorded,
three days left at 6 h each. Remaining 22 h; capacity 18 h; projected 36 h at
most; shortfall 4 h; pace 7 h 20 min a day; 1 h 20 min more a day would
close it. Through Foresight, 7 h 20 min a day (labelled hypothetical) reaches
exactly 40 h.

### Availability (`availability.ts`)

Time is the student's own statement, kept for the sitting and never saved:

| Input | Meaning |
|---|---|
| today | minutes still free today, from now |
| per day | minutes on each day without a figure of its own |
| a particular day | "only an hour on Thursday" |
| days off | no preparation time at all |
| rest weekdays | 0 Sunday … 6 Saturday |

The order, for a day: an explicit day off, then today's figure (today only),
then that day's own figure, then a rest weekday, then the every-day figure,
else unknown. A figure outside 0–16 hours is refused with the reason, and a
past day is dropped. The latest thing said about a day wins: giving a time
to a day marked unavailable makes it available again.

Total, allocated, unallocated and unknown time are kept apart. A day's
minutes are its whole preparation time. Work already dated on that day (a
Roadmap activity with an estimate) is part of them, and is taken out once
when other work is fitted around it, never twice. For a study-time goal it
isn't taken out at all, because doing it is study time. Dated work with no
estimate is asked about, and until then the day's free time is said to be
uncertain.

### Allocation, steps 1 to 10 (`work.ts`, `allocate.ts`, `planner.ts`)

1. **What's in reach for the period**: revisions due by its end (the
   schedule's own buckets); open Roadmap activities on the current plans,
   dated in the period or overdue (undated ones on this week's plan only);
   the topic being learnt; for "finish my Polity topics", the subject's
   topics not yet completed.
2. **Never**: completed, deferred, archived, carried-forward or objective
   items, topics no longer in the syllabus, or a past week's plan (H17).
3. **One task per piece of work**: a revision the Roadmap names ("Revise
   Fundamental Rights") is one task with both records (H07); a Roadmap
   activity that studies the topic being learnt is that topic's task.
4. **Fixed work stays where the student put it.** An activity dated in the
   period is placed on its own day first and is never moved (H05). Work
   dated for another day (a revision planned for today, in tomorrow's plan)
   stays on that day and is left out of this plan, with a note for a
   revision.
5. **The rest in Phase 01's order** (due work, then committed, then
   continuing), each on the earliest eligible day with room for its whole
   estimate, no earlier than it is useful (an upcoming revision's due day)
   and no later than it belongs (an undated activity's week). Overdue work
   moves into the period only as a change the student approves, saying from
   where.
6. **Durations only from the student**: what they said for a revision, a
   topic, an activity or a goal's unit; or, for revisions, the median of the
   journal's revision sessions with minutes, when there are at least three
   ("from your journal"). Nothing is guessed from a name (H08).
7. **Nothing is split**: a revision, an activity and a topic are each one
   piece of work.
8. **What doesn't fit is listed with its reason**: needs an estimate; doesn't
   fit in the time given; longer than any day; planned for a day with no
   time. Unknown days hold nothing.
9. **Choices when the goal or the work doesn't fit** (below).
10. **Saving** is the chosen choice's changes, through Echo's review (see
    [01-architecture.md](01-architecture.md)), read back from the records.

Earliest-deadline-first in one pass: bounded by tasks × days, the same result
for the same records, and each placement explainable in a sentence.

### The choices (alternatives A to D)

Shown only when the goal is short or the work doesn't fit.

| | Label | What it does | When it is offered |
|---|---|---|---|
| A | Keep my current goal (Keep what I've planned, when there is no goal) | Plans what fits; the goal, its deadline and every commitment stay; the shortfall is said exactly | always |
| B | Focus on the most important work | Due revisions and dated work first; optional work waits, listed | only when it is a different plan from A |
| C | Change my target / Change my deadline | Lowers the target to what the time reaches (time to the half hour below, units to the whole item below), or moves a long-term goal's deadline to the day the every-day time covers it | separate: approved on its own, never with other changes; a recurring goal's note says it changes every week (or month) |
| D | Leave everything as it is | Nothing is saved | always |

The labels are LUCID's (the final phase): Phase 02 called them Keep my target (Keep my commitments), Adjust my workload, Review my target or deadline and No change. Only the words changed.

### The plan's purposes

| Request | Purpose | Days |
|---|---|---|
| "Plan my preparation today." "I have three hours available today." | today | today |
| "Make a plan for the rest of this week." "I can study 2 hours a day." "What can I realistically accomplish?" | week | today to the week's end |
| "Help me finish my remaining Polity topics." | subject | to the subject's topics goal's end, else the week's |
| "Can I still complete my weekly study goal?" then "Plan with this" | goal | the goal's window |
| "I have an important revision tomorrow." | revisionDay | tomorrow; revision first, other work optional unless dated that day |
| "Adjust my remaining preparation plan." "How should I adjust my plan?" | adjust | the rest of the week |
| the welcome back's time, "Help me get back on track" | recovery | today |

Every plan has a version key (the account, the day, every source version,
the health permission, the availability, the estimates and the request). Any
change to one makes a new plan on screen (H20), and a plan's first activity
can be prepared in Focus, which completes nothing (H21).

### Coming back (`comeback.ts`)

| State | When |
|---|---|
| loading | the records are still loading |
| new | nothing recorded at all: a first step, no history |
| continuing | something recorded today, or a gap of fewer than 3 days |
| gap | at least 3 complete local days with nothing recorded since the last record; today never counts |
| dismissed | Skip, for this last record |
| planned | a recovery plan saved for this last record |

"Recorded" is Phase 01's: study hours, completed topics or revision sessions
in the journal, revision passes, completed Roadmap work. Signing in, the
sleep prompt, health readings and habit ticks don't count (H14). The
decision (Skip, or a recovery plan saved) is the Study Coach's, in its log,
with `recId` `echo:comeback` and a fingerprint of the last record's date: it
holds while that is the last record, and a new record followed by a new gap
brings a new welcome back (H16). Study recorded afterwards, through Echo's
ordinary review, closes the gap at once (H15).

The words are calm: "Ready to continue?", "Your last recorded study activity
was Modern History, on 29 Nov 2026.", "Next in Modern History: Advent of
Europeans." (or "You were on …" for a topic in progress), at most three
counts (revisions overdue, planned activities past their date, goals due
within a week and behind), and "How much time do you have today?". No
streak, no warning.

Study not recorded offers four ways: record what you studied (Echo starts
the sentence on the day the student named, else the day after the last
record, never later than yesterday, and fills in nothing else), continue
with current commitments (the recovery plan), review the revision queue, or
skip.

### Foresight (`foresight.ts`)

A scenario is a base worked out once from the records (the target, the
verified progress, the window, the fixed work, a minutes-per-unit the
records support) and hypothetical inputs applied to it through the same
`workload()`: time per day (every day the same, when the question says
"daily"), days missed, another last day, another minutes-per-unit.

| Question | The base | The inputs |
|---|---|---|
| Can I complete 120 topics in 60 days? | a target said outright: 120 topics from today over 60 days | the student's time and minutes per topic |
| What if I study six hours daily? | the week's study-time goal | 6 h on every day |
| How many pages should I complete every day? | the goal counted in pages | — (the pace) |
| What if I miss tomorrow? | the week's study-time goal | tomorrow missed |
| Can I revise all my pending topics this week? | the revisions due by the week's end | the minutes per revision |
| How much additional time would I need? | the week's study-time goal | — (the shortfall) |
| Can I maintain my target if I change my availability? What happens if my availability changes? | the week's study-time goal | explored in the panel |

What is recorded, what the student said and what is supposed are listed
apart ("Recorded: 7 h 30 min so far, measured by the Goals Engine", "You
said: 4 h on each day", "Assumed: Thu 26 Nov missed"). An answer's large
figure is never a projection: it is what's short, what's left, or a pace
needed. A what-if is said to be one, with its inputs as a clause ("If you
miss Thu 26 Nov: …"), and it never writes (H18). "Use this plan" turns the
hypothetical time into the planner's time, where the student reviews it like
any plan; another deadline stays a what-if, because changing a goal's
deadline is its own approved change.

### HORIZON's answers

| Question | Answer kind | What it says |
|---|---|---|
| Can I still complete my weekly study goal? | `scenario` | "12 h 30 min short of 40 h for “Prelims study hours”: 7 h 30 min recorded and 20 h of time to come. 2 h 30 min more on each of the 5 days would close it." With no time given: what's left, the pace, and "Give Echo your time" |
| Can I complete 120 topics in 60 days? | `scenario` | "Yes: 120 topics in 60 days needs 2 topics a day over 60 days, and your time holds 240 topics at 1 h each." / "Not with the time you gave: … 60 topics short." / without a time for a topic, that it decides the answer |
| What if I study six hours daily? | `scenario` | "If you study 6 h on each day: …" |
| What if I miss tomorrow? | `scenario` | "If you miss Thu 26 Nov: …" |
| How many pages should I complete every day? | `scenario` | "80 pages a day over 6 days: 480 pages to go for “Spectrum pages”." |
| Can I revise all my pending topics this week? | `scenario` | whether the due revisions fit, at the student's minutes per revision |
| How much additional time would I need? | `scenario` | "12 h 30 min more: 2 h 30 min more on each of the 5 days." or "None: the time you gave already covers it." |

## Phase 03: Project ONE ECHO

One conversation over everything above. The rules here decide what a
request is (a question, a what-if, a change), what a short follow-up refers
to, and how a save is corrected or set back. All of it is deterministic and
local: regular expressions over the words, then the records.

### The conversation contract

| Kind | Examples | What Echo does | Writes |
|---|---|---|---|
| **Read-only** | "How much Polity have I completed?", "How is my weekly study goal going?", "Why did my goal progress decrease?", "Why hasn't my habit completed?" | answers from the records, with where the figures come from | nothing |
| **Hypothetical** | "What if I increase my target to 40 hours?", "What if I only study four hours daily?", then "Actually, use five." | a what-if, said to be one: "A what-if: worked out from your records and the inputs said, not saved and not a plan." | nothing |
| **Planning** | "Plan my day. I have four hours", "Use that plan" | a plan to look at (Phase 02); "Use that" opens the plan or the goal change for review | nothing until Confirm |
| **Modification** | "Change my weekly goal to 40 hours", "Make it 40 hours", "That was History, not Polity.", "Undo that" | Echo's review: what it understood, what will change (old and new values), connected effects, what remains unchanged | only on Confirm |

A question stays a question even when it names a number ("What if I increase
my target to 40 hours?" never changes the goal), and a change is never
inferred from a question. "Change my weekly goal to 40 hours" used to reach
the record pipeline and be read as 40 hours of study; it is now read first as
a goal's target (O01, O10).

### What the conversation remembers

`ConversationContext` holds one thing the conversation is about, and nothing
else:

| About | Set when | Lets the student say |
|---|---|---|
| a goal (its id) | a goal's state or a change of its target was shown | "Make it 40 hours", "What if the target were 50 hours?" |
| a what-if (the ask, its inputs, and which input was said last) | a what-if was answered, or Foresight opened | "Actually, use five", "Try 45", "Use that" |
| a plan (the request) | a plan was opened | "Use that plan" |
| a save (its batch) | a save was confirmed | "That was History, not Polity", "I meant 40 minutes", "It was yesterday", "I already logged this in Focus", "Undo that" |

It is live while the account, Echo's session (generation), the day and the
health permission are the ones it was made under, and for ten minutes
(`contextIsLive`). Otherwise it is dropped, and a short follow-up is either a
request of its own or nothing Echo can refer to: it never reaches back to
something stale (O03). Ids are resolved against the records each time, so a
goal deleted since gives "No active goal with a target fits that.", and a
plan used is made again from the records as they are.

"Actually, use five" changes the input said last: after "four hours daily"
it means five hours a day, and after a target what-if ("Try 45") it means
the target. That is why the context remembers which input was said last
(`last`) (O02).

### Which goal

`resolveGoal` reads the words before "goal" or "target": the period ("weekly",
"monthly"), what it counts ("study", "hours", "topics", "pages", "revisions"),
a subject, and any of its title's words. The unit said narrows it too: "to 40
hours" means a goal counted in time. Only active goals with a target, an open
period and a measurable quantity are candidates.

- One goal fits: it is used.
- Several fit: "Which goal did you mean?", each a choice that carries the
  request on with the goal's id. No choice is filled in as the answer (O04,
  journey I).
- None fits: "No active goal with a target fits that.", with "Set a weekly
  study goal" and "See your goals". Nothing is guessed.

A target in another unit than the goal's ("50 minutes" for a goal counted in
mocks) is refused with "Say the new target in the goal's own unit."

### Why a figure went down, why a habit isn't done

**"Why did my goal progress decrease?"** Echo keeps no earlier figures, so it
says only what the records show:

1. a new period started within the last day (a weekly goal counts from the
   week's first day);
2. a correction or undo made through Echo took time out of the goal's period
   (from the receipts: "Polity & Governance on Wed 25 Nov went from 2 h to
   40 min, through Echo.");
3. otherwise: "Echo can't tell from your records why it went down.", saying
   that changes made outside Echo leave no history it can read.

**"Why hasn't my habit completed?"** The habit engine's own reading of today
(`evaluateDay`): what the habit counts and how much of it is recorded; a
habit ticked by hand "is ticked off by you, and isn't ticked today"; not due,
paused, not started. A habit read from My Health is explained only with the
permission to read health readings (O09).

### Corrections

**Path A, before Confirm.** The words under review are changed and read
again: "Actually, it was History" swaps the subject the student named; "I
meant 40 minutes" swaps the amount, hours for minutes included. The review
says "Nothing was saved yet." Nothing is saved, so this is NEXUS's follow-up
rewrite, and a correction of a save is never offered while words are still
under review (O05, journey E).

**Path B, after Confirm.** A correction of a save Echo made (the one just
confirmed, or "my last entry"), reviewed and confirmed again (O15–O17,
journey F):

| Correction | What changes | Refused when |
|---|---|---|
| the subject ("That was History, not Polity.") | Echo's own rows leave the subject and join the right one, on the same day | it is already that subject |
| the time ("I meant 40 minutes.") | Echo's one row gets the right time | the save added more than one row for the subject |
| the day ("I recorded the wrong date." asks "Which day was it?"; "It was yesterday.") | Echo's rows move to that day's subject | it is already that day; the day hasn't happened yet |
| a Focus repeat ("I already logged this session in Focus.") | Echo's rows are taken out; the Focus credit stays | Focus credited nothing to the subject that day |

Only Echo's own contribution moves, and only when Echo's save added to the
day (every row the day had before is still there). A save that set a total
("Actually, I studied 3 hours of Polity today") is not corrected by Echo:
"That save changed Polity & Governance's time on Wed 25 Nov from 2 h to 3 h
rather than adding to it. Edit the day in the Journal, or undo the save." A
day that
changed since the save is not moved either. The student's other entries that
day, and other subjects, are listed under "What remains unchanged". A
correction is one change per day and subject touched, never an extra entry to
compensate.

**The Focus question.** When Echo would add study to a subject and day that
Focus already credited, the review asks: "Was this 90-minute session
additional to your Focus session today, or the same session?" with
**Additional study** (kept) and **Already recorded** (left out). Confirm waits
for the answer.

### Safe Undo

The flow, every step of which is a check against the records as they are now
(O13, O14, journey G):

1. **Resolve** the save: from History, or "undo that" (the save just made),
   or "undo my last save" (the latest not undone).
2. **Scope**: the save's receipts (its batch) in this account's records.
3. **Original state**: each part is set back only if its record is as Echo
   left it (`asLeft`). A part changed since says so and stays.
4. **Current versions**: the inverse changes carry what they saw (`expected`).
5. **Preview**: Echo's review, with what stays and why.
6. **Confirm**, then the inverse changes through Echo's execution, and read
   back from the records.
7. **A new receipt** for the undo, which names the save it took back.

| Can be set back | Can't, and what Echo says |
|---|---|
| study time Echo saved on a day | a record Echo created: "Echo never deletes. Remove it where it lives if you don't want it." |
| a goal's target or deadline | a topic marked completed, a revision pass, a health reading, a diary entry: "Echo can't take this kind of change back. Edit it where it lives." |
| a Roadmap activity's date | anything changed since: "…has changed since Echo saved it, so setting it back would overwrite the newer entry." |
| a revision's due day | a value that had none before (a goal with no deadline) |

"Unsupported" and "failed" are never the same thing. When nothing in a save
can be set back, Echo answers (reading only): "Nothing in that save can be
set back by Echo now.", with each part and why. A save that was tried and
didn't go through is Echo's outcome "Nothing was saved", with the reason. An
undo is not undone, and a save already undone isn't offered again: record the
change again instead.

## The final phase: LUCID

LUCID adds no new measure. It adds a few ways to say the existing ones, and
it checks that each figure shown in more than one place comes from one
calculation.

### One calculation per figure (`tests/lucid.test.ts`, A01–A06)

| Figure | Shown in | Worked out by | Test |
|---|---|---|---|
| Due for revision | the recommendation, See my progress, the Learning Map, "Which topics are due for revision?" | `revisionWorkload` (topics still in the syllabus) | A01 |
| Studied this week | See my progress, "How much have I studied this week?" | the study answer itself (`progressAnswers` calls it) | A02 |
| Goals behind | See my progress, "Which goals are falling behind?", the briefing's count | the goals answer itself, on `goalProgress` (the Goals Engine) | A03 |
| Syllabus completed | See my progress, the Learning Map, "What have I actually completed?" | `learningSummary` | A04 |
| Your next step | the home, "What should I focus on next?" | `prioritize` | A05 |
| Whether a goal fits | the planner, Can I reach my goal? | the one workload rule (`capacity.ts`) | A06 |

### "Can I reach my goal?", answered first

`reachHeadline(workload, hypothetical)` gives one sentence from the
workload's status before any arithmetic: "You would be 4 h short with your
current time.", "You can reach it with this time, with 3 h to spare.",
"You've already reached it." When the time isn't known for every day: "Echo
doesn't know your time for every day yet. Try a time below to see whether it
fits." The full arithmetic (`workloadWords`) stays beside it, unchanged.

### Guided recording, as words

`recordSentence` turns a guided recording's answers into the sentence a
student would type: "Today I studied Economy for 45 minutes", "I completed
Parliament in Polity today", "I revised Fundamental Rights today".
`durationWords` says 60 minutes as "1 hour" and 90 as "90 minutes", as Echo's
reading takes them. `spokenName` drops a bracketed part ("Ethics (GS4)"
becomes "Ethics") unless another subject would then have the same name. The
sentence goes through `EchoController.interpret`, like typed words.

LU01 reads every sentence the panel can make on a new account (every subject
at six durations, today and yesterday, and every topic of the starting
syllabus); LU02 does the same on a lived-in account. Two things were found:

- "I completed Welfare Schemes in Social Justice today" also matched the
  Essay topic "Social". Fixed: when a subject and a topic are named equally
  well, the subject's whole name wins over a shorter topic name inside it
  (`entity-agent.ts`).
- "Editorials" (a Current Affairs topic) is also a word for current affairs
  reading, so "I completed Editorials in Current Affairs today" isn't read as
  that topic. The review asks rather than guesses. LU01 lists it, and so do
  the limitations in [FINAL-REPORT.md](FINAL-REPORT.md).

### More things Echo can do

Eight needs: Record something, Plan my preparation, Know what to revise,
Understand my progress, Reach a goal, Get back on track, Correct something,
Explore other things. Each has ways in without words (a guided view, a plan,
a question, a view) and words to try, which fill the composer and are never
sent by themselves. Each example says what sending it does: "answers only",
"shows a plan, saves nothing" or "you review it first". LU03: together they
reach every module Echo can save, except the Personal Diary (private, never
suggested), weekly and monthly reviews (written on their own page) and
personal words (learnt from a review).

### Echo beside the Dashboard, on identical records (D01–D03)

On the same records, the Dashboard (`lib/genesis`) and Echo agree on today's
hours and on every goal's figures (one Goals Engine), and both start a new
account with recording. They differ in three ways, each by its own design,
and this PR keeps both as they are:

- The Dashboard counts a revision item whose topic is no longer in the
  syllabus as due. Echo keeps it in the queue, leaves it out of "due", and
  says so under How Echo knows this.
- The first step has its own id on each: Home's `revision-due`, the Study
  Coach's `revision:overdue`, and Echo's own.
- The Dashboard's next steps include the Study Coach's rules (a neglected
  subject, pace, a journal gap, habits, sleep, mocks), which Echo's priority
  engine doesn't have.

Switching the Dashboard to Echo's priorities is part of retiring the Study
Coach ([06-coach-retirement.md](06-coach-retirement.md)), which waits for the
owner's approval.
