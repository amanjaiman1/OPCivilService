# Final performance report

Measured in this sandbox on 3 December 2026. Sizes are Next.js's own route
table figures unless stated. Supersedes the measurements in
[FREE_TIER_AND_PERFORMANCE.md](FREE_TIER_AND_PERFORMANCE.md) and
[PHASE_03_REPORT.md](PHASE_03_REPORT.md).

## Production with Discover off: the cost of merging

Two builds with the same environment (the mock Supabase,
`NEXT_PUBLIC_SITE_URL=https://itsdoordie.site`, `VERCEL_ENV=production`):
`main` at `24813ef`, and this branch's final Phase 04 code.

| Route | `main` first load | This branch |
| --- | --- | --- |
| `/dashboard` | 348 kB | 351 kB |
| `/settings` | 375 kB | 375 kB |
| `/goals` | 397 kB | 397 kB |
| `/habits` | 368 kB | 370 kB |
| `/diary` | 347 kB | 349 kB |
| `/roadmap` | 379 kB | 381 kB |
| Shared by all | 104 kB | 104 kB |

Measured by file:
- `/dashboard`'s own JavaScript grows by 3.2 KB raw, 2.7 KB gzipped, in 26 files instead of 22.
- The app layout's segment grows by 5.7 KB raw, 2.5 KB gzipped.

What ships while Discover is off:
- the summary provider;
- the work-in-progress holds;
- the audit labels;
- Phase 02's sync merge rule for progress records.

The entry points (Home's card, Help's row, Product updates, the announcement
rules) are left out of the build (`gate.ts`). The client chunks contain none
of the catalog's text.

Where Discover is off, its addresses are rewritten to a 404 in the
routing configuration (D-02). That adds no middleware and no function.

## Where Discover is on

Measured on the Phase 03 preview build. Phase 04 changed only styles,
words and the validator on these pages, which doesn't change their size
noticeably.

| Measure | Value |
| --- | --- |
| Summary added to every app page | HTML +289 B gzipped, RSC +464 B gzipped (`/dashboard`) |
| `/discover` | 5.27 kB route JS, 371 kB first load |
| `/admin/releases` | 5.63 kB, 255 kB first load |
| `/admin/releases/[id]` | 19.5 kB, 272 kB first load |
| `/release-preview` | 3.57 kB, 195 kB first load |
| `/whats-new` | 242 B route JS, 114 kB first load; HTML 152 KB raw, 27.7 KB gzipped |
| Demonstrations, loaded only on "Try it" (gzipped) | Focus 8.3 KB, INTENT 6.5 KB, the diary 5.3 KB, the dock 3.3 KB, Daily Capture 3.3 KB, themes 2.5 KB, FLUID 2.3 KB, Echo's wrapper 1.0 KB, phone screenshots 0.6 KB |
| Images | 12 WebP files, 344,674 bytes in all, loaded lazily in the chapters that show them |

### Data sizes

| Item | Size |
| --- | --- |
| Manifest | 11,239 B |
| Frozen snapshot of a revision | 55,000 B |
| Public view | 17,628 B |
| Preview pages | 114,092 B |
| A student's progress record | about 150 B per release |
| Database with one release (PGlite) | releases table 80 KB, revisions 48 KB, figures 32 KB |

### At run time

- **Students:** no request of Discover's own. Progress rides the existing snapshot sync and is written only on an explicit action.
- **Updates:** no polling and no timer while nothing moves. Changes arrive on the existing live areas.
- **Samples:** a sample's clock runs on animation frames only while it is on screen and the page is visible.
- **Release Studio:** one request for the list; two for the editor; one check per pause in typing; one save per 10 seconds at most; one to publish.
- **Figures:** counted on request only.

### The figures scan

Counted from `chronicle_state` in PGlite, fresh and then cached:

| Students | Fresh | Cached |
| --- | --- | --- |
| 100 | 6 ms | 1 ms |
| 1,000 | 13 ms | 1 ms |
| 10,000 | 109 ms | 1 ms |

Real rows are larger than the test's, so a hosted scan will be slower. It
runs only when an administrator opens the figures.

## Caching

In live mode every app page's release summary is cached for a day, and every
Release Studio change students could see clears it at once. Five minutes
would have rebuilt every app page up to 288 times a day. If a build's
database read fails, entry points stay hidden until the next publication,
deploy, or a day.

## Not measured here

Real-device timings (Core Web Vitals) and hosted database latency. After
activation, watch Vercel Speed Insights, if enabled, and Supabase's query
performance page ([OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md)
step 17).
