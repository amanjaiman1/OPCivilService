# Project Echo — Model Selection Report

## Decision

| Model | Status | When |
|---|---|---|
| Whisper base, int8 (79 MB) | **selected** | English; and any device that can't hold small |
| Whisper small, int8 (252 MB) | **selected** | Hindi and Hinglish, where the device has 4 GB+ and the storage; "auto" where it also runs fast enough (WebGPU, or 8 CPU threads) |
| Whisper tiny, int8 (43 MB) | evaluated, **not offered** | — |

`recommendModel` in `src/lib/echo/models/capability.ts` encodes this and
is tested. Numbers: [AUDIO_BENCHMARKS.md](AUDIO_BENCHMARKS.md).

## Why

- **Base for English.** FLEURS en_us WER 8.8% against small's 6.3%, at a
  third of the size and three times the speed (real-time factor 0.34 vs
  0.96 on 4 WebAssembly threads). Held-out English passes 17/18 on all
  three models; after the fixes base makes no wrong valid proposal.
- **Small for Hindi.** The only model with usable Hindi: FLEURS hi_in CER
  35% (script-neutral 29%) against base's 109% (48%). Still weak, so voice
  for Hindi stays a lab feature.
- **Not tiny.** FLEURS en_us WER 38%, and in the held-out set it heard
  "chaar kilometre" as "8kms": a wrong value that would pass validation.

## Candidates considered and rejected

| Candidate | Why not |
|---|---|
| Whisper large-v3-turbo | about 560 MB+ even quantised, too slow on WebAssembly |
| English-only Whisper (`*.en`) | can't hear Hindi at all |
| `@huggingface/transformers` as the runtime | ~742 MB of dependencies (`onnxruntime-node`, `sharp`); defaulted to English without a language, which translated Hindi |
| Browser Web Speech API | sends audio to the browser vendor's servers in Chrome; not local |
| Any hosted API | excluded by design |

## How the models run

onnx-community's ONNX exports (encoder, merged decoder with a key-value
cache), int8 dynamic quantisation of the MatMul weights, on
onnxruntime-web: WebGPU when an adapter and device are actually obtained,
WebAssembly with SIMD (and threads when cross-origin isolated) otherwise.
WebGPU could not be measured here (no GPU); see
[DEVICE_COMPATIBILITY.md](DEVICE_COMPATIBILITY.md).

## Revisit when

- a GPU-backed measurement exists (WebGPU may make small the default);
- a real Indian-English and Hinglish evaluation set is available;
- a larger multilingual model fits in about 300 MB.
