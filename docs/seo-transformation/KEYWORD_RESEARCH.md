# Keyword research

The searches DoOrDie could answer, grouped by intent, with the evidence for
each. It extends the November research in
[`../SEO_KEYWORD_MAP.md`](../SEO_KEYWORD_MAP.md) rather than replacing it; the
one-keyword-one-page assignments are in [`KEYWORD_MAPPING.md`](KEYWORD_MAPPING.md).

## Sources, and what they can't tell us

| Source | Used | What it shows |
| --- | --- | --- |
| Google autocomplete, India (`gl=in`) | 77 seeds plus a–z expansions on 17 Nov 2026 ([`../seo-research/suggestions-2026-11.json`](../seo-research/suggestions-2026-11.json)); 20 new seeds on 1 Dec 2026 ([`../seo-research/suggestions-2026-12-delta.json`](../seo-research/suggestions-2026-12-delta.json)) | That a phrase is typed, and its common variants. **Not how often.** |
| Search results (the audit's search tool, 1 Dec 2026) | 11 queries | Who answers a query today. Not Google itself, so positions are indicative |
| Competitor pages (fetched 1 Dec 2026) | 8 sites | Titles, H1s, structured data, positioning |
| Google Search Console | **Not available** | Real impressions, clicks, positions. The first real demand data once the site is indexed |
| Google Trends, Bing Webmaster Tools, paid keyword tools | Not available | – |

**No search volume, keyword difficulty, traffic or ranking figure appears in
this document, because none was measured.** "Demand evidence" is what
autocomplete showed; "competition" is a judgement from the results seen.
Current DoOrDie ranking is "not found" for every query: the site did not appear
in any result.

## Brand

| Keyword | Evidence (1 Dec) | Intent | Target | Priority |
| --- | --- | --- | --- | --- |
| doordie | Suggestions are all "do or die": slogan, meaning in Hindi and Tamil, movie, movie 2026, stylish name, wallpaper. Results: a rap group, fight shorts, a rugby club | Ambiguous; mostly not about DoOrDie | `/` | P1 |
| doordie upsc | No suggestions | Navigational | `/` | P1 |
| doordie app | Suggestions are "do or die app/apple music/approach/apparel" | Ambiguous | `/` | P2 |
| doordie study tracker, doordie preparation tracker | No suggestions | Navigational | `/` | P1 |
| itsdoordie, itsdoordie.site | Bare URL in results | Navigational | `/` | P1 |

What follows: the brand is unknown to search engines and its name means
something else to almost everyone. Branded traffic has to be built (mentions
that say "DoOrDie UPSC", a consistent name on every page and profile) before it
can be measured. Brand queries are tracked in Search Console with the regex
`do ?or ?die|itsdoordie` ([`SEARCH_CONSOLE_SETUP.md`](SEARCH_CONSOLE_SETUP.md#branded-and-non-branded-queries)).

## Product: looking for a tracker or planner

| Keyword | Secondary | Evidence | Intent | Competition (judgement) | Target | Priority |
| --- | --- | --- | --- | --- | --- | --- |
| UPSC study tracker | upsc study tracker app, upsc study tracker pdf | Exact + "app", "pdf" (17 Nov); "upsc study tracker app" exact (1 Dec) | Tool | Medium: upscstudytracker.co.in, Aspirant Sarthi, Play Store apps | `/` | P1 |
| UPSC preparation tracker | ias preparation tracker | Exact (Google also suggests it for "ias preparation tracker") | Tool | Medium | `/` | P1 |
| UPSC tracker | upsc tracker app/website/sheet/pdf/excel | 10 variants, including other products' names ("mission upsc tracker", "upsc tracker pro") | Tool, partly navigational | Medium–high | `/` | P1 |
| UPSC preparation planner | upsc preparation plan, plan for 1 year | Exact + 9 variants (1 Dec) | Tool and info | Medium | `/` (tool), `/blog/how-to-make-upsc-study-plan` (plan) | P1 |
| free UPSC tracker | best free upsc tracker | No suggestions | Tool | Low (judgement) | `/` | P2 |
| UPSC preparation app | free, download, in hindi, by government | 10 variants | Tool | High: coaching apps | `/features` | P2 |
| UPSC progress tracker | upsc preparation progress tracker | Exact, but its other suggestions are UPS and Royal Mail parcel tracking | Tool | Low–medium | `/upsc-progress-tracker` | P2 |
| best app for UPSC preparation | free, offline, reddit, hindi medium | 10 variants | Comparison | High | future comparison guide | P3 |
| upsc app, upsc dashboard | – | Suggestions are UPSC's application portal | Navigational (to UPSC) | – | none | Not targeted |

## Syllabus

| Keyword | Evidence | Intent | Target | Priority |
| --- | --- | --- | --- | --- |
| UPSC syllabus tracker | Exact + pdf, excel, app, mains, prelims, cse | Tool (and file) | `/upsc-syllabus-tracker` | P1 |
| upsc prelims / mains syllabus tracker | Both exact | Tool | `/upsc-syllabus-tracker` | P2 |
| upsc syllabus checklist (pdf) | 10 variants | File | planned printable checklist | P2 |
| upsc syllabus, topic wise, pdf | 10 variants each | Info / file (UPSC's document) | not targeted (would repeat UPSC) | – |

## Planning and time

| Keyword | Evidence | Intent | Target | Priority |
| --- | --- | --- | --- | --- |
| UPSC study planner | 10 variants (pdf, excel, 2026, 2027, app) | Tool / file | `/upsc-study-planner` | P1 |
| upsc planner, upsc planner 2027 | 10 variants (book, diary, app) | Tool / product | `/upsc-study-planner` | P2 |
| how to make a UPSC study plan | variants (working professionals, beginners, 6 months) | Info | `/blog/how-to-make-upsc-study-plan` | P1 |
| upsc study plan for working professionals | in four seeds' suggestions | Info | planned guide | P1 next |
| upsc daily timetable / routine / planner pdf | 10 variants | Info / file | planned guide + printable | P2 |
| upsc weekly planner | exact | Tool / file | `/resources/weekly-review-template` | P3 |
| how many hours to study for UPSC | 10 variants | Info | `/blog/how-many-hours-to-study-for-upsc` | P1 |
| days left for UPSC Prelims 2027, upsc countdown | 10 variants each | Tool, time-bound | `/resources/upsc-prelims-2027-countdown` | P1 |

## Revision

| Keyword | Evidence | Intent | Target | Priority |
| --- | --- | --- | --- | --- |
| UPSC revision tracker | Exact | Tool | `/upsc-revision-tracker` | P1 |
| upsc revision planner / plan | Exact | Tool | `/upsc-revision-tracker` | P2 |
| spaced repetition for UPSC, schedule | 6 variants | Info | `/blog/upsc-revision-schedule-spaced-repetition` | P1 |
| spaced repetition calculator | not seeded | Tool | `/resources/spaced-revision-calculator` | P2 |

## Mock tests and mistakes (new pages in this branch)

| Keyword | Evidence (1 Dec) | Intent | Competition (judgement) | Target | Priority |
| --- | --- | --- | --- | --- | --- |
| UPSC negative marking calculator | Exact + prelims, csat, gs, cse, "1 3 negative marking calculator upsc" | Tool | High: Testbook, PW, Vajiram & Ravi, padhai.ai, understandupsc | `/resources/upsc-negative-marking-calculator` | P1 |
| UPSC prelims score calculator, upsc marks calculator | 10 variants each (2025, 2026, csat, online) | Tool, seasonal (peaks after Prelims) | High | same page (secondary) | P1 |
| UPSC mock test tracker | No suggestions | Tool | Low | `/upsc-mock-test-tracker` | P2 |
| upsc mock test analysis, mock test analysis sheet upsc | 5 variants | Info / file | Medium | `/blog/how-to-analyse-upsc-mock-test` (info); `/upsc-mock-test-tracker` (tool) | P1 |
| mistake notebook | 10 variants, mostly NEET and JEE (template, app, pdf, "kaise banaye") | Info / file | Medium | `/blog/upsc-mistake-notebook` | P2 |
| upsc mistake notebook, upsc mistake tracker | No suggestions | Info / tool | Low | guide (info), mock tracker (tool) | P2 |

## Consistency and habits

| Keyword | Evidence | Intent | Target | Priority |
| --- | --- | --- | --- | --- |
| UPSC daily study tracker | (seeded as "upsc daily journal", "upsc study hours") | Tool | `/daily-study-tracker` | P1 |
| upsc habit tracker | Exact (17 Nov and 1 Dec) | Tool | `/daily-study-tracker` (section) | P2 |
| how to maintain consistency in UPSC preparation | 3 variants | Info | `/blog/consistency-in-upsc-preparation` | P1 |
| upsc journal, upsc daily journal | variants (also physical journal books) | Tool / product | `/daily-study-tracker` | P2 |

## Current affairs (researched, no page yet)

| Keyword | Evidence (1 Dec) | Intent | Target | Priority |
| --- | --- | --- | --- | --- |
| upsc current affairs notes | 10 variants: pdf, notes making, "kaise banaye", in hindi, 2026, toppers', short, handwritten, prelims | Mostly info and file; "notes making" is method | planned guide "how to make current affairs notes for UPSC" + `/upsc-current-affairs-tracker` | P2 |
| current affairs tracker upsc | 1 suggestion | Tool | planned `/upsc-current-affairs-tracker` | P3 |
| upsc current affairs revision | 4 variants (2025, 2026) | Info | planned guide section | P3 |

Most current-affairs searches want the news itself (daily current affairs,
monthly PDFs), which coaching institutes publish every day. DoOrDie doesn't
publish news, so the honest angle is the method: how to keep, tag and revise
notes. That is the only part planned.

## Hindi

Deferred, as decided in November: the app's interface is English only. The
conditions for starting are in [`../SEO_KEYWORD_MAP.md`](../SEO_KEYWORD_MAP.md#h-hindi).
"mistake notebook kaise banaye" and "upsc current affairs notes kaise banaye"
(1 Dec) show the same Latin-script Hindi demand.

## Re-running

- `npm run seo:suggest` every three or four months (about 300 requests, slow on
  purpose).
- After three months of Search Console data, replace the "evidence" column with
  impressions and position, and re-prioritise by what people actually used to
  find the site.
