#!/usr/bin/env node
/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the before-and-after images, from real evidence
     node scripts/discover/evidence-assets.mjs

   Every comparison Discover shows is a pair of screenshots the
   repository already holds: each project captured its own "before"
   from main and its "after" from its branch (docs/<project>/evidence).
   Nothing is drawn or mocked up. This script copies each one to
   public/discover/evidence as a small WebP (at most 1200 px wide,
   quality 72), so the app ships only what it shows, loaded lazily and
   never in a bundle. It prints each file's size and dimensions, which
   src/lib/discover/evidence.ts records.
   ════════════════════════════════════════════════════════════════ */

import { mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const OUT = "public/discover/evidence";

/** [output name, repository source] */
export const ASSETS = [
  ["intent-goal-before", "docs/intent/evidence/before-goal-create-default.jpg"],
  ["intent-goal-after", "docs/intent/evidence/01-goal-create-default.jpg"],
  ["intent-habit-before", "docs/intent/evidence/before-habit-create-default.jpg"],
  ["intent-habit-after", "docs/intent/evidence/12-habit-create-default.jpg"],
  ["solace-library-before", "docs/solace/evidence/before/library-desktop.jpg"],
  ["solace-library-after", "docs/solace/evidence/after/02-library-desktop.jpg"],
  ["flow-echo-review-before", "docs/flow/evidence/before/echo-review-desktop.jpg"],
  ["flow-echo-review-after", "docs/flow/evidence/after/echo-05-review-desktop.jpg"],
  ["dock-before", "docs/dock/evidence/before-mobile-lavender-dock.png"],
  ["dock-after", "docs/dock/evidence/diamond-crystal/after/at-home-390.png"],
  // Captured from this branch's own build by scripts/discover/evidence.mjs (How to fill and its player on a 390 px phone).
  ["walkthrough-phone", "docs/discover/evidence/phase02/source/walkthrough-phone.png"],
  ["how-to-fill-phone", "docs/discover/evidence/phase02/source/how-to-fill-phone.png"],
];

mkdirSync(OUT, { recursive: true });
for (const [name, source] of ASSETS) {
  const out = join(OUT, `${name}.webp`);
  try {
    const info = await sharp(source).resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 72, effort: 6 }).toFile(out);
    console.log(`${name}: ${info.width}x${info.height}, ${(statSync(out).size / 1024).toFixed(1)} KB  ← ${source}`);
  } catch (e) {
    console.log(`${name}: SKIPPED (${source}: ${e.message})`);
  }
}
