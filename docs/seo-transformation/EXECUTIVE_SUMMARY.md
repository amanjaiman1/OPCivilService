# Executive summary

**Audit date:** 1 December 2026. **Branch:** `feat/comprehensive-seo-transformation`.

## Why DoOrDie can't be found

The live site is **not blocked**. `https://itsdoordie.site` answers `200` to
browsers, Googlebot and Bingbot user agents alike, says `index, follow`, has
correct canonicals, a valid robots.txt and sitemap, real server-rendered
content, and scores 98–100 in mobile Lighthouse.

It can't be found because:

1. **It is new and unlinked.** Public since 17 November 2026 (two weeks), with
   no links from other sites found. Google discovers such a site mainly through
   Search Console, and whether the sitemap was submitted or indexing requested
   can only be seen there.
2. **The name is a common phrase.** Searches for "DoOrDie" return a rap group,
   fight shorts, a film and the phrase's meaning; autocomplete for "doordie"
   suggests only "do or die". The home page put the brand last in its title and
   left it out of its H1.
3. **`www.itsdoordie.site` served a full duplicate** of every page with a `200`,
   splitting signals between two hosts.

## What this branch does

- **One canonical address.** `www` now redirects (308) to the apex; the
  canonical origin is pinned to `https://itsdoordie.site` on Vercel instead of
  Vercel's "shortest domain", and a production build with a bad
  `NEXT_PUBLIC_SITE_URL` stops instead of publishing it. Previews and
  `*.vercel.app` hosts send `X-Robots-Tag: noindex` on every response.
- **A brand-first home page.** Title "DoOrDie – Free UPSC Study Tracker &
  Preparation Planner", H1 "DoOrDie: your complete UPSC preparation tracker",
  four plain answers (who it's for, what it costs, where it works, who runs it),
  and structured data that names the site "DoOrDie UPSC" as an alternate.
- **A reliable sitemap and pages.** Database failures no longer empty pages or
  turn them into 404s; the sitemap reads every entry and always lists the
  static pages; the empty changelog is noindex until it has entries.
- **New, useful pages.** A mock test tracker page, a Prelims score and negative
  marking calculator with UPSC's exact one-third rule, and a guide to keeping a
  mistake notebook, linked into the existing pages.
- **Page-specific social cards** for every feature page, tool and guide.
- **Analytics that work.** Clicks and tool use now reach Tag Manager (they never
  did), after consent and on public pages only.
- **Regression prevention.** An SEO audit with local, preview and production
  modes, mobile Lighthouse thresholds, 40 new unit tests, and a GitHub workflow
  that checks every pull request, every preview and the live site daily.

All 401 unit tests, the database tests and the 24 browser scenarios pass. The
local audit of the branch reports 0 failures and 0 warnings across 29 pages.

## What the owner needs to do

In order (details in [`OWNER_ACTION_CHECKLIST.md`](OWNER_ACTION_CHECKLIST.md)):

1. Review the new pages and guide, merge, and set Vercel's `www` → apex redirect.
2. Set up the Search Console **Domain** property, submit the sitemap, and
   request indexing of the home page and main pages.
3. Import the site into Bing Webmaster Tools.
4. Add Tag Manager triggers for the new events.
5. Create official "DoOrDie UPSC" profiles and start the disclosed, helpful
   outreach in [`OFF_PAGE_STRATEGY.md`](OFF_PAGE_STRATEGY.md).

## What can't be promised

Indexing and rankings are Google's decisions. This work removes every
technical obstacle found and makes the site's identity unambiguous; whether and
when it ranks depends on Google, on links other sites give it, and on what
competitors publish. Progress will be visible in Search Console at the 30, 60
and 90-day reviews in [`SEO_MONITORING_GUIDE.md`](SEO_MONITORING_GUIDE.md).

## Documents

| Document | What it covers |
| --- | --- |
| [`FINDINGS_REGISTER.md`](FINDINGS_REGISTER.md) | Every finding, its evidence and status |
| [`PRODUCTION_INDEXING_AUDIT.md`](PRODUCTION_INDEXING_AUDIT.md) | DNS, TLS, redirects, headers, crawler simulations, search visibility |
| [`TECHNICAL_SEO_AUDIT.md`](TECHNICAL_SEO_AUDIT.md) | Canonicals, directives, sitemap, rendering, before and after |
| [`KEYWORD_RESEARCH.md`](KEYWORD_RESEARCH.md) · [`KEYWORD_MAPPING.md`](KEYWORD_MAPPING.md) | Evidence by cluster; one intent per URL |
| [`COMPETITOR_ANALYSIS.md`](COMPETITOR_ANALYSIS.md) | Who ranks and where DoOrDie can honestly win |
| [`CONTENT_STRATEGY.md`](CONTENT_STRATEGY.md) | Page-by-page review, new pages built and rejected, editorial process |
| [`INTERNAL_LINKING_REPORT.md`](INTERNAL_LINKING_REPORT.md) | Link graph, depth, content links |
| [`STRUCTURED_DATA_REPORT.md`](STRUCTURED_DATA_REPORT.md) | JSON-LD by page, validation, what's absent and why |
| [`PERFORMANCE_REPORT.md`](PERFORMANCE_REPORT.md) | Lighthouse before and after, fonts, the film |
| [`OFF_PAGE_STRATEGY.md`](OFF_PAGE_STRATEGY.md) | Legitimate mentions and links, with sample messages |
| [`SEARCH_CONSOLE_SETUP.md`](SEARCH_CONSOLE_SETUP.md) · [`BING_WEBMASTER_SETUP.md`](BING_WEBMASTER_SETUP.md) | Owner-side setup, step by step |
| [`SEO_MONITORING_GUIDE.md`](SEO_MONITORING_GUIDE.md) | Automated checks, Tag Manager setup, metrics, report templates |
| [`TESTING_REPORT.md`](TESTING_REPORT.md) | Every command run and what couldn't be |
| [`OWNER_ACTION_CHECKLIST.md`](OWNER_ACTION_CHECKLIST.md) | The owner's to-do list |
| [`ROLLBACK_PLAN.md`](ROLLBACK_PLAN.md) | How to undo any part |
| [`90_DAY_GROWTH_PLAN.md`](90_DAY_GROWTH_PLAN.md) | The next three months |
| [`FINAL_REPORT.md`](FINAL_REPORT.md) | Acceptance criteria and evidence |
