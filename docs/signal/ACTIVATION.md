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
  Nothing existing is dropped or rewritten, and it is safe to run twice.
- The dispatch route runs SIGNAL for the accounts the setting names and the
  earlier dispatcher for everyone else, and behaves exactly as before on a
  database without the migration.
- Tests: unit, database (PGlite with every migration), the service worker, and
  13 end-to-end scenarios in a real browser. Screenshots at eight widths in all
  four themes are in `docs/signal/evidence`. The load test is in
  [BENCHMARK.md](BENCHMARK.md).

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
runs under load; that's expected for a fallback.

### Vercel Cron (last resort, daily)

`vercel.json` calls once a day (the Hobby plan's limit). Nothing to do.

## 5. Staff first

Admin → Platform settings → Notifications (SIGNAL) → Project SIGNAL: **Staff only**.

Accounts with an Admin Center role now get SIGNAL in the app and on their
devices; everyone else keeps the earlier notifications. On a staff account:

- the bell opens the new centre (All, Unread, Preparation, Updates);
- after a few days of use, the invitation to turn on device notifications;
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
never more than their old "most per day". Nobody's limits go up.

## Monitoring (Admin → Notifications)

| Figure | Healthy | Look into it when |
| --- | --- | --- |
| Schedulers | Supabase Cron Running | Late or Stopped for more than 10 minutes |
| Waiting to send, oldest | Under 5 minutes | Over 15 minutes: a scheduler isn't calling, or the queue is too large for the cadence ([BENCHMARK.md](BENCHMARK.md)) |
| Accounts due now, oldest | Under 5 minutes | Over 15 minutes |
| Accepted this week | Above 90% | Below 80% |
| Why pushes didn't go | Mostly "Subscription ended" | Any "Signature refused (401/403)": the VAPID keys don't match the subscriptions' (were they changed?) |
| Devices failing | Few | Growing quickly |

## Rollback

Project SIGNAL: **Nobody**. Takes effect at the next scheduler call:

- every account is back on the earlier notifications at once;
- the bell, the notifier and Settings are as before in every open app (they
  hear of the change immediately);
- SIGNAL's queue stops being sent; anything still in it expires on its own;
- nothing is deleted: turning SIGNAL on again carries on from its records.

The migration itself never needs undoing. If a scheduler misbehaves, unschedule
it (above); the others keep running.

## What is assumed

- **Project NEXUS** (#121) merged into main during this work and is merged
  into this branch; it needs nothing from this guide. How the two fit is in
  [ARCHITECTURE.md](ARCHITECTURE.md#other-modules).
- Web Push needs a secure origin and a supported browser. On iPhone and iPad it
  needs iOS 16.4 or later and the app added to the Home Screen.
- No email, no SMS, no new paid service, no new dependency.
