# GENESIS — performance

Home before (`main` at `24813ef`) and after, measured the same way on comparable builds.

- **Builds**: production builds (`next build`) of both trees against the local mock Supabase, with the same environment. The baseline is a git worktree of `main`.
- **Accounts**: synthetic. "Five months" is the interactive demo's sample; "two years" is the heavy dataset from `scripts/perf/dataset.ts`. The account's data is already on the device, as it is for a returning student.
- **Tools**: `scripts/genesis/perf.mjs` for the page loads and React commits. A small load probe for the chunk-by-chunk view and Daily Capture's first open: it signs in once, then reloads with the network throttled to 40 ms and 10 Mbps.
- **Raw results**: `docs/genesis/perf/before.json`, `before-offline.json` and `after.json`.

**Profiles** (as `scripts/perf/measure.mjs`):

- **Desktop**: 1440×900, no CPU slowdown, 40 ms RTT, 10 Mbps.
- **Mobile**: 412×823, 4× CPU slowdown, 150 ms RTT, 1.6 Mbps down.

The service worker was blocked for the timed loads and allowed for the offline check.

## JavaScript and CSS

| | Before | After | Change |
|---|---:|---:|---:|
| `/dashboard` route size (Next) | 21.9 kB | 26.5 kB | +4.6 kB |
| `/dashboard` First Load JS (Next) | 347 kB | 356 kB | +9 kB (+2.6%) |
| First-load JS files, gzip −9 | 22 files, 347,109 B | 24 files, 355,788 B | +8,679 B (+2.5%) |
| More insights (loaded on open, fetched while idle) | in the first load | 7,483 B gzip (22,034 raw) | out of the first load |
| CSS loaded with every app page (`(app)` layout) | 30,258 B, 6,122 gzip | 64,647 B, 13,118 gzip | +34,389 B, +6,996 gzip |

What the growth is:

- The Living Horizon's geometry and component.
- The Next Step Engine and Home's readers.
- My Habits' row, now drawn by Home itself instead of `HabitsPanel`.

The year heatmap, the donut and the mock and goal panels moved out of the first load into More insights.

**The CSS trade-off.** Home's two stylesheets (`genesis.module.css` and `living-horizon.module.css`, 7.0 kB gzipped together) load with the app's layout, not with the page. While they were the page's own stylesheet, every return to Home waited for it. The router can't show a page before its CSS has arrived, so returning to Home from another page took 917 ms on desktop and 960 ms on mobile, against 163–185 ms before.

Loaded with the layout, they cost 7 kB once, cached by the browser and the service worker. The return is 142–171 ms again (probe, three runs each). ASCEND's report lists the same fix for its route stylesheet as an option; here it was taken, because Home is where every visit starts.

## Loading Home

Median of five cold loads per profile and account. "Heading" is when Home's h1 appears; "Action" is when the dominant action is on screen (before: Log today's study; after: the next step's button). TBT is total blocking time.

| Profile, account | | Heading | Action | FCP | LCP | CLS | TBT | Long tasks (longest) | DOM nodes (in `main`) | JS downloaded | Heap |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desktop, five months | before | 844 ms | 919 ms | 212 | 212 | 0.001 | 17 ms | 2 (63 ms) | 1,542 (1,142) | 656 KB | 12.2 MB |
| | after | 846 ms | 898 ms | 212 | 212 | 0.001 | 0 ms | 0 | 930 (537) | 697 KB | 11.2 MB |
| Desktop, two years | before | 892 ms | 961 ms | 212 | 212 | 0.001 | 45 ms | 2 (91 ms) | 1,541 (1,141) | 656 KB | 14.8 MB |
| | after | 897 ms | 950 ms | 216 | 216 | 0.001 | 22 ms | 1 (72 ms) | 939 (546) | 697 KB | 14.5 MB |
| Mobile, five months | before | 4,387 ms | 4,626 ms | 920 | 920 | 0 | 673 ms | 8 (232 ms) | 1,365 (1,138) | 665 KB | 13.5 MB |
| | after | 4,389 ms | 4,563 ms | 964 | 964 | 0 | 464 ms | 6 (183 ms) | 775 (537) | 617 KB | 10.8 MB |
| Mobile, two years | before | 4,580 ms | 4,787 ms | 960 | 960 | 0 | 831 ms | 11 (312 ms) | 1,367 (1,139) | 661 KB | 15.0 MB |
| | after | 4,581 ms | 4,757 ms | 984 | 984 | 0 | 640 ms | 9 (260 ms) | 784 (546) | 617 KB | 14.6 MB |

**Reading it:**

- Home appears at the same moment.
- Its action is usable 20–60 ms sooner.
- On the slowed phone the main thread is blocked 191–209 ms less (−23% to −31%), because Home builds less than half the DOM.
- LCP is the same element's paint in both: the greeting before, the greeting or the next step's text after. The landscape is an SVG behind it and is never the largest paint.
- "JS downloaded" counts every script fetched within the settle window, including idle prefetches. That is why it rose on desktop (+41 KB: More insights and the app's warm pages, fetched while idle) and fell on mobile (−48 KB).

## Using Home

Counted in the same production build through a stand-in React DevTools hook: commits and components rendered, not their duration. Interaction latency comes from the Event Timing API.

| | Before | After |
|---|---|---|
| A minute on Home, untouched | desktop 5 commits, 21 components; mobile 3 commits, 9 | desktop 5 commits, 10 components; mobile 3, 8 |
| A habit check-in on Home | desktop 5 commits, 107 components, longest interaction 64 ms; mobile 105 components, 152 ms | desktop 5 commits, 160 components, 56 ms; mobile 160 components, 136 ms |
| Back to Home from another page | desktop 8 commits, 505 components, 167 ms; mobile 402 components, 753 ms | desktop 7 commits, 394 components, 154 ms; mobile 306 components, 667 ms |
| Daily Capture's first open from Home (probe, four runs) | 452–890 ms | 431–875 ms |
| Daily Capture, later opens | 167–207 ms (desktop), 86–89 ms (phone) | 151–154 ms, 71–74 ms |

**A check-in renders more components** (107 to 160): Home's next step reads the habits, so Home's model is recomputed and the zones redraw. Only today's habits and the next step are recounted; the journal-based figures, the 14 days and the Moments are memoised on their own slices and don't recompute. The interaction itself got quicker on both profiles.

**Nothing ticks.** The phase of the day has one timer, set for the next boundary (05, 07, 12, 17 or 21 o'clock) and re-checked when the tab comes back, so a minute on Home renders nothing new (the commits counted are the app's own). The landscape's motion is CSS: opacity, transform and one stroke offset. It runs once per visit and never loops, so there's no animation work while Home is still or hidden.

**Daily Capture's first open** is bimodal in both builds: about 450 ms or about 860 ms, depending on whether the app's idle prefetch has already fetched Daily Capture's code when the button is pressed. GENESIS lands on the slow side more often:

- Probe runs: 3 of 4 after, against 1 of 4 before.
- Evidence runs: 869 ms against 442 ms on the computer; 433 against 442 on the phone.

The cause wasn't investigated further; it is listed in the final report's known limitations. Later opens are quicker than before.

## Offline

| | Before | After |
|---|---|---|
| Reload Home with the network off | opens | opens |
| Leave Home and come back, offline | works | works |
| More insights, offline | (in the first load) | opens: its code was fetched while idle and kept by the service worker |

## Not measured

- Real devices; Safari and Firefox.
- A cold first visit with an empty cache on a real 4G network: the lab profile is an approximation.
- Long sessions beyond the one-minute idle check.
- React render durations: the production build doesn't report them; only a profiling build would.
