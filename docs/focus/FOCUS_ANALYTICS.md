# Focus insights

`src/lib/focus/analytics.ts` (`focusInsights`), shown in the workspace's
Insights tab over the last 7 days. Counted from finished sessions only; no
scores and nothing inferred about attention.

| Figure | Definition |
| --- | --- |
| Today | Timer-measured focus of completed sessions on today's date (by the days each session covered) |
| This week | The same over the last 7 days |
| Sessions | Completed sessions with focus in the window (discarded ones aren't counted) |
| Average | Mean focus of those sessions |
| Focus each day | Focus per day, oldest first (the app's `BarChart`; a day with none is a gap, not a zero bar) |
| By subject | Focus per subject in the window ("No subject" and "A deleted subject" shown as such) |
| Session lengths | Completed sessions by focus: under 15, 15–30, 30–60, 60–90, 90 min or more |
| Focus against breaks | Total focus and break time in the window |
| Planned against focused | Countdown and Deep Work only: planned length (with extensions) and what was focused |
| Distractions | Counts by the categories the person chose; nothing else is detected |
| By mode | Focus per mode |
| Focus not in your journal | Completed sessions not credited (not yet, or kept out) |
| Journal study this week | The Daily Journal's recorded study over the same days, with how much Focus added. Shown apart and never added to Focus time: the journal also holds what the person wrote in themselves |

History filters (`filterHistory`): period (today, 7 days, 30 days, all),
subject, mode, and status: in the journal, not in the journal, waiting to
sync, needs a look, interrupted, discarded.

Cost: computed in memory from the records when the tab is shown (memoised on
the records and journal), not on ticks. Tested in
`tests/focus-controller.test.ts`.
