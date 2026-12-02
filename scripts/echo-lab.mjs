#!/usr/bin/env node
/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the developer lab: build and serve
   npm run echo:lab                 build, then serve on http://localhost:4100
   npm run echo:lab -- --build      build only (.echo-cache/lab)
   npm run echo:lab -- --port 4200

   A separate static app (lab/echo-lab), bundled with esbuild, served
   by this file on 127.0.0.1 only. It is not part of the Next.js app:
   no route, no deployment, nothing in src/ imports it. Every response
   is cross-origin isolated (COOP/COEP), so WebAssembly can use
   threads, and carries a Content-Security-Policy that allows
   connections only to this server and to the pinned model host.

   /mirror/<repository>/<revision>/<file> serves model files already
   downloaded and verified into .echo-cache/models (npm run echo:models),
   so the lab can install a model with no internet at all. The lab
   verifies every file's SHA-256 either way.
   ════════════════════════════════════════════════════════════════ */

import { build } from "esbuild";
import { createServer } from "node:http";
import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const root = resolve(".");
const out = resolve(".echo-cache/lab");
const models = resolve(value("models", ".echo-cache/models"));
const port = Number(value("port", "4100"));
const host = "127.0.0.1";

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' https://huggingface.co https://cas-bridge.xethub.hf.co https://cdn-lfs.hf.co https://cdn-lfs-us-1.hf.co",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

async function bundle() {
  mkdirSync(join(out, "ort"), { recursive: true });
  const result = await build({
    entryPoints: { main: "lab/echo-lab/main.tsx", worker: "lab/echo-lab/worker.ts" },
    bundle: true,
    format: "esm",
    splitting: false,
    outdir: out,
    platform: "browser",
    target: "es2022",
    jsx: "automatic",
    sourcemap: true,
    // The runtime's JavaScript glue and .wasm files are served from /ort/, not inlined.
    conditions: ["onnxruntime-web-use-extern-wasm"],
    define: { "process.env.NODE_ENV": '"development"', "process.env": "{}" },
    tsconfig: "tsconfig.json",
    logLevel: "warning",
    metafile: true,
  });
  copyFileSync("lab/echo-lab/index.html", join(out, "index.html"));
  copyFileSync("lab/echo-lab/lab.css", join(out, "lab.css"));
  // The runtime picks its build at run time (plain, asyncify for WebGPU, JSEP, JSPI): all of them are served.
  const dist = "node_modules/onnxruntime-web/dist";
  for (const f of readdirSync(dist).filter((n) => /^ort-wasm-simd-threaded.*\.(mjs|wasm)$/.test(n))) copyFileSync(join(dist, f), join(out, "ort", f));
  const sizes = Object.fromEntries(Object.entries(result.metafile.outputs).filter(([k]) => k.endsWith(".js")).map(([k, v]) => [k.replace(`${out}${sep}`, "").replace(/^.*[\\/]/, ""), v.bytes]));
  writeFileSync(join(out, "build.json"), JSON.stringify({ builtFrom: "lab/echo-lab", sizes }, null, 1));
  console.log(`Echo lab built in ${out}: ${Object.entries(sizes).map(([k, v]) => `${k} ${(v / 1024).toFixed(0)} KB`).join(", ")}`);
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".wasm": "application/wasm", ".json": "application/json", ".map": "application/json", ".onnx": "application/octet-stream" };

function headers(type, size) {
  return {
    "content-type": type,
    ...(size !== undefined ? { "content-length": String(size) } : {}),
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-embedder-policy": "require-corp",
    "cross-origin-resource-policy": "same-origin",
    "content-security-policy": CSP,
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "permissions-policy": "microphone=(self), camera=(), geolocation=()",
    "cache-control": "no-store",
  };
}

function send(res, file, type) {
  const size = statSync(file).size;
  res.writeHead(200, headers(type, size));
  createReadStream(file).pipe(res);
}

/** /mirror/onnx-community/whisper-base/<revision>/onnx/x.onnx → .echo-cache/models/whisper-base-int8/onnx/x.onnx */
function mirrorPath(pathname) {
  const m = /^\/mirror\/([^/]+)\/([^/]+)\/([0-9a-f]{40})\/(.+)$/.exec(pathname);
  if (!m) return null;
  const dir = resolve(models, `${m[2]}-int8`);
  const file = resolve(dir, normalize(m[4]));
  return file.startsWith(dir + sep) ? file : null;
}

function serve() {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://${host}:${port}`);
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, headers("text/plain")).end("Method not allowed");
      return;
    }
    if (url.pathname.startsWith("/mirror/")) {
      const file = mirrorPath(decodeURIComponent(url.pathname));
      if (!file || !existsSync(file)) {
        res.writeHead(404, headers("text/plain")).end("Not in the local mirror. Run: npm run echo:models");
        return;
      }
      send(res, file, "application/octet-stream");
      return;
    }
    const rel = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
    const file = resolve(out, normalize(rel));
    if (!file.startsWith(out + sep) || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404, headers("text/plain")).end("Not found");
      return;
    }
    send(res, file, TYPES[extname(file)] ?? "application/octet-stream");
  });
  server.listen(port, host, () => {
    console.log(`Echo lab: http://localhost:${port}  (synthetic accounts only; Ctrl+C to stop)`);
  });
}

if (!existsSync(join(root, "lab/echo-lab/main.tsx"))) {
  console.error("Run this from the repository root.");
  process.exit(1);
}
await bundle();
if (!flag("build")) serve();
