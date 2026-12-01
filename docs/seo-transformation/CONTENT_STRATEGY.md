# Content strategy

How the public site's content is organised, how each page was judged, which new
pages were built or rejected, and the rules every new piece follows. The
calendar is in [`90_DAY_GROWTH_PLAN.md`](90_DAY_GROWTH_PLAN.md); the keyword
assignments in [`KEYWORD_MAPPING.md`](KEYWORD_MAPPING.md).

## Clusters

Each cluster has one tool page (the product), one or more guides (the method)
and, where it helps, a free tool. Guides link to their tool page; tool pages
link to their guides.

| Cluster | Tool page | Guides | Free tool |
| --- | --- | --- | --- |
| Tracking the whole preparation | `/`, `/upsc-progress-tracker` | how to track UPSC preparation | weekly review template |
| Syllabus | `/upsc-syllabus-tracker` | (planned: printable checklist) | – |
| Daily study and consistency | `/daily-study-tracker` | how many hours to study; staying consistent | Prelims countdown and hours planner |
| Revision | `/upsc-revision-tracker` | spaced repetition schedule | spaced revision calculator |
| Mocks and mistakes | `/upsc-mock-test-tracker` (new) | how to analyse a mock; mistake notebook (new) | negative marking calculator (new) |
| Planning | `/upsc-study-planner` | how to make a study plan; (planned: working professionals, daily timetable) | countdown |
| Current affairs | (planned: `/upsc-current-affairs-tracker`) | (planned: current affairs notes) | – |

## Page-by-page review (1 December 2026)

Word counts are of `<main>` in the local build. "Accurate" means checked against
the app's code (features, limits, numbers) and, for exam facts, UPSC's notice.

| Page | Intent fit | Content | Accuracy | Action in this branch |
| --- | --- | --- | --- | --- |
| `/` (1,909 words) | Tool, brand | Strong walkthrough, comparison, FAQ, trust | Accurate | Brand-first title and H1; "at a glance" facts; new FAQ; mock links point to the mock page |
| `/features` (861) | Overview | Every module, grouped | Accurate | Mock and mistake links point to the new page |
| `/upsc-syllabus-tracker` (967) | Tool | Statuses, cold topics, limits | Accurate | – |
| `/daily-study-tracker` (984) | Tool | Journal, heatmap, habits | Accurate | – |
| `/upsc-revision-tracker` (980) | Tool | Ladder, research citations, mistakes | Accurate | Mistake section points to the mock page for logging |
| `/upsc-progress-tracker` (939) | Tool | Dashboard, mocks, reviews | Accurate; says 0.66 / 0.83 per wrong answer, which is what the app does | Mock section no longer claims "mock test tracker"; links to the new page; shorter title |
| `/upsc-study-planner` (1,224) | Tool | Roadmap, goals, suggested day | Accurate | – |
| `/upsc-mock-test-tracker` (1,199, new) | Tool | Logging, analytics, worked section example, mistakes, limits, FAQ | Checked against `components/mocks/composer.tsx`, `lib/mock-analytics.ts`, `lib/mistakes.ts`; claims about notes and allotted time removed because the composer doesn't record them | New |
| `/resources` (393) | Hub | Short by design | – | Fourth tool added |
| `/resources/upsc-prelims-2027-countdown` (633) | Tool, time-bound | Server-rendered count, UPSC calendar with source | Dates from UPSC's 2027 calendar (checked 17 Nov) | – ; update when the notification is published (13 Jan 2027) |
| `/resources/spaced-revision-calculator` (546) | Tool | Worked table, FAQ | Same ladder as the app | – |
| `/resources/upsc-negative-marking-calculator` (862, new) | Tool | Rule table, two worked examples, FAQ | One-third rule from UPSC's notice; exact fractions; says the app rounds | New |
| `/resources/weekly-review-template` (487) | File | Printable | – | – |
| `/blog` (341) | Hub | Lists all guides | – | – |
| Six existing guides (1,179–1,526) | Info | Original methods, cited research, no invented numbers | Checked in November; mock guide re-read | Mock guide links to the calculator, the mock page and the new guide (updated date 1 Dec) |
| `/blog/upsc-mistake-notebook` (1,516, new) | Info | Fields, example entries, recall questions, schedule, patterns | Example facts checked (Article 17; CRR and the money multiplier); citations verified (Metcalfe 2017, DOI resolves; Roediger & Karpicke 2006) | New; **needs owner review** |
| `/about`, `/trust`, `/contact`, `/reviews`, `/changelog`, legal pages | Trust | Clear about who, what and data handling | Accurate | Titles no longer repeat the brand; contact page heading order; empty changelog noindex |

No page was lengthened to reach a word count.

## New pages considered

| Page | Decision | Reason |
| --- | --- | --- |
| `/upsc-mock-test-tracker` | **Built** | Real modules (Mock Analytics, Mistake Tracker) with no page; distinct tool intent; real screenshots exist |
| `/resources/upsc-negative-marking-calculator` | **Built** | Clear demand (7 and 10 autocomplete variants); useful without an account; leads to the mock tracker |
| `/blog/upsc-mistake-notebook` | **Built** | Method content for "mistake notebook" (10 variants); planned in the roadmap for February, brought forward to complete the cluster |
| `/upsc-mistake-tracker` (separate) | Merged into the mock page | Mistakes come from mocks; two thin pages would compete |
| `/upsc-current-affairs-tracker` | Planned | Real module; "upsc current affairs notes" has 10 variants; needs its own screenshots and a method guide first |
| `/upsc-habit-tracker` | Rejected for now | One exact suggestion; habits are part of the daily tracker's intent and covered there |
| `/upsc-study-coach` | Rejected | No search demand seen; rule-based, so "AI coach" searches would be misled |
| `/upsc-weekly-study-planner` | Rejected | Duplicates the study planner and the weekly review template |
| Watch page for the film | Rejected for now | Little demand for the film itself; revisit if it is published on YouTube |

## Free tools considered

| Tool | Decision | Reason |
| --- | --- | --- |
| Negative marking calculator | Built | Above |
| Study hours calculator | Exists | Part of the Prelims countdown |
| Syllabus completion calculator | Not built | The syllabus tracker does it with real data; a calculator would ask people to type the same numbers |
| Daily timetable / weekly plan generator | Not built | A generated timetable would be generic advice dressed as a tool; the planned guide is more honest |
| Revision timetable calculator | Exists | The spaced revision calculator |
| Mock accuracy calculator | Folded into the negative marking calculator | Accuracy and attempts are shown there |
| Printable syllabus checklist, daily planner, study journal | Planned | File intent is real ("pdf" variants); must be built from the app's topic list and checked against UPSC's syllabus |
| Spreadsheet template | Not planned | People can export their own data; a template would duplicate the app badly |

## Editorial process

Every guide, tool page or feature page goes through these steps before merging:

1. **Keyword check.** The intent isn't owned by another page
   ([`KEYWORD_MAPPING.md`](KEYWORD_MAPPING.md)); add the row.
2. **Outline from the reader's question**, answered in the first paragraphs.
3. **Facts.** Exam rules and dates link to UPSC's own notice or calendar.
   Research claims link to the study (a DOI where there is one) and say no more
   than the study does. Product claims are checked against the code, including
   what the feature doesn't do.
4. **Examples are labelled as examples**, use made-up data, and any fact inside
   them is correct.
5. **No invented** numbers, testimonials, experiences, credentials, "toppers
   say" claims or promises of selection.
6. **Links.** To the cluster's tool page, to at least two related guides or
   tools, and at least one existing page links back.
7. **Registry and assets.** Registered in `pages.ts` or `content/blog/index.ts`;
   a social card added in `lib/seo/social-cards.ts` and rendered with
   `npm run seo:og`; screenshots from the sample account only.
8. **Owner review.** The owner (or a named reviewer the owner approves) reads
   it in the pull request's preview and approves. AI-assisted drafts are
   allowed; publishing them unreviewed is not.
9. **Checks.** `npm test` and `npm run seo:audit:local` pass (the CI workflow
   runs both).
10. **Dates.** `updated` changes only when the content changes for a reader.

## Refreshing

- The countdown page on the day UPSC publishes the CSE 2027 notification (due
  13 January 2027), and again after Prelims (23 May 2027).
- The calculator and the mock guide against the 2027 notification's marking
  scheme.
- Every guide twice a year; remove anything no longer true of the product.
- Year-specific pages are kept, not redirected, while they get visits; the 2028
  countdown gets its own URL when UPSC publishes the 2028 calendar.
