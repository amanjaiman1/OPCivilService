# Interactive walkthroughs — coverage matrix

Every entry surface in DoOrDie, the walkthrough that teaches it, and how it is
verified. All demonstrations run on the synthetic example world in the sandbox
(`src/lib/walkthroughs/fixtures.ts`), proven isolated by
`tests/walkthrough-isolation.test.ts`, so every row's **Data isolation** is
guaranteed by the same boundary. Desktop and mobile layouts, every theme and
the reduced-motion path are covered by one responsive player, spot-checked with
`scripts/walkthrough-shots.mjs` (evidence in `docs/walkthroughs/evidence/`).

## The main entry surfaces

| Entry surface | Walkthrough | Form coverage | Scenes | Connected modules shown | Auto first-use | Replay |
| --- | --- | --- | --- | --- | --- | --- |
| **Daily Capture popup** (`/journal?new=1`, the dock) | `daily-capture` | Study (subjects, hours, topics, revision tick), Weekly targets, Due revisions, Goals tab, Habits tab, Life tab, Save All Changes | 8 chapters: Understand · Study · Plan and revision · Goals · Habits · Life · Save + ecosystem · Ready | Subject Progress, Revision, My Habits, Short Term Goals, Roadmap, Performance Review, My Health, Daily Journal | Yes — first time the popup opens | HTF control in the popup; Settings library |
| **Daily Journal** (`/journal`, composer) | `journal` | Date, study rows, topics, revision checkbox, highlight, reflection | Fill it in · Save · Connected · Ready | Subject Progress, Revision, My Habits, Short Term Goals | Yes — first visit to `/journal` | HTF button; search; Settings |
| **Short Term Goals** (`/goals`, Project ASCEND, version 3) | `goals` | The Goal Studio: "What would you like to achieve?", what DoOrDie understood, "Here's how we'll track it" (name, target, time period, how progress moves), the review, Finish & create goal; the goal in focus and its workspace | Decide · Begin · Progress · Achieve | Short Term Goals, Home, Daily Capture (manual), Roadmap (link) | Yes — first visit to `/goals` | HTF button; search; Settings |
| **My Habits** (`/habits`, Project RHYTHM, version 3) | `habits` | The Habit Studio: "What would you like to do consistently?", what DoOrDie understood, "Here's your habit" (your habit, when, progress), how often, how it's tracked, Finish & build habit; Today's Rhythm, a check-off, an automatic habit, the Rhythm Calendar, rest days and pauses | Begin · Repeat · Recover · Continue | My Habits (auto), Daily Capture (manual), Home & Study Coach | Yes — first visit to `/habits` | HTF button; search; Settings |
| **Roadmap** (`/roadmap`, Project HORIZON, version 2) | `roadmap` | The Planning Studio: "How far ahead would you like to plan?", "What would you like to achieve?", the work, Finish planning; ticking work off; the review | Plan · Work and review · Connected · Ready | Roadmap (weekly targets), Performance Review | Yes — first visit to `/roadmap` | HTF button; search; Settings |
| **Subject Progress** (`/subjects`) | `subjects` | New subject (name, paper), add topic, status, confidence | Build it · Connected · Ready | Subject Progress, Revision (manual), Study Coach | Yes — first visit to `/subjects` | HTF button; search; Settings |
| **Revision** (`/revision`) | `revision` | Due item, Recalled/Forgot, next due | Revise · Connected · Ready | Revision (ladder), Subject Progress, My Habits | Yes — first visit to `/revision` | HTF button; search; Settings |
| **My Health** (`/wellbeing`) | `life` | Bedtime, wake-up, time asleep, quality, exercise, water | Log it · Connected · Ready | My Health, My Habits (conditional), Daily Journal | Yes — first visit to `/wellbeing` | HTF button; search; Settings |
| **Sleep** (`/wellbeing/sleep`) | `sleep` | Bedtime, wake-up, time in bed, actual asleep | Record · Connected · Ready | My Health (timeline), My Habits, Daily Journal | Yes — first visit to `/wellbeing/sleep` | HTF button; search; Settings |

## The lighter entry surfaces (concise, one chapter)

| Entry surface | Walkthrough | Form coverage | Connected modules shown | Auto first-use | Replay |
| --- | --- | --- | --- | --- | --- |
| **Mock Analytics** (`/mocks`) | `mocks` | Test name, type, attempted, correct, computed score | Mock Analytics, Short Term Goals, Study Coach | Yes | HTF button; Settings |
| **Current Affairs** (`/current-affairs`) | `current-affairs` | Headline, summary, category, tags, Prelims flag | Current Affairs, Short Term Goals | Yes | HTF button; Settings |
| **Library** (`/books`) | `library` | Title, author, total pages, current page | Library, Short Term Goals (conditional) | Yes | HTF button; Settings |
| **Mistake Tracker** (`/mistakes`) | `mistakes` | Subject, error category, topic, correct answer, takeaway | Mistake Tracker, Short Term Goals (conditional) | Yes | HTF button; Settings |
| **Personal Diary** (`/diary`) | `diary` | Title, body, tags, save-as-you-type | Nothing else (privacy), optional goal count | Yes | HTF button; Settings |
| **Performance Review** (`/performance-review`) | `performance-review` | Gathered figures, two reflection answers | Performance Review, Roadmap | Yes | HTF button; Settings |
| **Study Coach** (`/coach`) | `coach` | Evidence, proposed change, confirmed apply | Roadmap or Revision (manual), Study Coach | Yes | HTF button; Settings |
| **Knowledge Graph** (`/knowledge-graph`) | `knowledge-graph` | Topic, search, linked topic | Knowledge Graph, Subject Progress (no change) | Yes | HTF button; Settings |
| **Help & feedback** (panel) | `feedback` | Topic, message, technical details | — | No¹ | Settings library |
| **Review DoOrDie** (wizard) | `product-review` | Rating, headline, sharing permission | — | No² | Settings library |

¹ The Help panel mounts above the walkthrough provider, so it can't register for
first-use; the walkthrough is reached from the Settings library. ² A
product-review walkthrough is deliberately not auto-launched, so it never
competes with the review-invitation popup; it's reached from the Settings
library.

## Verification

| Dimension | How |
| --- | --- |
| Data isolation | `tests/walkthrough-isolation.test.ts` — the sandbox, replica, pointer, ecosystem, player and the whole content layer import nothing that persists or sends; the provider writes only `profile.walkthroughs`. `tests/e2e/accounts.e2e.mjs` opens the Revision walkthrough and asserts no account record changes beyond its own progress, and that focus is restored. |
| Outcome accuracy | `tests/walkthroughs.test.ts` recomputes the headline numbers via the real domain functions and asserts the walkthrough shows them (goal percentages, revision intervals, the goal form's live reading, the mock score). It replays the Daily Capture and Journal scripts and checks that each reveal is worked out for the hours, topic and revision pass the form demonstrated, and that the closing recap quotes the reveal's figures. Every connection has a kind, and conditionals state their condition. |
| Form fidelity | `tests/walkthroughs-contract.test.ts` holds each replica's labels to the real form's source; a renamed field fails the test. |
| First-use & replay | `tests/walkthroughs.test.ts` covers the launch/offer/none decision, per-account per-walkthrough progress, postponement, version changes and no-stacking. |
| Desktop / mobile / tablet | One responsive player; captured at 1440×900, 390×844 and 1280×800 (`docs/walkthroughs/evidence/`). |
| Themes | Lavender, Light, Dark via tokens plus `[data-surface="black"] .walk-root`; Dark captured in `subjects-dark-*`. |
| Accessibility & reduced motion | Dialog role, inert background, focus trap and restoration, `aria-live` step announcements (the closing step's says it will close and how to keep it open), keyboard controls; reduced motion places values at once and nothing moves on or closes by itself (`life-reduced-*`). |
| Playback | Half speed by default; every step moves on by itself, and the closing step counts down, then closes the walkthrough as watched; Pause holds any step. `tests/walkthroughs.test.ts` checks the speeds, how long the reveal stays, that every walkthrough ends on its closing step and that no step waits for Next. In a browser: Goals starts at 0.5×, plays every step and closes itself (53.6 s), with focus back on the HTF button; its first step takes 1.86× as long at 0.5× as at 1×; the closing step gives 12 s, says so to screen readers, stays open while paused and closes after Play; with reduced motion there's no speed control, Pause or countdown, and it stays open. The `goals-desktop-*`, `capture-desktop-*`, `revision-mobile-*` and `subjects-dark-*` frames come from walkthroughs left to play: each step at its last moment, then the closing step counting down. |
| Camera | Whatever the step's camera, a control the pointer touches is brought onto the stage with room around it. Checked in a browser for every walkthrough with a simulated save (Daily Capture, Journal, Goals, Habits, Roadmap), at 1440×900 and 390×844, at 2× and at the default 0.5×: the Save button shows "Saved (example)" on the stage, at least 24 px from its edge. |
| How to fill button | On the page beside its title, not in the top bar, and spelled out on every screen (it was "HTF" in the top bar until December 2026; the close-up file names below still say `htf`). Checked on every signed-in page at 390 and 1280 px, and the player on phones at 320×568, 390×844 and 844×390 (`accounts.e2e.mjs --web-route-smoke`). Named "How to fill the form on this page", starting with its visible label; the mark's loop plays, pauses while its walkthrough is open, and is still under reduced motion. Close-ups hold the loop at four moments (`htf-desktop-1` to `-4`), plus Dark, reduced motion, a phone and Daily Capture (`htf-*`). |

## Remaining limitations

- **Feedback and product-review** walkthroughs are reached from the Settings
  library, not auto first-use (see notes above).
- **Daily Capture** auto-launch opens over the popup on its first open; the
  player makes the popup inert while it plays and returns the untouched popup
  after.
- The screenshot harness (`scripts/walkthrough-shots.mjs`) drives the public
  demo, which pins its own theme; Dark is captured by setting the surface on the
  open player. This is a harness limitation, not a product one.
- The capture machine has no font with "→", which Poppins' Latin subset leaves
  to the system, so `subjects-dark-3` shows a box in "untouched → mastered".
  Phones and computers draw the arrow from their own fonts, as they do for the
  arrows elsewhere in the app.
