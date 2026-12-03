"use client";

import { Download, HardDrive, Keyboard, RefreshCw, ShieldCheck, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThreeBody } from "@/components/ui/loaders/three-body";
import type { EchoController, EngineState } from "./controller";
import { megabytes, storageSize } from "./labels";
import type { VoiceBlocker, VoicePlan } from "./voice-engine";
import styles from "./echo.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the speech model, before and while it's installed
   What the person agrees to before anything is downloaded: which
   model, what it can hear, exactly how many bytes (the pinned
   manifest's own figures), how much of this browser's storage that
   takes, and where it runs. Nothing downloads until Download is
   pressed; progress is the bytes that arrived; every failure says what
   happened, whether anything was kept, and what to do next.
   ════════════════════════════════════════════════════════════════ */

const BLOCKER_TEXT: Record<VoiceBlocker, string> = {
  insecure_context: "This page isn't secure (https or localhost), so the browser won't open the microphone.",
  no_workers: "This browser can't run background workers, which local recognition needs.",
  no_wasm: "This browser can't run WebAssembly, which local recognition needs.",
  no_wasm_simd: "This browser's WebAssembly lacks SIMD, so recognition would be far too slow here.",
  no_cache_storage: "This browser can't keep the model (no Cache Storage here; a private window can do this).",
  insufficient_storage: "There isn't enough free storage in this browser for the model.",
  low_memory: "This device reports too little memory for the model.",
  no_microphone_api: "This browser can't capture audio.",
  no_runtime_in_build: "This version of DoOrDie was built without the speech runtime.",
  no_approved_model: "No speech model is approved for the app yet.",
  voice_off_in_build: "Voice is switched off in this version of DoOrDie. Typing works the same way.",
};

const INSTALL_TEXT: Record<string, { what: string; kept: string; next: string }> = {
  network_error: { what: "The download was interrupted.", kept: "Files that finished and checked out are kept; nothing half-downloaded is.", next: "Try again: only what's missing is downloaded." },
  http_error: { what: "The model host didn't send a file.", kept: "Nothing of that file was kept.", next: "Try again later." },
  size_mismatch: { what: "A file arrived with the wrong size.", kept: "It was thrown away.", next: "Try again." },
  integrity_mismatch: { what: "A file didn't match its published SHA-256, so it isn't the reviewed model.", kept: "It was thrown away; nothing unverified is ever kept.", next: "Try again. If it keeps happening, the host is serving something else: don't use voice." },
  insufficient_storage: { what: "This browser hasn't enough free storage for the model.", kept: "Nothing was downloaded.", next: "Free some space (other sites' data, an old download), then try again, or type instead." },
  quota_exceeded: { what: "The browser refused to store more.", kept: "Files stored before this one are kept.", next: "Free some space, then try again, or type instead." },
  not_approved: { what: "That model isn't offered in the app.", kept: "Nothing was downloaded.", next: "Type instead." },
  model_corrupt: { what: "A stored model file was damaged.", kept: "It was removed; the rest were checked.", next: "Download again: only the missing file comes down." },
  incomplete: { what: "Some files are still missing.", kept: "What arrived and checked out is kept.", next: "Try again." },
  failed: { what: "The download stopped.", kept: "Nothing unverified was kept.", next: "Try again." },
};

export function blockerText(b: VoiceBlocker): string {
  return BLOCKER_TEXT[b];
}

function Facts({ plan }: { plan: VoicePlan }) {
  const m = plan.model;
  if (!m) return null;
  const free = plan.freeBytes;
  return (
    <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1.5 text-[0.8rem]">
      <dt className="text-paper/55">Model</dt>
      <dd className="text-paper" data-testid="echo-model-name">
        {m.label} <span className="text-paper/55">(OpenAI Whisper, Apache-2.0)</span>
      </dd>
      <dt className="text-paper/55">Hears</dt>
      <dd className="text-paper">English. Hindi and Hinglish by voice aren&apos;t offered yet; type them instead.</dd>
      <dt className="text-paper/55">Download</dt>
      <dd className="tabular text-paper" data-testid="echo-model-size">
        {megabytes(plan.downloadBytes)} <span className="text-paper/55">({plan.downloadBytes.toLocaleString("en-IN")} bytes, five files, each checked against its SHA-256)</span>
      </dd>
      <dt className="text-paper/55">Storage</dt>
      <dd className="text-paper">
        {megabytes(plan.downloadBytes)} in this browser{free !== null ? `, of ${storageSize(free)} it says is free` : ""}. Removable here at any time.
      </dd>
      <dt className="text-paper/55">Runs on</dt>
      <dd className="text-paper" data-testid="echo-model-device">
        {plan.device === "webgpu" ? "this device's graphics processor (WebGPU)" : "this device's processor (WebAssembly, one thread)"}
        {plan.device !== "webgpu" && plan.webgpu.api && <span className="text-paper/55"> · WebGPU isn&apos;t usable here{plan.webgpu.error ? ` (${plan.webgpu.error})` : ""}</span>}
      </dd>
    </dl>
  );
}

export function ModelPanel({ engine, controller, onType }: { engine: EngineState; controller: EchoController; onType: () => void }) {
  if (engine.phase === "idle" || engine.phase === "probing") {
    return (
      <div className="flex items-center gap-2 text-sm text-paper/65" role="status" data-testid="echo-probing">
        <ThreeBody size="inline" /> Checking what this device can run…
      </div>
    );
  }
  if (engine.phase === "unavailable") {
    return (
      <div className="space-y-3" data-testid="echo-voice-unavailable">
        <p className="text-sm font-semibold text-paper">Voice isn&apos;t available on this device</p>
        <ul className="list-disc space-y-1 pl-5 text-[0.82rem] text-paper/70">
          {(engine.plan.blockers.length ? engine.plan.blockers : (["no_microphone_api"] as VoiceBlocker[])).map((b) => (
            <li key={b}>{BLOCKER_TEXT[b]}</li>
          ))}
        </ul>
        <p className="text-[0.82rem] text-paper/60">Echo never sends your voice anywhere else to make up for it. Typing works the same way.</p>
        <Button size="sm" variant="outline" onClick={onType}>
          <Keyboard className="h-4 w-4" aria-hidden /> Type instead
        </Button>
      </div>
    );
  }
  if (engine.phase === "installing") {
    const p = engine.progress;
    const pct = p && p.total ? Math.min(100, Math.round((p.loaded / p.total) * 100)) : 0;
    const phase = !p ? "Starting the download…" : p.phase === "checking" ? "Checking what's already here…" : p.phase === "verifying" ? `Checking ${p.file ?? "a file"} against its SHA-256…` : p.phase === "storing" ? `Keeping ${p.file ?? "a file"} in this browser…` : p.phase === "done" ? "All files checked." : `Downloading ${p.file ?? ""}`;
    return (
      <div className="space-y-3" data-testid="echo-installing">
        <Facts plan={engine.plan} />
        <div>
          <div className="mb-1 flex items-center justify-between text-[0.8rem]">
            <span className="text-paper/70" data-testid="echo-install-phase">
              {phase}
            </span>
            <span className="tabular text-paper">{p ? `${megabytes(p.loaded)} of ${megabytes(p.total)}` : ""}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-paper/[0.08]" role="progressbar" aria-label="Model download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={() => controller.cancelInstall()} data-testid="echo-install-cancel">
          <X className="h-4 w-4" aria-hidden /> Cancel download
        </Button>
      </div>
    );
  }
  if (engine.phase === "not_installed" || engine.phase === "install_failed") {
    const failed = engine.phase === "install_failed" ? INSTALL_TEXT[engine.code] ?? INSTALL_TEXT.failed : null;
    const stored = engine.status?.bytesStored ?? 0;
    return (
      <div className="space-y-3" data-testid="echo-model-offer">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
          <p className="text-[0.85rem] leading-relaxed text-paper/80">
            Voice needs a speech model in this browser. It hears you <strong className="font-semibold text-paper">on this device</strong>: no recording or transcript is ever sent anywhere, and no paid service is involved. The model comes once from the model host (Hugging Face), as a public file.
          </p>
        </div>
        <Facts plan={engine.plan} />
        {stored > 0 && <p className="text-[0.8rem] text-paper/60">{megabytes(stored)} of it is already here and checked; only the rest is downloaded.</p>}
        {failed && (
          <div className="rounded-2xl border border-warning/40 bg-warning/[0.06] p-3 text-[0.82rem]" role="alert" data-testid="echo-install-error" data-code={engine.phase === "install_failed" ? engine.code : ""}>
            <p className="font-semibold text-paper">{failed.what}</p>
            <p className="mt-0.5 text-paper/70">
              {failed.kept} {failed.next}
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => controller.install()} data-testid="echo-install">
            <Download className="h-4 w-4" aria-hidden /> {failed ? "Try the download again" : `Download ${megabytes(engine.plan.downloadBytes)}`}
          </Button>
          <Button size="sm" variant="outline" onClick={onType}>
            <Keyboard className="h-4 w-4" aria-hidden /> Type instead
          </Button>
        </div>
      </div>
    );
  }
  if (engine.phase === "load_failed") {
    return (
      <div className="space-y-3" data-testid="echo-load-failed" role="alert">
        <p className="text-sm font-semibold text-paper">The speech model didn&apos;t start</p>
        <p className="text-[0.82rem] text-paper/70">
          {engine.code === "out_of_memory" ? "This device ran out of memory starting it." : engine.code === "gpu_device_lost" ? "The graphics processor stopped responding." : "It couldn't start on this device."} Nothing was recorded or changed. You can try again, check the stored files, or type instead.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void controller.retryLoad()}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Try again
          </Button>
          <Button size="sm" variant="outline" onClick={() => void controller.repairModel()}>
            <HardDrive className="h-4 w-4" aria-hidden /> Check stored files
          </Button>
          <Button size="sm" variant="subtle" onClick={onType}>
            <Keyboard className="h-4 w-4" aria-hidden /> Type instead
          </Button>
        </div>
      </div>
    );
  }
  return null;
}

/** For settings: the model as it is in this browser, with removal and a check of its files. */
export function ModelSettings({ engine, controller }: { engine: EngineState; controller: EchoController }) {
  if (!("plan" in engine) || !engine.plan.model) return <p className="text-[0.82rem] text-paper/60">Voice hasn&apos;t been set up in this browser.</p>;
  const installed = engine.phase === "ready" || engine.phase === "loading" || engine.phase === "load_failed";
  return (
    <div className={`${styles.surface} space-y-2 p-3`} data-testid="echo-model-settings">
      <p className="text-[0.82rem] text-paper">
        {engine.plan.model.label}: {installed ? `installed, ${megabytes(engine.plan.downloadBytes)} in this browser` : "not installed"}
        {engine.phase === "ready" ? ` · running on ${engine.device === "webgpu" ? "WebGPU" : "WebAssembly"}${engine.fellBack ? " (WebGPU couldn't run it)" : ""}` : ""}
      </p>
      {installed && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => void controller.repairModel()} data-testid="echo-model-check">
            <HardDrive className="h-4 w-4" aria-hidden /> Check stored files
          </Button>
          <Button size="sm" variant="danger" onClick={() => void controller.removeModel()} data-testid="echo-model-remove">
            <Trash2 className="h-4 w-4" aria-hidden /> Remove the model
          </Button>
        </div>
      )}
    </div>
  );
}
