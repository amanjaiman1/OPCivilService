/**
 * Indexes the filmed takes for the edit: src/lib/footage.json, one entry per
 * take with its frame count, real pixel size (read from the first JPEG),
 * CSS viewport, theme, the boxes of its cards and its marks.
 *
 *     node scripts/capture/index-footage.mjs
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..");
const DIR = join(ROOT, ".work", "footage");

/** Width and height from a JPEG's SOF marker. */
function jpegSize(file) {
  const b = readFileSync(file);
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
    i += 2 + len;
  }
  throw new Error(`no size in ${file}`);
}

const out = {};
for (const take of readdirSync(DIR).sort()) {
  const metaFile = join(DIR, take, "meta.json");
  if (!existsSync(metaFile)) continue;
  const meta = JSON.parse(readFileSync(metaFile, "utf8"));
  const frames = readdirSync(join(DIR, take)).filter((f) => f.endsWith(".jpg")).length;
  if (!frames) continue;
  const { w, h } = jpegSize(join(DIR, take, "0000.jpg"));
  out[take] = { frames, w, h, cssW: meta.cssWidth ?? 1600, cssH: meta.cssHeight ?? 900, theme: meta.theme, marks: meta.marks ?? {}, boxes: meta.boxes ?? {} };
}
writeFileSync(join(ROOT, "src", "lib", "footage.json"), JSON.stringify(out, null, 1));
console.log(Object.entries(out).map(([k, v]) => `${k} ${v.frames}f ${v.w}x${v.h}`).join("\n"));
