# Project SIGNAL: load benchmark

How long SIGNAL takes to plan and send for 100, 1,000 and 10,000 accounts that
all become due in the same minute: a single-zone audience at the start of a
window of the day. This is the worst case for DoOrDie, whose students are
mostly in one time zone, so a window opening for one opens for nearly all.

```
node --import tsx scripts/signal-benchmark.ts                       # 100, 1,000 and 10,000
node --import tsx scripts/signal-benchmark.ts --sizes=10000 --workers=2
```

Raw results: [benchmark.json](benchmark.json) (one worker per scheduler call)
and [benchmark-two-workers.json](benchmark-two-workers.json). Run on 5 December
2026, Node 22.23, after the pre-merge hardening: every delivery is now checked
against the account, the rollout, its settings and the event before it is
claimed, and the worker claims until a claim comes back empty. The figures are
within a few percent of the run before it, and take the same number of
scheduler calls at every size.

## What is real and what is simulated

Real:
- the migration's functions in Postgres: claims with `FOR UPDATE SKIP LOCKED`
  and leases, plan commits, per-device outcomes, retries, retirement;
- the privacy projection the dispatcher reads (`chronicle_dispatch_snapshots`);
- the rules engine, the planner and the policy;
- the worker tick with its time budgets (20 s of planning, 40 s in all, as on
  Vercel, whose limit is 60 s);
- realistic accounts: 20 days of journal, 30 revisions (some overdue), mistakes
  coming due, three habits, two goals (one due in two days), a Roadmap week, a
  mock 20 days ago. 1.5 devices per account.

Simulated:
- **The database is PGlite**: Postgres compiled to WebAssembly, in the same
  process as the worker, on one connection. Every call waits 25 ms first, for the
  round trip from Vercel to Supabase. Supabase's own Postgres will run the
  queries themselves faster; the round trip is a guess.
- **The push service is a wait** of about 120 ms per push (±40%). 1% of
  subscriptions are gone (410) and 2% of sends fail once (503) and succeed on
  the retry. Real push services vary.
- **The 2-minute cadence** is modelled: each tick stands for one scheduler call,
  and a retry due within two minutes is due for the next call. The benchmark
  doesn't wait the two minutes in between.

## Results

32 pushes in flight per worker (the default, raised from 16 after this
benchmark: 16 measured about 100 pushes a second, 32 about 170).

| Accounts | Devices | Every account planned | Every first push sent | Retries done | Planning | Sending | Planner per account |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 148 | 1.7 s | 1.7 s | next call (2 min) | 157 accounts/s | 130 pushes/s | 0.93 ms |
| 1,000 | 1,496 | 14.7 s | 14.7 s | next call (2 min) | 173 accounts/s | 169 pushes/s | 0.78 ms |
| 10,000 | 15,066 | 4 min 40 s (3 calls) | 6 min 26 s (4 calls) | 8 min (5 calls) | 177 accounts/s | 170 pushes/s | 0.72 ms |
| 10,000, two workers per call | 15,048 | 2 min 40 s (2 calls) | 4 min 2 s (3 calls) | 6 min (4 calls) | 276 accounts/s | 329 pushes/s | 0.84 ms |

Times are from the moment the window opened, with calls two minutes apart: a
result in the fourth call is three cadences plus the time into that call.
"Planning" and "Sending" are each phase's wall-clock throughput while it ran.
Device counts differ slightly between runs: the second device is given to
about half the accounts at random.

Every run, at every size:
- exactly one interruption planned per account, grouping what was due together;
- **no duplicate event and no duplicate delivery**, including with two workers
  claiming from the same queue at once;
- every gone subscription retired (151 of 15,066 at 10,000) and every 503
  retried once and accepted;
- an idle call, with nothing due, cost about 80 ms (three database calls).

### Database calls at 10,000 accounts (ms, with the 25 ms round trip)

| Call | p50 | p95 | Calls |
| --- | ---: | ---: | ---: |
| `signal_claim_accounts` (50) | 28 | 28 | 203 |
| `chronicle_dispatch_snapshots` (50) | 61 | 62 | 200 |
| `signal_plan_context` (50) | 27 | 28 | 200 |
| `platform_push_eligible_users` (50) | 26 | 26 | 200 |
| `signal_plan_commit` (50 plans, ~150 events, ~75 deliveries) | 109 | 114 | 200 |
| `signal_claim_deliveries` (100, each checked first) | 44 | 47 | 157 |
| `signal_finish_deliveries` (100) | 87 | 92 | 155 |

`signal_claim_deliveries` checks every candidate before taking it (the
account, the rollout, the settings, the device's owner, the event): 28 ms at
100 accounts, 40 ms at 1,000 and 44 ms at 10,000, against 32, 35 and 52 ms
before those checks, so their cost is within the run-to-run noise here. The
two extra claim calls per run are the empty claims that end each tick's
sending. The worker's second look while a batch goes out
(`signal_recheck_deliveries`) never ran: every batch of 100 was with the push
service within a second. With a slow push service it adds at most one call a
second per worker.

## What it means

- **Up to a few thousand accounts due at once, everything goes out within one
  scheduler call**, in seconds.
- **10,000 accounts due in the same minute take three calls to plan and four to
  send**, so the last first-attempt push leaves about six and a half minutes
  after the window opened, with one scheduler call every two minutes. A
  reminder is valid for its part of the day (two to three hours), so this is
  acceptable, but it is the limit to watch as the audience grows. A push that
  waits longer is still checked against the account's current settings and
  the rollout when its turn comes.
- **A second worker per call cuts it to about four minutes**, with no duplicates.
  That can be a second Supabase Cron job a minute apart, or the GitHub fallback
  overlapping: they share the queue through its leases.
- The planner itself is cheap (under 1 ms per account). The time goes to
  database round trips (plan commit is the largest) and to the push service's
  own latency, which concurrency hides.

## Not measured

- Supabase's real latency and connection limits, and Vercel's cold starts.
- The team's broadcasts at scale (`signal_campaign_fanout` inserts one event per
  account in one statement, and one delivery per consenting device).
- The earlier dispatcher (unchanged by this work).
- Real push services, real devices, real networks: see
  [DEVICE_CHECKLIST.md](DEVICE_CHECKLIST.md).
