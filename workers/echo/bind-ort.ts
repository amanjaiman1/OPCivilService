/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the app's transcription worker, bound to a runtime
   The two entries beside this file pick an onnxruntime-web build (the
   WebAssembly one, or the one with WebGPU), and this binds it to the
   worker in src/lib/echo/browser/transcription-worker.ts, as the lab's
   worker does. scripts/echo-runtime.mjs bundles each entry with its
   .wasm file into public/echo-runtime/<hash>/; nothing in src/ imports
   a runtime package.

   The runtime's .wasm is read from the worker's own folder, on this
   origin. Without cross-origin isolation (the app's pages aren't
   isolated, so YouTube, Tag Manager and Supabase images keep working)
   WebAssembly runs on one thread.
   ════════════════════════════════════════════════════════════════ */

import { runTranscriptionWorker, type WorkerScope } from "@/lib/echo/browser/transcription-worker";
import type { OrtSession } from "@/lib/echo/speech/whisper/recognizer";

interface OrtLike {
  env: { wasm: { wasmPaths?: unknown; numThreads?: number; proxy?: boolean }; logLevel?: string };
  Tensor: new (type: string, data: unknown, dims: readonly number[]) => unknown;
  InferenceSession: { create(bytes: Uint8Array, options: { executionProviders: string[]; graphOptimizationLevel: "all" }): Promise<unknown> };
}

export function bindOrt(ort: OrtLike, wasmFile: string, providers: (device: "webgpu" | "wasm") => string[]): void {
  // The .wasm only, by its own URL: a folder here would make the runtime fetch its JavaScript glue
  // as a separate file too, where the bundle already carries it.
  ort.env.wasm.wasmPaths = { wasm: new URL(`./${wasmFile}`, self.location.href).href };
  ort.env.wasm.proxy = false;
  ort.env.logLevel = "error";
  /** WebAssembly's thread count is fixed when the runtime starts: the first session sets it. */
  let threadsSet = false;
  runTranscriptionWorker(self as unknown as WorkerScope, {
    makeTensor: (type, data, dims) => new ort.Tensor(type, data, dims) as never,
    async createSession(bytes, device, threads) {
      if (!threadsSet) {
        // Threads need SharedArrayBuffer, which only a cross-origin isolated page has.
        ort.env.wasm.numThreads = (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated ? threads : 1;
        threadsSet = true;
      }
      const session = await ort.InferenceSession.create(bytes, { executionProviders: providers(device), graphOptimizationLevel: "all" });
      return session as unknown as OrtSession;
    },
  });
}
