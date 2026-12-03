# Final performance report

Measured on the final tree (after main's home page merge, `ca04193`) unless a row says otherwise. Production build, gzip sizes.

## What every app page pays

| Measure | Result | How |
|---|---|---|
| First Load JS shared by all pages | 104 kB, unchanged | `next build` output |
| `/dashboard` first load | 430.7 KB (394.6 KB in the 20 November baseline, `f398d53`, before Focus, Echo and main's intent work) | `npm run perf:bundle`, `docs/perf/bundle-latest.json` against `bundle-baseline.json` |
| Echo and Focus code in that first load | About 1.5 KB: Echo's provider about 0.6 KB, Focus's about 0.9 KB (estimated from the bundle analyzer's per-module share of each chunk) | `.next/analyze/client.json` with the page's and its layouts' chunks |
| An ordinary page loads Echo's engine or speech runtime | Never | Browser: "an ordinary page loads none of Echo's engine and none of its speech runtime" |

Most of the 36.1 KB added to `/dashboard` since the baseline comes from other work merged in that time; Echo's and Focus's eager share is about 1.5 KB.

## What loads only when used

| Chunk | Size (gzip) | Loaded when |
|---|---|---|
| Focus workspace | 16.6 KB (58.5 KB raw) | Focus is opened |
| Echo workspace | 19.6 KB (69.3 KB raw) | Echo is opened |
| Echo engine (agents, registry, runtime) | 136.3 KB (466 KB raw) | Echo is opened |
| Speech runtime: `install.js` 11 KB, `transcribe-wasm.js` 99 KB or `transcribe-webgpu.js` 143 KB, `capture-worklet.js` 1 KB | — | Download, then voice |
| ONNX Runtime WebAssembly: 14.8 MB (`.wasm`) or 28.7 MB (asyncify, for WebGPU) | — | Voice starts; cached as immutable |
| Model (Whisper base int8) | 79.4 MB, from Hugging Face | The person presses Download; then Cache Storage |

Typed Echo loads no speech runtime and no worker (browser: "typed Echo loads no speech runtime or worker").

## Speed

| Measure | Result | Source |
|---|---|---|
| Typed proposing, cold caches, 30 runs (median) | small account (127 records) 4.4 ms, medium (197) 3.9 ms, large (1,822) 12.9 ms | `npm run echo:bench` |
| The 10-clause Phase 03 demo on the large account | median 15.2 ms, p95 16.3 ms | same |
| Speech recognition, Whisper base int8 (Node, ONNX Runtime) | median 1.9 s per clip, real-time factor about 0.54 | `npm run echo:audio-bench`, 60 clips |
| Model install and start in Chromium (local files, WebAssembly, one thread) | about 4 s | Echo browser suite |
| Focus timer | No per-second work beyond drawing the time; the time is computed from the wall clock, not counted | Focus unit tests |

Not measured: real devices, WebGPU (no GPU in the sandbox), phones, memory in the browser (Phase 03 measured 896 MB peak process memory for Whisper base in Node), and the model download over a real network.

## Storage per account

| Item | Size | Bound |
|---|---|---|
| Focus: one finished session in `profile.focus` | about 516 bytes (measured; the earlier estimate was 740) | None: history grows with use |
| Echo: one receipt | 117 bytes | 7 days, at most 200 (23 KB) |
| Echo: one personal word | 117 bytes | At most 200 per account (23 KB; `ECHO_ALIAS_LIMIT`) |

What these mean at 100, 1,000 and 10,000 students: `FINAL_ZERO_COST_REPORT.md`.
