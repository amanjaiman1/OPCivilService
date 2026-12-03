# Project Echo — Device Compatibility

Decided from measurements on the device (`browser/capabilities.ts` →
`models/capability.ts`), never from the browser's name.

## Requirements

| Need | Why | Without it |
|---|---|---|
| Secure context (https or localhost) | microphone, SubtleCrypto | typed input only |
| Web Workers, WebAssembly with SIMD | the recogniser | typed input only |
| Cache Storage and room for the model ×1.25 | installing | typed input only |
| getUserMedia, AudioContext, AudioWorklet | capture | recognition of nothing; typed input |
| Cross-origin isolation (COOP/COEP) | WebAssembly threads | one thread: slower, no partials |
| WebGPU adapter **and** device | faster recognition | WebAssembly |
| 4 GB memory (when reported) | Whisper small | base, with a note that Hindi will be weak |

## Matrix

| Browser / platform | Tested here | Expected |
|---|---|---|
| Chromium 1255 (Playwright 1.65.1), Linux, headless, no GPU | **yes**: 12/12 lab scenarios, WebAssembly SIMD + 4 threads, WebGPU API present with no adapter → WebAssembly | — |
| Chrome / Edge 113+, macOS, Windows | no | works; WebGPU on most machines with a GPU |
| Safari 17+, macOS | no | WebAssembly works; WebGPU only in Safari 26+ |
| Firefox 128+ | no | WebAssembly works; WebGPU behind a flag or recent versions only |
| Chrome Android, mid-range | no | base on WebAssembly likely 2–4× slower than here; small not advised |
| iOS Safari | no | microphone works on https; memory limits make small unlikely |

Not tested: WebKit and Firefox builds weren't installed in this sandbox
(only Chromium), and there is no GPU, so WebGPU and all non-Chromium rows
are expectations from the platforms' documentation, to be checked with the
Mac instructions in [LOCAL_SPEECH_ENGINE.md](LOCAL_SPEECH_ENGINE.md#on-a-mac-with-the-real-microphone).

## Measured here

WebAssembly, 4 threads: base recognises at 0.34× real time (1.2 s for a
3–4 s clip), small at 0.96× (3.4 s). Load from Cache Storage: base 1.7 s,
small 2.9 s in the browser.
