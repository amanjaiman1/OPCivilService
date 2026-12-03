import { InstallError, ModelInstaller, type Fetcher, type Hasher, type InstallErrorCode, type InstallProgress, type ModelStatus, type ModelStore } from "../models/installer";
import { manifestEntry, productApproved } from "../models/manifest";
import { CacheModelStore, HttpFetcher, SubtleHasher } from "./model-store";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the model download, in a worker of its own
   (echo.install/1)
   The app downloads a model in this dedicated worker rather than in the
   page, so the one network permission a download needs (the model host)
   belongs to this worker's script alone: its response carries its own
   Content-Security-Policy, and the page's policy stays as it is. It
   does one thing, when asked: install a catalogue model the product
   may offer, verifying each file's size and SHA-256 before it is kept
   in this origin's Cache Storage, with progress, cancellation, and the
   installer's reasons when it can't. It never reads audio, records or
   anything of an account, and it answers only well-formed messages.
   ════════════════════════════════════════════════════════════════ */

export const INSTALL_PROTOCOL = "echo.install/1" as const;

export type ToInstaller =
  | { protocol: typeof INSTALL_PROTOCOL; type: "install"; requestId: string; modelId: string }
  | { protocol: typeof INSTALL_PROTOCOL; type: "cancel"; requestId: string };

export type FromInstaller =
  | { protocol: typeof INSTALL_PROTOCOL; type: "progress"; requestId: string; progress: InstallProgress }
  | { protocol: typeof INSTALL_PROTOCOL; type: "done"; requestId: string; status: ModelStatus }
  | { protocol: typeof INSTALL_PROTOCOL; type: "error"; requestId: string; code: InstallErrorCode | "not_approved" | "failed"; message: string; file?: string };

export function isToInstaller(m: unknown): m is ToInstaller {
  const x = m as Partial<ToInstaller> | null;
  if (!x || typeof x !== "object" || x.protocol !== INSTALL_PROTOCOL || typeof x.requestId !== "string" || x.requestId.length > 100) return false;
  if (x.type === "install") return typeof (x as { modelId?: unknown }).modelId === "string";
  return x.type === "cancel";
}

export function isFromInstaller(m: unknown): m is FromInstaller {
  const x = m as Partial<FromInstaller> | null;
  if (!x || typeof x !== "object" || x.protocol !== INSTALL_PROTOCOL || typeof x.requestId !== "string") return false;
  if (x.type === "progress") return typeof (x as { progress?: { loaded?: unknown } }).progress?.loaded === "number";
  if (x.type === "done") return typeof (x as { status?: { installed?: unknown } }).status?.installed === "boolean";
  if (x.type === "error") return typeof (x as { code?: unknown }).code === "string";
  return false;
}

export interface InstallScope {
  postMessage(message: FromInstaller): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
}

export function runInstallWorker(scope: InstallScope, deps: { store?: ModelStore; fetcher?: Fetcher; hasher?: Hasher } = {}): void {
  const installer = new ModelInstaller(deps.store ?? new CacheModelStore(), deps.fetcher ?? new HttpFetcher(), deps.hasher ?? new SubtleHasher());
  const running = new Map<string, AbortController>();
  const post = (m: FromInstaller) => scope.postMessage(m);

  scope.addEventListener("message", (event) => {
    const m = event.data;
    if (!isToInstaller(m)) return;
    if (m.type === "cancel") {
      running.get(m.requestId)?.abort();
      return;
    }
    void install(m);
  });

  async function install(m: Extract<ToInstaller, { type: "install" }>): Promise<void> {
    const entry = manifestEntry(m.modelId);
    // Only what the product may offer: a model whose files can be redistributed to students.
    if (!entry || !productApproved(entry)) {
      post({ protocol: INSTALL_PROTOCOL, type: "error", requestId: m.requestId, code: "not_approved", message: `${m.modelId} isn't offered in the app.` });
      return;
    }
    if (running.size) {
      post({ protocol: INSTALL_PROTOCOL, type: "error", requestId: m.requestId, code: "failed", message: "Another install is running." });
      return;
    }
    const controller = new AbortController();
    running.set(m.requestId, controller);
    let last = 0;
    try {
      const status = await installer.install(
        entry,
        (progress) => {
          // At most a few messages a second; every phase change gets one.
          const t = typeof performance !== "undefined" ? performance.now() : 0;
          if (progress.phase === "downloading" && t - last < 120) return;
          last = t;
          post({ protocol: INSTALL_PROTOCOL, type: "progress", requestId: m.requestId, progress });
        },
        controller.signal,
      );
      post({ protocol: INSTALL_PROTOCOL, type: "done", requestId: m.requestId, status });
    } catch (e) {
      if (e instanceof InstallError) post({ protocol: INSTALL_PROTOCOL, type: "error", requestId: m.requestId, code: e.code, message: e.message, ...(e.file ? { file: e.file } : {}) });
      else post({ protocol: INSTALL_PROTOCOL, type: "error", requestId: m.requestId, code: "failed", message: (e as Error)?.message ?? "The download stopped." });
    } finally {
      running.delete(m.requestId);
    }
  }
}
