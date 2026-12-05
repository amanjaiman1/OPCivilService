# Echo Continuity · 04 · Privacy and sync

What Phase 03 (Project ONE ECHO) keeps, where, for how long, and what it
never keeps. Echo still adds no store, no collection and no server table.
The one thing that grew is what each of Echo's existing receipts records, so
that a save can be shown, corrected or set back.

## What is kept

| What | Where | For how long | Who can read it |
|---|---|---|---|
| **Receipts**, one per change Echo saved | `profile.echo.receipts`, in the account's own records | 7 days, and at most 200 (`ECHO_RECEIPT_DAYS`, `ECHO_RECEIPT_LIMIT` in `src/lib/echo-account.ts`); older ones are let go on the next save | the account, like any of its records |
| **The server's receipts** (unchanged since PROJECT ECHO) | `public.echo_receipts`: operation id, batch id, record key, fingerprint, typed or voice, state version, time | 7 days (`echo_commit` deletes older rows) | the account only (row-level security, select own) |
| **The conversation** (what "make it 40 hours" or "undo that" refers to) | the controller's memory (`EchoController.conversation`), in this tab | 10 minutes, and only while the account, the session, the day and the health permission are the same | nothing else: it is never saved or synced |
| **The last request** (NEXUS's follow-up turn, unchanged) | the controller's memory | 10 minutes, same account and session | nothing else |

The demo and Discover's sample keep their receipts in the tab's copy of the
sample records. Nothing of theirs leaves the tab.

### A receipt's fields

| Field | Since | Holds |
|---|---|---|
| `id` | ECHO | the change's idempotency key: a retry is recognised and never saved twice |
| `at` | ECHO | when it was saved |
| `r`, `f` | ECHO | the record's key (`journal:2026-11-25`) and its fingerprint after the save |
| `b` | ONE ECHO | the save (Echo's batch) it was part of: one Confirm is one entry in History |
| `a` | ONE ECHO | the action it ran (`journal.day.apply`, `goal.update`) |
| `c` | ONE ECHO | what it changed, as values (below) |
| `u` | ONE ECHO | on an undo, the save it took back |

`c` keeps only what Echo can set back through its own actions, and names the
rest:

| Kind | Kept |
|---|---|
| `study` | the day, the subject's id, and that subject's study rows before and after (hours, and the topic names the journal holds on the row) |
| `goal` | the goal's id, `target` or `deadline`, and the value before and after |
| `item` | a Roadmap activity's plan and item ids, title, status, and its date before and after |
| `revision` | the revision item's id, its topic, and the due day before and after |
| `created` | which action created a record, and the record's title (a goal's, a book's) |
| `other` | the field, and the record's label when it has one |

## What is never kept

- **The words said or typed.** Not in a receipt, not in the conversation.
  The conversation holds ids and a what-if's inputs (a target, minutes a
  day, a missed day). `tests/one-echo-actions.test.ts` (O12, O18) and
  `tests/one-echo-words.test.ts` (O11) check this.
- **Anything from the Personal Diary.** A diary entry saved through Echo is
  kept as "Added a diary entry" with no title, length or text.
- **Health readings.** A My Health change is kept as "A change to My Health":
  not the value, and not which reading it was (running, sleep, water). O18
  checks both.
- **A whole copy of a record.** Undo never restores a snapshot; it sets back
  the fields Echo changed, from the values the receipt kept, and only while
  the record is still as Echo left it.

## Sync

Receipts are part of the account's profile, so they travel with the account's
records through the existing sync: saved on this device, sent with the next
sync, and read on another device after it syncs. A signed-in account's Echo
save goes through `echo_commit()`, which writes the snapshot and the server's
receipts in one transaction. `echo_commit` already allowed `profile.echo` to
change with an Echo save and nothing else in the profile; Phase 03 needed no
server change. A correction or an undo is an ordinary Echo save: the same
version check, the same out-of-scope check, the same receipts.

What another device does is respected:

- History reads the receipts and the records as they are now. A part that
  changed since (more study on the same day, the goal edited) shows "changed
  since Echo saved it" and offers no Undo.
- A correction or an undo is proposed from the record as it is now, and
  carries what it saw (`expected` rows or values). If the record moves
  before Confirm, Echo's precondition refuses the save
  (`stale_precondition`), the device catches up, and the change is proposed
  again on the newer records, where it is left out (`changed_since_plan`):
  "This changed after the undo was prepared, so it's left out: nothing is
  set back over the newer change." Tested on two signed-in devices (journey
  J in `tests/e2e/one-echo-accounts.e2e.mjs`) and in Node (O14, O10).

## Account and permission scoping

- Every receipt is in the account's own records; History reads only the
  signed-in account's.
- The conversation is made for one account and one session (Echo's
  generation). Signing out, another account, a new session, a new day, the
  health permission changing, or ten minutes, and it is gone: a short
  follow-up is then read as a request of its own, or Echo asks (O03).
- A habit counted from My Health is explained ("Why hasn't my habit
  completed?") only with the permission to read health readings, and without
  it is not even chosen as the one to explain (O09).
- Echo's conversation reads the same `ContextSnapshot` as the briefing, so a
  closed feature's records and the diary are not in it at all.

## The final phase: LUCID

LUCID keeps nothing new and sends nothing new.

- No new stored or synced key: `SNAPSHOT_KEYS` are as they were at `9c97bb6`
  (`tests/lucid.test.ts`, DG03), and backups hold what they held.
- The view on screen, the view it was opened from, a guided recording's
  answers so far, and the time and estimates given to the planner are kept in
  memory for the account's session, as Phase 02's planning inputs are. None
  of them is saved or synced.
- The new views use no network call and no browser storage: none of `fetch`,
  `localStorage`, `sessionStorage`, IndexedDB or cookies appears in them.
- Guided recording prepares a sentence and hands it to
  `EchoController.proposeWords`, which reads it as typed words, so the same
  permissions apply in the review. "Record health" offers words to try (they
  go into the composer); reading or writing health readings still needs
  Echo's health permission, asked in the review.
- More things Echo can do never suggests the Personal Diary (LU03).
- See my progress uses the answers' own functions with the sitting's health
  permission: goals measured from My Health are left out without it, and the
  view says so.
- Data Guardian: the tests use synthetic accounts only (the `echo-synthetic:`
  prefix). Data Guardian refuses a synthetic backup for production recovery
  (DG01). A backup written and restored gives the same briefing, learning
  totals, progress answers, Echo's History and plan (DG02).
