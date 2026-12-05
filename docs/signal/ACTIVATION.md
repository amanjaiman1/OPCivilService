# Project SIGNAL: activation

Everything ships switched off. Until step 5, students see the earlier
notifications exactly as before, and SIGNAL sends nothing.

| | Step | Who |
| --- | --- | --- |
| 1 | Code, migration, tests, this guide | Done (this pull request) |
| 2 | Apply the migration | Owner |
| 3 | Environment variables | Owner |
| 4 | Schedulers | Owner |
| 5 | Staff first | Owner |
| 6 | Real devices | Owner ([DEVICE_CHECKLIST.md](DEVICE_CHECKLIST.md)) |
| 7 | Everyone | Owner |

## 1. Done in this pull request

- `supabase/migrations/20261230120000_signal.sql`: additive only. New tables,
  six nullable columns on `chronicle_push_subscriptions`, functions, triggers.
  Nothing existing is dropped or rewritten, and it is safe to run twice (the
  database tests apply every migration twice).
- The dispatch route runs SIGNAL for the accounts the setting names and the
  earlier dispatcher for everyone else, behaves exactly as before on a
  database without the migration, and sends nothing when it can't tell which
  is which ([below](#if-the-rollout-cant-be-read)).
- Every queued push is checked again before it is sent
  ([Delivery safety](#delivery-safety)).
- Existing accounts are invited once to Smart mode, and the dashboard has a
  compact card for a device that isn't connected
  ([What students see](#what-students-see)).
- Tests: unit, database (PGlite with every migration), the service worker, and
  21 end-to-end scenarios in a real browser. Screenshots in all four themes
  are in `docs/signal/evidence`. The load test is in
  [BENCHMARK.md](BENCHMARK.md). Results are [at the end](#verification).

## 2. Apply the migration

Supabase Dashboard → SQL Editor → paste
`supabase/migrations/20261230120000_signal.sql` → Run. Or, with the CLI,
`supabase db push`.

Check: Admin → Notifications opens and shows "SIGNAL serves: Nobody".

## 3. Environment variables (Vercel → Settings → Environment Variables)

These already exist if background push works today:

| Name | What |
| --- | --- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | The push keys (`npx web-push generate-vapid-keys`). Keep the existing ones: new keys invalidate every subscription. |
| `CRON_SECRET` | The schedulers' shared secret: 32 or more random characters |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only, as today |

No new variables. Redeploy after changing any of them.

## 4. Schedulers

The dispatcher runs whatever calls it, through the same database claims, so
two schedulers calling at the same moment never send twice. Run Supabase Cron
as the primary and keep the others as fallbacks.

### Supabase Cron (primary, every 2 minutes)

Dashboard → Database → Extensions: enable `pg_cron` and `pg_net`. Then in the
SQL Editor (replace the domain and the secret):

```sql
-- The secret stays in Vault, never in the job's text.
select vault.create_secret('<the CRON_SECRET value>', 'signal_cron_secret');

select cron.schedule(
  'signal-dispatch',
  '*/2 * * * *',
  $$
  select net.http_post(
    url := 'https://<your-domain>/api/push/dispatch?source=supabase',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'signal_cron_secret')
    ),
    timeout_milliseconds := 60000
  );
  $$
);
```

Supabase documents this pattern (pg_cron with pg_net, secrets in Vault) in
[Scheduling Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions);
the `net.http_post` signature is in the
[pg_net README](https://github.com/supabase/pg_net/blob/master/README.md).
Supabase Cron runs in UTC, which doesn't matter here: SIGNAL works out each
account's own time.

Check after a few minutes: Admin → Notifications → Schedulers shows Supabase
Cron as Running. Responses are in `net._http_response`; job runs in
`cron.job_run_details`. To stop it: `select cron.unschedule('signal-dispatch');`

### GitHub Actions (fallback, every 15 minutes)

`.github/workflows/push-notifications.yml` already exists. With the repository
secrets `PUSH_DISPATCH_URL` (`https://<your-domain>/api/push/dispatch`) and
`CRON_SECRET` set, it calls with `?source=github`. GitHub may delay scheduled
runs under load; that's expected for a fallback. A run fails (and GitHub says
so) whenever the dispatcher answers anything but 200.

### Vercel Cron (last resort, daily)

`vercel.json` calls once a day (the Hobby plan's limit). Nothing to do.

## 5. Staff first

Admin → Platform settings → Notifications (SIGNAL) → Project SIGNAL: **Staff only**.

Accounts with an Admin Center role now get SIGNAL in the app and on their
devices; everyone else keeps the earlier notifications. On a staff account:

- the bell opens the new centre (All, Unread, Preparation, Updates);
- on the dashboard, the card to turn on notifications on a device that isn't
  connected; elsewhere, after a few days of use, the invitation sheet;
- a staff account saved before SIGNAL is invited to Smart mode once, about
  30 seconds into a visit;
- Settings → Notifications → "Send a test" arrives, "Yes, it arrived" marks the
  device Confirmed;
- Admin → Notifications: the schedulers Running, deliveries accepted, nothing
  waiting for long.

Watch for a day or two (thresholds below). Then do the device checks.

## 6. Real devices

[DEVICE_CHECKLIST.md](DEVICE_CHECKLIST.md): iPhone (Home Screen app), Android
(Chrome and the installed app), a Mac, Windows. These need physical devices
and can't be run from the sandbox this was built in.

## 7. Everyone

Project SIGNAL: **Everyone**. Every account moves at once; the earlier
dispatcher stops running (it would have no one to serve).

Existing accounts keep their settings: their daily digest if it was on, and
never more than their old "most per day". Nobody's limits go up unless they
choose Smart mode themselves (next section).

## What students see

**New accounts** start on Smart: up to five a day, in the day's windows,
banners on, lock screens discreet. The dashboard card appears after their
first real record (a day logged, a revision, a goal, a planned activity, a
habit ticked; the habits and books every new account starts with don't
count), so the first useful session is when they're asked.

**Accounts saved before SIGNAL** keep exactly what they had, and are invited
once to Smart mode: a sheet comparing what they have ("One summary a day, at
07:00") with Smart ("Up to 5 a day, only when something is due").

| They tap | What changes |
| --- | --- |
| Switch to Smart mode | Smart, up to five a day, instead of the summary. Quiet hours, mutes, the summary hour and device settings stay as they were. |
| Keep my daily summary | Nothing, except that it's never offered again, on any device. |
| Not now, or close it | Nothing. Offered again on this device after 7 days, then 14, then 30. |

It isn't offered to an account with notifications off, or one that chose two
a day or fewer before SIGNAL (Smart would be more). It comes at a calm moment
(nothing open, nothing being typed, no other interruption in the last
minute), and at most one invitation sheet appears in a visit. Settings →
Notifications says the same above "How often", with the same switch.

**The dashboard card**, for a device that isn't connected: "Get reminders on
this device", with Turn on, Not now and Don't show again. It sits in the page
and blocks nothing; the browser's permission prompt appears only when Turn on
is tapped. Not now waits 3 days on this device, then 7, 14 and 30 (shared with
the sheet's "Maybe later"); Don't show again is for every device. On an iPhone
in Safari it shows how to add DoOrDie to the Home Screen instead; where the
browser allows notifications but this device's registration went missing, it
offers Reconnect, unless the student disconnected the device on purpose in
Settings. While it is on screen, the invitation sheet doesn't also appear on
the dashboard.

## Delivery safety

Nothing waiting in SIGNAL's queue is sent on the strength of how things were
when it was queued. Each delivery is checked against the database's current
records when it is claimed (a lease that ran out included), again at least
once a second while its batch is being sent, and again before a failed send
is retried (`signal_stop_reason`). What may no longer be sent is stopped, with
the reason recorded:

| Check | Stopped as | Control Room says |
| --- | --- | --- |
| The account is suspended | `suspended` | Account suspended |
| SIGNAL doesn't serve the account now (`signal_relay`) | `rollout` | No longer in the rollout |
| Notifications off, device notifications off, or this kind or category muted | `withdrawn` | Notifications turned off or muted |
| The device is signed in to another account | `reassigned` | Device signed in to another account |
| The push service retired the device | `gone` | (a failure: Subscription ended) |
| The event was withdrawn, or read, opened or dismissed anywhere, or a reminder put off | `cancelled` | Read, done or put off before it went |
| Past its time | `expired` | (a failure: Too late to be useful) |
| Six attempts used | `failed` | (the last failure's own class) |
| A test whose request never finished | `abandoned` | Test interrupted: never sent later |

**Turning notifications off** (or device notifications, or muting a kind)
stops what is queued or waiting for a retry in the same save, by a trigger on
the account's synced records. A push being handed to the push service at that
moment is left to finish and is recorded as it went (accepted, or failed); if
it failed, it is stopped rather than retried. What the push service has
already accepted can't be called back: Web Push has no way to recall a
message. The window is the send itself, and the worker's recheck keeps
anything not yet handed over out of it.

**Tests** a student asks for (Settings → Send a test) are sent at once by
their own request, whatever the rollout and settings, and never later by the
worker. An admin's "Send me a test" for a campaign ignores the admin's own
settings too, but reaches a device only while SIGNAL serves the admin's
account.

**Security notices** (kind `account`: today, the note that a device was
connected) are the account's own. They are recorded already read and ignore
the notification settings and mutes, since they aren't reminders; if one is
ever pushed, it still never goes to another account's device, a suspended
account, or an account outside the rollout.

### The rollout

Only the setting decides who SIGNAL serves, and changing it is enforced in the
database, not just at the next scheduler call:

| Change | What happens to what was waiting |
| --- | --- |
| Everyone → Staff only | Everything waiting for accounts without an Admin Center role is stopped in the same save. Staff accounts' carry on. |
| Staff only → Nobody, or Everyone → Nobody | Everything waiting is stopped in the same save. |
| Nobody → Staff only or Everyone | Nothing from before comes back: stopped stays stopped. New plans start from the records as they are now. |
| A role removed under Staff only | That account's waiting pushes are stopped at once; the earlier notifications serve it from their next pass. |

Plans and broadcasts being written at the moment of a change finish first and
are then stopped too (they share a lock with the change); plans that start
after it see the new setting. A worker that read "Everyone" before the change
plans only staff after it (the narrower of the two wins), and a plan worked
out for an account that has since left the rollout, or been suspended, isn't
written. A broadcast creates device pushes only for accounts SIGNAL serves
when it is sent; everyone in its audience keeps it in their history, and sees
it there once SIGNAL serves them.

### If the rollout can't be read

The dispatch route reads `signal_relay_mode` first, and how that read fails
decides what may run (`lib/signal/dispatch.ts`):

| The read | What runs | The call answers |
| --- | --- | --- |
| The function doesn't exist (the migration isn't applied: PostgREST's `PGRST202`, or Postgres's "function signal_relay_mode() does not exist") | The earlier dispatcher, for everyone, as before SIGNAL | As before |
| Any other failure (a timeout, a lost connection, a permission, an error inside the function, an answer it doesn't recognise) | Nothing: neither sender, and no turn is taken | 503, `relay: "unknown"`, and the reason in `error` |
| Nobody | The earlier dispatcher | 200 |
| Staff only | SIGNAL for staff; the earlier dispatcher for the rest | 200 |
| Everyone | SIGNAL | 200 |

The earlier dispatcher also doesn't run when it can't read the staff list
(under Staff only) or can't take its once-in-14-minutes turn: the call
answers 503 and says which. Each of these is logged on Vercel, recorded in the
scheduler's heartbeat when the database takes it (the Control Room shows the
reason in amber), and fails the GitHub Actions run. The next call tries
again.

## Monitoring (Admin → Notifications)

| Figure | Healthy | Look into it when |
| --- | --- | --- |
| Schedulers | Supabase Cron Running | Late or Stopped for more than 10 minutes, or a run says "Rollout unreadable" |
| Waiting to send, oldest | Under 5 minutes | Over 15 minutes: a scheduler isn't calling, or the queue is too large for the cadence ([BENCHMARK.md](BENCHMARK.md)) |
| Accounts due now, oldest | Under 5 minutes | Over 15 minutes |
| Accepted this week | Above 90% | Below 80% |
| Why pushes didn't go | Mostly "Subscription ended" | Any "Signature refused (401/403)": the VAPID keys don't match the subscriptions' (were they changed?) |
| Stopped before sending | Mostly "Read, done or put off" | Many "No longer in the rollout" with the rollout unchanged, or many "Account suspended" |
| Devices failing | Few | Growing quickly |

## Rollback

Project SIGNAL: **Nobody**. Takes effect in the same save:

- every account is back on the earlier notifications;
- the bell, the notifier and Settings are as before in every open app (they
  hear of the change immediately);
- everything waiting in SIGNAL's queue is stopped (as "No longer in the
  rollout"), so turning SIGNAL on again never sends anything from before;
- nothing is deleted: turning SIGNAL on again carries on from its records.

The migration itself never needs undoing. If a scheduler misbehaves, unschedule
it (above); the others keep running.

## Verification

Run on this branch before review, against a throwaway Postgres (PGlite, with
every migration applied as Supabase's roles see it) and the local mock
Supabase:

| Check | Result |
| --- | --- |
| `npm test` (unit and database suites) | 1,556 passed, 0 failed |
| `tests/signal-safety.test.ts` (in `npm test`) | 19 passed: consent withdrawn while queued, retrying and in flight; the in-flight recheck; muted kinds; a settings change during planning; suspension; an expired lease read meanwhile, and one taken over with a new token (the old token and the old worker's answer refused); abandoned tests; security notices; four workers interleaving claims with one dying mid-send (one event per account, one delivery per device, each accepted once); Everyone → Staff only → Nobody → Everyone; a plan written after the rollout narrowed; a role removed; a push in flight when the rollout narrowed; broadcasts under each rollout; the Control Room's stopped figures; the settings check |
| `tests/signal-dispatch.test.ts` (in `npm test`) | 8 passed: missing function against every other failure; each rollout; the earlier dispatcher's staff list and turn |
| Same suite with the checks removed | Removing the claim's consent check, the rollout triggers, or the check on expired leases each fails 3 of those 19 tests |
| `npm run test:db` | Every SQL suite passed; the migrations applied twice |
| `tests/e2e/signal.e2e.mjs` | 21 of 21 scenarios passed |
| `tests/e2e/accounts.e2e.mjs`, `tests/e2e/admin.e2e.mjs`, `tests/e2e/release.e2e.mjs` | 24 of 24, 37 of 37, 20 of 20 |
| `npm run lint`, `npx tsc --noEmit`, `npm run check:classes`, `npm run build` | Clean |
| Load test ([BENCHMARK.md](BENCHMARK.md)) | 10,000 accounts due in the same minute: every push finished within 5 ticks (one worker) or 4 (two), no duplicates; the checks before each claim cost nothing measurable |

Not verified here, and needing the owner: real delivery to physical devices
([DEVICE_CHECKLIST.md](DEVICE_CHECKLIST.md)), Supabase Cron against the
production project, and the rollout on production data.

## What is assumed

- **Project NEXUS** (#121) merged into main during this work and is merged
  into this branch; it needs nothing from this guide. How the two fit is in
  [ARCHITECTURE.md](ARCHITECTURE.md#other-modules).
- Web Push needs a secure origin and a supported browser. On iPhone and iPad it
  needs iOS 16.4 or later and the app added to the Home Screen.
- No email, no SMS, no new paid service, no new dependency.
