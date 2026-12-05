# Project SIGNAL: final report

SIGNAL rebuilds DoOrDie's notifications: one interruption policy for banners
and device notifications, a database queue with leases and per-device records,
banners inside the app, one notification centre, a simpler way to turn device
notifications on, checks and repair, and a Control Room in the Admin Center.
It ships switched off behind one platform setting, `signal_relay`
(off → staff → everyone).

- How it works: [ARCHITECTURE.md](ARCHITECTURE.md)
- Turning it on, monitoring, rolling back: [ACTIVATION.md](ACTIVATION.md)
- Load test: [BENCHMARK.md](BENCHMARK.md)
- What only a real phone can check: [DEVICE_CHECKLIST.md](DEVICE_CHECKLIST.md)

## Pre-merge hardening

Before merging, every queued push was made to prove it may still be sent, and
the rollout was made to hold for what was already queued:

- **Checked again before sending.** Each delivery is checked against the
  current records when it is claimed (a lease that ran out included), at most
  a second before it is handed to the push service, and before a failure is
  retried: the account not suspended, still in the rollout, its notification
  settings still allowing it, the device still its own, the event not
  withdrawn, read or expired. What fails is stopped with its reason, and the
  Control Room counts it under "Stopped before sending", apart from failures.
- **Turning notifications off** (or device notifications, or muting a kind)
  stops what is queued or waiting for a retry in the same save. A push being
  sent at that moment finishes and isn't retried; one the push service
  already accepted can't be recalled.
- **The rollout holds.** Narrowing it (Everyone → Staff only → Nobody), or
  removing a staff role, stops what waits for accounts it no longer serves in
  the same save, so widening it again never sends anything from before. Plans
  and broadcasts written at that moment are stopped too.
- **A fail-safe dispatcher.** Only the rollout function itself missing (the
  migration not applied) lets the earlier dispatcher serve everyone. Any other
  failure to read the rollout sends nothing, answers 503 and says why, rather
  than risk reaching an account twice.
- **Existing accounts** are invited once to Smart mode, with nothing changed
  until they choose; **devices not connected** get a compact card on the
  dashboard, which asks the browser only when tapped.

[ACTIVATION.md](ACTIVATION.md#delivery-safety) has the details.

## Verification

| Check | Result |
| --- | --- |
| Type-check (`tsc --noEmit`) | Clean |
| Lint (`npm run lint`) | Clean |
| Tailwind opacity guard (`npm run check:classes`) | Clean, 884 files |
| Unit tests (`npm test`) | 1,556 pass, 0 fail, NEXUS's included. SIGNAL's own: 117 (core 44, database 21, delivery safety 19, the dispatcher 8, the app's logic 16, the service worker 5, the Admin side 4) |
| Delivery safety with the checks removed | Removing the claim's settings check, the rollout triggers, or the check on expired leases each fails 3 of the 19 safety tests |
| SQL harness (`npm run test:db`) | Every suite passes, with the migration applied twice |
| SIGNAL end to end (`npm run test:e2e:signal`) | 21 of 21 scenarios, in Chromium against the mock Supabase |
| Accounts end to end (`npm run test:e2e`) | 24 of 24 |
| Admin Center end to end (`npm run test:e2e:admin`) | 37 of 37 |
| Echo and Focus runtime controls (`npm run test:e2e:release`) | 20 of 20 |
| Production build (`npm run build`) | Passes |
| Benchmark, 100 / 1,000 / 10,000 accounts | See below |

The SIGNAL scenarios: off by default (the app exactly as before); a due
reminder as a banner, once, recorded on the server, never read by going away
by itself; the centre's tabs and sections; banners waiting for a dialog;
"Later" for an hour on every device; acting on a banner reads it on another
device; the invitation's exact words and "Maybe later" (three days); the
iPhone's Home Screen guide; enabling (permission, the device registered, device
notifications on); a test through the server's real path; turning device
notifications off in Settings stopping a waiting push; the dashboard card in
all four themes, away from other pages, with Not now (three days) and Don't
show again (every device); a new account getting the card only after its first
record, and Turn on asking the browser only then; the Smart invitation coming
at a calm moment, closing it and "Keep my daily summary" changing no setting,
and "Switch to Smart mode" keeping quiet hours, mutes and the summary hour;
the dispatcher answering 503 and sending nothing while the rollout function
fails, then carrying on; the dispatcher's SIGNAL tick through the database
claims, with discreet lock-screen text and nothing planned twice; the Control
Room; the composer to one account by email, audited, seen once as a banner
and in Updates.

The browser's push service was replaced in those tests (headless Chromium has
none), so the subscriptions were made up. The sandbox could still reach
Google's push service, which answered 404/410 for them: SIGNAL recorded that,
retired those devices, and the app said "registration has ended. Reconnect
this device". That is the real failure path, verified; a real delivery to a
real phone is not, and is in the device checklist.

### Screenshots (`docs/signal/evidence`, 80 files)

- The banner at 320, 375, 390, 430, 768, 1024, 1440 and 1920 px in Light, Dark,
  Lavender and Crimson Liquid Glass: 32, each checked inside the window with no
  sideways scrolling; and the run's first banner.
- The notification centre at 390 and 1440 px in all four themes (8, checked the
  same way), and the settings in all four (8), plus a connected device's and
  an earlier account's (with its Smart mode callout).
- The dashboard card at 390 and 1440 px in all four themes (8, checked the same
  way), on the whole dashboard at both widths, and connected.
- The Smart invitation at 390 and 1440 px in all four themes (8, checked the
  same way), and after switching.
- The invitation sheet (desktop, phone, connected, iPhone Home Screen guide),
  the device after a test, a notification from the team as a banner.
- The Control Room at 1440 and 390 px (with what was stopped before sending,
  and the fail-safe run's reason), and the composer.

The fonts in the sandbox's browser have no "→", so "Settings → Notifications"
shows a box in place of the arrow in these pictures. Devices have the glyph.

### Benchmark

10,000 accounts due in the same minute, 1.5 devices each, against PGlite with
a simulated 25 ms database round trip and a simulated push service (~120 ms):

| | Every account planned | Every first push sent |
| --- | ---: | ---: |
| 100 accounts | 1.7 s | 1.7 s |
| 1,000 accounts | 14.7 s | 14.7 s |
| 10,000 accounts | 4 min 40 s | 6 min 26 s |
| 10,000, two workers per scheduler call | 2 min 40 s | 4 min 2 s |

Re-run after the hardening: the same number of scheduler calls at every size,
and the checks before each claim within the run-to-run noise. No duplicate
events or deliveries in any run, including two workers on one queue. An idle
scheduler call costs about 80 ms. The full method and its limits are in
[BENCHMARK.md](BENCHMARK.md).

## What changes with SIGNAL off

Nothing in what students receive, with these exceptions, all deliberate:

- **Gentler wording** in five reminders (revision overdue, mistakes to review,
  streak at risk, the mock reminder, the current affairs gap): the same facts
  without loss, blame or fear.
- **Roadmap habits are judged against the Roadmap in the app.** The app used to
  evaluate reminders with no Roadmap plans loaded, so a habit counting Roadmap
  work could be reported open after its activities were done. It now reads the
  plans; the server already did.
- **The reminder reader** (the dispatcher's privacy projection) also carries
  open Roadmap items dated two weeks back to four days ahead: ids, kinds,
  states and dates, never titles or notes. Only SIGNAL's rules read them.
- **The install banner** waits while a dialog is open.
- **Goals measured by finished Roadmap work** (a measure NEXUS added) are judged
  from the Roadmap in reminders too, whenever the plans are known.
- **The service worker** shows a push meant for an account not signed in on that
  browser (another person's on a shared computer, or after sign-out) as "You
  have a new notification. Sign in to DoOrDie to see it.", for every account.
- **New accounts** get SIGNAL's settings at onboarding (Smart, banners on,
  discreet lock screens). They are separate fields: the earlier dispatcher still
  reads its own digest and "most per day", unchanged.

SIGNAL's own rules (a habit's own reminder time as a reminder of its own,
Roadmap reminders, the mock reminder only for mock-takers, acknowledgements)
apply only where SIGNAL serves the account. The earlier engine is unchanged,
and a test holds it so.

## Decisions

- **One switch** for the app and the relay. With two, an account could get
  banners from SIGNAL and pushes from the earlier dispatcher, two budgets that
  don't see each other.
- **Event identity is the rules engine's notice id**, so read state survives
  every re-evaluation and every device agrees.
- **A plain Postgres queue** (`FOR UPDATE SKIP LOCKED`, leases) rather than
  `pgmq`: it runs everywhere the app's database does, including the PGlite the
  tests and the benchmark use.
- **On screen means no push**: with the app open and banners on, the server
  leaves routine reminders to the banner.
- **SIGNAL's settings are fields of their own**, so choosing in SIGNAL never
  changes what the earlier dispatcher does, and turning SIGNAL off restores it
  exactly.
- **The Admin side reuses existing permissions**: `analytics.read` for the
  Control Room, `announcements.manage` for the team's notifications.
- **The service worker's cache version is unchanged.** No cached file changed
  form; the worker file itself changed, which installs the new worker through
  the existing update flow.
- **Default concurrency 32** (from 16), after the benchmark.
- **Nothing queued is trusted.** Consent, the rollout and the account are
  read again at the moment of sending, rather than cached on the delivery;
  the benchmark shows the reads cost nothing measurable.
- **When unsure, send nothing.** A rollout that can't be read stops both
  senders for that call (503, with the reason) instead of falling back to the
  earlier dispatcher, which could reach an account SIGNAL also serves.
- **Smart mode is offered, never applied.** Accounts from before SIGNAL keep
  their summary and limits until they tap Switch.
- **A card on the dashboard rather than an onboarding step**, so onboarding is
  unchanged; a new account sees it in its first session with something
  logged.

## Assumptions and limits

- **Project NEXUS** (#121) was merged into main while this was being built.
  When the work started it was on neither main nor any pull request, so SIGNAL
  was given a narrow interface for it (`src/lib/signal/bus.ts`). NEXUS turned out
  to be read-only intelligence inside Echo, with no events to subscribe to;
  main is merged into this branch, every check was run again on the merged
  code, and SIGNAL's goal reminders now read NEXUS's new goal measures
  ([ARCHITECTURE.md](ARCHITECTURE.md#other-modules)).
- Web Push is at-least-once: a push service can accept a message and lose the
  answer. Tags and topics make a repeat replace the first on screen.
- iPhone and iPad: iOS 16.4 or later, with the app on the Home Screen.
- A surge of 10,000 accounts due at once takes several scheduler calls; a
  second worker halves it ([BENCHMARK.md](BENCHMARK.md)).
- No email, no SMS, no new dependency, no new paid service.

## For the owner

[ACTIVATION.md](ACTIVATION.md): apply the migration, schedule Supabase Cron
every two minutes, switch SIGNAL on for staff, run the
[device checklist](DEVICE_CHECKLIST.md), then everyone.
