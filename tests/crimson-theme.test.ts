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

test("Crimson Liquid Glass sets every token the other themes set, and globals.css has none of it", () => {
  assert.ok(lavender.size > 60, "Lavender's tokens were read");
  assert.equal(tokens(globals, '[data-surface="crimson"]').size, 0, "the other themes' stylesheet stays as it was");
  // It loads after globals.css, so its values follow the general rules they replace.
  const layout = read("src/app/layout.tsx");
  assert.ok(layout.indexOf('import "./globals.css"') < layout.indexOf('import "./crimson-liquid-glass.css"'), "it loads after globals.css");
  const missing = [...lavender.keys()].filter((k) => !crimson.has(k));
  assert.deepEqual(missing, [], `tokens Crimson Liquid Glass leaves to another theme: ${missing.join(", ")}`);
  assert.equal(crimson.get("--backdrop"), "none", "the canvas is plain");
  assert.deepEqual(rgb("--ink"), [255, 255, 255], "Pure Porcelain");
  assert.deepEqual(rgb("--paper"), [17, 17, 17], "Obsidian");
  assert.deepEqual(rgb("--line"), [229, 229, 231], "Silver Mist");
  assert.deepEqual(rgb("--card-2"), [243, 243, 244], "Soft Frost");
  assert.deepEqual(rgb("--accent-ink"), [189, 23, 50], "Deep Crimson");
  assert.deepEqual(rgb("--accent-2"), [255, 102, 125], "Crimson Highlight");
  assert.deepEqual(rgb("--bloom-1"), [230, 50, 73], "Signature Crimson leads the charts");
  assert.equal(crimson.get("--nav-active"), "rgb(255 240 242)", "Crimson Wash marks the current page");
});

test("its text clears WCAG AA (4.5:1) on every surface it's drawn on", () => {
  const ink = rgb("--ink");
  const frost = rgb("--card-2");
  const paper = rgb("--paper");
  const grounds: Record<string, number[]> = { canvas: ink, "Soft Frost": frost, "Crimson Wash": WASH };
  const quiet = Number(crimson.get("--quiet"));
  const quietCanvas = Number(crimson.get("--quiet-canvas"));
  for (const [name, ground] of Object.entries(grounds)) {
    assert.ok(contrast(paper, ground) >= 15, `text on ${name}`);
    assert.ok(contrast(rgb("--accent-ink"), ground) >= 4.5, `accent text on ${name}: ${contrast(rgb("--accent-ink"), ground).toFixed(2)}`);
    assert.ok(contrast(over(paper, quiet, ground), ground) >= 4.5, `quiet text on ${name}`);
  }
  assert.ok(contrast(over(paper, quietCanvas, ink), ink) >= 4.5, "quiet text on the stage");
  assert.ok(quietCanvas >= 0.65, "the stage's floor never lowers a /65 step");
  // White labels sit on the crimson fill, never on Signature Crimson itself.
  const fill = rgb("--accent");
  assert.ok(contrast(WHITE, fill) >= 4.5, `white on the crimson fill: ${contrast(WHITE, fill).toFixed(2)}`);
  assert.ok(contrast(WHITE, rgb("--bloom-1")) < 4.5, "Signature Crimson is too light for a label (so it isn't the fill)");
  // The selected chip: Deep Crimson on Crimson Wash.
  assert.ok(contrast(rgb("--accent-ink"), over(fill, 0.15, WHITE)) >= 4.5, "accent text on the accent's own tint");
  // Status colours, on a pane, on a tile and on their own tint.
  for (const name of ["--positive", "--warning", "--danger", "--info"]) {
    const c = rgb(name);
    for (const [where, ground] of [["canvas", ink], ["Soft Frost", frost], ["its own tint", over(c, 0.15, WHITE)]] as const) {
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
  // No two are the same colour.
  const seen = new Set([1, 2, 3, 4, 5, 6].map((i) => crimson.get(`--bloom-${i}`)));
  assert.equal(seen.size, 6);
});

test("everything in crimson-liquid-glass.css starts at a crimson surface, so no other theme sees it", () => {
  const scoped = /^(html)?(\[[^\]]+\])*\[data-surface="crimson"\]/;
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

test("the offline page, the manifest and the browser chrome start in the default's white", () => {
  const offline = read("public/offline.html");
  assert.match(offline, /<html lang="en" data-surface="crimson">/);
  assert.match(offline, /<meta name="theme-color" content="#ffffff" \/>/);
  assert.match(offline, /\[data-surface="crimson"\] \{/);
  assert.match(offline, /: "crimson-liquid-glass";/);
  const manifest = JSON.parse(read("public/manifest.webmanifest")) as Record<string, string>;
  assert.equal(manifest.theme_color, "#ffffff");
  assert.equal(manifest.background_color, "#ffffff");
  assert.match(read("public/sw.js"), /const CACHE_VERSION = "v18";/, "the offline page's cache is renewed");
});
