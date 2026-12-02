# Zero-cost feasibility (Phase 03)

Phase 03 adds no paid service and no running cost.

| Cost item | Phase 03 | Cost |
|---|---|---|
| Language understanding | deterministic rules on the device | 0 |
| Speech recognition | Whisper (int8 ONNX) in the browser, onnxruntime-web 1.31.1 (dev dependency, MIT) | 0 |
| Model hosting | Hugging Face public files, downloaded once per device and kept in Cache Storage | 0 |
| Storage | `profile.echo` inside the account's existing synced row; receipts capped at 200 and 7 days, aliases capped | no new table or row |
| Server compute | none: no API route, no function, no SQL | 0 |
| Test audio | Kokoro-82M through kokoro-onnx, generated locally | 0 |

Licences: openai/whisper-small is Apache-2.0
([model card API](https://huggingface.co/api/models/openai/whisper-small)).
onnx-community/whisper-small is derived from it, and its revision
36050c46d777d46dc4b5f43f6d90574fc38f8732 matches the pinned catalogue
([API](https://huggingface.co/api/models/onnx-community/whisper-small)).
Kokoro-82M weights are Apache-licensed
([README](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/README.md)).
kokoro-onnx is MIT. FLEURS is CC BY 4.0
([dataset card](https://huggingface.co/datasets/burncaps/fleurs-indic-speech-service-errors)).
Content was rephrased for compliance with licensing restrictions.

What it costs the device: Whisper base is a 79 MB download and peaks at
896 MB process memory in Node, with a median 1.3 s per clip (RTF 0.32).
Small is larger and slower (1291 MB, RTF 1.06) and is offered only for
Hindi on devices with 4 GB or more. Proposing is 5 ms (median) on a
202-record account and 15 ms on 1827 records (PHASE_03_BENCHMARKS.md).

## Phase 05: still zero cost

The workspace adds no paid service and no server work. The speech runtime (about 43 MB of WebAssembly plus 254 KB of scripts) is served as static files from the app's own deployment, cached as immutable; the model (79.4 MB) comes once per browser from Hugging Face's public hosting, only on the person's press of Download. Recognition and interpretation run in the browser. The demo writes nothing to the database. On Vercel's Hobby plan the runtime counts towards static bandwidth only for people who choose voice in the demo.
