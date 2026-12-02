# Keyword mapping

One primary search intent per URL, so pages never compete. The `primaryKeyword`
values in `src/lib/seo/pages.ts` and `src/content/blog/index.ts` match this
table, and `tests/seo-sitemap.test.ts` fails if two pages claim the same one.
The full cluster tables (with the evidence) are in
[`KEYWORD_RESEARCH.md`](KEYWORD_RESEARCH.md) and
[`../SEO_KEYWORD_MAP.md`](../SEO_KEYWORD_MAP.md).

## Current map (after this branch)

| URL | Primary | Secondary | Intent | Changed |
| --- | --- | --- | --- | --- |
| `/` | UPSC study tracker | DoOrDie, DoOrDie UPSC, UPSC preparation tracker, UPSC preparation planner, free UPSC tracker, upsc tracker app/website | Brand + tool | **Yes**: primary was "free UPSC tracker" (no autocomplete evidence); now brand-first |
| `/creator` | Aman Jaiman | Aman Jaiman software engineer, Aman Jaiman DoOrDie, Aman Jaiman developer, DoOrDie creator, creator of DoOrDie, who created / built DoOrDie, Aman Jaiman Lovely Professional University | Person + product authorship | **New** (2 December 2026): the creator's profile page. Never targets the UPSC tracker searches `/` owns. See [`../creator-page/SEO_STRATEGY.md`](../creator-page/SEO_STRATEGY.md) |
| `/features` | UPSC preparation app | free upsc preparation app, upsc study tracker app | Tool (overview) | – |
| `/upsc-syllabus-tracker` | UPSC syllabus tracker | prelims / mains / cse syllabus tracker, syllabus tracker app | Tool | – |
| `/daily-study-tracker` | UPSC daily study tracker | study hours log, upsc daily journal, upsc habit tracker, consistency tracker | Tool | – |
| `/upsc-revision-tracker` | UPSC revision tracker | upsc revision planner, revision plan | Tool | **Yes**: "mistake notebook" moved to the mock page |
| `/upsc-mock-test-tracker` | UPSC mock test tracker | mock test analysis tool, mock performance tracker, UPSC mistake tracker, mistake notebook app | Tool | **New** |
| `/upsc-progress-tracker` | UPSC progress tracker | preparation progress tracker, weekly performance review | Tool | **Yes**: "mock test tracker" moved to the mock page |
| `/upsc-study-planner` | UPSC study planner | upsc planner, upsc planner 2027, study planner app | Tool | – |
| `/resources` | – (hub) | free UPSC tools | Hub | – |
| `/resources/upsc-prelims-2027-countdown` | days left for UPSC Prelims 2027 | upsc countdown 2027, prelims 2027 date, calendar 2027 | Tool, time-bound | – |
| `/resources/spaced-revision-calculator` | spaced repetition calculator | revision date calculator | Tool | – |
| `/resources/upsc-negative-marking-calculator` | UPSC negative marking calculator | UPSC prelims score calculator, upsc marks calculator, csat negative marking calculator | Tool | **New** |
| `/resources/weekly-review-template` | UPSC weekly review template | upsc weekly planner | File | – |
| `/blog` | – (hub) | UPSC preparation guides | Hub | – |
| `/blog/how-to-track-upsc-preparation` | how to track UPSC preparation | how to track IAS preparation | Info | – |
| `/blog/how-many-hours-to-study-for-upsc` | how many hours to study for UPSC | study hours per day | Info | – |
| `/blog/upsc-revision-schedule-spaced-repetition` | spaced repetition for UPSC | revision schedule, how to revise for upsc | Info | – |
| `/blog/how-to-analyse-upsc-mock-test` | how to analyse UPSC mock test | prelims mock analysis, mock test analysis sheet | Info | Leads to the mock page now |
| `/blog/upsc-mistake-notebook` | how to keep a UPSC mistake notebook | mistake notebook, upsc mistake notebook | Info | **New** |
| `/blog/how-to-make-upsc-study-plan` | how to make a UPSC study plan | upsc study plan, 1 year plan, self study plan | Info | – |
| `/blog/consistency-in-upsc-preparation` | how to maintain consistency in UPSC preparation | consistency in upsc preparation | Info | – |

About, contact, trust, reviews, changelog, demo and the legal pages target no
keyword (the Creator page targets only its own name); they exist for visitors and trust.

## Pairs kept apart on purpose

| Pair | How they differ | Linked |
| --- | --- | --- |
| Mock tracker page ↔ mock analysis guide | The page is the tool (logging, charts); the guide is the method (step by step) | Both ways |
| Mock tracker page ↔ mistake notebook guide | Tool versus method; the guide also covers paper and spreadsheets | Both ways |
| Negative marking calculator ↔ mock analysis guide | The calculator does one paper's arithmetic; the guide explains what accuracy, attempts and guessing mean | Both ways |
| Revision tracker ↔ mock tracker | Topics on a schedule versus mistakes from tests; the mistake review schedule is described once on each, from its own angle | Both ways |
| Progress tracker ↔ mock tracker | The whole preparation (hours, coverage, reviews) versus tests only | Both ways |
| Revision guide ↔ revision calculator | How to schedule versus the dates themselves | Both ways |
| Hours guide ↔ daily study tracker | How many hours versus a tool to log them | Both ways |

## Moves in this branch, and why they don't cost anything

No URL changed. Three secondary keywords moved to a better destination: "mock
test tracker" from the progress page, "mistake notebook" from the revision
page, both to `/upsc-mock-test-tracker`. Neither old page ranked for them (the
site had no rankings), and both old pages still mention mocks and mistakes and
link to the new page, so a visitor arriving there for those searches finds it
in one click.

## Rules

1. Search this file and [`../SEO_KEYWORD_MAP.md`](../SEO_KEYWORD_MAP.md) before
   writing a page. If a page already owns the intent, improve that page.
2. Give a new page one primary keyword and set it in the registry.
3. Link the new page from at least two related pages' content, and from it to
   the feature page it leads to.
4. Reassess with Search Console after three months: when two pages show for the
   same query, make one the clear answer and point the other at it.
