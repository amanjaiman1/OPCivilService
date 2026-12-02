import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative, resolve } from "node:path";
import { ECHO_CONFIG } from "@/lib/echo/config";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the isolation boundary, by source
   Phase 01 is internal and inert: no page, component or route uses
   Echo; Echo reaches no network, no model, no persistence and no sync
   of its own; and it touches the store only through types and the
   port the caller hands it. Reading the imports proves it, where a
   test that ran the app could only show it.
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
const AI_PACKAGES = /openai|anthropic|@google\/generative|langchain|ollama|huggingface|transformers|onnxruntime|tensorflow|whisper|cohere|mistral|replicate|llama/i;

test("Echo imports the store, sync and session only as types, and nothing that renders or persists", () => {
  for (const file of ECHO) {
    for (const { spec, typeOnly } of imports(readFileSync(file, "utf8"))) {
      for (const bad of FORBIDDEN) assert.ok(!(spec === bad || spec.startsWith(`${bad}/`)), `${rel(file)} imports ${spec}`);
      for (const t of TYPE_ONLY) if (spec === t || spec.startsWith(`${t}/`)) assert.ok(typeOnly, `${rel(file)} imports ${spec} as a value`);
      assert.doesNotMatch(spec, AI_PACKAGES, `${rel(file)} imports ${spec}`);
    }
  }
});

test("Echo makes no network call, keeps nothing on the device and reads no clock or randomness of its own", () => {
  for (const file of ECHO) {
    const src = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    const f = rel(file);
    assert.doesNotMatch(src, /\bfetch\s*\(/, `${f} calls fetch`);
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

test("no AI or model package is a dependency", () => {
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  for (const name of [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]) assert.doesNotMatch(name, AI_PACKAGES, name);
});

test("Echo is off and can't execute in production", () => {
  assert.equal(ECHO_CONFIG.enabled, false);
  assert.equal(ECHO_CONFIG.productionExecution, false);
  const config = readFileSync(resolve(root, "src/lib/echo/config.ts"), "utf8");
  assert.match(config, /productionExecution: false,/);
  assert.match(config, /\} as const;/);
});
