# Project NEXUS · 06 · The learning lifecycle

A topic's life in DoOrDie: it is started, completed, revised on a spaced
schedule, sometimes revised early, sometimes not recalled, and counted in the
goals and habits that read it. This page sets out what Echo does at each
step on this branch, and the test that checks it. All the tests are in
`tests/nexus-learning.test.ts` unless another file is named. They run Echo's
real pipeline and the real store on a synthetic account.

## Completing a topic

| Situation | What Echo does | Test |
|---|---|---|
| A topic already in the syllabus | Completed through the journal's own save. The syllabus is credited, its first revision goes on the queue, and it counts once in goals and habits. | `an existing topic: completed through the journal save, credited, queued for revision, counted once` |
| A topic **not yet in the syllabus**, under a subject Echo knows ("I completed the Montagu-Chelmsford Reforms under Modern History") | Offers "Add “Montagu-Chelmsford Reforms” to Modern History and mark it completed" beside any close matches. Chosen, the topic is created and completed **in the same save**, so there is never a topic without its completion or the other way round. | `a new topic under an existing subject: offered, then added and completed in the one save` |
| A new topic completed on a past day ("Yesterday I completed…") | Goes on that day. Its first revision isn't due before then. | `a new topic on a past day goes on that day; its first revision isn't due before then` |
| Two topics close to what was said | Asks which, and still offers the new one. | `two topics close to what was said: Echo asks which, and offers a new one too` |
| A generic word where a name should be ("completed my weekly History objective") | Never offered as a new topic. Words like weekly, target, task and work are not topic names (`GENERIC_WORDS` in `mapping-agent.ts`). The sentence completes the Roadmap objective, as before. | the mandatory sentence in `tests/echo-execution.test.ts` and `tests/echo-language.test.ts` |

Duplicates can't arise. A completion has a fixed id per topic per day
(`tc_<topicId>`), and the new topic is created by the journal's save with its
id (`customTopicId`). Saying the same thing again is shown as already
recorded.

## Revising

| Situation | What Echo does | Test |
|---|---|---|
| A topic due today | A revision pass, linked to its queue item. The journal's save moves the schedule, as for any revision session. (Unchanged from `main`.) | `revisions: due items are linked, others asked about or recorded freehand` in `tests/echo-pipeline.test.ts` |
| A topic revised **before its day** | Asks how it counts: "An extra revision: keep its schedule (next due Tue 01 Dec 2026)" or "Its revision, done early: move its schedule on from Wed 25 Nov 2026". Either way it is one pass. | `revised before its day: an extra revision keeps the schedule; the revision done early moves it` |
| A revision that **didn't come back** ("…but couldn't recall it properly") | Still a pass, but the topic goes back to the first rung of the ladder. | `a revision that didn't come back puts the topic back on the first rung` |
| A topic revised **off the queue** | A valid revision session with a "not on your revision queue" note. Saying "Add Parliament to my revision queue" afterwards starts the queue item from that day's pass: one pass, not two. | `a topic revised off the queue can join it, starting from that revision: one pass, not two` |

## Counting it

The revision goal metric was reworked (see finding 4 in
[00-AUDIT.md](00-AUDIT.md)). Tests in `tests/nexus-goals.test.ts`:

- **Topics revised** (`revisionPasses`) counts different topics revised in the
  period, read from every day each topic was revised: the queue items' pass
  history plus the journal's revision sessions. Last week keeps its count after
  a topic is revised again this week. (`topics revised read every day each
  topic was revised, so last week keeps its count`)
- The same revision marked in the Revision Tracker and in the journal on the
  same day is **one pass**. Another day is another pass. (`one revision marked
  in the tracker and in the journal is one pass; another day is another pass`)
- **Revision passes** (`revisionPassesTotal`) counts every pass.
- **Topics finished in one subject** (`subjectTopicsCompleted`) and **topics
  revised in one subject** (`subjectRevisions`) count each topic once.
  (`topics finished in one subject count each topic once`)

## Remembering it

The greeting remembers yesterday's learning, from the records only:
"Yesterday you completed Parliament. Its first revision is due today." The top
suggestion is then "Revise Parliament", and its action fills the composer with
"I revised Parliament today" for the student to send when it's done. Test:
`memory: yesterday's completed topic and its first revision today; nothing
made up without records` in `tests/nexus-awareness.test.ts`.

## Limits

- Within one sentence, "I revised Parliament and add it to my revision queue"
  doesn't resolve "it". As two sentences it works.
- A planned Roadmap activity can't name a topic, so finishing a topic
  completes no activity.
- A recurring mistake doesn't suggest a revision.
- Spoken revision time ("revised Parliament for 30 minutes") is saved as
  study time on the subject, beside the session. It isn't saved as the
  session's minutes, so a revision-minutes habit doesn't move from it.
