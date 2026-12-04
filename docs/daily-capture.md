# Daily Capture: Your day

Since Project ONE, Daily Capture opens as **Your day**: one workspace for the
day's journal, Life readings, goal updates and habit check-ins, with Project
Echo at its centre where Echo is offered. The full design and its evidence are
in [`docs/project-one/`](project-one/README.md).

**Daily Journal** (`/journal`) is still the browsing experience: entries,
topics and analysis, and a saved day to edit. The wheel's top sector, **My
day**, opens it.

## Opening it

- The dock's **Crown** opens Your day in one press. Its nameplate says what
  the press finds: **Add entry** (nothing in today's journal yet), **Update
  today** (today's journal has an entry) or **Continue entry** (an unfinished
  entry is kept in this tab; the press opens that day with it restored).
- The command wheel's centre, **Add entry**, opens it too, and **Alt+N** opens
  it from anywhere. The shortcut leaves text fields and other dialogs alone.
- The wheel's **Echo** opens Your day with Echo in front, where Echo is
  offered.
- Contextual actions can open a category directly (`CaptureSectionButton`).

Explicit links such as `/journal?new=1` and
`/journal?date=2026-11-18&section=life` still work (`lib/capture-routing.ts`).
Closing clears the entry parameters and keeps unrelated journal views and
anchors. Reloading an active entry link restores the draft. The address of the
page underneath stays the same when Your day opens from the dock. Browser Back
closes the workspace before leaving that page. Closing returns focus to
whatever opened it.

## The overview

Your day opens on one question, "What did you do today?" ("on Wednesday" for
an earlier day), then:

1. **Echo** ("Tell Echo about your day."), with **Speak** and **Type** where
   the account may use them. Speak is shown only where voice is on for the
   account (the build's English model and the account's control); Type where
   typing is. Nothing of Echo loads until one is pressed, and neither starts
   the microphone or a download: Speak opens Echo's own voice set-up, which
   asks first.
2. **Prefer to enter it yourself?** ("Enter it yourself" where Echo isn't
   offered): the four categories, Daily Journal, Life, Goals and Habits, each
   with one line on where it stands, from the records and the open draft
   ("4h 30m recorded", "3 readings recorded", "2 updates", "3 of 5 checked
   in"). None has to be filled. Life, Goals and Habits appear only for an
   account with that feature.
3. **Quick log**: a few one-tap additions to the open entry (+30 min of the
   subject studied last, +250 ml water, sleep, mood, a habit checked off by
   hand), each with Undo. Only what the account uses and the records can
   hold is offered. A second press of the same button within half a second
   counts once.

The day is a compact chip in the header ("Today · 4 Dec"); pressing it opens
the week strip and the date field. Keys 1 to 4 open the categories while focus
is in Your day and not in a field; Ctrl/⌘ + S finishes straight away.

## The categories

Each category is the page's own form, unchanged in what it saves:

| Category | What it edits | Saved through |
|---|---|---|
| Daily Journal | Journal entry, revision sessions and weekly targets | `saveJournalEntry` or `completeWeeklyTargets` |
| Life | Tracked readings with optional notes and file links | `upsertLifeEntry` / `deleteLifeEntry` |
| Goals | Readings, milestones, status, notes and optional journal links | Existing goal actions |
| Habits | Manual check-ins and connected habit evidence | `toggleHabit` and the Habit Engine |

A category opens with one tab bar for all four ("Journal" on a phone, "Daily
Journal" to a screen reader), kept across them, so the arrow keys move focus
to the tab they select. Categories stay mounted once opened, so moving between
them keeps every edit and every open card. Blank Life readings stay
unrecorded and a typed zero is a value; **Choose fields** changes which
measurements appear.

## Review & finish

**Review & finish** lists, before anything is saved, what finishing will do,
grouped where it's written and measured against what is saved now
("Polity & Governance: 2h · was 1h"), with an Edit link per group. Apart from
that it lists what follows on its own (connected habits, Subject Progress),
what Echo already saved (never saved again) and what's already recorded for
the day. A problem a section would stop at (a day over 24 hours, a reading out
of range) is shown in its group. **Finish my entry** waits only for the
choices Echo's saves may have raised (below).

## The end

The end says what really happened:

- **Your day is recorded.** with where it is: "Saved and synced to your
  account.", "Saved on this device. It's on its way to your account and syncs
  by itself." or "Saved on this device." Synced is said only once the
  account's flush has confirmed it.
- **Part of your day is recorded.** or **Your day isn't saved yet.** when a
  section failed: each failed section keeps its edits, says why, and **Open …
  and try again** takes the student to it, so finishing again saves only it.
- What moved because of it (a day accomplished, goals, habits).

Then **Done**, **View my day** (the day's page in the journal) or **Continue
editing**. The Crown closes its ring once Your day has closed and says
**Update today**.

## Echo inside Your day

Echo's stages (Tell, Review, Done) are shown inside Your day on the account's
one Echo runtime: one dialog, one focus trap, one Escape
(`components/echo/echo-embedded.tsx`). Saving is Echo's own reviewed,
server-authorised save (`echo_commit` for an account). Your day only reads
what Echo saved, afterwards, to keep its open draft in step
(`lib/project-one/reconcile.ts`):

- The record must now be exactly the record the draft started from with
  Echo's changes (replayed with Echo's own pure apply functions). If something
  else changed it too (another device), the draft is left as it was and
  finishing asks before replacing it.
- Fields the student hasn't touched take the record's new value.
- Where the two simply add up (a topic or revision Echo added, words appended,
  or study Echo was told to add: "another hour"), Echo's change goes on top of
  the student's. The review says so: "Polity & Governance: 2h you entered + 1h
  from Echo = 3h".
- Where they can't both be right (Echo saved three hours after the student
  typed two, without saying "more"), the draft keeps the student's value and a
  question asks which is right: "Both: 5h in total", "Echo's: 3h", "Mine: 2h".
  Finishing waits for the answer. Questions are kept with the draft.
- Goals, habits and weekly targets are drafts of wanted states, so a change
  Echo made there is never applied twice; only a draft that now contradicts it
  is asked about.

Echo reads the day from the words, and a sentence without one means today. In
Your day on another day, Echo's changes for other days wait: **Use <day>**
puts the day first in the words ("On 2 December 2026, …") and reads them
again; **Keep <days>** confirms the days Echo found, for this review only
(`lib/project-one/echo-gate.ts`).

## Weekly targets

The Daily Journal groups the unarchived weekly plans whose saved dates cover
the selected day. Dated work for that day appears first, followed by overdue
work, undated weekly work and upcoming milestones within the plan. Overlapping
weeks keep their own headings. Deferred and carried originals are excluded. A
matching topic can highlight an objective. Checking it is what requests
completion.

Planning selections are kept with the day's draft and restored after a reload.
Saving writes the desired state to each original Roadmap item. A status or
target changed on another device may require reselecting that item. A change
already applied elsewhere is safe to retry. If a journal is saved at the same
time, the link and completion are saved together. A planning-only save uses an
existing entry when available and can otherwise finish without creating a
journal entry. The completion day comes from the date selected in Your day.

## No new data

Your day stores nothing of its own. The forms are the same components the
entry dialog and the Life Dashboard dialog use
(`components/journal/journal-editor.tsx`, `LifeFields` in
`components/life/life-form.tsx`), and saving goes through the store, so the
account-scoped persistence and the versioned `save_chronicle_state` sync are
untouched. No migration, no new table, no new environment variable.

## Saving

`saveAll` in `components/capture/capture-workspace.tsx` applies only the
categories with changes, in this order: journal entry, life entry (it mirrors
bedtime and wake-up onto the journal), goals, check-ins. Each succeeds or
fails on its own; failed ones keep their edits and say why. It then waits for
the cloud (`flush`), and the header and the end say whether the changes are
synced, still on their way, or kept on this device while offline. If both
local storage and sync fail, Your day stays open and allows the account
snapshot to be retried.

- If the day's entry or readings changed on another device, a tab or by Echo
  after editing began, in a way that couldn't be combined, saving asks before
  replacing them.
- Retries can't double-apply anything: goal and habit drafts hold wanted states
  and are measured against the records at save time (`lib/daily-capture.ts`),
  goal readings are one per day, and a saved goal's draft (with its note) is
  cleared.
- Connected habits are never written to. The Habit Engine derives them from
  the saved journal, life and revision records, with one event per source
  record, so a journal entry can't complete a habit twice.

Goal readings, milestones and notes recorded for an earlier day carry that
day's date. A reading for an earlier day joins the history without moving the
goal's current figure, which is always its latest reading.

## Drafts

Unsaved edits are kept in this browser tab's sessionStorage, per account and
day (`upsc-capture-draft:<account id>:<date>`), so a reload, another page,
another day or an app update doesn't lose them. Switching days keeps each
day's edits under its own key, and the overview lists other days still
waiting. Closing with unsaved edits asks once ("Close without saving?") and
keeps them as a draft; the dock then says **Continue entry** until they're
finished or discarded. Reloading the tab with unsaved edits asks first, except
for an app update that has already kept them (`lib/app-update.ts`).
