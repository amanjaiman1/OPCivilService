# Google Search Console setup

The owner-side steps that let Google find, check and report on
`https://itsdoordie.site`. They need the Google account that owns the site and
access to the domain's DNS. Do them after this branch is deployed, in order.
About 30 minutes, then a few minutes a week.

Search Console shows what Google decided; it can't make Google index or rank
anything. Submitting a sitemap and requesting indexing ask for a crawl, nothing
more.

## 1. A Domain property (covers www, http and https)

The site carries a URL-prefix verification tag (`google-site-verification`
`VLuFtKkz…` in `src/lib/seo/config.ts`). Keep it: removing it un-verifies that
property. Add a Domain property as well, because it covers every host and
protocol in one place:

1. [Search Console](https://search.google.com/search-console) → property
   selector → **Add property** → **Domain** → `itsdoordie.site` → Continue.
2. Copy the `TXT` record it shows (`google-site-verification=…`).
3. Add it where the domain's DNS is managed:
   - DNS at Vercel (the domain uses Vercel's nameservers): Vercel → the team →
     **Domains** → `itsdoordie.site` → **DNS Records** → Add → type `TXT`,
     name `@` (or blank), value the copied string.
   - DNS at a registrar (GoDaddy, Namecheap, Hostinger…): its DNS page → add a
     `TXT` record, host `@`, the copied value, TTL default.
4. Back in Search Console → **Verify**. DNS can take minutes to hours; retry
   later if it fails. Leave the TXT record in place permanently.

## 2. Submit the sitemap

**Sitemaps** → "Add a new sitemap" → `https://itsdoordie.site/sitemap.xml` →
Submit. Expect **Success** and 29 discovered URLs once this branch is live (27
before it). "Couldn't fetch" usually clears on its own within a day; if not,
open the URL in a browser and check it returns XML.

## 3. Inspect the home page

**URL Inspection** → paste `https://itsdoordie.site/`:

| It says | Meaning | Do |
| --- | --- | --- |
| URL is on Google | Indexed | Note the date (step 8) |
| URL is not on Google: Discovered – currently not indexed | Known, not crawled yet | Request indexing (step 4); wait |
| URL is not on Google: Crawled – currently not indexed | Crawled, not chosen yet | Request indexing once; the off-site work matters more |
| URL is not on Google: Duplicate, Google chose different canonical | Google picked another URL | Check which (below); expected to be `www` before the redirect |
| URL is not on Google: Excluded by 'noindex' tag | Should never happen for `/` | Re-run `npm run seo:audit:production` and report it |
| URL is unknown to Google | Never seen | Request indexing; check the sitemap was submitted |

Then **Test live URL** → **View tested page**: the HTML should contain the H1
"DoOrDie: your complete UPSC preparation tracker", the screenshot should show
the page, and "Page availability" should say crawling and indexing are allowed.
This is the only check of what verified Googlebot receives.

## 4. Request indexing

From the URL Inspection result → **Request indexing**. There is a small daily
quota, so spread these over two or three days:

1. `https://itsdoordie.site/`
2. `/upsc-mock-test-tracker`, `/resources/upsc-negative-marking-calculator`,
   `/blog/upsc-mistake-notebook` (new)
3. `/features`, `/upsc-syllabus-tracker`, `/daily-study-tracker`,
   `/upsc-revision-tracker`, `/upsc-progress-tracker`, `/upsc-study-planner`
4. `/resources/upsc-prelims-2027-countdown`, `/resources/spaced-revision-calculator`

Request once per page. Repeating it doesn't speed anything up. Don't use the
Indexing API: it is only for job postings and livestreams.

## 5. Check the canonical Google chose

In each URL Inspection result → **Page indexing** → "User-declared canonical"
and "Google-selected canonical". Both should be the page's own
`https://itsdoordie.site/…` address. If Google selected a `www.` address,
that resolves once the www redirect is live and Google recrawls; request
indexing of the apex URL once.

## 6. The Pages report

**Indexing → Pages**, a week or two after steps 2–4. Expected groups:

| Reason | Expected for |
| --- | --- |
| Indexed | Public pages, growing over weeks |
| Excluded by 'noindex' tag | `/dashboard`, `/journal`, `/login`, `/signup` and the other app and sign-in pages; `/changelog` while it is empty |
| Page with redirect | `http://` and `www.` addresses, trailing-slash variants |
| Blocked by robots.txt | `/api/…` only |
| Not found (404) | Old or mistyped addresses only |
| Discovered / Crawled – currently not indexed | Some public pages at first; it should shrink |

Anything else (a public page with noindex, server errors, soft 404s, "Blocked by
robots.txt" outside `/api/`) is a problem: run `npm run seo:audit:production`.

After fixing an issue, open it in the report → **Validate fix**.

## 7. Security and manual actions

**Security & Manual Actions** → both pages should say *No issues detected*.

## 8. Record the baseline

Fill in the baseline table in
[`SEO_MONITORING_GUIDE.md`](SEO_MONITORING_GUIDE.md#baseline) on the day of
steps 3–6: indexed pages, the home page's status, impressions and clicks so far.

## Branded and non-branded queries

**Performance → Search results → + Add filter → Query → Custom (regex)**:

- Branded: matches `do ?or ?die|itsdoordie`
- Non-branded: doesn't match `do ?or ?die|itsdoordie`

Compare 28-day periods. Expect branded impressions first (people who heard of
DoOrDie), then long-tail non-branded ones (guides, tools), then head terms.

## 9. Link Analytics

**Settings → Associations** → link the GA4 property, if one is set up
([`SEO_MONITORING_GUIDE.md`](SEO_MONITORING_GUIDE.md)).

## Weekly, then monthly

- First four weeks: the home page's URL Inspection status and the Pages report,
  weekly.
- After that: the monthly routine in
  [`SEO_MONITORING_GUIDE.md`](SEO_MONITORING_GUIDE.md#monthly-routine).
