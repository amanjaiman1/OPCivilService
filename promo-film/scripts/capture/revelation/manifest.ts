/**
 * PROJECT REVELATION — condense every take's meta.json into the edit's
 * footage manifest (src/revelation/footage.json), the way the first film's
 * src/lib/footage.json condensed its takes (by hand, then; by this script now).
 *
 *     npx tsx promo-film/scripts/capture/revelation/manifest.ts
 *
 * The pixel size is read from the first frame itself (the recorder's meta can
 * report a device pixel ratio of 1 under the paused clock even when frames are
 * captured sharper), and the CSS size is the viewport the take was filmed at.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FILM_ROOT } from "../session";

const ROOT = process.env.FILM_OUT ?? join(FILM_ROOT, "public", "revelation", "f");
const OUT = join(FILM_ROOT, "src", "revelation", "footage.json");

/** Width and height from a JPEG's SOF marker. */
function jpegSize(file: string): { w: number; h: number } {
  const b = readFileSync(file);
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error(`no size in ${file}`);
}

const takes: Record<string, unknown> = {};
for (const name of readdirSync(ROOT).sort()) {
  const metaFile = join(ROOT, name, "meta.json");
  if (!existsSync(metaFile)) continue;
  const meta = JSON.parse(readFileSync(metaFile, "utf8"));
  const frames = readdirSync(join(ROOT, name)).filter((f) => f.endsWith(".jpg")).length;
  const { w, h } = jpegSize(join(ROOT, name, "0000.jpg"));
  const phone = w / h < 1;
  const cssW = phone ? 390 : 1600;
  takes[name] = {
    frames: Math.min(frames, meta.frames),
    w,
    h,
    cssW,
    cssH: Math.round((h / w) * cssW),
    theme: meta.theme,
    boxes: meta.boxes,
    ...(meta.notes ? { notes: meta.notes } : {}),
  };
}
writeFileSync(OUT, JSON.stringify(takes, null, 1) + "\n");
console.log(`${Object.keys(takes).length} takes → ${OUT}`);
for (const [k, v] of Object.entries(takes)) {
  const t = v as { frames: number; w: number; h: number };
  console.log(`  ${k.padEnd(22)} ${String(t.frames).padStart(4)} frames  ${t.w}×${t.h}`);
}
