# Popup Studio: analytics

Every figure is counted from receipts (one row per campaign, account and
delivery version) and answers. There is no event log. The definitions below
are shown beside the figures in the Admin Center
(`src/lib/popups/analytics.ts`).

| Figure | Counts |
| --- | --- |
| Eligible audience (estimate) | Accounts that match the audience now. Not everyone opens the app while it runs. |
| Reached | Accounts on whose screen it appeared at least once, per version. A download isn't a showing: only a confirmed showing counts. |
| Impressions | Confirmed showings, every time. |
| Click-through | Accounts that pressed the main button ÷ accounts reached. |
| Acknowledged | Accounts that pressed Got it. |
| Opened the destination | Accounts whose app reached the page or panel a button opened. |
| Don't show again | Accounts that asked never to see it again. |
| Snoozed / snoozes | Accounts that snoozed at least once / every snooze. |
| Answered | Accounts that answered at least one question. |
| Pressed play, playback started, reached the end, couldn't play, opened on YouTube | From YouTube's player in each student's app. |

Rules:

- **Per version.** Show it again starts a new version; an account reached in
  two versions counts once in each. The results page also lists versions.
- **Tests are never counted.** Test campaigns count only test accounts and are
  labelled.
- A share with nothing to divide by shows "No data", never 0%.
- Days are India time (`Asia/Kolkata`), up to 60 days, the last 30 drawn.
- Video figures are the player's reports, not YouTube's view counts. "Reached
  the end" doesn't prove every second was watched.
- After compaction (180 days after the end) only totals and per-question counts
  remain.

The list page adds: accounts reached (all time, and in 30 days), showings,
button presses, Don't show again and answers in the last 7 days.
