# Technical SEO audit

The site's technical SEO before and after this branch, area by area. Production
facts are from 1 December 2026
([`PRODUCTION_INDEXING_AUDIT.md`](PRODUCTION_INDEXING_AUDIT.md)); "after" facts
are from a local production build of the branch audited with
`npm run seo:audit:local` ([`evidence/audit-local-2026-12-01-after.md`](evidence/audit-local-2026-12-01-after.md)).
Finding IDs refer to [`FINDINGS_REGISTER.md`](FINDINGS_REGISTER.md).

## Architecture in one paragraph

The public site is `src/app/(marketing)/`: server components, statically
generated, revalidated every five minutes where they show database content
(reviews, the changelog), with no account or sync code. The app is
`src/app/(product)/`, marked `noindex, nofollow` in its layout, and is an empty
shell until the browser signs in. Page titles, descriptions, keywords and dates
live once in `src/lib/seo/pages.ts` (guides in `src/content/blog/index.ts`);
metadata, breadcrumbs, the footer, the sitemap and the social cards all read
from there. The canonical origin and indexability come from
`src/lib/seo/site-origin.mjs`, shared with `next.config.mjs`.

## Results

| Area | Before (production, `main`) | After (branch) |
| --- | --- | --- |
| Hosts | `www` served a duplicate (F-03) | `www` → `308` to the same path on the apex, in one hop |
| Canonical origin | `NEXT_PUBLIC_SITE_URL`, else Vercel's shortest domain, else localhost, unvalidated (F-04) | Explicit value, else pinned `https://itsdoordie.site` on Vercel; bad values stop a production build |
| Preview safety | meta `noindex` + robots.txt `Disallow: /` + Vercel Authentication | Same, plus `X-Robots-Tag: noindex, nofollow` on every response, and on any `*.vercel.app` host |
| robots.txt | Correct | Unchanged |
| Sitemap | 27 URLs, correct; first page of DB content only; DB errors → entries vanish (F-05, F-06) | 29 URLs; reads every page; static pages always listed; the empty changelog left out (F-16) |
| Status codes | Correct (200 / 308 / 404 / 401) | Unchanged |
| Titles | 5 titles repeated the brand (F-10); home title brand-last (F-08) | Brand once; home brand-first; all ≤ 64 characters |
| Descriptions | Unique, 104–175 characters | Unique, 104–175 characters (new pages 160–167) |
| H1 | One per page | One per page; home H1 names DoOrDie |
| Heading order | `/contact` h1 → h3 (F-21) | No skipped levels on any page |
| Language | `lang="en"` (F-20) | `lang="en-IN"` |
| Social cards | One image for every page (F-13) | 17 page-specific cards + brand card, with width, height and alt |
| Structured data | Valid; Organization without description; one WebSite alternateName | Organization with description and contact point; WebSite with two alternate names; guide images per guide (see [`STRUCTURED_DATA_REPORT.md`](STRUCTURED_DATA_REPORT.md)) |
| Internal links | No orphans; mock topics under-linked (F-19) | No orphans; new pages linked from 6–7 pages' content each |
| Fonts | 6 preloaded files, one unused (F-14) | 5 |
| Analytics | No events reached Tag Manager (F-07) | Consent-gated dataLayer events |
| Automated checks | Local build only, regex parsing, no CI (F-18) | Local, preview and production modes; HTML parser; CI workflow |

Audit totals:

| Run | URLs | Failures | Warnings |
| --- | --- | --- | --- |
| Production, before (`npm run seo:audit:production`) | 27 | 3 (all `www`) | 64 (lang on every page, 6 font preloads on every page, 5 doubled brands, 1 heading jump, 1 long title, 2 new pages not yet deployed) |
| Local build, after (`npm run seo:audit:local`) | 29 | 0 | 0 |

## Canonical URLs

Every public page declares one canonical, absolute, on the canonical host,
pointing at itself; `og:url` matches it. Query strings (UTM tags) keep the
same canonical (`/?utm_source=test` → `https://itsdoordie.site`). Trailing
slashes redirect (`/features/` → `/features`, `308`). Mixed case isn't
normalised (`/Features` is a `404`), which is correct for a site whose links
are all lower case.

How the origin is chosen (`resolveSite` in `src/lib/seo/site-origin.mjs`):

| Deployment | `NEXT_PUBLIC_SITE_URL` | Canonical origin | Indexable | www redirect |
| --- | --- | --- | --- | --- |
| Vercel production | valid https origin | that origin | yes | to it |
| Vercel production | unset | `https://itsdoordie.site` (warning printed) | yes | to it |
| Vercel production | malformed, `http://`, local, with credentials | **build stops** | – | – |
| Vercel preview / development | anything | that origin, or `https://itsdoordie.site` | no | none |
| Self-hosted `next build` | valid public https origin | that origin | yes | to it |
| Local / tests | unset or local | `http://localhost:3000` | no | none |

## Indexing directives

| Surface | Meta robots | X-Robots-Tag | robots.txt | In sitemap |
| --- | --- | --- | --- | --- |
| Public pages (production) | `index, follow` | none | allowed | yes |
| `/changelog` while it has no entries | `noindex` (links still followed) | none | allowed | no |
| App and sign-in pages | `noindex, nofollow` | none | allowed (so the tag can be read) | no |
| Admin Center | `noindex, nofollow, nocache` | none | allowed | no |
| API | – | `noindex` | `Disallow: /api/` | no |
| 404 page | `noindex` (links still followed) | none | – | no |
| Preview and local deployments | `noindex, nofollow` | `noindex, nofollow` | `Disallow: /` | – |
| `*.vercel.app` hosts | (as above) | `noindex, nofollow` | (as above) | – |

The app's pages stay crawlable on purpose: a URL blocked in robots.txt can still
be listed without its content, and crawlers can't see a `noindex` they aren't
allowed to fetch. Privacy is enforced by sign-in and the database, never by
these directives.

## Sitemap

`src/app/sitemap.ts` → `src/lib/seo/sitemap.ts` (pure, tested):

- Every page in the registry except a page that is noindex (the empty
  changelog), every guide, every published changelog entry, and every published
  review long enough to have a page.
- `lastModified` is the recorded date the content changed: a page's or guide's
  `updated`, an entry's publication date, a review's publication or reply date.
  A future or unreadable date is omitted, never replaced with today.
- Built per request (`force-dynamic`). Database answers are cached for five
  minutes and tagged; while Supabase is unreachable Next's data cache keeps
  answering with the last results it had, and if it has none, the static pages
  are still listed and `[sitemap] …` is logged.
- One file: 29 URLs is far below the 50,000-URL limit, so a sitemap index would
  add nothing.

The route-inventory test (`tests/seo-sitemap.test.ts`) fails if a page file
under `app/(marketing)` has no registry entry, so a new page can't ship without
a sitemap entry, metadata and a footer link.

## Rendering and content

Every public page's full text is in the server HTML (word counts in `<main>`:
home 1,909; feature pages 939–1,224; guides 1,179–1,526; tools 487–862). Pages
work without JavaScript except the interactive tools, whose explanations,
tables and worked examples are server-rendered. The demo needs JavaScript and
says so. No public page loads Supabase or the app's store (checked on every
page by the audit).

## Error handling

Unknown URLs, unknown guides, unknown changelog entries and unknown or
withdrawn reviews return a real `404` with `noindex`. After this branch, a
changelog or review page that can't be read because the database is down
returns `500` (temporary) or keeps the last good copy, instead of a cached
`404`.

## Redirects in the codebase

`next.config.mjs` keeps its existing app redirects (`/archive`, `/timeline` →
`/dashboard`, temporary; `/reflections` → `/diary`, `/testimonials` →
`/reviews`, permanent; `/reviews?open=` → `/performance-review`) and adds the
host redirect. No public URL was renamed or removed in this branch, so no
migration redirects were needed.

## Not covered by automated checks

- What verified Googlebot receives (only URL Inspection shows it).
- Real-user Core Web Vitals (no field data was available; see
  [`PERFORMANCE_REPORT.md`](PERFORMANCE_REPORT.md)).
- Google's rich result eligibility (run the Rich Results Test after deploy; see
  [`STRUCTURED_DATA_REPORT.md`](STRUCTURED_DATA_REPORT.md)).
