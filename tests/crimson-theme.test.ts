import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss, { type Rule } from "postcss";

/* Crimson Liquid Glass, read from the stylesheets themselves: that it sets
   every token the other themes set, that its text clears WCAG AA by the
   numbers, that nothing it draws reaches another theme, and that the dock
   keeps the look it had under the previous default. */

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const globals = postcss.parse(read("src/app/globals.css"));
const crimsonCss = postcss.parse(read("src/app/crimson-liquid-glass.css"));

/** Custom properties declared by top-level rules (outside any at-rule) with exactly this selector. */
function tokens(sheet: postcss.Root, selector: string): Map<string, string> {
  const out = new Map<string, string>();
  sheet.each((node) => {
    if (node.type !== "rule") return;
    if (!node.selectors.map((s) => s.trim()).includes(selector)) return;
    node.walkDecls(/^--/, (d) => void out.set(d.prop, d.value.replace(/\s+/g, " ").trim()));
  });
  return out;
}

// The other themes' values are in globals.css; Crimson Liquid Glass keeps its
// own in its stylesheet, which loads after it.
const crimson = tokens(crimsonCss, '[data-surface="crimson"]');
const lavender = tokens(globals, '[data-surface="lavender"]');

const rgb = (name: string): [number, number, number] => {
  const v = crimson.get(name);
  assert.ok(v, `${name} is set`);
  const parts = v.split(/\s+/).map(Number);
  assert.equal(parts.length, 3, `${name} is an "r g b" triplet: ${v}`);
  return parts as [number, number, number];
};
const lin = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: number[]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const over = (fg: number[], alpha: number, bg: number[]) => fg.map((c, i) => Math.round(c * alpha + bg[i] * (1 - alpha)));
const hue = ([r, g, b]: number[]) => {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min || 1;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
const WHITE = [255, 255, 255];
const WASH = [255, 240, 242];

/**
 * The backdrop as the browser composites it: radial glows (listed first is
 * on top), each fading linearly to transparent, over a vertical base
 * gradient. Sampled on a grid over the viewport, it gives the canvas's
 * deepest point, where text straight on it is hardest to read.
 */
function deepestCanvas(css: string): number[] {
  const glows = [...css.matchAll(/radial-gradient\(\s*([\d.]+)% ([\d.]+)% at ([\d.-]+)% ([\d.-]+)%,\s*rgb\(([\d.]+) ([\d.]+) ([\d.]+) \/ ([\d.]+)\),\s*transparent ([\d.]+)%\)/g)].map((m) => ({
    rx: +m[1] / 100, ry: +m[2] / 100, cx: +m[3] / 100, cy: +m[4] / 100, rgb: [+m[5], +m[6], +m[7]], a: +m[8], stop: +m[9] / 100,
  }));
  const base = /linear-gradient\(180deg,\s*((?:rgb\([^)]+\)\s*[\d.]+%,?\s*)+)\)/.exec(css);
  assert.ok(glows.length >= 3 && base, "the backdrop is glows over a base gradient");
  const stops = [...base![1].matchAll(/rgb\(([\d.]+) ([\d.]+) ([\d.]+)\)\s*([\d.]+)%/g)].map((m) => ({ rgb: [+m[1], +m[2], +m[3]], at: +m[4] / 100 }));
  const mix = (fg: number[], a: number, bg: number[]) => fg.map((c, i) => c * a + bg[i] * (1 - a));
  let deepest = WHITE;
  for (let i = 0; i <= 80; i++)
    for (let j = 0; j <= 80; j++) {
      const [x, y] = [i / 80, j / 80];
      let c = stops[0].rgb;
      for (let k = 1; k < stops.length; k++) {
        if (y <= stops[k].at) {
          const t = (y - stops[k - 1].at) / (stops[k].at - stops[k - 1].at);
          c = stops[k - 1].rgb.map((v, n) => v + (stops[k].rgb[n] - v) * t);
          break;
        }
        c = stops[k].rgb;
      }
      for (const g of [...glows].reverse()) {
        const d = Math.hypot((x - g.cx) / g.rx, (y - g.cy) / g.ry);
        c = mix(g.rgb, g.a * Math.max(0, 1 - d / g.stop), c);
      }
      if (luminance(c) < luminance(deepest)) deepest = c;
    }
  return deepest.map(Math.round);
}
/** Warm: red leads, as every surface of this theme should. A neutral grey has r = g = b. */
const warm = ([r, g, b]: number[]) => r >= g && r >= b && r - Math.min(g, b) >= 3;

test("Crimson Liquid Glass sets every token the other themes set, and globals.css has none of it", () => {
  assert.ok(lavender.size > 60, "Lavender's tokens were read");
  assert.equal(tokens(globals, '[data-surface="crimson"]').size, 0, "the other themes' stylesheet stays as it was");
  // It loads after globals.css, so its values follow the general rules they replace.
  const layout = read("src/app/layout.tsx");
  assert.ok(layout.indexOf('import "./globals.css"') < layout.indexOf('import "./crimson-liquid-glass.css"'), "it loads after globals.css");
  const missing = [...lavender.keys()].filter((k) => !crimson.has(k));
  assert.deepEqual(missing, [], `tokens Crimson Liquid Glass leaves to another theme: ${missing.join(", ")}`);
  assert.deepEqual(rgb("--card"), [255, 255, 255], "panes are clear white");
  assert.deepEqual(rgb("--glass-tint"), [255, 255, 255], "and so is every glass");
  assert.deepEqual(rgb("--paper"), [17, 17, 17], "Obsidian");
  assert.deepEqual(rgb("--accent-ink"), [189, 23, 50], "Deep Crimson");
  assert.deepEqual(rgb("--accent-2"), [255, 102, 125], "Crimson Highlight");
  assert.deepEqual(rgb("--bloom-1"), [230, 50, 73], "Signature Crimson leads the charts");
  assert.equal(crimson.get("--nav-active"), "rgb(255 240 242)", "Crimson Wash marks the current page");
});

test("nothing is grey: the canvas, its glows, tiles, edges and shadows all carry the crimson", () => {
  // The canvas is a blush white lit by rose, peach and pink, as Lavender's is lit by violet.
  for (const name of ["--ink", "--card-2", "--glass-inner-tint", "--line", "--shadow", "--scrim", "--aura-1", "--aura-2"]) {
    assert.ok(warm(rgb(name)), `${name} is ${crimson.get(name)}, a neutral`);
  }
  const backdrop = crimson.get("--backdrop")!;
  const colours = [...backdrop.matchAll(/rgb\(([\d.]+) ([\d.]+) ([\d.]+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
  assert.ok(colours.length >= 8, "glows over a base gradient");
  for (const c of colours) {
    assert.ok(warm(c), `rgb(${c.join(" ")}) in the backdrop is a neutral`);
    const h = hue(c);
    assert.ok(h >= 320 || h <= 30, `rgb(${c.join(" ")}) in the backdrop is outside the rose, peach and pink family`);
  }
  // Light, not a pink page: the base is near white, and even the deepest glow stays light.
  assert.ok(luminance(rgb("--ink")) >= 0.9, "the canvas is a blush white");
  assert.ok(luminance(deepestCanvas(backdrop)) >= 0.7, `the deepest glow is ${deepestCanvas(backdrop)}`);
  // The greys of the first version are gone from every value.
  const text = read("src/app/crimson-liquid-glass.css").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const grey of ["243 243 244", "229 229 231", "250 250 250"]) assert.ok(!text.includes(grey), `${grey} is still used`);
});

test("its text clears WCAG AA (4.5:1) on every surface it's drawn on, the deepest glow included", () => {
  const paper = rgb("--paper");
  const canvas = deepestCanvas(crimson.get("--backdrop")!);
  const pane = over(WHITE, Number(crimson.get("--glass-panel-a")), canvas);
  const tile = over(rgb("--glass-inner-tint"), Number(crimson.get("--glass-inner-a")), pane);
  const quiet = Number(crimson.get("--quiet"));
  const quietCanvas = Number(crimson.get("--quiet-canvas"));
  const accentInk = rgb("--accent-ink");
  const grounds: Record<string, number[]> = { "a pane": pane, "a tile": tile, "Crimson Wash": WASH, "the canvas at its deepest glow": canvas };
  for (const [name, ground] of Object.entries(grounds)) {
    assert.ok(contrast(paper, ground) >= 7, `text on ${name}: ${contrast(paper, ground).toFixed(2)}`);
    assert.ok(contrast(accentInk, ground) >= 4.5, `accent text on ${name}: ${contrast(accentInk, ground).toFixed(2)}`);
    const q = name.startsWith("the canvas") ? quietCanvas : quiet;
    assert.ok(contrast(over(paper, q, ground), ground) >= 4.5, `quiet text on ${name}: ${contrast(over(paper, q, ground), ground).toFixed(2)}`);
  }
  assert.ok(quietCanvas >= 0.65, "the stage's floor never lowers a /65 step");
  // White labels sit on the crimson fill, never on Signature Crimson itself.
  const fill = rgb("--accent");
  assert.ok(contrast(WHITE, fill) >= 4.5, `white on the crimson fill: ${contrast(WHITE, fill).toFixed(2)}`);
  assert.ok(contrast(WHITE, rgb("--bloom-1")) < 4.5, "Signature Crimson is too light for a label (so it isn't the fill)");
  // The selected chip: Deep Crimson on the accent's own tint.
  assert.ok(contrast(accentInk, over(fill, 0.15, WHITE)) >= 4.5, "accent text on the accent's own tint");
  // Status colours, on a pane, on a tile and on their own tint.
  for (const name of ["--positive", "--warning", "--danger", "--info"]) {
    const c = rgb(name);
    for (const [where, ground] of [["a pane", pane], ["a tile", tile], ["its own tint", over(c, 0.15, WHITE)]] as const) {
      assert.ok(contrast(c, ground) >= 4.5, `${name} on ${where}: ${contrast(c, ground).toFixed(2)}`);
    }
  }
});

test("its status colours stay apart from the crimson, and from each other", () => {
  const accent = rgb("--accent");
  const danger = rgb("--danger");
  const warning = rgb("--warning");
  const apart = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  assert.ok(apart(hue(danger), hue(accent)) >= 10, "danger is a brick red, not the crimson");
  assert.ok(luminance(accent) / luminance(danger) >= 1.3, "and darker than it");
  assert.ok(apart(hue(warning), hue(danger)) >= 15, "warning reads as amber, not danger");
  for (const name of ["--positive", "--info"]) assert.ok(apart(hue(rgb(name)), hue(accent)) >= 90, `${name} is far from the crimson`);
});

test("its chart colours can be told apart by lightness as well as hue", () => {
  const series = [1, 2, 3, 4, 5, 6].map((i) => luminance(rgb(`--bloom-${i}`)));
  // The series most charts use (one to three) are far apart in lightness.
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
    const [hi, lo] = [series[i], series[j]].sort((a, b) => b - a);
    assert.ok((hi + 0.05) / (lo + 0.05) >= 1.4, `bloom-${i + 1} and bloom-${j + 1}`);
  }
  // No two are the same colour, and neighbours (round a donut, too) differ in
  // hue or clearly in lightness.
  const seen = new Set([1, 2, 3, 4, 5, 6].map((i) => crimson.get(`--bloom-${i}`)));
  assert.equal(seen.size, 6);
  const apart = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  for (let i = 0; i < 6; i++) {
    const [a, b] = [rgb(`--bloom-${i + 1}`), rgb(`--bloom-${((i + 1) % 6) + 1}`)];
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    assert.ok(apart(hue(a), hue(b)) >= 25 || (hi + 0.05) / (lo + 0.05) >= 1.4, `bloom-${i + 1} and its neighbour`);
  }
});

test("everything in crimson-liquid-glass.css starts at a crimson surface, so no other theme sees it", () => {
  // Either straight at the surface, or through `:where()` to keep a rule at the weight of one utility.
  const scoped = /^(:where\()?(html)?(\[[^\]]+\])*\[data-surface="crimson"\]/;
  const strays: string[] = [];
  crimsonCss.walkRules((rule: Rule) => {
    const parent = rule.parent;
    if (parent?.type === "atrule" && /keyframes$/.test((parent as postcss.AtRule).name)) return;
    for (const s of rule.selectors) if (!scoped.test(s.trim())) strays.push(s.trim());
  });
  assert.deepEqual(strays, []);
  crimsonCss.walkAtRules(/keyframes$/, (at) => assert.match(at.params, /^clg-/, "its animations are its own"));
});

test("under Crimson Liquid Glass the dock reads Lavender's values, and nothing else names it", () => {
  const resets = crimsonCss.nodes.filter(
    (n): n is Rule => n.type === "rule" && n.selectors.some((s) => s.includes("data-quick-actions")),
  );
  assert.equal(resets.length, 1, "one rule, the reset");
  const [reset] = resets;
  assert.deepEqual(reset.selectors, ['[data-surface="crimson"] [data-quick-actions]']);
  const declared = new Map<string, string>();
  reset.walkDecls((d) => void declared.set(d.prop, d.value));
  // Every token the dock and the wheel read, directly or through the base rules.
  for (const token of ["--paper", "--line", "--scrim", "--accent", "--selection"]) {
    assert.equal(declared.get(token), lavender.get(token), `${token} is Lavender's`);
  }
  assert.equal(declared.get("color"), "rgb(var(--paper))", "the inherited text colour too");
  assert.equal(declared.size, 6, "and nothing else");
  // No other rule reaches into the dock or its wheel.
  const text = read("src/app/crimson-liquid-glass.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(text.match(/data-quick-actions/g)?.length, 1);
  assert.doesNotMatch(text, /\.dock\b|\.wheel\b|bottom-nav|radial-action/);
});

test("the offline page opens in the account's Crimson Liquid Glass, and the default stays Lavender's", () => {
  const offline = read("public/offline.html");
  // The default, before anything is read, is Lavender's.
  assert.match(offline, /<html lang="en" data-surface="lavender">/);
  assert.match(offline, /<meta name="theme-color" content="#f7f6fc" \/>/);
  const manifest = JSON.parse(read("public/manifest.webmanifest")) as Record<string, string>;
  assert.equal(manifest.theme_color, "#f7f6fc");
  assert.equal(manifest.background_color, "#f7f6fc");
  assert.match(read("src/app/layout.tsx"), /themeColor: "#f7f6fc"/);
  // An account in Crimson Liquid Glass gets its canvas and its browser chrome.
  assert.match(offline, /\[data-surface="crimson"\] \{\s*--ink: 255 247 248;/);
  assert.match(offline, /mode === "crimson-liquid-glass"\) \{\s*document\.documentElement\.setAttribute\("data-surface", "crimson"\);\s*meta\.setAttribute\("content", "#fff7f8"\);/);
  // ThemeColorSync reads --ink, so the app's browser chrome follows the same way.
  assert.deepEqual(rgb("--ink"), [0xff, 0xf7, 0xf8]);
  assert.match(read("public/sw.js"), /const CACHE_VERSION = "v18";/, "the offline page's cache is renewed");
});
