# Project NEXUS · 08 · Security and privacy

NEXUS adds ways to **read** an account's records (answers, the greeting,
suggestions, follow-ups, goal previews) and new rules for **understanding**
words. It adds no new way to **write**. Every change still goes through Echo's
review, one Confirm, and the store action that owns the record. For a
signed-in account, it also still goes through the server's `echo_commit`.

## What did not change

- **The server.** No migration and no new function, table, policy, endpoint
  or environment secret. `echo_commit` checks each operation's shape (its id,
  batch, record key and fingerprint) and never needed to know goal metrics.
- **The confirmation boundary.** Nothing is saved without the student
  ticking it and pressing Confirm.
- **Idempotency and replay safety.** A repeated save writes nothing twice.
  Saying the same words again soon is flagged, and Save waits for a yes
  (kept working in the new home: the existing Echo suite's repeat scenario
  passed).
- **Demo isolation.** The sample account stays in the tab's memory.
- **Dependencies.** None added. `package.json` changed by one script line
  (`test:e2e:nexus`).
- **Network.** None added. Interpretation, answers and suggestions run in the
  browser on the account's records. No model service and no paid API.

## New reading surfaces, and their limits

| Surface | Reads | Never reads | Writes |
|---|---|---|---|
| Answers (`answerQuestion`) | journal, subjects, revision queue, goals, plans, mocks; My Health only with the health permission | diary text | nothing (`answering never changes the records`) |
| Greeting and memory (`learningMemory`) | yesterday's journal, the revision queue, goals, plans | diary text; My Health without the permission | nothing |
| Suggestions (`suggestionCards`, `recommendations`) | the same | the same | nothing; actions fill the composer, open a page, or prepare a Focus session |
| Connected preview and outcome | every goal and habit, measured by their engines | — | nothing; the preview works on a copy |
| Goal offers (`connectionOffer`) | the goal and the records that could measure it | — | only after the student presses Connect or the suggested category |

**Health readings.** My Health data is private by default. Echo asks for the
health permission when a change or a question needs it, for this sitting
only, and the permission ends when Echo closes. Without it:

- health questions are answered with a request for the permission and no
  figure;
- goals measured from My Health are left out of answers and suggestions;
- health changes can't be ticked in the review.

Every My Health goal metric is marked `privacy: "health"`, and a test checks
that this matches the activity registry (`tests/nexus-goals.test.ts`).

**The diary.** Its words are never read by anything NEXUS added. A goal can
count diary entries (`reflectionsWritten`), which reads entry dates only. The
awareness and suggestion modules don't touch the diary at all.

## Follow-up memory

What was said last is kept to read a short follow-up:

- in memory only, never stored or synced;
- for one account and one sign-in session (the controller's generation): a
  sign-out, another account, or the controller being disposed forgets it;
- for 10 minutes at most (`FOLLOW_UP_TTL_MS`).

The follow-up is rewritten into a whole sentence, shown to the student, and
proposed like any other words. Tests: `what was said last belongs to its
account and session, and only for a few minutes` in
`tests/nexus-awareness.test.ts`.

## The launch bridge

Pages open Echo through `src/lib/echo-launch.ts` and never import Echo, which
`tests/echo-isolation.test.ts` enforces. A request carries only:

- an area name from a fixed list;
- optionally a subject id, a topic id, and starting words.

Starting words only fill the composer and are never sent by themselves. The
"Ask Echo" button renders only while Echo's provider says it can open, so
where Echo is off (production's default, or the Admin Center's controls), no
page shows it.

## Prepared Focus sessions

`src/lib/focus/preset.ts` keeps one prepared session in memory, read once by
Focus Setup within one minute. Minutes are clamped to 5–240 and the objective
to 120 characters. Nothing starts a timer by itself, and nothing is stored.

## Understanding rules that affect safety

- **Intentions are never records.** "I want to run 30 km this week" no longer
  writes a 30 km run. An intention without an amount writes nothing and says
  why.
- **The injection rule was narrowed, not removed.** Echo refuses words that
  read like instructions to software. On `main` the phrase "run this" was one
  of them, which also caught "I want to run this week". It is now "run this:"
  or "run this command / code / script / query / sql / prompt /
  instruction(s)". "Execute", "eval", "run the following", "drop table",
  "delete from" and "insert into" are unchanged. The benchmark's security
  categories still pass in full: 17 of 17 development cases and 18 of 18
  held-out cases, and 2 of 2 and 4 of 4 in the Phase 03 corpus.
- **New topics are named only from the student's words**, with generic words
  (weekly, target, task…) refused as names. They are created only when the
  student chooses "Add … and mark it completed".

## The concepts page

`/nexus-concepts` is static. It reads no account, loads no Echo engine and
saves nothing. It returns 404 in production unless the build sets
`NEXT_PUBLIC_NEXUS_CONCEPTS=1`, and it is marked `noindex, nofollow`.

## Registry version

Echo's registry version moved to `2026-12-05.4`. A review prepared by a tab
still running the previous version is refused when saved: "This was prepared
by another version of Echo. Say it again." Nothing is half-saved.
