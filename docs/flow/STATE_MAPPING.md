# Project FLOW — state mapping

The stage is worked out from the controller's state by pure functions in
[`src/components/echo/presentation.ts`](../../src/components/echo/presentation.ts) and
[`src/components/focus/presentation.ts`](../../src/components/focus/presentation.ts), unit-tested in
`tests/flow-echo.test.ts` and `tests/flow-focus.test.ts`. The workspaces keep only screen choices:
skipped questions, declined permissions and "editing the words", keyed by `requestId:revision`, so a
new request starts clean.

## Echo: `echoStage(state, previous, editing)`

| Controller state (in this order) | Stage |
| --- | --- |
| a finished save (`save.phase` not `saving`, `voice.state` `done`) | **Done** |
| `editing` while `proposed` and not saving ("Edit my words") | **Tell** |
| a contract while `proposed`, `executing` or `done` | **Review** |
| `proposing` when the previous stage was Review or Done (re-reading after an answer, retrying the rest) | **Review** (shows "refreshing") |
| anything else | **Tell** |

### Tell: `tellStep(state, voiceOffered)`

| Voice / engine state | Step | Orb label · primary |
| --- | --- | --- |
| `proposing` | `interpreting` | "Reading it…" |
| `recording` / `paused` while the microphone is being asked for | `requesting` | "Waiting for the microphone" |
| `recording` | `listening` | "Stop" · Pause, Cancel |
| `paused` | `paused` | "Resume" |
| `transcribing` | `transcribing` | "Writing it out…" |
| words to check, voice mode | `transcript` | "Did I get that right?" · "Review changes" |
| words or typing, typed mode | `compose` | "What did you accomplish?" · "Review changes" |
| no mode chosen, voice offered | `welcome` | "Enable voice" · "Start typing" |
| voice mode, microphone error | `mic-error` | "Try again" when a retry can help · "Type instead" |
| engine `idle` / `probing` | `voice-check` | "Checking this device…" |
| engine `not_installed` / `install_failed` | `voice-setup` | "Speak instead of typing" · "Download and enable voice" |
| engine `installing` | `voice-download` | progress · Cancel |
| engine `loading` | `voice-preparing` | "Preparing voice…" |
| engine `load_failed` | `voice-failed` | the reason · retry, check files, or type |
| engine `unavailable` | `voice-unavailable` | the reason · "Start typing" |
| engine `ready` | `voice-ready` | "Voice is ready" + "Start recording" right after a download, else "Start speaking" · "I'd rather type" |

### Review: `reviewStep(state, choices)`

Worked out again after every answer, in this order:

1. `proposing` or no contract → `refreshing`
2. `contract.refused` → `refused` ("Echo can't record this" · "Edit my words")
3. each permission a change waits on and not declined (health, then diary) → `permission`
4. each question (`questionsOf`: not approvable, has engine options or needs info) not skipped → `question`
5. otherwise → `changes`: the cards and the footer "Confirm and save N changes"

### Done: `outcomeView(save, contract, demo)`

| Report | Step | Title |
| --- | --- | --- |
| save failed / refused before writing | `failed` | "Nothing was saved" |
| nothing to do, or only already recorded | `nothing` | "Already recorded" |
| some applied, some not | `partial` | "Some changes were saved. Let's review what remains." |
| none applied | `failed` | "Nothing was saved" |
| applied, some waiting to sync | `pending` | "Saved on this device" |
| all applied | `success` | "Your progress is recorded." (check mark only here) |

In the evidence run, the partial outcome came from a real save across midnight, which held back the changes the device dates (`partially_applied`). The failed outcome came from Echo's save lock being held, as a save in another tab would hold it (`refused`).

A signed-in account's save (`report.atomic`, added with the Echo & Focus release) is the server's: every change in it went in together, or none did (`accountView`). What is in is what the server saved, read back or not:

| Report | Step | Title |
| --- | --- | --- |
| no answer from the server (`commit_unconfirmed`) | `unconfirmed` | "Not confirmed yet" (Check again reads the account first) |
| the server took none of it | `failed` | "Nothing was saved", with the server's reason |
| some in, some left out before the server | `partial` | "Some changes were saved. Let's review what remains." |
| saved by an earlier try (`replayed`) | `nothing` | "Already recorded" |
| saved; a record read back differently (`conflicted`) | `attention` | "Saved, but a record changed at the same time" |
| saved; read-back didn't come | `pending` | "Saved to your account" |
| saved and read back | `success` | "Your progress is recorded." |

Proven in `tests/flow-echo.test.ts` and, on the real save path, in `tests/e2e/release.e2e.mjs` (screenshots in `docs/echo-focus-release/evidence/`).

## Focus: `focusStage(active, summaryId)`

| Session | Stage |
| --- | --- |
| none, no summary | **Choose** |
| `isActiveState(state)` | **Focus** |
| ended, its summary open | **Accomplish** |

### Focus: `livePhase(state)` → `primaryAction` / `phaseMessage`

| Engine state | Phase | Primary | Message |
| --- | --- | --- | --- |
| `running` | focusing | Pause | — |
| `paused` | paused | Resume | "Paused time never counts." |
| `break_running` | break | Pause break | "Break time is never added as study." |
| `break_paused` | break-paused | Resume break | same |
| `awaiting_break`, Pomodoro | interval-complete | Take a break | "Your focus interval is complete." |
| `awaiting_break`, other modes | interval-complete | Finish session | "Your planned time is complete." |
| `awaiting_next_cycle` | next-round | Start next round | "Ready for the next round?" |
| `interrupted` | interrupted | (choices: resume, finish, keep) | the interruption's own wording |

Secondary actions (`secondaryActions`) are whatever else `allowedActions()` permits: Finish, Break now or Take a break, Skip the break or End the break. Extend, distraction and Discard appear only when the engine allows them.

### Accomplish: `creditStatus(record, mode)`

`none` → "Not yet added to your Daily Journal" (with the footer decision). `kept` → "Kept in Focus history only".
`applied` → demo / this device / waiting to sync. Verified only after a fresh read of the cloud copy.
