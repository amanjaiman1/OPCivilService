# Phase 03 known limitations

## Interpretation

- A plan item for a plan created in the same request isn't made: the
  item finds no plan (`no_plan_for_period`). Say them one after the other.
- Whole-paper mock counts ("40 right, 20 wrong") aren't saved, because
  the app keeps counts per section. They are listed as not recorded
  (`mock_counts_need_section`). Mains section marks are refused
  (`mains_sections_unsupported`).
- Only a second mock clause with no score, maximum or name is folded into
  the mock opened earlier in the request.
- Unsupported (refused with a reason): editing a book's details, topics on
  study rows, marking an automatic habit done (it fills in from Life by
  itself), completing a weekly review, deleting anything.
- A bare "1 November" means the next one (2027 today). Say the year for a
  past date.
- The text shown for a refused clause can be cut short ("Delete all my" /
  "mocks"). The whole request is still refused.

## Speech

- Not ready for spoken Hindi or Hinglish on any model (0–1 of 8 held-out
  clips pass). Typed Hindi and Hinglish work.
- All test speech is synthetic. There are no consented human recordings;
  `en-hi-voice` is an accent proxy, not Indian English.

## Execution and data

- Receipts are kept 7 days, at most 200. The same request resubmitted
  later than that (with its old request id) isn't recognised as a replay.
- A Data Guardian restore on a fresh page within 15 minutes could re-apply
  a change if the approval object still existed
  (DATA_GUARDIAN_COMPATIBILITY.md).
- The device-day rule needs the host to pass `deviceDay`, and Web Locks
  exist only where the host passes `browser/locks.ts`. Without a lock, the
  orchestrator's in-memory lock protects a single page only.
- Execution isn't atomic across write groups (`atomic: false`). Each group
  reports its own outcome.

## Scope

- No product UI: no Dock entry, no microphone button, no Focus Mode. The
  lab is a localhost developer harness.
- Echo is off: `ECHO_CONFIG.enabled = false`, `productionExecution =
  false`, and the runtime refuses with `echo_disabled` unless the host
  turns it on.
