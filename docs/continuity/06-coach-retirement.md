# Echo Continuity · 06 · Retiring the Study Coach

**Status: a plan. No Study Coach code is removed or changed in PR #123.** The
brief makes the retirement a separate PR that depends on #123, opened only
after the parity below and the owner's approval. The approval hasn't been
given, so that PR doesn't exist yet (BLOCKED).

This document is the audit (what the Study Coach is today), the migration
matrix (where each part is in Echo, and what's missing), the parity evidence,
the exact change for the Dashboard, and the gates.

## What the Study Coach is today (at `9c97bb6`)

- **The page:** `/coach` (`src/app/(product)/(app)/coach/page.tsx`), seven
  views chosen with `?tab=`: Briefing, Suggestions, Analysis, Today's plan,
  Reports, Talk to mentor and History.
- **Its intelligence:** `src/lib/coach.ts` (`buildBriefing`,
  `buildRecommendations`, `visibleRecommendations`, `buildAnalysis`, and the
  functions Echo shares: `carryRecommendation`, `coachWeeks`,
  `goalRecommendation`, `latestDecisions`), and `src/lib/mentor.ts`
  (`recommendDailySchedule`, `suggestRevisionPlan`, `buildWeeklyReport`,
  `buildMonthlyReport`, `mentorReply`, and the profiling behind them:
  streaks, mood and energy averages, mood-weighted grades, risk prediction).
- **Its data:** `state.coach`, with `decisions` (at most 300) and `briefings`
  (at most 60). It is one of `SNAPSHOT_KEYS`, so it syncs and is in every
  backup. Echo writes to the same log: Not now, accepting a recommendation,
  and the welcome back's skip and recovery plan.
- **Its feature key:** `coach` (`src/lib/features.ts`). Every account has it
  (`everyoneProvider`), and there is no Admin Center switch for it. Echo's
  context reads it as `features.coach`.
- **On the Dashboard:** `use-home-model.ts` builds the Study Coach's
  recommendations (`buildRecommendations`, `visibleRecommendations`) and
  `next-step.ts` ranks them with Home's own steps, once the account is
  established.

## The migration matrix

### The seven views

| Study Coach view | What it shows | Built by | In Echo now | Parity |
|---|---|---|---|---|
| Briefing | Today's priorities and where things stand | `buildBriefing` | the home (the last day recorded, one recommendation); See my progress (today so far, what remains, the three figures, the goals) | **Partial.** The Coach counts every queue item as due and counts Mastered topics as progress; Echo counts topics still in the syllabus and completions (A01, A04). Echo's figures are the ones to keep. |
| Suggestions | What to do next, with the records behind it | `buildRecommendations`, `visibleRecommendations` | the recommendation and "2 more suggestions", Why this?, Not now (the same decision log) | **Partial:** the rules below |
| Analysis | Your preparation, area by area, with evidence | `buildAnalysis` | See my progress, the Learning Map, the answers | **Partial:** the syllabus, revision, study time and goals are covered; the dependent PR lists any other area `buildAnalysis` covers |
| Today's plan | Today's recommended schedule and a 7-day revision plan | `recommendDailySchedule`, `suggestRevisionPlan` | Plan my study (today, this week, a goal, a revision day) | **Covered, differently:** Echo plans in the time the student gives and never assumes it |
| Reports | Weekly and monthly retrospectives | `buildWeeklyReport`, `buildMonthlyReport` | answers about a week ("How much have I studied this week?"), See my progress; the Reviews pages keep the student's own reflections | **Gap:** Echo has no weekly or monthly report |
| Talk to mentor | A reply worked out on the device from the records | `mentorReply` | the composer: questions answered from the records | **Partial:** Echo doesn't reply to feelings ("I'm feeling burnt out.") or say whether the student is on pace for the exam |
| History | Past briefings and what you decided | `HistoryPanel` on `state.coach` | Echo's History lists saves; decisions show only as "N suggestions you set aside" | **Gap:** no list of past decisions or briefings |

### The Suggestions rules (`coach.ts`)

| Rule | In Echo now | Proposed |
|---|---|---|
| `revision:` (revision overdue) | priority class 1, from `revisionWorkload` | covered |
| `carry:` (planned work not finished) | class 2, through the shared `carryRecommendation` | covered |
| `goal:` (a goal behind) | class 3, through the shared `goalRecommendation` | covered |
| `journal:` (a gap in the journal) | the welcome back after three whole days with nothing recorded | covered for gaps of three days or more |
| `neglected:` (a subject not studied lately) | no rule; the Learning Map shows each subject's last day, and class 4 continues what was being learnt | **owner decides:** add as class 4, or drop |
| `pace:` (hours against the daily target) | no rule; the daily target is said in "How much have I studied today?" | **owner decides** |
| `habit:` (a habit not done) | no rule; habit questions are answered | **owner decides** |
| `sleep:` (sleep) | not in Echo's priorities: health readings need Echo's health permission | **owner decides:** behind the permission, or drop |
| `mocks:` (mock tests) | not in Echo's priorities; mocks are answered when asked about | **owner decides** |

### What doesn't move to Echo

The profiling in `mentor.ts` (streaks, mood and energy averages, mood-weighted
grades, risk prediction) stays out of Echo. Echo's reasons come from the
records and never judge the student, and mood and energy are the journal's
sensitive fields. If any of it should live on, the owner decides where.

## Parity evidence

`tests/lucid.test.ts`, on identical fixtures (§30 of the brief):

- **D01:** today's hours and every goal's figures agree. The one difference in
  "due" is an item whose topic was removed from the syllabus: the Dashboard
  counts it, and Echo doesn't.
- **D02:** both lead with the overdue revision, under different ids
  (`revision-due`, `revision:overdue`, and Echo's own).
- **D03:** a new account: both start with recording, and neither claims a
  history.

The Dashboard also differs by design in ways the fixtures don't reach: the
Coach-only rules above, carried work against today's work, a goal due today
(Echo puts it in its first class, with the other explicit deadlines; the
Dashboard ranks it 72 or 58), the night rule, stage gating, the health
permission, and put-offs kept on the device
(`home-memory.ts`, key `upsc-chronicle-home`) where Echo's decisions sync.

## The Dashboard change (in the dependent PR)

1. `src/components/dashboard/genesis/use-home-model.ts`: build the Continuity
   context (`buildContext` with the Dashboard's records, account, day and
   features, and the health permission off) and pass
   `prioritize(ctx).ranked` to `nextSteps` as `preparation`.
2. `src/lib/genesis/next-step.ts`: `NextStepFacts` gains an optional
   `preparation`. When it is given, each recommendation becomes a step,
   ranked by class (1 → 86, 2 → 80, 3 → 72, 4 → 60), with the id
   `echo:<id>` and the recommendation's first action. Home's own Coach,
   revision, plan-today and week steps are then skipped, because
   `preparation` covers them; its other steps (the first entry, habits,
   sleep, the weekly review) stay. Without `preparation` nothing changes, so
   the genesis unit tests hold.
3. `genesis-next-step.tsx`: Not now and accepting check `stillCurrent`
   against `prioritize` before recording a decision, as Echo does.
4. Put-offs of these steps become Echo's synced decisions.
5. D01–D03 become agreement tests: the same first step, and the same counts,
   on identical fixtures.

## Places that link to the Study Coach

Found at `9c97bb6`. The dependent PR searches again (`grep -rn "/coach" src`):

- Navigation and the Dashboard: `lib/nav.ts`, `genesis-explore.tsx`,
  `genesis-growth.tsx`, `genesis-next-step.tsx` ("All suggestions in Study
  Coach").
- Walkthroughs: `walkthroughs/registry.ts`, `definitions.ts`, `contracts.ts`,
  `outcomes.ts`.
- The demo's guide and popups: `demo/guide.ts`, `popups/actions.ts`.
- Marketing and SEO: `content/home.ts`, the features page, the UPSC study
  planner page, the trust and privacy-policy pages, `seo/pages.ts`,
  `shots.ts`.
- Other: `analytics-isolation.ts` and the trust-review lists.
- Tests: `continuity.e2e` (Not now's decision in the Coach's History), and
  any test of `/coach`.

## The dependent PR, step by step

1. After #123 merges, branch from `main` (for example
   `feat/retire-study-coach`).
2. Make the Dashboard change above.
3. Redirect `/coach` (any `?tab=`) to the owner's chosen page, and remove the
   navigation entry and the links above.
4. Keep `state.coach`, its decisions and its briefings: stop writing
   briefings, never delete either. Keep the shared `coach.ts` functions.
   Remove `mentor.ts` and the Coach's views only once nothing imports them.
5. Keep the `coach` feature key until nothing reads it.
6. Update the walkthroughs, the demo guide, marketing copy, SEO pages,
   analytics isolation and the trust lists.
7. Run the unit tests and the genesis, continuity, one-echo, horizon and home
   suites; D01–D03 must show agreement.

## Gates

- The owner approves the retirement and decides the open questions below.
- PR #123 is merged.
- The parity tests pass as agreement tests.
- The browser suites above pass.
- Marketing and privacy copy are reviewed, since they describe the Study
  Coach.

Rollback: revert the dependent PR. No data is removed, so nothing else needs
undoing.

## Decisions needed from the owner

1. Retire `/coach`: yes or no.
2. Where `/coach` should redirect.
3. The neglected-subject, pace, habit, sleep and mock rules: add each to
   Echo's priorities, or drop it.
4. Weekly and monthly reports: add a report to Echo, or drop them (the
   Reviews pages stay).
5. Past decisions ("What you decided"): show them in Echo's History, or drop
   the list.
6. Talk to mentor's replies to feelings and exam pace: drop (Echo answers
   from the records only), or keep somewhere.
