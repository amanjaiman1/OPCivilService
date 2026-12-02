# Popup Studio: privacy and retention

## What is kept about a student

- **Receipts** (`platform_popup_receipts`), one per campaign, account and
  version, created only when a campaign is about to be shown: when it was first
  and last shown, how often, the first time of each action (Got it, each
  button, Don't show again, snoozes, the video's events), the snooze, the
  platform the app reported, and a video error code.
- **Answers** (`platform_popup_responses`): poll choices, ratings and, where
  the campaign asks, a few words (up to 500 characters).
- Nothing is kept for a campaign a student was never shown, and nothing for
  tests except when one was shown and closed.

## Who sees it

Results show counts. Written answers are shown with their time only: never
the account, email or name. Poll results shown to students are counts, and
only to students who voted.

## YouTube

Nothing contacts YouTube until the student presses play and confirms (unless a
campaign uses the YouTube thumbnail as its poster, which the editor warns
about). The player is YouTube's privacy-enhanced embed. DoOrDie sends YouTube
nothing about the account.

## On the device

- `sessionStorage`: the current opening, acts waiting to be sent while
  offline, and in the Admin Center unsaved editor changes. Gone when the tab
  closes.
- `localStorage`: "Don't ask again" for videos, if chosen.

## How long

| What | Removed |
| --- | --- |
| Receipts and answers | 180 days after the campaign ended or was archived; its totals are kept on the campaign |
| Claims that never became a showing | after a day |
| Tests | 7 days after they expire (tests expire after 24 hours) |
| Unused images | a day after upload, if nothing uses them |
| Editor copies of what students saw | the newest 30 per campaign are kept |

Upkeep runs at most every 6 hours, started from Popup Studio's list page.

## Deleting an account

Receipts, answers, tests and test-list entries reference `auth.users` with
`on delete cascade`, so they go with the account.
