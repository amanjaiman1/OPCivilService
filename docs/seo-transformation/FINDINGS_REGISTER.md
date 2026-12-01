# SEO findings register

Every finding from the audit of 1 December 2026, with its evidence and what was
done about it. File references are to `main` at `d648925` unless they say
otherwise. "Branch" means `feat/comprehensive-seo-transformation`.

**Types:** *Code* (a defect in the repository), *Production* (seen on the live
site), *Risk* (a deployment condition that could cause harm), *Missing* (a
capability that didn't exist), *Owner* (needs someone with account access),
*Opportunity* (worth doing, not broken), *Rejected* (examined and not worth
doing, with the reason).

**Status:** *Fixed* (in this branch), *Owner action* (documented in
[`OWNER_ACTION_CHECKLIST.md`](OWNER_ACTION_CHECKLIST.md)), *Planned* (in
[`90_DAY_GROWTH_PLAN.md`](90_DAY_GROWTH_PLAN.md)), *Accepted* (left as is, with
the reason), *Not done* (rejected).

Evidence files are in [`evidence/`](evidence/).

## Summary

| Severity | Count | Fixed in this branch | Also needs the owner | Planned or accepted |
| --- | --- | --- | --- | --- |
| Critical | 2 | 1, in part (F-02, on-site signals) | 2 | 0 |
| High | 5 | 5 | 2 (F-03 Vercel redirect, F-07 Tag Manager triggers) | 0 |
| Medium | 12 | 12 | 0 | 0 |
| Low | 11 | 7 | 0 | 4 |
| Enhancement | 10 | 5 | 1 | 4 |
| Rejected | 7 | – | – | – |

The two critical items are not code defects. The live site is crawlable and
indexable; the reason it can't be found is that Google has had almost no way to
discover or trust it yet (F-01, F-02).

## Critical

### F-01 · The site has almost no discovery signals
- **Type:** Production / Owner. **URL:** `https://itsdoordie.site/`.
- **Problem:** The public site launched on 17 November 2026 (14 days before this
  audit). No search engine result for `DoOrDie UPSC`, `DoOrDie UPSC tracker`,
  `DoOrDie study tracker preparation planner` or `site:itsdoordie.site` showed
  the site; for `itsdoordie.site` the search tool returned the bare URL with no
  title or snippet ([`PRODUCTION_INDEXING_AUDIT.md`](PRODUCTION_INDEXING_AUDIT.md#search-visibility)).
  No external page linking to the site was found.
- **Evidence:** search results recorded 1 December 2026. Every signal that
  controls crawling and indexing on the apex domain is correct (see "Checked and
  found correct" below); none of the technical findings in this register blocks
  indexing.
- **Root cause:** a new domain with no inbound links depends on Search Console
  for discovery. Whether the sitemap was submitted and whether indexing was
  requested can only be seen in Search Console, which this audit had no access to.
- **Impact:** total. Pages that are never discovered or never chosen for the
  index can't rank for anything, branded or not.
- **Solution:** the owner-side steps in [`SEARCH_CONSOLE_SETUP.md`](SEARCH_CONSOLE_SETUP.md)
  (Domain property, sitemap, URL Inspection of the home page, request
  indexing) and [`BING_WEBMASTER_SETUP.md`](BING_WEBMASTER_SETUP.md); then the
  legitimate link and mention work in [`OFF_PAGE_STRATEGY.md`](OFF_PAGE_STRATEGY.md).
- **Status:** Owner action. **Verification:** URL Inspection reports "URL is on
  Google"; Pages report lists the public URLs as indexed.
- **Limitation:** indexing and ranking are Google's decisions. Nothing here can
  guarantee either.

### F-02 · "DoOrDie" is an ambiguous brand name
- **Type:** Production / Opportunity. **URL:** all.
- **Problem:** a search for `DoOrDie` returned a Chicago rap group, DOorDIE
  fight shorts, a rugby club's "DoOrDie Diaries", a City of Tulsa subdomain and
  music listings. The phrase is common, so the brand alone carries little
  meaning to a search engine.
- **Root cause:** a common-phrase brand with no external references yet. The
  home page title put the brand last (`…| DoOrDie`, `src/lib/seo/pages.ts:38`)
  and the H1 didn't name it (`src/app/(marketing)/page.tsx:231`).
- **Impact:** branded searches will keep surfacing other entities until the site
  has its own signals: consistent naming beside "UPSC", structured data, and
  mentions on other sites.
- **Solution (branch):** brand-first home title and H1 (F-08), WebSite
  `alternateName` "DoOrDie UPSC" and "DoOrDie UPSC Tracker", an Organization
  description, one product description everywhere (F-24). **Owner:** list
  official profiles in `SITE.sameAs` once they exist; build mentions that say
  "DoOrDie UPSC" (OFF_PAGE_STRATEGY).
- **Status:** Fixed (on-site part); Owner action (off-site part).
  **Verification:** home page `<title>`, H1 and JSON-LD in the local audit;
  over time, Search Console queries containing "doordie".

## High

### F-03 · www.itsdoordie.site served a full duplicate of the site
- **Type:** Production. **URL:** `https://www.itsdoordie.site/*`.
- **Problem:** `https://www.itsdoordie.site/` answered `200` with the same
  241,501-byte page as the apex, and so did every path. `http://www…` answered
  `308` to `https://www…`, not to the apex. The canonical tags pointed at the
  apex, so Google would probably consolidate, but two hosts answering 200 is a
  conflicting signal and splits any links people make.
- **Evidence:** `curl` on 1 December 2026; the production audit's three
  failures ([`evidence/audit-production-2026-12-01-before.md`](evidence/audit-production-2026-12-01-before.md)).
- **Root cause:** both hostnames are attached to the Vercel project without a
  redirect between them.
- **Solution:** `next.config.mjs` now answers a `308` from the www host to the
  same path and query on the canonical host (`src/lib/seo/site-origin.mjs`
  `aliasHost`), on production deployments only. The owner should also set the
  redirect in Vercel → Domains (it runs first; both point the same way, so they
  can't loop).
- **Status:** Fixed (code), Owner action (Vercel setting). **Verification:**
  local audit `hosts` check (Host `www.doordie.example` → `308`
  `https://doordie.example/features?x=1`); after deploy,
  `npm run seo:audit:production` reports no `hosts` failures.

### F-04 · Production canonicals depended on an unpinned environment fallback
- **Type:** Risk. **File:** `src/lib/seo/config.ts:27-30`, `:37-39`.
- **Problem:** without `NEXT_PUBLIC_SITE_URL`, the canonical origin came from
  `VERCEL_PROJECT_PRODUCTION_URL`, which Vercel defines as the *shortest* custom
  domain. Adding any shorter domain to the project would have moved every
  canonical, sitemap URL and social card to it without a code change. A
  malformed `NEXT_PUBLIC_SITE_URL` was silently ignored, and a local or `http`
  one would have been published.
- **Root cause:** fallback logic with no validation.
- **Solution:** one resolver (`src/lib/seo/site-origin.mjs`) shared by
  `next.config.mjs` and `config.ts`: an explicit valid URL wins; otherwise Vercel
  deployments use the pinned `PRODUCTION_ORIGIN` (`https://itsdoordie.site`);
  local runs use localhost. A production build with a malformed, `http://`,
  credential-bearing or local `NEXT_PUBLIC_SITE_URL` stops with the reason.
  Warnings are printed when the variable is missing or Vercel reports a
  different domain.
- **Status:** Fixed. **Verification:** `tests/seo-site-origin.test.ts` (11
  cases: production, preview, local, self-hosted, missing, malformed, http,
  localhost, vercel.app, credentials, trailing dot); `next.config.mjs` throws
  for `NEXT_PUBLIC_SITE_URL=http://localhost:3000` with `VERCEL_ENV=production`.
- **Limitation:** whether `NEXT_PUBLIC_SITE_URL` is set in Vercel could not be
  seen. Either way production now resolves to `https://itsdoordie.site`.

### F-05 · Database failures turned public pages and sitemap entries into empty pages or 404s
- **Type:** Code. **File:** `src/lib/platform/public-content.ts:55-67`,
  `src/app/sitemap.ts:22`.
- **Problem:** every Supabase error (network, timeout, 5xx) returned `null`,
  treated as "no content". An ISR page regenerated during an outage (home,
  reviews, changelog, trust, feature pages with reviews) was cached without its
  reviews or updates for five minutes; a review story or changelog entry page
  became a cached `404`, which tells a crawler the page is gone.
- **Solution:** failures are now told apart from "nothing": `off` (not
  configured), `absent` (4xx: missing function or wrong key) and `failed`
  (network, timeout, 408, 429, 5xx). A `failed` answer throws
  `PublicContentUnavailable` at runtime, so Next keeps serving the last good
  page (or answers 500 for a page never built, which crawlers retry); during
  `next build` it is logged and the page is built without that content, so a
  blip can't fail a deploy. Requests time out after 10 s.
- **Status:** Fixed. **Verification:** `tests/public-content.test.ts` (6 cases).

### F-06 · The sitemap read only the first page of database content
- **Type:** Code. **File:** `src/app/sitemap.ts:22`.
- **Problem:** `getPublicChangelog(100)` and `getPublicReviews(200)` read one
  page; the database caps pages at 100 and 200 (`supabase/migrations/
  20261204120000_platform_admin.sql:2300`, `20261210120000_trust_reviews.sql:1020`).
  Entry 101 onwards would never be listed.
- **Solution:** `getAllPublicChangelog()` and `getAllPublicReviews()` read every
  page (stopping at 50 pages); the sitemap still lists every static page when
  the database can't be reached and logs `[sitemap] …` for Vercel's logs.
- **Status:** Fixed. **Verification:** `tests/public-content.test.ts` (230
  entries read in 3 calls; partial and unavailable reads reported).
- **Limitation:** today there are 0 published changelog entries and 1 published
  review (not a story), so no URL is currently missing.

### F-07 · Conversion events never reached analytics
- **Type:** Production. **File:** `src/components/marketing/analytics.tsx:71`.
- **Problem:** production runs Tag Manager `GTM-WMRWPLMS` without a direct GA4
  ID (no `G-…` ID in the production bundle). `track()` returned early without a
  GA4 ID, so no `cta_click`, demo start or `tool_use` event was ever recorded,
  and client-side page changes weren't either.
- **Solution:** `track()` also pushes a dataLayer event once Tag Manager is
  loaded (after consent, public pages only), and client-side page changes push
  `virtual_page_view`. `page_location` drops the `#fragment` (email-link tokens).
- **Status:** Fixed (code). Owner action: create Custom Event triggers in the
  container ([`SEO_MONITORING_GUIDE.md`](SEO_MONITORING_GUIDE.md#tag-manager-setup)).
  **Verification:** `tests/analytics.test.ts`.
- **Limitation:** `sign_up` happens on the sign-in screens, where Tag Manager is
  deliberately not loaded; it is measured only with the direct GA4 ID.

## Medium

| ID | Type | Where | Problem and evidence | Solution | Status · verification |
| --- | --- | --- | --- | --- | --- |
| F-08 | Code | `/` · `pages.ts:38`, `page.tsx:231` | Title "Free UPSC Tracker for Syllabus, Revision & Mock Tests \| DoOrDie" put the brand last; H1 didn't name it. Autocomplete (17 Nov) shows "upsc study tracker" with variants and none for "free upsc tracker". | Title "DoOrDie – Free UPSC Study Tracker & Preparation Planner" (55); H1 "DoOrDie: your complete UPSC preparation tracker"; intro names what it is, who it's for and what it connects. | Fixed · local audit table |
| F-09 | Code | `/` | No plain statement of who it's for, cost, devices and who runs it above the fold. | Four-item definition list under the hero; a new FAQ on how it differs from a to-do app. | Fixed · screenshots `evidence/home-hero-after-*.png` |
| F-10 | Code | `/about`, `/contact`, `/reviews`, `/trust`, `/changelog` · `metadata.ts:23` | Titles that already named DoOrDie got a second "\| DoOrDie": "About DoOrDie \| DoOrDie". | `fullTitle()` adds the suffix only when the brand is absent. | Fixed · `tests/seo-social-cards.test.ts` |
| F-11 | Missing | mock analytics, mistakes | Two real modules (Mock Analytics, Mistake Tracker) had no page; "mock test tracker" searches had only a section of `/upsc-progress-tracker`. | `/upsc-mock-test-tracker` with a worked example, screenshots, limits, FAQ. | Fixed · local audit |
| F-12 | Missing | free tools | No tool for the most-searched mock arithmetic; SERP for "UPSC prelims negative marking calculator" is all coaching sites. | `/resources/upsc-negative-marking-calculator` with exact one-third penalties (`lib/negative-marking.ts`, 5 tests). | Fixed |
| F-13 | Missing | social | Every page shared one card (`metadata.ts:24`). | 17 page cards (`lib/social-cards.ts`, `public/og/*.jpg`, 40–72 KB). | Fixed · `tests/seo-social-cards.test.ts` |
| F-14 | Code | all pages · `layout.tsx:28` | Poppins 300 was preloaded on every page (6 font preloads) and never used. | Dropped; 5 preloads, ~8 KB less per page. | Fixed · local audit `performance` |
| F-15 | Code | `/` · `page.tsx:257` | The hero screenshot, always below the film, had `priority`, so it was preloaded beside the LCP image. | Lazy-loaded. | Fixed · LCP −97 ms median (local, 3 runs) |
| F-16 | Code | `/changelog` | An empty shell ("Nothing here yet", 93 words) was indexable and in the sitemap. | `noindex, follow` and left out of the sitemap only while the database says it is empty. | Fixed · `tests/seo-sitemap.test.ts` |
| F-17 | Risk | app ↔ public | Two client-side links crossed from the app (`review-settings.tsx:179`) and the sign-in screen (`auth-ui.tsx:18`) into the public site, so Tag Manager (after consent) could stay loaded in a document that returns to the app or a password field. | Both are full page loads now. | Fixed · e2e 24/24 |
| F-18 | Missing | CI | No SEO check ran in CI; the audit only saw a placeholder-domain build (`scripts/seo-audit.mjs:32`) with regex parsing (`:89`). | Three audit modes, HTML parser, ~25 check groups, Markdown/JSON/link reports; `seo-quality.yml`. | Fixed · audits run (TESTING_REPORT) |
| F-19 | Opportunity | internal links | Content links into the mock and mistake topics were missing; the mock analysis guide sent readers to a section of the progress page. | Links from home, features, progress, revision, resources and the guide to the new pages; a new mistake-notebook guide. | Fixed · `evidence/links-local-2026-12-01.md` |

## Low

| ID | Type | Where | Problem and evidence | Solution | Status |
| --- | --- | --- | --- | --- | --- |
| F-20 | Code | all · `layout.tsx:140` | `<html lang="en">` while og:locale is `en_IN` and JSON-LD says `en-IN`. | `lang="en-IN"`. | Fixed |
| F-21 | Code | `/contact` | Heading outline jumped h1 → h3 (production audit warning). | Visually hidden h2. | Fixed |
| F-22 | Code | three titles | Mock tracker, calculator and progress tracker titles were 66–70 characters with the suffix. | Shortened to 55–61. | Fixed |
| F-23 | Code | `/upsc-progress-tracker:138` | The progress page's mock section claimed the eyebrow "UPSC mock test tracker". | Now "Mock tests", linking to the new page. | Fixed |
| F-24 | Code | `manifest.webmanifest:5` | The installed app described itself differently ("A personal operating system for the UPSC journey…"). | Same product description as the site. | Fixed |
| F-25 | Code | previews | Previews relied on meta noindex and robots.txt only; images and files had no noindex. | `X-Robots-Tag: noindex, nofollow` on every response of a non-indexable deployment, and on any `*.vercel.app` host. | Fixed · `evidence/audit-preview-local-build-2026-12-01.md` |
| F-26 | Code | analytics | `page_location` included the URL fragment. | Dropped. | Fixed |
| F-27 | Code | mock tracker · `components/mocks/composer.tsx:32-33` | The app deducts 0.66 and 0.83 per wrong answer; UPSC's rule is exactly a third (0.667, 0.833). 30 wrong answers: 19.8 instead of 20. | Not changed (product behaviour, outside SEO scope). The calculator uses the exact third and says the tracker rounds. | Accepted · recommend a separate product fix |
| F-28 | Production | `public/product/*.webp` | Screenshots show a retired "Milestone Timeline" item in the app's sidebar. | Re-take with `npm run seo:screenshots` after the navigation work in open PRs settles. | Planned |
| F-29 | Code | footer · `site-footer.tsx:32` | The footer lists 5 of 7 guides, so two sit 2 clicks deep. | Acceptable at this size; `/blog` lists all. | Accepted |
| F-30 | Production | descriptions | Seven descriptions are 171–175 characters; Google often cuts around 155–160 on desktop. A display matter, not ranking. | Left; revisit with Search Console CTR data. | Accepted |

## Enhancements

| ID | Where | What | Status |
| --- | --- | --- | --- |
| F-31 | Organization schema | Description and a ContactPoint to `/contact` (no email address in markup). | Fixed |
| F-32 | WebSite schema | `alternateName` list for Google's site name. | Fixed |
| F-33 | guides | `BlogPosting.image` is the guide's own card. | Fixed |
| F-34 | content | Mistake-notebook guide (cites Metcalfe 2017; Roediger & Karpicke 2006). Needs owner review. | Fixed (pending review) |
| F-35 | CI | Scheduled production audit and Lighthouse. | Fixed |
| F-36 | CI | Branch protection requiring `local-build`. | Owner action |
| F-37 | content | `/upsc-current-affairs-tracker`: real module, distinct intent. | Planned (weeks 5–6) |
| F-38 | content | Printable syllabus checklist and daily planner (roadmap items). | Planned |
| F-39 | performance | One 25 KB render-blocking stylesheet; Lighthouse estimates 300 ms. Critical-CSS inlining needs an experimental Next option. | Planned (measure first) |
| F-40 | links | Feature pages have few in-text links from guides. | Fixed for mocks; rest planned |

## Rejected, with reasons

| ID | Recommendation | Why not |
| --- | --- | --- |
| R-1 | Google's Indexing API for pages | Only for job postings and livestream video; using it for marketing pages is against its terms. |
| R-2 | FAQPage markup | Google stopped showing FAQ rich results for most sites; the FAQs stay as visible content. |
| R-3 | `<meta name="keywords">` | Ignored by Google and Bing. |
| R-4 | Separate "free UPSC tracker" page | Same intent as the home page; it would compete with it. |
| R-5 | Pages for `/upsc-habit-tracker`, `/upsc-study-coach`, `/upsc-weekly-study-planner` | Habit tracking is a section of the daily tracker intent; the coach has negligible search demand; the weekly planner duplicates `/upsc-study-planner` and the weekly review template. |
| R-6 | A separate watch page for the 58-second film | Low search demand for the film itself; the home page keeps the VideoObject. Revisit if the film is published on YouTube. |
| R-7 | Blocking `/_next/` or the app in robots.txt | Blocks rendering resources, and hides the app's `noindex` from crawlers. Privacy is enforced by sign-in and row-level security, not robots.txt. |

## Checked and found correct

Apex `https://itsdoordie.site/`: `200`, HSTS, `index, follow`, self-canonical on
all 27 sitemap URLs, no `X-Robots-Tag`; robots.txt `200 text/plain` allowing
everything except `/api/` with the sitemap line; sitemap valid with
`lastmod` on every entry; private routes (`/dashboard`, `/diary`, `/journal`,
`/settings`, `/admin`, sign-in screens) answer `noindex`; unknown URLs `404`
with `noindex`; API `X-Robots-Tag: noindex`; Googlebot, Bingbot and mobile user
agents got identical HTML; previews and the production deployment's
`*.vercel.app` URLs redirect to Vercel SSO with `x-robots-tag: noindex`; the
home page's client-side redirect only fires for a stored session or an email
link's tokens (crawlers carry neither). Lighthouse mobile on production: 98–99
performance, 100 accessibility, best practices and SEO.
