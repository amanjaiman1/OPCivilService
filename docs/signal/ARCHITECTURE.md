# Project SIGNAL: architecture

SIGNAL is DoOrDie's notification system: what to tell a student, when, on which
channel, and how a device notification gets there reliably. It replaces the
earlier dispatcher for the accounts it serves, behind one platform setting
(`signal_relay`: off, staff, everyone; off by default). Accounts it doesn't
serve keep the earlier notifications exactly as they were
([docs/notifications.md](../notifications.md)).

Activation is in [ACTIVATION.md](ACTIVATION.md), the load test in
[BENCHMARK.md](BENCHMARK.md), the checks only a real phone can do in
[DEVICE_CHECKLIST.md](DEVICE_CHECKLIST.md).

## The modules

| Module | What it does | Where |
| --- | --- | --- |
| SIGNAL Core | The event model, the three personalities, and one interruption policy shared by the server and the open app | `src/lib/signal/model.ts`, `personality.ts`, `policy.ts`, `settings.ts` |
| SIGNAL Relay | Decides which sender runs, plans each due account, and delivers through a database queue with leases, per-device deliveries, checks before every send, retries and acknowledgements | `src/lib/signal/dispatch.ts`, `planner.ts`, `relay.ts`, `server.ts`, `supabase/migrations/20261230120000_signal.sql`, `src/app/api/push/dispatch` |
| SIGNAL Connect | Turning on device notifications: the dashboard's card, the invitation sheet, the iPhone Home Screen guide, what to do when the browser said no; and the invitation to Smart mode for accounts saved before SIGNAL | `src/lib/signal/connect.ts`, `upgrade.ts`, `src/components/signal/connect-card.tsx`, `connect-sheet.tsx`, `upgrade-sheet.tsx` |
| SIGNAL Live | Banners inside the open app, in the manner of the phone's own | `src/components/signal/signal-live.tsx`, `signal-banner.tsx` |
| SIGNAL Centre | One list of everything: what is due now, what reached the student, what the team sent | `src/lib/signal/centre.ts`, `src/components/signal/signal-centre.tsx` |
| SIGNAL Guard | Checks, repair, the device list, a real test with "Did you receive it?" | `src/lib/signal/guard.ts`, `src/components/signal/signal-settings.tsx`, `src/app/api/push/test` |
| Control Room | Delivery health and the team's notifications in the Admin Center | `src/app/(product)/(admin)/admin/notifications`, `src/lib/signal/admin.ts` |

## Events and their identity

Everything SIGNAL tells a student is an event (`signal_events`) with a stable
key, unique per account and round:

- a reminder from the rules engine keeps the engine's own notice id
  (`revision-overdue:2026-12-04`, `goal-deadline:<goal>:2026-12-04`), so the
  server, a push, the service worker, the bell and every device of the account
  recognise the same thing, and read state survives every recomputation;
- the team's notifications are `campaign:<id>`, tests `test:<hex>`, a device's
  note in the history `device:<subscription>`, Focus's own `focus:done:<minute>`.

The same notice may interrupt again, as round 2 or 3 (after "Later", or
Accountability's one follow-up). Reading any round reads all of them.

An event's delivery state (`none`, `pending`, `accepted`, `failed`) comes from
its deliveries, one per device. What happened after delivery is kept apart:
`displayed_at`, `opened_at`, `dismissed_at` on each delivery (reported by the
service worker), and `surfaced_at`, `read_at`, `opened_at`, `snoozed_until` on
the event (from any device). Accepted by the push service, shown on the
device, opened, and read are four different facts, and the Control Room counts
them separately.

## When to interrupt: one policy, two channels

`decideInterruption` (policy.ts) is pure. The server's planner calls it to
decide a device notification; the open app calls it to decide a banner. Both
pass the same history: every event that reached the student on any channel
(push, banner, page notification), from the server's record plus what this
device showed and hasn't reported yet. So the day's budget is one budget.

In order, nothing interrupts unless:

1. notifications are on and it isn't quiet hours (22:00 to 07:00 by default);
2. the student isn't in a Focus session (the open app reports one to the
   server with `signal_set_focus`; everyday pushes wait for it to end);
3. something is due, unread, not put off, and not low priority;
4. the current window of the day hasn't had an interruption yet (a critical
   notice, or a reminder at a time the student set, may use one that has);
5. the minimum gap since the last one has passed (45 minutes by default;
   15 minutes for something critical);
6. the day's budget isn't spent (a critical notice may go one over);
7. the rule hasn't been ignored three times running; then it waits three days.
   Frequency only ever goes down for being ignored. "Later" counts as an
   answer, not as ignoring.

Related notices due in the same window go out as one, three at most.

### Personalities

| | Windows (local time) | Budget | Notes |
| --- | --- | --- | --- |
| Essential | 08:00, 19:00 | 2 | Urgent things, deadlines and reminders the student set |
| Smart (default) | 07:30, 11:00, 15:00, 18:30, 21:00 | 5 | Recommended |
| Accountability | 07:30, 10:30, 13:00, 15:30, 18:00, 20:00, 21:15 | 7 | Chosen explicitly; one follow-up for something important left unanswered |

A budget is a ceiling, not a quota: with nothing due, nothing is sent. A
"summary a day" mode replaces the rhythm with one notification at a chosen
hour, plus reminders at times the student set.

Accounts saved before SIGNAL keep what they had: their daily digest if it was
on (the default), and never more interruptions than their old "most per day".
New accounts start with Smart at onboarding. SIGNAL's choices are stored in
fields of their own (`personality`, `summary`, `inApp`, `details`, `version`),
so choosing in SIGNAL never changes what the earlier dispatcher would do.

An account saved before SIGNAL is invited once to Smart mode (`upgrade.ts`):
a sheet comparing what it has with Smart, about 30 seconds into a visit, at a
calm moment, and never in the same visit as the other invitation. Only "Switch
to Smart mode" changes anything (`choosePersonality("smart")`, which leaves
quiet hours, mutes and the earlier digest as they were). "Keep my daily
summary" is synced (`upgradeDeclined`); "Not now" waits 7, 14, then 30 days on
the device. Not offered with notifications off, or to an account that chose
two a day or fewer.

### What SIGNAL adds to the rules

Only where SIGNAL serves the account (`evaluate(..., { signal: true })`);
without it, the rules are the earlier ones:

- a habit with its own reminder time gets a reminder of its own at that time;
- Roadmap reminders: activities planned for today, activities past their date,
  milestones within three days;
- the mock reminder only for someone who has logged a mock;
- acknowledgements, in the app only and never pushed: a goal completed today,
  study and habit streaks at 7, 14, 30, 50, 100 days and beyond; two a day at most.

The wording of every reminder was softened for everyone: no loss, blame or fear.

## The relay

```
scheduler (Supabase Cron every 2 min; GitHub Actions and Vercel Cron as fallbacks)
  └─ GET /api/push/dispatch?source=<name>   Bearer CRON_SECRET
       ├─ signal_relay_mode()                 off | staff | everyone; unreadable: nothing runs, 503
       ├─ SIGNAL tick (relay.ts) for the accounts it serves
       │    1. signal_publish_due_campaigns()     scheduled team notifications
       │    2. plan, while under 20 s:
       │         signal_claim_accounts()          due accounts, FOR UPDATE SKIP LOCKED, leased
       │         chronicle_dispatch_snapshots()   the privacy projection
       │         signal_plan_context()            devices, the week's events, Focus, on screen?
       │         planAccount()                    rules → policy → events
       │         signal_plan_commit()             events + one delivery per device, only under the lease
       │    3. deliver, while under 40 s, until a claim comes back empty:
       │         signal_claim_deliveries()        due deliveries, each checked (signal_stop_reason), leased,
       │                                          each with a one-off ack token
       │         web-push, 32 at a time           signal_recheck_deliveries() at most once a second
       │         signal_finish_deliveries()       each device's own outcome; no retry for what may not go
       └─ the earlier dispatcher for everyone else, at most once every 14 minutes
```

Which sender runs is decided in `dispatch.ts`: only the rollout function
itself missing (the migration not applied) lets the earlier dispatcher serve
everyone; any other failure to read the rollout sends nothing and answers 503
with the reason, since guessing could reach an account twice. The earlier
dispatcher also doesn't run without the staff list (under Staff only) or its
turn.

- **Leases, not locks.** A worker that stops mid-tick leaves leases that run out;
  the next tick takes the work over. Any number of schedulers can call at once:
  the second finds nothing left to claim. A plan written after its lease ran out
  is refused.
- **Idempotent.** Events are unique per account, key and round; deliveries per
  event and subscription. A replayed commit creates nothing.
- **Planned from an indexed time.** `signal_accounts.next_plan_at` is the next
  moment the account's situation can change by itself (a window opening, the
  evening reminder hour, a habit's own time, the end of quiet hours), at most
  three hours away. A save of the account's records pulls it within ten
  minutes (a trigger), so a reminder still waiting for something just done is
  stopped before it goes.
- **On screen means no push.** With the app open on a device (presence in the
  last 150 seconds) and banners on, the planner leaves routine reminders to the
  banner. When a push arrives anyway while the app is on screen, the service
  worker hands it to the app, which shows it as a banner and takes the
  notification out of the tray.
- **Failures by what they mean.** 404/410: the subscription is gone; that device
  is retired and nothing more goes to it. 429: wait as long as the push service
  asks (Retry-After). 5xx and network errors: back off (30 s, 1, 2, 4, 8, 16
  minutes, jittered, at most 30), at most 6 attempts, never past the
  notification's expiry. 401/403: our signature was refused, an operational
  problem, never a reason to delete anyone's device. 400/413: don't resend.
- **Expiry.** A reminder for part of the day expires when the next part begins
  (critical: 2 hours, a timed reminder: 1 hour, at least 30 minutes), and always
  before quiet hours start, so a retry never arrives at night.
- **Replacing, not stacking.** Every push carries its group's tag and a Web Push
  topic, so a repeat replaces the first on screen.
- **At least once.** A push service can accept a message and lose the answer, so
  a retry may repeat one. The tag and topic make a repeat replace the first.
  Exactly-once delivery isn't something Web Push can promise, and SIGNAL
  doesn't claim it.

### Checked again before sending

What was true when a delivery was queued may not be true when it is sent. So
`signal_stop_reason` asks, against the current records: is the device still
this account's and not retired, is the event still wanted (not withdrawn,
read, opened, dismissed, or a reminder put off) and not past its time, is the
account not suspended, does the rollout still include it, and do its
notification settings still allow this kind and category. It is asked when a
delivery is claimed (a lease that ran out included), by the worker at most
once a second for the part of a batch not handed over yet, and before a
failure is retried. A delivery that fails a check is stopped with the reason
(`suspended`, `rollout`, `withdrawn`, `reassigned`, `gone`, `cancelled`,
`expired`, `abandoned` for a test the worker finds); the Control Room counts
these apart from failures. A test is never sent by the worker, and a security
notice (kind `account`) ignores the notification settings but none of the
other checks.

Two changes are also enforced at the moment they happen, by triggers:

- a save of the account's records that turns notifications off, or mutes a
  kind, stops what is queued or waiting for a retry in the same transaction
  (it reads only an index unless something is waiting);
- a change of `signal_relay`, or a staff role removed, stops whatever is
  waiting for accounts SIGNAL no longer serves, so widening the rollout again
  never sends anything from before. Plan commits and broadcast fan-outs take a
  shared advisory lock that the change takes exclusively, so one being written
  at that moment is stopped too, and one starting after sees the new setting.

What a push service has accepted can't be recalled (Web Push has no way to);
a push being sent at the moment of a change finishes and is recorded as it
went.

### Acknowledgements from the service worker

Each claimed delivery gets a fresh 64-character token; only its SHA-256 is
stored. The push carries the token; the service worker reports `displayed`,
`opened`, `dismissed` and `later` to `/api/signal/ack` with it (same-site,
rate limited, no session). The token can say something happened to that one
push and nothing else. Opening reads the notice on every device and stops its
copies still on the way; "Later" puts it off for an hour.

## Privacy and security

- Browsers never touch SIGNAL's tables: RLS on, every grant revoked. The
  student's own functions check `auth.uid()`; the worker's and the Control
  Room's are service role only, and each Admin function checks the actor's
  role again (`platform_assert`).
- Identity always comes from the verified token, never from a request body.
- Lock screens are discreet by default: what kind of thing is waiting and how
  many, never a goal's or habit's name. A "details on the lock screen" switch
  shows the notice's own words, except health and the diary, which stay
  discreet always. A grouped push counts rather than names.
- The server reads a privacy projection of the records (no journal prose, no
  diary, no Roadmap titles or notes) and never sees what a banner shows.
- Every destination is checked against the app's own pages, in TypeScript and
  in SQL (`safeHref`, `signal_safe_href`), whoever wrote it.
- Shared computers: registering a browser for another account cancels anything
  still queued for the previous one (`signal_register_device`), and every claim
  re-checks that the subscription still belongs to the delivery's account. The
  page tells the service worker who is signed in; a push for anyone else, or
  arriving after sign-out, shows only "You have a new notification".
- Tests are rate limited (four in ten minutes, twenty a day per account).
  The team's broadcasts: device notifications only to accounts SIGNAL serves
  that turned them on and haven't muted the team's (checked again before each
  send, and stopped once read); a count to type back above 100 accounts; six
  device broadcasts a day at most; every action in the audit log.

## In the app

- `SignalProvider` holds the account's events (`signal_my_feed`), this device's
  record (`upsc-chronicle-signal:<account>`, removed at sign-out), and the shared
  actions. It reloads on a live update (area `signal`) and on return after five
  minutes; no polling.
- `SignalLive` decides banners, once a minute and on every change: first what
  another part of the app published (`src/lib/signal/bus.ts`), then the team's,
  then a reminder by the policy, then an acknowledgement. Never over a dialog,
  something being typed, unsaved work, Daily Capture, a walkthrough, Echo, the
  notification centre, or in the background; during a Focus session only
  Focus's own news. One at a time, 30 seconds apart. A banner that goes by
  itself is never counted as read.
- `SignalLive` also hosts the two invitation sheets, at most one a visit:
  Smart mode first, for an account saved before SIGNAL; otherwise turning on
  device notifications, after real use, except on the dashboard while its card
  asks.
- `ConnectCard`, at the top of the dashboard, for a device that isn't
  connected once the account has a real record (not the habits and books every
  new account starts with). The browser is asked only when Turn on is tapped.
  Not now shares the sheet's cooldown on this device; Don't show again is
  synced (`inviteDeclined`). It offers Reconnect where permission is granted
  but the registration went missing, unless the device was disconnected on
  purpose in Settings (recorded on the device).
- Every part of the page showing this browser's subscription agrees: enabling
  or disabling it says so on the window (`doordie:push-changed`).
- With SIGNAL on, the earlier `Notifier` stands down; the bell opens SIGNAL's
  centre; Settings shows SIGNAL's pane. Off, all three are as before.

## Other modules

`src/lib/signal/bus.ts` is the door for other parts of the app to show a
banner (`publishSignal({ key, kind, source, title, body, href })`): SIGNAL
decides when. Focus's interval endings use it by observation, without changes
to Focus.

**Project NEXUS** (#121) was merged into main while SIGNAL was being built, and
main is merged into this branch. NEXUS makes Echo the place to record and ask
about preparation, and gives goals new measures (My Health, the revision
history, finished Roadmap work). It is read-only intelligence with no events
and no server code, so there is nothing for SIGNAL to subscribe to. SIGNAL's
goal reminders read goals through the same Goals Engine NEXUS extended, so a
goal with one of NEXUS's measures is reminded about from its real progress:
the rules engine passes the Roadmap's plans to it whenever they're known.
Echo, NEXUS included, can show a banner through `bus.ts` if it ever needs to;
SIGNAL never imports Echo (NEXUS's isolation test holds that for the whole app).

## Data retention

Deliveries are kept 30 days, events 60, retired subscriptions 30 days after
the push service ended them, bedtime credentials until they expire
(`signal_cleanup`, at most hourly).
