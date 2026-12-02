/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO LAB — the transcription worker's entry
   Binds onnxruntime-web (WebGPU, with WebAssembly as fallback) to the
   worker in src/lib/echo/browser/transcription-worker.ts. The runtime's
   .wasm and glue files are served by the lab from /ort/; nothing is
   fetched from anywhere else.
   ════════════════════════════════════════════════════════════════ */

import * as ort from "onnxruntime-web/webgpu";
import { runTranscriptionWorker, type WorkerScope } from "@/lib/echo/browser/transcription-worker";
import type { OrtSession } from "@/lib/echo/speech/whisper/recognizer";

ort.env.wasm.wasmPaths = new URL("./ort/", self.location.href).href;
ort.env.logLevel = "error";

/** WebAssembly's thread count is fixed when the runtime starts: the first session sets it. */
let threadsSet = false;

runTranscriptionWorker(self as unknown as WorkerScope, {
  makeTensor: (type, data, dims) => new ort.Tensor(type, data as never, dims) as never,
  async createSession(bytes, device, threads) {
    if (!threadsSet) {
      ort.env.wasm.numThreads = threads;
      threadsSet = true;
    }
    const session = await ort.InferenceSession.create(bytes, {
      executionProviders: device === "webgpu" ? ["webgpu"] : ["wasm"],
      graphOptimizationLevel: "all",
    });
    return session as unknown as OrtSession;
  },
});
