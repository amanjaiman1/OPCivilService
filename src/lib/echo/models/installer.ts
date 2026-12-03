import { artifactUrl, downloadSize, MODEL_CATALOGUE, type ModelArtifact, type ModelEntry } from "./manifest";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — installing a model
   Downloads one catalogue entry's files on an explicit request,
   checks each one's size and SHA-256 before it is stored, and keeps
   them in the device's model store (Cache Storage in a browser,
   browser/model-store.ts). It runs only when asked: opening a page
   never starts it.

   - Storage is checked before anything is downloaded.
   - A file is stored only after its hash matched; a partial or wrong
     file is never written, so an interrupted install leaves nothing
     half-done. Files already verified are not downloaded again.
   - Cancelling stops the download and discards what arrived.
   - validate() re-hashes what is stored and removes anything that no
     longer matches; prune() removes files from revisions the catalogue
     no longer lists.
   The ports are injected, so this runs the same in tests.
   ════════════════════════════════════════════════════════════════ */

export interface StoredMeta {
  sha256: string;
  size: number;
  revision: string;
}

export interface ModelStore {
  read(key: string): Promise<Uint8Array | null>;
  meta(key: string): Promise<StoredMeta | null>;
  write(key: string, bytes: Uint8Array, meta: StoredMeta): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
  estimate(): Promise<{ quota: number | null; usage: number | null }>;
}

export interface FetchedBody {
  status: number;
  chunks: AsyncIterable<Uint8Array>;
}

export interface Fetcher {
  get(url: string, signal: AbortSignal): Promise<FetchedBody>;
}

export interface Hasher {
  sha256(bytes: Uint8Array): Promise<string>;
}

export type InstallErrorCode = "network_error" | "http_error" | "size_mismatch" | "integrity_mismatch" | "insufficient_storage" | "quota_exceeded" | "cancelled" | "unknown_model";

export class InstallError extends Error {
  constructor(readonly code: InstallErrorCode, message: string, readonly file?: string) {
    super(message);
    this.name = "InstallError";
  }
}

export interface InstallProgress {
  phase: "checking" | "downloading" | "verifying" | "storing" | "done";
  file: string | null;
  fileLoaded: number;
  fileTotal: number;
  loaded: number;
  total: number;
}

export interface FileStatus {
  path: string;
  size: number;
  /** Stored, with the expected size and hash recorded. */
  present: boolean;
}

export interface ModelStatus {
  id: string;
  installed: boolean;
  files: FileStatus[];
  bytesStored: number;
  bytesTotal: number;
}

export const artifactKey = (entry: ModelEntry, file: ModelArtifact) => `echo-model/${entry.repository}@${entry.revision}/${file.path}`;

export class ModelInstaller {
  constructor(
    private readonly store: ModelStore,
    private readonly fetcher: Fetcher,
    private readonly hasher: Hasher,
    private readonly opts: { base?: string } = {},
  ) {}

  async status(entry: ModelEntry): Promise<ModelStatus> {
    const files: FileStatus[] = [];
    for (const f of entry.files) {
      const meta = await this.store.meta(artifactKey(entry, f));
      files.push({ path: f.path, size: f.size, present: Boolean(meta && meta.sha256 === f.sha256 && meta.size === f.size) });
    }
    const bytesStored = files.filter((f) => f.present).reduce((a, f) => a + f.size, 0);
    return { id: entry.id, installed: files.every((f) => f.present), files, bytesStored, bytesTotal: downloadSize(entry) };
  }

  /** Downloads whatever isn't stored yet. Resolves when every file is stored and verified. */
  async install(entry: ModelEntry, onProgress: (p: InstallProgress) => void, signal: AbortSignal): Promise<ModelStatus> {
    const total = downloadSize(entry);
    onProgress({ phase: "checking", file: null, fileLoaded: 0, fileTotal: 0, loaded: 0, total });
    const before = await this.status(entry);
    const missing = entry.files.filter((f) => !before.files.find((s) => s.path === f.path)?.present);
    let loaded = before.bytesStored;
    const remaining = missing.reduce((a, f) => a + f.size, 0);
    const { quota, usage } = await this.store.estimate();
    if (quota !== null && usage !== null && quota - usage < remaining * 1.1) {
      throw new InstallError("insufficient_storage", `Needs ${remaining} bytes of storage; ${quota - usage} are free.`);
    }
    for (const f of missing) {
      if (signal.aborted) throw new InstallError("cancelled", "Cancelled.");
      const url = artifactUrl(entry, f, this.opts.base);
      let body: FetchedBody;
      try {
        body = await this.fetcher.get(url, signal);
      } catch (e) {
        if (signal.aborted) throw new InstallError("cancelled", "Cancelled.", f.path);
        throw new InstallError("network_error", (e as Error)?.message ?? "Network error", f.path);
      }
      if (body.status < 200 || body.status >= 300) throw new InstallError("http_error", `HTTP ${body.status} for ${f.path}`, f.path);
      // Exactly the expected size, or it isn't this file.
      const bytes = new Uint8Array(f.size);
      let at = 0;
      try {
        for await (const chunk of body.chunks) {
          if (signal.aborted) throw new InstallError("cancelled", "Cancelled.", f.path);
          if (at + chunk.length > f.size) throw new InstallError("size_mismatch", `${f.path} is larger than ${f.size} bytes.`, f.path);
          bytes.set(chunk, at);
          at += chunk.length;
          onProgress({ phase: "downloading", file: f.path, fileLoaded: at, fileTotal: f.size, loaded: loaded + at, total });
        }
      } catch (e) {
        if (e instanceof InstallError) throw e;
        if (signal.aborted) throw new InstallError("cancelled", "Cancelled.", f.path);
        throw new InstallError("network_error", (e as Error)?.message ?? "Download interrupted", f.path);
      }
      if (at !== f.size) throw new InstallError("size_mismatch", `${f.path}: ${at} of ${f.size} bytes arrived.`, f.path);
      onProgress({ phase: "verifying", file: f.path, fileLoaded: at, fileTotal: f.size, loaded: loaded + at, total });
      const hash = await this.hasher.sha256(bytes);
      if (hash !== f.sha256) throw new InstallError("integrity_mismatch", `${f.path} doesn't match its published SHA-256.`, f.path);
      if (signal.aborted) throw new InstallError("cancelled", "Cancelled.", f.path);
      onProgress({ phase: "storing", file: f.path, fileLoaded: at, fileTotal: f.size, loaded: loaded + at, total });
      try {
        await this.store.write(artifactKey(entry, f), bytes, { sha256: f.sha256, size: f.size, revision: entry.revision });
      } catch (e) {
        const name = (e as { name?: string })?.name;
        if (name === "QuotaExceededError") throw new InstallError("quota_exceeded", "The browser refused to store more.", f.path);
        throw e;
      }
      loaded += f.size;
    }
    onProgress({ phase: "done", file: null, fileLoaded: 0, fileTotal: 0, loaded: total, total });
    return this.status(entry);
  }

  /** The verified bytes of one artifact, or null when missing or no longer matching (it is then removed). */
  async load(entry: ModelEntry, role: ModelArtifact["role"], verify: boolean): Promise<Uint8Array | null> {
    const f = entry.files.find((x) => x.role === role);
    if (!f) return null;
    const key = artifactKey(entry, f);
    const meta = await this.store.meta(key);
    if (!meta || meta.sha256 !== f.sha256 || meta.size !== f.size) return null;
    const bytes = await this.store.read(key);
    if (!bytes || bytes.length !== f.size || (verify && (await this.hasher.sha256(bytes)) !== f.sha256)) {
      await this.store.remove(key);
      return null;
    }
    return bytes;
  }

  /** Re-hashes every stored file of the entry; removes and reports the ones that don't match. */
  async validate(entry: ModelEntry): Promise<{ ok: string[]; removed: string[] }> {
    const ok: string[] = [];
    const removed: string[] = [];
    for (const f of entry.files) {
      const key = artifactKey(entry, f);
      if (!(await this.store.meta(key))) continue;
      const bytes = await this.store.read(key);
      if (bytes && bytes.length === f.size && (await this.hasher.sha256(bytes)) === f.sha256) ok.push(f.path);
      else {
        await this.store.remove(key);
        removed.push(f.path);
      }
    }
    return { ok, removed };
  }

  async remove(entry: ModelEntry): Promise<number> {
    let n = 0;
    for (const f of entry.files) {
      const key = artifactKey(entry, f);
      if (await this.store.meta(key)) {
        await this.store.remove(key);
        n++;
      }
    }
    return n;
  }

  /** Removes stored artifacts the catalogue doesn't list (older revisions, retired models). */
  async prune(): Promise<string[]> {
    const wanted = new Set(MODEL_CATALOGUE.flatMap((e) => e.files.map((f) => artifactKey(e, f))));
    const gone: string[] = [];
    for (const key of await this.store.keys()) {
      if (key.startsWith("echo-model/") && !wanted.has(key)) {
        await this.store.remove(key);
        gone.push(key);
      }
    }
    return gone;
  }
}
