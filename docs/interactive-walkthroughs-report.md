# Interactive walkthroughs — engineering report

The immersive interactive walkthrough system is built, verified and green. It
replaces the application-wide feature tour and the static Entry Guide with a
short, animated, per-form walkthrough that teaches each entry surface by showing
the real form fill itself in, simulating the save, and revealing the records
that saving truly changes — all on a synthetic example account in an isolated
sandbox that can never touch a person's data.

This is the delivery report. Architecture is in
[interactive-walkthroughs.md](interactive-walkthroughs.md); surface-by-surface
coverage is in
[interactive-walkthroughs-coverage.md](interactive-walkthroughs-coverage.md).

## Status at a glance

| Check | Result |
| --- | --- |
| `tsc --noEmit` | exit 0 |
| `npm run lint` | clean |
| `npm run check:classes` | clean, 392 files |
| `npm test` | **393 pass, 0 fail** (35 walkthrough-specific) |
| `npm run build` | success; first-load JS shared by all **104 kB**, unchanged |
| Playback in a browser | 17 of 17 checks pass (half speed, plays through and closes itself, Pause, reduced motion) |
| Save on the stage | 11 of 11 checks pass (five walkthroughs, desktop and phone, 2× and 0.5×) |

## The twenty points

### Scope and removal

1. **The old surfaces are gone.** The application-wide feature tour and the
   static Entry Guide — button, overlay and data — are deleted:
   `src/components/tour/{feature-tour,chapters,demos,tour-provider,tour-button,entry-guide,entry-guide-button,guide-example}.tsx`,
   `tour-data.ts`, `tour-context.ts`, and `src/lib/{entry-guides,tour}.ts`. Only
   the reusable motion primitives survive, in `src/components/tour/kit.tsx`, now
   shared by the player. No "Entry Guide" button and no generic tour remain in
   the shell.

2. **Every entry surface has its own walkthrough.** Nineteen walkthroughs are
   registered in `src/lib/walkthroughs/registry.ts`, one per entry form: Daily
   Capture, Daily Journal, Goals, Habits, Roadmap, Subject Progress, Revision,
   My Health, Sleep, Mock Analytics, Current Affairs, Library, Mistake Tracker,
   Personal Diary, Performance Review, Study Coach, Knowledge Graph, Help &
   feedback, and Review DoOrDie. The coverage matrix maps each to its route and
   form.

3. **Daily Capture is the flagship.** Eight chapters — Understand, Study, Plan
   and revision, Goals, Habits, Life, Save + connected ecosystem, Ready —
   demonstrate the full day entry and its downstream reach (`dailyCapture` in
   `src/lib/walkthroughs/definitions.ts`). It is the one form that auto-launches
   over its own popup, with the player making the popup inert while it plays and
   returning it untouched.

### What a person sees

4. **The real form, not a picture of it.** The player renders a replica of each
   form from a schema (`src/lib/walkthroughs/schema.ts`) using the app's own form
   primitives (`player/replica.tsx`). A guided pointer opens pickers, types
   values and ticks boxes (`player/pointer.tsx`). The contract test
   (`tests/walkthroughs-contract.test.ts`) holds every replica's labels and
   options to the real form's source, so a renamed field fails CI rather than
   drifting silently.

5. **Realistic civil-services examples.** The demonstration runs on one made-up
   aspirant's records — History and Polity hours, the Mauryan Empire, Fundamental
   Rights on the revision queue, a 30-hour weekly goal — built by `demoWorld`
   (`src/lib/walkthroughs/fixtures.ts`), dated around today, every id prefixed
   `demo-`.

6. **The save is simulated and clearly marked.** Each save step activates the
   real Save control, tagged "Simulated", and writes nothing — the save action's
   `result` is applied only to the in-memory sandbox.

7. **The connected ecosystem is animated.** After the save, the entry flows to
   each module it touches, revealed one link at a time with a before and an after
   and a kind label — automatic, conditional (with its condition stated),
   explicit/your-choice, derived/worked-out, or manual/your-next-step
   (`player/ecosystem.tsx`). Daily Capture shows Subject Progress, Revision, My
   Habits, Short Term Goals, Roadmap, Performance Review, My Health and Daily
   Journal.

8. **The outcomes are truthful.** Every "after" is computed by the same domain
   functions the app runs on a real save, over the example world
   (`src/lib/walkthroughs/outcomes.ts`): syllabus credit and the revision queue
   through `journal-effects.ts` and `topic-credit.ts`, the revision ladder
   through `applyRevision`, weekly targets through `applyWeeklyTargets`, goal
   progress through `computeGoalProgress`. The figures a form itself displays
   come from the same code: the goal form's live reading from
   `computeGoalProgress`, the mock form's score from `normalizeMockSections`
   with its negative marking. The diagram cannot promise an effect the app does
   not produce; `tests/walkthroughs.test.ts` recomputes the headline numbers
   (goal percentage, next revision interval, mock score), and replays each
   study walkthrough's script to check that its reveal is worked out for the
   hours, topic and revision pass the form actually demonstrated, and that the
   closing recap quotes the same figures as the reveal.

### Safety and control

9. **It never mutates user data.** Replicas render against an in-memory
   `SandboxProvider` (`player/sandbox.tsx`) with no code path to the store, sync,
   Supabase, Storage, the network or push. `tests/walkthrough-isolation.test.ts`
   reads the source of the sandbox, replica, pointer, ecosystem, player and the
   whole pure content layer and fails if any of them imports a persistence or
   network module or makes such a call. The single legitimate write is progress,
   performed only by the provider and only to `profile.walkthroughs`.

10. **It never traps the person.** Playback is theirs throughout: Back, Next,
    Pause, Replay, chapter navigation, a speed control, Learn later and Close,
    plus arrow/Space/Escape keys. The dialog traps Tab, restores focus to the
    opener on close, and a replay opened over a live form leaves that form's
    values, draft and date untouched. It plays at half speed by default (the
    control steps 0.5×, 1×, 1.5×, 2×), every step moves on by itself, and the
    closing step counts down ("Closes in 12s"), then closes the walkthrough as
    watched without taking its closing action. Pause holds any step, the
    countdown included. The timings are pure, in
    `src/lib/walkthroughs/playback.ts`.

11. **It launches by itself on first use.** The first time a new account reaches
    an entry page or opens an entry form, its walkthrough rises full-screen with
    Learn later one tap away; existing accounts, materially changed versions and
    unfinished runs get a small non-blocking offer card instead. The decision is
    the pure `autoLaunchDecision` (`src/lib/walkthroughs/progress.ts`). It is
    suppressed in the public demo, during setup, over another overlay or an
    unsaved entry, during loading/error, after completion, for 12 hours after
    Learn later, and after once a visit; two walkthroughs never stack.

12. **Completion is per account and per walkthrough.** Progress lives in
    `profile.walkthroughs`, one `{ status, v, at, chapter? }` record per
    walkthrough, so finishing Goals never marks Journal seen. The record is
    written only on start, postpone or finish — never per frame.

13. **Replay is always available.** From the contextual **HTF** ("How to fill")
    button in the top bar, from "Walkthrough for this page" in search (⌘K /
    Ctrl K), and from the library in Settings → Interactive walkthroughs
    (`src/components/settings/walkthrough-library.tsx`). Daily Capture also has
    an HTF control inside its popup. The button's mark is a form that fills
    itself in on a loop (two lines, then a tick), so it shows what it does; it
    pauses while its walkthrough is open and stays still with Reduce motion.

14. **Progress persists and syncs.** It rides the profile through refresh,
    restart, sign-out/in, other devices and the installed PWA. When two devices
    disagree the merge keeps the further-along record — newer version, then
    completed > postponed > started, then later — so it never surfaces as a
    conflict (`walkthroughRecordOf` in `src/lib/sync/merge.ts`).

15. **The demo environment is fully isolated.** Beyond the no-persistence
    boundary, the world is synthetic and self-contained: one fixture, all
    `demo-` ids, no account record read or written. A re-offer happens only when a
    walkthrough's `version` rises for a real workflow change, not a reworded
    caption.

### Quality attributes

16. **Accessible, to WCAG 2.2 AA, with reduced motion honoured.** A labelled
    dialog, the app behind it inert, Tab trapped, focus restored, each step
    announced via `aria-live`, and keyboard control throughout. The closing
    step's announcement says it will close by itself and that Pause keeps it
    open. With reduced motion there is no pointer travel or typing and no
    autoplay: every value is placed at once, nothing moves on or closes by
    itself, and there's no speed control or Pause, while all instructional
    content and every connection explanation stay. Captured in
    `life-reduced-*`.

17. **Theme-compatible.** The instructional overlay uses a consistent cinematic
    treatment on the theme's own backdrop while the demonstrated form keeps the
    person's theme. Verified on Lavender, Light and Dark (`[data-surface="black"]
    .walk-root`), with reduced transparency; Dark captured in `subjects-dark-*`.

18. **Responsive.** One responsive player serves desktop, tablet and phone,
    captured at 1440×900, 1280×800 and 390×844 (`revision-mobile-*`, evidence in
    `docs/walkthroughs/evidence/`).

19. **Performance-neutral.** Every page carries only the provider and button (a
    few KB); the player is a separate chunk loaded with React `lazy` and warmed on
    hover, focus or a pending first-use. The production build's first-load JS
    shared by all is **104 kB — unchanged from before the feature** — confirming
    the player never enters the shared baseline. It reuses `framer-motion` and
    the existing tour kit, adding no new animation dependency.

20. **Tested, documented and verified.** 393 unit tests pass with zero failures,
    35 of them walkthrough-specific: 26 content/decision/outcome/playback tests
    (`tests/walkthroughs.test.ts`), 6 isolation tests
    (`tests/walkthrough-isolation.test.ts`) and 3 contract tests
    (`tests/walkthroughs-contract.test.ts`). The e2e suite
    (`tests/e2e/accounts.e2e.mjs`) opens the Revision walkthrough and asserts
    that no account record changes beyond its own progress and that focus is
    restored. It runs against the local mock Supabase and a production build,
    and passes: its 24 scenarios and phases 01 to 03, the walkthrough check
    being in phase 02. The admin suite keeps first-use walkthroughs away with
    the same test-only seam. Playback and the camera were checked
    in a browser against a dev server with one-off scripts (17 and 11 checks,
    all passing; see the coverage matrix). Documentation is the architecture
    guide, the coverage matrix and this report, with visual evidence captured
    by `scripts/walkthrough-shots.mjs`, which lets each walkthrough play by
    itself and keeps every step's last frame.

## What a reviewer can run

```bash
npx tsc --noEmit          # types
npm run lint              # eslint src
npm run check:classes     # opacity-scale guard
npm test                  # 393 unit tests, incl. walkthroughs/isolation/contract
npm run build             # production build; check shared JS stays ~104 kB

# visual evidence against a dev server (optional):
PORT=3100 npx next dev -p 3100            # in one shell
node scripts/walkthrough-shots.mjs        # ONLY=goals,capture,revision,subjects,life-reduced,htf (any of them)
```

## Deliberately out of scope

- **Help & feedback** and **Review DoOrDie** are reached from the Settings
  library, not auto first-use: the Help panel mounts above the provider so it
  cannot register for first-use, and the product-review walkthrough is kept from
  competing with the review-invitation popup.
- The screenshot harness drives the public demo, which pins its own theme; Dark
  is captured by setting the surface on the open player. This is a harness
  limitation, not a product one.
- Nothing is deployed. The work is delivered as a pull request into `main` for
  review.
