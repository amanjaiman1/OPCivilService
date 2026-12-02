# Project Echo — Installing Models, and Where They Live

## When a download happens

Only when someone asks for one: the lab's **Install** button calls
`ModelInstaller.install` (`src/lib/echo/models/installer.ts`). Opening a
page, probing the device, loading an installed model and recognising
speech never download anything. The transcription worker can't: its
fetcher throws (`browser/transcription-worker.ts`), and the browser
test checks that a second visit makes no model requests at all.

## What is requested

For one model, five plain GET requests, one per file, to the commit the
catalogue pins (`src/lib/echo/models/manifest.ts`):

```
https://huggingface.co/onnx-community/whisper-base/resolve/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c/config.json
https://huggingface.co/onnx-community/whisper-base/resolve/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c/generation_config.json
https://huggingface.co/onnx-community/whisper-base/resolve/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c/tokenizer.json
https://huggingface.co/onnx-community/whisper-base/resolve/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c/onnx/encoder_model_quantized.onnx
https://huggingface.co/onnx-community/whisper-base/resolve/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c/onnx/decoder_model_merged_quantized.onnx
```

Hugging Face redirects the large files to its storage hosts
(`cas-bridge.xethub.hf.co`, or `cdn-lfs*.hf.co`); those are the only other
hosts contacted (`ARTIFACT_HOSTS`). Each request is made with
`credentials: "omit"`, `referrerPolicy: "no-referrer"` and
`cache: "no-store"` (`browser/model-store.ts`): no cookies, no referrer,
no body. What the host can see is what any static file host sees: the IP
address, the user agent and the file path. No audio, transcript, account
id, device id or usage data is ever sent, because no request carries a
body and none is made after installation.

| Model | Files | Total |
|---|---|---|
| Whisper base, int8 | 2,243 + 3,832 + 2,480,466 + 23,201,314 + 53,693,315 bytes | 79,381,170 bytes |
| Whisper small, int8 | 2,227 + 3,893 + 2,480,466 + 92,326,160 + 156,750,845 bytes | 251,563,591 bytes |
| Whisper tiny, int8 | 2,243 + 3,772 + 2,480,466 + 10,124,990 + 30,719,241 bytes | 43,330,712 bytes |

## Checks, in order

1. **Storage** before anything is fetched: `navigator.storage.estimate()`
   must show 1.1× the bytes still missing; otherwise
   `insufficient_storage`, and nothing is downloaded.
2. **Size** while downloading: a body longer than the catalogue's size is
   cut off (`size_mismatch`); a short one fails at the end.
3. **SHA-256** of the complete file, with SubtleCrypto, against the
   catalogue (`integrity_mismatch`).
4. Only then is the file **stored**. A refused write
   (`QuotaExceededError`) is reported as `quota_exceeded`.

A file is never stored half-downloaded or unverified, so an interrupted
install leaves only whole, verified files, and the next install fetches
just the rest. Cancelling aborts the request and discards what arrived.

## Where models live

Cache Storage, in a cache named `echo-models-v1`, on the page's own
origin. Each entry is keyed by a made-up same-origin URL
(`/__echo-models__/<key>`, never requested from a server) and stores the
bytes with the expected SHA-256, size and revision in headers. Keys are
`echo-model/<repository>@<revision>/<path>`, so two revisions of a model
never mix. Echo stores nothing else there: no audio, no transcripts.

Cache Storage is per origin, so the lab (`localhost:4100`) and the app
have separate caches. Browsers may evict it under storage pressure unless
the origin is granted persistent storage; Echo handles that like a model
that was never installed. Private windows usually allow far less space,
and their storage is gone when the window closes.

## Loading, validating, removing

- **Load** (in the worker): every file is read and hashed again before a
  session is created. A file that no longer matches is removed and
  reported as `model_corrupt`.
- **Validate** re-hashes everything stored for a model and removes what
  doesn't match.
- **Remove** deletes one model's files. `CacheModelStore.clearAll()`
  deletes the whole cache.
- **Prune** removes files of revisions the catalogue no longer lists, so
  an update doesn't leave the old revision behind.

## For development: a local mirror

`npm run echo:models` runs the same installer with a directory store and
writes verified files to `.echo-cache/models/<id>/` (gitignored). The
benchmarks read them from there; the lab serves them at
`/mirror/<repository>/<revision>/<path>` so a model can be installed with
no internet (choose "from this lab's local mirror"). Files from the mirror
are hashed against the same catalogue.

## Updating a model

1. Pick the new commit of the repository; download its files.
2. Put the commit, sizes and SHA-256 in `manifest.ts`.
3. Run the audio benchmarks against it (dev set, held-out set once, and
   FLEURS) and record them in [AUDIO_BENCHMARKS.md](AUDIO_BENCHMARKS.md).
4. Prune removes the old revision's files from devices on their next run.

## Phase 05: installing from the app

The app downloads only in a dedicated worker (`public/echo-runtime/<hash>/install.js`, from `workers/echo/install.ts` and `src/lib/echo/browser/install-worker.ts`, protocol `echo.install/1`). That worker's own content security policy allows `https://huggingface.co` and `https://*.hf.co` and nothing else; the pages' policy is unchanged. The page itself only reads Cache Storage (status, checks, removal). The person sees the exact size first and starts the download themselves: `docs/echo/MODEL_INSTALLATION_UX.md`.
