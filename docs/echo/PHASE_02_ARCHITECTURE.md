# Project Echo — Phase 02 Architecture

Phase 02 puts a local speech recogniser in front of the Phase 01 engine.
Speech becomes text on the device; the text goes through the same nine
agents that typed input uses; nothing is applied without an explicit
approval of each proposal. Echo is still internal: no page, component or
route of the app uses it, and production execution stays off
(`ECHO_CONFIG.productionExecution: false`). The only way to try it is the
developer lab, a separate local app.

## The path of one utterance

```
 click "Record"                                         (a person, on the page)
   │
   ▼
 browser/capture.ts        getUserMedia({audio, video:false}) → AudioWorklet
   │  mono blocks at the device rate (48 kHz), in memory only
   ▼
 session/voice-session.ts  resample to 16 kHz, high-pass, bounded buffer (120 s)
   │                       voice activity (speech/vad.ts), level meter
   │                       partial windows while speaking (if the plan allows)
   │  on "Stop": windows of ≤ 30 s cut at pauses (speech/segmentation.ts)
   ▼
 speech/client.ts ──echo.speech/1──▶ browser/transcription-worker.ts (Web Worker)
   │                                  speech/whisper/{features,tokenizer,script,recognizer}.ts
   │                                  onnxruntime-web: WebGPU, or WebAssembly (SIMD, threads)
   │  ◀── segments: text, language, no-speech probability, score, timings
   ▼
 speech/merge.ts           windows joined, overlap removed; silence artefacts dropped
 session/corrections.ts    spoken repairs applied ("actually fifteen, not fifty")
   │  audio dropped here: only text remains
   ▼
 the person reads the transcript, can edit it, then clicks "Run the agents"
   │
   ▼
 EchoOrchestrator.propose  (Phase 01: language → context → entity → intent →
   │                        mapping → reconciliation → validation agents)
   ▼
 proposals shown; the person ticks the ones they want
   │
   ▼
 approve (pointer or keyboard only) → execute → verify   (Phase 01, synthetic accounts only)
```

## Modules

| Layer | Files | Runs where | Knows about accounts? |
|---|---|---|---|
| Capture | `browser/capture.ts` | page | no |
| Capability probe | `browser/capabilities.ts` | page | no |
| Model store and download | `browser/model-store.ts`, `models/installer.ts`, `models/manifest.ts` | page | no |
| Device plan | `models/capability.ts` | anywhere (pure) | no |
| Recogniser | `speech/whisper/*.ts` | worker (or Node for benchmarks) | no |
| Worker protocol and client | `speech/protocol.ts`, `speech/client.ts`, `browser/transcription-worker.ts` | page ↔ worker | no, only a generation number |
| Audio helpers | `speech/audio.ts`, `speech/vad.ts`, `speech/segmentation.ts`, `speech/merge.ts` | anywhere (pure) | no |
| Vocabulary | `speech/vocabulary.ts` | anywhere (pure) | only names, only if the person opts in |
| Voice session | `session/voice-session.ts`, `session/corrections.ts` | page | holds the scope (account id + generation) |
| Engine | Phase 01 (`agents/`, `orchestrator/`, `language/`, …) | page | yes |

Two rules hold the layers apart, and `tests/echo-isolation.test.ts` checks
both by reading the source:

- The engine never imports `browser/`. The worker imports only `speech/`,
  `models/` and the model store: it has no way to reach records, agents,
  the store or the session.
- Exactly three places may open something: `browser/model-store.ts`
  (one `fetch`, for model files, and Cache Storage), `browser/capture.ts`
  (the microphone). Nothing in `src/` imports a runtime package: the
  ONNX runtime is handed to the worker by its entry point (in the lab,
  `lab/echo-lab/worker.ts`).

## The recogniser

A minimal Whisper runner over `onnxruntime-web` 1.31.1, written for Echo
(`speech/whisper/`), with the multilingual Whisper models exported to ONNX
by onnx-community (int8 weights). It was chosen over transformers.js as a
dependency because transformers.js pulls in about 742 MB of packages
(`onnxruntime-node`, `sharp`) and, given no language, defaulted to
English, which translated Hindi speech. The runner's log-mel features
match transformers.js's to 1.2·10⁻⁷ and are tested against a fixture from
it.

Decoding rules (see [LOCAL_SPEECH_ENGINE.md](LOCAL_SPEECH_ENGINE.md)):
the task token is always `<|transcribe|>`; the language is forced or
detected among English and Hindi only; output is limited to Latin and
Devanagari letters; repetition loops are cut; cancellation is checked
between decoder steps; exam vocabulary is given as a prompt for English
speech only.

## Models

Pinned in `models/manifest.ts`, one commit per repository, size and
SHA-256 per file. Whisper base (79 MB) is selected for English, Whisper
small (252 MB) for Hindi and Hinglish where the device can hold it;
Whisper tiny was evaluated and is not offered. Why: [MODEL_SELECTION_REPORT.md](MODEL_SELECTION_REPORT.md).
`models/capability.ts` turns what the browser measured into a plan
(WebGPU only with a real adapter and device; WebAssembly threads only when
cross-origin isolated) and `recommendModel` picks the model.

## The voice session

`session/voice-session.ts` is a state machine with every dependency passed
in (microphone, recogniser, agents, clock), so it behaves the same in the
lab and in Node tests:

```
idle → recording ⇄ paused → transcribing → review → proposing → proposed → executing → done
          │ cancel / account change / sign-out / pagehide → idle (nothing kept)
```

It keeps the rules Phase 01's integration guide asked for: one request id
per utterance (retries and re-proposals can't apply a change twice); an
edit invalidates the proposals made before it; an applied utterance is
locked; the same words said again within ten minutes need their own
confirmation; an account change cancels the recording, the recognition
and the proposals. A second recording that is a repair ("Actually fifty
nahi, fifteen minutes") changes the draft instead of starting a new
utterance.

## What changed in the engine

Phase 02 fixed the three Phase 01 held-out failures with general rules
(particles, Hindi tense from grammar, coordinated objects), and, after the
audio benchmarks' first run, three more general rules: a date-only piece
cut off by a comma ("Yesterday, I studied…") belongs to the clause after
it; a bare number is a goal's progress only when the goal is what the
words name best; and an "also" after a repair cue makes it an addition.
Details and the before/after numbers: [PHASE_02_TEST_RESULTS.md](PHASE_02_TEST_RESULTS.md).

## The developer lab

`lab/echo-lab/` is a separate React app bundled by esbuild
(`scripts/echo-lab.mjs`) into `.echo-cache/lab` and served on 127.0.0.1
with COOP/COEP (so WebAssembly gets threads) and a Content-Security-Policy
that allows connections only to itself and the model host. It uses the
real store, trusted actions and sync engine against an in-memory cloud,
on two synthetic accounts. It is never built by `next build`, never
deployed, and nothing in `src/` imports it. How to run it, including on a
Mac with a real microphone: [LOCAL_SPEECH_ENGINE.md](LOCAL_SPEECH_ENGINE.md#running-the-lab).
