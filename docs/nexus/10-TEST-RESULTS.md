# Project NEXUS · 10 · Test results

Every result below was produced in this environment on 5 December 2026, a
Saturday. Some browser suites depend on the day of the week; see "Failures
and what they were" below. Environment: Linux sandbox, Node v22.23.4,
Playwright's Chromium. Firefox and WebKit aren't installed here, so no suite
ran in them.

## Checks on the final code

| Check | Command | Result |
|---|---|---|
| Unit tests | `npm test` | **1439 passed, 0 failed** (about 16–19 s). On `main` (7948cef): 1393 passed. |
| Type-check | `npx tsc --noEmit -p tsconfig.json` | no errors |
| Lint | `npm run lint` | no errors, no warnings |
| Opacity-class guard | `npm run check:classes` | "No off-scale opacity utilities in 857 files." |
| Echo field coverage | `npm run echo:coverage` | regenerated with no change to the committed matrix: 128 fields, 108 eligible, 59 supported, 29 partly, 20 not (54.6% / 81.5%), registry `2026-12-05.4` |
| Echo interpretation benchmark | `npm run echo:bench` | development 86 of 86, held-out 118 of 118; Phase 03 corpus development 49 of 49, held-out 61 of 61; held-out proposals recall 64 of 64 and precision 64 of 64 |

### The 46 new unit tests

| File | Tests | What they hold |
|---|---|---|
| `tests/nexus-health.test.ts` | 4 | The brief's running journey through Echo's real pipeline and the real store: the goal, 4 km, another 2 km, "actually only 3 km", the day deleted. The same through My Health's form. Health goals read only real readings. |
| `tests/nexus-goals.test.ts` | 18 | Every new metric over its window; sums, averages and the screen-time limit; revision pass history; one pass per topic per day; the category rule; recategorisation only offered; the Studio's reading of "Run 30 km this week"; routines with a period; connecting a hand-kept goal; grouping by category; the activity registry held to the engines. |
| `tests/nexus-learning.test.ts` | 7 | Existing and new topics completed, past days, close matches, early revision, failed recall, joining the queue from a pass. |
| `tests/nexus-awareness.test.ts` | 14 | Questions told apart from records; study, revision, goals, mocks and health answers; the health permission; unsupported questions; answers write nothing; memory and greeting; a new account; what to focus on next; follow-ups, their scope and lifetime, and their rewrites read by the real pipeline. |
| `tests/nexus-discover.test.ts` | 3 | The nine categories and four shortcuts. Every Discover example proposed, confirmed and saved on a new account, and understood on a lived-in one. |

Two existing tests were updated, and no assertion was removed or loosened:

- `tests/flow-echo.test.ts` now includes the controller's three new view
  fields (`answer`, `followUp`, `launch`).
- `tests/e2e/project-one.e2e.mjs` now expects Your day's new Echo copy:
  "Tell Echo, or ask it." and "Record your study, topics, revision and
  health, set a goal, or ask how your preparation is going. You review every
  change first."

## Browser suites

The new suite ran on commit 7e2f6f4. The other suites ran on the code of
6c5d7e7. After that, 7e2f6f4 changed Discover's wording and the final commit
changed the dates in the early-revision choices and the activity registry's
descriptions; no browser suite checks those texts. "Own build" means the
suite built the app itself. `--no-build` reused the build made by the Echo
suite (same local mock Supabase settings).

| Suite | Command | Result |
|---|---|---|
| **NEXUS** (new) | `NEXT_PUBLIC_NEXUS_CONCEPTS=1 npx next build`, then `npm run test:e2e:nexus -- --screenshots` | **14 of 14** |
| Echo | `npm run test:e2e:echo` (own build) | **25 of 25** |
| Echo, with pictures | `npm run test:e2e:echo -- --no-build --screenshots` | **27 of 27**, adding "every theme at every width" and "phones" |
| Project ONE | `npm run test:e2e:project-one` (own build, Echo on for signed-in accounts) | **17 of 17** |
| Home | `npm run test:e2e:home` (own production-like build) | **20 of 20** |
| Dock | `npm run test:e2e:dock -- --no-build` | **24 of 24** |
| Focus | `npm run test:e2e:focus` (own build) | **15 of 15** |
| Discover | `npm run test:e2e:discover` (own build) | **28 of 28** |
| Intent | `npm run test:e2e:intent` (`next dev`) | **18 passed, 0 failed** |
| Goals | `npm run test:e2e:goals -- --no-build` | 26 passed, then 1 failed on a date-dependent check, **which fails the same way on `main`**. With only that check loosened: **34 of 34** |
| Habits | `npm run test:e2e:habits -- --no-build` | 4 passed, then 1 failed on a date-dependent check, **the same on `main`**. Loosened: **35 of 35** |
| Roadmap | `npm run test:e2e:roadmap -- --no-build` | 2 passed, then 1 failed on a date-dependent check, **the same on `main`**. Loosened: 1 intermittent failure in the first of three runs, then **37 of 37** twice |

Project ONE's Echo scenarios (E to H) save through a signed-in account. They
run against the local mock Supabase, which runs the real
`supabase/schema.sql` and every migration in PGlite, so the server's
`echo_commit` function itself is exercised. This is not a deployed Supabase
project.

### What the NEXUS suite checks

`tests/e2e/nexus.e2e.mjs` runs on the interactive demo's sample account.

| Scenario | Time |
|---|---|
| Short Term Goals: grouped by category, with quick category choices | 2.5 s |
| Echo opens from Goals: a greeting, the orb, the composer, suggestions and four shortcuts | 1.5 s |
| the home fits every width from 320 to 1920 px, nothing sideways, the composer and its button in reach | 7.3 s |
| a question is answered from the records, and nothing is written | 1.4 s |
| 'I want to run 30 km this week' is reviewed as a Health goal and saved | 1.8 s |
| 'I ran 4 km today' with 5.4 km already there: Echo asks add or total; adding moves the goal by exactly 4 km, previewed and then verified | 5.5 s |
| 'Add another two kilometres' is read with what was said before, shown as the whole sentence: +2 km | 1.6 s |
| 'Actually, I ran only 3 km today' makes the day 3 km, said as a correction | 2.1 s |
| today's run cleared in My Health's own form: the goal loses exactly that day | 4.1 s |
| Discover Echo: an example fills the composer and nothing is sent or saved | 2.5 s |
| every theme paints the home: Lavender, Light, Dark and Crimson Liquid Glass | 13.9 s |
| reduced motion: nothing in Echo's home animates | 3.1 s |
| a phone: the composer and its button stay in reach at 320 px | 4.2 s |
| the three design concepts render | 3.7 s |

Its width checks go beyond "nothing scrolls sideways". Every element inside
Echo is measured against the box that clips it, so a column clipped by the
dialog fails too. The first run of this check found such a bug: at 320 px the
suggestion cards' text was squeezed into a column of single letters. It was
fixed in `nexus.module.css` before the results above. On failure, the suite
saves a picture and the text on screen to `.echo-cache/nexus/`.

### Failures and what they were

**Fixed on this branch.** The first runs of the existing Echo suite found
three places where the new home had changed behaviour the suite relies on.
All three were fixed in 6c5d7e7, and the suite then passed in full:

1. The first screen had lost its name (`echo-first-use`).
2. Words said again soon couldn't be read. Before NEXUS they could be read,
   with the repeat flagged in the review and Save waiting for a yes.
3. Words taken back from a review to edit jumped back to the home after the
   first keystroke.

**Date-dependent, and the same on `main`.** These three checks fail on a
Saturday. They failed identically on a fresh build of `main` (7948cef) on the
same day. To see the rest of each suite, the one check was loosened in a
temporary copy of the suite, which was deleted afterwards. The committed
suites are unchanged.

| Suite | Check | Why it fails on a Saturday | Loosened to |
|---|---|---|---|
| Habits | a new 3-days-a-week habit shows "0 of 3 days this week" | Created on a Saturday, its first week has two days left, so the engine asks for 2: "0 of 2" | "0 of 2" or "0 of 3" |
| Goals | after "Adjust the date", the goal leaves Needs attention | Two days on, it is a Monday; the goal stays under Needs attention for another reason (its card no longer says the date has passed) | no card that says the date has passed |
| Roadmap | after a first weekly plan, the next step is "continue-week" | On a Saturday the week ends tomorrow, so the next step is "Review this week" (`src/lib/horizon.ts`) | "continue-week" or "review-week" |

These are worth fixing in the suites themselves (for example by fixing the
test clock to a weekday). That is outside this project and is left to the
owner.

**Intermittent, not reproduced.** In the first loosened Roadmap run on this
branch, "a week's objectives and milestones" timed out: the "Add milestone"
button stayed disabled after the milestone's name was typed. The next two
runs on this branch passed it, as did the one run on `main`. NEXUS touches
that screen in one place: the plan workspace's goal list now passes the
Roadmap's plans to the Goals Engine. It doesn't touch the milestone form.

## Continuous integration on the pull request

The repository's "SEO quality" workflow ran on pull request #121 at commit
7eb84ee, and every job that applies to a pull request passed:

- **`local-build`:** `npm ci`, the type-check, lint, the unit tests, the
  database checks (`npm run test:db`, in-memory Postgres) and an SEO audit of
  a production build.
- **`preview`:** the Vercel Preview must not be indexable.
- **Vercel:** the Preview deployed.

## Not run

- **Browser suites:** accounts (`npm run test:e2e`), admin, admin-users,
  creator, diary, genesis, loaders, popups, release, releases (release
  studio), discover-one, theme and echo-lab; and the Echo suite's `--off` and
  `--voice-off` builds.
- **Browsers:** Firefox and WebKit (not installed).
- **A deployed Supabase project.** Signed-in saves were exercised only
  against the local mock described above.
- **A real phone's on-screen keyboard.**

The Echo suite's own pictures in `docs/echo/evidence/phase05` are left as
they are in this pull request. Running `npm run test:e2e:echo --
--screenshots` refreshes them; they will then show the new home.
