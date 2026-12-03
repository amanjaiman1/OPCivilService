# Project FLOW — final report

Echo and Focus were redesigned around one guided path each: Echo goes **Tell → Review → Done**, Focus goes
**Choose → Focus → Accomplish**. Each stage shows one primary action and hides detail until it's needed.
No capability was removed. The engines, controllers, release gates (`productionExecution` is still
`false`; Echo is still demo-only), the database and the dependencies are unchanged.

- Audit of the old screens: [UX_AUDIT.md](UX_AUDIT.md)
- Where every capability lives now: [CAPABILITY_COVERAGE.md](CAPABILITY_COVERAGE.md)
- Shared components and rules: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)
- Engine state → stage → screen: [STATE_MAPPING.md](STATE_MAPPING.md)

## What changed

**Echo**
- The first screen asks one question, "How was your study day?". It offers one orb ("Enable voice", or "Start speaking" once voice is ready), "Start typing", and examples drawn from the student's own subjects and books.
- Voice setup is one card, "Speak instead of typing". The size is shown at a glance; every other fact is under "More information". Nothing downloads until Download is pressed.
- Review asks one thing at a time: each permission, then each question (engine options only, with "Leave this change out" and "Back"). Then it shows the changes, grouped by module, each card marked with the kind of change. "Confirm and save N changes" sits in a footer that never scrolls away.
- Done says how far the save went: "Your progress is recorded." (check mark only here), "Some changes were saved. Let's review what remains.", "Nothing was saved", "Saved on this device".

**Focus**
- Choose shows four mode cards: Quick focus, Deep concentration, Set my own time, Study freely. The plan, its timeline and the subject are on one panel, the rest is under "Customise session", and "Start focusing" is pinned to the footer.
- Focus shows the clock, one primary action taken from what the engine allows, quieter secondary actions, "Something distracted me" and Discard. History, Insights and Settings moved to the header.
- Accomplish opens with "Another step forward." and asks "Add this study time to your Daily Journal?", showing the Previous and After adding values. The footer offers "Add N minutes to Journal" and "Keep in Focus history only".

**Shared:** `src/components/flow/` (stage, heading, steps, footer, focus handling, keyboard inset, reveal, motion tokens).
**Walkthroughs:** the Echo and Focus replicas and steps were rewritten for the new screens (version 2, so returning students see them again).

## Verification (run in this sandbox, Chromium)

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | pass |
| `npx eslint src` | pass |
| `npm run check:classes` | pass (640 files) |
| `npm test` | **997 / 997** (including 38 new tests in `tests/flow-echo.test.ts` and `tests/flow-focus.test.ts`) |
| `npm run test:e2e:echo -- --no-build` | **25 / 25** scenarios (typed, questions, permissions, expiry, repeat, Focus overlap, voice download + SHA-256, recording, pause, mic off on close/navigation/hide/pagehide, refused mic, corrupt file, signed-in accounts get no Echo) |
| `npm run test:e2e:focus -- --no-build` | **15 / 15** scenarios (countdown from the clock, pause, minimise across pages, refresh, credit verified in the cloud copy, history, insights, interruption, Daily Capture/Help/Escape/Alt+N, all four themes, account isolation, phone) |
| `npm run test:e2e:dock -- --no-build` | 18 / 18 |
| `npm run test:e2e:theme -- --no-build` | 16 / 16 |
| `scripts/flow/evidence.mjs`, fit | **124 / 124** screens: workspace inside the window, nothing scrolls sideways (all states, 4 themes, widths 320–1920, 375×667, 1280×720) |
| `scripts/flow/evidence.mjs`, reach | **46 / 46**: the primary action is on screen without scrolling at every width checked |

The Echo and Focus e2e suites ran on the build before the last change, a CSS rule for windows of 359 px
or narrower (Focus header spacing); the evidence run used the final build. Dock and theme ran earlier,
before the review-card and footer refinements, which touch only Echo and Focus markup and styles.

## Interaction counts

| Task | Before | After |
| --- | --- | --- |
| Echo, typed entry of the mandatory sentence, from the open workspace | 4 presses | 4 presses: Start typing, Review changes, Allow health readings, Confirm and save. The permission is now its own screen instead of a card in the list. |
| Focus, start a session | 1 press; not visible without scrolling at 390×844 | 1 press; visible without scrolling at every width from 320 to 1920 and at 375×667 |
| Focus, finish and add to the journal | 2 presses | 2 presses; the button names the minutes ("Add 25 minutes to Journal") |

The press counts stayed the same. The gains are what each screen asks the student to look at, and that the next action is always in view.

## Evidence

- Before: [`evidence/before/`](evidence/before/) (40 screenshots of `524f376`).
- After: [`evidence/after/`](evidence/after/), captured from the final build by [`scripts/flow/evidence.mjs`](../../scripts/flow/evidence.mjs):
  - every stage at 1440×900 and 390×844: Echo `echo-01`…`echo-16`, voice `voice-01`…`voice-08`, Focus `focus-01`…`focus-21`
  - `themes/`: Echo landing, review and success, and Focus choose, running and summary, in Lavender, Light, Dark and Crimson Liquid Glass, on desktop and phone
  - `widths/`: Echo landing and review, Focus choose and running, at 320, 375, 390, 430, 768, 1024, 1280, 1440 and 1920 px
  - `video/`: Echo typed journey (desktop, phone), Echo voice journey (desktop), Focus journey (desktop, phone), recorded by Playwright
  - `checks.json`: every fit and reach result
- The partial and failed saves are real, not mock-ups. A save across midnight held back the changes the device dates (`partially_applied`). Echo's save lock was held, as a save in another tab would hold it, so the save was refused before anything changed (`refused`).
- Voice ran with the real Whisper base model (int8), served from the local copy, and Chromium's fake microphone playing a committed clip.

## Not done or not verified

- **Other browsers:** Firefox and WebKit aren't installed here, so they weren't run. Every result above is Chromium.
- **People:** no usability testing with students was done. The audit is an expert review.
- **Other e2e suites:** the `--off` and `--voice-off` Echo builds and the loaders, popups and home suites weren't run.
- **Performance:** no profiler measurements were taken. Two structural changes reduce rendering work: only the Focus readout re-renders each second, and Echo's level is a CSS variable, so speech doesn't re-render React.
- **Real devices:** the on-screen-keyboard handling (`useKeyboardInset`) was tested only through emulated viewports, not on a real phone.
