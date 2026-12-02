# Project First Impression: engineering report

The public home page (`/`) was rebuilt around the product. The page now opens with what DoOrDie is and the product itself, explains how the parts connect, introduces the creator, and then shows a compact film. The baseline, with its method, is in [BASELINE.md](BASELINE.md). Every number below was measured. Unless a row says otherwise, both builds were measured in the same session with the same scripts: main at `3572d55` against this branch, each as a local production build (`next build` + `next start`, mock Supabase, `NEXT_PUBLIC_SITE_URL=https://itsdoordie.site`).

## What changed

Sections, top to bottom (`content/home.ts` → `HOME_SECTIONS`, enforced by `tests/home.test.ts`):

1. **Hero**: the H1 "DoOrDie. Your UPSC preparation, connected.", then "Great ambitions deserve greater clarity.", a lede carrying the page's keyword (UPSC study tracker), Start for free → `/signup`, Explore the demo → `/demo`, Watch how it works → `#film` (it scrolls to the film and never starts it). The real dashboard appears in a window, with the phone screen beside it. Phones get only the phone screen.
2. **One preparation. One connected system.**: Plan, Execute, Strengthen and Improve around a ring drawn from the logo. Each hand-off is one the app makes (docs/connected-ecosystem.md).
3. **The mind behind DoOrDie**: Aman Jaiman, Software Engineer & Creator of DoOrDie, two sentences, Meet the creator → `/creator`, Connect on LinkedIn.
4. **See DoOrDie in action**: the 58-second film in a compact 16:9 frame. It plays only when its own button is pressed.
5. **Everything you need to stay consistent.**: four large cards, each with a cropped part of the real screen (Roadmap, Daily Journal, Revision, Mock Analytics), then the other twelve modules in three groups.
6. **A closer look at your preparation.**: ARIA tabs for six screens, then three-step "How it works".
7. **Experience it before you begin.**: Launch interactive demo and Create a free account.
8. **Student reviews**: published reviews only. With none published, the section shows one plain line instead.
9. **Your preparation. Your data. Your journey.**: privacy, export, deletion, offline use, devices and independence, worded as the Trust Center words them.
10. **Built to keep getting better.**: the published changelog and the status of every module.
11. **Practical tools for a better preparation.**: three guides and four free tools.
12. **FAQ**: 14 questions in three groups.
13. **Make every study day count.**: Start your preparation journey and Explore the demo.

Changes to the shared header: a centred nav, a Creator link from 1280px and in the mobile menu, and "Start free" renamed "Get started" (it keeps `cta_header`).

## Before and after

### The film

| Width | Frame before | Frame after | Share of width after |
| --- | --- | --- | --- |
| 1920×1080 | 1735×976 | 760×428 | 39.6% |
| 1440×900 | 1415×796 | 720×405 | 50.0% |
| 1280×800 | 1237×696 | 680×383 | 53.1% |
| 1024×768 | 1024×576 | 640×360 | 62.5% |
| 768×1024 | 768×432 | 600×338 | 78.1% |
| 390×844 | 390×219 | 350×197 | 89.7% |
| 320×640 | 320×180 | 280×158 | 87.5% |

The frame's size depends on the screen width only. The e2e test checks that 1920×640 gives the same frame as 1920×1080.

| | Before | After |
| --- | --- | --- |
| Film at 3 s on a computer | playing, muted (t ≈ 2.9 s) | paused, no source |
| Film bytes in the first 15 s, 1440×900, no input | 9.2 MB (10.06 MB on production) | 0: no mp4 or captions request |
| Sound | document-wide gesture listeners turned it on after unrelated clicks | only its own button. The test clicks a heading, the page and a tab, presses Space, and confirms the film stays silent and unloaded |
| Playback | autoplay | 720p unless the frame is wider than 1280 device pixels, or always 720p on Save-Data or 2G/3G. Sound on, captions in a fixed box (the choice is remembered), pauses when scrolled away or hidden and stays paused, end actions. A clear message if the file fails |

### Where things are (after scrolling through, `data/performance-after.json`, `m/measure`)

| Width | Creator before (screens down) | Creator after | Page height before → after |
| --- | --- | --- | --- |
| 1920×1080 | 8.43 | 2.41 | 12,331 → 14,150 px |
| 1440×900 | 9.91 | 2.89 | 12,151 → 14,027 px |
| 1280×800 | 11.02 | 3.21 | 12,051 → 13,711 px |
| 768×1024 | 11.00 | 2.46 | 15,322 → 16,798 px |
| 390×844 | 15.56 | 3.85 | 18,450 → 19,657 px |

Before, the creator appeared only as a credit line ("Built with purpose by …"). After, the creator has a section of his own. The page is 7–15% taller (7% on a phone, 15% at 1440px) because it now shows the product: the bento, six screens and the module groups.

### Network and Lighthouse (`data/performance-after.json`, `data/lighthouse-after-local.*`)

| | Before | After |
| --- | --- | --- |
| Transferred in the first 15 s, 1440×900 | 9,637 KB | 505 KB |
| Transferred in the first 15 s, 390×844 | 324 KB | 356 KB |
| Images after scrolling the whole page, 1440×900 | 132 KB (8 images) | 238 KB (9) |
| Images after scrolling the whole page, 390×844 | 81 KB (7) | 106 KB (7) |
| Images fetched but never shown | 0 | 0 (it was 128 KB / 89 KB before commit 036d51d deferred the hidden explorer panels) |
| HTML of `/`, gzip / brotli | 35.8 / 20.9 KB | 59.1 / 34.0 KB |
| Lighthouse mobile: performance | 93 | 92 |
| LCP (simulated slow 4G) | 3,154 ms (the film's poster) | 3,324 ms (the hero's text) |
| FCP | 1,356 ms | 1,506 ms |
| TBT | 46 ms | 56 ms |
| CLS | 0 | 0 |
| Accessibility / Best practices / SEO | 100 / 100 / 100 | 100 / 100 / 100 |
| Unthrottled LCP, 1440×900 | 184 ms, film poster | 184 ms, the dashboard screenshot (fetchpriority high) |

The baseline's own local run gave 93, 3,148 ms and 1,356 ms, so the same-session run of main matches it.

**The lab LCP and FCP are about 150–170 ms slower.** The LCP element is now text, painted in the first paint (observed unthrottled: FCP = LCP = 291 ms). Lighthouse's simulated LCP counts every byte requested before that paint. The page now has more of them: on a phone the HTML is 23 KB larger with gzip (13 KB with brotli, which Vercel serves), the CSS 13 KB larger and the JavaScript 4 KB larger, because the page carries more text and product (1,925 → 2,482 words in `main` as text, 11 → 12 H2s). CLS stays 0.

### SEO and accessibility

- `npm run seo:audit:local`: 0 failures, 0 warnings on all 30 sitemap URLs. The home page has one H1, 2,482 words in main, and WebApplication, VideoObject (now with its captions file), Organization and WebSite JSON-LD.
- All 36 links the old page had are still present (`data/baseline-links.json` against `data/after-links.json`, checked again by the e2e test). Of the 14 links into a part of a page, each lands on an element with that id.
- axe-core 4.12.1 (`data/axe-after.json`) found 0 violations in Lavender, Light, Dark and Crimson Liquid Glass at 1440 and 390px, both before and after the scroll reveal. The e2e test runs the WCAG 2.2 A and AA rules. The first after-run found one violation, now fixed: the window bar's URL label had 3.2–4.0:1 contrast. Two "incomplete" results remain. One is color contrast over gradients, which axe can't compute. The other is `video-caption`, because the captions track is attached when the film starts.

## Tests

- `tests/home.test.ts` (9 tests) checks the section order, the agreed words, module names, links, screenshots and crop regions (inside their pictures, own alts, phone crops above the app's dock), the film player's source (no autoplay, no source before play, no listeners outside the film), the frame maxima, structured data, the FAQ, and that there are no absolute promises or counts of people. `npm test`: 550/550.
- `tests/e2e/home.e2e.mjs` (`npm run test:e2e:home`, 15 scenarios, all passing). It covers HTML, sitemap and JSON-LD, the baseline links, anchors, the first screen and the creator's position, film sizes, no autoplay, playback with sound and captions, the error path, explorer keyboard and image deferral, the demo, sign-up links, the auth redirects (password-reset link → `/reset-password`, other email links → `/auth/callback`, signed in → `/dashboard`, sign-out in progress → stays on `/`), overflow at 320–1920px, the header, reduced motion, no JavaScript, and axe in four themes.
- `npm run test:e2e:creator`: 10/10. `npm run lint`, `check:classes` and `tsc --noEmit` pass.

## Limitations

- **Local, not production.** The branch isn't deployed, so every after-number comes from a local build (gzip, no CDN). Field data (CrUX) was unavailable for the baseline and doesn't exist for this version.
- **The lab LCP regression above is real.** I didn't cut content to recover it. If it matters, the next step is to trim the HTML: the six explorer panels and the image `srcset`s are its largest parts.
- **The mock database has no reviews or changelog entries.** The populated versions of the review and update sections couldn't be shown or browser-tested; only their empty states were. The "database unreachable" state (`EVOLUTION.unavailable`) exists in code but wasn't exercised in a browser, because that needs a second build without Supabase.
- **Playback is tested only with a full Chrome.** Playwright's headless shell can't play H.264, so that scenario needs `CHROME_PATH` and says it was skipped otherwise.
- **Phone crops at 3× density** download the whole 585px phone screenshot (35–45 KB each). Pre-cut files would be smaller, but they add assets that would need regenerating with the screenshots.
- **Analytics:** `reviews_empty_demo` no longer exists, because the empty reviews state no longer has a demo link. New click names: `hero_watch_film`, `home_creator`, `home_creator_linkedin`, `film_play`, `cta_film`, `film_explore`, `film_replay`, `home_explore_<screen>`, `cta_demo`, `cta_closing_demo`.
- **Wording:** the eyebrow "The connected UPSC preparation platform" was dropped. With it, "connected" appeared three times in the first screen.
- **Evidence:** screenshots are in `evidence/after/` (sections at 1440 and 390px, plus Dark). No screen recordings were made.
- **Commit message correction:** commit 036d51d says the HTML carries "about 55% more words". The like-for-like count is 1,925 → 2,482 (+29%).
