# Project NEXUS · 05 · Echo's intelligence

## What it is, and what it isn't

Echo reads what a student says against **their own records**, with
deterministic rules. It uses no language model, no network service and no paid
API. Each sentence Echo shows is a fixed sentence filled in from the records,
not generated text. Speech is recognised on the device, in English. Hindi and
Hinglish can be typed. Echo can be wrong about words it doesn't know, and when
it isn't sure, it asks rather than guessing.

A sentence goes one of three ways (see [01-ARCHITECTURE.md](01-ARCHITECTURE.md)):

1. a **question**, answered from the records, writing nothing;
2. a **follow-up**, read against what was said last and shown as the whole
   sentence it stands for;
3. anything else goes through Echo's **pipeline**, then the review, then one
   Confirm.

## The capability families

| Family | What the student can do | Examples (all in Discover) | Where it lives |
|---|---|---|---|
| CAPTURE | Record what was done: study, topics (a new topic too), revision, health readings, mocks, books, current affairs, mistakes, planned activities, diary entries (with the diary permission) | "Today I studied Polity for two hours", "I ran 4 km today", "I completed Fundamental Rights in Polity today" | The pipeline (`src/lib/echo`), then the store action that owns the record |
| CREATE | Set up goals, habits, topics, revision items, books, mocks, current-affairs notes | "I want to run 30 km this week", "Create a habit to revise every day", "Add a topic called Basic Structure Doctrine to Polity" | `modules/planning.ts`, `modules/syllabus.ts` and others |
| PLAN | Plan on the Roadmap, schedule revision, join the revision queue | "Create a weekly plan for this week", "Add Modern History revision to this week's Roadmap", "Reschedule my revision of Fundamental Rights for tomorrow" | Roadmap and revision modules |
| UNDERSTAND | Ask about their own progress | "How much have I studied this week?", "Which goals are falling behind?" | `answerQuestion` in `src/lib/nexus/awareness.ts` |
| FOCUS | Ask what to work on, and get a Focus session ready to start | "What should I study next? I have 45 minutes" | `recommendations`, then `src/lib/focus/preset.ts` |
| GUIDE | Be greeted with what the records say, offered the most useful next steps, shown what Echo can do, and shown what a save moved | the greeting, the suggestions, Discover, connected progress | `src/lib/nexus/suggestions.ts`, `src/components/echo` |

## Questions

A sentence is a question when it starts with a question word (how, what,
which, when, did, have, is, show, tell, list, kitna, kitne, kya, kaun…) or ends
with "?". Questions are answered before the pipeline runs, so nothing is
proposed and nothing is written (`answering never changes the records` in
`tests/nexus-awareness.test.ts`).

| Question | Answer from | Needs |
|---|---|---|
| How much have I studied today / this week / yesterday? | the journal's hours, by subject | — |
| How much Polity have I studied this week? | that subject's rows | — |
| What did I study yesterday? | yesterday's journal, with its topics and any first revision due today | — |
| How many topics have I completed this month? | journal completions | — |
| Which topics are due for revision? | the queue, overdue first | — |
| How many Polity topics have I revised this week? | pass history and journal sessions | — |
| Which goals are falling behind? | each goal's own progress and pace, with the amount a day that would reach it | — |
| How many mocks have I attempted? | Mock Tests, each score out of its own maximum | — |
| What should I focus on next? (optionally "I have 45 minutes") | the queue, this week's Roadmap, goals behind, a subject resting a week or more, the latest mock's weak area | — |
| How far have I run / walked, how long have I exercised / meditated this week? | My Health totals | health permission |
| How much water, sleep, screen time? | My Health averages of the days recorded | health permission |

**Periods:** today, yesterday, this week, last week, this month, last month,
"so far" / "in total", and the Hindi words aaj, kal, is hafte, pichle hafte and
is mahine. Weeks follow the student's week start.

**Without the health permission**, a health question is answered by asking for
the permission. Goals measured from My Health are left out of "Which goals are
falling behind?" until it's allowed.

**A question Echo can't answer** ("What is my probability of clearing
prelims?") gets a reply that says so and offers questions it can answer. It
never makes up a figure.

## Intentions are not records

"I want to run 30 km this week" is an aim. Before NEXUS it was recorded as a
30 km run. Now:

- An intention lead ("I want to", "I'd like to", "I plan to", "I'm planning
  to", …) **with an amount** proposes a goal, read the way the Goal Studio
  reads it (`recognizeIntent`).
- An intention **without an amount** records nothing, and says why: "That
  sounds like something you plan to do, so nothing is recorded as done. To aim
  for it, say “Set a goal to …” with an amount, or add it to your Roadmap."
- A request after the lead ("I want to log…", "I'd like to record…") is still
  a request, not an intention.
- An intention with a future day ("tomorrow", "next week") keeps Echo's
  earlier behaviour for future dates, so the benchmark corpus is unchanged.

## Corrections and amounts

- A turn word on its own before a comma ("Actually,", "Sorry,", "Okay,")
  joins the clause after it, instead of becoming a clause Echo doesn't
  understand.
- "Actually" with an amount, or "only" with a number, means the new total.
- "Another" or "more" adds. A bare amount when one is already recorded is
  asked about: "Add to what's there, or make it the total?" Both choices show
  the result, for example "Add 4 km to the 5.4 km already recorded (9.4 km)".

## Follow-ups

The last request is remembered for its account and session only, in memory,
for 10 minutes. Signing out, another account, or the time running out forgets
it (`what was said last belongs to its account and session` in
`tests/nexus-awareness.test.ts`). A follow-up is rewritten into a whole
sentence and shown in the review ("“Add another two kilometres” was read as
“I ran another 2 km today”"). It then goes through the same review and
Confirm as anything else.

| The brief's follow-up | What Echo does | Checked by |
|---|---|---|
| "Make it 40 hours instead." | While a goal is still being reviewed: the same words with 40 hours. After a saved study record: "Actually, I studied … for 40 hours today". After a saved goal: "Raise my … target to 40". | unit tests; the rewritten goal is proposed with target 40 by the real pipeline |
| "Change the deadline to Sunday." | While reviewing: the same goal "by Sunday". After a save: "Move the deadline of my … goal to Sunday". | unit test of the rewrite; both rewrites gave valid proposals when probed |
| "Add another two kilometres." | After a run: "I ran another 2 km today". | unit test; browser test (9.4 → 11.4 km on the sample account) |
| "Yes, that chapter." | **Not handled as words.** When Echo asks which record, the student picks one of the offered choices. Typing a reply isn't read as an answer. | — |
| "Schedule its revision tomorrow." | After a topic: "Reschedule my revision of Fundamental Rights for tomorrow". | unit test; the rewrite proposes `revision.item.reschedule`, valid |
| "Create a habit for that goal." | A daily amount worked out from the goal: 30 km over a week is "Create a habit to run 4.5 km every day". | unit test; proposes `habit.create`, valid. The habit is ticked off by hand (see the limits). |

With nothing to refer to, Echo says so instead of guessing: "There's nothing
recent to change. Say the whole thing, with what it's about." A whole sentence
is never treated as a follow-up.

## Memory and the greeting

The greeting has one line about the student's preparation, and only when the
records say something:

- "Yesterday you completed Fundamental Rights. Its first revision is due
  today." (a topic completed yesterday whose first revision is due today)
- "Yesterday you studied Modern History and Ethics (GS4) for 8.5 hours."

A brand-new account is greeted with "What would you like to accomplish
today?" and gets ways to begin, never invented history (`a brand-new account
gets ways to begin, never invented history`).

## Suggestions

Up to three, the most useful first, each with its reason from the records:

1. a topic completed yesterday whose first revision is due today;
2. continuing yesterday's main subject (a Focus session);
3. revision that is overdue or due today, starting with the topic that has
   waited longest;
4. this week's open planned activity, an overdue or due-today one first;
5. a goal behind its pace, with the amount a day that would reach it;
6. a subject not studied for a week or more that still has topics left;
7. the latest mock's first weak area, within 14 days;
8. "Record today's activities" when nothing is recorded today.

A suggestion's action only puts words in the composer, opens a page, or
prepares a Focus session the student starts. Nothing is saved from a
suggestion.

## Discover Echo

Nine categories, each with tested examples: daily activities, goals, habits,
health, topics and revision, planning, progress, focus, and library and other
records. The examples use the account's own subject, topic and book names.
`tests/nexus-discover.test.ts` runs every example. On a brand-new account each
one is proposed, confirmed and saved, in order. On a lived-in account each one
is understood: it is either saved as it is or asked about with one clear
question. An example that stopped working would fail the test suite before it
could be shown.

## Showing what a save moves

- **Before Confirm:** "Saving this would also move" lists every goal and habit
  the ticked changes would move. Each is measured by its own engine, on the
  records as they would be after the change. It is a preview, and says so.
- **After Confirm:** "Connected progress" lists what really moved. The
  engines run on the records as they were when Save was pressed and as they
  are now, and only real differences are shown. A downward correction is said
  plainly: "now 7 of 30 km after the correction".

## The signature orb

The orb's state is worked out from the controller each time it is drawn
(`signatureStateOf` in `echo-home.tsx`), never animated for show. On the home
it shows **idle**, **understanding** (while Echo reads the words) or
**unavailable**. The mapping also has listening, processing, clarification,
review, saving and verified. Those moments happen on the voice, review and
outcome screens, which keep their own indicators. With reduced motion,
nothing in the home animates (checked in the browser).

## Limits

- Speech is English only. Hindi and Hinglish are typed.
- The intention rules are English. An aim said in Hindi or Hinglish ("Mujhe
  is hafte 30 km daudna hai") isn't recognised as a goal.
- Follow-ups cover the patterns above. Other short replies, including
  "Yes, that chapter", aren't read as follow-ups.
- A habit Echo creates, including through "Create a habit for that goal", is
  ticked off by hand until it is connected to records on My Habits.
- Within one sentence, "…and add it to my revision queue" doesn't resolve
  "it". Said as its own sentence afterwards, it works.
- Weeks: answers follow the student's week start, while the Goals Engine's
  weekly goals run Monday to Sunday, as they did before NEXUS. On a profile
  whose week starts on another day, "this week" can mean different days in an
  answer and in a weekly goal.
- Questions about deep work, mistakes, current affairs, books and the diary
  aren't answered.
