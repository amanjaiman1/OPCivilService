import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative, resolve } from "node:path";
import { ECHO_CONFIG } from "@/lib/echo/config";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the isolation boundary, by source
   Echo is internal: no page, component or route uses it; it reaches no
   persistence and no sync of its own; and it touches the store only
   through types and the port the caller hands it. Phase 02 adds a
   browser layer with exactly three openings, each in one file: a
   model download and Cache Storage (browser/model-store.ts) and the
   microphone (browser/capture.ts). The recogniser's runtime is handed
   in, so no app source imports one; the developer lab that does lives
   outside src/. Reading the imports proves it, where a test that ran
   the app could only show it.
   ════════════════════════════════════════════════════════════════ */

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...files(p));
    else if (/\.(ts|tsx|mjs|js)$/.test(name)) out.push(p);
  }
  return out;
}

const ECHO = files(resolve(root, "src/lib/echo"));
const APP = [...files(resolve(root, "src/app")), ...files(resolve(root, "src/components"))];
const OTHER_LIB = files(resolve(root, "src/lib")).filter((f) => !f.includes(`${join("src", "lib", "echo")}`));

interface Import {
  spec: string;
  typeOnly: boolean;
}

function imports(source: string): Import[] {
  const out: Import[] = [];
  const re = /\bimport\s+(type\s+)?[^;]*?\bfrom\s*["']([^"']+)["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) out.push({ spec: m[2], typeOnly: Boolean(m[1]) });
  const bare = /\bimport\s*["']([^"']+)["']/g;
  while ((m = bare.exec(source))) out.push({ spec: m[1], typeOnly: false });
  const dyn = /\bimport\(\s*["']([^"']+)["']\s*\)/g;
  while ((m = dyn.exec(source))) out.push({ spec: m[1], typeOnly: false });
  const req = /\brequire\(\s*["']([^"']+)["']\s*\)/g;
  while ((m = req.exec(source))) out.push({ spec: m[1], typeOnly: false });
  return out;
}

const rel = (f: string) => relative(root, f);

test("no page, component or other library module imports Echo", () => {
  for (const file of [...APP, ...OTHER_LIB]) {
    for (const { spec } of imports(readFileSync(file, "utf8"))) {
      assert.ok(!/(^|\/)lib\/echo(\/|$)/.test(spec), `${rel(file)} imports ${spec}`);
      assert.ok(!/^\.{1,2}\/(.*\/)?echo(\/|$)/.test(spec), `${rel(file)} imports ${spec}`);
    }
  }
});

/** Modules Echo may only ever name in a type. */
const TYPE_ONLY = ["@/lib/store", "@/lib/sync", "@/lib/supabase", "@/lib/account"];
/** Modules Echo must not reach at all. */
const FORBIDDEN = [
  "@/components", "@/app", "react", "react-dom", "next", "@supabase", "@/lib/push", "@/lib/file-storage", "@/lib/platform",
  "@/lib/crash-report", "@/lib/admin", "node:fs", "fs", "node:child_process", "child_process", "node:http", "node:https", "http", "https", "node:net",
];
/** Hosted inference SDKs and model servers: Echo never sends anything to one. */
const AI_PACKAGES = /openai|anthropic|@google\/generative|@google-cloud\/speech|@azure\/|aws-sdk|@aws-sdk\/client-transcribe|langchain|ollama|@huggingface\/inference|groq|cohere|mistral|replicate|deepgram|assemblyai|elevenlabs|llama/i;
/**
 * The one reviewed local runtime (docs/echo/MODEL_LICENSES.md). It runs
 * models on the device, pinned, as a dev dependency while no page uses it.
 */
const LOCAL_RUNTIMES: Record<string, string> = { "onnxruntime-web": "1.31.1" };

test("Echo imports the store, sync and session only as types, and nothing that renders or persists", () => {
  for (const file of ECHO) {
    for (const { spec, typeOnly } of imports(readFileSync(file, "utf8"))) {
      for (const bad of FORBIDDEN) assert.ok(!(spec === bad || spec.startsWith(`${bad}/`)), `${rel(file)} imports ${spec}`);
      for (const t of TYPE_ONLY) if (spec === t || spec.startsWith(`${t}/`)) assert.ok(typeOnly, `${rel(file)} imports ${spec} as a value`);
      assert.doesNotMatch(spec, AI_PACKAGES, `${rel(file)} imports ${spec}`);
    }
  }
});

/**
 * Phase 02's browser layer: the only places Echo may download a model file, store one,
 * or open the microphone. Everything else stays as Phase 01 left it.
 */
const MODEL_STORE = join("src", "lib", "echo", "browser", "model-store.ts");
const CAPTURE = join("src", "lib", "echo", "browser", "capture.ts");
const WORKER = join("src", "lib", "echo", "browser", "transcription-worker.ts");
const BROWSER_DIR = `${join("src", "lib", "echo", "browser")}`;

const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");

test("Echo makes no network call, keeps nothing on the device and reads no clock or randomness of its own", () => {
  for (const file of ECHO) {
    const src = stripComments(readFileSync(file, "utf8"));
    const f = rel(file);
    if (f !== MODEL_STORE) assert.doesNotMatch(src, /\bfetch\s*\(/, `${f} calls fetch`);
    if (f !== MODEL_STORE) assert.doesNotMatch(src, /\bcaches\s*\.\s*(open|match|delete|keys|has)\b/, `${f} uses Cache Storage`);
    if (f !== CAPTURE) assert.doesNotMatch(src, /getUserMedia\s*\(|createMediaStreamSource|AudioWorkletNode\s*\(/, `${f} opens the microphone`);
    assert.doesNotMatch(src, /MediaRecorder|showSaveFilePicker|createObjectURL\([^)]*audio/i, `${f} could keep a recording`);
    assert.doesNotMatch(src, /XMLHttpRequest|WebSocket|EventSource|sendBeacon/, `${f} opens a connection`);
    assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB|document\.cookie/, `${f} touches device storage`);
    assert.doesNotMatch(src, /process\.env/, `${f} reads the environment`);
    assert.doesNotMatch(src, /\beval\s*\(|new Function\s*\(/, `${f} runs generated code`);
    assert.doesNotMatch(src, /Math\.random|crypto\.getRandomValues|randomUUID/, `${f} uses randomness`);
    assert.doesNotMatch(src, /Date\.now\(\)|new Date\(\s*\)/, `${f} reads the clock`);
    // Naming the store's type is fine; calling it isn't: the caller hands Echo a port.
    assert.doesNotMatch(src, /(?<!typeof\s)useChronicle\.(getState|setState|subscribe)/, `${f} reaches the global store`);
  }
});

test("no hosted AI package is a dependency, and the local runtime is the reviewed one, pinned, for development only", () => {
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  const all = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  for (const name of Object.keys(all)) assert.doesNotMatch(name, AI_PACKAGES, name);
  for (const name of Object.keys(all)) {
    if (/onnx|transformers|whisper|tensorflow|tfjs|mediapipe|vosk|sherpa/i.test(name)) assert.ok(name in LOCAL_RUNTIMES, `${name} is a model runtime that hasn't been reviewed`);
  }
  for (const [name, version] of Object.entries(LOCAL_RUNTIMES)) {
    assert.equal(pkg.devDependencies?.[name], version, `${name} must be pinned to ${version} in devDependencies`);
    assert.ok(!(name in (pkg.dependencies ?? {})), `${name} must not ship as a production dependency in Phase 02`);
  }
});

test("the engine never reaches into the browser layer, and the browser layer reaches only what it needs", () => {
  for (const file of ECHO) {
    const f = rel(file);
    const specs = imports(readFileSync(file, "utf8")).map((i) => i.spec);
    if (!f.startsWith(BROWSER_DIR)) for (const s of specs) assert.ok(!/(^|\/)browser(\/|$)/.test(s), `${f} imports ${s}`);
  }
  // The worker hears audio and returns words: nothing of accounts, records, agents or the session.
  const worker = imports(readFileSync(resolve(root, WORKER), "utf8")).map((i) => i.spec);
  for (const s of worker) assert.match(s, /^\.\.\/(speech|models)\/|^\.\/model-store$/, `the worker imports ${s}`);
});

test("no runtime package is imported by the app's source, and the developer lab is outside it", () => {
  const SRC = files(resolve(root, "src"));
  for (const file of SRC) {
    for (const { spec } of imports(readFileSync(file, "utf8"))) {
      assert.ok(!(spec in LOCAL_RUNTIMES) && !Object.keys(LOCAL_RUNTIMES).some((r) => spec.startsWith(`${r}/`)), `${rel(file)} imports ${spec}`);
      assert.ok(!/(^|\/)lab(\/|$)/.test(spec), `${rel(file)} imports the lab (${spec})`);
    }
  }
  // No route serves the lab or the recogniser.
  for (const file of APP) assert.doesNotMatch(rel(file), /echo/i, `${rel(file)} looks like an Echo route`);
});

test("Echo is off and can't execute in production", () => {
  assert.equal(ECHO_CONFIG.enabled, false);
  assert.equal(ECHO_CONFIG.productionExecution, false);
  const config = readFileSync(resolve(root, "src/lib/echo/config.ts"), "utf8");
  assert.match(config, /productionExecution: false,/);
  assert.match(config, /\} as const;/);
});
