/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — downloading model files for development
   npm run echo:models                         every catalogue model
   npm run echo:models -- --model whisper-base-int8

   The same ModelInstaller the browser uses, with a directory for a
   store: each file is fetched from its pinned Hugging Face revision,
   checked for size and SHA-256 before it is written, and written to
   .echo-cache/models/<id>/<path> (gitignored). The benchmarks read
   from there, and the lab's local mirror serves from there.
   ════════════════════════════════════════════════════════════════ */

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { ModelInstaller, type Fetcher, type ModelStore, type StoredMeta } from "@/lib/echo/models/installer";
import { MODEL_CATALOGUE, manifestEntry, type ModelEntry } from "@/lib/echo/models/manifest";

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const root = arg("dir", ".echo-cache/models");

/** echo-model/<repository>@<revision>/<path> → <root>/<id>/<path>, with a .meta.json beside it. */
function pathOf(key: string): string {
  const m = /^echo-model\/(.+)@([0-9a-f]{40})\/(.+)$/.exec(key);
  if (!m) throw new Error(`Not a model key: ${key}`);
  const entry = MODEL_CATALOGUE.find((e) => e.repository === m[1] && e.revision === m[2]);
  if (!entry) throw new Error(`No catalogue entry for ${key}`);
  return join(root, entry.id, m[3]);
}

class DirectoryStore implements ModelStore {
  async read(key: string) {
    const p = pathOf(key);
    return existsSync(p) ? new Uint8Array(readFileSync(p)) : null;
  }
  async meta(key: string): Promise<StoredMeta | null> {
    const p = `${pathOf(key)}.meta.json`;
    return existsSync(p) && existsSync(pathOf(key)) ? (JSON.parse(readFileSync(p, "utf8")) as StoredMeta) : null;
  }
  async write(key: string, bytes: Uint8Array, meta: StoredMeta) {
    const p = pathOf(key);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, bytes);
    writeFileSync(`${p}.meta.json`, JSON.stringify(meta));
  }
  async remove(key: string) {
    rmSync(pathOf(key), { force: true });
    rmSync(`${pathOf(key)}.meta.json`, { force: true });
  }
  async keys() {
    const out: string[] = [];
    for (const e of MODEL_CATALOGUE) {
      const dir = join(root, e.id);
      if (!existsSync(dir)) continue;
      const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
      for (const f of walk(dir)) if (!f.endsWith(".meta.json")) out.push(`echo-model/${e.repository}@${e.revision}/${relative(dir, f).split("\\").join("/")}`);
    }
    return out;
  }
  async estimate() {
    return { quota: null, usage: null };
  }
}

const fetcher: Fetcher = {
  async get(url, signal) {
    const r = await fetch(url, { signal, redirect: "follow" });
    const body = r.body;
    async function* chunks() {
      if (!body) return;
      for await (const c of body as unknown as AsyncIterable<Uint8Array>) yield c;
    }
    return { status: r.status, chunks: chunks() };
  },
};

async function main() {
  const only = arg("model", "");
  const entries: ModelEntry[] = only ? [manifestEntry(only)].filter((e): e is ModelEntry => e !== null) : [...MODEL_CATALOGUE];
  if (!entries.length) throw new Error(`Unknown model ${only}`);
  const installer = new ModelInstaller(new DirectoryStore(), fetcher, { sha256: async (b) => createHash("sha256").update(b).digest("hex") });
  for (const entry of entries) {
    let last = 0;
    const status = await installer.install(
      entry,
      (p) => {
        const pct = Math.floor((100 * p.loaded) / Math.max(1, p.total));
        if (pct >= last + 10 || p.phase === "done") {
          last = pct;
          process.stdout.write(`${entry.id}: ${p.phase} ${pct}%\n`);
        }
      },
      new AbortController().signal,
    );
    console.log(`${entry.id}: ${status.installed ? "installed and verified" : "incomplete"} in ${join(root, entry.id)}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
