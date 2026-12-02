# Daily Journal integration

The Daily Journal is the record of study time. Focus adds to it only when
the person confirms, through the journal's own rules.

## What a credit does

Example: the journal has Polity 180 minutes today; a 45-minute session is
confirmed. Result: Polity 225 minutes, the same journal entry (same id,
mood, reflection, other subjects), plus a marker.

1. **Plan** (`planCredit`): the record must be completed and not credited
   (neither its `credit` nor any journal marker says so), have a subject
   that exists (chosen at setup, or in the summary), and at least one whole
   minute. Its focus is split per day (DAYS below) into whole minutes, never
   more than measured. A day may not pass 24 hours; no day may be in the
   future. Sessions already credited that overlap it in time are listed.
2. **Show** the person each day: the subject's minutes before and after
   (`3 h 0 min → 3 h 45 min (+45 min)`), "New journal day" where there's no
   entry yet, a warning for an overlap (it needs a tick to go ahead), and
   "Already logged? Keep it out" for a session they wrote in by hand.
   Nothing infers a duplicate from equal durations.
3. **Confirm** (`creditFocusSession` in `lib/focus/actions.ts`): the account
   is re-read (other tabs first: the store reloads from storage), the plan is
   made again, and if any day's "before" differs from what was shown the
   credit is refused as `journal_changed` with the new totals, for the
   person to confirm again. Each day's entry is built from the existing one
   (`toDraft`, or a fresh day) with the minutes on the subject's first study
   row (or a new row), the topic named on that row if one was chosen, and
   the marker `{ id: "<session>@<date>", sessionId, subjectId, minutes, at }`
   in `focusCredits`; then `prepareJournalDraft` checks it like every save.
   All days are built and checked before any is written. They're saved with
   the store's `saveJournalEntry` (revision scheduling off: the timer
   finishes no topic), a new day is marked accomplished as any new journal
   day is, and the record's credit becomes `applied`, all inside one
   `batchAccountWrites`, so storage and sync get all of it or none of it.
4. **Report**: "In your journal on this device"; then, signed in, the push
   (`flush`) and a fresh read of the cloud row (`checkCredit`, below).

## Days and midnight

A session keeps the device's zone when it started. Focus stretches are split
at that zone's day boundaries (`splitByDay`, found by search, so 23- and
25-hour daylight-saving days and zones whose day doesn't start at 00:00
work). 23:30–00:30 with no breaks credits 30 minutes to each day; pauses
and breaks are left out of each day. Tested across midnight, month, year,
leap day, both DST changes and two zones (`tests/focus-engine.test.ts`).

## What Focus doesn't do

- It doesn't keep a second study total. Insights show timer-measured focus
  and journal study side by side and never add them.
- It doesn't mark topics finished, tick habits, update goals or complete
  Roadmap activities. Those read the journal (goals measured from the
  journal recalculate, connected study habits read the day's total, Subject
  Progress and the Performance Review read journal records) or need the
  person (see below).
- It doesn't subtract journal time when a Focus record is deleted.

## The Roadmap

A session can be linked to a current, unfinished Roadmap activity at setup.
At credit time the summary offers, separately and explicitly: "Link the day
to <activity>" (ticked: the day is added to the activity's journal days with
the Roadmap's `savePlanItem`) and "Also mark <activity> done" (unticked;
`setPlanItemStatus`). A missing activity changes nothing on the Roadmap and
doesn't stop the credit.

## Read-back

`checkCredit(record, cloudJournal)`: for each credited day, the day must hold
the marker with the same minutes, and the subject at least those minutes.

| Cloud day | Result |
| --- | --- |
| Marker and exactly the minutes the credit left | `verified` |
| Marker, and at least the credit's minutes but not exactly what it left (an edit since) | `verified`, with the day noted as changed |
| No marker, or fewer minutes than the session added | `conflicted`: shown, never re-applied |

Same number of days, same subject, different minutes is a conflict: counts
prove nothing (`tests/focus-integrity.test.ts` 20).
