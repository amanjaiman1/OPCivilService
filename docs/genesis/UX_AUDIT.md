# GENESIS — what the old Home asked of a student

Home (`/dashboard`) as it was on `main` at `24813ef`, before the regeneration. It was measured in Chromium against the local mock Supabase, with throwaway synthetic accounts (`scripts/genesis/accounts.ts`) and the interactive demo, at 1440×900 and 390×844, by `scripts/genesis/baseline.mjs`. The figures are in `evidence/before/measurements.json` and the screenshots sit beside it. No student was tested: what follows is a design review backed by those counts.

## What Home showed

Thirteen panels in a twelve-column grid, all at much the same visual weight:

1. **Welcome**: avatar, date, the split-flap countdown, greeting, day of preparation, the mission (or a rotating quotation), Log today's study, Journal, How to fill.
2. **Headline figures**: study streak, total hours, days studied, average mood, each with a small chart.
3. **First-study notice**: cloud accounts in their first week.
4. **A year of study**: the heatmap and four more figures.
5. **Today**: hours against the target, subjects, mood and focus badges, Roadmap items planned for today, and a second Log today's study.
6. **Revision**: the due count and four topics.
7. **Study hours per day**: a 14-day bar chart.
8. **Where the hours went**: a 30-day donut.
9. **Mock performance**: score, sparkline, three figures, weak areas.
10. **Short Term Goals**: four goals with bars.
11. **This week's plan**: only for Roadmap users.
12. **My Habits**: up to five rows with check-ins.
13. **Coach's read**: the Study Coach's first suggestion.

## Measured

"Surfaces" are cards not inside another card. "Actions" are visible buttons and links in the page. "Accent" counts filled accent buttons. "Figures" are numbers written on screen. The first screen ends where the dock begins.

| State | Length (screens) | Surfaces | Actions (first screen) | Accent | Charts (first screen) | Progress bars | Figures (first screen) | Words (first screen) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| New account, computer | 2.7 | 14 | 20 (6) | 4 | 1 (1) | 3 | 36 (15) | 389 (148) |
| A few days recorded, computer | 2.4 | 14 | 14 (5) | 3 | 3 (3) | 2 | 41 (17) | 362 (140) |
| Five months (the sample), computer | 3.2 | 15 | 26 (5) | 2 | 4 (3) | 11 | 95 (26) | 530 (138) |
| Demo, computer | 3.3 | 15 | 29 (8) | 3 | 4 (3) | 11 | 95 (22) | 556 (147) |
| New account, phone | 5.0 | 14 | 20 (4) | 4 | 0 | 1 | 34 (12) | 383 (74) |
| A few days recorded, phone | 4.7 | 14 | 14 (4) | 3 | 0 | 1 | 40 (14) | 358 (78) |
| Five months, phone | 6.7 | 15 | 27 (4) | 2 | 1 (0) | 9 | 93 (15) | 531 (79) |
| Demo, phone | 6.9 | 15 | 30 (7) | 3 | 1 (0) | 9 | 93 (9) | 549 (79) |

**Length by width** (five months): 7.8 screens at 320 px, 7.3 at 360 and 375, 7.1 at 390, 6.8 at 430, 4.4 at 768, 4.3 at 1024, 4.4 at 1280 (sidebar docked), 3.0 at 1440 with the sidebar collapsed, 3.2 docked, 3.0 at 1920.

**Two everyday tasks** (five months, one press each):

| Task | Where the control was | Time to the result |
|---|---|---|
| Record study: Log today's study | 0.4 screens down on both sizes | Daily Capture on screen in 442 ms the first time, then 167–207 ms (computer) and 86–89 ms (phone) |
| Reach revision: the Revision panel's Queue | 1.6 screens down on both sizes, so a scroll first | the Revision page's heading in 124 ms (computer) and 108 ms (phone) |

**Accessibility**: axe-core 4.12 (WCAG 2.0, 2.1 and 2.2 A and AA rules, plus best practice) found no violations on the few-days and five-months accounts at either size. axe can't judge reading order, meaning, or whether a chart's label says enough.

**Overflow**: the page itself never scrolled sideways at any width. The one element wider than its box was the year heatmap's own scroller, which scrolls back through earlier months on purpose; `fits()` counts it, so the baseline's `fit` reads false.

## Findings

1. **Everything at once.** Thirteen panels and 14–15 surfaces, all at one weight. On a phone the five-month Home was 6.7 screens long, and the year heatmap, two trends, a donut and the mock analytics came before the habits.
2. **No single next action.** A new account's first screen had four accent buttons: Log today's study twice, Log first study session and Plan the week. The coach's suggestion, the most useful pointer on the page, came last.
3. **A new account got a dashboard of zeros**: a 0-day streak, 0 hours, 0 days, a mood of "—", an empty year, an empty 14-day chart, "No mocks yet", "No active goals", and a coach suggestion on day one to bring a subject "back into the week".
4. **Figures without a story.** 95 figures on the established Home, 26 of them on the first screen of a computer.
5. **Repeated controls.** Two Log today's study buttons on the first screen, with Journal beside the first.
6. **Today came late on a phone.** The first screen held the greeting and Log today's study, then four metric tiles. Today's work started about one screen down, and revision 1.6 screens down.
7. **Only the greeting knew the time.** Nothing else changed with the hour, and a rotating quotation filled the space when there was no mission.

## What already worked, and stays

- One press into Daily Capture, opened in place (Back closes it, focus returns).
- The habit row's check-in: My Habits' own component, writing through the store.
- The split-flap countdown.
- The Study Coach's dismissals honoured on Home.
- Goal figures from the Goal Engine, in the Goals page's words.
- Nothing read from the Personal Diary.
- How to fill beside the page's title.

## Not audited

- Real students, and real phones.
- Safari and Firefox.
- Screen readers beyond what axe checks.
- Slow networks, except the throttled loads in PERFORMANCE_REPORT.md.
