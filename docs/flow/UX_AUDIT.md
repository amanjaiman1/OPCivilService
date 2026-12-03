# Project FLOW — UX audit of Echo and Focus (before the redesign)

Baseline: `main` at `524f376`, the interactive demo of a local build, Chromium, 1440×900 and 390×844.
Screenshots: [`evidence/before/`](evidence/before/) (40 images, captured by [`scripts/flow/baseline.mjs`](../../scripts/flow/baseline.mjs)).
This audit is an expert review of those screens. No usability study with students was run.

## Echo

| Area | What the baseline showed | Evidence |
| --- | --- | --- |
| First use | Mode switch, model facts, privacy notes, a typed box and an empty review column were all on screen before the student had said anything. Two columns competed for attention, and neither said what to do first. | `echo-first-use-*.jpg` |
| Voice offer | The model's size, licence, device and storage facts were shown at once, before the student knew why voice needed a download. | `echo-voice-offer-*.jpg` |
| Typing | "Read it" did not describe its result. The words and the (empty) review sat side by side, so the screen looked unfinished. | `echo-typed-empty-*.jpg` |
| Permissions | The health permission appeared inline in the review, between change cards, so it read as one more card rather than a decision. | `echo-review-health-asks-*.jpg` |
| Questions | A question ("which record?") was answered on its card, mixed in with ready changes. Several open questions meant scanning the list for them. | `echo-clarification-*.jpg` |
| Review | Dense cards. Before/after values, badges, reasons and links all had the same weight. On a phone, Save was below the fold. | `echo-review-*.jpg` |
| Done | The headline counted changes ("6 changes recorded in the demo") and did not close the task. | `echo-outcome-*.jpg` |

## Focus

| Area | What the baseline showed | Evidence |
| --- | --- | --- |
| Setup | Mode, length presets, subject, topic, roadmap activity, objective and break settings were all in one long form. "Start" was below the fold on a phone (390×844: not visible without scrolling). | `focus-setup-*.jpg` |
| Navigation | Session, History, Insights and Settings were tabs of equal weight, so the session read as one tab among four. | `focus-running-*.jpg` |
| Running | Pause, finish, break, extend, distraction and discard were all buttons of similar weight. Nothing marked the one action that mattered next. | `focus-running-*.jpg`, `focus-paused-*.jpg` |
| Summary | The journal decision was one block among several, and its buttons didn't say how many minutes would be added. | `focus-summary-*.jpg` |
| Interruption | The interruption screen was clear about what happened. It was kept as it was. | `focus-interrupted-*.jpg` |

## Baseline counts (from `baseline.mjs`)

| Task | Presses | Notes |
| --- | --- | --- |
| Echo, typed, mandatory sentence, from the open workspace | 4: Type, Read it, Allow health readings, Save | |
| Focus, start a session | 1: Start | Start visible without scrolling: 1440×900 yes, 390×844 **no** |
| Focus, finish and add to the journal | 2: Finish, Add to the journal | |

## Principles taken into the redesign

1. One stage at a time, named the same way everywhere: Echo **Tell → Review → Done**, Focus **Choose → Focus → Accomplish**.
2. One primary action per stage. Secondary actions are quieter (outline or subtle) and fewer.
3. Decisions are asked on their own screen, one at a time: permissions first, then questions, then the changes.
4. Facts appear when they are needed. The model's full details sit under "More information"; Focus's advanced settings sit under "Customise session".
5. The primary action stays in reach. It sits in a footer outside the scrolling area on every width.
6. No capability removed, no engine behaviour changed (see [CAPABILITY_COVERAGE.md](CAPABILITY_COVERAGE.md)).
