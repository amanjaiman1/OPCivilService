# 90-day growth plan

From the deploy of this branch (planned early December 2026) to early March
2027. Sized for one person preparing alongside: about three to four hours a
week, two pieces of content a month. It aims at things that can be done and
measured, not at positions: rankings depend on Google and on competitors, and
no date for page one can honestly be promised.

Key outside dates: UPSC publishes the CSE 2027 notification on **13 January
2027**; applications close **2 February 2027**; Prelims is **23 May 2027**
(UPSC's Examination Calendar 2027).

## Weeks 1–2: be findable

| Task | Owner | Done when |
| --- | --- | --- |
| Merge, set the Vercel www redirect and `NEXT_PUBLIC_SITE_URL`, redeploy | Owner | Production audit: 0 failures |
| Search Console Domain property, sitemap, URL Inspection, indexing requests | Owner | Sitemap "Success", 29 discovered |
| Bing import | Owner | Sitemap processed |
| Tag Manager triggers for `virtual_page_view`, `cta_click`, `tool_use` | Owner | Events visible in GA4 DebugView |
| Official profiles named "DoOrDie UPSC"; add to `SITE.sameAs` | Owner | Profiles live; PR merged |
| Baseline recorded | Owner | Table in `SEO_MONITORING_GUIDE.md` filled |

## Weeks 3–4: first mentions

| Task | Done when |
| --- | --- |
| Product Hunt launch, with the owner answering comments | Launched |
| Two or three genuinely useful forum or Quora answers a week, disclosed | Logged |
| Guide: **UPSC study plan for working professionals** (roadmap's first planned guide; four seeds show demand) | Published after owner review |
| **Day-30 report** (template in `SEO_MONITORING_GUIDE.md`) | `docs/seo-research/report-2027-01.md` |

## Weeks 5–8: the notification and current affairs

| Task | Done when |
| --- | --- |
| **13 January:** update the Prelims countdown with the notification's facts the same day; check the negative marking calculator and the mock guide against the 2027 marking scheme | Pages updated, `updated` dates bumped |
| `/upsc-current-affairs-tracker` page (real module; new screenshots with the sample account) | Live, linked from features and home |
| Guide: **how to make current affairs notes for UPSC** (10 autocomplete variants, method not news) | Published after owner review |
| Write to five college study circles and five "free UPSC tools" list authors | Logged |
| **Day-60 report** | `report-2027-02.md` |

## Weeks 9–12: files people ask for

| Task | Done when |
| --- | --- |
| **Printable UPSC syllabus checklist** (built from the app's topic list, checked line by line against the syllabus in UPSC's notification) | Live under `/resources` |
| Guide: **a UPSC daily timetable** for full-time and working aspirants, linking the hours guide rather than repeating it | Published after owner review |
| Re-take product screenshots if the navigation changed; re-render social cards | Done |
| **Day-90 report** and a decision on the next quarter: double down on what gets impressions, improve titles of pages with impressions but few clicks, drop what got nothing | `report-2027-03.md` |

## What to expect, honestly

- **Indexing:** most public pages indexed within a few weeks of the sitemap
  being submitted, if Google judges them worth it. Some may sit in "Discovered"
  or "Crawled – currently not indexed" longer; links and mentions help.
- **Branded searches** ("DoOrDie UPSC"): the first to show impressions, because
  they have the least competition, once people hear of the site.
- **Long-tail guides and tools** next ("how to keep a mistake notebook",
  "spaced repetition calculator").
- **Head terms** ("UPSC study tracker", "UPSC negative marking calculator") last
  and least certain: they are held by sites with years of links.

## How to decide what's next

At each report:

1. Pages with impressions and a low click-through rate → rewrite the title and
   description, then compare the next 28 days.
2. Queries that bring impressions to the wrong page → add a section to the right
   page, or a new page if the intent is distinct (check
   [`KEYWORD_MAPPING.md`](KEYWORD_MAPPING.md)).
3. Pages with nothing after 90 days → check the intent against what ranks; merge
   or improve rather than add more.
4. Sign-ups from organic landing pages → the clusters to invest in.
