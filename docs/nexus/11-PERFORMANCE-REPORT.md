# Project NEXUS · 11 · Performance

Measured on 5 December 2026 on this environment's machine: an Intel Xeon
Platinum 8488C with 8 cores, Node v22.23.4. Times are milliseconds, the
median of repeated runs. A mid-range phone is roughly four times slower than
one laptop core: `scripts/perf/compute-bench.ts` says so, and the mobile
profile in [performance-testing-guide.md](../performance-testing-guide.md)
uses a 4× CPU slowdown.

## Echo's new reading of the records

`npx tsx scripts/perf/nexus-bench.ts` (new). It uses the made-up accounts in
`scripts/perf/dataset.ts`, the same ones `compute-bench.ts` uses: "typical"
has 262 records, "heavy" has 1780. Each figure is the median of 15 runs after
one warm-up.

| Calculation | typical | heavy |
|---|---:|---:|
| Home: the greeting (learning memory) | 0.15 | 0.53 |
| Home: up to three suggestions | 0.55 | 2.08 |
| Home: Discover's examples | 0.05 | 0.56 |
| Recommendations, for 45 minutes of Focus | 0.28 | 1.11 |
| One answer (average over five questions) | 0.24 | 0.44 |
| A goal read from My Health (run km, a week) | 0.01 | 0.03 |
| Connected progress: every goal and habit, before and after one run | 0.19 | 0.57 |
| The offer to connect a hand-kept goal | 0.14 | 0.06 |

The home computes its greeting, suggestions and examples once when it opens,
and again only when the records change (`useMemo` on the record slices it
reads). On the heavy account that is about 3.2 ms together. An answer is
computed only when a question is sent. Connected progress is computed when
the review or outcome is shown, and when ticks change.

## Echo's pipeline, before and after

`npm run echo:bench`, run on `main` (7948cef) and on this branch on the same
machine within minutes of each other. Cold caches: a fresh copy of the
account for each run, 30 runs.

The demo sentence:

| Account | Records | `main` median | branch median | `main` p95 | branch p95 |
|---|---:|---:|---:|---:|---:|
| small | 127 | 4.06 | 4.17 | 7.06 | 6.43 |
| medium | 197 | 3.82 | 4.00 | 5.91 | 5.84 |
| large | 1822 | 13.18 | 13.13 | 16.57 | 14.20 |

Phase 03's ten-clause demo (10 proposals across 5 modules):

| Account | Records | `main` median | branch median | `main` p95 | branch p95 |
|---|---:|---:|---:|---:|---:|
| small | 132 | 5.65 | 6.12 | 8.61 | 9.56 |
| medium | 202 | 5.47 | 5.72 | 8.82 | 7.82 |
| large | 1827 | 15.15 | 15.76 | 24.54 | 18.21 |

The differences are within run-to-run variation. An earlier run on this
branch measured the medium demo sentence at 3.52 ms and this one at 4.00 ms.
Interpretation accuracy is unchanged: 100% on both corpora, on both builds.

## Page JavaScript

The route table from `next build`, for production builds of `main` (7948cef)
and of this branch (7e2f6f4). Both were built without Supabase settings,
where Echo is offered in the demo. "First load" is everything a first visit
to the route downloads, compressed, as Next reports it.

| Route | `main`: route / first load | Branch: route / first load | First load change |
|---|---|---|---|
| `/dashboard` | 28.8 kB / 368 kB | 36.5 kB / 370 kB | +2 kB |
| `/goals` | 64.6 kB / 401 kB | 67.2 kB / 407 kB | +6 kB |
| `/wellbeing` | 28.5 kB / 349 kB | 28 kB / 352 kB | +3 kB |
| `/subjects` | 16.9 kB / 241 kB | 14.5 kB / 243 kB | +2 kB |
| `/revision` | 12.1 kB / 246 kB | 9.24 kB / 250 kB | +4 kB |
| `/roadmap` | 82.4 kB / 385 kB | 79.6 kB / 387 kB | +2 kB |
| `/journal` | 251 B / 378 kB | 249 B / 380 kB | +2 kB |
| `/demo` | 197 B / 126 kB | 197 B / 126 kB | 0 |
| `/nexus-concepts` | — | 6.71 kB / 120 kB | new; a 404 in production unless enabled |
| Shared by all | 105 kB | 104 kB | −1 kB |

Where the extra kilobytes most likely come from. This is read from the
imports; no bundle analysis was run:

- The Goals Engine grew: 11 metrics, the category rule, and the reading rule.
  Every page that measures goals loads it.
- `/goals` also gained the category groups and the goal offers.
- Each page with an "Ask Echo" button loads the bridge and the button, two
  small files (86 lines together). Echo's own workspace still loads only when
  Echo is opened.

## What wasn't measured

- The size of Echo's lazily loaded workspace chunk (`npm run perf:bundle`
  would report it).
- Rendering time of the home on a real phone.
- Lighthouse or Core Web Vitals for the changed pages (`npm run perf:measure`
  and the Lighthouse script weren't run).
