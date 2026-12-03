/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO LAB — the developer harness
   A separate local app for trying Phases 02 and 03 end to end on
   synthetic accounts: install a model, record from the microphone, read
   and correct the transcript, run the nine agents, inspect the context
   and the proposals, approve some, apply them to the synthetic account
   and see them verified, switch accounts mid-way. Phase 03 adds the
   confirmation contract for every module: the questions with their
   choices, approval of every valid change, receipts and the lifecycle.

   It is not the product and never deploys: built by
   scripts/echo-lab.mjs into .echo-cache/lab and served on 127.0.0.1.
   The records are synthetic (tests/echo/fixtures.ts) in an in-memory
   store and an in-memory cloud; nothing is persisted except installed
   model files in this origin's Cache Storage. Audio stays in memory and
   is dropped once transcribed.
   ════════════════════════════════════════════════════════════════ */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import type { EchoApproval } from "@/lib/echo/actions/protocol";
import type { AccountScope, ActionProposal, Clarification, EchoResult, Value } from "@/lib/echo/types";
import { buildConfirmation } from "@/lib/echo/confirmation";
import { snapshotFromStore } from "@/lib/echo/context";
import type { ExecutionReport } from "@/lib/echo/orchestrator";
import { probeCapabilities } from "@/lib/echo/browser/capabilities";
import { MicrophoneCapture } from "@/lib/echo/browser/capture";
import { CacheModelStore, HttpFetcher, SubtleHasher } from "@/lib/echo/browser/model-store";
import { planExecution, withoutWebGpu, type CapabilityReport, type ExecutionPlan } from "@/lib/echo/models/capability";
import { InstallError, ModelInstaller, type Fetcher, type InstallProgress, type ModelStatus } from "@/lib/echo/models/installer";
import { downloadSize, manifestEntry, MODEL_CATALOGUE, type ModelEntry } from "@/lib/echo/models/manifest";
import { RecognizerClient, type WorkerPort } from "@/lib/echo/speech/client";
import { SpeechError, type SpeechLanguage } from "@/lib/echo/speech/contracts";
import type { Device } from "@/lib/echo/speech/protocol";
import { vocabularyPrompts } from "@/lib/echo/speech/vocabulary";
import { VoiceSession, type VoiceView } from "@/lib/echo/session/voice-session";
import { batchAccountWrites, setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, STORE_VERSION, useChronicle } from "@/lib/store";
import { chronicleStoreAdapter } from "@/lib/sync/store-adapter";
import { SyncEngine } from "@/lib/sync/engine";
import type { ChronicleData } from "@/lib/types";
import { accountId, NOW, phase03Data, snapshotOf, syntheticData, TODAY, YESTERDAY, ZONE } from "../../tests/echo/fixtures";
import { MemoryCloud, memoryBase } from "../../tests/echo/cloud";
import { MemoryStorage } from "../../tests/memory-storage";

/* ── the synthetic environment ─────────────────────────────── */

setStorageBackend(new MemoryStorage() as unknown as Storage);
setActiveAccount(null);

const ACCOUNTS = {
  a: { id: accountId("lab-a"), label: "Synthetic A (medium)", data: () => syntheticData("medium") },
  b: { id: accountId("lab-b"), label: "Synthetic B (small)", data: () => syntheticData("small") },
  p3: { id: accountId("lab-p3"), label: "Synthetic P3 (Phase 03 fixture v3)", data: () => phase03Data("medium") },
} as const;
type AccountKey = keyof typeof ACCOUNTS;

const env = {
  scope: null as AccountScope | null,
  generation: 0,
  key: null as AccountKey | null,
  cloud: null as MemoryCloud | null,
  engine: null as SyncEngine | null,
  deviceClock: false,
};

async function signIn(key: AccountKey): Promise<void> {
  env.engine?.stop();
  env.generation++;
  const account = ACCOUNTS[key];
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(account.data()) });
  const cloud = new MemoryCloud();
  const adapter = chronicleStoreAdapter(account.id);
  cloud.seed(adapter.read());
  const engine = new SyncEngine({ transport: cloud.transport(), store: adapter, baseStore: memoryBase(), pristine: false, schema: STORE_VERSION, debounceMs: 60_000 });
  await engine.start();
  env.cloud = cloud;
  env.engine = engine;
  env.key = key;
  env.scope = { accountId: account.id, generation: env.generation };
}

function signOut(): void {
  env.engine?.stop();
  env.engine = null;
  env.cloud = null;
  env.key = null;
  env.generation++;
  env.scope = null;
  useChronicle.setState(blankChronicleState());
}

const state = () => useChronicle.getState() as unknown as ChronicleData;

/**
 * The lab's clock: the synthetic "now" of the fixtures, moving on from when
 * the page opened, or the device's clock when that box is ticked. Proposals,
 * approvals and execution all read it, so an approval never looks older than
 * its proposal (approvals expire 15 minutes after).
 */
const opened = performance.now();
const labNow = () => (env.deviceClock ? new Date().toISOString() : new Date(Date.parse(NOW) + (performance.now() - opened)).toISOString());
const minutesOf = (subjectId: string, date: string) => Math.round((state().journal.find((j) => j.date === date)?.blocks ?? []).filter((b) => b.subjectId === subjectId).reduce((a, b) => a + b.hours * 60, 0));

/* ── network log: every request this page makes ───────────── */

interface NetEntry {
  at: string;
  url: string;
  kind: string;
  bytes: number | null;
}
const netLog: NetEntry[] = [];
const netListeners = new Set<() => void>();
const logNet = (e: NetEntry) => {
  netLog.push(e);
  if (netLog.length > 300) netLog.shift();
  for (const l of netListeners) l();
};
if (typeof PerformanceObserver === "function") {
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as PerformanceResourceTiming[]) logNet({ at: new Date().toISOString().slice(11, 19), url: e.name, kind: e.initiatorType, bytes: e.transferSize || null });
    }).observe({ type: "resource", buffered: true });
  } catch {
    // Resource timing isn't observable here.
  }
}

/** The installer's fetcher, logged: the only requests Echo itself makes. */
class LoggedFetcher implements Fetcher {
  private readonly inner = new HttpFetcher();
  async get(url: string, signal: AbortSignal) {
    logNet({ at: new Date().toISOString().slice(11, 19), url, kind: "echo-install (GET)", bytes: null });
    return this.inner.get(url, signal);
  }
}

/* ── Echo, the recogniser and the voice session ────────────── */

const echo = new EchoOrchestrator();
const capture = new MicrophoneCapture();
const client = new RecognizerClient({
  createWorker: () => new Worker(new URL("./worker.js", location.href), { type: "module", name: "echo-transcription" }) as unknown as WorkerPort,
  idleMs: 10 * 60_000,
});
const store = new CacheModelStore();
const hasher = new SubtleHasher();

const viewListeners = new Set<(v: VoiceView) => void>();
const session = new VoiceSession({
  capture,
  recognizer: client,
  echo,
  scope: () => env.scope,
  snapshot: () => snapshotOf(state(), env.scope?.accountId ?? ""),
  reference: () => ({ now: labNow(), timeZone: ZONE, weekStart: 1 }),
  permissions: () => ({ health: true, diary: false }),
  settings: { language: "auto", prompt: vocabularyPrompts(), providerId: "echo-lab-whisper-base-int8", partialEveryMs: 1_500 },
  clock: { now: () => Date.now() },
  onChange: (v) => {
    for (const l of viewListeners) l(v);
  },
});

// The microphone never stays on in the background.
addEventListener("pagehide", () => {
  session.cancel();
  capture.stop();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") session.pause();
});

// For the end-to-end test: what the page holds right now, nothing it could change.
(globalThis as unknown as { __echoLab: unknown }).__echoLab = {
  view: () => session.view(),
  liveTracks: () => capture.liveTracks(),
  client: () => ({ ...client.state }),
  scope: () => env.scope,
  polity: (date: string) => minutesOf("polity", date),
  net: () => [...netLog],
  // Phase 03: how many records a collection holds, a book's page and the account's receipts.
  count: (key: string) => {
    const v = (state() as unknown as Record<string, unknown>)[key];
    return Array.isArray(v) ? v.length : null;
  },
  page: (bookId: string) => state().books.find((b) => b.id === bookId)?.currentPage ?? null,
  receipts: () => state().profile?.echo?.receipts?.length ?? 0,
};

/* ── formatting ────────────────────────────────────────────── */

function valueText(v: Value | null | undefined): string {
  if (!v) return "—";
  if (v.kind === "number") return `${Math.round(v.value * 1000) / 1000}${v.unit ? ` ${v.unit}` : ""}`;
  if (v.kind === "night") return `${v.bedtime ?? "?"} → ${v.wakeTime ?? "?"}`;
  if (v.kind === "ref") return v.id;
  if (v.kind === "flag") return String(v.value);
  if (v.kind === "clock") return v.value;
  if (v.kind === "list") return v.items.join(" · ");
  if (v.kind === "record") return [v.label, ...v.fields.map((f) => `${f.label}: ${f.value}${f.origin === "said" ? "" : ` (${f.origin})`}`)].join(" · ");
  return v.text !== undefined ? v.text : `${v.length} chars`;
}
const mb = (n: number) => `${(n / 1_000_000).toFixed(1)} MB`;
const ATTENTION = new Set(["invalid", "ambiguous", "needs_info", "conflicting"]);
const ERROR_TEXT: Record<string, string> = {
  permission_denied: "Microphone permission was denied. Allow it for localhost in the browser's site settings, then try again.",
  no_microphone: "No microphone was found.",
  device_in_use: "The microphone is in use by another app.",
  insecure_context: "The microphone needs https or localhost.",
  capture_unsupported: "This browser can't capture audio here.",
  model_not_installed: "Install and load a model first.",
  no_speech: "No speech was heard.",
  account_changed: "Signed out or switched account: nothing was kept.",
  device_disconnected: "The microphone was disconnected; what was recorded before is kept.",
  max_duration: "The recording reached its 2-minute limit and stopped.",
};

/* ── components ────────────────────────────────────────────── */

function useVoiceView(): VoiceView {
  const [view, setView] = useState<VoiceView>(() => session.view());
  useEffect(() => {
    viewListeners.add(setView);
    return () => {
      viewListeners.delete(setView);
    };
  }, []);
  return view;
}

function useNetLog(): NetEntry[] {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    netListeners.add(l);
    return () => {
      netListeners.delete(l);
    };
  }, []);
  return netLog;
}

function Waveform({ view }: { view: VoiceView }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const history = useRef<number[]>([]);
  useEffect(() => {
    if (view.state === "recording") {
      history.current.push(view.level.rmsDb);
      if (history.current.length > 160) history.current.shift();
    } else if (view.state === "idle") history.current = [];
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const w = (c.width = c.clientWidth * devicePixelRatio);
    const h = (c.height = c.clientHeight * devicePixelRatio);
    ctx.clearRect(0, 0, w, h);
    const bars = history.current;
    const bw = w / 160;
    ctx.fillStyle = "rgb(14 107 196)";
    bars.forEach((db, i) => {
      const a = Math.max(0, Math.min(1, (db + 70) / 60));
      const bh = Math.max(2, a * h);
      ctx.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - 1), bh);
    });
  }, [view]);
  return <canvas className="wave" ref={canvas} data-testid="waveform" aria-label="Input level over time" />;
}

function ModelPane({ caps, modelId, setModelId, device, setDevice, plan, onLoaded }: { caps: CapabilityReport | null; modelId: string; setModelId: (id: string) => void; device: Device | "auto"; setDevice: (d: Device | "auto") => void; plan: ExecutionPlan | null; onLoaded: (info: string) => void }) {
  const [source, setSource] = useState<"mirror" | "hub">("mirror");
  const [status, setStatus] = useState<Record<string, ModelStatus>>({});
  const [progress, setProgress] = useState<InstallProgress | null>(null);
  const [message, setMessage] = useState<string>("");
  const abort = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    const installer = new ModelInstaller(store, new LoggedFetcher(), hasher);
    const next: Record<string, ModelStatus> = {};
    for (const m of MODEL_CATALOGUE) next[m.id] = await installer.status(m);
    setStatus(next);
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const entry = manifestEntry(modelId) as ModelEntry;
  const install = async () => {
    const controller = new AbortController();
    abort.current = controller;
    setMessage("");
    const installer = new ModelInstaller(store, new LoggedFetcher(), hasher, { base: source === "mirror" ? `${location.origin}/mirror` : undefined });
    try {
      await installer.install(entry, setProgress, controller.signal);
      setMessage(`${entry.label} installed and verified (SHA-256 of every file).`);
    } catch (e) {
      setMessage(e instanceof InstallError ? `Install stopped: ${e.code}${e.file ? ` (${e.file})` : ""}. ${e.message}` : `Install failed: ${(e as Error).message}`);
    } finally {
      abort.current = null;
      setProgress(null);
      void refresh();
    }
  };
  const load = async () => {
    if (!plan || !caps) return;
    const chosen: Device = device === "auto" ? (plan.device ?? "wasm") : device;
    setMessage(`Loading ${entry.label} on ${chosen}…`);
    try {
      const r = await client.load(modelId, chosen, plan.threads);
      onLoaded(`${entry.label} on ${chosen}, ${plan.threads} thread(s): ${r.reused ? "already loaded" : `${Math.round(r.loadMs)} ms`}`);
      setMessage("");
    } catch (e) {
      if (e instanceof SpeechError && e.code === "webgpu_failed") {
        const fallback = withoutWebGpu(plan, caps);
        const r = await client.load(modelId, "wasm", fallback.threads);
        onLoaded(`${entry.label}: WebGPU failed, on WebAssembly with ${fallback.threads} thread(s): ${Math.round(r.loadMs)} ms`);
        setMessage("");
        return;
      }
      setMessage(`Load failed: ${e instanceof SpeechError ? e.code : ""} ${(e as Error).message}`);
    }
  };
  const s = status[modelId];
  return (
    <section className="pane" data-testid="model-pane">
      <h2>Model</h2>
      <div className="row">
        <select value={modelId} onChange={(e) => setModelId(e.target.value)} data-testid="model-select" aria-label="Model">
          {MODEL_CATALOGUE.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} · {mb(downloadSize(m))} · {m.status}
            </option>
          ))}
        </select>
        <select value={source} onChange={(e) => setSource(e.target.value as "mirror" | "hub")} aria-label="Download from" data-testid="source-select">
          <option value="mirror">from this lab's local mirror</option>
          <option value="hub">from Hugging Face (pinned revision)</option>
        </select>
      </div>
      <div className="quiet">{entry.note}</div>
      <div className="row">
        <span data-testid="model-status">{s ? (s.installed ? "Installed" : `Not installed (${mb(s.bytesStored)} of ${mb(s.bytesTotal)} stored)`) : "…"}</span>
        {progress ? (
          <button onClick={() => abort.current?.abort()} data-testid="install-cancel">
            Cancel install
          </button>
        ) : (
          <button className="primary" onClick={install} disabled={s?.installed} data-testid="install">
            Install
          </button>
        )}
        <button
          onClick={async () => {
            const r = await new ModelInstaller(store, new LoggedFetcher(), hasher).validate(entry);
            setMessage(`Validated: ${r.ok.length} file(s) match, ${r.removed.length} removed.`);
            void refresh();
          }}
          disabled={!s?.bytesStored}
        >
          Validate
        </button>
        <button
          className="danger"
          onClick={async () => {
            client.dispose();
            await new ModelInstaller(store, new LoggedFetcher(), hasher).remove(entry);
            setMessage(`${entry.label} removed.`);
            void refresh();
          }}
          disabled={!s?.bytesStored}
        >
          Remove
        </button>
      </div>
      {progress && (
        <div>
          <div className="progress" aria-label="Install progress">
            <div style={{ width: `${(100 * progress.loaded) / Math.max(1, progress.total)}%` }} />
          </div>
          <div className="quiet" data-testid="install-progress">
            {progress.phase} {progress.file ?? ""} · {mb(progress.loaded)} / {mb(progress.total)}
          </div>
        </div>
      )}
      <div className="row">
        <label className="quiet" htmlFor="device">
          Device
        </label>
        <select id="device" value={device} onChange={(e) => setDevice(e.target.value as Device | "auto")}>
          <option value="auto">auto ({plan?.device ?? "—"})</option>
          <option value="wasm">WebAssembly</option>
          <option value="webgpu">WebGPU</option>
        </select>
        <button className="primary" onClick={load} disabled={!s?.installed || !plan?.recognition} data-testid="load">
          Load model
        </button>
      </div>
      {message && <div className="notice">{message}</div>}
    </section>
  );
}

function CapabilityPane({ caps, plan }: { caps: CapabilityReport | null; plan: ExecutionPlan | null }) {
  if (!caps || !plan) return <section className="pane">Probing this browser…</section>;
  return (
    <section className="pane" data-testid="capabilities">
      <h2>This device</h2>
      <table>
        <tbody>
          <tr>
            <th>Secure context</th>
            <td>{String(caps.secureContext)}</td>
            <th>Workers</th>
            <td>{String(caps.workers)}</td>
          </tr>
          <tr>
            <th>WASM SIMD</th>
            <td>{String(caps.wasmSimd)}</td>
            <th>WASM threads</th>
            <td>{String(caps.wasmThreads)}</td>
          </tr>
          <tr>
            <th>WebGPU</th>
            <td colSpan={3}>
              api {String(caps.webgpu.api)}, adapter {String(caps.webgpu.adapter)}, device {String(caps.webgpu.device)}
              {caps.webgpu.error ? ` (${caps.webgpu.error})` : ""}
            </td>
          </tr>
          <tr>
            <th>CPU threads</th>
            <td>{caps.hardwareConcurrency}</td>
            <th>Memory</th>
            <td>{caps.deviceMemoryGb ?? "not reported"} GB</td>
          </tr>
          <tr>
            <th>Storage</th>
            <td colSpan={3}>
              {caps.storage.quotaBytes ? `${mb(caps.storage.quotaBytes - (caps.storage.usageBytes ?? 0))} free` : "unknown"} · Cache Storage {String(caps.storage.cacheApi)}
            </td>
          </tr>
          <tr>
            <th>Capture</th>
            <td colSpan={3}>
              getUserMedia {String(caps.capture.getUserMedia)}, AudioWorklet {String(caps.capture.audioWorklet)}
            </td>
          </tr>
        </tbody>
      </table>
      <div data-testid="plan">
        Plan: recognition <b>{String(plan.recognition)}</b>, device <b>{plan.device ?? "none"}</b>, {plan.threads} thread(s), partials {String(plan.partials)}
        {plan.blockers.length ? ` · blocked by ${plan.blockers.join(", ")}` : ""}
      </div>
      <ul className="quiet">
        {plan.notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </section>
  );
}

function ProposalCard({ p, checked, onToggle, disabled }: { p: ActionProposal; checked: boolean; onToggle: () => void; disabled: boolean }) {
  const cls = p.state === "valid" ? "valid" : ATTENTION.has(p.state) ? "attention" : "";
  return (
    <div className={`proposal ${cls}`} data-testid="proposal" data-field={p.fieldId} data-state={p.state}>
      <div className="row">
        {p.state === "valid" && <input type="checkbox" checked={checked} onChange={onToggle} disabled={disabled} aria-label={`Select ${p.fieldId}`} data-testid="proposal-select" />}
        <b>{p.fieldId}</b>
        <span className={`badge ${p.state === "valid" ? "valid" : ATTENTION.has(p.state) ? "warn" : ""}`}>{p.state}</span>
        <span className="quiet">{p.operation}</span>
        <span className="quiet">{p.effectiveDate ?? ""}</span>
      </div>
      <div>
        {valueText(p.existing)} → <b data-testid="proposed-value">{valueText(p.proposed)}</b>
        {p.delta ? <span className="quiet"> (Δ {valueText(p.delta)})</span> : null}
      </div>
      {p.warnings.length > 0 && (
        <div className="row">
          {p.warnings.map((w) => (
            <span key={w} className="badge warn" data-testid="warning">
              {w}
            </span>
          ))}
        </div>
      )}
      {p.reasons.length > 0 && <div className="quiet">reasons: {p.reasons.join(", ")}</div>}
      {p.options.length > 0 && <div className="quiet">options: {p.options.map((o) => o.label).join(" · ")}</div>}
      <div className="quiet">
        from “{p.source.text}” · entities {p.evidence.entities.map((e) => `${e.role}:${e.id} (${e.tier})`).join(", ") || "none"} · intent {p.evidence.intent.join(", ")}
      </div>
    </div>
  );
}

function ContextPane({ tick, onChange }: { tick: number; onChange: () => void }) {
  const s = state();
  const plan = s.plans?.find((p) => p.items?.some((i) => i.id === "item-federalism"));
  const objective = plan?.items?.find((i) => i.id === "item-federalism");
  const water = s.lifeLog?.find((l) => l.date === TODAY)?.waterLiters ?? null;
  return (
    <section className="pane" data-testid="context">
      <h2>Context inspector</h2>
      <div className="quiet">What the agents read for {env.scope?.accountId ?? "nobody"} (generation {env.scope?.generation ?? "—"}). Today is {TODAY} (synthetic).</div>
      <table>
        <tbody>
          <tr>
            <th>Subjects</th>
            <td>{s.subjects?.length ?? 0}</td>
            <th>Journal days</th>
            <td>{s.journal?.length ?? 0}</td>
          </tr>
          <tr>
            <th>Revisions</th>
            <td>{s.revisions?.length ?? 0}</td>
            <th>Plans</th>
            <td>{s.plans?.length ?? 0}</td>
          </tr>
          <tr>
            <th>Goals</th>
            <td>{s.goals?.length ?? 0}</td>
            <th>Habits</th>
            <td>{s.habits?.length ?? 0}</td>
          </tr>
          <tr>
            <th>Polity yesterday</th>
            <td data-testid="polity-yesterday">{minutesOf("polity", YESTERDAY)} min</td>
            <th>Polity today</th>
            <td data-testid="polity-today">{minutesOf("polity", TODAY)} min</td>
          </tr>
          <tr>
            <th>Water today</th>
            <td data-testid="water-today">{water ?? "—"} L</td>
            <th>Weekly objective</th>
            <td data-testid="objective-status">{objective ? `${objective.title}: ${objective.status}` : "—"}</td>
          </tr>
        </tbody>
      </table>
      <div className="row">
        <span className="quiet">Scenario setup (the harness edits the synthetic store directly):</span>
        <button
          onClick={() => {
            useChronicle.setState({ lifeLog: state().lifeLog.map((l) => (l.date === TODAY ? { ...l, waterLiters: 1.5 } : l)) } as never);
            onChange();
          }}
          disabled={!env.scope}
          data-testid="setup-water"
        >
          Water today = 1.5 L
        </button>
        <button
          onClick={() => {
            useChronicle.setState({ plans: state().plans.map((p) => ({ ...p, items: p.items?.map((i) => (i.id === "item-federalism" ? { ...i, status: "completed" as const, completedOn: TODAY, completedAt: `${TODAY}T08:00:00.000Z` } : i)) })) } as never);
            onChange();
          }}
          disabled={!env.scope}
          data-testid="setup-objective"
        >
          Weekly objective = completed
        </button>
      </div>
      <span className="quiet">refresh #{tick}</span>
    </section>
  );
}

const MANDATORY_DEMO =
  "Today I studied Polity for three hours and another two hours of History. I completed Fundamental Rights, revised Parliament, drank one more litre of water, ran four kilometres, completed my meditation habit, scored 110 out of 200 in my Prelims GS mock and finished my weekly History objective. I also read thirty more pages of Spectrum. Record my biggest achievement as completing Modern History.";

/**
 * Phase 03: the confirmation contract for any module. What a confirmation
 * screen would show, built by buildConfirmation: each change in words with
 * where every value came from, the questions and their choices (a choice
 * re-runs the same request with the answer), notices and what wasn't
 * recorded; then every valid change approved and applied, with its receipt.
 */
function Phase03Pane({ fromVoice, onApplied }: { fromVoice: string; onApplied: () => void }) {
  const [text, setText] = useState("");
  const [requestId, setRequestId] = useState("");
  const [clarifications, setClarifications] = useState<Clarification[]>([]);
  const [result, setResult] = useState<EchoResult | null>(null);
  const [report, setReport] = useState<ExecutionReport | null>(null);
  const [busy, setBusy] = useState(false);
  const contract = useMemo(() => (result ? buildConfirmation(result) : null), [result]);

  const run = async (words: string, id: string, answers: Clarification[]) => {
    if (!env.scope || !words.trim()) return;
    setBusy(true);
    try {
      const r = await echo.propose(
        { requestId: id, scope: env.scope, text: words, source: { kind: "typed", providerId: "echo-lab-phase03" }, reference: { now: labNow(), timeZone: ZONE, weekStart: 1 }, permissions: { health: true, diary: true }, ...(answers.length ? { clarifications: answers } : {}) },
        snapshotFromStore(state(), env.scope.accountId),
      );
      setResult(r);
      setReport(null);
    } finally {
      setBusy(false);
    }
  };
  const proposeNew = () => {
    const id = `lab-p3-${Math.round(performance.now())}`;
    setRequestId(id);
    setClarifications([]);
    void run(text, id, []);
  };
  const answer = (changeKey: string, choice: Clarification["choice"]) => {
    // A new answer to the same question replaces the old one.
    const same = (a: Clarification["choice"], b: Clarification["choice"]) =>
      a.kind === b.kind && (a.kind !== "value" || (b.kind === "value" && a.name === b.name)) && (a.kind !== "entity" || (b.kind === "entity" && a.role === b.role));
    const next = [...clarifications.filter((c) => !(c.changeKey === changeKey && same(c.choice, choice))), { changeKey, choice }];
    setClarifications(next);
    void run(text, requestId, next);
  };
  const apply = async () => {
    if (!result || !contract || !env.scope) return;
    const approval = echo.approve(result, contract.approvable, labNow());
    if ("refused" in approval) return;
    setBusy(true);
    try {
      const target = { kind: "synthetic" as const, accountId: env.scope.accountId, store: useChronicle, generation: () => env.scope?.generation ?? -1, flush: () => env.engine!.flush(5_000), readRemote: async () => (env.cloud?.row?.data ?? null) as never, batchWrites: batchAccountWrites };
      setReport(await echo.execute(result, approval, target, { now: labNow(), deviceDay: TODAY }));
    } finally {
      setBusy(false);
      onApplied();
    }
  };
  const receipts = state().profile?.echo?.receipts?.length ?? 0;

  return (
    <section className="pane" data-testid="phase03">
      <h2>Phase 03 · every module, the confirmation contract</h2>
      <div className="quiet">Typed or from the voice transcript. Answers re-run the same request; approval covers every valid change, in an order that keeps what builds on what. Running the same request again after it applied shows its receipts at work: nothing applies twice.</div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} data-testid="p3-text" aria-label="Phase 03 request" />
      <div className="row">
        <button onClick={() => setText(MANDATORY_DEMO)} data-testid="p3-load-demo">
          The mandatory demo
        </button>
        <button onClick={() => setText(fromVoice)} disabled={!fromVoice} data-testid="p3-from-voice">
          Use the voice transcript
        </button>
        <button className="primary" onClick={proposeNew} disabled={busy || !text.trim() || !env.scope} data-testid="p3-propose">
          Propose
        </button>
        <button onClick={() => void run(text, requestId, clarifications)} disabled={busy || !requestId || !text.trim() || !env.scope} data-testid="p3-rerun">
          Run the same request again
        </button>
        <span className="quiet">request {requestId || "—"} · {clarifications.length} answer(s) · receipts in the account: <span data-testid="p3-receipts">{receipts}</span></span>
      </div>
      {contract && result && (
        <>
          <div className="quiet" data-testid="p3-status" data-batch={result.batchId || `refused-${result.requestId}`}>
            {result.status} · {Object.entries(contract.counts).filter(([, n]) => n).map(([s, n]) => `${n} ${s}`).join(", ")} · approval expires {contract.expiresAt?.slice(11, 19)} UTC
          </div>
          {contract.groups.map((g) => (
            <div key={g.module}>
              <h3 className="quiet">{g.label}</h3>
              {g.items.map((id) => {
                const it = contract.items.find((x) => x.proposalId === id)!;
                return (
                  <div key={id} className={`proposal ${it.state === "valid" ? "valid" : ATTENTION.has(it.state) ? "attention" : ""}`} data-testid="p3-item" data-action={it.action ?? ""} data-state={it.state}>
                    <div className="row">
                      <b>{it.field.label}</b>
                      <span className={`badge ${it.state === "valid" ? "valid" : ATTENTION.has(it.state) ? "warn" : ""}`}>{it.state}</span>
                      <span className="quiet">{it.date ?? ""}</span>
                    </div>
                    {it.fields.length ? (
                      <table>
                        <tbody>
                          {it.fields.map((f, k) => (
                            <tr key={k}>
                              <th>{f.label}</th>
                              <td>{f.value}</td>
                              <td className="quiet">{f.origin}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div>
                        {it.before ?? "nothing"} → <b>{it.after ?? "nothing"}</b>
                      </div>
                    )}
                    {it.reasons.map((r) => (
                      <div key={r.code} className="notice">
                        {r.text}
                      </div>
                    ))}
                    {it.warnings.map((w) => (
                      <span key={w.code} className="badge warn">
                        {w.text}
                      </span>
                    ))}
                    {it.options.length > 0 && (
                      <div className="row">
                        {it.options.map((o) => (
                          <button key={o.id} onClick={() => answer(it.changeKey, o.choice)} disabled={busy} data-testid="p3-option">
                            {o.label}
                          </button>
                        ))}
                      </div>
                    )}
                    {it.said && <div className="quiet">from “{it.said}”</div>}
                  </div>
                );
              })}
            </div>
          ))}
          {contract.notices.map((n, i) => (
            <div key={i} className="notice" data-testid="p3-notice">
              {n.text}
              {n.label ? ` (${n.label})` : ""}
            </div>
          ))}
          {contract.unresolved.map((u, i) => (
            <div key={i} className="quiet" data-testid="p3-unresolved">
              not recorded: “{u.text}”: {u.reasonText}
            </div>
          ))}
          <div className="row">
            <button className="primary" onClick={() => void apply()} disabled={busy || !contract.approvable.length || Boolean(report)} data-testid="p3-apply">
              Approve {contract.approvable.length} valid change(s) and apply
            </button>
          </div>
        </>
      )}
      {report && (
        <div data-testid="p3-report" data-status={report.status}>
          <div>
            <b>{report.status}</b> · {report.actions.length} action(s)
          </div>
          <table>
            <tbody>
              {report.actions.map((a) => (
                <tr key={a.proposalId} data-testid="p3-action" data-state={a.state}>
                  <td>{a.action}</td>
                  <td>{a.state}</td>
                  <td className="quiet">{a.history.join(" → ")}</td>
                  <td className="quiet">{a.reasons.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function App() {
  const view = useVoiceView();
  const net = useNetLog();
  const [caps, setCaps] = useState<CapabilityReport | null>(null);
  const [modelId, setModelId] = useState("whisper-base-int8");
  const [device, setDevice] = useState<Device | "auto">("auto");
  const [language, setLanguage] = useState<SpeechLanguage>("auto");
  const [loaded, setLoaded] = useState("");
  const [account, setAccount] = useState<AccountKey | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [report, setReport] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [typed, setTyped] = useState("");

  useEffect(() => {
    void probeCapabilities().then(setCaps);
    void signIn("a").then(() => {
      setAccount("a");
      setTick((t) => t + 1);
    });
  }, []);
  const plan = useMemo(() => (caps ? planExecution(caps, manifestEntry(modelId) as ModelEntry) : null), [caps, modelId]);
  useEffect(() => {
    session.configure({ language, providerId: `echo-lab-${modelId}`, partialEveryMs: plan?.partials ? 1_500 : 3_600_000 });
  }, [language, modelId, plan]);
  const u = view.utterance;
  useEffect(() => {
    setDraft(u?.transcript ?? "");
  }, [u?.transcript, u?.revision]);
  useEffect(() => {
    setSelected(new Set());
    setReport(null);
  }, [u?.result?.batchId]);

  const result: EchoResult | null = u?.result ?? null;
  const recording = view.state === "recording" || view.state === "paused";

  const switchTo = async (key: AccountKey | null) => {
    if (key) await signIn(key);
    else signOut();
    session.onAccountChanged();
    setAccount(key);
    setReport(null);
    setTick((t) => t + 1);
  };

  const applySelected = async (via: "pointer" | "keyboard") => {
    if (!result) return;
    const a = session.approve([...selected], via, labNow());
    if ("refused" in a) {
      setReport({ refused: a.refused });
      return;
    }
    setBusy(true);
    try {
      const r = await session.execute(a as EchoApproval, {
        execute: async (res, approval) => {
          const target = { kind: "synthetic" as const, accountId: env.scope!.accountId, store: useChronicle, generation: () => env.scope?.generation ?? -1, flush: () => env.engine!.flush(5_000), readRemote: async () => (env.cloud?.row?.data ?? null) as never };
          const rep = await echo.execute(res, approval, target, { now: labNow() });
          return { applied: rep.actions.some((x) => x.history.includes("applied_locally")), report: rep };
        },
      });
      setReport(r);
    } finally {
      setBusy(false);
      setTick((t) => t + 1);
    }
  };

  return (
    <main className="lab">
      <header className="banner">
        <h1>Echo Lab · Phase 03</h1>
        <span className="tag">Developer harness · synthetic accounts only · not the product</span>
        <div className="row">
          <label className="quiet" htmlFor="account">
            Account
          </label>
          <select id="account" value={account ?? ""} onChange={(e) => void switchTo((e.target.value || null) as AccountKey | null)} data-testid="account-select" disabled={busy}>
            <option value="a">{ACCOUNTS.a.label}</option>
            <option value="b">{ACCOUNTS.b.label}</option>
            <option value="p3">{ACCOUNTS.p3.label}</option>
            <option value="">Signed out</option>
          </select>
          <label className="quiet">
            <input type="checkbox" onChange={(e) => (env.deviceClock = e.target.checked)} /> device clock
          </label>
        </div>
      </header>

      <div className="grid">
        <CapabilityPane caps={caps} plan={plan} />
        <ModelPane caps={caps} modelId={modelId} setModelId={setModelId} device={device} setDevice={setDevice} plan={plan} onLoaded={setLoaded} />
      </div>

      <section className="pane" data-testid="voice">
        <h2>Voice</h2>
        <div className="row">
          <span className="state" data-testid="voice-state">
            {view.state}
          </span>
          <span className={view.microphoneOn ? "mic-on" : "mic-off"} data-testid="mic-indicator">
            {view.microphoneOn ? "● Microphone on" : "Microphone off"}
          </span>
          <span className="quiet">{loaded || "No model loaded"}</span>
          <span className="quiet" data-testid="holding-audio">
            {view.holdingAudio ? `holding ${(view.recordedMs / 1000).toFixed(1)} s of audio in memory` : "no audio held"}
          </span>
        </div>
        <div className="row">
          <select value={language} onChange={(e) => setLanguage(e.target.value as SpeechLanguage)} aria-label="Language" data-testid="language-select" disabled={recording}>
            <option value="auto">Language: detect (English / Hindi)</option>
            <option value="en">English</option>
            <option value="hi">Hindi</option>
          </select>
          {!recording ? (
            <button className="primary" onClick={() => void session.start()} disabled={!client.state.modelId || !env.scope || view.state === "transcribing" || view.state === "proposing"} data-testid="record">
              ● Record
            </button>
          ) : (
            <>
              <button className="primary" onClick={() => void session.stop()} data-testid="stop">
                ■ Stop and transcribe
              </button>
              {view.state === "recording" ? (
                <button onClick={() => session.pause()} data-testid="pause">
                  Pause
                </button>
              ) : (
                <button onClick={() => void session.resume()} data-testid="resume">
                  Resume
                </button>
              )}
            </>
          )}
          <button className="danger" onClick={() => session.cancel()} disabled={view.state === "idle"} data-testid="cancel">
            Cancel
          </button>
        </div>
        <div className="meter" aria-label="Input level">
          <div style={{ width: `${Math.max(0, Math.min(100, ((view.level.rmsDb + 70) / 60) * 100))}%` }} />
        </div>
        <Waveform view={view} />
        {view.error && (
          <div className="error" data-testid="voice-error">
            {view.error}: {ERROR_TEXT[view.error] ?? ""}
          </div>
        )}
        {view.notice && <div className="notice">{ERROR_TEXT[view.notice] ?? view.notice}</div>}
        <div>
          <div className="quiet">Partial (can still change)</div>
          <div data-testid="partial">{view.partial || "—"}</div>
        </div>
        {u && (
          <div className="pane" style={{ background: "rgb(255 255 255 / 0.45)" }}>
            <div className="quiet">
              Heard: <span data-testid="heard">{u.heard || "—"}</span>
              {u.segments.length > 0 && ` · ${u.segments.map((s) => `${s.language}${s.languageProbability !== null ? ` ${(s.languageProbability * 100).toFixed(0)}%` : ""}, score ${s.score.toFixed(2)}`).join(" | ")}`}
            </div>
            {u.timings.length > 0 && (
              <div className="quiet" data-testid="timings">
                Recognition: {u.timings.map((t) => `${Math.round(t.totalMs)} ms for ${(t.audioMs / 1000).toFixed(1)} s (encoder ${Math.round(t.encoderMs)} ms, decoder ${Math.round(t.decoderMs)} ms, ${t.steps} steps)`).join(" · ")}
              </div>
            )}
            {u.segments.some((s) => s.score < 0.6) && <div className="notice">The recogniser wasn't sure about this one: check the numbers and names before running the agents.</div>}
            {u.repairs.length > 0 && <div className="quiet">Spoken repairs applied: {u.repairs.map((r) => ("from" in r ? `${r.from} → ${r.to}` : r.kind)).join(", ")}</div>}
            {u.question && (
              <div className="row">
                <span>Which amount did you correct?</span>
                {u.question.candidates.map((c) => (
                  <button key={c} onClick={() => session.answerRepair(c)}>
                    {c}
                  </button>
                ))}
              </div>
            )}
            <label className="quiet" htmlFor="transcript">
              Transcript (edit it if the recogniser got something wrong){u.applied ? " · locked: applied" : ""}
            </label>
            <textarea id="transcript" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => session.edit(draft)} disabled={u.applied} data-testid="transcript" />
            {u.repeatOf && (
              <div className="notice row">
                You said this a moment ago and it was applied.
                <button onClick={() => session.confirmRepeat()} disabled={u.repeatConfirmed}>
                  {u.repeatConfirmed ? "Confirmed: a separate change" : "It's a separate change"}
                </button>
              </div>
            )}
            <div className="row">
              <button
                className="primary"
                onClick={() => {
                  session.edit(draft);
                  void session.propose();
                }}
                disabled={u.applied || !draft.trim() || view.state === "proposing"}
                data-testid="run-agents"
              >
                Run the agents
              </button>
              <span className="quiet">request {u.requestId} · revision {u.revision}</span>
            </div>
          </div>
        )}
        <div className="row">
          <input type="text" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="…or type instead" style={{ flex: 1 }} data-testid="typed" />
          <button
            onClick={() => {
              if (!typed.trim()) return;
              session.typed(typed);
              setTyped("");
            }}
            disabled={recording || !env.scope}
            data-testid="use-typed"
          >
            Use this text
          </button>
        </div>
      </section>

      {/* Keyed by the sign-in: a switch of account starts it afresh, with nothing of the last account's request. */}
      <Phase03Pane key={env.generation} fromVoice={u?.transcript ?? ""} onApplied={() => setTick((t) => t + 1)} />

      <div className="grid">
        <section className="pane" data-testid="proposals">
          <h2>Proposals</h2>
          {!result && <div className="quiet">Run the agents on a transcript to see what they would change.</div>}
          {result && (
            <>
              <div className="quiet" data-testid="result-status">
                {result.status} · {result.proposals.length} proposal(s) · batch {result.batchId.slice(0, 12)} · {result.reasons.join(", ")}
              </div>
              {result.proposals.map((p) => (
                <ProposalCard
                  key={p.proposalId}
                  p={p}
                  checked={selected.has(p.proposalId)}
                  disabled={u?.applied ?? false}
                  onToggle={() =>
                    setSelected((s) => {
                      const n = new Set(s);
                      if (n.has(p.proposalId)) n.delete(p.proposalId);
                      else n.add(p.proposalId);
                      return n;
                    })
                  }
                />
              ))}
              {result.unresolved.map((x, i) => (
                <div key={i} className="quiet">
                  not recorded: “{x.text}” ({x.reason})
                </div>
              ))}
              {result.notices.map((n, i) => (
                <div key={i} className="quiet">
                  notice: {JSON.stringify(n)}
                </div>
              ))}
              <div className="row">
                <button className="primary" onClick={(e) => void applySelected(e.detail === 0 ? "keyboard" : "pointer")} disabled={!selected.size || busy || (u?.applied ?? true)} data-testid="apply">
                  Approve selected and apply to the synthetic account
                </button>
              </div>
            </>
          )}
        </section>
        <section className="pane" data-testid="execution">
          <h2>Execution and verification</h2>
          {report ? <pre data-testid="report">{JSON.stringify(report, null, 1)}</pre> : <div className="quiet">Nothing applied yet.</div>}
        </section>
      </div>

      <div className="grid">
        <ContextPane tick={tick} onChange={() => setTick((t) => t + 1)} />
        <section className="pane" data-testid="network">
          <h2>Network requests from this page</h2>
          <div className="quiet">Everything the page fetched: its own files, the runtime, and model files when you install one. Audio and transcripts are never sent.</div>
          <table>
            <tbody>
              {net.slice(-40).map((n, i) => (
                <tr key={i}>
                  <td>{n.at}</td>
                  <td>{n.kind}</td>
                  <td style={{ wordBreak: "break-all" }}>{n.url.replace(location.origin, "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}

// No StrictMode: its double effects would dispose the one voice session the page has.
createRoot(document.getElementById("root") as HTMLElement).render(<App />);
