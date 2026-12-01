# SEO monitoring guide

What to measure, where it comes from, how often to look, and the automated
checks that run without anyone looking. Real data only: where a cell below
says "record", it is filled in from Search Console or analytics on the day, not
estimated.

## The automated checks

| Check | When | Where to see it | A failure means |
| --- | --- | --- | --- |
| `local-build` job: types, lint, unit tests, `seo:audit:local` | Every pull request and push to `main` touching the public site | The PR's checks; the run summary has the report; the artifact has JSON and the link report | A regression in what the source produces (canonical, sitemap, metadata, structured data, links, budgets, privacy) |
| `preview` job: `seo:audit:preview` | Every successful Vercel preview | The deployment's check run | A preview could be indexed |
| `production` job: `seo:audit:production`, then `seo:lighthouse` | Daily at 09:00 IST, and on demand (Actions → SEO quality → Run workflow) | Email from GitHub on failure; the run summary; the artifact (30 days) | Something on the live site changed: DNS, TLS, redirects, robots.txt, the sitemap, a page's status or tags, or performance |

Reading a production failure: open the run → summary → **Failures**. Each line
names the check, the page and what was expected. Most likely causes and fixes:

| Check | Usual cause | Fix |
| --- | --- | --- |
| `hosts` | Vercel domain settings changed, or DNS | Vercel → Domains: `itsdoordie.site` primary, `www` → redirect |
| `robots`, `sitemap` | A deploy failed or the sitemap route errors | Vercel → Deployments → logs; look for `[sitemap]` |
| `status` | A page was removed or renamed without a redirect | Restore it or add a permanent redirect to its replacement |
| `indexing` | A noindex leaked onto a public page | Find the metadata change in the last merged PR |
| `canonical`, `social` | `NEXT_PUBLIC_SITE_URL` changed | Vercel → Environment Variables; redeploy |
| `structured-data` | A page's markup no longer matches the page | `src/lib/seo/schema.ts` |
| Lighthouse | A heavier script, image or font | Compare with the last good run's artifact |

## Tag Manager setup

Production loads Tag Manager `GTM-WMRWPLMS` on public pages after a visitor
allows analytics. Since this branch the site pushes these dataLayer events
(only after consent, only on public pages):

| Event | When | Parameters |
| --- | --- | --- |
| `virtual_page_view` | A public page opened without a reload (client-side navigation). The first page of a visit is counted by Tag Manager's own All Pages trigger | `page_path`, `page_title`, `page_location` (no fragment) |
| `cta_click` | Any element with `data-track` is clicked: sign-up buttons (`cta_hero`, `cta_header`, `cta_mocks`, `cta_article_<guide>`…), the demo button (`demo_start`), install (`install_header`) | `cta`, `link_url` (a path), `page_path` |
| `tool_use` | A free tool is first used (countdown, revision calculator copy/download, negative marking calculator, template print) | `tool`, `action` |

`sign_up` happens on the sign-in screens, where Tag Manager is not loaded (so a
container can never run next to a password field). Measure it with the direct
GA4 integration (`NEXT_PUBLIC_GA_MEASUREMENT_ID`) or count sign-ups in Supabase →
Authentication → Users.

In the Tag Manager container (owner action):

1. A **Google tag** (your GA4 measurement ID) on **Initialization – All Pages**.
2. A **GA4 Event** tag `page_view` on a **Custom Event** trigger
   `virtual_page_view`, with `page_location`, `page_path`, `page_title` as
   event parameters. Don't also add a History Change trigger, or client-side
   page views count twice.
3. GA4 Event tags `cta_click` and `tool_use` on Custom Event triggers of the
   same names, passing their parameters (Data Layer Variables `cta`,
   `link_url`, `page_path`, `tool`, `action`).
4. In GA4: Enhanced measurement → Page views → untick "Page changes based on
   browser history events"; mark `cta_click` with `cta` = `demo_start` and the
   sign-up CTAs as key events if wanted.
5. GA4 → Admin → Data filters: an **Internal traffic** filter for the owner's
   own IP addresses, and **Developer traffic** for Tag Assistant sessions.
6. Publish, then check with Tag Assistant; the site's CSP allows Google's
   documented hosts only (`next.config.mjs`).

Nothing personal is ever sent: no email, no journal content, no study record,
no health data. `tests/analytics.test.ts` fails if a `track()` call sends a
parameter outside the allowed list.

## Metrics

| Metric | Source | Cadence |
| --- | --- | --- |
| Indexed public URLs (of 29) | Search Console → Pages | Weekly for a month, then monthly |
| Exclusions by reason | Search Console → Pages | Monthly |
| Home page index status, Google-selected canonical | URL Inspection | Weekly for a month |
| Impressions, clicks, CTR, average position | Search Console → Performance | Monthly, 28-day periods |
| Branded vs non-branded | Performance, regex `do ?or ?die\|itsdoordie` | Monthly |
| By cluster (syllabus, revision, mocks, planning, consistency) | Performance → Pages, grouped by URL | Monthly |
| Organic landing pages and sessions | GA4 → Reports → Landing page, filtered by Organic Search | Monthly |
| Organic demo starts | GA4 → `cta_click` where `cta` = `demo_start`, Organic Search | Monthly |
| Organic sign-ups | GA4 `sign_up` (direct GA4 only) or Supabase users by date | Monthly |
| Core Web Vitals (field) | Search Console → Core Web Vitals | Monthly, once data exists |
| Crawl and sitemap errors | Search Console → Sitemaps, Settings → Crawl stats | Monthly |
| Referring domains | Search Console → Links; Bing → Backlinks | Monthly |

## Baseline

Fill in on the day Search Console setup is done (after this branch deploys).

| Measure | Value | Date |
| --- | --- | --- |
| Domain property verified | record | |
| Sitemap status, discovered URLs | record | |
| Home page: URL Inspection status | record | |
| Indexed public URLs | record | |
| Impressions and clicks, last 28 days | record | |
| Branded / non-branded impressions | record | |
| Referring domains (Search Console → Links) | record | |
| Lab Lighthouse mobile, home (from the `production` job) | 98 performance before this branch | 1 Dec 2026 |

## Reporting template (30, 60 and 90 days)

Copy this block into a new file under `docs/seo-research/` at each checkpoint
(`report-2027-01.md` and so on). Compare with the previous one, not with a
target: there is no baseline yet to set targets from.

```markdown
# SEO report — <date> (<30 | 60 | 90> days after the transformation deploy)

## Indexing
- Indexed public URLs: <n> of <total> (was <n>)
- Home page: <status>; Google-selected canonical: <url>
- New exclusions and their reasons: <…>

## Search performance (last 28 days vs previous 28)
| | Impressions | Clicks | CTR | Avg. position |
| --- | --- | --- | --- | --- |
| All | | | | |
| Branded | | | | |
| Non-branded | | | | |

Top 10 queries and top 10 pages: <paste>

## Clusters
| Cluster | Pages | Impressions | Clicks | Notes |
| --- | --- | --- | --- | --- |

## Conversion (GA4, organic only)
- Organic landing sessions: <n>; demo starts: <n>; sign-up CTA clicks: <n>; sign-ups: <n>

## Page experience
- Core Web Vitals (field): <good / needs improvement / poor, or "not enough data">
- Lab (latest production job): <scores>

## Links
- Referring domains: <n> (new: <list>)

## Decisions for the next period
- <what to write, fix or drop, and why, from the numbers above>
```

## Monthly routine

About 30 minutes:

1. Read the last week's `production` job results (green or not).
2. Search Console → Pages: anything public not indexed, and why.
3. Performance: queries with impressions but few clicks → rewrite that page's
   title or description; a page ranking for a query it doesn't answer → add a
   section or note it in the keyword map; two pages for one query → make one the
   answer.
4. Core Web Vitals, once there is data.
5. Supabase and Resend usage (more sign-ups use the free plans' limits; see
   [`../SEO_SETUP_GUIDE.md`](../SEO_SETUP_GUIDE.md#free-plan-limits-to-watch)).
