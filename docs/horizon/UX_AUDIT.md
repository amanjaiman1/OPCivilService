# Project HORIZON: UX audit of the Roadmap (before the regeneration)

Baseline: `main` at `a94ed0a`. HORIZON has replaced most of the old Roadmap, so every code reference below is to that commit (`git show a94ed0a:<path>`). File names without a directory are in `src/components/roadmap/`; `page.tsx` is `src/app/(product)/(app)/roadmap/page.tsx`, `modal.tsx` is `src/components/ui/modal.tsx` and `roadmap.ts` is `src/lib/roadmap.ts`.
Evidence: [`evidence/before/`](evidence/before/), 44 screenshots and `metrics.json`, made by [`scripts/horizon/baseline.mjs`](../../scripts/horizon/baseline.mjs) against a build of that tree at 1440×900 and 390×844. It used a new synthetic account (empty, then a week and a year made through the old form) and the interactive demo's month and week. In the captures, today is Thursday 3 Dec 2026. Metric names below are the keys in `metrics.json`.
This is an expert review of those captures and of the code. I did not re-run the capture, and no students were observed using the page.

## What the old page was

The Roadmap held a student's own plans for a year, a month and a week. It started empty, and every plan in it was one the student made (`page.tsx` 37-40). Everything lived on `/roadmap`.

| Part | What it was | Code |
| --- | --- | --- |
| Header and tabs | "Roadmap", "How to fill" and "Create a plan", above five tabs: Overview (the default), Yearly, Monthly, Weekly and Find. | `page.tsx` 20-26, 52, 114 |
| Overview | An empty account saw an intro and three "Level" cards. Otherwise: "Now" (this year, month and week), four stat tiles, "Milestones ahead", "Not planned yet" and "Recently updated". | `overview.tsx` `RoadmapIntro`, `RoadmapOverview` |
| Yearly, Monthly, Weekly | Cards for one level, 12 at a time, with "Show archived" and "New … plan". | `plan-lists.tsx` `PlanList` |
| Find | A search field and ten filters over plans, activities and milestones. | `search.tsx` `RoadmapSearch` |
| Plan view | `?plan=` swapped the header and tabs for a breadcrumb and Edit, Duplicate, Archive and Delete. A column of cards followed (Objectives, What it's for, the period's months, weeks or days, Activities, Milestones, Planned and recorded, the review), beside Progress, Goals and "Where it sits". | `plan-view.tsx` `PlanView` |
| Create and edit dialog | One form for every level: a level picker (header button only), When, Part of, Title, Focus, Objectives, Milestones (new weeks only), Expected outcomes, Link goals, Notes and Starting points. | `plan-form.tsx` `PlanForm` |
| Activities | Added one line at a time in a quick-add field on the plan. Each opened into its own dialog: title, description, priority, status, target date, subject, category, goal, journal days and notes. | `item-list.tsx` 270-300; `item-form.tsx` 184-475 |
| Review | The last card of each plan's main column: six "Live period activity" tiles, three optional questions and "Save review". | `plan-review.tsx` `PlanReviewBlock` |
| Carry forward | A dialog that copied unfinished items into the next period's plan, made that plan if it was missing, and marked the originals as carried. | `item-list.tsx` `CarryDialog` |

## Problems found

### First visit

| What the baseline showed | Evidence |
| --- | --- |
| Four buttons created a plan, and two of them were filled: "Create a plan" in the header and "Create a weekly plan" on the third card. With "How to fill" and the five tabs, they were all 10 controls on the page. | `01-empty-desktop.jpg`; `empty-desktop`: 10 controls; `overview.tsx` 42, 47, 52 |
| The page opened with a lesson on levels: cards tagged "Level 1", "Level 2" and "Level 3", and a paragraph ending "a week can sit inside a month, and a month inside a year, but none of them has to." One week was enough to start. | `01-empty-desktop.jpg`; `overview.tsx` `RoadmapIntro` 57-95 |
| On a phone the first screen held the header, the six-line intro and the yearly card. The weekly card, the one with the filled button, was below it. | `01-empty-phone.jpg`; `empty-phone`: 1.6 screens |
| With one week planned, the overview led with gaps: "2026 has no plan." (the year made earlier was archived), "December 2026 has no plan." and five "Not planned yet" chips, under the hint "Leaving a period unplanned is fine." On a phone the one real plan started about 635 px down. | `11-overview-own-desktop.jpg`, `11-overview-own-phone.jpg`; `overview.tsx` `NowCard` 164, 306 |

### Creating a plan

| What the baseline showed | Evidence |
| --- | --- |
| The dialog said "Only the period is needed. Everything else can wait." It then held 16 controls in a panel up to 92% of the screen tall that scrolled inside. On a phone, Title was below the sheet's first view. | `02-create-dialog-desktop.jpg`, `02-create-dialog-phone.jpg`; `create-dialog`: 16 dialog controls; `plan-form.tsx` 255; `modal.tsx` 207 |
| Focus started in the date field, which read "11/30/2026" beside "Runs 30 Nov – 6 Dec 2026", so the title took a click. Enter did not save either: the dialog had no form element. | `02-create-dialog-desktop.jpg`; `modal.tsx` 121-130; `plan-form.tsx` 398, 267 (no `<form>` or `onSubmit`) |
| Planner words came before the plan: "Part of", "On its own", "Starting points" and "Bring in the N plans you already have for this {level}". That box was ticked by default and moved existing plans under the new one. | `02-create-dialog-desktop.jpg`; `plan-form.tsx` 118, 218, 440, 597, 602 |
| A week could not get its activities here. Its level card said "What you'll actually do this week, activity by activity", yet the form offered "Add a milestone" and ended with "Add activities and milestones on the plan once it's created." | `02-create-dialog-desktop.jpg`, `03-create-dialog-filled-desktop.jpg`; `plan-form.tsx` 561, 640 |
| "Objectives" changed meaning with the level. On a week they became tickable items, so a new week showed "Objectives · 0 of 1 complete" directly above "No focus or objectives yet." | `04-week-created-desktop.jpg`; `plan-view.tsx` 289, 337 |

### Working a plan

| What the baseline showed | Evidence |
| --- | --- |
| Plan pages were long and dense. The demo week had 80 controls over 4.1 screens on a computer, and the demo month 51 over 3.9. | `15-month-view-full-desktop.jpg`, `16-week-view-full-desktop.jpg`; `week-view-desktop`, `month-view-desktop` |
| A week's activities were not on the first screen. Objectives, "What it's for" and "Day by day" came first, so the Activities heading sat about 930 px down a new week. | `04-week-created-desktop.jpg`, `04-week-created-full-desktop.jpg`, `16-week-view-desktop.jpg`; `plan-view.tsx` 289-532 |
| Each activity row had six controls on a computer: tick, title, status select, up, down and edit. The tick and the select set the same status, and the title and the pencil opened the same dialog. | `16-week-view-full-desktop.jpg`; `item-list.tsx` 125-260 |
| The numbers disagreed. A week whose one activity was done read "1 of 1 · 100%" while its objective and milestone were open. The demo month read "Activities · 0 of 0 done" beside "3 of 6 · 50%" in Progress, and its overview card said "0/1 objectives" while the month listed three. | `05-activity-ticked-desktop.jpg`, `15-month-view-full-desktop.jpg`, `12-overview-demo-desktop.jpg` |
| The same action had two buttons with two labels on one page: "Carry unfinished forward" and "Carry unfinished work forward"; "Plan the week after" and "Plan next week". Edit sat in the header and again on "What it's for". | `04-week-created-full-desktop.jpg`; `plan-view.tsx` 248, 299, 532, 760; `plan-review.tsx` 116, 170 |
| Archive acted at once with no confirmation, while Delete asked first. A plan inside another plan had no Archive button, and nothing said why: the demo week showed only Edit, Duplicate and Delete. | `15-month-view-desktop.jpg`, `16-week-view-desktop.jpg`; `plan-view.tsx` `PlanView` 254-257; `plan-dialogs.tsx` 83 |
| One activity opened into a dialog of 15 controls, though only its title was required. | `06-activity-form-desktop.jpg`; `activity-form-desktop`: 15 dialog controls; `roadmap.ts` 519 |

### Finding plans

| What the baseline showed | Evidence |
| --- | --- |
| Find showed ten filters at all times. On a computer 12 controls sat above three results. On a phone the filters filled a 2 × 5 grid and the first result started behind the floating dock. | `10-find-desktop.jpg`, `10-find-phone.jpg`; `find-desktop`: 22 controls; `search.tsx` 90-158 |
| "Any subject" and "Any category" were greyed out with no reason, and the week filter was a bare "mm/dd/yyyy" field with no visible label. | `10-find-desktop.jpg`; `search.tsx` 113, 139, 147 |
| Choosing a status, priority, subject or category filter removed every plan from the results. | `roadmap.ts` `searchRoadmap` 1065, 1083 |
| Find was a tab of its own, and its field was not focused on arrival. The top bar's search was labelled for pages ("Search pages: journal, mocks, sleep…"). | `search.tsx` 88; `src/components/layout/command-palette.tsx` 149 |

### Reviewing and carrying forward

| What the baseline showed | Evidence |
| --- | --- |
| The review was the last card of a plan. "Save review" sat about 2.3 screens down a new week and 3.7 screens down the demo week. Years had no next step after it, while weeks and months ended with "Plan next week" or "Plan next month". | `04-week-created-full-desktop.jpg`, `16-week-view-full-desktop.jpg`, `08-year-view-full-desktop.jpg`; `plan-view.tsx` 615; `plan-review.tsx` 163 |
| Before its three questions, the review repeated the plan in six tiles ("Objectives completed · 0", "Still open · 2" and so on). On a phone they stacked one per row. | `07-review-desktop.jpg`, `07-review-phone.jpg`; `plan-review.tsx` 112 |
| Carry forward always went to the next period, and the student could not pick another week. If that week had no plan, a blank one was made: "7 – 13 Dec 2026 isn't planned yet. A blank weekly plan will be created for it under December 2026." | `17-carry-desktop.jpg`; `item-list.tsx` `CarryDialog` 341-358; `roadmap.ts` `nextPlanOf` 625-632 |
| The carry button sat on the Activities card and stayed when every activity was done, because an open objective also counted as unfinished. The dialog then listed the objective among the activities. | `05-activity-ticked-desktop.jpg`, `17-carry-desktop.jpg`; `plan-view.tsx` 192; `roadmap.ts` `carryable` 613 |

### Phone

| What the baseline showed | Evidence |
| --- | --- |
| The plan page had two columns only on wide screens. On a phone, Progress came after the whole left column, review included, about 3.8 screens down a new week. | `04-week-created-full-phone.jpg`; `plan-view.tsx` 285 |
| The demo month and week were each 6.8 screens long. | `15-month-view-full-phone.jpg`, `16-week-view-full-phone.jpg`; `month-view-phone`, `week-view-phone` |
| Rows lost the status select, so "In progress" and "Deferred" needed the Activity dialog. Those six selects are the gap between 80 and 74 controls in the demo week. | `item-list.tsx` 221 (`hidden … sm:block`); `week-view-desktop`, `week-view-phone` |
| The header buttons wrapped and left Delete alone on a second row. Row icons were small and packed: the move arrows were 28 × 32 px and edit 32 × 32 px. | `04-week-created-phone.jpg`, `08-year-view-phone.jpg`, `15-month-view-phone.jpg`; `item-list.tsx` 238, 247, 257 |

### Consistency and visual

| What the baseline showed | Evidence |
| --- | --- |
| Ten different labels started a plan: "Create a plan", "Create a weekly plan", "New weekly plan", "Plan the year", "Plan this week", "Plan the week after", "Plan next week", "Plan Jan", "Add the 12 unplanned months" and chips like "+ 7 Dec – 13 Dec". | `01-empty-desktop.jpg`, `04-week-created-full-desktop.jpg`, `08-year-view-desktop.jpg`, `11-overview-own-desktop.jpg`, `13-weeks-list-desktop.jpg`, `15-month-view-full-desktop.jpg` |
| Section counts used three verbs: "Objectives · 0 of 1 complete", "Activities · 1 of 1 done", "Milestones · 0 of 1 reached". | `05-activity-ticked-desktop.jpg`, `05-activity-ticked-phone.jpg`; `plan-view.tsx` 289, 526, 544 |
| Two filled buttons competed on the list tabs: the header's "Create a plan" and the tab's "New yearly plan" or "New weekly plan". | `09-years-archived-desktop.jpg`, `13-weeks-list-desktop.jpg`; `page.tsx` 114; `plan-lists.tsx` 105 |
| An archived year still wore a filled "Now" badge beside a beige "Archived". | `09-years-archived-desktop.jpg`; `overview.tsx` `PlanCard` 116-117 |
| Date fields showed the browser's "11/30/2026" or "mm/dd/yyyy" while the text beside them said "30 Nov – 6 Dec 2026". | `02-create-dialog-desktop.jpg`, `06-activity-form-desktop.jpg`, `10-find-desktop.jpg` |
| Much of the text was small. Helper lines, stat labels and card footers were set at 0.72 to 0.78rem (about 11.5 to 12.5 px). The old roadmap components use `text-xs` or a size from 0.60 to 0.78rem 108 times. | `overview.tsx` 243, 279; `plan-form.tsx` 640; `item-list.tsx` 221 |

## Metrics

From `metrics.json`, written by `measure()` in `baseline.mjs` (line 27). Controls are the visible buttons, links, fields, selects, radios and checkboxes in `main`, counted over the whole page, including what is below the first screen. With a dialog open, its own controls are counted apart and the page under it keeps its count. Screens are `main`'s scroll height divided by the viewport height (900 px on a computer, 844 px on a phone). Shots 03, 05, 07, 09, 11, 13, 14 and 17 were not measured.

| View | Shot | Controls, desktop | Controls, phone | Screens, desktop | Screens, phone |
| --- | --- | --- | --- | --- | --- |
| Empty account | 01 | 10 | 10 | 0.9 (802 px) | 1.6 (1,352 px) |
| Create dialog open | 02 | 10, plus 16 in the dialog | 10, plus 16 | 0.9 | 1.6 |
| New week, just saved | 04 | 35 | 35 | 2.4 (2,162 px) | 4.6 (3,900 px) |
| Activity dialog open | 06 | 41, plus 15 in the dialog | 40, plus 15 | 2.6 (2,303 px) | 4.8 (4,055 px) |
| New year | 08 | 28 | 28 | 1.8 (1,615 px) | 3.9 (3,299 px) |
| Find, one query | 10 | 22 | 22 | 1.0 (891 px) | 1.3 (1,102 px) |
| Demo overview | 12 | 22 | 22 | 1.3 (1,131 px) | 2.2 (1,876 px) |
| Demo month | 15 | 51 | 51 | 3.9 (3,554 px) | 6.8 (5,741 px) |
| Demo week | 16 | 80 | 74 | 4.1 (3,685 px) | 6.8 (5,724 px) |

## Press counts in the old UI

> Count each click/tap and each non-typing key press (Enter, Escape, Tab) that is needed. Typing text into a field costs 0 presses, but a click to focus a field counts unless the field is autofocused (check autoFocus in the code). Start on /roadmap already loaded and signed in unless the task says otherwise. Use the shortest path a new user would find from what is visible on screen (no deep links, no keyboard shortcuts unless the UI shows them). Dialog confirmations count.

Scrolling is neither a click nor a key press, so it costs nothing here. Only one old field had `autoFocus`: the title of a new activity in its dialog (`item-form.tsx` 184). Other dialogs focused their first text field (`modal.tsx` 121-130), which was the date in a new week and the title in a new year. No field on the page itself was autofocused.

| Task | Presses | Path | Code |
| --- | --- | --- | --- |
| T1 Empty account: a saved plan for this week with a title and one activity | 5 | Create a weekly plan → click Title (focus starts in the date field) → type → Create plan → (the plan opens) click "Add an activity…" → type → Add | `overview.tsx` 52; `plan-form.tsx` 398, 483, 267; `item-list.tsx` 280, 295 |
| T2 Mark one of this week's activities complete | 2 | This week's card under "Now" → the activity's tick | `overview.tsx` 218; `item-list.tsx` 130 |
| T3 Open this week's plan | 1 | This week's card under "Now" | `overview.tsx` 218 |
| T4 Find a plan by part of its name and open it | 3 | Find → click the search field → type (results update as you type) → click the plan under "Plans" | `page.tsx` 25; `search.tsx` 88, 191 |
| T5 In this week's plan, write one review answer and save it | 2 | (scroll to "Weekly review") click "What went well?" → type → Save review | `plan-review.tsx` 136, 153 |
| T6 In last week's plan, carry unfinished work into a following week | 2 | Carry unfinished forward → Carry N forward (every item starts ticked; the target is always the next week) | `plan-view.tsx` 532; `item-list.tsx` 333-358 |
| T7 Empty account: this year's plan with one objective, and its month plans | 5 | Create a yearly plan → Add an objective → click "Objective 1" → type → tick "Also create an empty monthly plan for each of its 12 unplanned months" → Create plan | `overview.tsx` 42; `plan-form.tsx` 538, 612, 267 |
| T8 Archive a plan from the list of plans | 3 | Yearly, Monthly or Weekly → the plan's card → Archive | `page.tsx` 22-24; `plan-view.tsx` 254-257 |

- T1 needed two places because the dialog could not hold activities (`plan-form.tsx` 640). Enter in the quick-add field also added the activity, for the same one press (`item-list.tsx` 270-272).
- T6: the old UI could not carry into any week but the next (`roadmap.ts` 625-632). The dialog then stayed open on a result screen; closing it would be a third press.
- T7: instead of the box, "Add the 12 unplanned months" on the new year cost the same press (`plan-view.tsx` 358). Either way all twelve months were made, including the eleven already past on 3 Dec (`08-year-view-desktop.jpg`). From the header's "Create a plan" it took 6, because the level picker started on "A week".
- T8 could not be done from the list itself: each card was one button that opened the plan, with no menu (`09-years-archived-desktop.jpg`; `overview.tsx` `PlanCard` 98). Archive asked for no confirmation. A plan inside another plan had no Archive button, so it needed "take it out" under "Where it sits" first (4 presses; `plan-view.tsx` 741).
- `baseline.mjs` reaches several views by deep link (`?tab=years`, `?tab=find`, `?plan=mo-sample`, `?plan=wk-sample`; lines 120, 126, 158, 164), and Playwright's `fill()` focuses fields by itself. These counts use neither.

## What HORIZON set out to fix

- First visit → Journey (home): one way to start, with the current plan shown first.
- Creating a plan → Planning Studio: a plan, its title and its activities made in one place, with only the period required and no planner words up front.
- Working a plan → Execution Workspace: the period's activities first, one control per job, and numbers that agree.
- Finding plans → My plans (library): every plan in one place, found by name, with filters out of the way until needed.
- Reviewing and carrying forward → Review: the review as a step of its own, and carried work going where the student chooses.
- Phone → all five views: the main action and its content within the first screens at 390 px.
- Consistency and visual → all five views: one word per idea, one filled button per screen and one date format.
