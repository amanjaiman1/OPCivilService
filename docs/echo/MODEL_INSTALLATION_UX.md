# Echo: installing the speech model, as the person sees it (Phase 05)

## Before anything is downloaded

Choosing **Speak** runs a capability probe and reads Cache Storage. It downloads nothing and doesn't ask for the microphone. If the model isn't stored, the workspace shows:

- the model: Whisper base, int8 (OpenAI Whisper, Apache-2.0);
- what it hears: English only; Hindi and Hinglish must be typed;
- the exact download: 79.4 MB (79,381,170 bytes, five files, each checked against its SHA-256), from the pinned manifest;
- storage: the same size in this browser, against the free space the browser reports;
- where it runs: WebGPU, or WebAssembly on one thread, with the reason WebGPU isn't used.

Nothing is fetched until **Download 79.4 MB** is pressed. **Type instead** is always beside it.

## Only approved models

`manifest.ts` marks each entry `product: { approved }`. Only `whisper-base-int8` is approved. `whisper-small-int8` (about 252 MB) and `whisper-tiny-int8` stay disabled because their pinned ONNX exports declare no licence. The download worker refuses any unapproved id before touching the network (`not_approved`), which is unit-tested.

## During and after

- The download runs in its own worker (`install.js`), the only context allowed to reach `huggingface.co` and `*.hf.co`.
- Progress shows the bytes that arrived, then "Checking <file> against its SHA-256", then storing.
- **Cancel download** stops it. Files that finished and verified are kept; nothing half-downloaded is.
- Failures say what happened, what was kept, and what to do: interrupted, host error, wrong size, SHA-256 mismatch (the file is discarded), no storage, quota exceeded.
- After install the model starts ("Starting the speech model…"), then the orb becomes available.

## Settings

**Check stored files** re-hashes every stored file and removes any that no longer match. **Remove the model** deletes it from Cache Storage. Both are tested in the e2e suite.

Evidence: `docs/echo/evidence/phase05/echo-voice-offer-*.jpg`, `echo-voice-downloading-desktop.jpg`, `echo-voice-integrity-desktop.jpg`.
