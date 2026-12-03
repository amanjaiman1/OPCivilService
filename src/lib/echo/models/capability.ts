import { downloadSize, type ModelEntry } from "./manifest";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — what this device can run
   A pure decision from what was measured on the device (browser/
   capabilities.ts probes it): never from the user-agent string, and
   never from the mere presence of navigator.gpu. WebGPU counts only
   when an adapter and a device were actually obtained; a model counts
   as runnable only once a session was created (the worker reports
   that). When local recognition isn't practical, the plan says so and
   typed input is offered. There is no remote fallback, by design.
   ════════════════════════════════════════════════════════════════ */

export interface CapabilityReport {
  secureContext: boolean;
  workers: boolean;
  wasm: boolean;
  /** WebAssembly SIMD validated. */
  wasmSimd: boolean;
  /** SharedArrayBuffer usable (cross-origin isolated): multi-threaded WebAssembly. */
  wasmThreads: boolean;
  hardwareConcurrency: number;
  /** navigator.deviceMemory, in GB, when the browser reports it. */
  deviceMemoryGb: number | null;
  webgpu: { api: boolean; adapter: boolean; device: boolean; shaderF16: boolean; maxBufferMb: number | null; error: string | null };
  storage: { quotaBytes: number | null; usageBytes: number | null; persisted: boolean | null; cacheApi: boolean };
  capture: { mediaDevices: boolean; getUserMedia: boolean; audioWorklet: boolean; audioContext: boolean };
}

export type Device = "webgpu" | "wasm";

export type PlanBlocker =
  | "insecure_context"
  | "no_workers"
  | "no_wasm"
  | "no_wasm_simd"
  | "no_cache_storage"
  | "insufficient_storage"
  | "low_memory"
  | "no_microphone_api";

export interface ExecutionPlan {
  /** Local recognition can run here. */
  recognition: boolean;
  /** The microphone can be captured here (typed input works either way). */
  capture: boolean;
  device: Device | null;
  threads: number;
  /** Re-transcribing while someone speaks is affordable here. */
  partials: boolean;
  blockers: PlanBlocker[];
  /** Plain reasons, in order, for the developer harness. */
  notes: string[];
}

/** Headroom kept free beyond the model's own size. */
const STORAGE_MARGIN = 1.25;

export function planExecution(report: CapabilityReport, model: ModelEntry): ExecutionPlan {
  const blockers: PlanBlocker[] = [];
  const notes: string[] = [];
  if (!report.secureContext) blockers.push("insecure_context");
  if (!report.workers) blockers.push("no_workers");
  if (!report.wasm) blockers.push("no_wasm");
  else if (!report.wasmSimd) blockers.push("no_wasm_simd");
  if (!report.storage.cacheApi) blockers.push("no_cache_storage");
  const need = downloadSize(model) * STORAGE_MARGIN;
  const free = report.storage.quotaBytes !== null && report.storage.usageBytes !== null ? report.storage.quotaBytes - report.storage.usageBytes : null;
  if (free !== null && free < need) blockers.push("insufficient_storage");
  // Whisper small needs roughly 1 GB of working memory on WebAssembly; tiny and base far less.
  const big = downloadSize(model) > 150_000_000;
  if (report.deviceMemoryGb !== null && report.deviceMemoryGb < (big ? 4 : 2)) blockers.push("low_memory");
  const capture = report.secureContext && report.capture.mediaDevices && report.capture.getUserMedia && report.capture.audioContext && report.capture.audioWorklet;
  if (!capture) notes.push("The microphone can't be captured here: typed input only.");

  const recognition = blockers.length === 0;
  let device: Device | null = null;
  if (recognition) {
    if (report.webgpu.adapter && report.webgpu.device) {
      device = "webgpu";
      notes.push("WebGPU adapter and device obtained; WebAssembly stays the fallback if the model fails to start on it.");
    } else {
      device = "wasm";
      notes.push(report.webgpu.api ? `WebGPU present but unusable (${report.webgpu.error ?? "no adapter"}): WebAssembly.` : "No WebGPU: WebAssembly.");
    }
  } else notes.push(`Local recognition isn't available: ${blockers.join(", ")}. Typed input only; nothing is sent elsewhere.`);
  const threads = report.wasmThreads ? Math.max(1, Math.min(4, Math.floor(report.hardwareConcurrency / 2))) : 1;
  if (device === "wasm" && !report.wasmThreads) notes.push("Single-threaded WebAssembly (the page isn't cross-origin isolated).");
  // Partial transcripts re-run the model while someone speaks: only on a GPU, or several CPU threads on a small model.
  const partials = device === "webgpu" || (device === "wasm" && threads >= 4 && !big);
  return { recognition, capture, device, threads, partials, blockers, notes };
}

export type LanguagePreference = "en" | "hi" | "auto";

export interface Recommendation {
  modelId: string;
  plan: ExecutionPlan;
  /** Set when the device can't hold the model the language needs: Hindi will be recognised poorly. */
  note: "hindi_accuracy_limited" | null;
}

/**
 * The model to offer, from what Phase 02 measured (docs/echo/MODEL_SELECTION_REPORT.md):
 * Whisper base for English; Whisper small where Hindi matters and the device can hold it
 * (for "auto", only where it also runs fast enough: a GPU, or eight CPU threads); base
 * otherwise, saying that Hindi will be weak. Never a remote service.
 */
export function recommendModel(report: CapabilityReport, language: LanguagePreference, catalogue: { base: ModelEntry; small: ModelEntry }): Recommendation {
  const basePlan = planExecution(report, catalogue.base);
  if (language === "en") return { modelId: catalogue.base.id, plan: basePlan, note: null };
  const smallPlan = planExecution(report, catalogue.small);
  const fastEnough = smallPlan.device === "webgpu" || report.hardwareConcurrency >= 8;
  if (smallPlan.recognition && (language === "hi" || fastEnough)) return { modelId: catalogue.small.id, plan: smallPlan, note: null };
  return { modelId: catalogue.base.id, plan: basePlan, note: "hindi_accuracy_limited" };
}

/** The plan after the model failed to start on WebGPU: WebAssembly, or nothing. */
export function withoutWebGpu(plan: ExecutionPlan, report: CapabilityReport): ExecutionPlan {
  if (plan.device !== "webgpu") return plan;
  const threads = report.wasmThreads ? plan.threads : 1;
  return { ...plan, device: "wasm", threads, partials: threads >= 4, notes: [...plan.notes, "The model failed to start on WebGPU: WebAssembly instead."] };
}
