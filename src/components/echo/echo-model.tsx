"use client";

import { Download, HardDrive, Keyboard, Mic, RefreshCw, ShieldCheck, Trash2, TriangleAlert, X } from "lucide-react";
import { Panel } from "@/components/flow/stage";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/misc";
import { ThreeBody } from "@/components/ui/loaders/three-body";
import type { EchoController, EngineState } from "./controller";
import { megabytes, storageSize } from "./labels";
import { engineTrouble } from "./presentation";
import type { VoicePlan } from "./voice-engine";
import styles from "./echo.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — setting voice up, one step at a time
   Step A says what voice is and what it costs (the pinned manifest's
   own byte count, this browser's storage), Step B shows the bytes as
   they arrive, and the voice screen takes over once the model starts.
   Every fact the old panel listed is still here, under More
   information: the model and its licence, what it hears, the exact
   bytes and their SHA-256 checks, the storage, where it runs.
   Nothing downloads until Download is pressed; nothing records after
   it until the person presses the orb.
   ════════════════════════════════════════════════════════════════ */

function Facts({ plan }: { plan: VoicePlan }) {
  const m = plan.model;
  if (!m) return null;
  const free = plan.freeBytes;
  return (
    <dl className={styles.facts}>
      <dt>Model</dt>
      <dd data-testid="echo-model-name">
        {m.label} <span className={styles.factsQuiet}>(OpenAI Whisper, Apache-2.0)</span>
      </dd>
      <dt>Hears</dt>
      <dd>English. Hindi and Hinglish by voice aren&apos;t offered yet; type them instead.</dd>
      <dt>Download</dt>
      <dd className="tabular" data-testid="echo-model-size">
        {megabytes(plan.downloadBytes)} <span className={styles.factsQuiet}>({plan.downloadBytes.toLocaleString("en-IN")} bytes, five files, each checked against its SHA-256)</span>
      </dd>
      <dt>Storage</dt>
      <dd>
        {megabytes(plan.downloadBytes)} in this browser{free !== null ? `, of ${storageSize(free)} it says is free` : ""}. Removable in Echo&apos;s settings at any time.
      </dd>
      <dt>Runs on</dt>
      <dd data-testid="echo-model-device">
        {plan.device === "webgpu" ? "this device's graphics processor (WebGPU)" : "this device's processor (WebAssembly, one thread)"}
        {plan.device !== "webgpu" && plan.webgpu.api && <span className={styles.factsQuiet}> · WebGPU isn&apos;t usable here{plan.webgpu.error ? ` (${plan.webgpu.error})` : ""}</span>}
      </dd>
      <dt>Privacy</dt>
      <dd>Recognition runs in this browser. No recording or transcript is sent anywhere, and no paid service is used. The model comes once from the model host (Hugging Face), as a public file.</dd>
    </dl>
  );
}

/** The summary under Step A's title: what the download is, in four short facts. */
function Glance({ plan }: { plan: VoicePlan }) {
  return (
    <ul className={styles.glance} aria-label="What enabling voice takes">
      <li>
        <span className={styles.glanceValue}>{megabytes(plan.downloadBytes)}</span>
        <span className={styles.glanceLabel}>one-time download</span>
      </li>
      <li>
        <span className={styles.glanceValue}>{plan.freeBytes !== null ? storageSize(plan.freeBytes) : "—"}</span>
        <span className={styles.glanceLabel}>free in this browser</span>
      </li>
      <li>
        <span className={styles.glanceValue}>English</span>
        <span className={styles.glanceLabel}>spoken language</span>
      </li>
      <li>
        <span className={styles.glanceValue}>On device</span>
        <span className={styles.glanceLabel}>nothing is sent anywhere</span>
      </li>
    </ul>
  );
}

function Technical({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <Disclosure summary="Technical details" className="mt-1">
      <p className={styles.technical}>{text}</p>
    </Disclosure>
  );
}

/**
 * Voice before it's ready: offered, downloading, failed, or not possible here. The
 * person can always carry on by typing; nothing on this card records anything.
 */
export function VoiceSetup({ engine, controller, onType, typedOffered = true }: { engine: EngineState; controller: EchoController; onType: () => void; typedOffered?: boolean }) {
  if (engine.phase === "unavailable") {
    const trouble = engineTrouble(engine)!;
    return (
      <Panel className={styles.setup} data-testid="echo-voice-unavailable">
        <span className={styles.setupIcon} data-tone="quiet" aria-hidden>
          <Keyboard className="h-5 w-5" />
        </span>
        <h4 className={styles.setupTitle}>{trouble.title}</h4>
        <p className={styles.setupBody}>{trouble.body} Echo never sends your voice anywhere else to make up for it. Typing does everything voice does.</p>
        {typedOffered && (
          <div className={styles.setupActions}>
            <Button size="lg" onClick={onType} data-testid="echo-choose-typed">
              <Keyboard className="h-4 w-4" aria-hidden /> Start typing
            </Button>
          </div>
        )}
        <Technical text={trouble.technical} />
      </Panel>
    );
  }

  if (engine.phase === "installing") {
    const p = engine.progress;
    const pct = p && p.total ? Math.min(100, Math.round((p.loaded / p.total) * 100)) : 0;
    const file = p?.file?.split("/").pop() ?? null;
    const phase = !p
      ? "Starting the download…"
      : p.phase === "checking"
        ? "Checking what's already here…"
        : p.phase === "verifying"
          ? `Checking ${file ?? "a file"} against its SHA-256…`
          : p.phase === "storing"
            ? `Keeping ${file ?? "a file"} in this browser…`
            : p.phase === "done"
              ? "All files checked."
              : `Downloading ${file ?? "the model"}`;
    const measurable = Boolean(p && p.total && (p.phase === "downloading" || p.phase === "verifying" || p.phase === "storing" || p.phase === "done"));
    return (
      <Panel className={styles.setup} data-testid="echo-installing">
        <span className={styles.setupIcon} aria-hidden>
          <Download className="h-5 w-5" />
        </span>
        <h4 className={styles.setupTitle}>Downloading the voice model</h4>
        <p className={styles.setupBody}>Each file is checked before it&apos;s kept. Nothing records while this runs.</p>
        <div className={styles.progressBlock}>
          <div className={styles.progressHead}>
            <span data-testid="echo-install-phase">{phase}</span>
            <span className="tabular">{p && p.total ? `${megabytes(p.loaded)} of ${megabytes(p.total)}` : ""}</span>
          </div>
          {measurable ? (
            <div className={styles.progress} role="progressbar" aria-label="Model download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${pct}%`}>
              <div className={styles.progressFill} style={{ width: `${pct}%` }} />
            </div>
          ) : (
            <div className={styles.progressWait} role="status">
              <ThreeBody size="small" /> <span>{phase}</span>
            </div>
          )}
        </div>
        <div className={styles.setupActions}>
          <Button size="md" variant="outline" onClick={() => controller.cancelInstall()} data-testid="echo-install-cancel">
            <X className="h-4 w-4" aria-hidden /> Cancel download
          </Button>
          {typedOffered && (
            <Button size="md" variant="subtle" onClick={onType}>
              <Keyboard className="h-4 w-4" aria-hidden /> Type while it downloads
            </Button>
          )}
        </div>
      </Panel>
    );
  }

  if (engine.phase === "load_failed") {
    const trouble = engineTrouble(engine)!;
    return (
      <Panel className={styles.setup} tone="attention" data-testid="echo-load-failed" role="alert">
        <span className={styles.setupIcon} data-tone="attention" aria-hidden>
          <TriangleAlert className="h-5 w-5" />
        </span>
        <h4 className={styles.setupTitle}>{trouble.title}</h4>
        <p className={styles.setupBody}>{trouble.body}</p>
        <div className={styles.setupActions}>
          <Button size="md" onClick={() => void controller.retryLoad()}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Try again
          </Button>
          <Button size="md" variant="outline" onClick={() => void controller.repairModel()}>
            <HardDrive className="h-4 w-4" aria-hidden /> Check stored files
          </Button>
          {typedOffered && (
            <Button size="md" variant="subtle" onClick={onType}>
              <Keyboard className="h-4 w-4" aria-hidden /> Type instead
            </Button>
          )}
        </div>
        <Technical text={trouble.technical} />
      </Panel>
    );
  }

  if (engine.phase === "not_installed" || engine.phase === "install_failed") {
    const trouble = engineTrouble(engine);
    const stored = engine.status?.bytesStored ?? 0;
    return (
      <Panel className={styles.setup} data-testid="echo-model-offer">
        <span className={styles.setupIcon} aria-hidden>
          <Mic className="h-5 w-5" />
        </span>
        <h4 className={styles.setupTitle}>Speak instead of typing</h4>
        <p className={styles.setupBody}>Echo recognises supported speech on this device. A one-time download is required.</p>
        <Glance plan={engine.plan} />
        {stored > 0 && <p className={styles.setupNote}>{megabytes(stored)} of it is already here and checked; only the rest is downloaded.</p>}
        {trouble && (
          <div className={styles.trouble} role="alert" data-testid="echo-install-error" data-code={engine.phase === "install_failed" ? engine.code : ""}>
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
            <div className="min-w-0">
              <p className="font-semibold text-paper">{trouble.title}</p>
              <p className="mt-0.5 text-paper/70">{trouble.body}</p>
              <Technical text={trouble.technical} />
            </div>
          </div>
        )}
        <div className={styles.setupActions}>
          <Button size="lg" onClick={() => controller.install()} data-testid="echo-install">
            <Download className="h-4 w-4" aria-hidden /> {trouble ? "Try the download again" : "Download and enable voice"}
          </Button>
          {typedOffered && (
            <Button size="lg" variant="outline" onClick={onType} data-testid="echo-choose-typed">
              <Keyboard className="h-4 w-4" aria-hidden /> Continue by typing
            </Button>
          )}
        </div>
        <Disclosure summary="More information">
          <div className={styles.moreInfo}>
            <Facts plan={engine.plan} />
            <p className="flex items-start gap-2 text-[0.78rem] text-paper/65">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              Nothing downloads until you press Download, and the microphone stays off until you press the orb.
            </p>
          </div>
        </Disclosure>
      </Panel>
    );
  }
  return null;
}

/** For settings: voice and language, with a check of the stored files and removal. */
export function ModelSettings({ engine, controller, onSetUp }: { engine: EngineState; controller: EchoController; onSetUp?: () => void }) {
  const planned = "plan" in engine && engine.plan.model ? engine.plan : null;
  const installed = engine.phase === "ready" || engine.phase === "loading" || engine.phase === "load_failed";
  return (
    <Panel className="grid gap-3 p-4" data-testid="echo-model-settings">
      <dl className={styles.facts}>
        <dt>Voice</dt>
        <dd>
          {planned ? (
            <>
              {planned.model!.label}: {installed ? `downloaded, ${megabytes(planned.downloadBytes)} in this browser` : engine.phase === "installing" ? "downloading" : engine.phase === "unavailable" ? "not available here" : "not downloaded"}
              {engine.phase === "ready" ? ` · running on ${engine.device === "webgpu" ? "WebGPU" : "WebAssembly"}${engine.fellBack ? " (WebGPU couldn't run it)" : ""}` : ""}
            </>
          ) : (
            "Not set up in this browser yet."
          )}
        </dd>
        <dt>Speak in</dt>
        <dd>English</dd>
        <dt>Type in</dt>
        <dd>English, Hindi or Hinglish. Typing needs nothing downloaded.</dd>
        {planned && (
          <>
            <dt>Download</dt>
            <dd className="tabular">
              {megabytes(planned.downloadBytes)} <span className={styles.factsQuiet}>({planned.downloadBytes.toLocaleString("en-IN")} bytes, each file checked against its SHA-256)</span>
            </dd>
            <dt>Runs on</dt>
            <dd>{planned.device === "webgpu" ? "This device's graphics processor (WebGPU)" : planned.device === "wasm" ? "This device's processor (WebAssembly)" : "Not available here"}</dd>
          </>
        )}
      </dl>
      {installed ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => void controller.repairModel()} data-testid="echo-model-check">
            <HardDrive className="h-4 w-4" aria-hidden /> Check stored files
          </Button>
          <Button size="sm" variant="danger" onClick={() => void controller.removeModel()} data-testid="echo-model-remove">
            <Trash2 className="h-4 w-4" aria-hidden /> Remove downloaded model
          </Button>
        </div>
      ) : (
        !planned &&
        onSetUp && (
          <div>
            <Button size="sm" variant="outline" onClick={onSetUp} data-testid="echo-settings-set-up-voice">
              <Mic className="h-4 w-4" aria-hidden /> Set up voice
            </Button>
          </div>
        )
      )}
    </Panel>
  );
}
