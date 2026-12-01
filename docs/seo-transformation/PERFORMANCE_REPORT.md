# Performance report

Lab measurements of the public site on 1 December 2026, what this branch
changed, and what was deliberately left alone. Lab numbers come from Lighthouse
12.8 with its default mobile settings (simulated mid-range phone, slow 4G); they
catch regressions but are not what visitors experience.

**Field data (real visitors) was not available.** The PageSpeed Insights API
answered `429` without an API key, and the site is too new and too little
visited to have a Chrome UX Report entry. Search Console's Core Web Vitals
report will show field data once enough Chrome users have visited; the targets
there are, at the 75th percentile of visits: **LCP ≤ 2.5 s, INP ≤ 200 ms,
CLS ≤ 0.1**.

## Production, before this branch

`https://itsdoordie.site`, mobile, run from US East
([`evidence/lighthouse-production-2026-12-01-before.md`](evidence/lighthouse-production-2026-12-01-before.md);
home page median of 3 runs, other pages 1 run):

| Page | Performance | Accessibility | Best practices | SEO | LCP | FCP | TBT | CLS | Transfer |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 98 | 100 | 100 | 100 | 2.41 s | 1.21 s | 34 ms | 0 | 319 KB |
| `/upsc-syllabus-tracker` | 98 | 100 | 100 | 100 | 2.31 s | 1.21 s | 37 ms | 0 | 326 KB |
| `/resources/spaced-revision-calculator` | 99 | 100 | 100 | 100 | 2.11 s | 1.06 s | 45 ms | 0 | 302 KB |
| `/blog/how-to-track-upsc-preparation` | 98 | 100 | 100 | 100 | 2.26 s | 1.21 s | 51 ms | 0 | 304 KB |
| `/` desktop | 100 | 100 | 100 | 100 | 0.55 s | 0.33 s | 0 ms | 0 | 7,060 KB* |

\* On a computer the film starts by itself after the page has loaded and the
browser is idle, so Lighthouse's window includes part of the 17 MB file. It
doesn't affect LCP, CLS or interactivity, and phones never download it unless
asked.

The site was already fast. The home page's LCP element is the film's cover
image (9 KB at 750 px wide, preloaded with high priority); on text pages it is
the intro paragraph, which waits on the web fonts.

## Like-for-like: `main` against this branch

Production can't run this branch before it is merged, so both were built the
same way (production build, mock Supabase, placeholder domain) and served by
`next start` on the same machine, three Lighthouse runs per page, median kept
([`evidence/lighthouse-local-main-2026-12-01.md`](evidence/lighthouse-local-main-2026-12-01.md),
[`evidence/lighthouse-local-branch-2026-12-01.md`](evidence/lighthouse-local-branch-2026-12-01.md)).
Absolute numbers are worse than production because `next start` serves gzip
over HTTP/1.1 where Vercel serves Brotli over HTTP/2; the difference between the
two columns is what matters.

| Page | Perf (main → branch) | LCP | Transfer |
| --- | --- | --- | --- |
| `/` | 93 → 94 | 3,143 → 3,046 ms (−97 ms) | 351 → 343 KB |
| `/upsc-syllabus-tracker` | 95 → 95 | 2,913 → 2,931 ms (noise) | 351 → 344 KB |
| `/blog/how-to-track-upsc-preparation` | 95 → 95 | 2,825 → 2,820 ms (noise) | 333 → 326 KB |

The branch saves about 8 KB on every page (one font file) and, on the home page,
stops the hero screenshot competing with the film's cover. The LCP gains are
small and within run-to-run variation except on the home page. Nothing got
slower, including the two new pages (JavaScript 120–124 KB gzip, the same as
other public pages).

## What changed

| Change | Effect | File |
| --- | --- | --- |
| Poppins 300 removed | 6 → 5 font files preloaded on every page (~8 KB). Nothing used 300; the remaining weights (400, 500, 600, 700) are all used | `src/app/layout.tsx` |
| Home hero screenshot no longer `priority` | The film's cover is the only preloaded image on the home page; the screenshot, always below the film, loads lazily | `src/app/(marketing)/page.tsx` |
| Social cards are JPEG, 40–72 KB | Only fetched by link previews, never by visitors | `public/og/*.jpg` |
| Budgets in the audit | Fails a page over 185 KB of JavaScript (gzip), warns over 150 KB, warns over 5 font preloads (fails over 7) and over 2 image preloads, fails any third-party script in the initial HTML | `scripts/seo-audit.mjs` |
| Lighthouse thresholds | Daily on production: fails below 80 performance, 95 accessibility or SEO, 90 best practices, or lab CLS over 0.1, LCP over 4 s, TBT over 600 ms | `scripts/seo-lighthouse.mjs` |

## Fonts

| Face | Weights | Files (latin) | Size each | Preloaded |
| --- | --- | --- | --- | --- |
| Poppins (text) | 400, 500, 600, 700 | 4 | ~8 KB | yes |
| Comfortaa (headings on the public site, wordmark) | variable | 1 | 23 KB | yes |

`next/font` self-hosts them, subsets them to Latin, uses `font-display: swap`
and generates size-adjusted fallbacks, so text paints immediately and swapping
doesn't shift the layout (CLS 0 on every page).

## The film

Inspected, not changed. `src/components/marketing/home-film.tsx` already:

- uses `preload="none"`, so no video bytes are fetched before playback;
- waits on a computer for the page's `load` event and an idle browser before
  starting, so the film never competes with the page;
- never starts by itself on phones, with reduced motion, data saving or a slow
  connection (it shows the cover and a play button), and plays the 720p file
  (about 8 MB) on phones instead of 1080p (about 17 MB);
- pauses when scrolled out of view or the tab is hidden;
- draws captions in a fixed-size box (the browser's own caption box caused
  layout shifts), with a WebVTT track for players' own controls;
- keeps the cover (the LCP image, 9 KB) as a preloaded, responsive Next image.

No change was justified by the measurements. A smaller encode of the 1080p file
would cut desktop data use; it needs the source in `promo-film/` and a visual
check, so it is listed as an owner decision.

## Opportunities not taken

| Opportunity | Why not now |
| --- | --- |
| Inline critical CSS (Lighthouse estimates ~300 ms for the one 25 KB render-blocking stylesheet) | Needs Next's experimental `optimizeCss` and a new dependency; measure on production first |
| AVIF images | The LCP image is already 9 KB; AVIF would add image-optimisation work on Vercel for little gain |
| Removing the film from the home page | It is the product's best demonstration and costs nothing on phones until asked for |
| Removing Comfortaa | It is the brand's face; one 23 KB variable file |

## How to measure after the deploy

1. `npm run seo:lighthouse -- --url https://itsdoordie.site --runs 3`
   (the `SEO quality` workflow does this every morning).
2. [PageSpeed Insights](https://pagespeed.web.dev/) for `/` and a guide, mobile:
   compare with the production table above.
3. Search Console → Experience → Core Web Vitals, once there is data.
