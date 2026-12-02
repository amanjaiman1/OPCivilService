# Echo: the self-hosted speech runtime (Phase 05)

## What is served

`scripts/echo-runtime.mjs` builds `public/echo-runtime/<12 hex>/` at the start of `next build` and `next dev`, only when the build offers Echo. The folder name is the first 12 hex digits of the SHA-256 of everything in it, so files are cached as immutable.

| File | Size | Loaded when |
|---|---|---|
| `install.js` | 11 KB | The person presses Download |
| `transcribe-wasm.js` | 99 KB | Voice starts on WebAssembly |
| `transcribe-webgpu.js` | 143 KB | Voice starts on WebGPU |
| `capture-worklet.js` | 1 KB | Recording starts |
| `ort-wasm-simd-threaded.wasm` | 14.8 MB | WebAssembly transcription |
| `ort-wasm-simd-threaded.asyncify.wasm` | 28.7 MB | WebGPU transcription |
| `*.LEGAL.txt` | <1 KB | Never; ONNX Runtime's MIT notice |

The folder is generated and gitignored. Set `ECHO_RUNTIME=skip` to build without it (voice then reports "built without the speech runtime"; typing still works).

## Why not the alternatives

- **A webpack worker**: ONNX Runtime's dynamic `.wasm` loading broke under webpack, and a per-path CSP is impossible for `/_next/static`.
- **A prebuild npm script only**: the e2e suites run `npx next build` directly and would ship without it. Running from `next.config.mjs` covers every build path, including Vercel's.
- **A CDN (jsDelivr)**: a third-party script origin on every page, and a supply-chain dependency the app can't pin by hash.

## Headers (`next.config.mjs`)

- `/echo-runtime/:id/*`: `Cache-Control: public, max-age=31536000, immutable` and `Cross-Origin-Resource-Policy: same-origin`.
- Transcription workers get their own policy: `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'; base-uri 'none'`. They can compile WebAssembly and read their `.wasm` from this origin, and reach nothing else.
- The download worker: `default-src 'none'; connect-src https://huggingface.co https://*.hf.co; base-uri 'none'`. Only it can reach the model host; the pages' `connect-src` is unchanged.
- `Permissions-Policy: microphone=(self)` only in a demo build.

## The audio worklet

The pages' policy allows scripts from this origin only, which also governs `audioWorklet.addModule()`. The worklet used to load from a Blob URL (fine in the developer lab, which has no policy) and was refused in the app: recording failed silently. The worklet source now lives in `src/lib/echo/browser/capture-worklet.ts`; the runtime build writes it to `capture-worklet.js`, and `VoiceEngine` passes that URL to `MicrophoneCapture`. The lab still uses the Blob URL.

## Threads

The app isn't cross-origin isolated (that would break YouTube embeds, the tag manager and Supabase images), so `SharedArrayBuffer` isn't available and WebAssembly runs on one thread. WebGPU is used when an adapter and device are available, with a fallback to WebAssembly if the model won't start there.
