# Final free-tier report

What Discover adds to the free plans at 100, 1,000 and 10,000 students.
Figures are estimates built from measurements in this sandbox
([FINAL_PERFORMANCE_REPORT.md](FINAL_PERFORMANCE_REPORT.md)) and stated
assumptions, dated 3 December 2026. None of this promises that any level of
use fits a free plan. Supersedes the estimates in
[FREE_TIER_AND_PERFORMANCE.md](FREE_TIER_AND_PERFORMANCE.md).

**While Discover is off in production, it adds nothing to any meter** except
the 2 to 3 KB of JavaScript on app pages
([FINAL_PERFORMANCE_REPORT.md](FINAL_PERFORMANCE_REPORT.md)).

## Plan limits used

| Plan | Allowance a month | Source |
| --- | --- | --- |
| Vercel Hobby | 100 GB Fast Data Transfer; 10 GB Fast Origin Transfer; 1,000,000 CDN requests; 1,000,000 function invocations; 4 hours of active CPU; 360 GB-hours of provisioned memory | [Vercel Hobby plan](https://vercel.com/docs/plans/hobby), updated 12 November 2026 |
| Vercel ISR | Measured in 8 KB read and write units. Phase 03 recorded about 200,000 write units for Hobby from Vercel's pricing page; the Hobby docs page doesn't list ISR. The paid rate is $4.00 to $6.40 per million write units | [ISR usage and pricing](https://vercel.com/docs/incremental-static-regeneration/limits-and-pricing), [regional pricing](https://vercel.com/docs/pricing/regional-pricing) |
| Supabase Free | 500 MB database; 5 GB egress plus 5 GB cached egress | As recorded in `docs/echo-focus-release/FREE_TIER.md`, checked 3 December 2026 |
| GitHub Actions | Free on standard runners for this public repository | The same file |

Hobby has no bill: when a limit is passed, the feature usually pauses until
30 days have gone by. Content from these sources was rephrased for
compliance with licensing restrictions.

## Estimates

Assumptions:
- Each student loads 30 app pages a day.
- Each student explores each release once.
- One release is published a month, with one correction.

| Meter | Per student or per release | 100 students | 1,000 | 10,000 | Allowance |
| --- | --- | --- | --- | --- | --- |
| Vercel transfer: the release summary on app pages | +0.46 KB per page | 0.04 GB a month | 0.4 GB | 4.1 GB | 100 GB |
| Vercel transfer: exploring a release (every chapter, every sample, every image) | at most about 0.7 MB per student, once | 0.07 GB | 0.7 GB | 7 GB | 100 GB |
| ISR writes | about 23,000 units a month, whatever the number of students | 23,000 | 23,000 | 23,000 | About 200,000 (see above) |
| Function invocations | page rebuilds (at most one per app page a day) and Admin API calls | a few thousand | a few thousand | a few thousand | 1,000,000 |
| Supabase egress: the release itself | none: the server reads it, cached for a day | 0 | 0 | 0 | 5 GB |
| Supabase egress: progress through sync (typical, one other device downloads one 156 KB snapshot) | 156 KB per student per release | 16 MB | 156 MB | 1.6 GB | 5 GB |
| Supabase egress: progress, worst case (three sessions, 300 KB snapshots) | 900 KB | 90 MB | 0.9 GB | 9 GB | 5 GB |
| Supabase database: progress records | about 150 B per student per release | 15 KB | 150 KB | 1.5 MB | 500 MB |
| Supabase database: Release Studio | about 160 KB for a release, about 85 KB more per revision | under 1 MB a year | same | same | 500 MB |

How the less obvious rows are worked out:
- **Exploring a release:**
  - about 25 KB of Discover's own JavaScript;
  - about 110 KB of page data for the overview, 7 chapters and All changes;
  - 345 KB of images;
  - 33 KB of samples;
  - 150 KB for Echo's engine, if the student tries Echo's sample and hasn't used Echo before.

  Most students will open fewer chapters.
- **ISR writes:** Phase 03's estimate. App pages are rewritten at most once a day by the cache's one-day safety net, plus once per publication, so the count doesn't grow with students. That is about 12% of 200,000 units; at the paid rate it would cost about $0.09 to $0.15 a month.
- **Active CPU:** a few thousand page renders a month, at an assumed 50 to 200 ms each, use well under one of the 4 CPU-hours.

## Where it gets tight

At 10,000 students, Supabase egress is the limit. Ordinary sync is already
past the free plan at that scale: every change is downloaded by every other
device. Discover adds a one-off 1.6 to 9 GB in the month a release lands. To
keep Discover's share small:
- progress is written per chapter, never while a chapter plays;
- the sync engine coalesces writes;
- the release itself is read by the server, never by students' browsers.

At 100 and 1,000 students, every meter with a stated allowance stays under a
fifth of it.

## What to watch after activation

- **Vercel → Usage:** Fast Data Transfer, ISR writes, function invocations.
- **Supabase → Usage:** egress, database size.

[OWNER_DEPLOYMENT_GUIDE.md](OWNER_DEPLOYMENT_GUIDE.md) step 17 lists the
thresholds to act on.
