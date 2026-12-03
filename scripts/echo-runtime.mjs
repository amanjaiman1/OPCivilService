/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the speech runtime the app serves
   Bundles the app's three Echo workers (workers/echo: transcription on
   WebAssembly, transcription with WebGPU, and the model download) with
   esbuild, and copies onnxruntime-web's two .wasm files beside them,
   into public/echo-runtime/<hash>/, where <hash> is the first 12 hex
   digits of the SHA-256 of everything written. A new build that changes
   any of it gets a new folder, so the files can be cached for good.

   Run by next.config.mjs at the start of `next build` and `next dev`
   (whichever way the build is started: Vercel, npm run build, or npx
   next build in the browser tests), and only when the build offers Echo's
   voice (NEXT_PUBLIC_ECHO_MODE=on or demo, NEXT_PUBLIC_ECHO_VOICE not off):
   a production build with Echo off, or typed-only, ships none of it. Also runnable alone: node scripts/echo-runtime.mjs.

   The folder is generated, never committed (.gitignore). Model files
   are not here: they are downloaded on request from the model host
   (docs/echo/MODEL_INSTALLATION_UX.md).
   ════════════════════════════════════════════════════════════════ */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "public", "echo-runtime");
const ORT = join(root, "node_modules", "onnxruntime-web", "dist");

/**
 * Project Echo's rollout for a build (read by components/echo/availability.ts
 * through NEXT_PUBLIC_ECHO_MODE): "on" (the demo, and signed-in accounts the
 * Admin Center's runtime controls allow), "demo" (the interactive demo only)
 * or "off". What the owner set wins, and anything set other than "on",
 * "demo" or "off" (a typo included) is off: it fails closed. Unset, it follows
 * the deployment: off in production, the demo on a Vercel Preview, a local
 * build and the tests. "on" is never a default: the owner sets it.
 *
 * @param {string | undefined} set  NEXT_PUBLIC_ECHO_MODE as the build sees it
 * @param {"production" | "preview" | "local"} deployment  resolveSite's
 * @returns {{ mode: "on" | "demo" | "off"; warning: string | null }}
 */
export function resolveEchoMode(set, deployment) {
  if (set) {
    if (set === "on" || set === "demo") return { mode: set, warning: null };
    return { mode: "off", warning: set === "off" ? null : `[echo] NEXT_PUBLIC_ECHO_MODE=${set} isn't "on", "demo" or "off": Echo is off.` };
  }
  return { mode: deployment === "production" ? "off" : "demo", warning: null };
}

/**
 * Echo's voice, apart from Echo itself (Phase 06): "en" (English speech, the one
 * approved configuration) or "off" (typed entry only). Nothing turns on Hindi or
 * Hinglish speech: no model has passed for them, so "hi", "hinglish" or anything
 * else is off, with a warning. With Echo off, voice is off. Unset: English
 * wherever Echo is offered.
 *
 * @param {string | undefined} set  NEXT_PUBLIC_ECHO_VOICE as the build sees it
 * @param {"on" | "demo" | "off"} mode  resolveEchoMode's
 * @returns {{ voice: "en" | "off"; warning: string | null }}
 */
export function resolveEchoVoice(set, mode) {
  if (mode === "off") return { voice: "off", warning: null };
  if (!set || set === "en") return { voice: "en", warning: null };
  if (set === "off") return { voice: "off", warning: null };
  return { voice: "off", warning: `[echo] NEXT_PUBLIC_ECHO_VOICE=${set} isn't "en" or "off" (no other spoken language is approved): voice is off, typing still works.` };
}

/** The worker entries and the one .wasm file each runtime build loads. */
export const ECHO_RUNTIME_FILES = {
  "transcribe-wasm.js": { entry: "workers/echo/transcribe-wasm.ts", wasm: "ort-wasm-simd-threaded.wasm" },
  "transcribe-webgpu.js": { entry: "workers/echo/transcribe-webgpu.ts", wasm: "ort-wasm-simd-threaded.asyncify.wasm" },
  "install.js": { entry: "workers/echo/install.ts", wasm: null },
};

/** The microphone's audio worklet, written as it is from its source text (src/lib/echo/browser/capture-worklet.ts). */
export const ECHO_WORKLET = { file: "capture-worklet.js", source: "src/lib/echo/browser/capture-worklet.ts" };

/** The worklet's text: the module's one export, compiled and read here at build time. */
async function workletSource(esbuild) {
  const { code } = esbuild.transformSync(readFileSync(join(root, ECHO_WORKLET.source), "utf8"), { loader: "ts", format: "esm" });
  const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
  if (typeof mod.WORKLET_SOURCE !== "string" || !mod.WORKLET_SOURCE.includes("registerProcessor")) throw new Error("the capture worklet's source isn't there");
  return mod.WORKLET_SOURCE;
}

/**
 * Builds the runtime if it isn't there yet. Returns its public path
 * ("/echo-runtime/<hash>"), or "" with a warning when it can't be built
 * (voice is then unavailable; typed entry still works).
 */
export async function buildEchoRuntime({ log = console } = {}) {
  let esbuild;
  try {
    esbuild = await import("esbuild");
  } catch {
    log.warn("[echo] esbuild isn't installed: the speech runtime wasn't built, so voice is unavailable in this build.");
    return "";
  }
  try {
    const outputs = {};
    for (const [name, { entry }] of Object.entries(ECHO_RUNTIME_FILES)) {
      const result = esbuild.buildSync({
        absWorkingDir: root,
        entryPoints: [entry],
        bundle: true,
        format: "esm",
        platform: "browser",
        target: "es2022",
        minify: true,
        write: false,
        // A path for esbuild to name its outputs by; nothing is written there.
        outfile: join(OUT, name),
        // Licence notices of the bundled code (onnxruntime-web's MIT), kept beside each worker.
        legalComments: "linked",
        tsconfig: join(root, "tsconfig.json"),
        define: { "process.env.NODE_ENV": '"production"' },
        logLevel: "silent",
      });
      for (const f of result.outputFiles) outputs[f.path.endsWith(".LEGAL.txt") ? `${name}.LEGAL.txt` : name] = Buffer.from(f.contents);
    }
    for (const { wasm } of Object.values(ECHO_RUNTIME_FILES)) if (wasm) outputs[wasm] = readFileSync(join(ORT, wasm));
    outputs[ECHO_WORKLET.file] = Buffer.from(await workletSource(esbuild));
    const hash = createHash("sha256");
    for (const name of Object.keys(outputs).sort()) hash.update(name).update(outputs[name]);
    const id = hash.digest("hex").slice(0, 12);
    const dir = join(OUT, id);
    if (!existsSync(join(dir, "install.js"))) {
      // Written beside, then moved into place: another build process reading it sees all of it or none.
      const tmp = join(OUT, `.tmp-${id}-${process.pid}`);
      mkdirSync(tmp, { recursive: true });
      for (const [name, bytes] of Object.entries(outputs)) writeFileSync(join(tmp, name), bytes);
      try {
        renameSync(tmp, dir);
      } catch {
        rmSync(tmp, { recursive: true, force: true });
      }
    }
    // Earlier builds' folders go: only this build's runtime is served.
    for (const other of readdirSync(OUT)) {
      const p = join(OUT, other);
      if (other !== id && !other.startsWith(".tmp-") && statSync(p).isDirectory()) rmSync(p, { recursive: true, force: true });
    }
    return `/echo-runtime/${id}`;
  } catch (e) {
    log.warn(`[echo] The speech runtime couldn't be built (${e?.message ?? e}); voice is unavailable in this build.`);
    return "";
  }
}

/** The files a built runtime folder holds, with their sizes, for reports. */
export function runtimeSizes(publicPath) {
  const dir = join(root, "public", publicPath);
  if (!publicPath || !existsSync(dir)) return {};
  return Object.fromEntries(readdirSync(dir).map((n) => [n, statSync(join(dir, n)).size]));
}

// Run alone: build it and list what's there. (No top-level await, so tests can import this module.)
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildEchoRuntime().then((path) => {
    console.log(path ? `Echo speech runtime: public${path}` : "Echo speech runtime: not built");
    for (const [name, size] of Object.entries(runtimeSizes(path))) console.log(`  ${name}  ${(size / 1024).toFixed(0)} KB`);
  });
}
