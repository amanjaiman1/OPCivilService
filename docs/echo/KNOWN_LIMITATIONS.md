# Project Echo — Known Limitations (Phase 01)

## Scope

- **Internal only.** No student can use Echo: nothing in the app imports it,
  and it executes only against synthetic accounts.
- **No speech.** Phase 01 has no recogniser. Input is text; the
  `LanguageInterpreter` contract and `InputSource` shape are ready for a
  local one, but none is built or bundled.
- **27 of 124 registered fields** are interpreted. Mocks, mistakes, current
  affairs, reviews, the knowledge graph, plan editing, goal and habit
  settings, free-text reflections and files are recognised and refused with a
  reason ([FIELD_COVERAGE_MATRIX.md](FIELD_COVERAGE_MATRIX.md)).
- **No deletions** and no row merging. "Make my Polity two hours" over two
  Polity rows on one day is refused (`multiple_rows_for_subject`) rather than
  removing a row.

## Interpretation

- **Bounded vocabulary.** The rules know the words in
  `language/lexicon.ts`: English, romanised Hindi and the Devanagari
  spellings listed there. Anything else is left uninterpreted. Hindi verb
  coverage is partial: "lagayi" isn't known as past tense, so "kal" stays
  ambiguous in "maine kal 4 km daud lagayi".
- **One intent per clause.** "Completed Federalism and my weekly polity
  objective" proposes the objective, not the topic.
- **Short words can match names.** A two-letter word can match a record by
  the words of its name: "up" in "bump … up by 30 minutes" matches the habit
  "Wake up early". Only token-tier matches are affected; exact names and
  aliases aren't.
- **Fuzzy matches** need the same first letter and an edit distance of 1
  (5–8 letters) or 2 (9 or more); words under 5 letters are never fuzzy
  matched. Every fuzzy match needs a confirmation.
- **Units Echo won't convert:** miles, pounds, glasses and bottles are
  refused (`unsupported_unit`). A number without a unit for distance, volume,
  weight or time is asked about (`ambiguous_unit`).
- **Dates never guessed:** 1/12/2026 (day-month or month-day), a bare
  weekday said on that weekday, "kal" and "parso" without a tense, and "last
  week" are asked about. "Last Monday" is the most recent Monday before
  today, not the Monday of the previous week.
- **Clock times without AM/PM** follow the Life Dashboard's rule
  (`parseClock`): a bedtime of "11" is 23:00 and "1" is 01:00; a wake-up of
  "7" is 07:00.
- **Amounts the store can't hold exactly are refused**, not rounded: deep
  work is kept in hours to two decimals, so 50 minutes (0.8333 h) is
  `value_not_representable`; exercise, meditation and screen time are whole
  minutes.
- **Corrections move all of a subject's rows** on the day ("change my History
  entry to Polity"), and are refused if the day already holds the target
  subject (`correction_conflict`).
- **Free-text topics aren't created.** A completed topic or a revision must
  name a syllabus topic or a revision queue item.

## Execution and verification

- **The ledger and personal aliases are in memory.** A new orchestrator
  forgets which idempotency keys it applied. The store's own state still
  stops most repeats (already-recorded detection, deterministic diary ids,
  fingerprints), but an explicit "add" replayed with a new request id into a
  fresh orchestrator would add again.
- **Not atomic across records.** A journal day and a Life Dashboard day are
  separate writes. Each reports its own outcome; a retry applies only what
  didn't apply.
- **`content_verified` needs a cloud.** Without `flush` and `readRemote` on
  the target, a correct write stays `applied_locally`.
- **The device clock in some store actions.** `completeWeeklyTargets`
  refuses a date after the device's today, the revision queue dates a first
  revision from the device's today, and `updateBookProgress` stamps the
  device's date when a book is finished. Echo measures dates in the request's
  zone. When the two disagree about the date (near midnight, across zones),
  these actions can differ from the proposal; the weekly target write then
  fails with `writer_error` rather than writing a wrong day.
- **A night's time zone.** Echo stamps a night it sets with the request's
  zone; the Life Dashboard form stamps the device's. On a phone they are the
  same.
- **A new journal day gets the journal's defaults:** mood, energy, motivation
  and focus 3, as the composer creates it.

## Benchmarks

- The corpus is 204 typed cases on one synthetic account. First-run
  held-out accuracy was 93.1% (batch 1) and 82.6% (batch 2). Three held-out
  cases still fail and are listed in
  [INTELLIGENCE_BENCHMARKS.md](INTELLIGENCE_BENCHMARKS.md).
- Entity scores rank candidates; they are not calibrated probabilities.

## Since Phase 02

The three held-out failures listed for Phase 01 are fixed
([PHASE_02_TEST_RESULTS.md](PHASE_02_TEST_RESULTS.md)). Speech has its own
list: [PHASE_02_KNOWN_LIMITATIONS.md](PHASE_02_KNOWN_LIMITATIONS.md).
