# Project Echo — Audio Privacy and Security

## Guarantees, and how each is enforced

| Guarantee | Enforced by |
|---|---|
| The microphone opens only on a click or key press, audio only (`video: false`) | `browser/capture.ts` is the only file that may call `getUserMedia` (isolation test); the e2e test counts calls: 0 on load |
| It closes on stop, cancel, pause, account switch, sign-out, pagehide, page hidden | `VoiceSession` releases it on each; e2e checks live tracks are 0 after each |
| No audio leaves the device | no `fetch` outside the model store; the worker can't download; e2e blocks non-localhost and finds every request a body-less GET |
| No audio is stored | audio lives in one bounded in-memory buffer (120 s) and is dropped once transcribed; `MediaRecorder`, IndexedDB and local storage are banned in Echo (isolation test); the model cache holds model files only |
| No transcript leaves the device | the same: there is no request with a body anywhere in Echo |
| Speech can't approve anything | `approve` takes a pointer or keyboard origin only; "approve" in a transcript is an embedded instruction and refused |
| The recogniser can't see records | the worker imports nothing of agents, context, store or session (isolation test) |
| Model files are what was reviewed | pinned commit and SHA-256 per file, checked on install and again on every load |
| No hosted AI | no AI SDK may be a dependency; the only runtime is `onnxruntime-web` 1.31.1, a pinned devDependency |
| Results of a switched account are dropped | generation numbers on every worker request; the session cancels on switch |

## What the vocabulary prompt contains

The syllabus and standard books, the same for everyone. A person's own
subject and book names only if they turn that on (`withAccountTerms`),
names only, capped. Never sent anywhere: the prompt goes to the worker.

## Network, exactly

Installing a model: five GETs to huggingface.co (and its storage
redirect), no credentials, no referrer. Nothing else, ever. Details:
[MODEL_INSTALLATION_AND_CACHE.md](MODEL_INSTALLATION_AND_CACHE.md).

## The lab's own protections

Served on 127.0.0.1 only; Content-Security-Policy limits connections to
itself and the model host; `Permissions-Policy: microphone=(self)`;
synthetic accounts only (execution refuses any account without the
synthetic prefix); an in-memory store and cloud.

## Residual risks

- A misheard number becomes a valid proposal (seen once with tiny, not
  offered). Mitigation: the transcript is shown and editable before the
  agents run, and each proposal shows before → after.
- A prompt word can appear in a transcript that didn't say it; prompts
  hold no numbers, and silence never reaches the model.
- Cache Storage can be read by any script on the same origin. Model files
  are public; nothing personal is kept there.
- Browser extensions with microphone access are outside Echo's control.
