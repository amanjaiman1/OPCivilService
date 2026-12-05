# Intelligent notifications

> **Project SIGNAL** replaces layers 3 to 5 below for the accounts it serves
> (the platform setting `signal_relay`: off by default, then staff, then
> everyone): one interruption policy for banners and device notifications, a
> database queue with leases and per-device records, a new notification centre
> and settings, and the Control Room in the Admin Center. Everyone else keeps
> exactly what this document describes. See
> [docs/signal/ARCHITECTURE.md](signal/ARCHITECTURE.md) and
> [docs/signal/ACTIVATION.md](signal/ACTIVATION.md).

DoOrDie derives in-app notices from the same records its pages read. The
notification centre stores read and dismissal state separately. The scheduled
dispatcher evaluates eligible web push against the synced snapshot, preferences,
and delivery history.

## The five layers

Each layer only knows about the one below it. You can stop after layer 3 and
still have a complete, useful feature — layers 4 and 5 are delivery mechanisms.

| Layer | What it does | File |
| --- | --- | --- |
| 1 · Rules engine | Pure `(data, now, settings) → Notice[]`. No React, no storage, no side effects. | `src/lib/notifications.ts` |
| 2 · State | Which notices are read / dismissed / snoozed, plus your settings. | `src/lib/store.ts` |
| 3 · Notification centre | Bell + unread count, grouped panel, deep links. | `src/components/notifications/centre.tsx` |
| 3 · Settings pane | Permission ask, delivery options, per-rule and per-category mutes. | `src/components/notifications/settings-pane.tsx` |
| 4 · Browser notifications | Permission flow, quiet hours, rate limit, daily digest — fires the OS-level toast. | `src/components/notifications/notifier.tsx` |
| 5 · Background push | Delivers when the app is **closed**: a cron-driven dispatcher, per-device subscriptions, and the worker's `push` / `notificationclick` handlers. Off unless configured. | `src/app/api/push/*`, `src/lib/push*.ts`, `public/sw.js` |

The store binding lives in `src/components/notifications/use-notifications.ts`,
which is the only place the engine is called from the UI. Its
`NotificationsProvider` is mounted once, in the app shell, and evaluates once:
the bell, the panel (rendered through a portal, which keeps React context) and
the notifier all read that one result through `useNotifications()`. Each used to
run its own copy, with its own clock and listeners, so every change was
evaluated two or three times over.

### Data flow

```
ChronicleData ──┐
   (store)      │
                ├──► evaluate(data, { now, settings }) ──► Notice[]   (layer 1, pure)
settings ───────┘                                            │
                                                             ▼
                        ┌── buildInbox(notices, notifyState, today)   (pure)
                        │                                    │
                        ▼                                    ▼
                unread count (bell)                 grouped panel (layer 3)
                        │
                        ▼
                planDelivery(inbox, settings, log, now)  ◄── quiet hours,
                        │                                    cap, gap, dedupe
                        ▼
                registration.showNotification(...)   (layer 4)
                        │
                        └── recordDelivery(...) ──► notifyLog

                     ...or, one day, a `push` event  (layer 5)
```

`evaluate`, `buildInbox`, `planDelivery` and `recordDelivery` are all pure and
all tested under plain `node` (`tests/notifications.test.ts`, and the server half
in `tests/push-dispatch.test.ts`). The component layer only supplies the clock,
the permission state and the one actual side effect.

The engine is called with an explicit `now`, never `new Date()` internally.
Every rule is therefore testable at any instant, and the timezone bug class that
bit the life dashboard (`docs/life-dashboard.md`) cannot recur here.

## What a notice is

```ts
interface Notice {
  id: string;         // stable identity of this *occurrence*
  ruleId: RuleId;     // which rule produced it
  category: Category; // revision | goals | journal | habits | study | review | life | exam
  priority: Priority; // critical | high | normal | low
  title: string;
  body: string;
  href: string;       // deep link into the page that resolves it
  cta: string;        // the verb on the button
  count?: number;     // for rules that speak for many items at once
  dedupeKey: string;  // rule + subject, with no time bucket
}
```

### Stable ids, and why they carry a time bucket

Read-state has to survive recomputation, so an id may not contain anything
volatile — no array index, no timestamp, no message text. It is built from the
rule and the thing it is about:

```
goal-deadline:g_4f2a:2026-09-06
└─ ruleId ──┘ └ scope ┘ └ bucket ┘
```

The **bucket** is what lets a notice legitimately come back. Marking *"today's
journal is unlogged"* as read should silence it today and say nothing about
tomorrow — so its bucket is the date, and tomorrow's is a different notice with
a different id. A rule that should stay dismissed forever once acknowledged
(`exam-countdown` at the 100-day mark) uses the milestone as its bucket instead
of the date. Rules pick their own bucket; that choice *is* the nag policy.

`dedupeKey` deliberately omits the bucket. It is the identity used by layer 4 to
answer "have I already interrupted them about this recently?" — so re-firing
daily in the centre does not mean re-buzzing daily on the lock screen.

## Rule catalogue

Every rule reads through an existing pure module rather than re-deriving
anything, so a notification and the page it links to can never disagree.

| Rule | Fires when | Priority | Reads | Links to |
| --- | --- | --- | --- | --- |
| `revision-overdue` | Any scheduled revision is past due | high · critical at ≥8 items or ≥7 days late | `bucketRevisions` | `/revision` |
| `revision-due-today` | Something is due today and nothing is overdue | normal | `bucketRevisions` | `/revision` |
| `mistakes-due` | Mistakes are due for recall review | normal | `dueForReview` | `/mistakes` |
| `journal-unlogged` | No entry for today, after your reminder hour | high | `journal` | `/journal?new=1` |
| `journal-streak-risk` | A streak of ≥3 days dies at midnight | critical | `currentStreak` | `/journal?new=1` |
| `habits-pending` | Habits due today and not yet met (by your records or a check-in), after the habit's reminder time or your reminder hour. A weekly habit only once no spare day is left (`weeklyAtRisk`) | normal | `habits` · `lib/habit-engine.ts` | `/habits` |
| `goal-deadline` | An active goal's deadline is ≤3 days out | high · critical on the day and the day before | `computeGoalProgress` | `/goals` |
| `goal-at-risk` | Pace says the goal will miss its target | normal | `computeGoalProgress` | `/goals` |
| `goal-ready` | A goal has *met* its target and can be closed | normal | `computeGoalProgress` | `/goals` |
| `mock-drought` | No mock attempted in 14 days | high | `mocks` | `/mocks` |
| `review-unwritten` | A week or month ended with no finished review: none written, or only a draft | normal | `reviewPeriods` · `findReviewFor` | `/performance-review?open=<period>` |
| `reflection-gap` | Nothing in the Personal Diary for 7 days (dates only; no entry is read) | low | `reflections` (dates) | `/diary` |
| `subject-stale-topics` | Topics untouched for 45+ days | low | `staleTopics` | `/subjects` |
| `book-stalled` | A *Reading* book has seen no pages in 14 days | low | `journal.booksStudied` | `/books` |
| `ca-gap` | No current affairs logged in 3 days | low | `currentAffairs` | `/current-affairs` |
| `sleep-debt` | 7-day average sleep below 6 hours | normal | `lifeLog` · `sleep` | `/wellbeing` |
| `exam-countdown` | Days-to-exam crosses 365 / 180 / 100 / 50 / 30 / 7 / 1 | high | `profile.examDate` | `/roadmap` |

`goal-deadline` escalates to `critical` on the deadline day and the day before.
`sleep-debt` needs at least four recorded nights in the window — three is not an
average. Sleep is unioned by date across `sleep` and `lifeLog`, because the same
night can be recorded from either page and counting it twice would skew the
figure that decides whether to speak up at all.

### Two pairs of rules are mutually exclusive

- `revision-due-today` is suppressed while `revision-overdue` holds. Being told
  about today's three cards while nine are rotting is worse than being told
  nothing.
- `journal-unlogged` is suppressed while `journal-streak-risk` holds — both would
  say "log today", and only one of them explains what it costs.

Per goal, at most one notice: `goal-ready`, else `goal-deadline`, else
`goal-at-risk`. A goal already at its target that is *not* `readyToComplete` is a
`manual` goal whose number you typed yourself, and gets nothing at all.

### Rules that stay quiet on purpose

`review-unwritten` only asks about a period with at least one logged day inside
it. Without that, a Chronicle opened for the first time would greet you with
"last month has no review" for a month you had not started — and a week you
logged nothing in has nothing to review anyway. A draft doesn't answer it: the
notice says "Last week's review is still a draft", with "Finish it", because
only completing a review keeps its figures. Its link opens that period's review
directly. Reviews written before drafts existed have no status and count as
finished.

`habits-pending` leaves a weekly habit alone while any day of its week will
still do. It mentions one only when the days left are exactly the days still
needed ("Full mock (1 more day this week)"), and a weekly total on the week's
last two days while it is short. A week that can no longer be made isn't nagged
about. On the server, habits that count Roadmap work need the plans' completed
activities, which the dispatcher's reader carries from
`20261203120000_dispatch_completed_activities.sql` on. With an older reader the
snapshot has no `plans` at all, and those habits are skipped
(`EvaluateOptions.roadmapKnown`) rather than reported as open when they may be
done. A completion is a true instant, so the dispatcher re-expresses it in the
user's time zone before the engine reads its day: an activity finished at 1 AM
in India counts for that day, not the day before in UTC.

`mock-drought` and `reflection-gap` measure from `profile.startDate` when there
is no history at all, so a three-day-old Chronicle is not scolded for a fortnight
of inactivity that never happened. `book-stalled` needs either a journal mention
or a `startedOn` to measure from; with neither, it says nothing rather than
guessing.

### Grouping, not spamming

Rules about many small things emit **one** notice carrying a `count`, not one per
item — nine overdue revisions is a single row titled *"9 revisions overdue"* whose
body reads *"The oldest has been waiting 12 days."* Rules about a specific named
thing (a goal, a book) emit one notice per thing, because the deep link and the
wording differ; their ids carry the entity id as the scope segment, which is what
lets you dismiss one goal's warning without silencing another's.

## Priority

Priority drives sort order, the colour of the dot, and whether a notice may
interrupt you.

| Priority | Meaning | Weight | May interrupt |
| --- | --- | --- | --- |
| `critical` | Something is lost at midnight if ignored | 0 | yes, bypasses the per-day cap |
| `high` | Actively slipping | 1 | yes |
| `normal` | Worth doing today | 2 | yes, subject to the cap |
| `low` | Ambient | 3 | never — it lives in the centre only, and is left out of the digest too |

Ordering is `(weight, ruleId, id)` — fully deterministic, so the panel never
reshuffles between renders.

## Noise control

Four independent gates sit between "this is true" and "this buzzes your phone".
All four are settings, all four default to something conservative.

- **Quiet hours** — default 22:00 → 07:00, and it wraps midnight correctly. The
  end is exclusive, so 07:00 is already out. It suppresses *delivery* only; the
  centre keeps listing everything. `critical` does **not** bypass it — being woken
  at 3am by a study app is never the right answer.
- **Per-day cap** — default 4. `critical` ignores the cap; `low` never counts
  toward it because `low` is never delivered at all.
- **Minimum gap** — default 45 minutes, so one sync that makes four rules true at
  once does not produce four toasts. `critical` ignores the gap.
- **Per-subject cooldown** — one interruption per `dedupeKey` per day, however
  many times the notice re-appears in the centre.
- **Snooze** — per-notice, `snoozedUntil[id] = ISODate`, hidden from both the
  centre and delivery until that date. Urgent things come back sooner: 1 day for
  `critical`/`high`, 3 for `normal`, 7 for `low`. Because it is keyed on the
  occurrence id, a snooze cannot silence tomorrow's genuinely new instance.

Only one notification is sent at a time when not digesting; the rest wait for the
next gap, in priority order.

**Digest mode** (default on) replaces all of that: one notification per day at
your chosen hour summarising everything outstanding — *"3 things need you
today"*, or the notice's own wording when there is exactly one. `lastDigestOn`
guarantees once-daily across reloads and multiple tabs. The default `digestHour`
of 7 is deliberately the hour quiet hours end, so the out-of-the-box behaviour is
a single summary the moment the night is over.

A delivery is recorded only once the OS has accepted it. Recording one that never
appeared would burn the day's cap and the cooldown on a notification nobody saw.
Once accepted it is always recorded, even if the data changed while it was going
out; an unrecorded delivery is one that gets sent again.

The page does not notify until the first cloud sync of the visit has finished
(or cannot happen: offline, an error, a local-only account). Until then the data
on screen may be days behind another device, and something already read on the
phone would be announced again on the laptop. The bell itself shows straight
away.

The log only keeps a subject for a week (`DELIVERY_LOG_KEEP_DAYS`). The gates
only ever look at today and at the newest instant, so older entries were dead
weight that grew with every goal and book that ever produced a notice. The
server's log is folded by the same function.

## Where state lives

Three keys on the store, and nothing else. Notices themselves are never
persisted — only your reaction to them.

| Key | Contents | Synced? |
| --- | --- | --- |
| `notify` | Your settings | **yes** — preferences should follow you |
| `notifyState` | `readIds`, `dismissedIds`, `snoozedUntil` | **yes** — acknowledging on your phone should not leave the laptop nagging |
| `notifyLog` | `lastSentAt`, `lastSentOn`, `sentToday`, `sentOnDate`, `lastDigestOn` | **no** — per-device delivery bookkeeping |

Background push adds two Postgres tables: `chronicle_push_subscriptions` (one row
per device) and `chronicle_push_log` (the server's own copy of the delivery
bookkeeping above). See `supabase/schema.sql`.

`notifyLog` is the one deliberate exception. Each device fires its own OS
notifications, so each keeps its own count; sharing it would let the phone's
digest silence the laptop's.

Dismissing implies reading — an unread counter that still counts something you
explicitly threw away would be lying.

Read/dismiss/snooze entries whose notice has stopped being true are swept **once
per day**, not on every recomputation. Several rules only hold during part of the
day, so sweeping continuously would discard "I've seen this" for a notice merely
between its hours, and it would come back unread.

## Settings

Stored in the synced snapshot, so they follow you across devices. Settings are
read back through `withDefaults`, so an object persisted before a new option
existed gains that option's default rather than carrying `undefined`.

| Setting | Default | Effect |
| --- | --- | --- |
| `enabled` | `true` | Master switch for the whole centre |
| `deliver` | `false` | Whether to fire OS-level notifications at all (requires permission) |
| `digest` | `true` | One summary per day instead of individual toasts |
| `digestHour` | `7` | When the digest fires |
| `quietFrom` / `quietTo` | `22` / `7` | Quiet hours |
| `maxPerDay` | `4` | Per-day delivery cap |
| `minGapMinutes` | `45` | Minimum spacing between deliveries |
| `reminderHour` | `18` | When "you haven't logged today" starts being fair |
| `mutedRules` | `[]` | Individually silenced rules |
| `mutedCategories` | `[]` | Silenced categories |

## Permission

The browser only grants notification permission from a user gesture, and asking
cold is the fastest way to get denied permanently. So: the bell works with no
permission at all, and the ask is attached to the **Enable notifications**
toggle in the centre's settings pane — a real button press, with the value of
the feature already visible above it.

`denied` is terminal and cannot be re-prompted from script; the pane says so
plainly and points at the browser's own site settings instead of pretending a
retry will help.

The permission is one value for the whole page (`useNotificationPermission`
reads a shared store). Each caller used to keep its own copy, so allowing
notifications in the settings pane left the notifier still believing the answer
was "not yet", and nothing was delivered until a reload. A change made in the
browser's own site settings is picked up too: live through the Permissions API
where the browser reports it, and on returning to the tab everywhere else.

## What works when

| Situation | Centre / bell | OS notification |
| --- | --- | --- |
| App open | yes | yes, from the page |
| App backgrounded, tab alive | yes, on next focus | yes, from the page |
| App fully closed | on next launch | yes, **if background push is set up** |

Layer 4 fires from the page, so on its own it needs the page alive. Layer 5 is
what covers a closed app, and it needs a server — there is no client-side
substitute for waking a process that isn't running.

## Background push (layer 5)

Off unless configured. With it, the flow is:

```
scheduler ──► GET /api/push/dispatch          (Bearer CRON_SECRET, compared in constant time)
                 │
                 ├─ read every chronicle_push_subscriptions row, 1,000 at a time
                 ├─ drop rows whose endpoint isn't a public HTTPS push service
                 ├─ keep accounts that may be sent to (platform_push_eligible_users)
                 │
                 └─ per batch of 100 accounts (lib/push-dispatch-run.ts):
                      read their trimmed snapshots (chronicle_dispatch_snapshots)
                        + their chronicle_push_log rows
                      per user, 8 at a time:
                        tz   = profile.timezone ?? pickTimeZone(their devices)
                        now  = zonedNow(tz)
                        evaluate → buildInbox → planDelivery   ← the same pure engine
                        web-push each device, payload tailored to its OS
                      advance chronicle_push_log for the batch, before the next one
```

A pass stops starting new batches after 40 seconds (the function's limit is
60), so a pass cut short has already recorded everything it sent and never
sends it again. The rest wait for the next pass, and each quarter-hour's pass
starts at a different batch. The response lists at most 100 skipped accounts,
by an 8-character id prefix, with `skippedCount`, `remaining` and `ignored`
(rows never sent to) alongside.

Devices are registered only by `/api/push/subscribe`, which accepts a public
HTTPS push service address and keys of the sizes Web Push uses
(`lib/push-endpoint.ts`). Browsers can't write the subscriptions table directly
(`20261223120000_push_subscription_writes.sql`), so the server can't be pointed
at an internal address.

The dispatcher runs **the same four pure functions the browser runs**, so a
pushed notification and the bell cannot disagree. That is the whole reason the
engine has no React and no browser globals in it.

### The server is in the wrong timezone, deliberately corrected

The engine reads local getters — `toISODate`, `getHours` — which is right in a
browser, where "local" *is* the user, and wrong on a server, which is in UTC. Left
alone, an Indian user's quiet hours would begin at 03:30 their time and "today"
would roll over mid-afternoon.

`zonedNow(tz)` in `lib/zoned-time.ts` returns a `Date` whose component getters
already read as the user's wall clock, so no rule needed changing. The minimum
gap is the one check that must not use it: it is a duration, measured against
the true instants in `lastSentAt`, so `planDelivery` takes the real instant as a
separate argument. Measured from the carrier it was off by the zone's whole
offset, and for India it never held at all. The device's
IANA zone is captured at subscribe time; where a user's devices disagree the
majority wins, with an alphabetical tie-break so the choice is stable.

That carrier Date is for the engine only — it does not represent the real instant
and must never be stored. `DeliveryLog` keeps both clocks on purpose:
`lastSentAt` is a true instant, because the minimum-gap check is a duration;
every date field is the user's local day, because those are compared against the
user's calendar.

### Accounts

Each account's notifications are its own: preferences (`notify`) and what has
been read, dismissed or snoozed (`notifyState`) live in that account's snapshot,
and the dispatcher evaluates every user against their own data, their own zone and
their own delivery log. Two details matter on a shared computer:

- **Signing out unsubscribes this device** from the account (before the session
  ends, so the server can be told). A browser that changes hands never keeps
  receiving the previous person's notifications. Signing back in and turning
  "Even when the app is closed" on again re-subscribes it.
- **A device belongs to whoever last subscribed it.** `/api/push/subscribe`
  takes the user from the verified token and upserts on the endpoint, so the same
  browser subscribing under a new account moves the row to that account.

The dispatcher reads snapshots through `chronicle_dispatch_snapshots`, a
service-role-only function that strips journal prose, mistake text and reflection
content before anything leaves the database. The rules only need dates, hours and
schedules, and the trimmed copy is a fraction of the size. Until that migration is
applied, the route falls back to reading whole rows.

### Per-platform tailoring

One payload, fields a platform doesn't support are simply ignored:

| | Android | macOS / desktop |
| --- | --- | --- |
| Action buttons (**Open**, **Later**) | yes | ignored |
| Vibration pattern | yes, longer when critical | — |
| `renotify` over an existing tag | critical only | — |
| `requireInteraction` | — | critical only |
| App badge count | launcher icon | dock icon |

**Later** dismisses the notification and nothing else — the point is to clear
your lock screen *without* being pulled into the app. It resolves nothing, so the
notice comes back by the normal rules.

Clicking a notification while the app is open changes page inside the app, with
nothing reloaded: the worker focuses the window and asks it to route
(`chronicle:navigate`, answered by `NotificationsProvider`). Only when nothing
answers within 700 ms — a public page, the sign-in screen — is the window
navigated the slow way. The link is always kept on this site, whatever the
payload says.

### One device, two senders, one notification

With background push on, a device hears from two senders: the open page and the
server. Each keeps its own count, so on their own the server's 07:30 digest was
followed by the page's the moment the app was opened.

The device keeps a small record of what it has shown — the tag and the time,
for the last three days — in the Cache API, the one store a page and a service
worker can both reach (`components/notifications/device-deliveries.ts`, and the
same names in `public/sw.js`):

- The worker notes every push it shows. Before notifying, the page folds those
  into its own log (`foldDeviceDeliveries`, pure and tested), so a digest or a
  subject the server already delivered is not delivered again. That fold only
  ever makes the gates stricter, so the page skips it entirely whenever its own
  log already says "nothing", which is nearly every minute.
- The page notes everything it shows. A push for something already shown on the
  device that day is still displayed, because a push must always show something,
  but silently: it replaces the one on screen or waits in the tray, and never
  buzzes twice.

Entries carry the account they were for (the dispatcher adds it to the payload,
which is encrypted to the device), so someone else signing in on a shared
computer does not inherit the record. Test pushes are never counted.

The badge count rides along with the push so `sw.js` can set it while the app is
closed; the page keeps it honest afterwards and clears it when the last notice is
read.

### Setting it up

1. **Cloud sync must be on.** The dispatcher reads your synced snapshot. On a
   local-only install your data never leaves the browser, so there is nothing to
   push from — the settings pane says so rather than offering a dead switch.
2. Run `supabase/schema.sql` again. The push tables are additive and idempotent.
3. `node scripts/generate-vapid.mjs`, and put the output in your environment.
4. Set `SUPABASE_SERVICE_ROLE_KEY` and a long random `CRON_SECRET`. See
   `.env.example` for all five. If the project was linked through Vercel's
   Supabase integration, `SUPABASE_SERVICE_ROLE_KEY` is usually already there —
   check before pasting a second copy.
5. **Rebuild.** `NEXT_PUBLIC_VAPID_PUBLIC_KEY` is inlined at build time, so
   setting it on a running server has no effect.
6. Point a scheduler at `/api/push/dispatch` with
   `Authorization: Bearer $CRON_SECRET`. Any of:
   - **Vercel Cron** — `vercel.json` is committed and needs no glue: when a
     `CRON_SECRET` env var exists, Vercel sends it automatically as
     `Authorization: Bearer <secret>`, and issues a `GET`, which is exactly what
     the route checks for. See *Choosing the schedule* below.
   - **GitHub Actions** — `.github/workflows/push-notifications.yml` is
     committed and runs every 15 minutes. This is what to use on Vercel's Hobby
     plan, whose cron only fires once a day. It needs two repository secrets,
     `PUSH_DISPATCH_URL` and `CRON_SECRET`, and until both exist it succeeds
     while doing nothing rather than failing every quarter hour. The Actions tab
     also gives you a **Run workflow** button, which is the quickest way to test
     the whole path.
   - **Supabase** — `pg_cron` + `pg_net` calling the URL on a schedule.

Running the Vercel cron *and* the workflow together is harmless. The engine's own
gates decide whether anything is sent, so a second trigger cannot produce a second
notification — which is also why a delayed or duplicated Actions run costs
nothing.

#### Choosing the schedule

Two things make this less obvious than it looks.

**Vercel cron schedules are in UTC**, and `digestHour` is in the user's local
time. The committed `0 2 * * *` is 02:00 UTC — 07:30 IST, half an hour after the
default `digestHour` of 7.

**On a once-a-day schedule, the cron time *is* the delivery time.** `planDelivery`
refuses while `hour < digestHour`, so a single daily run that lands before the
digest hour produces nothing at all that day — there is no second attempt to catch
it. Hence the half-hour margin rather than aiming at exactly 07:00: a cron firing
a few minutes early would otherwise skip the whole day.

The committed value is deliberately Hobby-safe, because Hobby permits one run per
day and rejects anything more frequent **at deploy time**. On Pro, change it to:

```json
{ "crons": [{ "path": "/api/push/dispatch", "schedule": "*/15 * * * *" }] }
```

and the margin stops mattering — with runs every 15 minutes the engine's own gates
decide the timing, hour-gated rules fire close to their hour, and `digestHour`
means what it says.
7. In the app: bell → gear → **Enable system notifications**, then **Even when
   the app is closed**.

Call it often — every 15 minutes is reasonable. Frequency is not how often you
get notified; the engine's own gates decide that. A rare cron just means an
hour-gated rule fires up to an hour late.

**GitHub's schedule is best effort.** It delays scheduled runs under load and
skips some altogether, so a `*/15` workflow can run a handful of times a day
instead of 96, and go quiet for days. For dependable timing, use a scheduler
that keeps time: Vercel Cron on Pro, or Supabase `pg_cron` with `pg_net`, which
is free:

```sql
-- Run once in the Supabase SQL editor, with your own URL and secret.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule(
  'doordie-push-dispatch',
  '*/15 * * * *',
  $$ select net.http_get(
       url := 'https://YOUR-APP/api/push/dispatch',
       headers := jsonb_build_object('Authorization', 'Bearer YOUR-CRON-SECRET'),
       timeout_milliseconds := 30000
     ) $$
);
```

Keep the secret out of the repository: paste it in the SQL editor only.

### Operational notes

- A send failing with **404 or 410** means the push service has retired that
  endpoint, and the row is deleted. Every other failure is treated as transient
  and the device kept — otherwise one bad afternoon would unsubscribe everybody.
- The log only advances if at least one device accepted. Recording a send that
  failed everywhere would burn the day's cap on a notification nobody saw.
- Regenerating the VAPID keys silences every existing subscription. Browsers
  reject a push signed by a key they did not subscribe with.
- `subscribe` and `unsubscribe` take the user id from the **verified bearer
  token**, never from the request body, and the delete is scoped to that user as
  well as the endpoint.
- The server is a third sender alongside your Mac and your phone, and keeps its
  own count in `chronicle_push_log` — `notifyLog` in the browser is per-device and
  never synced, so sharing one would let one device silence another.

### iOS

Web push needs the app **installed** to the home screen (16.4+); a Safari tab
will never deliver. On macOS, Safari needs the site added to the Dock; Chrome and
Edge work once installed.

## Notes and caveats

- The engine imports nothing from `react` or `next`, and touches no browser
  global. It runs under plain `node`, which is how it is tested.
- `iOS` supports web push only for **installed** PWAs (16.4+), and only after
  the user adds the app to the home screen. Safari in a tab will never deliver.
- Read/dismiss state is keyed by notice id, and ids are stable by construction —
  but a rule that changes its id scheme will orphan its old read-state, which
  reads as "unread again", not as a crash. Treat an id format as an API.
- Nothing here writes to your data. A notification can suggest logging a
  revision; only you can log it.

### Sleeping now

When browser delivery is enabled, the scheduler can send a bedtime reminder
between 21:00 and midnight in the saved profile zone, or the selected
subscription zone when the profile has none. It respects the Life category
and Bedtime reminder switches, quiet hours, the daily cap, and the delivery
gap. The bedtime reminder is an individual notification even in digest mode.
A critical ordinary notification takes precedence. The 15-minute GitHub
schedule is best effort, and the once-daily Vercel fallback only sends bedtime
if its run lands in the eligible window.

Action buttons are used only when the service worker detects that the browser
supports them. **Sleeping now** uses the device's current subscription and a
scoped capability to request a single bedtime save. A body click, a browser
with no action buttons, or a failed request opens the Life Dashboard for
manual confirmation. **Later** dismisses the notification. This flow does not
queue background writes offline. No success is shown for an unconfirmed save.

Credentials expire at most seven elapsed hours after dispatch and are only usable
until 04:00 local time for the same night. The database uses the request receipt
time and verifies that the subscription still belongs to the same account.
See the [Phase 03 report](transformation/PHASE_03_REPORT.md) for platform verification.

### First study entry

After completing setup, a student with no recorded study hours, saved mock,
or explicit revision pass can see a first-entry reminder during the first
seven days. It uses the journal reminder hour and opens Daily Capture. It
is limited to one interruption during that window and respects the journal
mute, quiet hours and delivery controls. A synced meaningful entry removes
it from evaluation. Home can show the same guidance without browser
notification permission. Scheduled push filters suspended accounts and pauses
if the privacy-trimmed snapshot lookup is unavailable.
