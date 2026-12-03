# Project HORIZON — capability coverage

This file lists every capability of the Roadmap page (`/roadmap`) at `a94ed0a`, which is main before HORIZON, and where each one is in the rewritten page. HORIZON is delivered in PR #112 (branch `feat/project-ascend-short-term-goals`), on top of Project ASCEND. New line numbers were read while the work was in progress and can be a few lines off; the file, component and test id are the stable references.

The data layer did not change. `src/lib/roadmap.ts`, `src/lib/store.ts`, `src/lib/types.ts`, sync, account and backup code are identical to `a94ed0a` (section 4). Every store action the old page called is still called by the new one. The page itself changed: seven old components were deleted and replaced by five views: Journey, My plans, Planning Studio, Execution Workspace and Review.

Rows marked **gap** are old capabilities that are missing or reduced, where the code gives no reason. Section 6 collects them.

## 1. Method

1. **Old files.** I read these with `git show a94ed0a:<path>`:
   - `src/app/(product)/(app)/roadmap/page.tsx`.
   - In `src/components/roadmap/`: `overview.tsx`, `plan-lists.tsx`, `search.tsx`, `plan-view.tsx`, `item-list.tsx`, `plan-form.tsx`, `plan-review.tsx`, `calendar.tsx`, `shared.tsx` and `item-form.tsx`.
   - The unchanged `plan-dialogs.tsx`, `goal-picker.tsx` and `dashboard-card.tsx`.
   - The four changed files in `src/lib/walkthroughs/`, and `docs/roadmap.md`.
2. **What I listed from each old file:**
   - every rendered label, button, menu item, dialog, form field and its default (`useState` initial values), validation message, toast and confirmation;
   - every keyboard handler and history call (`pushState`, `replaceState`);
   - every URL parameter read (`useSearchParams`, `searchParams.get`);
   - every computed value: counts, percentages, dates and badges.
3. **How I checked each one.** I searched the new files for its label text, store action and test id, and read the new code where it turned up. I compared calculations function by function. Where the new code calls the same unchanged function in `src/lib/roadmap.ts`, the row says so.
4. **How the work was split.** Parallel read-only reviews covered:
   - the home view and addresses;
   - lists, search and plan actions;
   - the plan view, items, calendar and carry forward;
   - review, walkthrough and saving;
   - inbound links.

   I compared the old plan form with the Planning Studio myself. I also checked these myself: parseView, the Studio's option defaults, the Studio's conflict actions and the review's read-back. The other findings come from the reviews' reading of the lines cited.
5. **Test citations.** "Covered by" names a test only when that test's body asserts the capability. There are two exceptions:
   - The Studio rows (2.4, 2.5) cite tests by name and by the test ids they use; I did not open every one of those bodies.
   - The `L` tests are cited by name. They check the unchanged rules in `src/lib/roadmap.ts`, not the page.
6. **Limits.** Nothing was built, served or run. I did not read `docs/horizon/evidence/after/`.

### Abbreviations

| Short name | File |
| --- | --- |
| `page@old`, `overview@old`, `plan-lists@old`, `search@old`, `plan-view@old`, `item-list@old`, `plan-form@old`, `plan-review@old`, `calendar@old`, `shared@old`, `item-form@old` | Old files at `a94ed0a`. `page@old` is `src/app/(product)/(app)/roadmap/page.tsx`; the rest are in `src/components/roadmap/` |
| `app`, `journey`, `library`, `studio`, `workspace`, `work`, `path`, `carry`, `review` | `src/components/roadmap/horizon-<name>.tsx` |
| `bits`, `empty`, `art`, `finish`, `drafts` | `horizon-bits.tsx`, `horizon-empty-state.tsx`, `horizon-illustration.tsx`, `horizon-finish.tsx`, `horizon-drafts.ts` |
| `evidence`, `dialogs`, `item-form`, `calendar`, `shared`, `card` | `plan-review-evidence.tsx`, `plan-dialogs.tsx` (unchanged), `item-form.tsx`, `calendar.tsx`, `shared.tsx`, `dashboard-card.tsx` (unchanged) |
| `hz`, `rm`, `store` | `src/lib/horizon.ts` (new); `src/lib/roadmap.ts` and `src/lib/store.ts` (both unchanged) |

### Test keys

`tests/e2e/roadmap.e2e.mjs` has 37 scenarios. They are listed here in file order, with the line where each starts.

| Key | Scenario |
| --- | --- |
| R01 | (257) an empty Roadmap: one thing to do, the levels in plain words, and nothing planned for you |
| R02 | (273) Explore how it works opens the walkthrough on its own sample plan: nothing is written |
| R03 | (286) the first weekly plan, guided: four steps, examples never saved, Finish lands back with it marked |
| R04 | (328) Open plan from the confirmation; the plan's own page shows its work |
| R05 | (337) completing an activity, reopening it, and the other statuses; nothing else changes |
| R06 | (358) a week's objectives and milestones: one record, shown in Short Term Goals ("From your weekly Roadmap"), ticked on the Roadmap and completed in both |
| R07 | (383) a second Finish press, and a third and fourth, save once and go back once |
| R08 | (400) a period that already has a plan says so, offers that plan, and isn't planned twice |
| R09 | (414) quick creation: Plan this month opens on its period, and one press makes it |
| R10 | (427) the Living Journey joins plans only where one really sits inside the other |
| R11 | (443) a monthly plan, guided: strategic objectives, an activity, a dated milestone and its weeks, only as ticked |
| R12 | (481) a yearly plan on its own dates: the path follows them, June to May |
| R13 | (504) another week start: the Studio's weeks follow it, and the setting is the Roadmap's own |
| R14 | (520) leaving the Studio unfinished keeps what was written, to continue or let go; nothing is saved |
| R15 | (546) editing keeps the plan's id, its items and their state; new work is added after them |
| R16 | (573) a plan changed in another tab while being edited is said, never overwritten silently |
| R17 | (600) a goal suggested from real evidence, linked only when chosen, and never changed by the plan |
| R18 | (633) what the journal recorded stands apart from what was planned, and ticks nothing off |
| R19 | (647) a review: the evidence, three optional questions, Finish review keeps them with a frozen snapshot |
| R20 | (676) carrying work forward: choose what goes and where; the original stays, marked; Undo brings it back |
| R21 | (705) fallen behind: work from weeks ago goes into this week, not into a week already over |
| R22 | (721) My plans: now, coming up and earlier; Find a plan…; Filters behind a button; Clear filters |
| R23 | (745) archive and restore from My plans: kept as history, readable, unchangeable, then back |
| R24 | (761) duplicate makes a fresh copy for another period: new ids, not started, no review |
| R25 | (775) deleting asks what happens to the plans inside: keep them, or delete them too |
| R26 | (800) addresses: a plan, an item in it, the old tabs, overdue work, a new week, a plan that's gone |
| R27 | (816) Back and Forward move between the Roadmap's views without leaving it |
| R28 | (839) offline: Finish says Saved on this device at once, and Synced once back |
| R29 | (852) a browser that refuses to store: Finish stays with the plan and Try again; nothing half-saved |
| R30 | (881) a plan deleted in another tab while edited: its words stay, and can be saved as a new plan |
| R31 | (907) plan text goes nowhere but this account's own sync, and nothing leaves the machine |
| R32 | (915) keyboard: the levels by arrow keys, Finish by Ctrl+Enter, More by Enter, arrows and Escape |
| R33 | (949) every theme: the Journey, a plan and the Studio, all on screen and nothing running off the side |
| R34 | (969) another account: its own empty Roadmap, and nothing of Meera's, not even an unfinished plan |
| R35 | (989) data saved by an older version: weekly objective text becomes items, ticked as the same records |
| R36 | (1012) on a phone: one view at a time, Finish in reach and uncovered, 44 px controls, nothing off the side |
| R37 | (1056) reduced motion: nothing animates, and the marks are drawn whole |

`tests/horizon.test.ts` has 28 unit tests, listed in file order:

| Key | Test |
| --- | --- |
| U01 | (65) every older Roadmap address still opens what it opened |
| U02 | (82) the new views have addresses of their own, and they read back the same |
| U03 | (105) a period chosen elsewhere skips the Studio's first step; a level alone doesn't |
| U04 | (116) next step: an empty Roadmap asks for a first plan; nothing is created for you |
| U05 | (123) next step: a week with nothing in it asks for its first activity |
| U06 | (130) next step: the activity suggested next, and the reason it was chosen |
| U07 | (155) next step: at the end of a week, review it; once reviewed, plan the next |
| U08 | (172) next step: no plan this week but last week ended unreviewed: review it, or plan this week instead |
| U09 | (186) next step: plan this week follows the week start you chose |
| U10 | (195) next step reads the plans and never changes them |
| U11 | (204) the Living Journey joins plans only where one really sits inside the other |
| U12 | (222) My plans: now, coming up and earlier; a plan whose dates passed is earlier, not completed |
| U13 | (248) a year's path follows its own dates, even when they don't run January to December |
| U14 | (271) a month's path: the weeks that belong to it, and a week planned inside it that leans into the month before |
| U15 | (289) a week's path: seven days, with what's due on each; undated work isn't on a day |
| U16 | (305) a Studio draft is only the period, with its parent suggested; on its own when asked |
| U17 | (319) pasted lines become one item each, in the words written; list marks are left off |
| U18 | (326) Finish planning: a new plan saves its period, its strategic objectives and only real items |
| U19 | (348) Finish planning on a plan being changed keeps its ids, its items, its review; a retry adds nothing twice |
| U20 | (368) a change made elsewhere while editing is noticed: deleted, archived, or its fields changed |
| U21 | (384) the Studio knows when anything was written in it |
| U22 | (393) child plans and plans brought in: only the unplanned, only the ones standing alone |
| U23 | (406) a new plan's period words name the days, so a week starting midweek is plain |
| U24 | (414) carrying forward: into the next period, or, when that has gone by, the one you're in |
| U25 | (439) carrying keeps the record: the original stays, marked, and the review counts it as carried |
| U26 | (453) the review's evidence follows the saved snapshot's own rules, and keeps the journal apart |
| U27 | (474) save words: synced only once a sync has finished after the save |
| U28 | (487) Finish planning's writes go to this browser together, in one write |

Other test files:

| Key | Test |
| --- | --- |
| A-P1 | `tests/e2e/accounts.e2e.mjs` "Phase 01 works on desktop and mobile". The Roadmap steps are at lines 252-336 and 359-366: a plan made in the Studio, ticked from Daily Capture, then reviewed, plus a phone check |
| A-12 | accounts.e2e "12. The Roadmap starts empty; a year, its months and a week are planned by hand" (line 1264) |
| A-13 | accounts.e2e "13. Roadmap work points at a goal and a journal day without changing either, and follows A to the phone" (lines 1346-1476). It covers archiving, `?tab=years` and another account |
| A-R | accounts.e2e route sweep, lines 650-662: `/roadmap` loads at 390 px and 1280 px |
| L114 / L144 / L169 / L190 | `tests/roadmap.test.ts` (unchanged): "one plan per period…" / "weekly progress is counted from the activities themselves…" / "a month counts each piece of work once…" / "carry forward moves dates with the week, keeps the history, and can be taken back while untouched" |
| L209 / L223 / L247 / L327 | "deleting a parent asks what to do with what's inside…" / "duplicating gives every item a new id and a fresh start…" / "weeks across a month end or a year end belong to one month…" / "finishing planned work never changes a linked goal…" |
| L368 / L398 / L413 / L438 | "linking a journal day to an activity changes neither record…" / "an archived year leaves the current view but stays readable…" / "search and filters find plans and activities by words, dates, status, priority, goal, subject and category" / "two accounts on one browser…" |
| L464 / L484 / L495 | "edits to one plan on two devices at once are all kept…" / "the same week planned on two devices while offline: both are kept and the clash is shown…" / "plans from older devices or hand-edited backups are made consistent…" |
| W | `tests/walkthroughs-contract.test.ts`: "every contracted label still exists in its real form's source", "every walkthrough has field contracts and a replica", "each replica's field ids are unique…" |

## 2. Inventory

### 2.1 Overview tab (home) → Journey

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| Page title "Roadmap" | `page@old`:109-110 PageHeader | `journey`:60-77 JourneyHero h1 `#horizon-title`; My plans has its own h1 (`library`:163) | Kept | R01, A-12 |
| Description "Plan your preparation year by year, month by month and week by week." | `page@old`:111 | Not present. The hero says "Every destination begins with a direction." (`journey`:70-71) | Changed | R01 |
| "How to fill" button | PageHeader (`src/components/ui/page-header.tsx`, unchanged) | `journey`:68, `library`:164 | Kept | A-R |
| Header "Create a plan", with Week preselected and the level choice shown | `page@old`:112-116 | `journey`:127-129 `horizon-create`, shown when plans exist. It opens Studio step 1 with no level (`?new=any`) | Changed | R03, R14 |
| Empty Roadmap (archived plans count as plans) | `page@old`:139-141 → RoadmapIntro | `journey`:109-117 → HorizonEmptyState `horizon-empty` | Kept | R01, A-12, A-13 |
| Intro "Your roadmap starts empty. Nothing is planned for you…" | `overview@old`:60-65 | `empty`:28-31 "A great journey starts with one small plan."; `empty`:59 keeps "Use one level or all three…" | Changed | R01 |
| Level cards "Level 1/2/3", each with its own create button | `overview@old`:38-54, 66-88 | "Three ways to look ahead": week, month, year (`empty`:43-58). One button, "Create my first plan" `horizon-first-plan` (`empty`:33-35), opens step 1 | Changed | R01, R03, A-P1 |
| Footnote "Goals stay where they are… Your journal stays the record of what you did…" | `overview@old`:89-92 | Not found | Removed (**gap**) | — |
| "Now" section: current year, month, week | `overview@old`:197-227 | "Where you are now" `horizon-now` (`journey`:202-216). Rows `horizon-now-week`, `-month`, `-year`, week first | Changed (order) | R03, R09 |
| Current plan card: period and name; opens the plan | `overview@old`:105-119 PlanCard | NowRow (`journey`:266-291) | Kept | R03 |
| Card progress: compact ExecutionBar (activities only) | `overview@old`:122 | ProgressRing (`journey`:256-257, `bits`:79-90). It counts activities, objectives and milestones, is aria-hidden and shows no number | Changed | — |
| Card counts "x/y activities", "x/y objectives", "Nothing planned yet" | `overview@old`:124-126 | workLabel (`hz`:260-265) in the row facts (`journey`:260-265) | Kept | — |
| Card "N overdue" | `overview@old`:127 | Not on the row; shown per plan in "Still open from earlier" (`journey`:340) | Changed (**gap**) | — |
| Card milestones x/y | `overview@old`:128-132 | "Next milestone: {title} · {date}" (`journey`:218-221, 283-287) | Changed | — |
| Card focus text | `overview@old`:120 | Not on the Journey; shown in the plan header (`workspace`:274) | Moved | — |
| Card "In {parent}" / "On its own" | `overview@old`:133 | "Part of {parent}" (`journey`:264); nothing for a plan on its own | Changed | — |
| "Now" and "Archived" badges | `overview@old`:116-117 | The section name implies Now. Archived plans are never listed here, old or new (`rm`:917-925) | Changed | — |
| Period with no plan: "{period} has no plan." with "Plan the year/month/week" | `overview@old`:141-170, 202-225 | NowRow open state (`journey`:226-251): "Not planned yet", "Plan this week/month/year". Opens `?new=…` with the period, skipping step 1 | Kept | R09, U03 |
| Stat "This week" %, "x of y activities done" | `overview@old`:230-234 | "This week" (`journey`:460) in a closed `<details>` "Your roadmap at a glance" `horizon-glance` (`journey`:457-470) | Changed (hidden, **gap**) | — |
| Stat "Overdue" as a button to `?tab=find&overdue=1`; disabled at 0 | `overview@old`:235-241, `page@old`:143 | "Past their date" (`journey`:461) is plain text. The link "See all N open past their dates" (`journey`:361-365) shows only when more than 4 plans have open overdue work | Changed (**gap**) | — |
| Stat "Milestones ahead" (60 days) | `overview@old`:242-246 | Glance item (`journey`:462) | Changed (hidden) | — |
| Stat "Months planned X / Y" | `overview@old`:247-254 | Glance item (`journey`:463-467, 475-477) | Changed (hidden) | — |
| Two plans for one period: notice with a link to each | `overview@old`:257-273 | `horizon-clashes` (`journey`:136-153) | Kept | L484 (rule only) |
| "Milestones ahead" list: 60 days, up to 8, opens the plan at the item | `overview@old`:276-295 | "Coming up" `horizon-milestones` (`journey`:370-391): up to 6, same `?plan=&item=` | Changed (8 → 6, **gap**) | — |
| "No dated milestones coming up…" | `overview@old`:278-279 | The panel is hidden when empty (`journey`:370) | Removed | — |
| Warning "N milestones are past their date." | `overview@old`:296-301 | Not on the Journey. They count in "Still open from earlier" (`journey`:312-321); the plan page shows "· N past their date" (`workspace`:602) | Removed from home (**gap**) | — |
| "Not planned yet": week chips for this month | `overview@old`:305-328 | `horizon-gaps` (`journey`:393-408) → `?new=week&start=…` | Kept | — |
| "Not planned yet": month chips inside the year plan | `overview@old`:329-346 | `journey`:409-427 → `?new=month&month=…[&parent=…]` | Kept | — |
| "Every month left in the year and every week left this month has a plan." | `overview@old`:307-308 | The panel is hidden (`journey`:393) | Removed | — |
| "Recently updated": 5 latest plans, always shown | `overview@old`:353-373 | `horizon-recent` (`journey`:432-452), shown only with 2 or more plans | Changed | — |
| Loading until the store is hydrated | `page@old`:28-35, 72 | `page`:16-23, `app`:43, 204 | Kept | — |
| Only your own plans | store | Same. Another account's unfinished Studio draft is dropped (`app`:64-67, `drafts`:50-52) | Kept | R34, A-13, L438 |

### 2.2 Plan lists and tabs → My plans

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| Tabs Overview / Yearly / Monthly / Weekly / Find (Segmented, `?tab=`) | `page@old`:20-26, 119-120 | No tab bar. Yearly, Monthly and Weekly became the level switch All / Yearly / Monthly / Weekly (`library`:62-67, 177-194; `horizon-level-filter-{all,year,month,week}`; `?tab=plans&level=`). Find became the My plans search. Reached by "My plans" `horizon-my-plans` (`journey`:123-126) or "See all my plans" (`journey`:158-162) | Changed | R22, U02 |
| A tab change replaces the history entry | `page@old`:120 | The level switch uses `go(…, {replace: true})` (`library`:187) | Kept | R22 |
| "Weeks start on" select (Weekly tab) | `page@old`:121-136 | `library`:195-206 when the level is week; also Studio step 1 (`studio`:866-873) | Kept | R13 (Studio select only) |
| "New yearly/monthly/weekly plan" | `plan-lists@old`:105-107 | "Create a plan" `horizon-library-create` (`library`:170-172), with the selected level preset | Changed | — |
| Heading and count | `plan-lists@old`:78-81 | "My plans" (`library`:163); "N plans · M archived" `horizon-library-count` (`library`:166-168); a count per section (`library`:227-229) | Changed | — |
| Sort, newest first | `plan-lists@old`:61 (`shared@old`:184-187 newestFirst) | librarySections (`hz`:511-526): Now (week, month, year), Coming up (soonest first), Earlier (newest first), Archived | Changed | U12 |
| Grouping: months by year, weeks by home month | `plan-lists@old`:63-65, 130-158 | Sections `horizon-section-{now,upcoming,earlier,archived}` (`library`:221-248) | Changed | U12, R22 |
| "Show months of / Show weeks of" select | `plan-lists@old`:82-99 | Not present. The nearest is Filters → Year / Month (`library`:428-447), which shows search results | Removed (**gap**) | — |
| Archived hidden; "Show / Hide archived · N" | `plan-lists@old`:53, 60-61, 100-104 | "Show archived (N)" / "Hide archived (N)" `horizon-show-archived` (`library`:251-257); an Archived section of its own | Changed | R23, U12 |
| 12 at a time, "Show {k} more of {n}" | `plan-lists@old`:22, 161-167 | 12 per section, same label (`library`:60, 240-244) | Kept | — |
| Empty list "No yearly plans yet", a hint and a button | `plan-lists@old`:24-43, 110-120 | `horizon-library-empty` (`library`:213-219), same heading and button; the hint lines are gone | Changed | — |
| Row opens the plan | `overview@old`:105-107 | PlanRow `horizon-plan-row` (`library`:310); More → Open (`library`:133) | Kept | R23 |
| Row: level icon, period, title | `overview@old`:114-119 | `library`:320-328 `horizon-plan-name` | Kept | R22 |
| Row: "Now" badge | `overview@old`:116 | Each row says Now, Coming up, Ended or Archived (`library`:322-324). A past plan is never called completed | Changed | R22, U12 |
| Row: Archived badge | `overview@old`:117 | `library`:323 | Kept | R23 |
| Row: focus | `overview@old`:120 | Not in PlanRow (`library`:287-348); shown in search results (`library`:575) | Removed from rows (**gap**) | — |
| Row: progress bar (activities) | `overview@old`:122 | ProgressRing, which also counts objectives and milestones (`library`:291-292, 317) | Changed | U12 |
| Row: counts | `overview@old`:124-132 | workLabel (`hz`:260-265; `library`:299-303) | Changed (wording) | — |
| Row: "{n} overdue" | `overview@old`:127 | Not shown | Removed (**gap**) | — |
| Row: "In {parent}" / "On its own" | `overview@old`:133 | "Part of {parent}" / "On its own" (`library`:334) | Kept | — |
| Row counts include the plans inside it | `overview@old`:101 | `hz`:272-274; "with the plans inside it" (`library`:302) | Kept | — |
| Year row "{p} of {m} months planned" | `plan-lists@old`:124-126 | Only on the year's own page (`workspace`:234) | Moved | — |
| Month row "N weekly plans" | `plan-lists@old`:145-148 | "with the plans inside it", with no number | Removed (**gap**) | — |
| Week row "crosses into {month}" | `plan-lists@old`:149-151 | Not found | Removed (**gap**) | — |
| Row More menu: Open, Edit plan, Duplicate…, Archive/Restore, Delete… | — | `library`:130-153, `horizon-more-{id}-…` | New | R23 (archive only) |
| Keyboard | None (Segmented has no key handler) | MoreMenu: Enter/Space, arrows, Home/End, Escape (`bits`:105-188) | New | R32 |

### 2.3 Find, search, filters and sort → My plans search

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| Search field "Search titles, focus, objectives, notes…" (deferred input) | `search@old`:82-89 | "Find a plan…" `horizon-search` (`library`:400-412) | Changed (labels) | R22 |
| Fields matched. Plans: title, name, period, focus, objectives, outcomes, notes, review answers. Items: title, description, notes, category. Every word must match | `rm`:1050-1112 searchRoadmap | The same function (`library`:116-120) | Kept | L413, R22 |
| When results replace the list | `search@old`:66-77: any word or filter, including level alone | `library`:69-83: a word, or any filter other than level and Include archived | Changed | — |
| Level filter | `search@old`:91-96 | The level switch (`library`:177-194) | Moved | R22 |
| Year / Month (latest 48) filters | `search@old`:49-58, 97-112 | `library`:370-379, 428-447; chips (`library`:388-389) | Kept | L413 |
| Week filter "Week starting" | `search@old`:113. It matches the 7 days from the chosen date (`rm`:1079) | "A week containing": any day chosen is moved to its week's first day (by "Weeks start on"), so the filter is the week that contains it; the chip reads "Week of …" | Changed (fixed after review) | — |
| Status filter, including Overdue | `search@old`:114-122 | "Past their date (overdue)" (`library`:451-461) | Kept | R22, R26 |
| Priority / Goal / Subject / Category filters (Subject and Category disabled when unused) | `search@old`:59-64, 123-154 | `library`:380-385, 462-501 | Kept | L413 |
| Include archived | `search@old`:155-158 | `library`:502-505. "Show archived" also widens the search (`library`:118) | Kept | — |
| Filters always visible | `search@old`:90-159 | Behind "Filters", with a count: `horizon-filters-toggle`, panel `horizon-filters` (`library`:413-507) | Changed | R22 |
| Removable chips for the filters in use | — | `library`:387-396, 508-517 | New | — |
| "Clear" resets the words, every filter and the level | `search@old`:165-174 | The results' "Clear" keeps the level (`library`:557-559). "Clear filters" `horizon-clear-filters` (`library`:518-520) | Changed | R22 |
| Result count, "Nothing matches." (role=status) | `search@old`:160-164 | `library`:553-556 | Kept | — |
| Idle hint "Type a word or pick a filter. Only your own plans are searched." | `search@old`:179-180 | Not present | Removed (**gap**) | — |
| Plan results open the plan; item results open it at the item | `search@old`:183-244 (overdue date in red) | `library`:561-618 ("was due {date}" at :601) | Kept | R22 (text only) |
| Result order; 30 at a time, then "Show more" | `rm`:1109-1110; `search@old`:28, 245-251 | Same function; `library`:550, 619-623 | Kept | L413 |
| Search kept after opening a plan and coming back | — (lost) | `app`:32-33, 49, 212 | New | — |
| `?overdue=1` opens on Status = Overdue | `search@old`:41; `page@old`:148 mounted a fresh search each time | A fresh look: the search and other filters are cleared, Status is set to Overdue and Filters opens (`horizon-app.tsx`) | Kept (fixed after review) | R26, U01 |
| A sort the user chooses | None | None | Kept (absent) | — |

### 2.4 Creating a plan: PlanForm modal → Planning Studio

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| Entry points: header, empty state and list buttons | `page@old`:112-116; `overview@old`:81-83; `plan-lists@old`:105-107 | `horizon-create`, `horizon-first-plan`, `horizon-library-create` (2.1, 2.2) | Changed | R01, R03 |
| Entry points: an unplanned period, the "Not planned yet" chips, a year's or month's unplanned slot | `overview@old`:141-170, 305-346; `plan-view@old`:343-512 | Journey rows and chips (2.1). Path checkpoints "Plan {Month Year}" / "Plan the week of …" open the Studio with the parent set (`workspace`:175-200) | Kept | R09, U03, U13, U14 |
| Entry: "Plan the week after" (carryFrom) | `plan-view@old`:758-762, 195-203 | `workspace`:702-706, 162-173 | Kept | — |
| Entry: dashboard "Plan this week" (`?new=week&start=`) and walkthrough "Start planning" (`?new=week`) | `card`:66; `registry.ts`:170 | Studio. Step 1 is skipped with `start` and shown without it | Kept | U01, U03, R26 |
| Form shape | One modal screen | Four steps: Direction, Intention, Actions, Review (`studio`:133). Stepper "Planning steps" (`studio`:501); `horizon-step-back`, `horizon-step-next` | Changed | R03 |
| Level "What are you planning?" (radiogroup "Planning level") | `plan-form@old`:274-275 | Step 1 radiogroup "How far ahead" (`studio`:801): The next 7 days / A month / A year | Changed (words) | R03, R32 |
| Year; custom Starts / Ends for a year | `plan-form@old`:307-347 | `studio`:933; `horizon-year-start`, `horizon-year-end` (`studio`:962-966) | Kept | R12, A-12 |
| Month and Year | `plan-form@old`:360-378 | `studio`:897, 912 | Kept | R11 |
| First day of the week | `plan-form@old`:396-398 | `horizon-week-start` (`studio`:862-863), plus "Quick choices" chips (`studio`:841) | Kept | R03, R13 |
| A sentence naming the period | — | `horizon-period-says` (`studio`:978) | New | U23 |
| A period that already has a plan | The store refused the save (`plan-form@old`:213); week overlaps were listed (`plan-form@old`:201) | Said at step 1, `horizon-period-taken` (`studio`:987). Finish failure "taken" offers "Open that plan" (`studio`:689-696) | Changed (said before saving) | R08, L114 |
| "Part of" (parent; "On its own"); not for years | `plan-form@old`:437-470 | `horizon-parent` (`studio`:1019-1033), step 1 | Kept | U16, R10 |
| Warning: plans or dated items outside new dates | `plan-form@old`:632-638 | `horizon-strays` (`studio`:1006) | Kept | — |
| Title (optional, default name in the hint) | `plan-form@old`:483-487 | `horizon-title` (`studio`:1136-1144), step 2. Examples group (`studio`:1149), never saved | Kept | R03 |
| Focus | `plan-form@old`:494-498 | `horizon-focus` (`studio`:1168-1175) | Kept | — |
| Objectives as text (all levels when new; not weeks on edit) | `plan-form@old`:504-523 | Years and months: step 2 (`studio`:1195). A week's objectives are objective items in step 3, the records Short Term Goals shows | Changed | R11, U18, R06 |
| Milestones at creation (new weeks only) | `plan-form@old`:542-554 | Step 3 item editor. Year: milestones. Month: activities and milestones. Week: activities, objectives and milestones | Changed | R03, R11 |
| Activities at creation | Not possible: "Add activities and milestones on the plan once it's created." (`plan-form@old`:640) | Step 3 (`studio`:1373-1530). Per item: Priority, Subject, Category, Related goal (`studio`:1489-1521). Pasted lines become items | New | R03, R11, U17, U18 |
| Expected outcomes / Notes / "Link goals (optional)" | `plan-form@old`:567-589 | Behind "More details" `horizon-more-details` (`studio`:1231-1243): Expected outcomes, Notes, GoalPicker "Goals it works towards" | Moved | R17 |
| Starting point "Bring in the N plans you already have" (adopt) | Ticked by default (`plan-form@old`:118, 130, 598-605) | `horizon-option-adopt` (`studio`:1344-1351), step 3, off by default (`NO_OPTIONS`, `hz`:709; `studio`:168-170) | Changed (reason in 6.1) | U22 |
| Starting point "Also create an empty monthly/weekly plan for each…" (children) | Off by default (`plan-form@old`:117, 129, 607-617) | `horizon-option-children` (`studio`:1334-1341), off | Kept | R11, U22 |
| Starting point "Carry forward N unfinished activities from {week}" | Ticked when opened with carryFrom, that is from "Plan the week after" (`plan-form@old`:119, 131, 619-629) | "Bring N unfinished items from {week}" `horizon-option-carry` (`studio`:1325-1332), off | Changed (reason in 6.1) | — |
| Starting points only for a new plan | `plan-form@old`:169, 186 (lists empty when editing) | `studio`:1321 (`!editing`) | Kept | — |
| Step 4: preview with an edit link per part | — | `horizon-preview` (`studio`:1599-1673) | New | R03 |
| Save button "Create plan" | `plan-form@old`:267 | "Finish planning" in the sticky bar (`studio`:531) and at the bottom `horizon-finish-bottom` (`studio`:629), on every step. Disabled until a level is chosen | Changed | R03, R07, R09, R36 |
| Store writes on save | `plan-form@old`:213-233: savePlan, then setPlanParent (adopt), addPlans (children), carryForward | `studio`:421-437: the same actions in the same order, inside one `batchAccountWrites` | Kept (now one write) | U28, U18 |
| Read back after saving | — | `landedAsIntended` (`studio`:445) | New | U19 |
| After saving | The new plan opened (`page@old`:78-81) | Back where the Studio was opened from; Finish banner with "Open plan" (`finish`; `app`:174-194) | Changed | R03, R04, A-P1 |
| Cancel | "Cancel" closed the modal without asking (`plan-form@old`:264) | Back `horizon-studio-back` (`studio`:497). If anything was written, it asks "Leave without saving this plan?" (`studio`:374-381) | Changed | R14 |
| Unsaved work | Lost on close | Kept in memory (`drafts`:39-57). The Journey offers "Continue planning" / "Discard" (`journey`:92-107); resumed note `horizon-studio-resumed` (`studio`:538). Warns on beforeunload (`studio`:243) | New | R14, R34, U21 |
| Keyboard | No handlers in `plan-form@old` | Ctrl/Cmd+Enter finishes (`studio`:263); Enter in an item row adds the next row (`studio`:1429) | New | R32 |
| Field errors | FieldError (`plan-form@old`:65-70) | Field `error` props (`studio`:862, 933, 1136). Moving on goes to the first problem (`studio`:326) | Kept | — |
| Save status "Not saved yet" / "Saving…" / "Couldn't save" | — | `horizon-studio-save` (`studio`:528) | New | — |
| Pressing Finish twice | — | Saves once (`studio`:102) | New | R07 |

### 2.5 Editing a plan

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| Open the editor | "Edit" button, disabled when archived (`plan-view@old`:248-250); opened the PlanForm modal | "Edit plan" `horizon-plan-more-edit` in the plan's More menu (`workspace`:211), or a row's More (`library`:134). Goes to `?edit=<id>` and opens the Studio at step 2 (`studio`:157) | Changed | R15 |
| Every plan field editable | `plan-form@old` (period, parent, title, focus, objectives, outcomes, notes, goals) | The same fields in steps 1-2 and More details | Kept | R15 |
| Existing items kept with their state; new work goes after them | Items were edited in the plan view only | `horizon-existing-items` (`studio`:1305); new items are added after the existing ones | Kept | R15, U19 |
| The review and ids survive an edit | Same plan object | Kept; a retry adds nothing twice | Kept | U19 |
| Archived or missing plan | Edit disabled | Edit hidden. `?edit=` shows `horizon-studio-archived` with "Open the plan", or `horizon-studio-missing` (`studio`:274-298) | Kept | — |
| Changed elsewhere while editing | Last save won, without a word | Failure "changed": "Keep my changes" `horizon-keep-mine` / "Use the latest version" (`studio`:713-724) | New | R16, U20 |
| Deleted elsewhere while editing | — | Failure "deleted": "Save as a new plan" `horizon-save-as-new` (`studio`:697-704) | New | R30, U20 |
| Archived elsewhere while editing | — | Failure "archived": "Open the plan"; restore it first (`studio`:705-712) | New | U20 |
| Another account opened meanwhile | — | Failure "account"; nothing saved (`studio`:686-688) | New | — |
| Browser refuses to store | — | Rollback plus "Try again" `horizon-retry` (`studio`:449-453, 670-685) | New | R29 |

### 2.6 Plan view: PlanView → Execution Workspace

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| `?plan=` opens a plan | `page@old`:50, 54, 85-89 | `hz`:118-123 → `app`:214 → `horizon-workspace` | Kept | U01, R04, R26 |
| Plan no longer exists: "This plan isn't here any more" | `page@old`:90-100 | `horizon-missing` (`app`:221-238). Not shown right after you delete the plan from its own page (`app`:58-59, 166-169) | Kept | R26 |
| Breadcrumb | `plan-view@old`:207-225 | `workspace`:241-259 | Kept | — |
| Level and period | `plan-view@old`:230-231 | `horizon-plan-period` (`workspace`:263-267); a week's period names its weekdays | Changed (words) | U23 |
| Timing "This week / Ahead / Ended" | `plan-view@old`:61-65, 232 | whenLabel (`hz`:252-258): "N days left", "Starts …", "Ended …" | Changed | — |
| Archived badge and note | `plan-view@old`:233, 266-273 | `workspace`:271, 309-318 `horizon-archived-note` | Kept | R23, A-13 |
| Title; previous and next plan | `plan-view@old`:235-247 | `workspace`:273, 287-296 (same aria-labels) | Kept | R04 |
| Edit, Duplicate, Archive/Restore, Delete as header buttons | `plan-view@old`:248-262 | More menu "More for this plan" (`workspace`:210-229, 302) | Moved | R15, R23, R24, R25, R32 |
| Same-period notice with "Open it" | `plan-view@old`:274-283 | `workspace`:319-329 | Kept | — |
| "What it's for" (focus, objectives, expected outcomes, Edit), on every level | `plan-view@old`:294-341 | Month and year: the direction card. A week shows its focus and, when written, its expected outcomes in the header (`horizon-week-outcomes`) | Changed (fixed after review) | — |
| Year "Month by month" cards: title or focus, bar, "X of Y done", "· not in this year's plan", "Plan {Mon}" | `plan-view@old`:343-436 | Path checkpoints (`workspace`:371-384, `path`:62-176, `hz`:593-619): a ring, a summary, milestone flags, "Plan {Month Year}". No per-month focus or bar | Changed (**gap**) | U13, R12 |
| "Add the N unplanned months/weeks" (addPlans) | `plan-view@old`:348-361, 443-454 | `workspace`:202-208, 376-382, plus a toast | Kept | — |
| Months not in this year's plan; weeks directly in the year | `plan-view@old`:413-433 | `workspace`:385-403 | Kept | — |
| Month "Week by week": "In {parent}", "X of Y done · N overdue", "Not planned · mostly in …", "Plan this week" | `plan-view@old`:438-512 | monthPath (`hz`:626-650) lists only the weeks whose home is this month, or that are planned inside it. "Plan the week of …" | Changed: no per-week overdue (**gap**); other months' weeks left out (reason at `hz`:621-625) | U14 |
| Week "Day by day" (WeekStrip) | `plan-view@old`:514-520 | weekPath (`hz`:654-678). Pressing a day highlights its first item (`workspace`:175-183) | Changed (see 2.14) | U15 |
| "Planned and recorded": stats, subject table, last 10 journal days | `plan-view@old`:551-611 | "My recorded progress" `horizon-recorded` (`workspace`:471-529). The subject table is in a closed `horizon-by-subject` (`workspace`:495). The journal days moved to the review (`review`:196-204) | Changed / Moved | R18 |
| Inline review block | `plan-view@old`:613-632 | Review card (`workspace`:531-571) and `horizon-open-review` in the header (`workspace`:297-301) | Moved (2.11) | R19 |
| Goals it works towards | `plan-view@old`:680-728 | `workspace`:618-660, plus a note that a week's objectives and milestones are shared with Short Term Goals (`workspace`:661-665) | Kept | R17, A-13 |
| Where it sits: Part of, take it out, Add it to … | `plan-view@old`:730-756 | `workspace`:668-700 | Kept | — |
| "Contains N monthly and M weekly plans (X in all)" | `plan-view@old`:78-84, 757 | "Contains N plans (X in all)" (`workspace`:701) | Changed (**gap**: no split by level) | — |
| "Plan the week after" | `plan-view@old`:758-762 | `workspace`:702-706 | Kept | — |
| Dates this month (sidebar) | `plan-view@old`:767-790 | `workspace`:446-469 (main column); adds "Done · {plan}" | Moved | — |
| Notes; "Updated {date}" | `plan-view@old`:792-802 | `workspace`:710-715, 789-810, plus save badge `horizon-plan-save` with "Try again" | Kept | R28, R29 |
| Section order | Objectives, What it's for, path, Activities, Milestones | Week: path, activities, objectives, milestones. Month and year: direction, path, milestones, activities, objectives (`workspace`:416-444) | Changed | — |

### 2.7 Items: activities, milestones, objectives (ItemList → WorkList)

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| One list per kind, shown by the same level rules | `item-list@old`:52-309; `plan-view@old`:287-293, 522-549 | WorkList (`work`:46-410; `workspace`:416-444), `horizon-work-{kind}`, rows `horizon-item` | Kept | R04, R06 |
| Headings with counts: "Objectives · X of Y complete", "Activities · X of Y done", "Milestones · X of Y reached" | `plan-view@old`:289, 526, 544 | SectionHead (`bits`:192-224), e.g. "My activities · X of Y done" | Changed (labels) | R05, R06, R35 |
| Complete or reopen with the check button (setPlanItemStatus, `store`:1655-1665) | `item-list@old`:125-143 | `work`:136-152, 212-236, plus a live-region announcement (`work`:183-185) | Kept | R05, R06, A-P1, A-13 |
| Set status: Not started / In progress / Completed / Deferred (activities only; hidden on small screens) | `item-list@old`:215-229 | In the item's details, for activities and objectives (`work`:295-317) | Changed | R05 |
| "In progress" / "Deferred" chip on the row | — | `work`:243-247 | New | — |
| Item details | The title opened the form (`item-list@old`:145-155) | The title expands the details (`work`:238-241, 291-363) | Changed | R05 |
| Edit / View button | `item-list@old`:253-260 | `work`:358-367 | Kept | A-13 |
| Move up / Move down (moveItem, `rm`:587-597) | Arrows on the row (`item-list@old`:230-252) | "Up" / "Down" in the details (`work`:347-357) | Changed (one press further) | — |
| Delete an item (in the form, with confirmation) | `item-form@old`:121-131 | `item-form`:122-132 | Kept | — |
| Quick add: title, optional date, Enter, 200-item limit | `item-list@old`:92-100, 268-301 | `horizon-new-{kind}` (`work`:116-134, 376-407). Pasting several lines adds one item each (`hz`:782-787); a toast confirms | Kept | R06, A-13, U17 |
| `?add=1` opens the plan with the add field ready | — | `workspace`:91-98; `work`:105-114 | New | U02 |
| Highlight from `?item=` | `item-list@old`:77-90 | `work`:95-103 (`data-highlight`) | Kept | R06, R26 |
| Priority mark Low / Medium / High | `item-list@old`:157 | Only High or Low, as text (`work`:257) | Changed | — |
| Date "Due" / "By"; "outside the plan's period" | `item-list@old`:158-171 | `work`:248-258 | Kept | — |
| Subject, category | `item-list@old`:172-173 | `work`:259-260 | Kept | — |
| Linked goal (a link on the row) | `item-list@old`:174-183 | "Serves …" as text (`work`:261-265); the link is in the details (`work`:339-346) | Changed | R17 |
| Journal days count | `item-list@old`:184-189 | `work`:266-270; links with hours in the details (`work`:320-338) | Kept | R18 |
| "From {plan}" / "Carried to {plan}"; goal step still open | `item-list@old`:190-213 | `work`:271-290 | Kept | R20 |
| Archived plan: read-only | `item-list@old`:128, 219, 231, 256, 268 | `work`:215, 306, 348, 358-367, 373, 376 | Kept | R23, A-13 |
| Hint "Open an activity to add detail…" | `item-list@old`:302-306 | Not found | Removed | — |
| Older data: weekly objective text becomes items | Store migration (unchanged) | Same | Kept | R35, L495 |

### 2.8 Item form fields (`item-form.tsx`, +3/−2: only the navigation hook changed)

| Field or control | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| Dialog title and description | `item-form@old`:147-153 | `item-form`:148-154 | Kept | A-13 |
| Title; Description | 176-188; 233-241 | 177-189; 234-242 | Kept | — |
| Carried from / carried to links, "Bring it back here" (undoCarryForward) | 190-231 | 191-232 | Kept | L190 |
| Milestone due date and "Reached" | 243-261 | 244-262 | Kept | — |
| Priority; Status (locked once carried); Target date | 265-295 | 266-296 | Kept | — |
| Subject; Category with suggestions | 296-320 | 297-321 | Kept | — |
| Outside-period warning; "Completed on …" | 323-328 | 324-329 | Kept | — |
| Note: a week's objectives and milestones are shared with Short Term Goals | 330-335 | 331-336 | Kept | R06 |
| Suggested goal; Related goal; Related step; "Open the goal" | 337-391 | 338-392 | Kept | R17, A-13 |
| Journal days: link and unlink | 394-465 | 395-466 | Kept | A-13, L368 |
| Notes | 467-475 | 468-476 | Kept | — |
| Save / Add / Cancel; Delete with confirmation | 114-131, 161-170 | 115-132, 162-171 | Kept | A-13 |
| Read-only view for an archived plan | 68-69, 155-158, 175 | 69-70, 156-159, 176 | Kept | A-13 |
| Going to the carried copy or the original | `useRoadmapNav` (33, 65) | `useHorizon().go` (33, 65-66), same targets | Changed (same result) | — |

Neither version has a recurrence field.

### 2.9 Progress and calculations shown

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| ExecutionBar: round(completed ÷ activities × 100) | `plan-view@old`:637-641 (`shared@old`:119-150) | `workspace`:577 (`shared`:79-110, same code) | Kept | L144 |
| Own counts, or totals with the plans inside; a carried item counted once (ownCounts, rollupCounts, `rm`:878-901) | `plan-view@old`:119-120, 639 | `workspace`:101-106 | Kept | L169 |
| Completed / In progress / Not started / Overdue | `plan-view@old`:642-647 | `workspace`:579-582; "Overdue" is now "Past their date" | Changed (label) | — |
| Deferred and own-list notes; milestones line | `plan-view@old`:648-665 | `workspace`:584-604 | Kept | — |
| Objectives line | — | `workspace`:594-598 | New | — |
| Time-gone bar (timingOf, `rm`:906-912) | `plan-view@old`:666-676 | `workspace`:605-615 | Kept | — |
| Header progress ring and work label | — | `horizon-plan-progress` (`workspace`:117-118, 277-285; `hz`:260-289) | New | — |
| Goal progress and "Planned for it here" | `plan-view@old`:145-157, 697-718 | `workspace`:135-147, 636-653 | Kept | R17, L327 |
| What a plan's percentage counts | Activities only, everywhere (`docs/roadmap.md`:11-13) | Activities only, everywhere: every ring uses `activityShare` (completed activities out of all of them); a plan with no activities has an empty ring and its own objective and milestone counts | Kept (fixed after review) | U12 |

### 2.10 Overdue

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| Rule: not completed or deferred, and its date, or else the plan's end, is before today | `rm`:841-844 isOverdue | Same function | Kept | — |
| Row text "Overdue since {d}" / "Open after the {level} ended" | `item-list@old`:158-166 | "Planned for {d}, still open" / "Still open after the {level} ended" (`work`:248-256) | Changed (words) | — |
| Overdue count for each week in the month view | `plan-view@old`:482-483 | Not shown | Removed (**gap**) | — |
| Past dates in "Dates this month" | `plan-view@old`:773 | `workspace`:453 | Kept | — |
| Home view: Overdue stat linking to the list; overdue-milestone warning; overdue count on cards | `overview@old`:127, 235-241, 296-301 | See 2.1: plain-text figure, conditional link, no warning, no count on rows | Changed (**gap**) | — |
| Overdue work across plans | Find with Status = Overdue (`search@old`:41, 121) | "Still open from earlier" `horizon-still-open` (`journey`:302-366): "Continue here", "Carry selected work forward" (`&carry=1`), "Review the original plan", "See all…". Plus the "Past their date" filter (`library`:391, 452-459) | Changed | R26, U01 |
| Dashboard card "N overdue" | `card`:60 | Unchanged | Kept | — |

### 2.11 Review: inline block → Review view

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| Where the review lives | Inline on the plan page (`plan-view@old`:613-617 → `plan-review@old`:60-180), anchor `#review-{id}` | Its own view, `?plan=<id>&view=review` (`hz`:56, 120, 166-168; `app`:215), `horizon-review`. Reached by `horizon-open-review` (`workspace`:297-301) or the review card (`workspace`:531-561) | Moved | R19, A-P1 |
| Title "Weekly / Monthly / Yearly review"; timing hint | `plan-review@old`:103-110 | "Review this week / month / year" and the lede (`review`:162-169); card hint (`workspace`:536-544) | Changed (words) | — |
| Offered on every plan that isn't archived | `plan-view@old`:613 | Same (`workspace`:531). It is the primary button once the period has ended or has 1 day left (`workspace`:119-120) | Kept | — |
| Evidence, worked out live (buildPlanReviewSnapshot, `rm`:1322-1343) | `plan-review@old`:87 | reviewEvidence (`hz`:1026-1041), same rules | Kept (same rules) | U26, U25 |
| Objectives completed / Activities completed / Milestones reached | `plan-review@old`:31-33 | "What you planned" / "What you completed", by kind, with "X of Y" (`review`:183-188, 321-335): `horizon-evidence-planned`, `horizon-evidence-completed` | Changed | R19, A-P1 |
| Still open / Deferred / Carried forward | `plan-review@old`:34-36 | "What remains" `horizon-evidence-remains` (`review`:212-227) | Kept | R19, U25 |
| Journal "N days logged · Xh studied · N topics" | `plan-review@old`:48-50 | "What you recorded" `horizon-evidence-recorded` (`review`:189-211), plus links to the last 10 days | Changed | R18 |
| Lists of 6, then "and N more" | `plan-review@old`:14-27 | TitleGroup (`review`:337-353), TitleList (`evidence`:10-23) | Kept | — |
| "Carry unfinished work forward" (not for years) | `plan-review@old`:114-118 | `horizon-review-carry` (`review`:218-222, 303) | Kept | — |
| Saved snapshot | `plan-review@old`:119-124 | `horizon-saved-review` (`review`:271-294; `evidence`:25-52), now with the saved answers | Moved | R19, A-P1 |
| Three optional questions, 1000 characters each | `plan-review@old`:134-149 | `horizon-went-well`, `horizon-improve`, `horizon-next-priorities` (`review`:238-251). Questions 2 and 3 are reworded: "What would you improve?", "What matters most next?" | Changed (words) | R19 |
| "Save review", staying on the page | `plan-review@old`:126-133, 152-160 ("✓ Saved", "Last saved") | "Finish review" `horizon-finish-review` (`review`:230-237, 263-266) goes back to the plan with the banner "Your review is saved." (`finish`:27-38; `app`:196-202) | Changed (reason in 6.1) | R19, A-P1 |
| savePlanReview; the snapshot is frozen when saved (`store`:1700-1708) | `plan-review@old`:73, 130 | Same call inside `batchAccountWrites` (`review`:125) | Kept | R19 |
| Read-back; rollback when storage is refused; plan deleted or account changed meanwhile | — | `review`:61, 113-136, 253-257 (`horizon-review-failure`) | New | — |
| Editing a saved review (prefilled; saving again takes a new snapshot) | `plan-review@old`:80-85 | `review`:48-50, through "Open the review" (`workspace`:548) | Kept | R19 |
| Unsaved answers | Lost when leaving | Kept in memory per account until Finish (`drafts`:62-73; `review`:49-50, 80-90); leave confirmation (`review`:92-105); beforeunload (`review`:68-77) | New | R19 |
| "Open {next}" / "Plan next {noun}" | `plan-review@old`:163-172 | On the plan's review card (`workspace`:550-559) | Moved | — |
| Performance Review link | `plan-review@old`:175-177 | `review`:296-301 | Kept | — |
| Archived plan: read-only Went well / To improve / Next | `plan-view@old`:618-631 | "Read the review" (`workspace`:562-570) opens it read-only (`review`:173-177, 242, 258) | Changed | — |
| Review prompts on the Journey | — | Next step "review the week" / "review last week" (`hz`:399-408, 433-441, 469-478) | New | U07, U08 |

### 2.12 Carry forward: CarryDialog → carry sheet

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| What can be carried: not milestones, not completed, not already carried | `rm`:613-615 carryable | `hz`:996, same rule | Kept | U24, R20 |
| Entry points | The activity list (`plan-view@old`:528-535), the review (`plan-review@old`:114-116), "Plan the week after" (`plan-view@old`:195-203) | Work list (`work`:175-181), the review (`review`:218-221), `?plan=<id>&carry=1` (`workspace`:85, 91-98), the Journey's "Carry selected work forward" (`journey`:345-350), "Plan the week after" (`workspace`:162-173) | Kept | R20, R21, U02 |
| Everything ticked when it opens | `item-list@old`:333-339 | `carry`:41-50 | Kept | R20 |
| Destination: the next period's plan, or a new blank one | `item-list@old`:329, 341-358 | The next period. When the next one has already ended, the current period too, preselected (`hz`:994-1005; choice at `carry`:165-180). An archived destination is disabled (`hz`:974-981) | Changed | U24, R21 |
| The items, listed in the sheet | `item-list@old`:415-442 | `carry`:206-235, with each item's kind | Kept | R20 |
| From / To summary, "N items stay open here" | — | `carry`:182-196 | New | R20 |
| Running it: savePlan for a new plan, then carryForward | `item-list@old`:349-358 | `carry`:57-83, in one `batchAccountWrites`; rolled back if storage is refused (`carry`:76-80) | Changed (safer) | R20 |
| Copy and original. The copy gets a new id, `carriedFrom` and dates shifted into the new plan. The original stays, marked deferred, with `carriedTo` | `rm`:654-698 | Same | Kept | U25, L190, R20 |
| Result, "Open {plan}", Close | `item-list@old`:393-397 | `horizon-carry-result` (`carry`:113-131, 144-158) | Kept | R20 |
| Undo | Only one item at a time, "Bring it back here" in the item form | Undo for the whole carry `horizon-carry-undo` (`carry`:85-101, undoCarryForward per item). The per-item button stays (`item-form`:208-229). A blank plan made by the carry stays after Undo (`carry`:98) | New | R20, L190 |
| Nothing to carry | `item-list@old`:398-399 | `carry`:159-160 | Changed (words) | — |
| Year plans don't carry | `plan-view@old`:192 | `hz`:995; `workspace`:83 | Kept | U24 |
| Carry as a Studio starting point | `plan-form@old`:619-629, ticked when opened from "Plan the week after" | Off by default (2.4) | Changed | — |

### 2.13 Archive, delete, duplicate, restore

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| Duplicate: entry | Header button (`plan-view@old`:251-253) | The plan's More "Duplicate…" `horizon-plan-more-duplicate` (`workspace`:212); a row's More `horizon-more-{id}-duplicate` (`library`:135) | Moved | R24 |
| Duplicate dialog: period fields defaulting to the next period, "Part of", copy summary | `dialogs`:157-287 (unchanged) | Same file, opened from `workspace`:734-742 and `library`:270-280 | Kept | R24 |
| Duplicate into a taken period is refused | `dialogs`:189, 210-211, 266-270; `store`:1591 | Same | Kept | L114 |
| What duplicate copies and resets (new ids, not started, no review, dates moved) | `rm`:756-797 | Same | Kept | R24, L223 |
| After duplicating, the copy opens | `plan-view@old`:821-824 | `workspace`:738-741; `library`:275-278 | Kept | R24 |
| Archive / Restore (top-level plans; no confirmation) | Header button (`plan-view@old`:254-259) | The plan's More `horizon-plan-more-archive` (`workspace`:213-227); a row's More `horizon-more-{id}-archive` (`library`:136-150) | Moved | R23, A-13 |
| setPlanArchived (`store`:1598-1608) | `plan-view@old`:106 | `workspace`:73; `library`:104 | Kept | A-13, L398 |
| Toast with Undo after archive or restore | — | `library`:146; `workspace`:223 | New | — |
| Archived plan is read-only | `plan-view@old`:248, 290, 537, 547 | `workspace`:211, 297-301, 419-440 | Kept | R23, A-13 |
| Restore | Open the plan, then Restore | The archived plan's note has a Restore button (`horizon-restore`), and a row's More in the Archived section offers it too | Kept | R23, ASCEND's goals suite |
| Delete: entry | Header button (`plan-view@old`:260-262) | The plan's More `horizon-plan-more-delete` (`workspace`:228); a row's More `horizon-more-{id}-delete` (`library`:151) | Moved | R25 |
| Delete dialog: keep or delete the plans inside; "Delete N plans" | `dialogs`:50-151 (unchanged) | Same file, opened from `workspace`:723-733 and `library`:259-269 | Kept | R25, L209 |
| deletePlan / removePlan (`store`:1580-1584, `rm`:541-570) | `dialogs`:62 | Same | Kept | R25, L209 |
| After deleting | Went to the parent or the level's tab, with no toast (`plan-view@old`:812-815) | Toast "Plan deleted", then the parent or My plans (`workspace`:727-731). From a row, it stays in My plans (`library`:264-267) | Changed | R25 |
| Undo a delete | None | None | Kept (absent) | — |

### 2.14 Calendar

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| MonthCalendar on a month plan: "N due" or "done" per day, milestone flags, weeks with a plan tinted, today marked | `calendar@old`:31-107, always shown (`plan-view@old`:456) | `calendar`:9-97, identical code, behind "Show the month as a calendar" (`workspace`:404-411) | Changed (hidden by default) | — |
| WeekStrip on a week plan: activities per day (deferred included), a count of undated activities, links to journal days | `calendar@old`:109-192; its only caller was `plan-view@old`:517 | Removed. Replaced by the week path (`hz`:654-678: every kind, deferred left out) and RecordedDays (`workspace`:756-782: hours or "Logged" per day) | Changed (**gap**: the undated count is gone) | U15, R18 |

### 2.15 URL parameters and deep links

The old page read `plan`, `tab`, `item`, `overdue` (Find only), and `new` with `start` and `month` (`page@old`:50-70; `search@old`:41). The new page parses every address with parseView (`hz`:95-135). It checks `edit` first, then `new`, then `plan` (with `view`, `item`, `add`, `carry`), then `tab`, and otherwise opens the Journey.

| Address | Old page did | New: parseView → view | Status | Covered by |
| --- | --- | --- | --- | --- |
| `/roadmap` | Overview, or the intro when there are no plans | Journey | Kept | R01, A-R |
| `?tab=overview`; any unknown tab | Overview | Journey | Kept | U01 |
| `?tab=years` / `months` / `weeks` | That level's list | My plans at that level | Kept | U01, R26 (weeks), A-13 (years) |
| `?tab=find` | Find | My plans with the search focused (`library`:112-114) | Kept | U01 |
| `?tab=find&overdue=1` | Find on Status = Overdue | My plans, Filters open on "Past their date" (`app`:118-122) | Kept | U01, R26 |
| `?overdue=1` on its own | Overview | Journey | Kept | — |
| `?tab=weeks&overdue=1` (any old tab with overdue) | The list; overdue ignored | My plans at that level with the overdue filter | Changed | — |
| `?tab=toString`, `constructor`, `__proto__` (inherited object keys) | Overview | Journey: only the table's own keys count as old tabs (`hasOwnProperty`), so inherited names fall through | Kept (fixed after review) | — |
| `?plan=<id>`; `&item=<id>` | PlanView, item highlighted | Workspace, item highlighted | Kept | U01, R06, R26 |
| `?plan=<id>` plus `tab` or `overdue` | The plan | The plan | Kept | — |
| `?plan=<gone>` | "This plan isn't here any more" | `horizon-missing` | Kept | R26 |
| `?item=` without `plan` | Ignored | Ignored | Kept | — |
| `?new=year` / `month` / `week` | Opened the form, then replaced the address with `/roadmap?tab=…` (`page@old`:56-70) | The Studio with that level. The address stays until Finish or Back | Changed | U01, U03 |
| `&start=YYYY-MM-DD`; `&month=YYYY-MM` | Read; an invalid date dropped | Read, validated (`hz`:110-111) | Kept | U01, R26 |
| `&year=YYYY`; `&parent=<id or none>`; `&carry=<plan id>` (with `new`) | Not read | Read (`hz`:112-114) | New | U02, U03 |
| `?new=any` or `?new=<junk>` | Ignored: Overview | Studio step 1 with no level (`hz`:109) | Changed | — |
| `?edit=<id>` | — | Studio, editing; missing and archived guards (`studio`:274-298) | New | U02, R15 |
| `?plan=<id>&view=review` | — | Review | New | U02, R19 |
| `?plan=<id>&add=1` / `&carry=1` | — | Workspace with the add field or the carry sheet. The flag is removed by a replace after 600 ms (`workspace`:91-98) | New | U02 |
| `?tab=plans[&level=]` | — | My plans; an invalid level becomes All | New | U02, R22 |
| History | `useRoadmapNav`: `history.pushState` / `replaceState` with null state, never `router.push`; always scrolled to the top (`shared@old`:67-74) | `go` / `leave` with state `{horizon: depth}` (`app`:69-153); popstate (`app`:79-90); scroll restored per view on Back/Forward (`app`:98-111) | Changed | R27 |
| Old in-page anchor `#review-{id}` | `plan-review@old`:102 | Gone. No link in `src/` uses it | Removed | — |

### 2.16 Walkthrough

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| "How to fill" button | PageHeader on the tab views (`page@old`:109-117) | `journey`:68; `library`:164 | Moved | A-R |
| "Explore how it works" on the empty Roadmap; nothing written | — | `horizon-explore` (`empty`:36-40) | New | R01, R02 |
| Opens by itself on `/roadmap` | `routes: [{path: "/roadmap", auto: true}]` | Unchanged (`src/lib/walkthroughs/registry.ts`:167) | Kept | — |
| Version | 1 | 2 (`registry.ts`:162). People who finished v1 get it offered as a card, and the How to fill dot returns. People who started or postponed v1 can see v2 open by itself (`src/lib/walkthroughs/progress.ts`:45-57, 87-94) | Changed | — |
| End button "Start planning" → `/roadmap?new=week` | registry | Unchanged (`registry.ts`:170); it now opens the Studio | Kept | U03 |
| Replica screens | "New weekly plan" (date, title, focus, objectives, milestones; "Create plan") | Journey, direction, intention, actions and work screens; "Finish planning" (`schema.ts`) | Changed | W |
| Chapters | "Plan", "Connected" | "Plan" (5 scenes), a new "Work and review", "Connected" (`definitions.ts`) | Changed | — |
| Field contracts | 3 labels, all in `plan-form.tsx` (deleted) | 16 labels in the horizon files (`contracts.ts`:77-93) | Changed | W |
| Other walkthroughs | — | Only the roadmap entries changed in the four files | Kept | W |
| Focus, objectives and milestones entry shown in the tour | v1 showed them | v2 does not | Changed | — |

### 2.17 Empty, loading and error states

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| Route Suspense with Loading; waiting for hydration | `page@old`:28-35, 72 | `page`:16-23; `app`:204 | Kept | — |
| Skeletons | None | None | Kept (absent) | — |
| Empty Roadmap; empty level list; "Nothing matches." | 2.1, 2.2, 2.3 | 2.1, 2.2, 2.3 | — | R01 |
| Plan gone | `page@old`:90-100 | `horizon-missing` (`app`:221-238) | Kept | R26 |
| Editing a plan that is gone or archived | — | `horizon-studio-missing`, `horizon-studio-archived` | New | — |
| A save that fails | Not handled: the old code ignored a refused write | Studio failure `horizon-studio-failure`, with kinds storage, error, account, taken, deleted, archived and changed (`studio`:669-728). Also the review (`review`:253-257), the carry sheet and a plan tick (`workspace`:789-810) | New | R08, R16, R29, R30 |

### 2.18 Sync, offline and backup

| Capability | Old | New | Status | Covered by |
| --- | --- | --- | --- | --- |
| Save words | None on the old page | savedWords (`hz`:1074-1091): "Saved in this demo", "Saved on this device", "Synced" (only once a sync finished after the save), "Couldn't save on this device". Shown in the Finish banner `horizon-finished-save` and on the plan `horizon-plan-save` with "Try again" (`bits`:228-241) | New | U27, R28 |
| One write per Finish | One write per store action | `batchAccountWrites` in `studio`:421, `review`:125, `carry`:64 and 89, `workspace`:204 | New | U28 |
| Storage refused | Not handled | Rollback when `didAccountSnapshotWriteFail()`; skipped in the demo (`studio`:449, `carry`:76, `review`:133, `workspace`:794) | New | R29 |
| Finish while offline | — | "Saved on this device" at once, "Synced" once back online | New | R28 |
| Sync path and privacy | Store | Unchanged. Plan text goes only to this account's `chronicle_save` / `chronicle_init` | Kept | R31 |
| Account isolation | Store | Store, plus drafts kept per account (`app`:64-67; `drafts`:50-52, 66-69) | Kept | R34, L438 |
| Two devices editing; older data made consistent (normalizePlans) | `rm`, sync | Unchanged | Kept | L464, L484, L495, R35, A-13 |
| Backup: plans travel in the `chronicle_state` snapshot (`docs/BACKUP_COVERAGE_MATRIX.md`:29-34) | `store` SNAPSHOT_KEYS | Unchanged. Nothing new is stored: drafts live in memory only (`drafts`:6-15) | Kept | — |

## 3. Inbound links

Every link into the Roadmap from the rest of `src/` (and `public/sw.js`, which keeps the path and query of a push notification). `roadmapHref` is unchanged: compare `shared@old`:57-65 with `shared`:52-60. `RoadmapTab` gained `"plans"`, and no caller passes `tab` or `overdue`. No file outside the horizon components builds `tab=`, `overdue=`, `edit=`, `view=`, `add=`, `carry=` or `level=`. Every file in this table is unchanged by the branch, except `src/lib/walkthroughs/registry.ts`, where the route and the "Start planning" link are the same as before.

| Source | URL it produces | Old page | New view (parseView) | OK? |
| --- | --- | --- | --- | --- |
| `src/lib/nav.ts`:49 (sidebar, bottom nav, nav rail and command palette read it) | `/roadmap` | Overview | Journey | Yes (A-R) |
| `src/components/roadmap/dashboard-card.tsx`:34; `src/components/goals/goal-detail.tsx`:277; `src/lib/performance.ts`:370, 374, 379; `src/lib/habit-engine.ts`:584; `src/lib/notifications.ts`:791; `src/lib/popups/actions.ts`:21; `src/components/echo/labels.ts`:31; `src/lib/intent/capabilities.ts`:745; `src/lib/demo/guide.ts`:55 | `/roadmap` | Overview | Journey | Yes |
| `src/lib/coach.ts`:234, 268 (fallbacks labelled "Plan the week" / "Plan this week") | `/roadmap` | Overview | Journey | Yes. The label promises planning but the link opens the Journey, as before |
| `dashboard-card.tsx`:41; `goal-detail.tsx`:292; `src/app/(product)/(app)/performance-review/page.tsx`:411 (all `roadmapHref({plan})`) | `/roadmap?plan=<id>` | PlanView | Workspace | Yes |
| `src/lib/coach.ts`:234, 268, 550, 704 | `/roadmap?plan=<id>` | PlanView | Workspace | Yes |
| `src/components/goals/weekly-goal-list.tsx`:20 (Short Term Goals); `goal-detail.tsx`:307; `src/app/(product)/(app)/journal/[date]/day-view.tsx`:430 (all `roadmapHref({plan, item})`) | `/roadmap?plan=<id>&item=<id>` | PlanView with the item highlighted | Workspace with the item highlighted | Yes (R06; A-P1 checks the URL) |
| `src/components/dashboard/widgets.tsx`:378 (encoded); `src/lib/coach.ts`:267; `src/lib/habit-engine.ts`:271; `src/lib/performance.ts`:174 | `/roadmap?plan=<id>&item=<id>` | Same | Same | Yes (`performance.test.ts`:161 checks the href) |
| `dashboard-card.tsx`:66 "Plan this week" | `/roadmap?new=week&start=<week start>` | Form on that week; after saving, the new plan opened | Studio on that week, step 1 skipped | Yes. After Finish it lands on the Journey with "Open plan", not on the new plan (`app`:174-194) |
| `src/lib/walkthroughs/registry.ts`:170 "Start planning" | `/roadmap?new=week` | Form on Week | Studio, week chosen, step 1 shown | Yes (U03) |
| `src/lib/walkthroughs/registry.ts`:167; `src/lib/features.ts`:24 | the `/roadmap` route (auto-open walkthrough; feature gate) | — | Unchanged | Yes |
| `src/components/marketing/shots.ts`:33, 38 | `/product/roadmap.webp`, `/product/roadmap-mobile.webp` (images, not links) | — | — | Not a link |

None of these links lands somewhere other than intended. The only address that now resolves wrongly is the hand-typed `?tab=<inherited key>` (2.15), which no link builds.

### Pages that share plan data

All of these files are unchanged by the branch (`git diff a94ed0a --stat` doesn't list them), and they read the same unchanged `rm` and `store`.

| Consumer | Reads or writes | Links back |
| --- | --- | --- |
| Short Term Goals: `src/app/(product)/(app)/goals/page.tsx`, `src/lib/weekly-goal-items.ts`, `src/components/goals/weekly-goal-list.tsx` | Reads a week's objectives and milestones, their due dates and overdue state. Has no tick control | `weekly-goal-list.tsx`:20 → `?plan=&item=`. R06 checks that a new objective and milestone appear under Study, and that the Completed link opens the plan with the item highlighted |
| Journal weekly targets: `src/components/journal/weekly-targets.tsx`, `journal-editor.tsx` | Ticks weekly targets through applyWeeklyTargets (`rm`) | — (A-P1 ticks from Daily Capture) |
| Goal detail: `src/components/goals/goal-detail.tsx` | goalLinks | :277, :292, :307 |
| Dashboard: `dashboard-card.tsx`, `src/components/dashboard/widgets.tsx` | activePlans, currentPlans | Section 3 |
| Journal day: `src/app/(product)/(app)/journal/[date]/day-view.tsx` | itemsForJournalDay | :430 |
| Performance Review, `src/lib/performance.ts`; coach (`src/lib/coach.ts`, `coach-views.tsx`); habits (`src/lib/habit-engine.ts`); notifications; Focus (`focus-setup.tsx`, `focus-summary.tsx`); Echo planning tools | Read plans. Coach, Focus and Echo also write, through the same store actions | Section 3 |

## 4. Data contracts

What the diff shows (read-only git commands). HORIZON was written on a94ed0a and is delivered in PR #112, on top of Project ASCEND (Short Term Goals) and main's PR #111 (the dock). The diffs below compare HORIZON's commits with ASCEND's last commit (8977b32), so they show HORIZON's changes only:

- **`git diff --stat 8977b32 HEAD`**: 37 files, +13,017/−3,290.
  - Seven Roadmap components are deleted: `overview`, `plan-lists`, `plan-view`, `plan-form`, `plan-review`, `search` and `item-list`.
  - Modified: the roadmap `page.tsx`, `calendar.tsx`, `item-form.tsx`, `shared.tsx`, the four walkthrough files, `tests/e2e/accounts.e2e.mjs`, and one scenario of ASCEND's `tests/e2e/goals.e2e.mjs`.
  - `package.json` gains one line, the `test:e2e:roadmap` script, next to ASCEND's `test:e2e:goals`.
- **`git diff 8977b32 HEAD -- src/lib ':(exclude)src/lib/walkthroughs' ':(exclude)src/lib/horizon.ts'`** is empty. So these are unchanged:
  - types (`src/lib/types.ts`, including `RoadmapPlan`, `PlanItem` and `PlanReview`);
  - the store and every store action (`src/lib/store.ts`);
  - plan rules and normalisation (`src/lib/roadmap.ts`), and `src/lib/weekly-goal-items.ts`, which Short Term Goals reads;
  - sync (`src/lib/sync/`), account scoping (`src/lib/account/`, where `batchAccountWrites` and `didAccountSnapshotWriteFail` already lived) and backup.
- **`src/lib/walkthroughs/`**: only the Roadmap entries changed. ASCEND's Short Term Goals walkthrough (version 3) in the same files merged without conflict.
- **Component-level type changes**:
  - `RoadmapTab` in `shared.tsx` gained `"plans"`.
  - `shared.tsx` lost `LEVEL_ICON`, `LevelBadge`, `PriorityMark`, `Block`, `newestFirst` and `useRoadmapNav`. Nothing in `src/`, `tests/` or `scripts/` imports them. `roadmapHref` and `StatusBadge`, which ASCEND's Short Term Goals imports, are kept.
  - `calendar.tsx` lost `WeekStrip`, whose only caller was `plan-view@old`:517.
  - `plan-dialogs.tsx`, `goal-picker.tsx` and `dashboard-card.tsx` are unchanged.
- **Persisted data.** No new store key, field or migration. Studio drafts and review answers live in memory only (`drafts`:6-15).

Store actions, old caller → new caller. Every action the old page used still has a caller:

| Action | Old caller | New caller |
| --- | --- | --- |
| savePlan | `plan-form@old`:104; `item-list@old`:325 | `studio`:422; `carry`:66 |
| addPlans | `plan-form@old`:105; `plan-view@old`:108 | `studio`:432; `workspace`:75 |
| setPlanParent | `plan-form@old`:106; `plan-view@old`:107 | `studio`:428; `workspace`:74 |
| carryForward | `plan-form@old`:107; `item-list@old`:326 | `studio`:437; `carry`:70 |
| undoCarryForward | `item-form@old`:63 | `item-form`:63; `carry`:91 |
| savePlanReview | `plan-review@old`:73 | `review`:125 |
| setPlanArchived | `plan-view@old`:106 | `workspace`:73; `library`:104 |
| deletePlan / duplicatePlan | `dialogs`:62 / 169 | Same file, unchanged |
| savePlanItem / setPlanItemStatus / movePlanItem | `item-list@old`:71-73 | `work`:74-76 |
| updateProfile (week start) | `page@old`:45 | `library`:103; Studio step 1 |

## 5. New capabilities

- **Journey**:
  - a next step with its reason (`hz`:335-494; U04-U10);
  - the Living Journey picture with a text version (`art`; `hz`:291-330; U11, R10, R37);
  - "Still open from earlier" with Continue here, Carry and Review (`journey`:302-366);
  - the unsaved-draft banner;
  - the Finish banner with "Open plan" and the new row marked (R03, R04).
- **Planning Studio**:
  - four steps, with Finish planning on every one;
  - examples that are never saved;
  - activities, objectives and milestones added while planning, and pasting several lines as items;
  - a sentence naming the period;
  - the period-taken notice before saving;
  - read-back, conflict handling and rollback;
  - drafts kept in memory, and Ctrl/Cmd+Enter to finish.
- **My plans**:
  - an "All" level and the Now / Coming up / Earlier / Archived sections;
  - a More menu on every row;
  - filter chips, and the search kept across views;
  - Undo toasts for archive and restore, and a toast after delete.
- **Execution Workspace**:
  - the header ring and days left;
  - a path for every level;
  - item details and status chips;
  - `?add=1` and `?carry=1`;
  - the save badge with Try again.
- **Carry forward**:
  - the current period offered when the next has already ended;
  - archived destinations blocked;
  - a From/To summary and Undo for the whole carry.
- **Review**:
  - an address of its own and four evidence panels;
  - answers kept until Finish review;
  - read-back and rollback.
- **Saving**:
  - save words, including Synced only after a real sync;
  - one write per Finish;
  - rollback when the browser refuses to store.
- **Walkthrough**: "Explore how it works", and walkthrough v2 with a "Work and review" chapter.
- **Navigation**: Back and Forward between views, with scroll restored (R27).

## 6. Removed or reduced capabilities

### 6.1 Changed or removed, with a reason

| What | Old | New | Reason |
| --- | --- | --- | --- |
| Starting points start unticked | "Bring in the plans you already have" was ticked by default (`plan-form@old`:118, 130). "Carry forward N unfinished activities" was ticked whenever the form was opened with carryFrom, that is from "Plan the week after" (`plan-form@old`:131). "Also create empty plans" was off | All three are off (`NO_OPTIONS`, `hz`:709) and apply only if ticked in step 3 (`studio`:168-170, 1321-1352) | Finish planning is available on every step, so a pre-ticked option on step 3 would be applied by a quick Finish from step 1 or 2 without being seen. The code comment (`studio`:168-169) states only the rule: nothing is carried, created or brought in unless ticked |
| Finish review leaves the review | "Save review" kept you on the plan with "✓ Saved" | Back to the plan, with "Your review is saved." | Stated at `review`:31-35 |
| A month's path shows only its own weeks | Every week slot touching the month, with "Not planned · mostly in …" | Weeks whose home is this month, or that are planned inside it | A week belongs to the month that holds most of its days (`hz`:621-625); `rm` uses the same rule (L247) |
| Finish planning lands where the Studio was opened | The new plan opened (`page@old`:78-81) | The Journey, My plans or the plan it came from, with "Open plan" and the row marked (`app`:174-194) | I found no comment giving the reason, but R03 and R04 test it as intended. The plan is one press away |
| Walkthrough v2 | v1 toured the old form, including focus, objectives and milestones | v2 tours the new views. Someone who started or postponed v1 can see v2 open by itself (`progress.ts`:45, 93) | The tour follows the new screens; field contracts point at the new files (W) |
| Old navigation helpers removed (`useRoadmapNav`, `WeekStrip`, `LevelBadge`, `PriorityMark`, `Block`, `newestFirst`, `LEVEL_ICON`) | `shared@old`, `calendar@old` | Replaced by `useHorizon`, the week path, LevelMark and SectionHead | Nothing else imports them |

### 6.2 Gaps: missing or reduced, with no reason in the code

Home (Journey):

1. **gap**: The Overdue figure no longer links to the list. It is plain text in a closed "at a glance" panel (`journey`:457-461). The list link appears only when more than 4 plans have open overdue work (`journey`:361-365). Old: a button to `?tab=find&overdue=1` (`overview@old`:235-241).
2. **gap**: The warning "N milestones are past their date." is gone from the home view (`overview@old`:296-301).
3. **gap**: The four figures (this week %, overdue, milestones ahead, months planned) are hidden by default (`journey`:457-458).
4. **gap**: Milestones ahead lists 6 instead of 8, with no "more" (`overview@old`:282 → `journey`:375).
5. **gap**: Current-plan cards lost the focus, "N overdue", milestones x/y, "On its own" and the activities-only bar (`overview@old`:120-133 → `journey`:256-291).
6. **gap**: These texts were removed:
   - the page description (`page@old`:111);
   - "Your roadmap starts empty. Nothing is planned for you" (`overview@old`:62);
   - the footnote that goals and the journal are not changed by plans (`overview@old`:89-92);
   - the two empty-panel messages (`overview@old`:278-279, 307-308).
7. **gap**: Creating a plan takes one more choice. The per-level create buttons on the empty state are gone (`overview@old`:81-83), and "Create a plan" no longer preselects Week (`page@old`:113).

My plans:

8. **gap**: Browsing a level grouped by year or month, and the "Show months of / Show weeks of" select, are gone (`plan-lists@old`:63-99, 130-158).
   - The replacement is Filters → Year / Month, which goes through searchRoadmap's any-overlap rule (`rm`:1076-1081).
   - So a week that crosses a month end shows under both months. The old list put it under its home month only.
9. **gap**: These row details are gone: focus, "{n} overdue", "N weekly plans", "crosses into {month}" (`overview@old`:120, 127; `plan-lists@old`:145-151). "{p} of {m} months planned" is now only on the year's own page.
10. **gap**: The idle hint "Type a word or pick a filter. Only your own plans are searched." is gone, including its privacy sentence (`search@old`:179-180). So are the per-level empty explanations (`plan-lists@old`:24-43).
11. **Fixed after review.** The week filter ("A week containing") now moves the chosen day to its week's first day, so a midweek date finds that week only.
12. **gap** (minor): Clear no longer resets the level (`search@old`:169 → `library`:557-559).
13. **Fixed after review.** `?overdue=1` starts a fresh look again: the kept search and filters are cleared before the overdue status is set.

Plan page (Execution Workspace):

14. **Fixed after review.** A week's expected outcomes are shown in its header, under its focus (`horizon-week-outcomes`). "What it's for" itself is still for months and years only.
15. **gap**: The month path has no overdue count for each week (`plan-view@old`:482-483).
16. **gap**: The year path doesn't show each month's focus or progress bar (`plan-view@old`:382-385).
17. **gap**: "Contains N monthly and M weekly plans" lost the split by level (`plan-view@old`:78-84 → `workspace`:701).
18. **gap**: A week no longer says how many of its activities have no date (`calendar@old`:185-189).
19. **gap** (minor): Priority "Medium" is no longer shown (`item-list@old`:157 → `work`:257). The hint "Open an activity to add detail…" is gone (`item-list@old`:302-306).
20. **gap** (minor): Some controls are one press further away.
    - The status select, Up/Down and the goal link are now inside the item's details (`work`:295-357).
    - The month calendar is behind a toggle (`workspace`:404-411).
    - The subject table is collapsed (`workspace`:495).

Calculations:

21. **Fixed after review.** Every ring now uses `activityShare`, the activities-only rule of `docs/roadmap.md`, so the rings and the ExecutionBar agree.

Addresses:

22. **Fixed after review.** `?tab=toString` and other inherited object names open the Journey, as the old page showed the Overview (only the old-tab table's own keys are read).
23. **gap** (minor): `?new=<anything>` now opens the Studio (`hz`:109). The old page ignored values that weren't a level.

Documentation:

24. **gap** (partly addressed): `docs/roadmap.md` now has a section on the HORIZON page, but its older sections still describe parts of the old page:
    - the tabs, including "Weekly tab → Weeks start on" (67-68);
    - reorder arrows on the row (122);
    - carry destinations, without the current-period option or the whole-carry Undo (116-122);
    - percentages counted from activities only (11-13).

### 6.3 A risk that was checked

- **The question.** Finish review reads the saved review back and compares each stored answer with the typed answer trimmed: `(x ?? "") === y.trim()` (`horizon-review.tsx`). The answers go to `savePlanReview` untrimmed.
- **The answer.** The store saves them through `tidyPlan` (`src/lib/store.ts`), whose `cleanPlan` keeps each review answer through `str()`, which trims (`src/lib/roadmap.ts`). The stored answer is therefore the trimmed one, and the comparison holds. Not a defect.
- **Tests.** None types an answer with surrounding whitespace.

### 6.4 Test gaps

No test body asserts these. Some of the underlying functions are covered by the L tests.

- **My plans**:
  - the row More menu (Open, Edit, Duplicate, Delete, Restore);
  - the archive/restore Undo toasts and the "Plan deleted" toast;
  - paging, the chips, and clicking a result;
  - the Year, Month, Week, Priority, Goal, Subject, Category and Include-archived filters in the UI (L413 covers the function);
  - the duplicate dialog's taken-period message and "Part of";
  - Home/End in menus.
- **Journey**:
  - the clash notice, Coming up, the Not planned yet chips, Recently updated and the glance figures;
  - Still open from earlier and its actions, and See all my plans.
- **Addresses**: My plans' "Weeks start on", `?tab=find` focusing the search, and `?tab=months`.
- **Workspace**:
  - Up/Down, deleting an item and "Bring it back here";
  - the calendar toggle, Dates this month, previous/next plan and "Plan the week after";
  - `?add=1` focus, and Related step.
- **Review**:
  - the failure paths;
  - that the snapshot stays frozen after later edits;
  - the archived read-only review;
  - the beforeunload warning, and answers kept per account.
- **Studio**: no test body I opened asserts that "Bring in" and "Carry" start unticked.
- **Test names that overstate**:
  - R06 says "ticked in either", but it ticks only on the Roadmap (`roadmap.e2e.mjs`:372-373). Short Term Goals has no tick control.
  - The comment in R27 at `roadmap.e2e.mjs`:834 ("The Roadmap link inside goes back, rather than piling up history") is not asserted.
- **Inbound links that no test clicks**: `widgets.tsx`:378, `coach.ts`, `habit-engine.ts`:271, `goal-detail.tsx`, `performance-review/page.tsx`:411, `dashboard-card.tsx` and `registry.ts`:170.
