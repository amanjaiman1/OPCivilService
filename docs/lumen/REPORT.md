# Project Lumen: implementation report

**Understand. Experience. Begin.** The "How to fill" walkthroughs are now
"Show me how" lessons, each taken three ways from one engine: **Show me**
(a short demonstration), **Let me try** (a practice on example records
where nothing is saved) and **Guide me** (a light coach on the real page).

How it works and how to write a lesson: [README.md](README.md). Every
lesson and mode: [coverage.md](coverage.md). Screenshots:
[`evidence/`](evidence/).

## What was implemented

**The engine (phase 1).** A new player (`src/components/walkthrough/player/`)
replaces the old one (`player.tsx`, `ecosystem.tsx`, `htf-glyph.tsx` and
the Settings walkthrough library were removed, with the confetti and the
countdown):

- an introduction with the feature's picture, why it exists, an honest
  duration, and Show me / Let me try / Maybe later;
- Show me with a stage and a rail, natural speed by default (0.75× and
  1.5× in the menu), Continue that fills while a small step reads,
  pictures and outcomes that wait, chapters, deeper chapters and Start
  again in the menu, and nothing that closes by itself;
- Let me try, step by step on a replica of the real form, with "Practice
  mode — Nothing is saved to your account." in the header throughout,
  Start over, "Use an example", gentle corrections, and a completion that
  shows what the entry would have changed by the real rules;
- Guide me, a ring and a note over the real page that only measure it and
  move on when the student presses the ringed control;
- one end-of-lesson shape everywhere: the real action, Guide me on the
  real page where there is one, the other way to learn, and Done;
- first use: an introduction beside the page for a new account (no focus
  taken, nothing blocked), a small card for older accounts or updated
  lessons, and an offer inside Daily Capture itself; never over an open
  dialog, an unsaved entry or a Focus session; "Maybe later" keeps quiet
  for 12 hours;
- the **Show me how** control beside every page title that has a lesson,
  and in the Daily Capture, Focus Mode and Echo headers, with a new mark.

**Intelligent preparation (phase 2).** Echo ("You already did the work."
… "Echo needs one more detail." … "Tell. Review. Done.", final action "Try
Echo myself"), with a practice built on Echo's own answers; Focus Mode
("Make time for what matters." … "Choose. Focus. Accomplish.", final
action "Start focusing", no claim of blocking distractions), with a
practice on Focus Mode's own engine; Daily Capture ("Let's record what you
accomplished today."), core workflow first and Revision, Weekly targets,
Goals, Habits and Life as optional deeper chapters.

**Journeys (phase 3).** Home, Daily Journal, Short Term Goals, My Habits,
Roadmap, My Health, Sleep and Personal Diary, each with a picture that
explains the idea (a goal read from one sentence, a rhythm of days, a plan
as a path, a trend with an honest blank day, a night across the sky).

**Knowledge (phase 4).** Subject Progress, Revision, Mock Analytics,
Current Affairs, Library, Mistake Tracker, Performance Review, Study
Coach, Knowledge Graph, Help & feedback and Review DoOrDie.

**The Learning Centre (phase 5).** In Settings, "Learning Centre",
"Discover DoOrDie at your own pace.": every lesson this account can use,
in six groups, with search, a quiet status word (New, Continue, Done,
Practised, Followed, Updated) and Show me / Let me try / Guide me on each
card.

All 22 lessons have Show me and Let me try; 17 have Guide me. The matrix
is in [coverage.md](coverage.md).

## Architectural decisions

| Decision | Why | Rejected |
| --- | --- | --- |
| Keep every lesson id and version | Everyone who finished a walkthrough keeps it finished; no migration. `via` (`show`, `try`, `guide`) is an optional new field the sync merge already keeps. | Bumping versions, which would have offered every lesson again. |
| Lessons are pure data built from an example world | One source for tests and screen; every figure comes from the app's own rules (`outcomes.ts`); every replica label is held to the real form (`contracts.ts`). | Content inside components. |
| Echo's practice uses precomputed engine output (`echo-data.ts`) | The practice answers exactly as Echo does, without loading or calling Echo. `tests/lumen-echo.test.ts` runs the real engine and fails if the data drifts; Echo's own isolation test stays strict. | A new live entry point into Echo, which would have loosened Echo's isolation. |
| Focus's practice runs the pure engine on a practice clock | The rules (paused time never counts, breaks aren't study) are the real ones, while no session starts and the date is never read. | Driving the real FocusController. |
| Guide me only measures the page and steps aside for dialogs | It can't change anything (enforced by test), and a dialog's focus trap would block its note. | Guiding inside dialogs. |
| The player is lazy; the always-loaded part stays small | No page carries the player; it's fetched on hover, focus or open. | Loading the player with the shell. |
| Two flags, `isOpen` and `busy` | Echo, Focus, Daily Capture and the dock only wait for a lesson that covers the app; popups, review invitations and Signal also wait for an offer or a guide. | One flag for both. |
| A stable dialog name, "{Feature} lesson" | Screen readers keep one name across steps; the headline is the description. | Naming the dialog by its changing headline. |
| Durations worked out from each lesson's timeline | `lessonSeconds()` adds a moment to read at each pause; a test keeps the registry within 5 s or 15%. | Hand-typed durations. |

## Verification performed

Everything below was run on this branch in this environment.

### Unit tests, types, lint, build

- `npm test`: **1580 tests, 1580 pass**. The lesson tests are
  `tests/lumen.test.ts` (17), `tests/lumen-echo.test.ts`,
  `tests/walkthroughs.test.ts`, `tests/walkthroughs-contract.test.ts` and
  `tests/walkthrough-isolation.test.ts` (59 together). Three Discover
  tests first failed on this branch, from two causes, and were fixed: the
  lesson layer no longer imports `lib/focus/records.ts` (its four default
  lengths are written in the lesson and held to `DEFAULT_FOCUS_PREFS` by a
  test), and two Discover inventory entries now cite the player files that
  exist.
- `npx tsc --noEmit`, `npm run lint`, `npm run check:classes`: clean.
- `npm run build`: passes, after merging the latest `main` (7cc9b7b).
  First Load JS shared by all is **104 kB** (105 kB on `main`). App routes
  are about 3 kB larger on first load (the always-loaded provider, button
  and registry grew), and Settings 8 kB (the Learning Centre draws each
  lesson's picture):

  | Route | `main` | This branch |
  | --- | --- | --- |
  | /dashboard | 375 kB | 378 kB |
  | /goals | 410 kB | 413 kB |
  | /roadmap | 392 kB | 397 kB |
  | /settings | 408 kB | 416 kB |
  | /revision | 254 kB | 257 kB |

### In the browser

`scripts/lumen-shots.mjs` drives Chromium (Playwright, headless) against a
production build. It opens lessons the way a student does, plays Show me
pressing Continue whenever asked, works through every practice, follows
Guide me, and checks on every frame that the lesson is inside the
viewport, nothing is wider than its column, and the action that matters
is on screen and not covered. It also fails on any console error.

Final run, on the final build: **every check passed** (178 in the core
blocks, 133 across the other 14 lessons, 22 for first use). After merging
the latest `main` (the brand update), the introduction, Goals and Echo
practices, the Learning Centre, Guide me and first use were run again: 103
checks, all passed.

| What | Where | Result |
| --- | --- | --- |
| Show me how and the introduction | /goals at 1440×900 and 390×844, Lavender and Crimson | Show me, Let me try, Maybe later; "Nothing is saved"; Maybe later closes; focus returns to the button |
| Goals: Show me end to end | 1440×900, Lavender | 7 steps; still open 10 s after the end (no countdown); "Create my goal"; Guide me on the real page offered |
| Goals: Let me try | 1440×900 and 390×844 Dark | Practice notice word for word; finished; Start over returns to step 1 |
| Echo: Show me and Let me try | 1440×900 Dark; 320×568 | Opens on "You already did the work.", has "Echo needs one more detail.", ends on "Tell. Review. Done.", "Try Echo myself"; the practice asks Echo's real question and shows before 1 h 30 min, after 3 h 30 min; the water sentence asks for health permission first |
| Focus Mode | 390×844 Crimson; 1440×900 Light | Practice on the engine: paused time doesn't count, "Add 12 min to Journal"; Show me ends on "Choose. Focus. Accomplish.", "Start focusing", no claim of blocking distractions |
| Daily Capture | 1440×900 Light, over the real Your day; 390×844 | Lesson opens over the real form and leaves it open and untouched; practice finished |
| Roadmap | 1440×900 Lavender; 844×390 Dark (phone on its side) | The direction picture; stage and rail side by side in landscape |
| Personal Diary | 390×844 Dark | Show me to its end |
| The 14 other lessons | 1280×800 | Each Show me played to its end, each practice finished |
| Help & feedback | 1280×800 | Played to its end (Review DoOrDie isn't listed in the demo, as designed) |
| Reduced motion | My Health, 1280×800 | A step waits 6 s without moving on; no play/pause |
| Learning Centre | 1440×900 Lavender; 390×844 Crimson | Title and subtitle; the six groups; 21 lessons listed in the demo; search narrows; nothing wider than the screen |
| Guide me | Revision 1440×900; My Habits 390×844 Dark; Goals through the real Goal Studio | Ring and note; the page stays usable (nothing inert); pressing the real New goal moves the guide on; the student's typed goal is untouched; Done ends it |
| First use, for real | A new local account at 1440×900 and 390×844 | Home offers nothing; /goals shows the introduction beside the page, taking no focus and blocking nothing; Maybe later dismisses it and nothing else is offered after; Daily Capture offers its lesson inside itself, nothing stacked over it |
| Changing view | Intro to practice | The scrim stays solid: the page never flashes through |

Show me, pressing Continue as soon as it's offered (the registry's
durations add a moment to read at each pause):

| Lesson | Played | Registry | Lesson | Played | Registry |
| --- | --- | --- | --- | --- | --- |
| Short Term Goals | 26.9 s | 47 s | Revision | 13.3 s | 25 s |
| Echo | 29.1 s | 50 s | My Health | 12.1 s | 27 s |
| Focus Mode | 29.9 s | 50 s | Sleep | 11.9 s | 27 s |
| Daily Capture | 29.1 s | 43 s | Mock Analytics | 15.1 s | 26 s |
| Roadmap | 33.5 s | 48 s | Current Affairs | 13.6 s | 24 s |
| Personal Diary | 15.8 s | 27 s | Library | 9.7 s | 21 s |
| Home | 20.9 s | 38 s | Mistake Tracker | 19.6 s | 28 s |
| Daily Journal | 20.6 s | 35 s | Performance Review | 13.0 s | 23 s |
| My Habits | 27.5 s | 44 s | Study Coach | 8.9 s | 21 s |
| Subject Progress | 12.2 s | 24 s | Knowledge Graph | 13.3 s | 27 s |
| Help & feedback | 6.9 s | 13 s | | | |

### Screenshots

All frames are in [`evidence/`](evidence/), named by lesson, mode, theme
and width. A selection:

| | |
| --- | --- |
| Show me how beside the title | [Lavender](evidence/button-lavender-1440.png) · [Crimson](evidence/button-crimson-1440.png) · [phone](evidence/button-lavender-390.png) |
| The introduction | [desktop](evidence/intro-goals-lavender-1440.png) · [phone](evidence/intro-goals-lavender-390.png) · [Crimson](evidence/intro-goals-crimson-1440.png) |
| Goals, Show me | [the sentence read](evidence/goals-show-desktop-01.png) · [the form](evidence/goals-show-desktop-03.png) · [the end](evidence/goals-show-desktop-07-end.png) |
| Goals, Let me try | [step 1](evidence/goals-try-desktop-01.png) · [completion](evidence/goals-try-desktop-done.png) · [phone, Dark](evidence/goals-try-phone-dark-done.png) |
| Echo | [why](evidence/echo-show-dark-01.png) · [one more detail](evidence/echo-show-dark-04.png) · [Tell. Review. Done.](evidence/echo-show-dark-07-end.png) · [practice: tell](evidence/echo-try-01-tell.png) · [question](evidence/echo-try-02-question.png) · [changes](evidence/echo-try-03-changes.png) · [permission](evidence/echo-try-05-permission.png) · [320 px](evidence/echo-try-phone320-01.png) |
| Focus Mode | [choose](evidence/focus-show-light-02.png) · [accomplish](evidence/focus-show-light-05.png) · [the end](evidence/focus-show-light-07-end.png) · [practice running](evidence/focus-try-02-running.png) · [paused](evidence/focus-try-03-paused.png) · [completion](evidence/focus-try-05-done.png) |
| Daily Capture | [the real Your day](evidence/capture-real-light.png) · [introduction over it](evidence/capture-intro-light.png) · [two ways to record](evidence/capture-show-light-02.png) · [connected progress](evidence/capture-show-light-06.png) · [practice, phone](evidence/capture-try-phone-done.png) |
| Roadmap | [direction](evidence/roadmap-show-lavender-1440-01.png) · [phone on its side](evidence/roadmap-show-dark-844-05.png) · [its end, landscape](evidence/roadmap-show-dark-844-09-end.png) |
| Personal Diary | [Show me, phone](evidence/diary-show-dark-phone-02.png) · [the end, phone](evidence/diary-show-dark-phone-05-end.png) |
| Reduced motion | [a step that waits](evidence/reduced-life-1.png) · [the trend](evidence/reduced-life-2.png) |
| Learning Centre | [desktop](evidence/centre-lavender-1440.png) · [phone, Crimson](evidence/centre-crimson-390.png) |
| Guide me | [Revision](evidence/guide-lavender-1440-1.png) · [My Habits, phone](evidence/guide-dark-390-1.png) · [through the Goal Studio](evidence/guide-goals-2.png) |
| First use | [beside the page](evidence/first-use-offer-1440.png) · [phone](evidence/first-use-offer-390.png) · [inside Daily Capture](evidence/first-use-form-offer.png) |
| Every other lesson | `end-{lesson}.png` (Show me's end), `try-{lesson}-01.png` and `try-{lesson}-done.png` (the practice) |

### What the browser runs found and fixed

- The end of a lesson wrapped "Guide me on the page" into four lines,
  on a phone and in the desktop rail: the end actions now have one fixed
  shape, and labels never wrap.
- The practice notice was cut to "Practice mode — Nothing is s…" on a
  phone: it now has its own line.
- On a 320×568 phone the end of Show me left the picture 91 px tall: the
  recap and deeper chapters now sit under the picture on a phone, and the
  end actions are a little tighter.
- Changing view remounted the frame, so the page flashed through for a
  moment: the scrim now stays.
- The page showed through the lesson panel, the guide's note and the
  first-use card: all three are solid now.
- A practice's completion opened scrolled to wherever the last step was:
  each view now starts at the top.
- The first-use card covered half a phone screen: on a phone it drops its
  picture.
- Echo's example sentences were below the fold at 320×568; a glyph
  (↔) the app font lacks showed as a box in the Knowledge Graph lesson;
  two completions said "nothing was saved" twice.

### End-to-end suites

Run against the local mock Supabase (`scripts/mock-supabase.mjs`), each
with the build flags its file sets. They ran before the latest `main` was
merged, except `brand`, which arrived with it and ran after:

| Suite | Result |
| --- | --- |
| accounts (all scenarios, plus `--web-route-smoke`, `--phase-02`, `--phase-03`) | 24/24; routes and lesson fit at 320×568, 390×844 and 844×390 pass |
| admin | 37/37 |
| brand | 8/8 |
| creator | 10/10 |
| diary | 30/30 |
| discover | 28/28 |
| dock | 24/24 |
| echo (with the voice model fetched by `npm run echo:models`) | 25/25 |
| focus | 15/15 |
| genesis | 36/36 |
| home | 20/20 |
| intent | 18/18 |
| popups | 13/13 |
| project-one | 17/17 |
| release | 20/20 |
| signal | 21/21 |
| theme | 18/18 |
| goals | 33 pass, 1 fails; the same scenario fails on `main` |
| habits | 33 pass, 2 fail; the same scenarios fail on `main` |
| roadmap | 36 pass, 1 fails; the same scenario fails on `main` |

The failures on `goals`, `habits` and `roadmap` fail the same way on
`main`, so they predate this branch. Most involve this week or a deadline,
so they likely depend on the date they run (here, a Saturday at the end of
a week). Three expectations changed with Lumen: Discover's
"One entry, connected" sample now shows the Daily Capture lesson's core
entry, which reaches five modules (the test asked for six; the old lesson
showed ten, including sleep and health, which are now a deeper chapter),
and two Admin checks for Settings sections now ask for a section heading,
since the Learning Centre's cards are headings too.

## Limitations

- **Devices and assistive technology.** Visual checks ran in headless
  Chromium at emulated sizes. Nothing was checked on a physical phone, in
  Safari or Firefox, or with VoiceOver, TalkBack or NVDA; accessibility was
  checked through the DOM (roles, names, inert, focus) only.
- **Not run:** the `admin-users`, `discover-one`, `echo-lab`, `loaders`,
  `nexus` and `release-studio` suites. They don't open lessons; they only
  set the test flag that keeps lessons from being offered.
- **Guide me** has one step on ten pages. On nine of them the next steps
  happen in a dialog, where the guide steps aside; the Study Coach's one
  step points at its views.
- **Echo's practice** reads its two example sentences only, and says so
  when given anything else; the real Echo reads anything.
- **Focus's practice clock** runs fast (one second is two minutes) and says
  so.
- **Bundle:** app routes are about 3 kB larger on first load, Settings 8 kB.
- **Daily Capture's connected outcome** now shows five modules for the core
  entry instead of ten for a whole day; the others are in its deeper
  chapters.
- **Discover's history** (release notes and the inventory's descriptions)
  still says "How to fill", as it describes past releases; only two of its
  file citations were updated.
- In this container Chromium was closed by the environment after about ten
  minutes of continuous play, so the browser runs were split into shorter
  ones.

## Reproducing

```
npm test
npx tsc --noEmit && npm run lint && npm run check:classes
npm run build && npx next start -p 3100 &
node scripts/lumen-shots.mjs
ONLY=all LESSONS=home,coach node scripts/lumen-shots.mjs
npm run test:e2e               # and the other test:e2e:* scripts
```
