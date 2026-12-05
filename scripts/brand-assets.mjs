#!/usr/bin/env node
/**
 * DoOrDie's brand assets, all made from one master: brand/doordie-mark.png,
 * the emblem exactly as supplied. To change the brand, replace that file and
 * run
 *
 *     npm run brand:assets
 *
 * which rewrites every derivative and gives them a new version, so no browser
 * keeps an old one:
 *
 *   public/brand/doordie-mark-{64,128,256}.webp  the emblem in the interface (transparent)
 *   public/brand/doordie-mark-512.png            the emblem at a stable public URL (transparent)
 *   public/brand/doordie-logo-512.png            the organisation logo for search (opaque: readable on white)
 *   public/icons/favicon-{16,32,48,64}.png        browser tabs (transparent, firmer edges)
 *   src/app/favicon.ico                          16, 32, 48 and 64 in one file
 *   public/icons/icon-{192,512}.png               the installed app (an ink tile, transparent corners)
 *   public/icons/icon-maskable-{192,512}.png      opaque, the emblem inside the maskable safe zone
 *   public/icons/apple-touch-icon.png             opaque (iOS fills transparency with black)
 *   public/icons/badge-96.png                     the notification badge (Android draws its shape only)
 *   src/lib/brand/assets.ts                      every URL above with its version, and the orb's position
 *
 * and stamps the version into the static files that name icons
 * (the manifest, the service worker, the offline and updating pages).
 *
 * The master is never written to. Every derivative starts from the same
 * preparation: the faint haze far from the emblem removed (alpha 4 or less,
 * 6 px or more from its body: a background artifact, not glass), then the
 * emblem trimmed and centred. Nothing is recoloured.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MASTER = join(root, "brand", "doordie-mark.png");
const file = (...p) => {
  const f = join(root, ...p);
  mkdirSync(dirname(f), { recursive: true });
  return f;
};

/** The master and this script together: either changing gives every asset a new URL. */
const VERSION = createHash("sha256").update(readFileSync(MASTER)).update(readFileSync(fileURLToPath(import.meta.url))).digest("hex").slice(0, 10);

/** The default theme's ink (Lavender's text, #181828), deepened, behind the opaque icons. */
const TILE_TOP = "#2c2a3d";
const TILE_BOTTOM = "#0e0d15";
/** The hairline that gives the favicons an edge on a light tab bar: the same ink. */
const HALO = [24, 24, 40];

/* ── preparation ──────────────────────────────────────────────── */

async function prepare() {
  const { data, info } = await sharp(MASTER).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const N = W * H;
  // Distance (chessboard, up to 6) from the body of the emblem (alpha 64 or more).
  const dist = new Uint8Array(N).fill(255);
  const queue = new Int32Array(N);
  let head = 0;
  let tail = 0;
  for (let p = 0; p < N; p++) {
    if (data[p * 4 + 3] >= 64) {
      dist[p] = 0;
      queue[tail++] = p;
    }
  }
  while (head < tail) {
    const p = queue[head++];
    const next = dist[p] + 1;
    if (next > 6) continue;
    const x = p % W;
    const y = (p / W) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx;
        const Y = y + dy;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const q = Y * W + X;
        if (dist[q] > next) {
          dist[q] = next;
          queue[tail++] = q;
        }
      }
    }
  }
  let removed = 0;
  let minX = W;
  let minY = H;
  let maxX = 0;
  let maxY = 0;
  // The orb: the pink glass (red well above green and blue).
  let ox = 0;
  let oy = 0;
  let on = 0;
  for (let p = 0; p < N; p++) {
    const i = p * 4;
    const a = data[i + 3];
    if (a > 0 && a <= 4 && dist[p] >= 6) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
      removed++;
      continue;
    }
    if (a === 0) {
      data[i] = data[i + 1] = data[i + 2] = 0;
      continue;
    }
    const x = p % W;
    const y = (p / W) | 0;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (a > 200 && data[i] - data[i + 1] > 60 && data[i] - data[i + 2] > 40) {
      ox += x;
      oy += y;
      on++;
    }
  }
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const trimmed = await sharp(data, { raw: { width: W, height: H, channels: 4 } }).extract({ left: minX, top: minY, width: bw, height: bh }).png().toBuffer();
  return { trimmed, bw, bh, removed, orb: { x: ox / on - minX, y: oy / on - minY, count: on } };
}

/** The emblem centred on a transparent square `size` wide, its height `fill` of it; scaled once from full resolution. */
async function square(prep, size, fill, sharpen = 0) {
  const h = Math.max(1, Math.round(size * fill));
  const w = Math.max(1, Math.round((h * prep.bw) / prep.bh));
  let img = sharp(prep.trimmed).resize(w, h, { kernel: "lanczos3", fit: "fill" });
  if (sharpen) img = img.sharpen({ sigma: sharpen });
  const mark = await img.png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: mark, left: Math.floor((size - w) / 2), top: Math.floor((size - h) / 2) }])
    .png()
    .toBuffer();
}

/**
 * For favicons: a hairline of the theme's ink just outside the glass, so the
 * white rings keep an edge on a white tab bar. Behind the emblem's own pixels,
 * which stay as they were.
 */
async function withHalo(png, size) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const reach = size <= 16 ? 0.9 : size <= 32 ? 1.1 : size <= 48 ? 1.35 : 1.6;
  const strength = size <= 16 ? 0.6 : size <= 32 ? 0.46 : size <= 48 ? 0.38 : 0.32;
  const alpha = new Float32Array(W * H);
  for (let p = 0; p < W * H; p++) alpha[p] = data[p * 4 + 3] / 255;
  const r = Math.ceil(reach);
  const result = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let m = 0;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const X = x + dx;
          const Y = y + dy;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const d = Math.hypot(dx, dy);
          if (d > reach + 0.5) continue;
          m = Math.max(m, alpha[Y * W + X] * Math.min(1, reach + 0.5 - d));
        }
      }
      const p = y * W + x;
      const i = p * 4;
      const fa = alpha[p];
      const ha = m * strength * (1 - fa);
      const oa = fa + ha;
      if (oa <= 0) continue;
      for (let c = 0; c < 3; c++) result[i + c] = Math.round((data[i + c] * fa + HALO[c] * ha) / oa);
      result[i + 3] = Math.round(oa * 255);
    }
  }
  return sharp(result, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}

/** The emblem on the deep ink tile: opaque, or with rounded transparent corners when `radius` is given. */
async function tile(prep, size, fill, radius = 0) {
  const bg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
       <defs><radialGradient id="g" cx="50%" cy="34%" r="80%">
         <stop offset="0" stop-color="${TILE_TOP}"/><stop offset="1" stop-color="${TILE_BOTTOM}"/>
       </radialGradient></defs>
       <rect width="100%" height="100%" rx="${radius * size}" fill="url(#g)"/>
     </svg>`,
  );
  const mark = await square(prep, size, fill);
  const img = sharp(bg).composite([{ input: mark }]);
  return (radius ? img : img.flatten({ background: TILE_BOTTOM })).png().toBuffer();
}

/** Lossless palette PNG where it is identical to the eye, else full colour. */
async function pngOut(buffer, palette) {
  return palette ? sharp(buffer).png({ palette: true, quality: 100, colours: 256, dither: 1, effort: 10, compressionLevel: 9 }).toBuffer() : sharp(buffer).png({ compressionLevel: 9, effort: 10 }).toBuffer();
}

/** Several PNGs in one .ico (each entry stored as PNG, as every current browser reads). */
function ico(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const dir = Buffer.alloc(16 * entries.length);
  let offset = 6 + dir.length;
  entries.forEach(({ size, png }, k) => {
    const o = k * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  return Buffer.concat([header, dir, ...entries.map((e) => e.png)]);
}

/* ── the set ──────────────────────────────────────────────────── */

const written = [];
function save(buffer, ...path) {
  writeFileSync(file(...path), buffer);
  written.push({ path: path.join("/"), bytes: buffer.length });
}

const prep = await prepare();

// The interface: transparent, the emblem's height 94% of its square.
const UI_FILL = 0.94;
for (const size of [64, 128, 256]) {
  save(await sharp(await square(prep, size, UI_FILL)).webp({ quality: 92, alphaQuality: 100, effort: 6, smartSubsample: true }).toBuffer(), "public", "brand", `doordie-mark-${size}.webp`);
}
save(await pngOut(await square(prep, 512, UI_FILL), true), "public", "brand", "doordie-mark-512.png");
// For search engines, which show a logo on white: the emblem on its tile.
save(await pngOut(await tile(prep, 512, 0.76), true), "public", "brand", "doordie-logo-512.png");

// Tabs: as large as the square allows, sharpened a touch where the glass would blur, with the hairline edge.
const favicons = [];
for (const size of [16, 32, 48, 64]) {
  const png = await pngOut(await withHalo(await square(prep, size, 0.98, size <= 32 ? 0.55 : 0), size), false);
  favicons.push({ size, png });
  save(png, "public", "icons", `favicon-${size}.png`);
}
save(ico(favicons), "src", "app", "favicon.ico");

// The installed app: a tile everywhere it appears (launchers, install dialogs and the splash
// screen, on light and dark), the emblem inside a maskable safe zone where a platform crops.
for (const size of [192, 512]) {
  save(await pngOut(await tile(prep, size, 0.74, 0.225), true), "public", "icons", `icon-${size}.png`);
  // Maskable: everything inside the centred circle 80% wide (the orb's top is 35% from the centre).
  save(await pngOut(await tile(prep, size, 0.7), true), "public", "icons", `icon-maskable-${size}.png`);
}
save(await pngOut(await tile(prep, 180, 0.74), true), "public", "icons", "apple-touch-icon.png");

// The notification badge: Android draws only its shape, in white.
{
  const { data, info } = await sharp(await square(prep, 96, 0.94)).raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = 255;
  save(await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer(), "public", "icons", "badge-96.png");
}

/* ── the URLs, for the code and the static files ─────────────── */

const v = (path) => `${path}?v=${VERSION}`;
const scale = UI_FILL / prep.bh;
const pct = (n) => Math.round(n * 1000) / 10;
const orbX = pct((1 - prep.bw * scale) / 2 + prep.orb.x * scale);
const orbY = pct((1 - UI_FILL) / 2 + prep.orb.y * scale);
const ts = `/* Generated by scripts/brand-assets.mjs from brand/doordie-mark.png. Don't edit by hand: run \`npm run brand:assets\`. */

/** Changes whenever the master or the script does, so every brand URL below is new and nothing old is served from a cache. */
export const BRAND_VERSION = "${VERSION}";

/** The emblem in the interface: transparent WebP, by width. */
export const BRAND_MARK = {
  src: "${v("/brand/doordie-mark-128.webp")}",
  srcSet: "${v("/brand/doordie-mark-64.webp")} 64w, ${v("/brand/doordie-mark-128.webp")} 128w, ${v("/brand/doordie-mark-256.webp")} 256w",
  /** The emblem's width over its height. */
  aspect: ${Math.round((prep.bw / prep.bh) * 1000) / 1000},
  /** Where the orb sits in the square, in percent (the hover light is centred on it). */
  orb: { x: ${orbX}, y: ${orbY} },
} as const;

export const BRAND_IMAGES = {
  /** The transparent emblem at 512 px. */
  mark512: "${v("/brand/doordie-mark-512.png")}",
  /** The organisation logo for search engines and sharing: opaque, 512 px. */
  logo512: "${v("/brand/doordie-logo-512.png")}",
} as const;

export const BRAND_ICONS = {
  favicon16: "${v("/icons/favicon-16.png")}",
  favicon32: "${v("/icons/favicon-32.png")}",
  favicon48: "${v("/icons/favicon-48.png")}",
  icon192: "${v("/icons/icon-192.png")}",
  icon512: "${v("/icons/icon-512.png")}",
  apple: "${v("/icons/apple-touch-icon.png")}",
  badge: "${v("/icons/badge-96.png")}",
} as const;
`;
writeFileSync(file("src", "lib", "brand", "assets.ts"), ts);
written.push({ path: "src/lib/brand/assets.ts", bytes: ts.length });

// The static files can't import that: their icon and brand URLs take the new version in place.
for (const rel of ["public/manifest.webmanifest", "public/sw.js", "public/offline.html", "public/updating.html"]) {
  const f = join(root, rel);
  const before = readFileSync(f, "utf8");
  const after = before.replace(/(\/(?:icons|brand)\/[a-z0-9-]+\.(?:png|webp))\?v=[a-z0-9]+/g, `$1?v=${VERSION}`);
  if (after !== before) {
    writeFileSync(f, after);
    written.push({ path: `${rel} (versions stamped)`, bytes: after.length });
  }
}

console.log(`Version ${VERSION}. Emblem ${prep.bw}×${prep.bh} px, orb at ${orbX}% / ${orbY}%, haze removed: ${prep.removed} px.`);
for (const w of written) console.log(`  ${w.path}  ${(w.bytes / 1024).toFixed(1)} KB`);
