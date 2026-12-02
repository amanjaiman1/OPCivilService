import type { Fetcher, FetchedBody, Hasher, ModelStore, StoredMeta } from "../models/installer";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — where installed models live in a browser
   Cache Storage, in one named cache ("echo-models-v1"), on the page's
   own origin. Entries are keyed by a made-up same-origin URL that is
   never requested from any server; each holds the file's bytes and its
   expected SHA-256, size and revision in headers. Nothing else of
   Echo's is stored here: no audio, no transcripts.

   This file and the fetcher in it are the only places Echo may use
   the network (tests/echo-isolation.test.ts): a plain GET for a public
   model file, without credentials or a referrer, made only by
   ModelInstaller.install on an explicit request.
   ════════════════════════════════════════════════════════════════ */

export const MODEL_CACHE = "echo-models-v1";
const PREFIX = "/__echo-models__/";

function urlFor(key: string): string {
  const origin = globalThis.location?.origin ?? "http://localhost";
  return `${origin}${PREFIX}${encodeURIComponent(key)}`;
}

function keyOf(url: string): string | null {
  const at = url.indexOf(PREFIX);
  return at < 0 ? null : decodeURIComponent(url.slice(at + PREFIX.length));
}

export class CacheModelStore implements ModelStore {
  private cache(): Promise<Cache> {
    if (typeof globalThis.caches !== "object" || !globalThis.caches) throw new Error("Cache Storage isn't available.");
    return globalThis.caches.open(MODEL_CACHE);
  }

  async read(key: string): Promise<Uint8Array | null> {
    const r = await (await this.cache()).match(urlFor(key));
    return r ? new Uint8Array(await r.arrayBuffer()) : null;
  }

  async meta(key: string): Promise<StoredMeta | null> {
    const r = await (await this.cache()).match(urlFor(key));
    if (!r) return null;
    const sha256 = r.headers.get("x-echo-sha256");
    const size = Number(r.headers.get("x-echo-size"));
    const revision = r.headers.get("x-echo-revision");
    return sha256 && Number.isFinite(size) && revision ? { sha256, size, revision } : null;
  }

  async write(key: string, bytes: Uint8Array, meta: StoredMeta): Promise<void> {
    const body = new Blob([bytes as BlobPart], { type: "application/octet-stream" });
    await (await this.cache()).put(
      urlFor(key),
      new Response(body, { headers: { "content-type": "application/octet-stream", "content-length": String(bytes.length), "x-echo-sha256": meta.sha256, "x-echo-size": String(meta.size), "x-echo-revision": meta.revision } }),
    );
  }

  async remove(key: string): Promise<void> {
    await (await this.cache()).delete(urlFor(key));
  }

  async keys(): Promise<string[]> {
    const requests = await (await this.cache()).keys();
    return requests.map((r) => keyOf(r.url)).filter((k): k is string => k !== null);
  }

  async estimate(): Promise<{ quota: number | null; usage: number | null }> {
    try {
      const e = await globalThis.navigator?.storage?.estimate?.();
      return { quota: e?.quota ?? null, usage: e?.usage ?? null };
    } catch {
      return { quota: null, usage: null };
    }
  }

  /** Removes the whole cache: every installed model. */
  static async clearAll(): Promise<boolean> {
    return typeof globalThis.caches === "object" && globalThis.caches ? globalThis.caches.delete(MODEL_CACHE) : false;
  }
}

/** Streams a public file: no cookies, no referrer, no cached copy. */
export class HttpFetcher implements Fetcher {
  async get(url: string, signal: AbortSignal): Promise<FetchedBody> {
    const response = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", mode: "cors", redirect: "follow" });
    const reader = response.body?.getReader();
    async function* chunks(): AsyncIterable<Uint8Array> {
      if (!reader) {
        yield new Uint8Array(await response.arrayBuffer());
        return;
      }
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return;
          if (value) yield value;
        }
      } finally {
        reader.releaseLock();
      }
    }
    return { status: response.status, chunks: chunks() };
  }
}

export class SubtleHasher implements Hasher {
  async sha256(bytes: Uint8Array): Promise<string> {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes as BufferSource);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
}
