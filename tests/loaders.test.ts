/**
 * Project FLUID: the two loaders, their markup, their CSS against the
 * Uiverse sources, the shared states built on them, and that nothing of the
 * retired loaders (ring, dots, bar, Lottie, spinning icons) is left.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

// The test runner compiles JSX with the classic runtime.
(globalThis as unknown as { React: typeof React }).React = React;

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const css = read("src/components/ui/loaders/loaders.css");
const count = (html: string, needle: string) => html.split(needle).length - 1;

/** One rule's declarations, by its exact selector (a rule of its own, not one of a selector list). */
function rule(selector: string): string {
  for (let at = css.indexOf(`${selector} {`); at >= 0; at = css.indexOf(`${selector} {`, at + 1)) {
    const before = css.slice(0, at).trimEnd();
    if (before === "" || before.endsWith("}") || before.endsWith("*/") || before.endsWith("{")) {
      return css.slice(at + selector.length + 2, css.indexOf("}", at));
    }
  }
  assert.fail(`no rule for ${selector}`);
}
/** One @keyframes block. */
function keyframes(name: string): string {
  const at = css.indexOf(`@keyframes ${name} {`);
  assert.ok(at >= 0, `no @keyframes ${name}`);
  let depth = 0;
  for (let i = css.indexOf("{", at); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(at, i + 1);
  }
  throw new Error(`unterminated @keyframes ${name}`);
}
const squash = (s: string) => s.replace(/\s+/g, " ");

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const path = `${dir}/${name}`;
    if (statSync(join(root, path)).isDirectory()) sourceFiles(path, out);
    else if (/\.(tsx?|css)$/.test(name)) out.push(path);
  }
  return out;
}

/* ── Three-Body ─────────────────────────────────────────────────── */

test("Three-Body renders exactly three particles, hidden from assistive technology", async () => {
  const { ThreeBody } = await import("../src/components/ui/loaders/three-body");
  const html = renderToStaticMarkup(React.createElement(ThreeBody));
  assert.equal(count(html, 'class="fluid-three-body__dot"'), 3);
  assert.match(html, /^<span aria-hidden="true" data-size="standard" class="fluid-three-body">/);
  assert.doesNotMatch(html, /role="status"/);
});

test("Three-Body's sizes are one animation at four sizes: 16, 24, 35 and 48px", async () => {
  const { ThreeBody } = await import("../src/components/ui/loaders/three-body");
  for (const size of ["inline", "small", "standard", "large"] as const) {
    const html = renderToStaticMarkup(React.createElement(ThreeBody, { size }));
    assert.match(html, new RegExp(`data-size="${size}"`));
    assert.equal(count(html, "fluid-three-body__dot"), 3, size);
  }
  assert.match(rule(".fluid-three-body"), /--uib-size: 35px;/);
  assert.match(rule('.fluid-three-body[data-size="inline"]'), /--uib-size: 16px;/);
  assert.match(rule('.fluid-three-body[data-size="small"]'), /--uib-size: 24px;/);
  assert.match(rule('.fluid-three-body[data-size="large"]'), /--uib-size: 48px;/);
});

test("Three-Body with a label is a status with that name; tone current takes the text colour", async () => {
  const { ThreeBody } = await import("../src/components/ui/loaders/three-body");
  const html = renderToStaticMarkup(React.createElement(ThreeBody, { label: "Loading the preview", tone: "current" }));
  assert.match(html, /^<span role="status" class="inline-flex">/);
  assert.match(html, /<span class="sr-only">Loading the preview<\/span>/);
  assert.match(html, /data-tone="current"/);
  assert.match(rule('.fluid-three-body[data-tone="current"]'), /--uib-color: currentColor;/);
});

test("Three-Body's CSS is the Uiverse source's geometry and timing, in the theme's accent", () => {
  const base = rule(".fluid-three-body");
  assert.match(base, /--uib-speed: 0\.8s;/);
  assert.match(base, /--uib-color: rgb\(var\(--accent\)\);/);
  assert.match(base, /animation: fluid-three-body-spin calc\(var\(--uib-speed\) \* 2\.5\) infinite linear;/);
  assert.match(rule(".fluid-three-body__dot"), /height: 100%;\s+width: 30%;/);
  assert.match(rule(".fluid-three-body__dot::after"), /padding-bottom: 100%;[\s\S]*border-radius: 50%;/);
  assert.match(rule(".fluid-three-body__dot:nth-child(1)"), /bottom: 5%;\s+left: 0;\s+transform: rotate\(60deg\);\s+transform-origin: 50% 85%;/);
  assert.match(rule(".fluid-three-body__dot:nth-child(2)"), /bottom: 5%;\s+right: 0;\s+transform: rotate\(-60deg\);\s+transform-origin: 50% 85%;/);
  assert.match(rule(".fluid-three-body__dot:nth-child(3)"), /bottom: -5%;\s+left: 0;\s+transform: translateX\(116\.666%\);/);
  assert.match(rule(".fluid-three-body__dot:nth-child(1)::after"), /animation: fluid-three-body-wobble1 var\(--uib-speed\) infinite ease-in-out;\s+animation-delay: calc\(var\(--uib-speed\) \* -0\.3\);/);
  assert.match(rule(".fluid-three-body__dot:nth-child(2)::after"), /animation: fluid-three-body-wobble1 var\(--uib-speed\) infinite calc\(var\(--uib-speed\) \* -0\.15\) ease-in-out;/);
  assert.match(rule(".fluid-three-body__dot:nth-child(3)::after"), /animation: fluid-three-body-wobble2 var\(--uib-speed\) infinite ease-in-out;/);
  assert.match(squash(keyframes("fluid-three-body-spin")), /0% \{ transform: rotate\(0deg\); \} 100% \{ transform: rotate\(360deg\); \}/);
  for (const [name, y] of [["fluid-three-body-wobble1", "-66%"], ["fluid-three-body-wobble2", "66%"]]) {
    const k = squash(keyframes(name));
    assert.match(k, /0%, 100% \{ transform: translateY\(0%\) scale\(1\); opacity: 1; \}/, name);
    assert.ok(k.includes(`50% { transform: translateY(${y}) scale(0.65); opacity: 0.8; }`), name);
  }
});

/* ── Liquid Ripple ──────────────────────────────────────────────── */

test("Liquid Ripple renders five glass layers with the DoOrDie emblem in the innermost", async () => {
  const { LiquidRipple } = await import("../src/components/ui/loaders/liquid-ripple");
  const { BRAND_MARK } = await import("../src/lib/brand/assets");
  const html = renderToStaticMarkup(React.createElement(LiquidRipple));
  assert.match(html, /^<div aria-hidden="true" class="fluid-ripple">/);
  assert.equal(count(html, 'class="fluid-ripple__box"'), 5);
  const inner = html.slice(html.indexOf('class="fluid-ripple__box"'), html.indexOf('class="fluid-ripple__box"', html.indexOf("fluid-ripple__logo")));
  assert.match(inner, /class="fluid-ripple__logo"/);
  // The emblem from components/brand, as supplied: one image, never a recoloured copy, and its orb's light.
  assert.equal(count(inner, "<img"), 1, "the emblem, once");
  assert.ok(inner.includes(`srcSet="${BRAND_MARK.srcSet}"`), "from the brand's own sized images");
  assert.equal(count(inner, "<svg"), 0, "no drawn mark");
  assert.equal(count(inner, 'class="fluid-ripple__light"'), 1, "the orb's light");
  assert.ok(inner.includes(`--brand-orb-x:${BRAND_MARK.orb.x}%`) && inner.includes(`--brand-orb-y:${BRAND_MARK.orb.y}%`), "centred on the orb");
});

test("Liquid Ripple's CSS keeps the source's proportions, 2s cycle, 0.2s stagger and 1.3 peak", () => {
  assert.match(rule(".fluid-ripple"), /--fluid-ripple-duration: 2s;/);
  assert.match(rule(".fluid-ripple"), /height: var\(--fluid-ripple-size, 250px\);\s+aspect-ratio: 1;/);
  assert.match(rule(".fluid-ripple__box"), /border-radius: 50%;[\s\S]*border-top: 1px solid[\s\S]*animation: fluid-ripple-swell var\(--fluid-ripple-duration\) infinite ease-in-out;/);
  const layers = [
    ["40%", "99", null],
    ["30%", "98", "0.2s"],
    ["20%", "97", "0.4s"],
    ["10%", "96", "0.6s"],
    ["0%", "95", "0.8s"],
  ] as const;
  layers.forEach(([inset, z, delay], i) => {
    const r = rule(`.fluid-ripple__box:nth-child(${i + 1})`);
    assert.match(r, new RegExp(`inset: ${inset};\\s+z-index: ${z};`), `layer ${i + 1}`);
    if (delay) assert.match(r, new RegExp(`animation-delay: ${delay.replace(".", "\\.")};`), `layer ${i + 1}`);
  });
  assert.match(squash(keyframes("fluid-ripple-swell")), /0% \{ transform: scale\(1\); \} 50% \{ transform: scale\(1\.3\); \} 100% \{ transform: scale\(1\); \}/);
  // The source's two shadows, drawn once and cross-faded in step with the swell.
  assert.match(rule(".fluid-ripple__box::before"), /box-shadow: var\(--fluid-ripple-shadow\) 0px 10px 10px;/);
  assert.match(rule(".fluid-ripple__box::after"), /box-shadow: var\(--fluid-ripple-shadow\) 0px 30px 20px;/);
  assert.match(squash(keyframes("fluid-ripple-shade-rest")), /0%, 100% \{ opacity: 1; \} 50% \{ opacity: 0; \}/);
  assert.match(squash(keyframes("fluid-ripple-shade-lift")), /0%, 100% \{ opacity: 0; \} 50% \{ opacity: 1; \}/);
  // Nothing in the ripple's animations repaints: transform and opacity only.
  for (const name of ["fluid-ripple-swell", "fluid-ripple-shade-rest", "fluid-ripple-shade-lift", "fluid-ripple-glow", "fluid-three-body-spin", "fluid-three-body-wobble1", "fluid-three-body-wobble2"]) {
    const props = [...keyframes(name).matchAll(/([a-z-]+):/g)].map((m) => m[1]);
    assert.deepEqual([...new Set(props)].filter((p) => p !== "transform" && p !== "opacity"), [], name);
  }
});

test("each theme tints the ripple from its own tokens, with no palette of its own", () => {
  for (const surface of ["lavender", "white", "black", "crimson"]) {
    const r = rule(`[data-surface="${surface}"] .fluid-ripple`);
    assert.match(r, /--fluid-ripple-glass-low:/, surface);
    assert.match(r, /--fluid-ripple-rim:/, surface);
    assert.match(r, /--fluid-ripple-shadow:/, surface);
  }
  // The emblem keeps its own colours in every theme: nothing in the loader recolours it.
  assert.doesNotMatch(css, /fluid-ripple__logo[^{]*(svg|img)[^{]*\{[^}]*(stroke|fill|filter|hue-rotate)/);
  assert.match(rule(".fluid-ripple__light"), /animation: fluid-ripple-glow var\(--fluid-ripple-duration\) infinite ease-in-out;/);
});

test("reduce motion stills both loaders; reduce transparency and lite graphics drop the blur", () => {
  const motion = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  // `:nth-child(n)` so it outranks each particle's own animation rule.
  for (const selector of [".fluid-three-body,", ".fluid-three-body__dot:nth-child(n)::after,", ".fluid-ripple__box,", ".fluid-ripple__box::before,", ".fluid-ripple__box::after,", ".fluid-ripple__light {"]) {
    assert.ok(motion.includes(selector), selector);
  }
  assert.match(motion, /animation: none;/);
  assert.match(rule('[data-transparency="reduced"] .fluid-ripple'), /--fluid-ripple-blur: none;/);
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\) \{\s+\[data-surface\] \.fluid-ripple \{\s+--fluid-ripple-blur: none;/);
  assert.match(rule('[data-graphics="lite"] .fluid-ripple'), /--fluid-ripple-blur: none;/);
  assert.match(read("src/app/layout.tsx"), /if \(!roomy\) d\.setAttribute\('data-graphics', 'lite'\);/);
});

test("the loaders' styles are scoped, attributed, in the first paint, and promote nothing for good", () => {
  assert.ok(css.startsWith("/*\nFrom Uiverse.io by Smit-Prajapati - https://uiverse.io/Smit-Prajapati/tricky-turtle-16\nMIT License, Copyright (c) Smit-Prajapati (Smit Prajapati)\n*/"));
  assert.ok(css.includes("/*\nFrom Uiverse.io by dovatgabriel - https://uiverse.io/dovatgabriel/tidy-walrus-92\nMIT License, Copyright (c) dovatgabriel (Gabriel)\n*/"));
  const notices = read("THIRD_PARTY_NOTICES.md");
  assert.ok(notices.includes("Copyright (c) Smit-Prajapati (Smit Prajapati)") && notices.includes("Copyright (c) dovatgabriel (Gabriel)"));
  assert.equal(count(notices, "THE SOFTWARE IS PROVIDED \"AS IS\""), 2);
  // The sources' generic names never reach the global scope.
  assert.doesNotMatch(css, /(^|[\s,}])\.(loader|box|logo|three-body)\b/m);
  for (const m of css.matchAll(/@keyframes ([\w-]+)/g)) assert.ok(m[1].startsWith("fluid-"), m[1]);
  assert.doesNotMatch(css, /will-change/);
  assert.match(read("src/app/layout.tsx"), /import "@\/components\/ui\/loaders\/loaders\.css";/);
});

/* ── The shared states ─────────────────────────────────────────── */

test("LoadingState is one polite status, held back 120ms for pages and sections", async () => {
  const { LoadingState } = await import("../src/components/ui/loaders/loading-state");
  const page = renderToStaticMarkup(React.createElement(LoadingState, { scope: "page", srLabel: "Loading page", late: "Still loading the page…" }));
  assert.equal(count(page, 'role="status"'), 1);
  assert.match(page, /data-scope="page" data-delay=""/);
  assert.match(page, /<span class="sr-only">Loading page<\/span>/);
  assert.match(page, /class="fluid-wait__late[^"]*">Still loading the page…<\/p>/);
  assert.equal(count(page, "fluid-three-body__dot"), 3);
  const inline = renderToStaticMarkup(React.createElement(LoadingState, { scope: "inline", label: "Loading…" }));
  assert.doesNotMatch(inline, /data-delay/);
  assert.match(inline, /data-size="inline"/);
  assert.match(inline, /<span>Loading…<\/span>/);
  assert.match(rule(".fluid-wait[data-delay]"), /animation: fluid-appear 0\.16s ease-out 0\.12s both;/);
  // A hand-over starts the fade finished; never `animation: none`, which would
  // restart it (a blink) when the change ends with the stand-in still up.
  const handOver = rule("html[data-route-pending] .fluid-wait[data-delay]");
  assert.match(handOver, /animation-delay: -0\.16s;/);
  assert.doesNotMatch(handOver, /animation:/);
});

test("the start-up screen: ripple, DoOrDie, MAKE EVERY DAY COUNT, and its message as the status", async () => {
  const { BootScreen } = await import("../src/components/account/boot-screen");
  const html = renderToStaticMarkup(React.createElement(BootScreen, { label: "Loading your chronicle…" }));
  assert.equal(count(html, 'class="fluid-ripple__box"'), 5);
  assert.match(html, />DoOrDie<\/p>/);
  assert.match(html, /uppercase[^"]*">Make every day count<\/p>/);
  assert.match(html, /<p role="status"[^>]*>Loading your chronicle…<\/p>/);
  assert.equal(count(html, 'role="status"'), 1);
  const bare = renderToStaticMarkup(React.createElement(BootScreen));
  assert.match(bare, /<span class="sr-only">Loading DoOrDie<\/span>/);
  assert.match(renderToStaticMarkup(React.createElement(BootScreen, { delay: true })), /class="fluid-boot" data-delay=""/);
  // The screen's own 200ms hold must not be put on the page's start-up clock
  // (only the ripple is), or every hold after a tab's first is skipped.
  assert.doesNotMatch(read("src/components/account/boot-screen.tsx"), /useContinuousTimeline/);
});

test("a busy Button is disabled, marked busy, and shows Three-Body in its own colours", async () => {
  const { Button } = await import("../src/components/ui/button");
  const html = renderToStaticMarkup(React.createElement(Button, { busy: true }, "Saving…"));
  assert.match(html, /disabled=""/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /fluid-busy/);
  assert.match(html, /data-tone="current"/);
  const ghost = renderToStaticMarkup(React.createElement(Button, { busy: true, variant: "ghost" }, "Loading…"));
  assert.doesNotMatch(ghost, /data-tone/);
  const idle = renderToStaticMarkup(React.createElement(Button, null, "Save"));
  assert.doesNotMatch(idle, /fluid-three-body|aria-busy|disabled=""/);
});

/* ── Nothing of the old loaders is left ─────────────────────────── */

// Match the retired component's identifier, not unrelated helpers such as
// Echo's consonantSkeleton(). Also catch JSX usage and whitespace before calls.
const retiredSkeleton = /\bSkeleton\s*\(|<\s*Skeleton\b/;

test("the retired Skeleton guard distinguishes UI loaders from language helpers", () => {
  for (const source of ["Skeleton(", "Skeleton (", "<Skeleton />", "<Skeleton className=\"x\" />"]) {
    assert.match(source, retiredSkeleton);
  }
  for (const source of ["consonantSkeleton(word)", "function consonantSkeleton(word: string) {}", "OtherSkeleton()"]) {
    assert.doesNotMatch(source, retiredSkeleton);
  }
});

test("no retired loader survives: ring, dots, bar, Lottie, spinning icons, pulses", () => {
  const files = sourceFiles("src");
  for (const file of files) {
    const text = read(file);
    assert.doesNotMatch(text, retiredSkeleton, `${file} still has the retired Skeleton loader`);
    for (const banned of ["Loader2", "LoaderCircle", "animate-spin", "animate-pulse", "boot-ring", "loading-dots", "route-progress", "BootRing", ".lottie"]) {
      assert.ok(!text.includes(banned), `${file} still has ${banned}`);
    }
  }
  assert.ok(!existsSync(join(root, "public/loading (1).lottie")) && !existsSync(join(root, "public/loading (2).lottie")));
  const pkg = JSON.parse(read("package.json"));
  const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  for (const lib of deps) assert.doesNotMatch(lib, /lottie|^three$|@react-three|pixi|gsap|anime/, lib);
});

test("the page-change lifecycle keeps its safeguards and draws through RoutePending only", () => {
  const src = read("src/components/layout/route-transition.tsx");
  for (const kept of ["export function beginRouteTransition", "export function RouteProgressHold", "const SHOW_AFTER_MS = 120;", "IDLE_GIVE_UP_MS", "HOLD_LIMIT_MS", "UNLOAD_LIMIT_MS", "LIMIT_MS = 90_000", "beforeunload", "pageshow", "popstate", "_rsc=", 'document.addEventListener("click", onClick, true)']) {
    assert.ok(src.includes(kept), kept);
  }
  assert.match(src, /export function RoutePending/);
  assert.match(src, /\/\/ It shows nothing itself: `RoutePending` does, in the top bar\.\n  return null;/);
  assert.match(read("src/components/layout/topbar.tsx"), /<RoutePending \/>/);
  assert.match(read("src/components/admin/admin-shell.tsx"), /<RouteTransition \/>[\s\S]*<RoutePending \/>/);
  // Stand-ins hold the change, so the top bar's loader gives way to theirs.
  assert.match(read("src/components/ui/loading.tsx"), /<RouteProgressHold \/>[\s\S]*<RouteProgressHold \/>/);
  assert.match(read("src/app/(product)/(admin)/admin/loading.tsx"), /<RouteProgressHold \/>/);
  assert.doesNotMatch(read("src/components/ui/loading.tsx"), /hidden[^"]*lg:grid/);
});
