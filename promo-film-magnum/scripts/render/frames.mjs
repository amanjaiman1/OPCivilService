/**
 * Renders the film's frames with Remotion (JPEG, 4:4:4) for finish.py to encode.
 *
 *     node scripts/render/frames.mjs <scale> <outDir> [from-to] [concurrency] [every]
 *
 *   scale 2     the master: the 1920 × 1080 composition rasterised at 3840 × 2160
 *   scale 0.5   a quick check at 960 × 540
 *   every N     render only every Nth frame (for contact sheets)
 *   from-to     a range, or a comma list of frames and ranges ("12,40-80,200")
 *
 * FILM_COMP picks the composition: Magnum (the film, default) or
 * MagnumFocus (the Focus Edition).
 *
 * Starts the asset server (serve.mjs) for footage and renders, uses
 * SwiftShader through ANGLE for the orb's WebGL, and skips frames already on
 * disk so an interrupted render resumes where it stopped.
 */
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderFrames, selectComposition } from "@remotion/renderer";
import { serveAssets } from "./serve.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..");
const [scaleArg = "2", outArg = ".work/frames", rangeArg, concArg, everyArg] = process.argv.slice(2);
const scale = Number(scaleArg);
const out = join(ROOT, outArg);
const conc = Number(concArg || 6);
const every = Number(everyArg || 1);
mkdirSync(out, { recursive: true });

const server = await serveAssets();
const serveUrl = await bundle({ entryPoint: join(ROOT, "src", "index.ts"), publicDir: join(ROOT, "public"), onProgress: () => {} });
const browser = await openBrowser("chrome", { chromiumOptions: { gl: "swangle" } });
const comp = await selectComposition({ serveUrl, id: process.env.FILM_COMP || "Magnum", puppeteerInstance: browser, inputProps: {} });
const span = (x) => {
  const [a, b] = x.split("-").map(Number);
  return b === undefined ? [a] : Array.from({ length: b - a + 1 }, (_, i) => a + i);
};
const list = rangeArg && rangeArg.includes(",") ? rangeArg.split(",").flatMap(span) : null;
let [from, to] = list ? [Math.min(...list), Math.max(...list)] : rangeArg ? rangeArg.split("-").map(Number) : [0, comp.durationInFrames - 1];
to = Math.min(to, comp.durationInFrames - 1);

const have = new Set(readdirSync(out).filter((f) => f.endsWith(".jpeg")).map((f) => Number(f.match(/(\d+)/)[1])));
const wanted = [];
if (list) for (const f of list) { if (!have.has(f)) wanted.push(f); }
else for (let f = from; f <= to; f += every) if (!have.has(f)) wanted.push(f);
console.log(`${comp.id} frames ${from}-${to} every ${every}: ${wanted.length} to render at scale ${scale}, concurrency ${conc}`);

const t0 = Date.now();
// Contiguous runs, so each renderFrames call is one range.
const runs = [];
if (every === 1) {
  let a = null, b = null;
  for (const f of wanted) {
    if (a === null) { a = b = f; continue; }
    if (f === b + 1) { b = f; continue; }
    runs.push([a, b]);
    a = b = f;
  }
  if (a !== null) runs.push([a, b]);
} else {
  for (const f of wanted) runs.push([f, f]);
}
let done = 0;
for (const [a, b] of runs) {
  await renderFrames({
    composition: comp,
    serveUrl,
    inputProps: {},
    outputDir: out,
    imageFormat: "jpeg",
    jpegQuality: 95,
    scale,
    frameRange: [a, b],
    concurrency: conc,
    puppeteerInstance: browser,
    timeoutInMilliseconds: 240000,
    chromiumOptions: { gl: "swangle" },
    imageSequencePattern: "frame-[frame].[ext]",
    onStart: () => {},
    onFrameUpdate: (n) => {
      if ((done + n) % 120 === 0) {
        const s = (Date.now() - t0) / 1000;
        console.log(`  ${done + n}/${wanted.length} in ${s.toFixed(0)} s (${((s / (done + n)) * conc).toFixed(2)} s per frame per tab)`);
      }
    },
  });
  done += b - a + 1;
}
console.log(`rendered ${done} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await browser.close({ silent: true });
server.close();
process.exit(0);
