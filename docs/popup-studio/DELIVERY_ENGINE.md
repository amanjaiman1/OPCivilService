# Popup Studio: the delivery engine

Two halves: the database decides **what** an account may see
(`supabase/migrations/20261226120000_popup_studio.sql`); the device decides
**when** (`src/lib/popups/delivery.ts`, `src/components/popups/popup-host.tsx`).

## Eligibility, worked out when asked

Nothing is written per student when a campaign is published.
`platform_my_popups(zone, context)` returns, for the signed-in account
(`auth.uid()`), the campaigns it may be shown now, ordered by effective
priority, then start time, then id. A campaign is a candidate when it is
published, has started and not ended, the account is in its audience
(`platform_popup_audience_ok`), hasn't chosen Don't show again, its mode says
it's due (`platform_popup_due`), and the account's limits allow it
(`platform_popup_capped`). It also returns pending tests, the ids of every
running campaign (`live`), the global pause, and the next moment something
changes by itself.

## Openings (on the device)

- The opening lives in `sessionStorage` (`doordie:popups:opening:<user>`), so a
  reload is the same opening and a new tab is a new one. Coming back after 15
  minutes out of sight starts a new opening.
- One popup per opening; a critical one may follow once.
- At the start of an opening the host waits 3.5 seconds, asks the database,
  and picks the first candidate. A campaign published while the app is open is
  shown then only if it may interrupt (`safe_moment`: critical by default, and
  tests); the rest wait for the next opening.
- A safe moment (`holdReason`): the tab is visible, no dialog or overlay is
  open, the shell's menus are closed, no walkthrough or Daily Capture, no field
  has focus, no typing for 8 seconds, and no other interruption in the last 10
  minutes (not required for critical campaigns or tests). It checks every
  0.7 seconds, for up to 3 minutes.

## Claim, show, confirm

1. `platform_popup_claim(campaign, claim, zone, ctx)` takes a per-account
   advisory lock, checks every rule again (the exam year now from the
   profile), and reserves the campaign for 45 seconds under the claim id. Two
   tabs or devices can't both get it: the second is told `busy`.
2. The app draws it, then `platform_popup_present` counts the showing, only
   for the current claim (a repeat of the same claim isn't counted twice).
3. If the moment passed, `platform_popup_release` gives the claim back; a
   receipt row that was never shown is removed.

## Modes and limits

| Mode | Due when |
| --- | --- |
| once, test, contextual (once) | not shown yet in this delivery version |
| daily, contextual (daily) | not shown today, in the student's time zone |
| window | inside the daily window (windows past midnight work) and not shown today |
| until_ack | not acknowledged, under `maxShows` (5), and `reofferHours` (20) since the last showing |
| welcome | not shown, and the account's age is within the set days |

A snooze that has run out owes one more showing in any mode.

Limits, per account, from `platform_popup_config` (Super Admin): 1 normal or
low, 1 high and 2 critical popups per local day; 30 minutes between popups of
different campaigns (5 for critical). Low priority counts as normal after
waiting three days. Test campaigns and tests neither count nor are limited.

## What students do (`platform_popup_act`)

Close, acknowledge, Don't show again, remind later (`snoozeHours`), remind
tomorrow and watch later (next local midnight), buttons, and the video's
events. At most 3 snoozes. Each act carries a random event id, so a retry
isn't counted twice; offline, acts wait in `sessionStorage` and are sent on
reconnect.

**Show it again** (`redistribute`) raises the delivery version: receipts are
per version, so everyone may see it once more. Don't show again lasts across
versions.

## Live updates and the global pause

Publishing, pausing, editing, tests and the global pause broadcast on the
`popups` live area; the app asks again. A campaign on screen that is no
longer running is taken down. With every popup paused the database offers
nothing (tests included); a popup already on screen closes at the next
answer unless it's critical.
