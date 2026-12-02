# Echo Phase 05: architecture

Phase 05 puts Echo into the app: the dock's left sector opens a workspace over any page, and changes execute against the interactive demo only.

## Layers, and what each page loads

| Module | Loaded | Role |
|---|---|---|
| `components/echo/echo-provider.tsx`, `availability.ts` | Every page (inside the app shell) | Whether Echo is offered here; `open()` for the dock. Imports nothing of the engine. |
| `components/echo/echo-runtime.tsx` | First time Echo is opened (`import()`) | Holds the controller for the account session; page-hide and page-leave rules |
| `components/echo/echo-workspace.tsx` and its parts | When the workspace renders (`import()`) | The UI |
| `components/echo/controller.ts` | With the runtime | Account runtime over the demo host, the `VoiceSession`, selection, saving, personal words |
| `components/echo/voice-engine.ts` | With the runtime; runs only when voice is chosen | Capability probe, model status, download worker, transcription worker |
| `public/echo-runtime/<hash>/` | Only when voice is used | Worker scripts, the audio worklet, ONNX Runtime's `.wasm` |

The shared First Load JS stayed at 104 kB.

## Reuse, not a second pipeline

The workspace drives the engine built in Phases 01 to 04: `EchoAccountRuntime` (propose, approve, execute, verify), `buildConfirmation()` (the `echo.confirmation/1` contract) and `VoiceSession` (recording, transcription, repairs, edits, repeat detection). Phase 05 extended `VoiceSession` with follow-up modes (`auto`, `append`, `fresh`), per-revision clarifications, live level and clipping, `requestingMicrophone`, `following` (the draft a recording adds to) and retry after a partial save.

## The app shell

`app-shell.tsx` mounts `EchoProvider` per account (`key=echo-<account>`), so an account switch or sign-out unmounts it and disposes the controller (microphone off, recognition cancelled, draft dropped). The shell passes Focus's busy state in as `focusActive`; Echo only displays it. While Echo's workspace is open, Popup Studio campaigns and the review invitation wait (`EchoBusy`).

## Data flow of one entry

1. Typed text or a transcript becomes the session's utterance. Every edit bumps its revision and drops proposals and answers.
2. **Read it** calls `runtime.propose()` with the permissions of this sitting and any clarifications.
3. `buildConfirmation()` turns the result into the review. All approvable changes start ticked; ticking adds prerequisites, unticking removes dependants.
4. **Save** (pointer or keyboard only) calls `session.approve()` then `runtime.execute()`.
5. The execution report is shown per change through `outcomeOf()`.

See also [FEATURE_AVAILABILITY.md](FEATURE_AVAILABILITY.md), [DEMO_ISOLATION.md](DEMO_ISOLATION.md), [SPEECH_RUNTIME_HOSTING.md](SPEECH_RUNTIME_HOSTING.md), [WORKSPACE_UX.md](WORKSPACE_UX.md).
