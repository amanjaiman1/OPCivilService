# Project NEXUS · 13 · Final implementation report

Branch `feat/project-nexus`, from `main` at `7948cef`. Nothing was merged into
`main`; merging is the owner's decision.

## In short

Short Term Goals now read My Health and the revision history. A running goal
moves when a run is recorded, whether through Echo or My Health's own form,
and a correction or deletion moves it back. Goals are grouped by category.
Echo now:

- opens on a home that greets the student from their records;
- answers questions about progress without writing anything;
- reads follow-ups against what was just said;
- adds a new topic as it is completed;
- asks how an early revision counts;
- never records an intention as a done activity;
- shows, before and after each save, every goal and habit the save moves.

"Ask Echo" sits on five pages. All of it is deterministic, runs in the
browser on the account's own records, and needs no migration, setting or
service.

## The documents

| # | Document | What it holds |
|---|---|---|
| 00 | [Audit](00-AUDIT.md) | What was wrong on `main`, with probe output from both builds |
| 01 | [Architecture](01-ARCHITECTURE.md) | The design rules, a diagram, the parts, and an operation-to-component table |
| 02 | [Feature parity](02-FEATURE-PARITY-MATRIX.md) | Each activity: recorded, told to Echo, asked, measured by goals and habits; the gaps |
| 03 | [Relationships](03-RELATIONSHIP-MATRIX.md) | What reads what, how a correction travels, and what is deliberately not connected |
| 04 | [Activity registry](04-ACTIVITY-REGISTRY.md) | The 19 activities, rendered from the source |
| 05 | [Echo's intelligence](05-ECHO-INTELLIGENCE.md) | The capability families, questions, intentions, follow-ups, memory, suggestions, Discover |
| 06 | [Learning lifecycle](06-LEARNING-LIFECYCLE.md) | Completing, revising and counting topics |
| 07 | [Experience design](07-UX-DESIGN.md) | The three concepts, why Studio was chosen, the home, entry points, accessibility, themes and widths |
| 08 | [Security and privacy](08-SECURITY-PRIVACY.md) | New read surfaces and their limits; health and diary; follow-up memory; the bridge |
| 09 | [Data Guardian](09-DATA-GUARDIAN-COMPATIBILITY.md) | No format change; restores in both directions |
| 10 | [Test results](10-TEST-RESULTS.md) | Every suite run, its result, and what failed and why |
| 11 | [Performance](11-PERFORMANCE-REPORT.md) | Timings, the pipeline before and after, page JavaScript before and after |
| 12 | [Deployment](12-DEPLOYMENT-GUIDE.md) | What reaches whom, checks, a Preview walkthrough, rollback |

Pictures: 45 in [evidence/](evidence/), taken by `tests/e2e/nexus.e2e.mjs`,
plus 8 before-and-after pictures in
[evidence/before-after/](evidence/before-after/).

## Delivered, phase by phase

| Phase | Status | Notes |
|---|---|---|
| 00 · Audit | Done | [00-AUDIT.md](00-AUDIT.md) |
| 01 · Universal activity measurement, and Health in goals | Done | 11 new goal metrics; one reading rule for goals and habits; the revision metric reads pass history; one category rule; grouped goals; routines with a period become measured goals in the Goal Studio |
| 02 · Learning lifecycle | Done | New topics added as they're completed; early revision choices; failed recall; joining the queue from a pass |
| 03 · Relationship engine | **Partly** | Done: one record read by every goal and habit; the activity registry, held to the engines by tests; offers to connect a hand-kept goal or re-file one. **Not built:** completing a Roadmap activity from a topic (an activity can't name a topic), and suggesting a revision from a recurring mistake |
| 04 · Echo's capability families and questions | Done | Answers for study, topics, revision, goals, mocks and health; an honest reply when a question can't be answered |
| 05 · The workspace and entry points | Done | The home (concept B · Studio), the answer card, connected preview and outcome, Ask Echo on five pages. Focus has prepared sessions instead of a button, because Echo can't open over Focus |
| 06 · Follow-ups and learning memory | Done, with one gap | Five of the brief's six follow-ups work; "Yes, that chapter" isn't read as words (the offered choice is pressed instead) |
| 07 · Verification and documents | Done | This set of documents; what couldn't be run is listed in [10-TEST-RESULTS.md](10-TEST-RESULTS.md#not-run) |

## The brief's required journeys

| Journey | Verified by |
|---|---|
| Running goal of 30 km: "I ran 4 km" → 4/30, "another 2 km" → 6/30, "Actually, I ran only 3 km today" → 3/30, the day deleted → 0 | `tests/nexus-health.test.ts`, through Echo's real pipeline and the real store, with those exact figures. In the browser on the demo's sample account (which already has 5.4 km today): +4, +2, the day set to 3, then cleared, each previewed and verified |
| The same through My Health's own entry | `tests/nexus-health.test.ts` (the form's store action); in the browser, the form clears the day and the goal card loses exactly that day |
| A hand-kept goal offered a connection, with both figures, never overwritten | `tests/nexus-goals.test.ts`. **Not driven in the browser.** |
| Category grouping on Short Term Goals | unit tests and the browser |
| A new topic and its completion in one operation, without duplicates | `tests/nexus-learning.test.ts` |
| Revision: early, failed recall, off the queue, pass history | `tests/nexus-learning.test.ts`, `tests/nexus-goals.test.ts` |
| Follow-ups | `tests/nexus-awareness.test.ts`; "Add another two kilometres" also in the browser |
| Learning memory ("Yesterday you completed …") | `tests/nexus-awareness.test.ts` |
| The workspace: greeting, orb, composer, suggestions, Discover, clarification, connected review, verified outcome | the browser |
| Entry points across the app | The browser opens Echo from Goals. The four other buttons use the same component and bridge, but **weren't each pressed in the browser.** |
| Read-only questions | unit tests ("answering never changes the records") and the browser |
| Themes and widths | the browser: see [07-UX-DESIGN.md](07-UX-DESIGN.md#themes-and-widths-as-checked-in-a-browser) |

## Results

- **Unit tests:** 1439 passed, 0 failed (1393 on `main`; 46 new).
- **Type-check, lint, class guard:** clean.
- **Echo benchmark:** 100% on both corpora; latency unchanged within noise.
- **New browser suite:** 14 of 14.
- **Existing browser suites:** Echo (25 of 25, and 27 of 27 with pictures),
  Project ONE 17, Home 20, Dock 24, Focus 15, Discover 28, Intent 18, all in
  full. Goals, Habits and Roadmap each have one check that fails on a
  Saturday on `main` too; with it loosened they passed in full (34, 35 and
  37). Roadmap had one intermittent failure that didn't recur.
- **Continuous integration on the pull request:** type-check, lint, unit
  tests, database checks and the SEO audits passed, and the Vercel Preview
  deployed.

Details: [10-TEST-RESULTS.md](10-TEST-RESULTS.md).

## Commits

| Commit | What |
|---|---|
| `941483f` | Goals read My Health and the revision history; Echo sets up the goal the Studio would |
| `32916df` | A new topic added as it is completed; early revision choices |
| `ed57220` | Answers, memory, suggestions, Discover's catalogue, follow-ups |
| `2ede761` | Follow-ups moved inside Echo's own library, as the isolation rule requires |
| `ca9a088` | The home, answers, connected progress, entry points, the concepts page, the browser suite |
| `6c5d7e7` | Echo's existing flows kept working on the new home |
| `7e2f6f4` | Discover says habits Echo creates are ticked off by hand |
| `7cbaf00` | Early-revision choices read as dates; the registry claims only what's built |
| (last) | These documents and pictures |

## Changed files

83 files outside `docs/nexus`, +6852 −151 lines, against `main`.

**New:**

- `src/lib/nexus/` (5 files): `readings.ts`, `activity-registry.ts`,
  `goal-connection.ts`, `awareness.ts`, `suggestions.ts`
- `src/lib/echo/conversation/followup.ts`, `src/lib/echo-launch.ts`,
  `src/lib/focus/preset.ts`
- `src/components/echo/`: `echo-home.tsx`, `echo-answer.tsx`,
  `echo-actions.tsx`, `connected-progress.tsx`
- `src/components/nexus/`: `ask-echo.tsx`, `signature-orb.tsx`,
  `nexus.module.css`
- `src/components/goals/nexus-goal-offers.tsx`
- `src/app/nexus-concepts/` (3 files)
- `scripts/perf/nexus-bench.ts`
- `tests/nexus-{health,goals,learning,awareness,discover}.test.ts`,
  `tests/e2e/nexus.e2e.mjs`

**Changed:**

- **Engines:** `src/lib/goals.ts`, `habit-engine.ts`, `types.ts`,
  `ascend.ts`, `intent/{capabilities,goal-adapter,impact,recognize}.ts`
- **Echo's pipeline:** `src/lib/echo/{language/capture,language/lexicon,language/segment,agents/intent-agent,agents/entity-agent,agents/mapping-agent,agents/reconciliation-agent,actions/apply,modules/planning,modules/syllabus,orchestrator/coordination,confirmation/index,registry/fields,registry/types,registry/coverage,types}.ts`
- **Echo's workspace:** `src/components/echo/{controller,presentation}.ts`,
  `echo-{provider,runtime,tell,review,outcome,workspace}.tsx`
- **Pages:** revision, subjects and wellbeing pages; `goals/ascend-{app,library,overview,workspace}.tsx`,
  `goal-studio-fields.tsx`, `ascend.module.css`; `roadmap/{horizon-journey,shared}.tsx`;
  `focus/focus-setup.tsx`; `capture/{echo-hero,goals-tab}.tsx`;
  `dashboard/widgets.tsx`, `dashboard/genesis/use-home-model.ts`
- **Walkthroughs:** `src/lib/walkthroughs/{contracts,definitions,schema}.ts`
  (Your day's new Echo copy)
- **Docs:** `docs/connected-ecosystem.md`,
  `docs/intent/TRACKING_CAPABILITIES.md`, `docs/echo/FIELD_COVERAGE_MATRIX.md`
  (regenerated)
- **Tests and scripts:** `tests/flow-echo.test.ts`,
  `tests/e2e/project-one.e2e.mjs`, `package.json` (`test:e2e:nexus`)

## Migration requirements

None. No database migration, no stored-data migration (store version stays
20), no new environment variable, secret, service or dependency. The optional
`NEXT_PUBLIC_NEXUS_CONCEPTS=1` shows the concepts page in a review build.

## Known limitations

- **Habits Echo creates are ticked off by hand**, including through "Create a
  habit for that goal". Echo can't choose the record a habit reads.
- **Roadmap and topics:** a planned activity can't name a topic, so finishing
  a topic completes no activity. A recurring mistake doesn't suggest a
  revision.
- **Pages read** can't be measured over a period. A book keeps only its
  current page, so no pages-read goal is offered.
- **Revision time:** spoken minutes are saved as study time on the subject,
  not as the session's minutes, and no goal measures revision time.
- **Follow-ups:** "Yes, that chapter" isn't read as words. Within one
  sentence, "…and add it to my revision queue" doesn't resolve "it".
- **Aims in Hindi and Hinglish:** the intention rules are English.
  "Mujhe is hafte 30 km daudna hai" records nothing. "Is hafte 30 ghante
  padhai karni hai" is read as study time to record, which can't be saved
  until a subject is given and the student confirms; it isn't offered as a
  goal.
- **Speech is English only;** Hindi and Hinglish are typed.
- **Weeks:** answers follow the profile's week start, while weekly goals run
  Monday to Sunday, as before NEXUS.
- **Questions not answered:** deep work, mistakes, current affairs, books and
  the diary.
- **Focus:** there is no "Ask Echo" button on Focus. Echo can't open over
  Focus, so Echo prepares sessions instead.
- **The orb** on the home shows idle, understanding and unavailable. Its other
  states belong to screens that have their own indicators.

## Blockers

None for review or merging. Not verifiable in this environment:

- signed-in Echo against a deployed Supabase project (it was exercised
  against the local mock, which runs the real migrations);
- a real phone's on-screen keyboard;
- Firefox and WebKit;
- testing with real beginners.

## For the owner

1. Review the pull request. The Preview walkthrough is in
   [12-DEPLOYMENT-GUIDE.md](12-DEPLOYMENT-GUIDE.md#on-the-vercel-preview).
2. Decide whether to merge. Nothing on `main` was changed.
3. If Echo is on for accounts, run steps 2 to 5 of that walkthrough with a
   test account after deploying.
4. Consider fixing the three Saturday-dependent checks in the goals, habits
   and roadmap suites; they fail on `main` too.
5. Refresh the Echo suite's pictures (`npm run test:e2e:echo --
   --screenshots`) if `docs/echo/evidence/phase05` should show the new home.
6. Worth doing next, in order of value:
   - let Echo connect a habit to records;
   - recognise aims in Hindi and Hinglish as goals;
   - align weekly goals with the profile's week start;
   - test the home with a few real beginners.
