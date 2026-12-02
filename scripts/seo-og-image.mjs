#!/usr/bin/env node
/**
 * Renders the social sharing cards (Open Graph / X), 1200×630:
 *
 *   - one per feature page, free tool and guide, from the list in
 *     src/lib/seo/social-cards.ts, to public/og/<name>.jpg;
 *   - the Creator page's card, public/creator/og-creator.png, from the
 *     approved portrait (src/content/creator.ts);
 *   - with --brand, also the brand card every other page uses,
 *     public/og/doordie.png, from the dashboard screenshot.
 *
 *     npm run seo:og               # the page cards
 *     npm run seo:og -- --brand    # and the brand card
 *     npm run seo:og -- --only upsc-mock-test-tracker
 *     npm run seo:og -- --only og-creator
 *
 * Product cards use the screenshots made by scripts/seo-screenshots.ts (a
 * sample account with made-up data). Re-run after re-taking them, changing a
 * card, or changing the brand. Needs Playwright's Chromium and a connection
 * to Google Fonts (for Comfortaa and Poppins).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { SOCIAL_CARDS, SOCIAL_CARD_SIZE } from "../src/lib/seo/social-cards.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const { width, height } = SOCIAL_CARD_SIZE;

const dataUri = (publicPath) => {
  const file = join(root, "public", publicPath.replace(/^\//, ""));
  const type = publicPath.endsWith(".webp") ? "image/webp" : publicPath.endsWith(".png") ? "image/png" : "image/jpeg";
  return `data:${type};base64,${readFileSync(file).toString("base64")}`;
};
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Drawn in Lavender, the default theme: ink #181828 and violet #6c5ce7.
const logo = `<svg viewBox="0 0 32 32" width="56" height="56" fill="none">
  <circle cx="16" cy="16" r="12.5" stroke="rgba(24,24,40,0.3)" stroke-width="1.5"/>
  <circle cx="16" cy="16" r="7" stroke="rgba(24,24,40,0.15)" stroke-width="1.5"/>
  <line x1="16" y1="3.5" x2="16" y2="9" stroke="rgba(108,92,231,0.55)" stroke-width="1.5" stroke-linecap="round"/>
  <circle cx="16" cy="3.5" r="2.4" fill="#6c5ce7"/>
</svg>`;

const base = `
  * { box-sizing: border-box; margin: 0; }
  body { width: ${width}px; height: ${height}px; overflow: hidden; position: relative; background: #f7f6fc; color: #181828;
         font-family: Poppins, system-ui, sans-serif; letter-spacing: -0.015em; }
  .aura { position: absolute; inset: 0;
    background: radial-gradient(42% 56% at 30% 10%, rgba(186,160,255,0.5), transparent 70%),
                radial-gradient(34% 50% at 8% 40%, rgba(255,196,168,0.5), transparent 70%),
                radial-gradient(30% 46% at 86% 16%, rgba(244,182,255,0.4), transparent 70%),
                radial-gradient(40% 54% at 4% 100%, rgba(120,226,212,0.38), transparent 70%),
                radial-gradient(40% 54% at 98% 100%, rgba(196,180,255,0.34), transparent 70%),
                linear-gradient(180deg, #fcfbff 0%, #f7f6fc 60%, #f3f1fa 100%); }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand span { font-family: Comfortaa, sans-serif; font-weight: 700; font-size: 36px; letter-spacing: -0.04em; }
  .pill { display: inline-block; padding: 11px 20px; border-radius: 999px; background: #6c5ce7; color: #fff;
          font-weight: 600; font-size: 19px; box-shadow: 0 12px 28px -14px rgba(108,92,231,0.7); }
`;

function cardHtml(card) {
  const isShot = "shot" in card.visual;
  const visual = isShot
    ? `<div class="shot"><img src="${dataUri(card.visual.shot)}" alt=""></div>`
    : `<div class="figure"><div class="big">${esc(card.visual.figure)}</div><div class="cap">${esc(card.visual.caption)}</div></div>`;
  return `<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Comfortaa:wght@700&family=Poppins:wght@500;600&display=block" rel="stylesheet">
<style>${base}
  .text { position: absolute; left: 68px; top: 64px; width: ${isShot ? 540 : 600}px; height: 502px; display: flex; flex-direction: column; }
  .kicker { margin-top: 44px; font-size: 19px; font-weight: 600; color: #6c5ce7; text-transform: uppercase; letter-spacing: 0.06em; }
  h1 { margin-top: 14px; font-family: Comfortaa, sans-serif; font-weight: 700; font-size: 50px; line-height: 1.1; letter-spacing: -0.045em; }
  .foot { margin-top: auto; display: flex; align-items: center; gap: 18px; }
  .foot .free { font-size: 18px; font-weight: 500; color: rgba(24,24,40,0.62); }
  .shot { position: absolute; left: 640px; top: 96px; width: 780px; border-radius: 22px; overflow: hidden;
          border: 1px solid #eae7f4; box-shadow: 0 30px 60px -28px rgba(76,60,160,0.4); background: #fff; }
  .shot img { display: block; width: 100%; }
  .figure { position: absolute; left: 720px; top: 150px; width: 420px; height: 330px; border-radius: 28px; background: #fff;
            border: 1px solid #eae7f4; box-shadow: 0 30px 60px -28px rgba(76,60,160,0.4);
            display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 28px; }
  .figure .big { font-family: Comfortaa, sans-serif; font-weight: 700; font-size: 56px; line-height: 1.1; letter-spacing: -0.04em; color: #6c5ce7; }
  .figure .cap { margin-top: 18px; font-size: 20px; font-weight: 500; color: rgba(24,24,40,0.65); }
</style></head><body>
  <div class="aura"></div>
  <div class="text">
    <div class="brand">${logo}<span>DoOrDie</span></div>
    <div class="kicker">${esc(card.kicker)}</div>
    <h1>${esc(card.heading)}</h1>
    <div class="foot"><span class="pill">Free to use</span><span class="free">itsdoordie.site</span></div>
  </div>
  ${visual}
</body></html>`;
}

/**
 * The Creator page's card: his name, designation and approved portrait (the
 * AJ monogram without one), in the page's white, obsidian and crimson.
 */
function creatorHtml(card) {
  const portrait = card.visual.portrait;
  const mark = logo.replace(/#6c5ce7/g, "#d62740").replace(/rgba\(108,92,231,0\.55\)/g, "rgba(214,39,64,0.6)").replace(/rgba\(24,24,40,/g, "rgba(17,17,17,");
  const visual = portrait
    ? `<div class="frame"><img src="${dataUri(portrait)}" alt=""></div>`
    : `<div class="frame mono"><span>AJ</span></div>`;
  return `<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Comfortaa:wght@700&family=Poppins:wght@500;600&display=block" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; }
  body { width: ${width}px; height: ${height}px; overflow: hidden; position: relative; background: #fff; color: #111;
         font-family: Poppins, system-ui, sans-serif; letter-spacing: -0.015em; }
  .grid { position: absolute; inset: 0;
    background-image: linear-gradient(rgba(17,17,17,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(17,17,17,0.05) 1px, transparent 1px);
    background-size: 56px 56px;
    -webkit-mask-image: radial-gradient(60% 80% at 78% 40%, #000, transparent 75%); mask-image: radial-gradient(60% 80% at 78% 40%, #000, transparent 75%); }
  .glow { position: absolute; width: 900px; height: 900px; right: -260px; top: -260px;
    background: radial-gradient(closest-side, rgba(230,50,73,0.2), rgba(230,50,73,0.07) 46%, transparent 74%); }
  .rule { position: absolute; left: 0; top: 0; bottom: 0; width: 10px; background: linear-gradient(180deg, #e63249, #bd1732); }
  .text { position: absolute; left: 84px; top: 70px; width: 620px; height: 490px; display: flex; flex-direction: column; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .brand span { font-family: Comfortaa, sans-serif; font-weight: 700; font-size: 30px; letter-spacing: -0.04em; }
  .kicker { margin-top: 58px; display: flex; align-items: center; gap: 14px; font-size: 17px; font-weight: 600;
            letter-spacing: 0.16em; text-transform: uppercase; color: #bd1732; }
  .kicker i { width: 9px; height: 9px; border-radius: 99px; background: #e63249; box-shadow: 0 0 0 6px rgba(230,50,73,0.14); }
  h1 { margin-top: 22px; font-family: Comfortaa, sans-serif; font-weight: 700; font-size: 92px; line-height: 0.98; letter-spacing: -0.055em; white-space: nowrap; }
  .role { margin-top: 26px; font-size: 28px; font-weight: 500; color: rgba(17,17,17,0.78); }
  .role b { color: #bd1732; font-weight: 600; }
  .foot { margin-top: auto; display: flex; align-items: center; gap: 14px; font-size: 19px; font-weight: 500; color: rgba(17,17,17,0.6); }
  .foot .pill { padding: 10px 18px; border-radius: 999px; background: #d62740; color: #fff; font-weight: 600; font-size: 18px;
                box-shadow: inset 0 1px 0 rgba(255,255,255,0.45), 0 12px 26px -14px rgba(214,39,64,0.8); }
  .halo { position: absolute; left: 700px; top: 110px; width: 470px; height: 470px;
          background: radial-gradient(50% 50% at 50% 55%, rgba(230,50,73,0.28), transparent 72%); }
  .frame { position: absolute; left: 768px; top: 64px; width: 360px; height: 502px; border-radius: 36px; overflow: hidden; background: #f7f7f8;
           box-shadow: 0 0 0 1px rgba(17,17,17,0.08), 0 4px 10px rgba(36,18,26,0.08), 0 50px 90px -40px rgba(36,18,26,0.55); }
  .frame img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: 50% 34%; }
  .frame::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px rgba(255,255,255,0.35), inset 0 1px 0 rgba(255,255,255,0.55); }
  .mono { display: grid; place-items: center; background: radial-gradient(80% 70% at 80% 100%, rgba(230,50,73,0.22), transparent 70%), linear-gradient(160deg, #fff, #f7f7f8); }
  .mono span { font-family: Comfortaa, sans-serif; font-weight: 700; font-size: 170px; letter-spacing: -0.08em; color: #111; }
</style></head><body>
  <div class="grid"></div><div class="glow"></div><div class="rule"></div>
  <div class="halo"></div>
  ${visual}
  <div class="text">
    <div class="brand">${mark.replace(/56/g, "46")}<span>DoOrDie</span></div>
    <div class="kicker"><i></i>${esc(card.kicker)}</div>
    <h1>${esc(card.heading)}</h1>
    <div class="role">Software Engineer <b>&amp;</b> Creator of DoOrDie</div>
    <div class="foot"><span class="pill">Meet the creator</span><span>itsdoordie.site/creator</span></div>
  </div>
</body></html>`;
}

/**
 * A PNG of a photograph straight from the browser runs to about a megabyte,
 * and WhatsApp drops link previews whose image is much over 300 KB. Squeezed
 * to a 256-colour palette with dithering it keeps the photograph and the type
 * clean at a fraction of that. Uses sharp, which Next.js installs for its
 * image optimiser; without it the PNG is written as rendered.
 */
async function compressPng(buffer) {
  try {
    const { default: sharp } = await import("sharp");
    return await sharp(buffer).png({ palette: true, quality: 92, effort: 10, compressionLevel: 9, dither: 0.6 }).toBuffer();
  } catch (e) {
    console.warn(`  sharp unavailable (${e.message}); writing the PNG uncompressed`);
    return buffer;
  }
}

/** The brand card, unchanged from the original design. */
function brandHtml() {
  return `<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Comfortaa:wght@700&family=Poppins:wght@500;600&display=block" rel="stylesheet">
<style>${base}
  .text { position: absolute; left: 72px; top: 76px; width: 520px; }
  .brand span { font-size: 40px; }
  h1 { margin-top: 56px; font-family: Comfortaa, sans-serif; font-weight: 700; font-size: 58px; line-height: 1.08; letter-spacing: -0.045em; }
  p { margin-top: 26px; font-size: 22px; line-height: 1.5; color: rgba(24,24,40,0.72); font-weight: 500; }
  .pill { margin-top: 34px; font-size: 20px; padding: 12px 22px; }
  .shot { position: absolute; left: 640px; top: 92px; width: 760px; border-radius: 22px; overflow: hidden;
          border: 1px solid #eae7f4; box-shadow: 0 30px 60px -28px rgba(76,60,160,0.4); background: #fff; }
  .shot img { display: block; width: 100%; }
</style></head><body>
  <div class="aura"></div>
  <div class="text">
    <div class="brand">${logo.replace(/56/g, "64")}<span>DoOrDie</span></div>
    <h1>UPSC preparation tracker</h1>
    <p>Daily study log, topic-wise syllabus tracker, spaced revision and mock analytics in one private account.</p>
    <div class="pill">Free to use</div>
  </div>
  <div class="shot"><img src="${dataUri("/product/dashboard.webp")}" alt=""></div>
</body></html>`;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const render = async (html, out, type, { compress = false } = {}) => {
    await page.setContent(html, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    mkdirSync(dirname(out), { recursive: true });
    const shot = await page.screenshot(type === "png" ? { type: "png" } : { type: "jpeg", quality: 82 });
    const bytes = compress ? await compressPng(shot) : shot;
    writeFileSync(out, bytes);
    console.log(`Wrote ${out.replace(`${root}/`, "")} (${Math.round(bytes.length / 1024)} KB)`);
  };
  // Squeezed like the Creator card: rendered straight from the browser it runs
  // to about 380 KB, past what WhatsApp shows as a link preview.
  if (args.includes("--brand")) await render(brandHtml(), join(root, "public", "og", "doordie.png"), "png", { compress: true });
  for (const card of SOCIAL_CARDS) {
    if (only && !card.file.includes(only)) continue;
    const out = join(root, "public", card.file.replace(/^\//, ""));
    if ("portrait" in card.visual) await render(creatorHtml(card), out, card.file.endsWith(".png") ? "png" : "jpeg", { compress: true });
    else await render(cardHtml(card), out, "jpeg");
  }
} finally {
  await browser.close();
}
