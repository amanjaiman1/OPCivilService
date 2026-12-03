# Project RHYTHM: UX audit of My Habits (before)

The page as it was before RHYTHM (its code identical to main's), audited in a local production build against the mock Supabase, in the interactive demo (four sample habits over 100 days) and in throwaway synthetic accounts. Screenshots and figures: `docs/rhythm/evidence/before/` (29 shots, computer 1440×900 and phone 390×844) and `before/measurements.json`, captured by `scripts/rhythm/baseline.mjs`.

## What the page asked of a student

| State (computer) | Fields | Choices | Buttons | Height | Percentages shown |
| --- | --- | --- | --- | --- | --- |
| Populated page (demo) | 0 | 2 | 22 | 1967 px | 18 |
| Build a habit, recognised sentence (dialog) | 3 | 5 | 5 | 1013 px | 1 |
| Build a habit, More options open (dialog) | 6 | 23 | 7 | 1457 px | 0 |
| A habit in full (dialog) | 0 | 31 | 12 | 1029 px | 2 |
| Three habits, after one check-in | 0 | 1 | 16 | 1488 px | 6 |
| Empty account | 0 | 0 | 7 | 802 px | 0 |

On a phone the populated page was 2971 px tall, and the consistency table scrolled sideways inside the page at 390 px (`fit: false` on every phone state where the table was on the page).

## Findings

1. **Statistics before action.** Below today's list sat four tiles (active habits, done today, best streak, last 30 days), then every habit's card with three figures, then a consistency table with three more rates per habit: 18 percentages on the demo's first page.
2. **A ring of percentages.** Today's ring showed "25% today", a rounded share, not the count of habits done out of due.
3. **Detail in a dialog.** A habit's calendar, corrections, pause, archive and delete lived in a modal over the list. PR #100 fixed a dialog that faded out but stayed over the page and took every click; the structure kept that risk for habits too.
4. **Missed days in alarm colours.** The calendar painted missed days in the danger colour; rest days and paused days were tinted squares that could read like misses. Colour was the only signal on the five-week grids.
5. **Same words, two places.** "Checked off by you" (what counts) and "You check it off" (how) sat on the same card for a manual habit.
6. **The table on a phone.** The consistency table needed a sideways scroll at 390 px.
7. **Recomputing everything.** Each check-in worked out every habit's history again three to four times (today's list, the 30-day summary, the best streak, the consistency table). On a 20-habit, two-year account that's about 108 ms of computation per check-in (`evidence/perf.json`).
8. **No word for a fresh start.** After a missed day the page showed the miss and the broken streak, with nothing about carrying on.

## What already worked and was kept

- The Habit Engine (`lib/habit-engine.ts`): sources, schedules, corrections, `countFrom`, week start, streaks, consistency and pauses.
- The INTENT Engine's habit form: one sentence, one question when needed ("how often?"), templates, hand-set fields kept, the hybrid "Let me also mark it done myself", and a preview run on real records.
- Only habits you check off had a check button; automatic ones pointed to their source.
- Corrections stored on the habit, always winning, and clearable.

## Not audited

- Reminders and notifications in a browser (they read the engine, which is unchanged).
- Feature access per account: the local mock serves one all-access provider.
