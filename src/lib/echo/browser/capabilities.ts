import type { CapabilityReport } from "../models/capability";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — what this browser can do, measured
   Runs in a page. Asks for nothing: no permission prompt, no
   microphone, no download. WebGPU counts only if an adapter AND a
   device were actually obtained (the device is destroyed straight
   away); WebAssembly SIMD only if a SIMD module validates; threads
   only if the page is cross-origin isolated, which is what makes
   SharedArrayBuffer usable. models/capability.ts turns this report
   into a plan.
   ════════════════════════════════════════════════════════════════ */

/** A minimal module using a v128 instruction: valid only where WebAssembly SIMD is supported. */
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

interface GpuAdapterLike {
  features?: { has(name: string): boolean };
  limits?: { maxBufferSize?: number };
  requestDevice(): Promise<{ destroy?(): void }>;
}
interface GpuLike {
  requestAdapter(options?: { powerPreference?: string }): Promise<GpuAdapterLike | null>;
}

export function wasmSimdSupported(): boolean {
  try {
    return typeof WebAssembly === "object" && WebAssembly.validate(SIMD_PROBE);
  } catch {
    return false;
  }
}

async function probeWebGpu(): Promise<CapabilityReport["webgpu"]> {
  const gpu = (globalThis.navigator as unknown as { gpu?: GpuLike } | undefined)?.gpu;
  const none = { api: false, adapter: false, device: false, shaderF16: false, maxBufferMb: null, error: null };
  if (!gpu) return none;
  try {
    const adapter = await gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) return { ...none, api: true, error: "no adapter" };
    const maxBufferMb = adapter.limits?.maxBufferSize ? Math.round(adapter.limits.maxBufferSize / 2 ** 20) : null;
    const shaderF16 = adapter.features?.has("shader-f16") ?? false;
    try {
      const device = await adapter.requestDevice();
      device.destroy?.();
      return { api: true, adapter: true, device: true, shaderF16, maxBufferMb, error: null };
    } catch (e) {
      return { api: true, adapter: true, device: false, shaderF16, maxBufferMb, error: `device: ${(e as Error)?.message ?? String(e)}` };
    }
  } catch (e) {
    return { ...none, api: true, error: (e as Error)?.message ?? String(e) };
  }
}

async function probeStorage(): Promise<CapabilityReport["storage"]> {
  const storage = globalThis.navigator?.storage;
  let quotaBytes: number | null = null;
  let usageBytes: number | null = null;
  let persisted: boolean | null = null;
  try {
    const e = await storage?.estimate?.();
    quotaBytes = e?.quota ?? null;
    usageBytes = e?.usage ?? null;
  } catch {
    // Not available (some private modes).
  }
  try {
    persisted = (await storage?.persisted?.()) ?? null;
  } catch {
    persisted = null;
  }
  return { quotaBytes, usageBytes, persisted, cacheApi: typeof globalThis.caches === "object" && globalThis.caches !== null };
}

export async function probeCapabilities(): Promise<CapabilityReport> {
  const g = globalThis as unknown as { isSecureContext?: boolean; crossOriginIsolated?: boolean; Worker?: unknown; AudioWorkletNode?: unknown; AudioContext?: unknown; webkitAudioContext?: unknown };
  const nav = globalThis.navigator as (Navigator & { deviceMemory?: number }) | undefined;
  const media = nav?.mediaDevices;
  return {
    secureContext: Boolean(g.isSecureContext),
    workers: typeof g.Worker === "function",
    wasm: typeof WebAssembly === "object",
    wasmSimd: wasmSimdSupported(),
    wasmThreads: Boolean(g.crossOriginIsolated) && typeof SharedArrayBuffer === "function",
    hardwareConcurrency: nav?.hardwareConcurrency ?? 1,
    deviceMemoryGb: typeof nav?.deviceMemory === "number" ? nav.deviceMemory : null,
    webgpu: await probeWebGpu(),
    storage: await probeStorage(),
    capture: {
      mediaDevices: Boolean(media),
      getUserMedia: typeof media?.getUserMedia === "function",
      audioWorklet: typeof g.AudioWorkletNode === "function",
      audioContext: typeof g.AudioContext === "function" || typeof g.webkitAudioContext === "function",
    },
  };
}
