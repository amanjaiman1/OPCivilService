# Production indexing audit

Why the DoOrDie home page can't be found in search, investigated on
**1 December 2026** between 17:37 and 18:55 IST, from a sandbox in a US East
data centre (requests reached Vercel's `iad1` region). The conclusion first:

> **The live site is crawlable and indexable. Nothing on it blocks Google.**
> It is fourteen days old, has no links from other sites found, shares its name
> with a common phrase, and served a duplicate copy on `www`. Whether Google has
> crawled it, and what it decided, is visible only in Search Console, which this
> audit had no access to. The first fixes are owner-side:
> [`SEARCH_CONSOLE_SETUP.md`](SEARCH_CONSOLE_SETUP.md).

User-agent simulation below shows what this vantage point received. It is not
proof of what verified Googlebot receives; Search Console's URL Inspection
("Test live URL") is.

## DNS and TLS

| Host | Resolves to | Notes |
| --- | --- | --- |
| `itsdoordie.site` | `216.198.79.65`, `64.29.17.65` | Vercel's anycast addresses |
| `www.itsdoordie.site` | `216.198.79.65`, `64.29.17.1` | Vercel |

Both hosts completed TLS handshakes over HTTPS with no certificate error
(`curl` and Node `fetch` with verification on). HSTS:
`strict-transport-security: max-age=63072000` on the apex.

## Every address

| Address | First response | Final | Hops |
| --- | --- | --- | --- |
| `https://itsdoordie.site/` | `200 text/html`, `x-vercel-cache: HIT` | itself | 0 |
| `http://itsdoordie.site/` | `308` → `https://itsdoordie.site/` | `200` | 1 |
| `https://www.itsdoordie.site/` | **`200`, the same 241,501-byte page** | itself | 0 |
| `http://www.itsdoordie.site/` | `308` → `https://www.itsdoordie.site/` | **`200` on www** | 1 |
| `https://itsdoordie.site/features/` | `308` → `/features` | `200` | 1 |
| `https://itsdoordie.site/?utm_source=test` | `200`, canonical `https://itsdoordie.site` | itself | 0 |
| `https://itsdoordie.site/Features` | `404`, `noindex` | – | – |
| `https://itsdoordie.site/index.html` | `404`, `noindex` | – | – |
| `https://npa-27-853v-jwhmzqjzh-amanjaiman1s-projects.vercel.app/` (latest production deployment) | `302` → `vercel.com/sso-api`, `x-robots-tag: noindex` | Vercel login | – |
| `https://npa-27-853v-amanjaiman1s-projects.vercel.app/`, `…-git-main-…` | `302` → SSO, `x-robots-tag: noindex` | Vercel login | – |
| `https://npa-27-853v-703kqs16m-amanjaiman1s-projects.vercel.app/` (a preview, 1 Dec) | `302` → SSO, `x-robots-tag: noindex` | Vercel login | – |
| `https://npa-27-853v.vercel.app/` | `404 DEPLOYMENT_NOT_FOUND` | – | – |

The deployment URLs came from GitHub's deployment records for this repository.
All of them sit behind Vercel Authentication, so they can't compete with the
real domain. The only duplicate host is `www`.

## What the home page says to a crawler

| Signal | Apex | www |
| --- | --- | --- |
| Status | 200 | 200 |
| `<title>` | Free UPSC Tracker for Syllabus, Revision & Mock Tests \| DoOrDie | same |
| `<meta name="robots">` | `index, follow` | same |
| `X-Robots-Tag` | none | none |
| `<link rel="canonical">` | `https://itsdoordie.site` | `https://itsdoordie.site` |
| `og:url` | `https://itsdoordie.site` | same |
| `google-site-verification` | present (`VLuFtKkz…`) | same |
| H1 | "The free UPSC tracker for your entire preparation." | same |
| `<html lang>` | `en` | same |
| Text in `<main>` | about 1,900 words, server-rendered | same |

`https://itsdoordie.site` and `https://itsdoordie.site/` are the same URL to
Google; the missing slash in the canonical is not a problem.

### Different visitors, same page

| User agent | Status | Bytes | H1 | Canonical | Robots |
| --- | --- | --- | --- | --- | --- |
| Googlebot smartphone | 200 | 241,501 | 1 | apex | index, follow |
| Googlebot desktop | 200 | 241,501 | 1 | apex | index, follow |
| Bingbot | 200 | 241,501 | 1 | apex | index, follow |
| iPhone Safari | 200 | 241,501 | 1 | apex | index, follow |
| Headless Chromium (no storage, no cookies, JavaScript on) | 200 | – | "The free UPSC tracker for your entire preparation." | – | – |

No bot challenge, firewall block or authentication page was served to any of
them. The production audit's parity check (browser versus Googlebot user agent)
found no difference in title, canonical, robots, description or H1.

### The home page's redirect script

`src/app/(marketing)/page.tsx` has an inline script that, on a full load of `/`,
sends a stored session to `/dashboard` and an email link's `#access_token=…` to
the right screen. A crawler carries neither, so it always gets the public page;
the Chromium run above confirms it. It doesn't affect signed-out visitors, and a
visitor whose sign-out is still finishing is excluded (`SIGNING_OUT_KEY`). A
signed-in person can still read every other public page; only `/` sends them to
their dashboard, which is intended. The service worker is network-first for
pages and never answers with a different page, so it doesn't change what `/`
shows.

## robots.txt and the sitemap

`https://itsdoordie.site/robots.txt` — `200 text/plain`:

```
User-Agent: *
Allow: /
Disallow: /api/

Sitemap: https://itsdoordie.site/sitemap.xml
```

It blocks nothing a page needs to render (`/_next/`, images and icons are
allowed) and points to the sitemap on the canonical host. The `www` host served
the same file.

`https://itsdoordie.site/sitemap.xml` — `200 application/xml`, 27 URLs, every
one on the apex, every one with `lastmod` (17–20 November 2026). Every URL
answered `200`, was self-canonical and `index, follow`. No changelog entries or
review stories were listed because none exist: the changelog page says "Nothing
here yet" and the reviews page shows one short review.

## Private and error pages

| Address | Status | Robots |
| --- | --- | --- |
| `/dashboard`, `/journal`, `/diary`, `/settings`, `/login`, `/signup`, `/welcome`, `/auth/callback`, `/forgot-password`, `/reset-password` | 200 (an app shell; data loads only after sign-in) | `noindex, nofollow` |
| `/admin` | 200 | `noindex, nofollow, nocache` |
| `/api/reviews` | 401 JSON | `X-Robots-Tag: noindex` |
| `/auth/confirm` | 303 → `/auth/callback?error=…` | – |
| `/this-page-does-not-exist`, `/blog/not-a-real-post`, `/changelog/not-real`, `/reviews/not-real` | 404 | `noindex` |

No private record appears in any public HTML: the app's pages are an empty shell
until the browser signs in, and access is enforced by Supabase row-level
security, not by `noindex`.

## Search visibility

Recorded on 1 December 2026 with the search tool available to this audit. It is
not Google, so these results are indicative, and a `site:` query is never a
reliable test of indexing in any engine.

| Query | DoOrDie in results? | What appeared instead |
| --- | --- | --- |
| `itsdoordie.site` | Only as a bare URL, with no title or snippet | Sitely, a Scrabble word finder, Google Sites pages |
| `site:itsdoordie.site` | No results | – |
| `DoOrDie` | No | Do or Die (Chicago rap group), DOorDIE fight shorts, rugby "DoOrDie Diaries", a City of Tulsa subdomain, music listings |
| `DoOrDie UPSC tracker` | No | upscstudytracker.co.in, TrackIAS, UPSC Tracker (App Store), Mission UPSC, PrepMonitor, UPSC Factory |
| `"DoOrDie" UPSC preparation tracker itsdoordie` | No | TikTok "do or die" songs, CrackitToday, UPSC test series |
| `DoOrDie study tracker preparation planner` | No | General study-planner apps |
| `UPSC study tracker free` | No | upscstudytracker.co.in, upsca2z.com, getmented.com, upsctimetracker.com, aspirantsarthi.com, missionupsctracker.com |
| `free UPSC tracker syllabus revision mock tests` | No | upsca2z.com, upscstudytracker.co.in, upscthink.com, Mission UPSC, cortexdesk.in |
| `UPSC planner app study planner` | No | upscstudytracker.co.in, RankMentor, UniqueUPSC, Mented, aspirants.ai |
| `UPSC prelims negative marking calculator` | No | Testbook (2 pages), PW, Vajiram & Ravi, understandupsc.com, padhai.ai |

Google's own results could not be queried from here: PageSpeed Insights' API
returned `429` (no quota without a key), and scraping Google's result pages would
break its terms. Search Console is the source of truth.

## Why the home page isn't found

In order of likely weight, with what can be proven:

1. **Discovery and age (owner-side).** The site went public on 17 November.
   With no links from other sites, Google learns about it from the sitemap and
   from indexing requests in Search Console. Whether either was done can't be
   seen from outside. A verification tag is on every page, so a URL-prefix
   property exists or existed.
2. **The brand is a common phrase.** "DoOrDie" alone matches years of other
   pages. The home page title put the brand last and the H1 didn't contain it.
   Fixed on-site (F-02, F-08); off-site mentions will matter more.
3. **No authority yet.** Competitors for "UPSC study tracker" have Play Store
   and App Store listings, Reddit and Quora mentions, and in some cases years of
   history. DoOrDie has none of these yet.
4. **The `www` duplicate.** Two hosts answering 200 for every page is a mixed
   signal and splits links. Fixed in code (F-03); the owner should also set the
   redirect in Vercel.

Not causes: robots.txt, noindex, canonicals, rendering, status codes, bot
blocking, deployment protection on the real domain, the client-side redirect,
the service worker, or page speed (Lighthouse 98–100 on mobile).

## What only Search Console can answer

The owner should check each of these and note the answer and the date in
[`SEO_MONITORING_GUIDE.md`](SEO_MONITORING_GUIDE.md#baseline):

| Question | Where | What it means |
| --- | --- | --- |
| Is there a **Domain** property for `itsdoordie.site`? | Property list | Covers http/https and www together. Create it with a DNS TXT record if not. |
| Was `sitemap.xml` submitted, and what does it say? | Sitemaps | "Success" with 29 discovered after this deploys; "Couldn't fetch" needs a retry. |
| Home page: "URL is on Google"? | URL Inspection → `https://itsdoordie.site/` | If "URL is not on Google", read the reason below. |
| User-declared vs Google-selected canonical | URL Inspection → Page indexing | They should both be `https://itsdoordie.site/`. If Google chose `www`, the redirect fixes it. |
| "Discovered – currently not indexed" | Pages report | Normal for a new site; it clears with time and links. |
| "Crawled – currently not indexed" | Pages report | Google saw the page and chose not to index it yet; quality and authority signals, not a technical block. |
| "Duplicate without user-selected canonical" / "Google chose different canonical" | Pages report | Expected for www URLs until the redirect is live. |
| "Excluded by 'noindex' tag" | Pages report | Expected for the app and sign-in pages (and `/changelog` while it is empty). Not expected for any public page. |
| "Page with redirect" | Pages report | Expected for `http://`, `www` and trailing-slash URLs. |
| "Blocked by robots.txt" | Pages report | Should only be `/api/…`. |
| Soft 404, server errors (5xx) | Pages report | Should be none. |
| Manual actions, Security issues | Security & Manual Actions | Should both say "No issues detected". |
| Crawl stats | Settings → Crawl stats | Shows whether Googlebot has visited, how often, and any host problems. |

Then follow [`SEARCH_CONSOLE_SETUP.md`](SEARCH_CONSOLE_SETUP.md) to request
indexing of the home page and the main pages.

## Re-running this audit

`npm run seo:audit:production` repeats every automated check above (host
variants, redirect chains, HSTS, robots.txt, the sitemap and every page in it,
private routes, 404s, parity) read-only, and the `SEO quality` workflow runs it
every morning. The before-deploy result is
[`evidence/audit-production-2026-12-01-before.md`](evidence/audit-production-2026-12-01-before.md):
3 failures, all the `www` duplicate.
