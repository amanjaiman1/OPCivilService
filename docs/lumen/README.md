# Project Lumen: "Show me how"

**Understand. Experience. Begin.**

Project Lumen replaces the old "How to fill" walkthroughs. Every feature
that has a lesson offers it through one control, **Show me how**, and every
lesson can be taken three ways:

| Mode | What the student does | What it touches |
| --- | --- | --- |
| **Show me** | Watches a short demonstration on one meaningful example, at their own pace. | A replica of the real form, filled from example records. |
| **Let me try** | Does it themselves, step by step, on example records. | An in-memory sandbox. Nothing reaches the account. |
| **Guide me** | Uses the real page, with a light coach that points at the next control. | The real page, read-only: the coach only measures it. |

One engine delivers all three (`src/components/walkthrough/player/`). The
lesson content is pure data (`src/lib/walkthroughs/lessons/`), so a lesson
reads the same in a unit test as on screen.

See also the [coverage matrix](coverage.md) and the
[implementation report](REPORT.md), with screenshots in
[`evidence/`](evidence/).

## Where a student meets it

- **Show me how**, beside the page title, first among the page's actions
  (`ShowMeHowButton`, placed by `PageHeader`; Home and a journal day place
  it in their own headers). Its accessible name is "Show me how this page
  works". A small dot pulses twice, then rests, until the lesson is done.
- **Show me how** in the header of a workspace that has its own lesson
  (`LearnButton`): Daily Capture ("Your day"), Focus Mode, and Echo's
  settings. Echo's workspace says "Show me how Echo works".
- **The Learning Centre**, in Settings (`#walkthroughs`): every lesson
  this account can use, grouped as Getting started, Intelligent
  preparation, Direction and discipline, Study and improve, Your personal
  space, and Help and community. Each card says what the feature is for,
  how long the lesson takes and where the student stands, and opens
  straight into Show me, Let me try or Guide me.
- **Search** (⌘K): "Show me how this page works" opens the current page's
  lesson. It also answers to "how to fill" and "htf", for people who
  remember the old name.
- **First use**, offered and never started by itself (see
  [First use](#first-use-and-progress)).

## How a lesson flows

1. **The introduction.** The feature's own picture (a motif), one line on
   why it exists, an honest duration, and **Show me**, **Let me try** and
   **Maybe later**. Opening it writes nothing.
2. **Show me.** A thin header (feature, mode, chapter progress, the
   options menu, Close), the stage (the form or the picture), and a rail
   with one headline, one sentence and **Continue**. Small steps move on
   by themselves after a moment to read, and Continue fills as they do.
   Pictures, connected outcomes and the end wait for Continue. Nothing
   ever closes by itself: there is no countdown.
3. **Let me try.** The same frame, with **"Practice mode — Nothing is saved
   to your account."** in the header for the whole practice, and **Start
   over** beside it. One step at a time: the control the step is about is
   lit and editable, everything else steps back. "Use an example" fills a
   step for a student who just wants to see it work. A gentle sentence says
   what to change when something isn't right. The completion shows what the
   entry would have changed, worked out by the real rules.
4. **The end** of either mode, in one shape (`EndActions`): the real
   action first ("Create my goal", "Start focusing", "Try Echo myself"),
   then **Guide me on the real page** where the page has a guide, then the
   other way to learn and **Done**.
5. **Guide me.** Opens the lesson's page if needed, then rings the next
   control that matters and puts a short note beside it. When the student
   presses the ringed control, the guide moves on with them. It steps aside
   while another dialog is open and ends when the student leaves the page.

## Architecture

```
src/lib/walkthroughs/          pure: no React, no store, no network
  registry.ts                  the 22 lessons: id, version, title, purpose, group,
                               routes, forms, duration, guide, final action
  lumen.ts                     each lesson's introduction (headline, line, motif)
  types.ts                     chapters, scenes, practice steps, records
  lessons/                     the lessons themselves
    shared.ts                  what a lesson is made of, and the writing rules
    journey.ts                 Home, Journal, Goals, Habits, Roadmap, Life, Sleep, Diary
    intelligence.ts            Daily Capture, Focus Mode, Echo
    knowledge.ts               Subjects, Revision, Mocks, Current Affairs, Library,
                               Mistakes, Performance Review, Coach, Knowledge Graph,
                               Help & feedback, Review DoOrDie
    echo-data.ts               Echo's practice: real engine output, precomputed
  definitions.ts               builds a lesson from the example world and preferences
  fixtures.ts                  the example world (Meera's records, dated from today)
  outcomes.ts                  every "what this changed" figure, by the app's real rules
  schema.ts                    replicas of the real forms (fields, labels, sections)
  contracts.ts                 which real form files must still carry each label
  practice.ts                  step checks and acceptance for Let me try
  playback.ts                  speeds, timings, which steps wait, honest durations
  progress.ts                  records, first-use decisions, the quiet period
  guide.ts                     Guide me's steps and the real selectors they point at

src/components/walkthrough/    always loaded (small)
  walkthrough-provider.tsx     first use, progress writes, loads the player on demand
  walkthrough-context.ts       open(), busy/isOpen, availability
  walkthrough-button.tsx       ShowMeHowButton, LearnButton, FormLearningOffer
  lumen-bridge.tsx             tells lessons what this account can use (Echo, voice,
                               Focus, Help, reviews) and how to open Echo and Focus
  lumen-glyph.tsx              the Show me how mark

src/components/walkthrough/player/   loaded only when a lesson opens
  index.tsx                    picks the view: introduction, Show me, Let me try, Guide me
  shell.tsx                    the dialog frame, app lock, keys, offer card frame
  intro.tsx                    the introduction
  show.tsx                     Show me
  practice.tsx                 Let me try (generic), its layout and the end actions
  echo-practice.tsx            Let me try for Echo
  focus-practice.tsx           Let me try for Focus Mode
  guide.tsx                    Guide me
  replica.tsx                  the replica form, with the spotlight
  stage.tsx                    the pictures (structure, path, rhythm, trend, night…)
  connected.tsx                one entry becoming connected progress
  completion.tsx               the moment of arrival
  motifs.tsx                   each feature's picture
  pointer.tsx, sandbox.tsx, icons.ts

src/components/settings/learning-centre.tsx   the Learning Centre
```

The player is a separate chunk (`import("./player")`), fetched when the
pointer rests on Show me how, when it gets focus, or when a lesson opens.
No page carries it. No dependency was added; the pictures are SVG and CSS
with Framer Motion, which the app already uses.

## Practice is isolated by construction

Let me try can't save, send or start anything, and tests hold it there:

- The player and the lesson content import nothing that persists, syncs,
  calls the network or runs a real workspace: no store writes, no sync, no
  Supabase, no Echo engine, no Focus controller, no capture or account
  components (`tests/walkthrough-isolation.test.ts`). Only the player's entry
  point reads the profile (time format, week start), and it never writes.
- The sandbox exposes in-memory operations only.
- **Echo's practice** uses what Echo's own engine proposes for two example
  sentences on the example records, stored in `lessons/echo-data.ts`.
  `tests/lumen-echo.test.ts` runs the real engine and fails if the stored
  answers drift. The practice never opens Echo, never listens, never asks
  for the microphone and never downloads a model.
- **Focus Mode's practice** runs the pure engine (`lib/focus/engine`) on a
  practice clock where one second counts as two minutes, from a fixed
  start. It never starts a real session, never reads the date or time of
  day, and never writes the journal.
- **Guide me** only measures the page. The isolation test forbids it to
  click, submit, dispatch events, set values, change attributes, prevent
  defaults or make anything inert.
- The only thing a lesson writes is its progress record, from the
  provider, to `profile.walkthroughs`.

## First use and progress

Each lesson has one record per account in `profile.walkthroughs`, synced
with the profile. Records carry `status` (`started`, `postponed`,
`completed`), the lesson `v`ersion, a timestamp, the chapter to resume
Show me from, and, new with Lumen, `via` (`show`, `try` or `guide`): how it
was completed. Old records without `via` read exactly as before.

- Opening an introduction writes nothing. Choosing a mode records `start`.
  Finishing Show me, the practice or the guide records `complete`.
  Closing part way records `postpone` (with the chapter, for Show me).
- A completed lesson stays completed when replayed and closed early.
  Practising after watching records `via: "try"`, once.
- **No version changed.** Every id and version is as it was, so everyone
  who finished a walkthrough keeps it finished. No migration was needed:
  `via` is optional and the sync merge keeps whole records.

A lesson is offered by itself only on its own page (never on a page under
it), and only:

- to a signed-in or local account that finished setup, outside the demo;
- if it isn't finished or put off, and wasn't offered this visit;
- if "Maybe later" wasn't chosen in the last 12 hours on this device;
- when the screen is clear: no open dialog, no unsaved entry, no Focus
  session.

A new account sees the compact introduction beside the page (it takes no
focus and blocks nothing). An account that predates lessons, an updated
lesson, or a started one sees a small card instead. A form with a lesson
(Daily Capture) offers it inside itself, so nothing stacks over it. Home
never offers its lesson by itself. Two flags tell the rest of the app what
Lumen is doing: `isOpen` (a lesson covers the app) and `busy` (anything
Lumen is showing, including an offer or a guide), so popups, review
invitations and Signal stay out of the way.

## Playback

- Normal speed by default; 0.75× and 1.5× are in the options menu, with
  the chapters, the deeper chapters ("More in this lesson"), Start again
  and Let me try instead.
- Small form steps hold for 1.6 s to read, then move on; Continue fills
  while they do. Pictures, outcomes and the end wait.
- **Reduced motion**: every step waits, changes are applied at once, the
  pointer doesn't travel and there is no play/pause, since nothing plays.
- Keys: Escape closes (the menu first), ← and → step, Space pauses, except
  while typing in a practice field. ⌘K waits until the lesson closes.
- Each lesson's duration in the registry is worked out by `lessonSeconds()`
  from its own timeline, with 2.5 s of reading at each pause.
  `tests/lumen.test.ts` keeps the registry within 5 s or 15% of it.

## Accessibility

- A lesson is a dialog named "{Feature} lesson", described by the current
  headline, so its name stays the same from step to step.
- While it covers the app, everything behind is inert and hidden from
  assistive technology; Tab is trapped; focus returns to where it was.
- Steps are announced in a polite live region ("Step 2 of 7. …").
- A practice problem is announced and shown beside the control.
- Every main action (Continue, Next, the final action, Close) is 44 px tall
  on a phone.
- On a phone a lesson is a full-height sheet that respects the safe areas;
  on a phone on its side (under 500 px tall) the stage and the rail sit
  side by side.
- Reduce transparency makes the panel and the scrim solid.

## Themes

Lumen draws only with the theme's tokens (`--accent`, `--paper`,
`--card`, `--glass-*`), so it follows Lavender, Light, Dark
(`data-surface="black"`) and Crimson Liquid Glass. Dark has its own rules
for the panel, stage, rail, spotlight and paths; Crimson lights the
lessons with its glows (`crimson-liquid-glass.css`).

## Writing or updating a lesson

A lesson is data in `lessons/*.ts`, built by `definitions.ts`.

1. **Purpose before instructions.** The introduction says why the feature
   exists, in a student's words. Steps say what to do.
2. **One headline and one short sentence per step.** The test enforces it.
3. **Required before optional.** Tag steps `Required`, `Optional`,
   `Automatic` or `Your choice`; put optional depth in an extra chapter.
4. **No invented numbers.** Every "before → after" comes from
   `outcomes.ts`, which uses the app's own rules (Goal tracking, Habit
   checks, revision dates, mock scoring, Daily Capture's outcomes).
5. **Labels stay true.** A replica field's label must still exist in the
   real form's source (`contracts.ts`, checked by
   `tests/walkthroughs-contract.test.ts`). Rename the real label, and the
   test tells you to update the lesson.
6. **Connections in plain words.** Each outcome says how it happens:
   "Happens automatically", "Happens when this condition is met" (with the
   condition), "You decide", "Calculated for you", or "Something you can
   do next". Draw only relationships the app really has.
7. **A practice that can be finished.** Give text steps an example, check
   every step with a gentle sentence, and return a result that says what
   changed.
8. **A guide that points at real controls.** Use a `data-testid` the page
   already has, or add `data-walkthrough-target="{lesson}.{control}"`, and
   list its source file in `guide.ts`. The test checks the selector is in
   that file.
9. **Update the duration** in the registry. When it drifts, the test's
   message gives the lesson's own figure. A core lesson stays under a
   minute at normal speed.

**When to bump a version:** only when the lesson teaches something new or
different enough that someone who finished it should be told (a new step
in the real form, a changed rule). A bumped version shows the lesson as
"Updated" and offers it again with the small card; it never resets other
lessons. Rewording, restyling or a new practice doesn't need one.

## Testing

```
node --import tsx --test tests/lumen.test.ts tests/lumen-echo.test.ts \
  tests/walkthroughs.test.ts tests/walkthroughs-contract.test.ts \
  tests/walkthrough-isolation.test.ts
```

Visual verification drives the public demo in Chromium, opens lessons the
way a student would, plays and practises them, checks every view fits the
screen and that the action that matters is on screen and not covered, and
saves frames to `docs/lumen/evidence/`. Its `first-use` block uses a new
local account instead of the demo (a build without Supabase keys keeps it
on the device), so first-use offers appear as they would for a student:

```
npm run build && npx next start -p 3100 &
node scripts/lumen-shots.mjs            # every block
ONLY=goals,echo node scripts/lumen-shots.mjs
ONLY=all LESSONS=home,coach node scripts/lumen-shots.mjs
```

The end-to-end suites (`tests/e2e/*.e2e.mjs`) use the new selectors
(`.lumen-root`, `data-testid="lumen-*"`, "Show me how this page works").
They need a production build and the mock Supabase (`npm run
mock:supabase`).
