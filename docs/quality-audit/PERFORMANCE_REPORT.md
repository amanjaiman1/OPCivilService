# Performance and resource report

All numbers are from this sandbox (Linux, Node 22, Playwright Chromium headless, local production builds against the mock Supabase). They compare builds on the same machine; they are not field data. Earlier phases' Lighthouse and navigation probes are in `docs/perf/` and `docs/performance-*.md` and were not repeated.

## Measured changes

### Idle work per page (QA-006)

Three simulated minutes with nobody touching the page (Playwright clock), demo account, 1440 × 900. Baseline = `d3907d0` built separately; after = this branch.

| Page | 60-second intervals running | React commits in 3 idle minutes | DOM mutations in `<main>` |
| --- | --- | --- | --- |
| Roadmap | 4 → 2 | 12 → 6 | 0 → 0 |
| My Habits | 4 → 2 | 12 → 6 | 18 → 0 |
| Study Coach | 3 → 2 | 9 → 6 | 0 → 0 |
| Home | 4 → 2 | 12 → 6 | 18 → 0 |

The removed timers were per-component `useNow(60_000)` clocks used only to read the date. Each redrew its subtree every minute; on Home and My Habits that replayed the SVG path animation of the habit rings (`pathLength`, `stroke-dasharray`, `stroke-dashoffset`) six times a minute. The two intervals left (in the demo) are the morning check-in gate and the notification engine's tick, which need the time of day; a signed-in account adds the presence heartbeat.

### Bundle

First Load JS per route, baseline → final production build: unchanged or up by 1 kB (`/dashboard` 337 → 337 kB, `/journal` 361 → 361 kB, `/settings` 360 → 360 kB, `/revision` 231 → 232 kB, `/goals` 320 → 321 kB, `/books` 223 → 224 kB; shared 104 kB). The kilobyte is the entry guides' text, which ships with the top bar's guide button. No runtime dependency was added; the rest of the new code is server-side (dispatcher, validators) or a few hundred bytes of hooks.

### Rendering

Every page is still prerendered and edge-cached. The Content Security Policy is a static header from `next.config.mjs`; a nonce-based policy would have made every page render per request (QA-020).

### Push dispatch (QA-005)

Not measured against real push services (none reachable from here). By construction: sends go 8 accounts at a time instead of one device at a time, so wall time for N devices drops by up to about 8× for the network-bound part; reads are paged (1,000 rows) and per-batch (100 accounts), so the largest request URL holds 100 ids (about 3.7 KB) rather than every subscriber's; and a pass stops starting batches at 40 s. The fakes-based test checks the concurrency cap (peak 4 with a limit of 4).

## Reviewed, no change needed

| Area | Finding |
| --- | --- |
| Sync traffic | Version-only head checks; full snapshot only when the version moved; debounced saves (2 s, at most 10 s). Unchanged. |
| Landing page | 232 KB of HTML, 34 KB gzipped, of which the RSC payload is 128 KB raw (normal for the App Router). The hero film (17 MB desktop, 7.8 MB 720p) loads `preload="none"` behind a priority poster and is skipped for reduced motion, Save-Data and slow connections, so it doesn't compete with first paint. |
| Service worker | Network-first documents with navigation preload; cache-first hashed assets. The asset cache now has a 400-entry ceiling (QA-013) instead of growing with every deploy. |
| Store subscriptions | No component subscribes to the whole store; selectors return stable slices. |
| Snapshot size | The heavy synthetic account is 1.8 MB serialized (`scripts/perf/dataset.ts`); notification evaluation on it took 8.2 ms in Phase 04. |

## Resource consumption (Supabase, Vercel)

- **Dispatcher egress:** unchanged per account (trimmed snapshots), now spread over batches; the response body is capped (at most 100 listed accounts).
- **Function time:** bounded at 60 s per pass, with the work cut off at 40 s.
- **Realtime and polling:** unchanged (receive-only private channels, no polling; foreground checks every 3 minutes while visible).
- **Storage:** unchanged.

## Not measured here

Real-device INP/LCP, a production Supabase's query plans at scale, push-service latency, and memory on low-end Android. These need staging and physical devices ([RELEASE_READINESS.md](RELEASE_READINESS.md)).
