import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative, resolve } from "node:path";
import { ECHO_CONFIG } from "@/lib/echo/config";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the isolation boundary, by source
   The engine (src/lib/echo) reaches no persistence and no sync of its
   own, and touches the store only through types and the port the
   caller hands it. Phase 02 added a browser layer with exactly three
   openings, each in one file: a model download and Cache Storage
   (browser/model-store.ts) and the microphone (browser/capture.ts).

   Phase 05 gives Echo its one way into the app, deliberately narrow:
   only its own components (src/components/echo) import the engine;
   the rest of the app reaches Echo only through the provider, which
   the app shell and the dock's wheel use and which loads everything
   else (the engine, the workspace, speech) with import() when Echo is
   first opened. There is still no route. The recogniser's runtime is
   imported only by the worker entries in workers/echo, which the
   build bundles into a self-hosted asset; no app source imports one,
   and the developer lab stays outside src/. Reading the imports
   proves it, where a test that ran the app could only show it.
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
const ROUTES = files(resolve(root, "src/app"));
const APP = [...ROUTES, ...files(resolve(root, "src/components"))];
const OTHER_LIB = files(resolve(root, "src/lib")).filter((f) => !f.includes(`${join("src", "lib", "echo")}`));
/** Echo's components: the workspace, its controller and the demo host (Phase 05). */
const ECHO_UI_DIR = join("src", "components", "echo");
const ECHO_UI = files(resolve(root, ECHO_UI_DIR));
/** The worker entries the build bundles into the self-hosted speech runtime (scripts/echo-runtime.mjs). */
const WORKERS = files(resolve(root, "workers/echo"));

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

/**
 * Project ONE: Daily Capture ("Your day") keeps its draft in step with what
 * Echo has just saved to the same day (lib/project-one/reconcile.ts). It
 * replays Echo's saved changes with Echo's own pure apply functions, the
 * ones Echo writes with, so what's reconciled is exactly what was written.
 * That one module, and nothing else of the engine, is all it may load; the
 * rest of what it names from Echo is types. The day check
 * (lib/project-one/echo-gate.ts) names Echo's types only.
 */
const PROJECT_ONE_LIB: Record<string, { runtime: string[] }> = {
  [join("src", "lib", "project-one", "reconcile.ts")]: { runtime: ["@/lib/echo/actions/apply"] },
  [join("src", "lib", "project-one", "echo-gate.ts")]: { runtime: [] },
};

test("only Echo's own components import Echo; no page, other component or library module does", () => {
  for (const file of [...APP, ...OTHER_LIB]) {
    if (rel(file).startsWith(ECHO_UI_DIR)) continue;
    const allowed = PROJECT_ONE_LIB[rel(file)];
    for (const { spec, typeOnly } of imports(readFileSync(file, "utf8"))) {
      if (allowed && /(^|\/)lib\/echo(\/|$)/.test(spec)) {
        assert.ok(typeOnly || allowed.runtime.includes(spec), `${rel(file)} loads ${spec}: Project ONE may load only ${allowed.runtime.join(", ") || "types"} from Echo`);
        continue;
      }
      assert.ok(!/(^|\/)lib\/echo(\/|$)/.test(spec), `${rel(file)} imports ${spec}`);
      assert.ok(!/^\.{1,2}\/(.*\/)?echo(\/|$)/.test(spec), `${rel(file)} imports ${spec}`);
    }
  }
});

test("Project ONE's apply module is pure: it loads nothing of the engine beyond itself", () => {
  const src = readFileSync(resolve(root, "src/lib/echo/actions/apply.ts"), "utf8");
  for (const { spec, typeOnly } of imports(src)) {
    if (spec.startsWith("@/lib/echo") || spec.startsWith("..") || spec.startsWith("./")) assert.ok(typeOnly, `apply.ts loads ${spec}`);
  }
});

/** The only files outside Echo's components that may name it, and the one module they may name. */
const ECHO_ENTRY = "@/components/echo/echo-provider";
const ECHO_ENTRY_USERS = [
  join("src", "components", "layout", "app-shell.tsx"),
  join("src", "components", "layout", "use-radial-actions.ts"),
  // Project ONE: Your day shows Echo inside it, on the provider's one runtime.
  join("src", "components", "capture", "capture-workspace.tsx"),
  join("src", "components", "capture", "use-echo-state.ts"),
];
/**
 * Project ONE: Echo's stages inside Your day (echo-embedded.tsx). From one
 * file, and only with import(), once the student chooses Speak or Type.
 */
const ECHO_EMBED_ENTRY = "@/components/echo/echo-embedded";
const ECHO_EMBED_USERS = [join("src", "components", "capture", "capture-workspace.tsx")];
/**
 * Project DISCOVER's sample (echo-sample.tsx, over sample-host.ts): the
 * real workspace on a copy of the made-up sample account. One more way
 * in, as strict as the provider's: from one file, and only with
 * import(), when a student opens the sample.
 */
const ECHO_SAMPLE_ENTRY = "@/components/echo/echo-sample";
const ECHO_SAMPLE_USERS = [join("src", "components", "discover", "demos", "echo-demo.tsx")];

test("the app reaches Echo only through its provider, which loads the engine and the workspace only when Echo is opened", () => {
  for (const file of [...APP, ...OTHER_LIB]) {
    const f = rel(file);
    if (f.startsWith(ECHO_UI_DIR)) continue;
    const source = readFileSync(file, "utf8");
    for (const { spec } of imports(source)) {
      if (!spec.startsWith("@/components/echo")) continue;
      if (spec === ECHO_EMBED_ENTRY) {
        assert.ok(ECHO_EMBED_USERS.includes(f), `${f} imports Echo inside Your day: only Daily Capture's workspace does`);
        const statically = /\bimport\s+[^;]*?\bfrom\s*["']@\/components\/echo\/echo-embedded["']/.test(source);
        assert.ok(!statically, `${f} loads Echo's stages up front: it must use import()`);
        continue;
      }
      if (spec === ECHO_SAMPLE_ENTRY) {
        assert.ok(ECHO_SAMPLE_USERS.includes(f), `${f} imports Echo's sample: only Discover's Echo demonstration does`);
        const statically = /\bimport\s+[^;]*?\bfrom\s*["']@\/components\/echo\/echo-sample["']/.test(source);
        assert.ok(!statically, `${f} loads Echo's sample up front: it must use import()`);
        continue;
      }
      assert.equal(spec, ECHO_ENTRY, `${f} imports ${spec}: only the provider is Echo's way in`);
      assert.ok(ECHO_ENTRY_USERS.includes(f), `${f} imports Echo's provider: only the app shell and the dock's wheel do`);
    }
  }
  // What every page loads: the provider and its availability check. Neither names the engine, and
  // the rest of Echo comes only through import(), when the person opens it.
  for (const name of ["echo-provider.tsx", "availability.ts"]) {
    const src = readFileSync(resolve(root, ECHO_UI_DIR, name), "utf8");
    const all = imports(src);
    for (const { spec, typeOnly } of all) {
      assert.ok(!/(^|\/)lib\/echo(\/|$)/.test(spec), `${name} imports ${spec}`);
      if (spec.startsWith("./") && !typeOnly) {
        const dynamic = new RegExp(`\\bimport\\(\\s*["']${spec.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}["']\\s*\\)`).test(src);
        // `import type` is erased when the code is built, so it loads nothing: the provider may name the runtime's handle (Project ONE).
        const statically = new RegExp(`\\bimport\\s+(?!type\\s)[^;]*?\\bfrom\\s*["']${spec.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}["']`).test(src);
        assert.ok(spec === "./availability" || (dynamic && !statically), `${name} loads ${spec} up front`);
      }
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
 * models on the device, pinned exactly. It stays a dev dependency: no page
 * imports it, and the build bundles it, with the worker entries, into the
 * self-hosted speech runtime (scripts/echo-runtime.mjs, public/echo-runtime).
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
const INSTALL_WORKER = join("src", "lib", "echo", "browser", "install-worker.ts");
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

test("no hosted AI package is a dependency, and the local runtime is the reviewed one, pinned, never a production dependency", () => {
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  const all = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  for (const name of Object.keys(all)) assert.doesNotMatch(name, AI_PACKAGES, name);
  for (const name of Object.keys(all)) {
    if (/onnx|transformers|whisper|tensorflow|tfjs|mediapipe|vosk|sherpa/i.test(name)) assert.ok(name in LOCAL_RUNTIMES, `${name} is a model runtime that hasn't been reviewed`);
  }
  for (const [name, version] of Object.entries(LOCAL_RUNTIMES)) {
    assert.equal(pkg.devDependencies?.[name], version, `${name} must be pinned to ${version} in devDependencies`);
    assert.ok(!(name in (pkg.dependencies ?? {})), `${name} must not be a production dependency: the build bundles it into a static asset`);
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
  // The install worker (Phase 05) downloads and checks the approved model: the installer, the manifest and the store, nothing else.
  const installer = imports(readFileSync(resolve(root, INSTALL_WORKER), "utf8")).map((i) => i.spec);
  for (const s of installer) assert.match(s, /^\.\.\/models\/(installer|manifest)$|^\.\/model-store$/, `the install worker imports ${s}`);
  // The worker entries bind the runtime to those two workers and import nothing else of the app.
  for (const file of WORKERS) {
    for (const { spec } of imports(readFileSync(file, "utf8"))) {
      assert.match(spec, /^onnxruntime-web\/(wasm|webgpu)$|^\.\/bind-ort$|^@\/lib\/echo\/browser\/(transcription|install)-worker$|^@\/lib\/echo\/speech\/whisper\/recognizer$/, `${rel(file)} imports ${spec}`);
    }
  }
});

test("no runtime package is imported by the app's source, and the developer lab is outside it", () => {
  const SRC = files(resolve(root, "src"));
  for (const file of SRC) {
    for (const { spec } of imports(readFileSync(file, "utf8"))) {
      assert.ok(!(spec in LOCAL_RUNTIMES) && !Object.keys(LOCAL_RUNTIMES).some((r) => spec.startsWith(`${r}/`)), `${rel(file)} imports ${spec}`);
      assert.ok(!/(^|\/)lab(\/|$)/.test(spec), `${rel(file)} imports the lab (${spec})`);
    }
  }
  // No route serves Echo, the lab or the recogniser: the workspace opens over any page from the dock.
  for (const file of ROUTES) assert.doesNotMatch(rel(file), /echo/i, `${rel(file)} looks like an Echo route`);
  // The runtime's only importers are the worker entries the build bundles.
  assert.ok(WORKERS.some((f) => /onnxruntime-web/.test(readFileSync(f, "utf8"))), "the worker entries bind the reviewed runtime");
});

test("Echo is off and can't execute in production", () => {
  assert.equal(ECHO_CONFIG.enabled, false);
  assert.equal(ECHO_CONFIG.productionExecution, false);
  const config = readFileSync(resolve(root, "src/lib/echo/config.ts"), "utf8");
  assert.match(config, /productionExecution: false,/);
  assert.match(config, /\} as const;/);
});
