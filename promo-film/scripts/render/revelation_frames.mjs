/*
 * PROJECT REVELATION — render a composition's frames, resumably.
 *
 *   node scripts/render/revelation_frames.mjs <Composition> <scale> <outDir> [from-to] [concurrency] [--proxy]
 *   node scripts/render/revelation_frames.mjs --still <Composition> <scale> <out.png> [--props '{"variant":"B"}']
 *
 * Frames are written as <outDir>/NNNN.jpg (the composition's frame number).
 * Frames already on disk are skipped, so a render cut short carries on where
 * it stopped. --proxy renders from the small copies of every take
 * (revelation_prep.py proxies): the draft.
 */
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderFrames, renderStill, selectComposition } from "@remotion/renderer";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const pos = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && ["--props"].includes(args[i - 1])));
const binariesDirectory = join(ROOT, "node_modules", "@remotion", "compositor-linux-x64-musl");
const props = { ...(opt("--props") ? JSON.parse(opt("--props")) : {}), ...(flag("--proxy") ? { proxy: true } : {}) };

// The public folder holds gigabytes of frames: link it into the bundle rather than copying it.
// One folder per run: PIDs are reused in the sandbox, so the PID alone can collide with an old run.
const BUNDLE = join(ROOT, ".work", "bundle", `${process.pid}-${Date.now()}`);
const serveUrl = await bundle({ entryPoint: join(ROOT, "src", "index.ts"), publicDir: join(ROOT, "public"), symlinkPublicDir: true, outDir: BUNDLE });
const browser = await openBrowser("chrome", { browserExecutable: process.env.REMOTION_BROWSER || null, chromiumOptions: { gl: "swangle" } });

try {
  if (flag("--stills")) {
    // Several single frames, one bundle: node revelation_frames.mjs --stills <Comp> <scale> <outDir> 10,200,3000 [--proxy]
    const [id, scale, outDir, list] = pos;
    const composition = await selectComposition({ serveUrl, id, inputProps: props, puppeteerInstance: browser, binariesDirectory });
    mkdirSync(outDir, { recursive: true });
    for (const frame of list.split(",").map(Number)) {
      const out = join(outDir, `${id}-${String(frame).padStart(4, "0")}.jpg`);
      await renderStill({ composition, serveUrl, output: out, imageFormat: "jpeg", jpegQuality: 90, scale: Number(scale), inputProps: props, puppeteerInstance: browser, binariesDirectory, timeoutInMilliseconds: 240000, frame });
    }
    console.log("stills", list);
  } else if (flag("--still")) {
    const [id, scale, out] = pos;
    const composition = await selectComposition({ serveUrl, id, inputProps: props, puppeteerInstance: browser, binariesDirectory });
    mkdirSync(dirname(out), { recursive: true });
    await renderStill({ composition, serveUrl, output: out, imageFormat: out.endsWith(".png") ? "png" : "jpeg", ...(out.endsWith(".png") ? {} : { jpegQuality: 94 }), scale: Number(scale), inputProps: props, puppeteerInstance: browser, binariesDirectory, timeoutInMilliseconds: 240000, frame: Number(opt("--frame") ?? 0) });
    console.log("still", out);
  } else {
    const [id, scale, outDir, range, conc] = pos;
    const composition = await selectComposition({ serveUrl, id, inputProps: props, puppeteerInstance: browser, binariesDirectory });
    const [from, to] = range ? range.split("-").map(Number) : [0, composition.durationInFrames - 1];
    mkdirSync(outDir, { recursive: true });
    const have = (n) => existsSync(join(outDir, `${String(n).padStart(4, "0")}.jpg`));
    let start = from;
    while (start <= to && have(start)) start++;
    if (start > to) {
      console.log(`${id}: frames ${from}-${to} already rendered`);
    } else {
      const tmp = join(outDir, `.tmp-${start}`);
      rmSync(tmp, { recursive: true, force: true });
      mkdirSync(tmp, { recursive: true });
      const t0 = Date.now();
      let last = t0;
      // A frame is moved to its final name as soon as Remotion reports it done, so a cut-short render keeps what it made.
      const pad = String(to).length;
      const move = (frame) => {
        const src = join(tmp, `element-${String(frame).padStart(pad, "0")}.jpeg`);
        if (existsSync(src)) renameSync(src, join(outDir, `${String(frame).padStart(4, "0")}.jpg`));
      };
      const settle = () => {
        for (const name of readdirSync(tmp)) {
          const m = name.match(/^element-(\d+)\.jpe?g$/);
          if (m) move(Number(m[1]));
        }
      };
      await renderFrames({
        composition,
        serveUrl,
        outputDir: tmp,
        imageFormat: "jpeg",
        jpegQuality: 93,
        scale: Number(scale),
        frameRange: [start, to],
        concurrency: Number(conc ?? 6),
        inputProps: props,
        puppeteerInstance: browser,
        binariesDirectory,
        timeoutInMilliseconds: 240000,
        onStart: () => console.log(`${id}: rendering ${start}-${to} at ${scale}x`),
        onFrameUpdate: (done, frame) => {
          move(frame);
          const now = Date.now();
          if (now - last > 60000) {
            last = now;
            console.log(`  ${done}/${to - start + 1} frames, ${((now - t0) / done / 1000).toFixed(2)} s/frame`);
          }
        },
      });
      settle();
      rmSync(tmp, { recursive: true, force: true });
      console.log(`${id}: ${to - start + 1} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
  }
} finally {
  await browser.close({ silent: true }).catch(() => {});
  rmSync(BUNDLE, { recursive: true, force: true });
}
