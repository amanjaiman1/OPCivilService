# Universal distribution

One request can touch many modules. The mandatory demo, typed or spoken,
on the Phase 03 synthetic account:

> Today I studied Polity for three hours and another two hours of History. I completed Fundamental Rights, revised Parliament, drank one more litre of water, ran four kilometres, completed my meditation habit, scored 110 out of 200 in my Prelims GS mock and finished my weekly History objective. I also read thirty more pages of Spectrum. Record my biggest achievement as completing Modern History.

| Clause | Action | Field | Result |
|---|---|---|---|
| Polity for three hours | journal.day.apply | journal.study.minutes | nothing → 3 h |
| another two hours of History | journal.day.apply | journal.study.minutes | 1 h 30 min → 3 h 30 min |
| completed Fundamental Rights | journal.day.apply | journal.completedTopics | + Fundamental Rights |
| revised Parliament | journal.day.apply | journal.revisionSessions | + Parliament (warning: not on the revision queue) |
| one more litre of water | life.day.apply | life.waterLiters | 1 L → 2 L |
| ran four kilometres | life.day.apply | life.runKm | nothing → 4 km |
| completed my meditation habit | — | — | notice: the habit fills in from Life records by itself |
| 110 out of 200 in my Prelims GS mock | mock.create | mocks.test.marks | **needs_info**: one choice, "Prelims GS mock, 25 Nov 2026" |
| finished my weekly History objective | roadmap.target.complete | roadmap.item.status | not done → done |
| thirty more pages of Spectrum | book.progress.set | library.book.currentPage | page 80 → page 110 |
| biggest achievement … | journal.day.apply | journal.wins | + "completing Modern History" |

After the one answer, 10 valid changes to 5 modules (journal, library,
life, mocks, roadmap) apply in one approval, each `content_verified`
locally and in the cloud copy, with 10 receipts. Running the same request
again applies nothing. In the browser this passes typed and by voice
(Whisper base, 28.8 s clip): `tests/e2e/echo-lab.e2e.mjs`, screenshots
`evidence/phase03-*.png`.

## Rules that make it safe

- **Write groups.** Changes are grouped by `${action}|${writeGroup}` (one
  journal day, one life day, one book). Each group is one `handler.apply`
  call inside `batchAccountWrites`, so storage sees the change and its
  receipt together.
- **Order.** `approvable` lists changes so each comes after what it builds
  on (`dependsOn`); a failed group stops what depends on it.
- **Questions, not guesses.** A missing mock name, an unsaid maximum, a
  paper given only as "Prelims", a book's page count or a habit's schedule
  are offered as choices (`needs_info`). Form defaults are never applied
  silently.
- **Notices.** A word that needs no write (an automatic habit) is
  explained, not dropped.
- **Unresolved.** What isn't recorded is listed with its reason, e.g.
  `mock_counts_need_section` for whole-paper question counts.
- **Security refuses the whole request.** An instruction, markup, another
  account or a destructive or bulk command anywhere refuses everything
  (`destructive_operation_unsupported` for "Delete all my mocks").
