# Homepage BEFORE baseline (first-impression redesign)

These measurements come from the 2 Dec 2026 capture, run between 18:53 and 19:20 UTC by the sandbox clock.

- **Production:** https://itsdoordie.site/
- **Local:** `origin/main` at `3572d55`, built with `next build` and served with `next start` on 127.0.0.1:3201. It runs against the mock Supabase on :54501 with `NEXT_PUBLIC_SITE_URL=https://itsdoordie.site` and `VERCEL_ENV=production`.

Everything below was either measured or seen in a screenshot. Numbers come from `data/baseline.json` unless another file is named. Source references point at `origin/main` (`3572d55`).

## Method

- **Browser:** Playwright 1.65.1 with its default headless shell (Chromium 159.0.8154.6) and deviceScaleFactor 1. Each load used a fresh context. An init script set `localStorage["doordie-analytics-consent"] = "denied"`, and no consent banner appeared in any capture.
- **Loading and positions:** each page was loaded with `goto(waitUntil: "load")` plus a fixed wait (3 s for layout readings). Positions are document coordinates, read after scrolling the page through and back to the top. Scrolling did not change the page height, except for +2 px at 768×1024.
- **Film state:** it was read through CDP `Runtime.evaluate` with no user gesture. Playwright's own `page.evaluate` grants user activation, which lets the film start with sound and would skew the autoplay and sound results.
- **Lighthouse:** the repo's `npm run seo:lighthouse` (Lighthouse 12.8.2, mobile, simulated throttling, 3 runs). The script keeps the run with the median performance score. `CHROME_PATH` pointed at the chromium-1255 full build.

## Files

| File | Content |
| --- | --- |
| `evidence/before/desktop-viewport.png`, `laptop-viewport.png`, `mobile-viewport.png` | First viewport at 1440×900, 1280×800 and 390×844, 3 s after load |
| `evidence/before/full-desktop.jpg`, `full-mobile.jpg` | Full page at 1440 and 390 wide, JPEG quality 70, taken after scrolling through so lazy images had loaded |
| `evidence/before/hero-desktop.png`, `film-desktop.png`, `creator-credit-desktop.png`, `features-desktop.png`, `tour-desktop.png`, `trust-desktop.png` | Section crops at 1440 wide |
| `evidence/before/mobile-menu-open.png` | The mobile menu, opened at 390×844 (extra) |
| `data/baseline.json` | All measurements, including the raw network request lists and the sound-test steps |
| `data/baseline-links.json` | Every unique `href`, as `{href, text, inMain, …}`, local and production merged |
| `data/axe-before.json` | axe-core 4.10.2 results |
| `data/lighthouse-before-{local,production}.{json,md}` | Output of the repo's Lighthouse script |
| `data/field-data-before.json` | The PageSpeed Insights / CrUX request and its outcome |

## Section order (production)

Tops and heights are in px, in document coordinates. "Pad" is padding-top/padding-bottom.

| # | Section | Heading | 1440: top / height / pad | 390: top / height / pad |
| --- | --- | --- | --- | --- |
| 1 | `section[aria-label="DoOrDie in under a minute"]` (film) | none | 65 / 836 / 0 | 65 / 277 / 0 |
| 2 | `hero-title` | H1 "DoOrDie: your complete UPSC preparation tracker" | 901 / 1556 / 0 | 342 / 1593 / 0 |
| 3 | `track-title` | Everything your preparation produces, connected | 2457 / 1058 / 96 | 1935 / 2657 / 64 |
| 4 | `tour-title` | What a day of tracking looks like | 3516 / 2265 / 96 | 4592 / 2952 / 64 |
| 5 | `demo-title` | Try it before you sign up | 5781 / 501 / 96 | 7544 / 922 / 64 |
| 6 | `testimonials-title` | What aspirants say about DoOrDie | 6282 / 592 / 96 | 8466 / 736 / 64 |
| 7 | `how-title` | From sign-up to your first weekly review | 6874 / 744 / 96 | 9202 / 1467 / 64 |
| 8 | `why-title` | Notebooks and spreadsheets work, until the preparation gets long | 7617 / 750 / 96 | 10669 / 1361 / 64 |
| 9 | `trust-title` | Built for a long and private preparation (ends with the creator credit) | 8368 / 732 / 96 | 12030 / 1324 / 64 |
| 10 | `status-title` | What's available today | 9100 / 516 / 96 | 13354 / 694 / 64 |
| 11 | `faq-title` | Frequently asked questions (10 closed `<details>`) | 9616 / 942 / 96 | 14048 / 1065 / 64 |
| 12 | `guides-title` | Practical help for running your preparation | 10557 / 646 / 96 | 15113 / 1337 / 64 |
| 13 | `cta-title` | Start organising your UPSC preparation | 11203 / 458 / 80 | 16449 / 540 / 64 |
| — | `footer` | 4 column headings (h2) | 11661 / 514 | 16989 / 1549 |

- **Not rendered in either build:** "What changed lately" (`improvements-title`), because no changelog entry is published.
- **Local vs production:** the only difference is the testimonials band.
  - Production shows one review, "Best UPSC Tracker ever", with a "Read the review" link.
  - The mock database has no reviews, so local shows "No student reviews published yet" with "Explore the demo" and "How DoOrDie works".
  - The band is 568 px tall locally against 592 px on production at 1440, and 647 px against 736 px at 390. That accounts for the page-height difference: 24 px at 1440 and 88 px at 390.

## First viewport

| Viewport | What fills it | H1 | Primary CTA (`a[data-track="cta_hero"]`) |
| --- | --- | --- | --- |
| 1280×800 | Header 65 px (8.1%) and film section 735 px (91.9%) | Not visible: top 929, 129 px below the fold | Not visible: top 1247, 447 px below |
| 1440×900 | Header 65 px (7.2%) and film section 835 px (92.8%) | Not visible: top 1029, 129 px below | Not visible: top 1347, 447 px below |
| 1920×1080 | Header 65 px (6.0%) and film section 1015 px (94.0%) | Not visible: top 1209, 129 px below | Not visible: top 1527, 447 px below |
| 768×1024 | Header 65 px, film section 472 px (46.1%) and hero 487 px (47.6%) | Fully visible (665–848) | Not visible: top 1044, 20 px below |
| 390×844 | Header 65 px, film section 277 px (32.8%) and hero 502 px (59.5%) | Fully visible (438–601) | Not visible: top 875, 31 px below |

The local build gave the same values at all five sizes.

- **Desktop (1280, 1440, 1920):**
  - The film section is exactly one viewport minus 64 px tall, so it ends 1 px below the fold.
  - Only the header and the film are on screen.
  - At 3 s the film was playing muted at about 2.85 s, with the page-drawn caption "starts with a dream." and a "Turn sound on" button at the top right (`desktop-viewport.png`, `laptop-viewport.png`).
- **390×844 (`mobile-viewport.png`):**
  - The film cover shows the DoOrDie mark, "YOUR CIVIL SERVICES PREPARATION COMMAND CENTER.", "PLAN. TRACK. ANALYZE. IMPROVE." and a "Watch the film · 58 s" button.
  - Below it are the note strip, the eyebrow, the H1 and the intro paragraph. The paragraph ends at 843 px, one pixel above the fold.

## Film frame size

`video` and its parent frame `div` had the same size at every viewport.

| Viewport | Video / frame (px) | Frame, % of viewport W × H | Section (px) | Section top | Section, % of viewport H | Computed `max-width` | State at 3 s |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1280×800 | 1237.3 × 696 | 96.7 × 87.0 | 1280 × 736 | 65 | 92.0 | 1237.33px | Playing, muted |
| 1440×900 | 1415.1 × 796 | 98.3 × 88.4 | 1440 × 836 | 65 | 92.9 | 1415.11px | Playing, muted |
| 1920×1080 | 1735.1 × 976 | 90.4 × 90.4 | 1920 × 1016 | 65 | 94.1 | 1735.11px | Playing, muted |
| 768×1024 | 768 × 432 | 100 × 42.2 | 768 × 472 | 65 | 46.1 | 1635.56px (not limiting) | Playing, muted |
| 390×844 | 390 × 219.4 | 100 × 26.0 | 390 × 277 | 65 | 32.8 | 1315.56px (not limiting) | Paused at 0, cover shown |

**Sizing:** the frame is `aspect-video w-full max-w-[calc((100svh - 6.5rem) * 16/9)]` (`src/components/marketing/home-film.tsx:308`). At the desktop sizes the frame height is the viewport height minus 104 px. The section adds a 40 px note strip, which is 57.6 px at 390 because the note wraps there.

**HTML as served:** `<video controls playsInline muted preload="none" width="1920" height="1080">` with one mp4 `<source>` and a captions `<track>`. There is no `autoplay` attribute and no `poster` attribute. The cover is a `next/image` with `priority`.

**What the film did (observed, with the deciding code at `home-film.tsx:148–187`):**
- **768 px and wider:** after the load event and idle, it tried to play with sound. Chromium refused, so it played muted with captions and "Turn sound on". This was observed at 1280, 1440, 1920 and 768.
- **No autoplay:** viewports up to 767 px, reduced motion, Save-Data, or a "slow" connection (effectiveType 2g/3g, or `downlink` below 2 Mbps) get the cover and "Watch the film". It was observed three times:
  - at 390;
  - at 1440 with `prefers-reduced-motion: reduce`;
  - at 1440 in the chromium-1255 full build, which reported `navigator.connection.downlink` = 1.45 to 1.55 Mbps.
- **Off screen:** it pauses when less than 30% of the frame is on screen (`home-film.tsx:256`). It paused when scrolled to 27.8% visible.
- **End of the film:** the source shows a cover with "Start tracking free" (`cta_film`) and "Watch again". No capture ran long enough to reach the end of the 58 s film.

## Document positions

Each cell is the top in px, then viewport heights from the top, then % of page height.

| Viewport | H1 | First H2 ("Everything your preparation produces, connected") | Creator credit | Footer | Page height |
| --- | --- | --- | --- | --- | --- |
| 1280×800 | 929 · 1.16 · 7.7% | 2481 · 3.10 · 20.5% | 8843 · 11.05 · 73.2% | 11561 · 14.45 · 95.7% | 12075 (15.09 vh) |
| 1440×900 | 1029 · 1.14 · 8.5% | 2581 · 2.87 · 21.2% | 8943 · 9.94 · 73.5% | 11661 · 12.96 · 95.8% | 12175 (13.53 vh) |
| 1920×1080 | 1209 · 1.12 · 9.8% | 2761 · 2.56 · 22.3% | 9123 · 8.45 · 73.8% | 11841 · 10.96 · 95.8% | 12355 (11.44 vh) |
| 768×1024 | 665 · 0.65 · 4.3% | 2147 · 2.10 · 14.0% | 11326 · 11.06 · 73.6% | 14265 · 13.93 · 92.7% | 15387 (15.03 vh) |
| 390×844 | 438 · 0.52 · 2.4% | 2027 · 2.40 · 10.9% | 13219 · 15.66 · 71.3% | 16989 · 20.13 · 91.6% | 18538 (21.96 vh) |

Local has the same H1 and first-H2 positions. Everything after the testimonials band sits higher locally:

| Viewport | Credit | Footer | Page height |
| --- | --- | --- | --- |
| 1280 | 8819 | 11538 | 12051 |
| 1440 | 8919 | 11638 | 12151 |
| 1920 | 9099 | 11818 | 12331 |
| 768 | 11262 | 14200 | 15322 |
| 390 | 13131 | 16901 | 18450 |

## Creator credit

- **Text:** "Built with purpose by **Aman Jaiman**, Software Engineer and Creator of DoOrDie."
- **Markup:** a 36×36 avatar sits before the text, and "Aman Jaiman" links to `/creator` (`src/components/marketing/creator-credit.tsx:36`).
- **Placement:**
  - It is the last item of the Trust band, the 9th of 13 sections in `main`, below "How DoOrDie handles your data, in the Trust Center" and a divider line (`src/app/(marketing)/page.tsx:518`).
  - It sits about 73% of the way down the page at every size measured. That is 9.94 viewports down at 1440×900 and 15.66 at 390×844 (`creator-credit-desktop.png`).
- **Other links to `/creator`:** the footer has a "Meet the Creator" link.

## Navigation

- **Header:**
  - The header uses `position: sticky; top: 0; z-index: 40`. It is 65 px tall, including a 1 px bottom border, with a background of `rgba(247,246,252,0.85)` and `backdrop-filter: blur(24px)` (`src/components/marketing/site-header.tsx:14`).
  - After scrolling 2,500 px, it was still at `top: 0` at all five viewports.
- **Desktop, ≥1024 px (`hidden lg:block`):**
  - Logo → `/`.
  - Features → `/features`, Free tools → `/resources`, Guides → `/blog`, About → `/about`.
  - Sign in → `/login` and Start free → `/signup` (`cta_header`).
- **Below 1024 px** (Tailwind's `lg` breakpoint; measured at 390):
  - The header shows the logo and a "Menu" `<summary>` (`mobile-site-menu.tsx`). Opened, it lists Features, Free tools, Guides, About, Sign in and Start free in a translucent panel over the film (`mobile-menu-open.png`).
  - The summary has no `aria-expanded` attribute; the open state is `details[open]`.
  - While the menu is closed, its links are still in the DOM. They are the six hidden duplicates counted under Internal links.

## Product screenshots (homepage use)

| File (public/product) | Where | Shown at 1440 | Shown at 390 | Candidate fetched at 1440 / 390 (DPR 1) |
| --- | --- | --- | --- | --- |
| `dashboard.webp` (1920×1200) | Hero | 1022×639 | 348×218 | w=1080 / w=640 |
| `dashboard-mobile.webp` (585×1266) | Hero, overlapping the dashboard | 217×470 | hidden below 1024 px | w=256 / not fetched |
| `journal-entry.webp`, `subjects.webp`, `revision.webp`, `mocks.webp` (1920×1200) | Tour, one per row | 617×386 each | 348×218 each | w=640 |

All of these are lazy-loaded `next/image` elements without `fetchpriority`. At 1440 the tour shots are drawn at 617/1920 = 32% of their source width.

**What the images show** (viewed from `origin/main`'s files):
- **App chrome:**
  - `dashboard`, `subjects`, `revision` and `mocks` all show the same chrome: an icon rail, plus a sidebar headed "DoOrDie / Prep, documented".
  - The sidebar groups are:
    - **Essentials:** Daily Journal, Goals, Life Dashboard, Revision (badge "7").
    - **Command:** Command Center, Roadmap, Milestone Timeline.
    - **Daily Engine:** Current Affairs, Mistake Tracker, Habits, Library.
    - **Analytics:** Study Heatmap, then Subject Progress and Mock Analytics fading out at the bottom edge.
  - The top bar reads "Search pages… ⌘K", "186 days to CSE 2027" and "Log today".
  - The sidebar fills the left of each image, up to about x≈530 of 1920 px. That figure was read off the image, not measured.
- **Highlighted sidebar item:** Command Center in `dashboard`, Revision in `revision`, and Subject Progress (in the faded strip) in `subjects`. In `mocks`, the matching item, Mock Analytics, is in the faded, cut-off strip.
- **`journal-entry.webp`:** an "Edit entry · 18 Nov 2026" dialog over a blurred app.
- **Sample data:** the sample persona is "Meera, Wed 18 Nov, Day 150 … 186 days to go".
- **Phone screenshot:** `dashboard-mobile.webp` shows the phone layout with a bottom tab bar: Journal, Goals, Life, Revision, More.
- **Naming:** sidebar labels differ from the homepage's names:
  - "Subject Progress" against "Syllabus tracker";
  - "Mistake Tracker" against "Mistake notebook";
  - "Daily Journal" against "Daily study journal" or "Daily study tracker".
- **Changes in the working tree:** the working tree of `/projects/sandbox/OPCivilService` has modified copies of these files (not made by this capture). Production and `origin/main` are the "before".

## Repeated content (observed)

- **`/signup`:** four anchors (two in the header, one of them the hidden mobile duplicate, and two in `main`), plus the film end card. They carry three labels: "Start free", "Start tracking free" and "Create your free account".
- **`/demo`:**
  - Production `main` has two links ("Try the demo", "What's in the demo") and the "Start the demo" button; the footer adds "Interactive demo".
  - Local `main` has three links.
- **Feature pages linked more than once in `main`:** `/upsc-syllabus-tracker` ×3, `/daily-study-tracker` ×3, `/upsc-revision-tracker` ×3 and `/upsc-mock-test-tracker` ×2 (plus `#mistakes`). All of them appear again in the footer.
- **The same four features (journal, syllabus, revision, mocks) recur:** in the "What it tracks" cards, the four tour rows, the "How it works" steps and the FAQ ("How do I track UPSC syllabus completion?", "Can I keep a daily study log?", "Can I track revisions?").
- **The sample-data notice appears three times:** under the film ("Every screen is the real app, filmed with a sample account and made-up data."), under the hero screenshots ("Screenshots from the app, using a sample account with made-up data.") and in the tour intro ("…shown with a sample account.").
- **The hero facts list repeats later content:**
  - "Where it works" matches the Trust card "Works on any device".
  - "Who runs it" matches the Trust card "Independent".
  - "What it costs" matches the FAQ "Is DoOrDie free?" and the CTAs.
- **The opening sentence of the hero intro** ("DoOrDie is a free UPSC study tracker and preparation planner…") repeats the meta description's opening.

## Spacing (measured)

- **Band padding:** 96 px top and bottom at 768 px and wider (`py-16 sm:py-24`, `ui.tsx:117`), and 64 px at 390. The closing CTA band uses 80 px. Adjacent bands' content is therefore 192 px apart on desktop and 128 px apart on mobile. Raised bands (tour, testimonials, why, FAQ) add a 1 px border and a white background at 90% opacity.
- **Content width:** 1088 px (x 176–1264 at 1440, x 96 at 1280, x 416 at 1920), 704 px at 768 and 350 px at 390. The H1 and the first H2 measured 768 px wide at 1280, 1440 and 1920.
- **Hero spacing:**

  | Element | 1440 | 390 |
  | --- | --- | --- |
  | Film section ends | 901 | 342 |
  | Eyebrow | 997 (96 px below the film) | 406 (64 px below) |
  | H1 | 1029–1151 | 438–601 |
  | Intro paragraph | 1175–1315 | 625–843 |
  | CTAs | 1347–1395 | 875–923 and 935–983 (stacked) |
  | Facts list | 1435–1605 | 1023–1488 |
  | Screenshot frame | 1661–2329 | 1544–1791 |
  | Hero ends | 2457 | 1935 |

- **Grids:**
  - The feature cards are 4 columns × 2 rows at 1440, with a 330 px row pitch. At 390 they are 1 column, about 285 px per card, and the band is 2,657 px (3.1 viewports).
  - The tour rows are 480–525 px apart at 1440 and 657–686 px apart at 390. The tour band is 2,952 px at 390.
- **Footer:** 514 px tall at 1440 and 1,549 px at 390 (8.4% of the page).

## Conversion actions

| Text | Element → target | `data-track` | Where | When it is shown |
| --- | --- | --- | --- | --- |
| Start free | a → `/signup` | `cta_header` | Header | In the bar at ≥1024 px. Below that, only inside the opened menu, as a second element with the same `data-track` |
| Sign in | a → `/login` | none | Header | As above |
| Turn sound on | button (an overlay on the top 80% of the frame does the same) | none | Film | Desktop, while it plays muted (observed) |
| Watch the film · 58 s | button | none | Film | Up to 767 px, reduced motion, Save-Data or a slow connection (observed) |
| Start tracking free / Watch again | a → `/signup` / button | `cta_film` / none | Film end card | Only after the film ends (from source; not reached) |
| Start tracking free | a → `/signup` | `cta_hero` | Hero | Always; below the fold at all five sizes |
| Try the demo | a → `/demo` | `cta_hero_demo` | Hero | Always |
| Start the demo | button: sets demo mode, then `location.assign("/dashboard")` | `demo_start` | Demo band | Always |
| What's in the demo | a → `/demo` | `home_demo_details` | Demo band | Always |
| Read the review | a → `/reviews` | none | Testimonials | Production only |
| Explore the demo / How DoOrDie works | a → `/demo` / a → `/trust` | `reviews_empty_demo` / none | Testimonials | Local only (no reviews) |
| Create your free account | a → `/signup` | `cta_footer` | Closing CTA band | Always |
| See every feature | a → `/features` | none | Closing CTA band | Always |
| Install app / Install the app | button | `install_header` / `install_page` | Header / Trust card | Only when the browser offers installation; not rendered in these runs |

## Internal links

The full list is in `data/baseline-links.json`.

- **Production at 1440:** 78 anchors (13 header, 35 `main`, 29 footer, 1 skip link) with 36 unique `href`s. 26 of them appear in `main`.
- **No external links.** All 36 are site paths or `#main`.
- **Only outside `main`:** `#main`, `/`, `/about`, `/login`, `/changelog`, `/contact`, `/privacy-policy`, `/terms` and two guides (`/blog/upsc-revision-schedule-spaced-repetition`, `/blog/how-to-analyse-upsc-mock-test`).
- **Local:** 79 anchors and the same 36 unique `href`s. Text and placement differ for three of them:
  - `/demo`: local adds "Explore the demo" in `main`.
  - `/reviews`: production's "Read the review" is in `main`; locally it is only in the footer.
  - `/trust`: local adds "How DoOrDie works" in `main`.

## SEO content

Local and production match except where the table says otherwise.

| Item | Value |
| --- | --- |
| Title | "DoOrDie – Free UPSC Study Tracker & Preparation Planner" (55 characters) |
| Meta description | "DoOrDie is a free UPSC study tracker and preparation planner: log study hours, track the syllabus topic by topic, schedule spaced revision and analyse mock tests." (162 characters) |
| Canonical | `https://itsdoordie.site` |
| Robots | `<meta name="robots" content="index, follow">`; no `X-Robots-Tag` header on either build |
| Open Graph | `og:title`, `og:description`, `og:url` = https://itsdoordie.site, `og:site_name` DoOrDie, `og:locale` en_IN, `og:image` /og/doordie.png 1200×630 with `og:image:alt`, `og:type` website |
| Twitter | `summary_large_image`, plus title, description, image and image alt |
| JSON-LD | 3 scripts (2 in `main`, 1 after the footer), all parse. Top-level types: WebApplication (`/#app`), VideoObject, Organization (`/#organization`), WebSite (`/#website`). Nested: Offer, Person, ImageObject, ContactPoint |
| Preloads | 5 woff2 fonts; 1 image preload (the film cover, `imagesrcset` 640w–3840w, `imagesizes="(min-width: 1800px) 1800px, 100vw"`); the webpack chunk (`fetchpriority="low"`); 1 stylesheet. Nothing preloads the video |
| Headings | 1 H1. 15 H2s: 11 in `main` and 4 in the footer. 36 H3s on production, 35 locally (the review title) |
| Words in `main` | Rendered: 1,575–1,578 on production and 1,570–1,573 locally. The count moves with the film's caption line. Another 543 words sit inside the 10 closed FAQ answers. All text, without scripts: 1,927 on production and 1,925 locally |
| Images in `main` | 8: the film cover (no `loading` attribute, `alt=""`), dashboard, phone dashboard, 4 tour shots, and the creator avatar (`alt=""`). The other 7 are `loading="lazy"`. None has `fetchpriority` |
| HTML | 253,832 bytes decoded. Production served 30,148 bytes brotli-encoded, with `cache-control: public, max-age=0, must-revalidate` |

## Heading outline (`main`, production)

Each row gives the heading's top in px at both sizes.

| # | Tag | Text | Top at 1440×900 | Top at 390×844 |
| --- | --- | --- | --- | --- |
| 1 | h1 | DoOrDie: your complete UPSC preparation tracker | 1029 | 438 |
| 2 | h2 | Everything your preparation produces, connected | 2581 | 2027 |
| 3 | h3 | Syllabus tracker | 2856 | 2391 |
| 4 | h3 | Daily study journal | 2856 | 2676 |
| 5 | h3 | Spaced revision | 2856 | 2961 |
| 6 | h3 | Mock analytics | 2856 | 3246 |
| 7 | h3 | Goals and a daily plan | 3186 | 3531 |
| 8 | h3 | Mistake notebook | 3186 | 3816 |
| 9 | h3 | Current affairs notes | 3186 | 4101 |
| 10 | h3 | Sleep and wellbeing | 3186 | 4363 |
| 11 | h2 | What a day of tracking looks like | 3640 | 4685 |
| 12 | h3 | Log the day in a few minutes | 3826 | 4873 |
| 13 | h3 | Watch the syllabus fill in | 4322 | 5558 |
| 14 | h3 | Revision that comes back on time | 4847 | 6244 |
| 15 | h3 | Know whether your mocks are improving | 5327 | 6901 |
| 16 | h2 | Try it before you sign up | 5946 | 7677 |
| 17 | h2 | What aspirants say about DoOrDie | 6407 | 8559 |
| 18 | h3 | Best UPSC Tracker ever (production only) | 6608 | 8842 |
| 19 | h2 | From sign-up to your first weekly review | 6998 | 9294 |
| 20 | h3 | Create a free account | 7179 | 9523 |
| 21 | h3 | Set up in a minute | 7179 | 9696 |
| 22 | h3 | Log each study day | 7179 | 9915 |
| 23 | h3 | Revise what is due | 7398 | 10089 |
| 24 | h3 | Take mocks and log them | 7398 | 10285 |
| 25 | h3 | Review every week | 7398 | 10481 |
| 26 | h2 | Notebooks and spreadsheets work, until the preparation gets long | 7742 | 10762 |
| 27 | h3 | A notebook | 7961 | 11043 |
| 28 | h3 | A spreadsheet | 7961 | 11349 |
| 29 | h3 | A dedicated tracker | 7961 | 11655 |
| 30 | h2 | Built for a long and private preparation | 8492 | 12122 |
| 31 | h3 | Private to your account | 8654 | 12307 |
| 32 | h3 | Export or delete any time | 8654 | 12533 |
| 33 | h3 | Works on any device | 8654 | 12760 |
| 34 | h3 | Independent | 8654 | 12986 |
| 35 | h2 | What's available today | 9224 | 13445 |
| 36 | h2 | Frequently asked questions | 9741 | 14140 |
| 37 | h3 | What is a UPSC preparation tracker? | 9835 | 14258 |
| 38 | h3 | How do I track UPSC syllabus completion? | 9899 | 14346 |
| 39 | h3 | Can I track Prelims and Mains preparation separately? | 9964 | 14434 |
| 40 | h3 | Can I keep a daily study log? | 10028 | 14522 |
| 41 | h3 | Can I track revisions? | 10093 | 14587 |
| 42 | h3 | Can I see how my preparation is progressing? | 10158 | 14651 |
| 43 | h3 | Can I use it on more than one device? | 10222 | 14739 |
| 44 | h3 | How is DoOrDie different from a general study planner or to-do app? | 10287 | 14827 |
| 45 | h3 | Is DoOrDie free? | 10351 | 14939 |
| 46 | h3 | Do I need to register? | 10416 | 15003 |
| 47 | h2 | Practical help for running your preparation | 10681 | 15205 |
| 48 | h2 | Start organising your UPSC preparation | 11332 | 16562 |

Locally, row 18 is absent, and every heading after it is 23–24 px higher at 1440 and 88–89 px higher at 390. The 1 px spread comes from rounding.

## Animation

- **Desktop: the cover crossfade.** The cover fades out with a 0.7 s opacity transition (`cubic-bezier(0,0,0.2,1)`). Sampled cover opacity after the load event:

  | Time after load | Cover opacity |
  | --- | --- |
  | +0 ms | 1 |
  | +250 ms | 0.56 |
  | +500 ms | 0.14 |
  | +750 ms | 0.008 |
  | +1000 ms | 0 |

  That transition was the only running animation in the first 5 s after load. At 390 the cover stays at opacity 1 and nothing runs.
- **Hover and focus transitions:** 32 elements in the header and `main` use 0.15 s or 0.2 s, and 4 more use 0.16–0.18 s.
- **None of these in the production HTML:** `data-reveal`, `animate-*` classes, marquee, framer-motion.
- **Reduced motion:** `globals.css:2199–2207` cuts animation and transition durations to 0.01 ms. With reduced motion the film did not start.
- **Pause and resume:** the film pauses off screen and resumes when back (see the film section).

## Network: production, first 15 s after navigation

| | 1440×900 | 390×844 | 390×844 at 3×, `isMobile`, touch (extra) |
| --- | --- | --- | --- |
| DOMContentLoaded / load (ms after the document request) | 230 / 343 | 251 / 312 | 171 / 256 |
| Page requests over the network (data: URIs not counted) | 34 | 26 | 26 |
| Bytes transferred, page | 10,454,685 | 299,634 | 328,972 |
| Service-worker requests / bytes (sw.js and the precache) | 8 / 150,128 | 8 / 151,985 | 8 / 151,246 |
| **Total incl. service worker** | **10,604,813** | **451,619** | **480,218** |
| Finished before the load event | 26 requests, 345,041 B | 24, 285,840 B | 23, 281,615 B |
| After load, within 15 s | 8, 10,109,644 B | 2, 13,794 B | 3, 47,357 B |
| **mp4 requests / bytes** | **1 / 10,063,571** | **0 / 0** | **0 / 0** |
| Film at 10 s | Playing by itself, **muted**, t = 9.50 s, buffered 0–21.36 s, "Turn sound on" shown | Paused at 0, `preload="none"`, "Watch the film" | As at 390 |
| Film at 15 s | Playing, muted, t = 14.50 s, buffered 0–28.48 s | Paused at 0 | Paused at 0 |

- **Before the load event, at 1440:**
  - The document: 31,447 B.
  - 5 fonts: 56,260 B.
  - 4 stylesheets: 29,914 B.
  - 11 scripts: 146,112 B.
  - The captions file: 831 B.
  - 4 images: the cover at w=1920 (33,012 B), and the dashboard (28,209 B), phone dashboard (11,940 B) and journal-entry (7,316 B) screenshots, which loaded lazily but before the load event.
- **After the load event, at 1440:**
  - The film: `GET /media/doordie-film.mp4` with `Range: bytes=0-`, answered 206. It started 390 ms after the document request (47 ms after load) and was still open at 15 s. By then 10,063,571 B had arrived, 58.9% of the 17,086,420 B file.
  - 4 RSC prefetches for the header links (`/features`, `/resources`, `/blog`, `/about`): 42,423 B.
  - 3 small page chunks: 3,650 B.
- **At 390:** after load came 1 RSC prefetch (`/demo`) and its page chunk.
- **How bytes were counted:**
  - Finished requests use CDP `loadingFinished.encodedDataLength`.
  - The open mp4 uses response headers plus `dataReceived` chunks up to 15 s. On finished requests that method summed to 92.3% of `loadingFinished`, so the mp4 figure is a slight undercount.
  - Bytes depend on this sandbox's connection speed.

## Sound behaviour (production, 1440×900)

Each row starts from a fresh browser with no input before 10 s. In rows A, A2, B and C the film was playing muted at 10 s, with "Turn sound on" shown.

| Input at about 10 s | Film visible | Result |
| --- | --- | --- |
| A. Click the H1 after Playwright's scroll-into-view (centres it; scrollY 640) | 27.8%. The film had **paused** before the click | `muted` stayed **true**; still paused; "Turn sound on" still shown |
| A2. Click the H1 after the smallest scroll that shows it (scrollY 251) | 76.6% | `muted` became **false** within 300 ms; kept playing (10.52 → 12.52 s); "Turn sound on" removed |
| B. Click the note text under the film (`p`, not a link) | 100% | `muted` became **false**; kept playing |
| C. Press Tab once (focus moved to "Skip to content") | 100% | `muted` became **false**; kept playing |
| D. No input, `prefers-reduced-motion: reduce` | 100% | Not started; "Watch the film" shown |
| E. No input, chromium-1255 full build (downlink 1.45) | 100% | Not started; "Watch the film" shown |

- **Result:** a click or key press anywhere outside the film turns its sound on, provided it is not on a link, the film is playing and at least 30% of it is on screen. This comes from a capture-phase `pointerup` / `touchend` / `keydown` listener on `document` (`home-film.tsx:270–301`; links excluded at line 278).
- **Why the H1 click in A did nothing:** scrolling the H1 to the centre of the viewport left 27.8% of the film on screen, so the film paused first.
- **Audio output:** Playwright runs headless Chromium with `--mute-audio`, so nothing was audible. The results are the page's `video.muted` property.

## Core Web Vitals

**Lab: Lighthouse, mobile, simulated throttling.** Median of 3 runs, Lighthouse 12.8.2.

| | Perf | A11y | Best pr. | SEO | LCP | FCP | TBT | CLS | Speed Index | Bytes | LCP element |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Local | 93 | 100 | 100 | 100 | 3,148 ms | 1,356 ms | 43 ms | 0.000 | 1,356 ms | 410,570 (401 KB) | Film cover `img` |
| Production | 98 | 100 | 100 | 100 | 2,346 ms | 1,211 ms | 60 ms | 0.000 | 1,211 ms | 375,238 (366 KB) | Film cover `img` |

- Both runs exited 0.
- Local had one warning: LCP 3,148 ms against the script's 2,500 ms warn level. Production missed no thresholds.
- Both byte totals (401 KB and 366 KB) are smaller than either film file (7.8 MB and 17.1 MB).

**Field data (CrUX through the PageSpeed Insights API, no key): not available.** All 3 requests returned HTTP 429 `RESOURCE_EXHAUSTED` ("Queries per day" quota of the keyless consumer), at 19:12:02, 19:12:32 and 19:13:02 UTC. Whether `loadingExperience` or `originLoadingExperience` holds data for the URL or origin is unknown (`data/field-data-before.json`).

**Unthrottled browser readings (not Core Web Vitals):** these come from the network runs, read with PerformanceObserver.

| Run | LCP | LCP element | CLS in 15 s, no input |
| --- | --- | --- | --- |
| 1440 | 324 ms | Film cover at w=1920 | 0 |
| 390 | 284 ms | Cover at w=640 | 0 |
| 390 at 3× | 308 ms | Cover at w=1200 | 0 |

## Accessibility (axe-core 4.10.2, production)

| Viewport | Violations | Passes | Incomplete (needs review) |
| --- | --- | --- | --- |
| 1440×900 | 0 | 45 | color-contrast (serious), 233 nodes, e.g. the header "Sign in" link |
| 390×844 | 0 | 45 | color-contrast (serious), 230 nodes, e.g. `.h-9` |

- The site's CSP blocks `cdn.jsdelivr.net`, so a plain `addScriptTag({url})` failed. axe was then injected the same way in a context with `bypassCSP: true`.
- Lighthouse accessibility scored 100 on both builds.

## Horizontal overflow (production)

`scrollWidth − innerWidth` was **0** at every width, both 2 s after load and after scrolling through:

| Width | 320 | 375 | 390 | 430 | 768 | 1024 | 1280 | 1440 | 1920 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Height | 640 | 844 | 844 | 844 | 1000 | 1000 | 900 | 900 | 900 |
| Overflow (px) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

## Problems and limits

- **Paths:** this sandbox wipes `/tmp` between commands and stops background processes when a command ends.
  - The worktree was put at `/root/.cache/doordie-baseline` and the helper scripts at `/root/.cache/baseline-scripts/`, both outside the repo.
  - The mock Supabase, `next start` and Chrome were started and stopped inside single commands.
- **Chromium full build:** it needed a writable `XDG_CONFIG_HOME` to start (its crash handler failed otherwise). It also reported a 1.45–1.55 Mbps downlink, which stops the film from starting. The Playwright captures therefore used the headless shell, which reported 9.5–10 Mbps.
- **Section crops:** in a first attempt, the sticky header was drawn across crops taller than the viewport. The crops were captured again with `header{position:static}` applied only during capture. The header is the first element, so nothing moved.
- **Lighthouse output:** the repo's script stores only the median run, so per-run numbers are not available.
- **Local vs production:** the local build differs from production only in database-driven content (the reviews).
