/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the recogniser under Node, for benchmarks
   The same onnxruntime-web package and the same WhisperRecognizer the
   browser worker uses, on its WebAssembly backend, reading model files
   from a local directory (scripts/echo-audio/fetch-models.ts verifies
   them). Development tooling: never part of the app.
   ════════════════════════════════════════════════════════════════ */

import * as ort from "onnxruntime-web";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WhisperRecognizer, type OrtRuntime, type OrtSession, type RecognizerOptions } from "@/lib/echo/speech/whisper/recognizer";
import { manifestEntry } from "@/lib/echo/models/manifest";

export const runtime: OrtRuntime = { makeTensor: (type, data, dims) => new ort.Tensor(type, data as never, dims) as never };

export async function loadRecognizer(modelId: string, dir: string, threads = 1, recognizerOptions: RecognizerOptions = {}): Promise<{ recognizer: WhisperRecognizer; loadMs: number }> {
  const entry = manifestEntry(modelId);
  if (!entry) throw new Error(`Unknown model ${modelId}`);
  ort.env.wasm.numThreads = threads;
  const file = (role: string) => readFileSync(join(dir, entry.files.find((f) => f.role === role)!.path));
  const json = (role: string) => JSON.parse(file(role).toString("utf8"));
  const t0 = performance.now();
  const options = { executionProviders: ["wasm"], graphOptimizationLevel: "all" as const };
  const encoder = (await ort.InferenceSession.create(file("encoder"), options)) as unknown as OrtSession;
  const decoder = (await ort.InferenceSession.create(file("decoder"), options)) as unknown as OrtSession;
  const recognizer = new WhisperRecognizer(runtime, encoder, decoder, { config: json("config"), generation: json("generation"), tokenizer: json("tokenizer") }, recognizerOptions);
  return { recognizer, loadMs: performance.now() - t0 };
}
