# Project Echo — Phase 03 Integration Guide

What Phase 03 must build to put voice in front of students, and what it
must keep.

## Keep

Everything in the Phase 01 guide's "What must not change", plus: the
microphone opens only on a gesture and closes on every exit; audio stays in
memory and is dropped after transcription; the worker never downloads and
never sees records; the transcript is shown and editable before the agents
run; approval is a pointer or keyboard action; the isolation test's three
openings (model store, capture) stay the only ones.

## Build

1. **A worker entry in the app.** Copy `lab/echo-lab/worker.ts`: bind
   `onnxruntime-web` (move it to `dependencies`, pinned, and update the
   isolation test in the same reviewed change) and serve its `.wasm` files
   from the app's origin.
2. **Headers.** Cross-origin isolation (COOP `same-origin`, COEP
   `require-corp` or `credentialless`) on the voice page for threads; check
   every third-party embed still loads. CSP: `wasm-unsafe-eval`,
   `worker-src 'self' blob:`, `connect-src` for the model host.
3. **Model hosting.** Mirror the pinned files on our own static host
   (`artifactUrl(entry, file, base)`), resolve the small/tiny licence
   question, and add the notices.
4. **One `VoiceSession` per signed-in session**, created with the account
   session's scope and generation; call `onAccountChanged()` from the
   account session's switch and sign-out paths, and `dispose()` on unmount
   and pagehide.
5. **UI**: the record button, level meter, the transcript editor, the
   repair question, the repeat confirmation, proposals with before → after,
   warnings and evidence (Phase 01 guide §2), and the low-score notice.
   Respect the Radial Command Dock, themes and navigation as they are.
6. **Model choice**: `recommendModel(report, language)` from the person's
   language setting; show size and ask before installing.
7. **Durable ledger and production target** (Phase 01 guide §3) before
   execution can be turned on.

## Before turning it on for anyone

- A real evaluation set of students' speech (with consent), Hinglish
  included, and the benchmarks re-run on it with a fresh held-out part.
- Device tests on a Mac, Windows, Android and iOS with the lab.
- Privacy review of [AUDIO_PRIVACY_AND_SECURITY.md](AUDIO_PRIVACY_AND_SECURITY.md).
- Start with English, typed fallback always visible.

## Tests to keep green

`npm test` (isolation, speech, client, models, voice session, benchmarks),
`npm run echo:bench`, `npm run test:e2e:echo-lab`, and an app-level e2e
once there is UI.
