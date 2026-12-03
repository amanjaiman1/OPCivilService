# Project FLOW — capability coverage

Every capability Echo and Focus had before the redesign, and where it is now. The engines
(`src/lib/echo`, `src/lib/focus`), the controllers, the release gates (`productionExecution`
stays `false`, Echo stays demo-only) and the database are unchanged. Only presentation changed.

Each row is exercised by the e2e suites (`tests/e2e/echo.e2e.mjs`, 25 scenarios; `tests/e2e/focus.e2e.mjs`,
15 scenarios). Some rows are also covered by the unit tests in `tests/flow-echo.test.ts` and `tests/flow-focus.test.ts`.

## Echo

| Capability | Before | Now (stage · where) | Test id |
| --- | --- | --- | --- |
| Open from the dock's left sector (demo only) | wheel | unchanged | `wheel-echo` |
| Nothing loads, listens or downloads on open | yes | unchanged; e2e asserts no workers and no getUserMedia on open | — |
| Typed entry (English, Hindi, Hinglish) | Type tab | Tell · "Start typing" / "I'd rather type" | `echo-choose-typed`, `echo-transcript-text` |
| Examples from the student's own subjects and books | — | Tell · chips under the orb and the box | `echo-example` |
| Voice: device check, model offer with exact size | Speak tab | Tell · "Enable voice" → "Speak instead of typing" card; size at a glance, every fact under "More information" | `echo-choose-voice`, `echo-model-offer`, `echo-model-size` |
| Download only on a press; SHA-256 checks; cancel | yes | Tell · "Download and enable voice", progress, Cancel | `echo-install`, `echo-installing`, `echo-install-cancel` |
| Record, pause, resume, cancel, stop | yes | Tell · the orb (one press target) and the recording controls | `echo-orb`, `echo-pause`, `echo-resume`, `echo-cancel-recording`, `echo-stop` |
| Live level, microphone indicator | yes | Tell · orb `--level`, waveform, header "Microphone on/off" | `echo-mic-indicator` |
| Mic off on close, navigation, hidden page, pagehide | yes | unchanged (e2e) | — |
| Transcript review and editing, spoken repairs shown | yes | Tell · "Did I get that right?", repairs highlighted in the box | `echo-transcript`, `echo-repairs` |
| Record more / record again | yes | Tell · subtle actions under the words | `echo-add-voice`, `echo-record-again` |
| Health and diary permissions, per sitting | inline in review | Review · one screen per permission, "Not now" leaves that change out | `echo-permission-*`, `echo-allow-*`, `echo-decline-*` |
| Clarifying questions (engine options only) | on the card | Review · one question at a time; Back; "Leave this change out"; "Review them without the rest" | `echo-question`, `echo-options`, `echo-skip-question`, `echo-skip-all`, `echo-question-back` |
| Personal words (aliases) | yes | Review · offer after a pick; Settings list and reset | `echo-alias*`, `echo-personal-words` |
| Every change with before/after, tick to include | yes | Review · grouped by module, one card per change, badge for the kind of change | `echo-proposal*` |
| Changes that can't be saved, with the reason | mixed in | Review · "Not included" section | `echo-excluded` |
| Repeat detection ("said twice") | yes | Review · notice; Save blocked until confirmed | `echo-repeat`, `echo-repeat-confirm` |
| Focus overlap note | yes | Review · on the card, new wording, never removes the change | `echo-focus-overlap` |
| One explicit Save, pointer or keyboard only | Save | Review footer · "Confirm and save N changes" | `echo-save` |
| Approval expiry (15 min) and refresh | yes | Review footer · "Your review needs refreshing…" + "Refresh review" | `echo-expiry`, `echo-prepare-again` |
| Outcome said as far as verified | yes | Done · "Your progress is recorded." / partial / failed / pending; rows per change | `echo-outcome*` |
| Retry the rest after a partial save | yes | Done · "Review remaining changes" | `echo-retry-rest` |
| Settings: model check, remove, personal words | yes | Settings (header button) | `echo-settings*`, `echo-model-check`, `echo-model-remove` |
| Walkthrough ("How to use Echo") | yes | header; replica and steps rewritten for the new screens (version 2) | — |
| Signed-in accounts get no Echo | yes | unchanged (e2e) | — |

## Focus

| Capability | Before | Now (stage · where) | Test id |
| --- | --- | --- | --- |
| Four modes | radio list | Choose · four cards: Quick focus, Deep concentration, Set my own time, Study freely | `focus-mode-*` |
| Lengths, presets, custom minutes | form | Choose · on the card's plan (countdown) or under "Customise session" | `focus-minutes` |
| Breaks, long breaks, rounds, auto-break | form | Choose · "Customise session" | `focus-cycles` |
| Subject, topic, roadmap activity, objective | form | Choose · subject in the plan panel; topic, activity, objective under Customise | `focus-subject`, `focus-topic`, `focus-roadmap`, `focus-objective` |
| Plan validation | inline | Choose · the problem shown at the Start button; Customise opens to the field | `focus-plan-problem` |
| Timeline preview | yes | Choose · plan panel | `focus-timeline` |
| Clock-measured timing, refresh-safe | yes | unchanged (e2e) | — |
| Pause/resume, break, skip break, next round, finish | buttons | Focus · one primary from `allowedActions()`, the rest secondary | `focus-pause`, `focus-resume`, `focus-break`, `focus-skip-break`, `focus-continue`, `focus-finish` |
| Extend (+5/+10/+15) | yes | Focus · "Add time" chips | `focus-extend-*` |
| Distractions (categories + note) | yes | Focus · "Something distracted me" panel | `focus-distraction*` |
| Discard with confirmation | yes | Focus · quiet "Discard" + confirm dialog | `focus-cancel` |
| Minimise to the dock pill, across pages | yes | unchanged; pill shows phase dot (and subject at ≥900 px) | `focus-minimized` |
| Interruption after 30 min unseen | yes | Focus · same choices | `focus-interrupted*` |
| Summary, journal credit with before/after | yes | Accomplish · "Another step forward."; "Add N minutes to Journal" / "Keep in Focus history only" in the footer | `focus-summary`, `focus-credit-confirm`, `focus-credit-keep` |
| Verified credit status | yes | Accomplish · status line, never claims more than verified | `focus-credit-status` |
| Delete a session | yes | Accomplish · quiet link | `focus-delete` |
| History, insights, settings | tabs | header buttons, secondary to the session | `focus-history`, `focus-insights`, `focus-settings` |
| Full screen | yes | header | — |
| Walkthrough | yes | rewritten for the new screens (version 2) | — |
| Accounts isolated from each other | yes | unchanged (e2e) | — |
