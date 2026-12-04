/**
 * The promotional stills and the thumbnail, rendered natively at 3840 × 2160.
 *
 *     node scripts/render/stills.mjs
 *
 * Stills are frames of the film (Magnum) at chosen moments; the thumbnail is
 * its own composition (Thumbnail), also written at 1280 × 720 for YouTube.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { serveAssets } from "./serve.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..");
const OUT = join(ROOT, "exports", "stills");
mkdirSync(OUT, { recursive: true });

const STILLS = [
  ["01-midnight-reality", 3.4],
  ["02-the-architecture-of-ambition", 33.0],
  ["03-the-living-ecosystem", 44.6],
  ["04-meet-echo", 84.9],
  ["05-echo-your-words-your-progress", 89.95],
  ["06-zero", 107.6],
];

const server = await serveAssets();
const serveUrl = await bundle({ entryPoint: join(ROOT, "src", "index.ts"), publicDir: join(ROOT, "public"), onProgress: () => {} });
const browser = await openBrowser("chrome", { chromiumOptions: { gl: "swangle" } });
const film = await selectComposition({ serveUrl, id: "Magnum", puppeteerInstance: browser, inputProps: {} });
for (const [name, t] of STILLS) {
  await renderStill({ composition: film, serveUrl, output: join(OUT, `${name}.png`), frame: Math.round(t * 60), scale: 2, imageFormat: "png", puppeteerInstance: browser, chromiumOptions: { gl: "swangle" }, inputProps: {} });
  console.log("still", name);
}
const thumb = await selectComposition({ serveUrl, id: "Thumbnail", puppeteerInstance: browser, inputProps: {} });
await renderStill({ composition: thumb, serveUrl, output: join(ROOT, "exports", "DOORDIE-MAGNUM-thumbnail-4k.png"), scale: 2, imageFormat: "png", puppeteerInstance: browser, chromiumOptions: { gl: "swangle" }, inputProps: {} });
await renderStill({ composition: thumb, serveUrl, output: join(ROOT, "exports", "DOORDIE-MAGNUM-thumbnail-1280.jpg"), scale: 2 / 3, imageFormat: "jpeg", jpegQuality: 92, puppeteerInstance: browser, chromiumOptions: { gl: "swangle" }, inputProps: {} });
console.log("thumbnail");
await browser.close({ silent: true });
server.close();
process.exit(0);
