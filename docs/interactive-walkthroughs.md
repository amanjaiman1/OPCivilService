# Interactive walkthroughs

Every entry form in DoOrDie has a short, animated walkthrough that teaches it by
*showing* it: the real form fills itself in, a simulated save runs, and the
records that saving really changes elsewhere are revealed as a connected
ecosystem. The walkthroughs replace the old application-wide feature tour and
the static Entry Guide.

Nothing a walkthrough shows is ever written: it runs on a synthetic example
account in an isolated sandbox, so it cannot create, change or delete a record,
sync, upload or send a notification.

## What a person sees

1. **Introduce the form** — the real form appears, with one line on its purpose.
2. **Demonstrate the entry** — a guided pointer fills it in with realistic
   civil-services examples: it opens pickers, types values, ticks boxes.
3. **Simulate the save** — the Save control activates, clearly marked an example.
4. **Reveal the connected ecosystem** — the entry flows to each module it
   touches, every link labelled automatic, conditional, your choice, worked out
   (derived) or your next step (manual), with a before and an after.
5. **Return control** — a closing step hands the real, untouched form back with
   a clear action ("Create my goal", "Log my study", "Start my entry").

Playback is under the person's control throughout: Back, Next, Pause, Replay,
chapter navigation, a speed control, and Learn later.

## Playback

- **Half speed by default.** A walkthrough plays at 0.5×, so each value can be
  followed as it's filled in. The speed control steps through 0.5×, 1×, 1.5×
  and 2×, and the pointer's glide and the reveal's connections follow it.
- **Every step moves on by itself.** A form step moves on once it's filled in
  and has had a moment to be read. The connected-ecosystem reveal moves on once
  its last connection has arrived, after 2 seconds plus 1.5 seconds for each
  connection (times at 1×, doubled at half speed).
- **The closing step closes the walkthrough.** It counts down ("Closes in 12s"
  at half speed), then closes and records the walkthrough as watched. Screen
  readers hear "It closes by itself in 12 seconds. Press Pause to keep it
  open." It never takes the closing action for the person: "Create my goal"
  stays a button, and focus goes back to where it was.
- **Pause holds any step**, the countdown included, which then reads "Paused".
  Next, Back and Done work at any moment.
- **With reduced motion nothing moves on or closes by itself.** Every value is
  placed at once, there's no speed control or Pause, and the walkthrough waits
  for Next and Done.

At half speed, measured in a browser, Revision plays through in 40 seconds,
Subjects in 46, Goals in 53 and Daily Capture, the longest, in 128. The timing
rules are pure and tested, in `src/lib/walkthroughs/playback.ts`.

## When one opens

- **By itself, on first use.** The first time a new account reaches an entry
  page or opens an entry form, its walkthrough rises full-screen, with Learn
  later always one tap away. The decision is `autoLaunchDecision`
  (`src/lib/walkthroughs/progress.ts`).
- **As an offer, for existing accounts and updated versions.** An account that
  used the app before walkthroughs shipped, a materially changed version, or one
  left unfinished, gets a small non-blocking card ("See how … works") instead of
  a full-screen launch. Nothing covers the page.
- **Never** in the public demo, during first-run setup, while another overlay or
  an unsaved entry is open, during loading or error, after completion, after
  Learn later (quiet for 12 hours), or more than once a visit. Two walkthroughs
  never stack: forms win over pages, and the first eligible one wins.
- **Any time**, from the **How to fill** button beside the page's title, from
  "How to fill this page" in search (⌘K / Ctrl K), and from the library in
  **Settings → Interactive walkthroughs**.

## Progress, per account and per walkthrough

Progress lives in `profile.walkthroughs`, one record per walkthrough
(`{ status, v, at, chapter? }`), so finishing Goals never marks Journal seen.
Status is `started`, `postponed` or `completed`. The record is written only when
a walkthrough starts, is put off or is finished — never while it plays, and
never a full snapshot per frame.

It syncs with the account like the rest of the profile and survives refresh,
restart, sign-out/in, other devices and the installed PWA. When two devices
disagree, the sync merge keeps the further-along record (newer version, then
completed > postponed > started, then later), so it never shows as a conflict
(`src/lib/sync/merge.ts`, `walkthroughRecordOf`).

A finished walkthrough is offered again only when its `version` rises, and only
for a *meaningful* workflow change — not a reworded caption or a new colour.

## The demonstration is isolated

| Guard | How |
| --- | --- |
| Synthetic world | `demoWorld` (`src/lib/walkthroughs/fixtures.ts`) builds one made-up aspirant's records, dated around today, every id prefixed `demo-`. |
| Sandbox store | The player renders replicas against `SandboxProvider` (`player/sandbox.tsx`): a flat in-memory map with `set`, `setActive`, `setSaved`, `reset`, `get`. There is no path from it to the store, sync, Storage, the network or push. |
| Replica renderer | `player/replica.tsx` draws the real form from a schema with the app's own form primitives, reading only the sandbox. There are no real handlers behind the controls. |
| Verified by test | `tests/walkthrough-isolation.test.ts` reads the source of the sandbox, replica, pointer, ecosystem, player and the whole pure content layer and fails if any imports the store, sync, Supabase, push, attachments, the platform client or capture, or makes a network or storage call. |

The one legitimate write is progress, and only the provider does it, and only to
`profile.walkthroughs` (asserted by the same test). The real form a replay was
opened over is never touched: the walkthrough runs over its own sandbox and the
real form keeps its values, draft and date.

## Outcomes are truthful

Every "after" in the connected-ecosystem reveal is computed by the same domain
functions the app runs on a real save, over the example world
(`src/lib/walkthroughs/outcomes.ts`):

- syllabus credit and the revision queue through `src/lib/journal-effects.ts`
  and `src/lib/topic-credit.ts` (the exact code `store.saveJournalEntry` uses);
- the revision ladder through `applyRevision` (`src/lib/revision.ts`);
- weekly-target completion through `applyWeeklyTargets` (`src/lib/roadmap.ts`);
- goal progress through `computeGoalProgress` (`src/lib/goals.ts`).

So the diagram cannot promise an effect the app doesn't produce. The figures a
form itself displays during the demonstration come from the same code too: the
goal form's "Reading right now" from `computeGoalProgress`, the mock form's
score from `normalizeMockSections` (`src/lib/mock-analytics.ts`), with its
negative marking. Example dates (a review's week, the coach's evidence) are
worked out from today, never written in.

`tests/walkthroughs.test.ts` recomputes the headline numbers (a goal's
percentage, a revision's next interval, the mock score) and asserts the
walkthrough shows them. It also replays the Daily Capture and Journal scripts
and checks that each reveal is worked out for the entry the form demonstrated:
the hours typed, the topic finished, and a revision pass only where the form
marks one. A walkthrough whose reveal and form disagree fails the test.
Connection kinds — automatic, conditional, explicit, derived, manual — are
distinguished, and a conditional link always states its condition.

## Where it lives

| Part | File |
| --- | --- |
| Registry: ids, versions, routes, forms, the last step's action | `src/lib/walkthroughs/registry.ts` |
| Progress rules and auto-launch decision (pure) | `src/lib/walkthroughs/progress.ts` |
| The example world (pure) | `src/lib/walkthroughs/fixtures.ts` |
| Connected-ecosystem outcomes (pure, via real domain functions) | `src/lib/walkthroughs/outcomes.ts` |
| The chapters and scene scripts (pure) | `src/lib/walkthroughs/definitions.ts` |
| Playback timing: the default speed, how long each step stays, the closing countdown (pure) | `src/lib/walkthroughs/playback.ts` |
| The form replicas, as data | `src/lib/walkthroughs/schema.ts` |
| Field contracts with the real forms | `src/lib/walkthroughs/contracts.ts` |
| Types | `src/lib/walkthroughs/types.ts` |
| Always-loaded provider: first-use, progress, offer card, lazy loader | `src/components/walkthrough/walkthrough-provider.tsx` |
| `useWalkthrough()` and `useOptionalWalkthrough()` handles | `src/components/walkthrough/walkthrough-context.ts` |
| The page's How to fill button and the form's How to fill control | `src/components/walkthrough/walkthrough-button.tsx` |
| Where the page's button sits: beside the title | `src/components/ui/page-header.tsx`; Home's Your World (`src/components/dashboard/genesis/genesis-world.tsx`); a journal day (`src/app/(product)/(app)/journal/[date]/day-view.tsx`) |
| The How to fill mark: a form filling itself in on a loop | `src/components/walkthrough/htf-glyph.tsx` |
| The player shell, timeline, controls, keyboard, focus trap | `src/components/walkthrough/player/player.tsx` |
| The sandbox | `src/components/walkthrough/player/sandbox.tsx` |
| The replica renderer | `src/components/walkthrough/player/replica.tsx` |
| The guided pointer | `src/components/walkthrough/player/pointer.tsx` |
| The connected-ecosystem visualisation | `src/components/walkthrough/player/ecosystem.tsx` |
| The look | "INTERACTIVE WALKTHROUGHS" in `src/app/globals.css` |
| The library in Settings | `src/components/settings/walkthrough-library.tsx` |

**Loading.** Every page carries only the provider and the button (a few KB). The
player is a separate chunk, loaded with React's `lazy` and downloaded only when a
walkthrough is about to open; the button and the provider warm it on hover,
focus or a pending first-use. It reuses the feature tour's motion primitives
(`src/components/tour/kit.tsx`: `WordReveal`, `Aurora`, `useFocusTrap`,
`useReducedMotion`) and `framer-motion`'s `motion`/`AnimatePresence`, which the
app already loads.

## Accessibility and theme

- A dialog named "… walkthrough"; the app behind it is inert; Tab is trapped;
  focus is restored to the opener on close; each step is announced (`aria-live`).
- Keyboard: arrows move between steps, Space pauses, Escape closes; the app's own
  shortcuts (⌘K) wait until it's closed.
- Reduced motion: no pointer travel or typing, every value placed at once, and
  nothing moves on or closes by itself. The speed control and Pause, which only
  drive motion, are hidden; the instructional content and every connection
  explanation stay.
- The closing step's countdown is announced when it arrives, so a screen reader
  user knows the walkthrough will close and how to keep it open.
- The instructional overlay uses a consistent cinematic treatment on the theme's
  own backdrop; the demonstrated form keeps the person's theme. Verified on
  Lavender, Light and Dark, with Reduce transparency and reduced motion.

## The How to fill button

Each page with a walkthrough has a **How to fill** button of its own, beside
the page's title. The words are spelled out on every screen size, since an
abbreviation would leave people guessing. It opens the walkthrough for that
page (Goals on Goals, Revision on Revision) and carries a dot until the
walkthrough is watched. `PageHeader` places it first among the page's
actions; Home has it in Your World, beside its title, where it opens Home's
own walkthrough (Project GENESIS; Daily Capture's is opened from Daily
Capture), and a journal day beside Edit. It is not in the shared top bar, so it reads as part
of the page it explains.

A page with no walkthrough (Study Heatmap, Settings, Announcements) has no
button, so it never opens something irrelevant. Daily Capture has its own
How to fill control inside the popup, which opens the Daily Capture
walkthrough. (It was called "HTF" in the top bar before.)

Its mark shows what it does before it's read: a clipboard whose form fills
itself in on a 3.6-second loop. The first line writes itself, then the second,
then a tick lands in the accent, and the form clears and starts again — the
same order a person fills a form in. The mark is an SVG
(`src/components/walkthrough/htf-glyph.tsx`) and the motion is CSS
(`.htf-glyph` in `globals.css`), drawing each stroke with a dash, so it costs no
JavaScript while it plays. It pauses while the walkthrough it opened is
showing. With Reduce motion it doesn't move and shows the filled form. Search,
the Settings library and the offer card use the same mark, still.

Its accessible name starts with the visible label: "How to fill the form on
this page" ("How to fill this form" in Daily Capture), with "(new)" while the
dot shows (WCAG 2.5.3). Searching for "how to fill", "walkthrough" or the old
"htf" finds it in search.

`tests/e2e/accounts.e2e.mjs --web-route-smoke` checks, at 390 and 1280 px on
every signed-in page, that the button is on the page beside the title, that
the words "How to fill" show in full, that pages without a walkthrough have
none, and that the shared top bar has none.

## On a phone

The player is laid out for phones first:

- **Touch sizes.** On a touch screen every control in the player's top and
  bottom bars is 44 px tall, and each chapter dot at least 24 px wide (the
  dots share the width the bar leaves, so eight fit at 320 px). The How to
  fill button itself is 44 px tall on a phone, 40 px from 640 px.
- **Top bar.** Below 400 px the logo gives its room to the chapter dots and
  "Learn later"; the speed control moves to the bottom bar, beside Play.
- **Bottom bar.** Below 640 px "Study · 2 of 8 · Closes in 9s" has a line of
  its own above Back, Play, the speed and Next, instead of wrapping into
  three lines between them.
- **The form.** The replica's section tabs (Daily Capture) drop their icons
  below 640 px, like the real ones, so "Study", "Life", "Goals" and "Habits"
  show whole.
- **A phone on its side** (at most 500 px tall, landscape; the `short:`
  variant in `tailwind.config.ts`): the caption sits beside the form instead
  of above it, and the bars and type tighten, so the form keeps most of the
  height (290 px of 390 instead of 110).

The same route sweep opens the walkthrough on Home, Goals and Sleep at
320×568, 390×844 and 844×390 and checks every step, paused: the touch sizes,
nothing past the screen's edges, the form keeping at least a third of the
height, and the section names whole.

## Adding a walkthrough

1. Add an entry to `WALKTHROUGHS` in `registry.ts` (id, version, routes, forms,
   the last step's action).
2. Add a replica schema to `REPLICAS` in `schema.ts`, composed of fields with
   `data-demo` ids and the real form's labels and options.
3. Add field contracts to `contracts.ts` so the contract test holds it to the
   real form.
4. If it reveals a connected ecosystem, compute its outcomes in `outcomes.ts`
   using the real domain functions — never a hardcoded result.
5. Add the chapters and scene script to `definitions.ts`. End on a closing
   step, and don't make a step wait for Next, so playing it through reaches the
   close (`tests/walkthroughs.test.ts` checks both).
6. Register its page route (`walkthroughForPath`) and/or its form (the form
   calls `registerForm`).
7. Look at it in Lavender, Light and Dark, on desktop, tablet and phone, and with
   reduced motion (`node scripts/walkthrough-shots.mjs` against a dev server
   captures evidence).

See the [coverage matrix](interactive-walkthroughs-coverage.md) for what every
entry surface has, and [the connected ecosystem](connected-ecosystem.md) for the
relationships the walkthroughs animate.
