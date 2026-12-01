#!/usr/bin/env node
/*
 * Design tokens for the native app, generated from the web's CSS.
 *
 * The web's CSS is the source of truth for every colour, glass value and
 * shadow. React Native can't read CSS, so this script does what a browser
 * does for the three native themes (Light, Dark, Lavender): it finds every
 * custom property that applies to <html> under each condition (phone or
 * tablet width, reduced transparency, no blur), follows the cascade, and
 * resolves var(), calc() and color-mix() to plain values.
 *
 * It also records a hash of each source file. tests/design-tokens.test.ts
 * runs this extraction again and fails when the committed file is out of
 * date, so a change to the web's look reaches the native app on purpose:
 *
 *   npm run design:tokens        regenerate src/lib/design/tokens.generated.ts
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import { resolveCssValue } from "../../src/lib/design/css-values.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export const SOURCES = {
  globals: "src/app/globals.css",
  dock: "src/components/layout/bottom-nav.module.css",
  captureTrigger: "src/components/capture/capture-trigger.module.css",
  editOutline: "src/components/ui/entry-edit-outline.module.css",
  feeling: "src/components/journal/feeling-sliders.module.css",
  tailwind: "tailwind.config.ts",
  layout: "src/app/layout.tsx",
};

/** The native themes and the `data-surface` each one paints. */
export const NATIVE_THEMES = { light: "white", dark: "black", lavender: "lavender" };

/** The conditions the native app renders under. */
export const CONDITIONS = {
  phone: { width: 390, reduced: false, noBlur: false },
  phoneReduced: { width: 390, reduced: true, noBlur: false },
  /** No backdrop blur available (Android before 12): the web's own fallback. */
  phoneNoBlur: { width: 390, reduced: false, noBlur: true },
  /** A tablet in portrait: the web's 640–1023px layout. */
  tablet: { width: 820, reduced: false, noBlur: false },
  tabletReduced: { width: 820, reduced: true, noBlur: false },
  /** A tablet in landscape: the web's desktop layout, from 1024px. */
  wide: { width: 1180, reduced: false, noBlur: false },
  wideReduced: { width: 1180, reduced: true, noBlur: false },
};

const read = (path) => readFileSync(join(root, path), "utf8");

/* ── Matching <html> ─────────────────────────────────────────────── */

/**
 * The specificity (attributes and pseudo-classes 10, types 1) of a
 * selector that matches <html> in `state`, or null when it doesn't match
 * <html> at all (descendants, classes, other attributes).
 */
function htmlSpecificity(selector, state) {
  let rest = selector.trim();
  if (!rest || /[\s>+~]/.test(rest)) return null;
  let spec = 0;
  if (rest.startsWith("html")) {
    spec += 1;
    rest = rest.slice(4);
  }
  let parts = spec;
  while (rest.length) {
    if (rest.startsWith(":root")) {
      spec += 10;
      rest = rest.slice(5);
    } else if (rest.startsWith("[")) {
      const end = rest.indexOf("]");
      if (end < 0) return null;
      const attr = rest.slice(1, end);
      rest = rest.slice(end + 1);
      spec += 10;
      const m = attr.match(/^([a-z-]+)(?:="?([^"]*)"?)?$/);
      if (!m) return null;
      const [, name, value] = m;
      const ok =
        name === "data-surface" ? value === undefined || value === state.surface
        : name === "data-transparency" ? value === "reduced" && state.reduced
        : name === "data-theme-mode" ? value === state.themeId
        : name === "data-quick-actions-dock" ? true
        : false;
      if (!ok) return null;
    } else {
      return null;
    }
    parts += 1;
  }
  return parts > 0 ? spec : null;
}

function mediaMatches(params, state) {
  return params.split(",").some((query) => {
    let q = query.trim();
    let negate = false;
    if (q.startsWith("not ")) {
      negate = true;
      q = q.slice(4);
    }
    const ok = q.split(/\s+and\s+/).every((feature) => {
      const f = feature.trim().replace(/^only\s+/, "");
      if (f === "screen" || f === "all") return true;
      if (f === "print") return false;
      const m = f.match(/^\(\s*([a-z-]+)\s*:\s*([^)]+?)\s*\)$/);
      if (!m) return false;
      const [, name, value] = m;
      const px = parseFloat(value);
      switch (name) {
        case "max-width": return state.width <= px;
        case "min-width": return state.width >= px;
        case "prefers-reduced-transparency": return value === "reduce" ? state.reduced : !state.reduced;
        case "prefers-reduced-motion": return value === "no-preference";
        case "prefers-color-scheme": return value === "light";
        case "hover": return value === "none";
        case "pointer": return value === "coarse";
        default: return false;
      }
    });
    return negate ? !ok : ok;
  });
}

function supportsMatches(params, state) {
  const p = params.trim();
  const positive = (text) => (/backdrop-filter/.test(text) ? !state.noBlur : true);
  if (p.startsWith("not")) return !positive(p.slice(3));
  return positive(p);
}

/** Every custom property on <html> in `state`, after the cascade, unresolved. */
function htmlVariables(css, state) {
  const found = [];
  let order = 0;
  css.walkDecls((decl) => {
    if (!decl.prop.startsWith("--") && decl.prop !== "color-scheme") return;
    const rule = decl.parent;
    if (rule?.type !== "rule") return;
    let layered = false;
    for (let node = rule.parent; node && node.type !== "root"; node = node.parent) {
      if (node.type !== "atrule") return;
      if (node.name === "media") { if (!mediaMatches(node.params, state)) return; }
      else if (node.name === "supports") { if (!supportsMatches(node.params, state)) return; }
      else if (node.name === "layer") layered = true;
      else return;
    }
    const spec = Math.max(-1, ...rule.selectors.map((s) => htmlSpecificity(s, state) ?? -1));
    if (spec < 0) return;
    found.push({ prop: decl.prop, value: decl.value, important: decl.important ? 1 : 0, unlayered: layered ? 0 : 1, spec, order: order++ });
  });
  found.sort((a, b) => a.important - b.important || a.unlayered - b.unlayered || a.spec - b.spec || a.order - b.order);
  const vars = {};
  for (const d of found) vars[d.prop] = d.value.replace(/\s+/g, " ").trim();
  return vars;
}

function resolveAll(vars) {
  const out = {};
  for (const name of Object.keys(vars).sort()) {
    const value = name.startsWith("--") ? resolveCssValue(`var(${name})`, vars) : vars[name];
    if (value !== null) out[name] = value;
  }
  return out;
}

/* ── The dock (a CSS module with its own variables) ──────────────── */

/** The dock's own variables for a theme (set on `.wrap`), as written. */
function dockOwnVars(dockCss, surface, width) {
  const own = {};
  const wanted = `html[data-surface="${surface}"]`;
  dockCss.walkRules((rule) => {
    for (let node = rule.parent; node && node.type !== "root"; node = node.parent) {
      if (node.type !== "atrule") return;
      if (node.name === "media") { if (!mediaMatches(node.params, { width, reduced: false })) return; }
      else if (node.name !== "supports") return;
    }
    const applies = rule.selectors.some((s) => {
      const t = s.trim();
      return t === ".wrap" || t === `:global(${wanted}) .wrap`;
    });
    if (!applies) return;
    rule.walkDecls((decl) => {
      if (decl.prop.startsWith("--")) own[decl.prop] = decl.value.replace(/\s+/g, " ").trim();
    });
  });
  return own;
}

function dockTokens(dockCss, themeVars, surface, width) {
  // Fallbacks written into the rules, which is all Dark has.
  const fallbacks = {};
  dockCss.walkDecls((decl) => {
    for (const m of decl.value.matchAll(/var\((--dock-[a-z-]+),\s*([^()]+(?:\([^()]*\))?[^()]*?)\)/g)) {
      if (!(m[1] in fallbacks)) fallbacks[m[1]] = m[2].trim();
    }
  });
  const own = dockOwnVars(dockCss, surface, width);
  const scope = { ...themeVars, ...fallbacks, ...own };
  const out = {};
  for (const name of [...new Set([...Object.keys(fallbacks), ...Object.keys(own)])].sort()) {
    const value = resolveCssValue(`var(${name})`, scope);
    if (value !== null) out[name] = value;
  }
  return out;
}

/* ── What the dock and the capture trigger paint, rule by rule ───── */

/**
 * A CSS-module selector as it applies to one theme. `:global(html[…]) .x`
 * becomes `.x` when its attributes match the theme and transparency, and is
 * dropped when they don't. Other selectors are kept as written.
 */
function localSelector(raw, surface, reduced) {
  const s = raw.trim();
  const m = s.match(/^:global\(html((?:\[[^\]]+\])+)\)\s*(.*)$/);
  if (!m) return s.startsWith(":global") ? null : s;
  for (const [, name, value] of m[1].matchAll(/\[([a-z-]+)="([^"]*)"\]/g)) {
    if (name === "data-surface" && value !== surface) return null;
    if (name === "data-transparency" && !(value === "reduced" && reduced)) return null;
    if (name !== "data-surface" && name !== "data-transparency") return null;
  }
  return m[2].trim() || null;
}

/**
 * Every declaration in a CSS module, resolved for one theme and condition,
 * keyed by selector. Each value is resolved where it is used, so a var()
 * fallback written in that rule applies there (Dark sets no dock
 * variables, and its rules carry different fallbacks in different places).
 * Rules are read in source order, so a later rule for the same selector
 * wins, which is also the cascade's answer for these two files.
 */
function moduleRules(css, state, scope) {
  const out = {};
  css.walkRules((rule) => {
    for (let node = rule.parent; node && node.type !== "root"; node = node.parent) {
      if (node.type !== "atrule") return;
      if (node.name === "media") { if (!mediaMatches(node.params, state)) return; }
      else if (node.name !== "supports") return;
    }
    const selectors = rule.selectors.map((s) => localSelector(s, state.surface, state.reduced)).filter(Boolean);
    if (!selectors.length) return;
    rule.each((node) => {
      if (node.type !== "decl" || node.prop.startsWith("--")) return;
      const value = resolveCssValue(node.value, scope);
      if (value === null) return;
      for (const sel of selectors) (out[sel] ??= {})[node.prop] = value;
    });
  });
  return out;
}

/** A CSS module's own custom properties for one theme and condition, as written. */
function moduleOwnVars(css, state) {
  const own = {};
  css.walkRules((rule) => {
    for (let node = rule.parent; node && node.type !== "root"; node = node.parent) {
      if (node.type !== "atrule") return;
      if (node.name === "media") { if (!mediaMatches(node.params, state)) return; }
      else if (node.name !== "supports") return;
    }
    if (!rule.selectors.some((sel) => localSelector(sel, state.surface, state.reduced))) return;
    rule.walkDecls((decl) => {
      if (decl.prop.startsWith("--")) own[decl.prop] = decl.value.replace(/\s+/g, " ").trim();
    });
  });
  return own;
}

/** The dock's conditions: below 1024px and from it, each with reduced transparency. */
const DOCK_CONDITIONS = { narrow: "phone", narrowReduced: "phoneReduced", wide: "wide", wideReduced: "wideReduced" };

/* ── Component recipes written in globals.css ────────────────────── */

/**
 * The globals.css rules native components draw, by component. Custom
 * properties set in any of a component's rules are visible to all of them,
 * as an element's are to its pseudo-elements and children.
 */
export const RECIPES = {
  flap: [".flap", ".flap::before", ".flap::after", ".flap-reel", ".flap-reel > span", ".flap-lead .flap-reel"],
  progress: [".progress-disc", ".progress-track", ".progress-sheen::after"],
  loadingDots: [".loading-dots", ".loading-dots > span"],
  bootRing: [".boot-ring"],
};

/** The recipes' conditions: the phone below 640px, and the tablet from it. */
const RECIPE_CONDITIONS = { phone: "phone", tablet: "tablet" };

/**
 * A globals.css selector for one theme. A `[data-surface]` or
 * `[data-transparency]` ancestor, with or without `html`, is dropped when
 * it matches and the rule skipped when it doesn't; `spec` counts it, so a
 * theme's rule outranks the plain one, as in the browser.
 */
function themedSelector(raw, surface, reduced) {
  const s = raw.trim();
  const m = s.match(/^(?:html|:root)?((?:\[[^\]]+\])+)\s+(.+)$/);
  if (!m) return { sel: s, spec: 0 };
  let spec = 0;
  for (const [, name, value] of m[1].matchAll(/\[([a-z-]+)(?:="([^"]*)")?\]/g)) {
    if (name === "data-surface") { if (value !== undefined && value !== surface) return null; }
    else if (name === "data-transparency") { if (!(value === "reduced" && reduced)) return null; }
    else return null;
    spec += 1;
  }
  return { sel: m[2].trim(), spec };
}

/** Each recipe's declarations for one theme and condition, resolved, by selector. */
function recipeRules(css, state, htmlVars) {
  const out = {};
  for (const [name, wanted] of Object.entries(RECIPES)) {
    const decls = [];
    let order = 0;
    css.walkRules((rule) => {
      let layered = false;
      for (let node = rule.parent; node && node.type !== "root"; node = node.parent) {
        if (node.type !== "atrule") return;
        if (node.name === "media") { if (!mediaMatches(node.params, state)) return; }
        else if (node.name === "supports") { if (!supportsMatches(node.params, state)) return; }
        else if (node.name === "layer") layered = true;
        else return;
      }
      for (const raw of rule.selectors) {
        const t = themedSelector(raw, state.surface, state.reduced);
        if (!t || !wanted.includes(t.sel)) continue;
        rule.each((node) => {
          if (node.type !== "decl") return;
          decls.push({ sel: t.sel, prop: node.prop, value: node.value, important: node.important ? 1 : 0, unlayered: layered ? 0 : 1, spec: t.spec, order: order++ });
        });
      }
    });
    decls.sort((a, b) => a.important - b.important || a.unlayered - b.unlayered || a.spec - b.spec || a.order - b.order);
    const own = {};
    for (const d of decls) if (d.prop.startsWith("--")) own[d.prop] = d.value.replace(/\s+/g, " ").trim();
    const scope = { ...htmlVars, ...own };
    const rules = {};
    for (const d of decls) {
      if (d.prop.startsWith("--")) continue;
      const value = resolveCssValue(d.value.replace(/\s+/g, " ").trim(), scope);
      if (value !== null) (rules[d.sel] ??= {})[d.prop] = value;
    }
    for (const sel of wanted) {
      if (!rules[sel]) throw new Error(`globals.css has no rule for ${sel} (recipe "${name}")`);
    }
    out[name] = rules;
  }
  return out;
}

/* ── Tailwind and fonts ──────────────────────────────────────────── */

async function tailwindTheme() {
  const mod = await import(join(root, SOURCES.tailwind));
  const config = mod.default ?? mod;
  const ext = config.theme.extend;
  return {
    screens: config.theme.screens,
    fontFamily: ext.fontFamily,
    letterSpacing: ext.letterSpacing,
    borderRadius: ext.borderRadius,
    boxShadow: ext.boxShadow,
    backgroundImage: ext.backgroundImage,
  };
}

function fonts() {
  const src = read(SOURCES.layout);
  const out = {};
  for (const m of src.matchAll(/const (\w+) = (\w+)\(\{([\s\S]*?)\}\);/g)) {
    const [, , family, body] = m;
    const weights = [...(body.match(/weight:\s*\[([^\]]*)\]/)?.[1] ?? "").matchAll(/"(\d+)"/g)].map((w) => Number(w[1]));
    const variable = body.match(/variable:\s*"([^"]+)"/)?.[1];
    if (weights.length) out[family] = { variable, weights };
  }
  return out;
}

/* ── Everything ──────────────────────────────────────────────────── */

export async function extractTokens() {
  const globals = postcss.parse(read(SOURCES.globals));
  const dockCss = postcss.parse(read(SOURCES.dock));
  const triggerCss = postcss.parse(read(SOURCES.captureTrigger));
  const feelingCss = postcss.parse(read(SOURCES.feeling));
  const tw = await tailwindTheme();
  const themes = {};
  const dock = {};
  const dockRules = {};
  const recipes = {};
  const modules = {};
  const shadows = {};
  for (const [themeId, surface] of Object.entries(NATIVE_THEMES)) {
    themes[themeId] = {};
    for (const [condition, c] of Object.entries(CONDITIONS)) {
      const raw = htmlVariables(globals, { ...c, surface, themeId });
      themes[themeId][condition] = resolveAll(raw);
    }
    const phoneRaw = htmlVariables(globals, { ...CONDITIONS.phone, surface, themeId });
    // The dock changes size at 1024px: below it on phones and portrait
    // tablets, above it on landscape tablets.
    dock[themeId] = {
      narrow: dockTokens(dockCss, phoneRaw, surface, 390),
      wide: dockTokens(dockCss, htmlVariables(globals, { ...CONDITIONS.wide, surface, themeId }), surface, 1180),
    };
    dockRules[themeId] = {};
    for (const [name, conditionName] of Object.entries(DOCK_CONDITIONS)) {
      const state = { ...CONDITIONS[conditionName], surface, themeId };
      const scope = { ...htmlVariables(globals, state), ...dockOwnVars(dockCss, surface, state.width) };
      dockRules[themeId][name] = { dock: moduleRules(dockCss, state, scope), trigger: moduleRules(triggerCss, state, scope) };
    }
    // The feeling sliders' CSS module, with the module's own variables;
    // `--feeling-position` is set per slider, so rules that need it are
    // left to the native slider.
    modules[themeId] = {};
    for (const conditionName of ["phone", "phoneReduced"]) {
      const state = { ...CONDITIONS[conditionName], surface, themeId };
      const scope = { ...htmlVariables(globals, state), ...moduleOwnVars(feelingCss, state) };
      modules[themeId][conditionName] = { feeling: moduleRules(feelingCss, state, scope) };
    }
    recipes[themeId] = {};
    for (const [name, conditionName] of Object.entries(RECIPE_CONDITIONS)) {
      const state = { ...CONDITIONS[conditionName], surface, themeId };
      recipes[themeId][name] = recipeRules(globals, state, htmlVariables(globals, state));
    }
    shadows[themeId] = Object.fromEntries(
      Object.entries(tw.boxShadow).map(([name, value]) => [name, resolveCssValue(value, phoneRaw)]),
    );
  }
  const hashes = Object.fromEntries(
    Object.entries(SOURCES).map(([key, path]) => [key, { path, sha256: createHash("sha256").update(read(path)).digest("hex") }]),
  );
  return {
    sources: hashes,
    themes,
    dock,
    dockRules,
    recipes,
    modules,
    shadows,
    tailwind: {
      screens: tw.screens,
      fontFamily: tw.fontFamily,
      letterSpacing: tw.letterSpacing,
      borderRadius: tw.borderRadius,
    },
    fonts: fonts(),
  };
}

export function renderModule(tokens) {
  return `/* ════════════════════════════════════════════════════════════════
   GENERATED by scripts/design/extract-tokens.mjs. Do not edit by hand.
   Run \`npm run design:tokens\` after changing the web's CSS, then check
   the native app against the change. tests/design-tokens.test.ts fails
   while this file is out of date.

   Every value is what a browser computes on <html> for that theme and
   condition: var(), calc() and color-mix() resolved, colours in comma
   syntax, rem in px. RGB triplets (\`--paper: 22 49 71\`) stay triplets;
   use tripletColor() from ./css-values to add an alpha.
   ════════════════════════════════════════════════════════════════ */

export const DESIGN_TOKENS = ${JSON.stringify(tokens, null, 2)} as const;
`;
}

async function main() {
  const tokens = await extractTokens();
  const out = join(root, "src", "lib", "design", "tokens.generated.ts");
  writeFileSync(out, renderModule(tokens));
  const count = Object.values(tokens.themes.light.phone).length;
  console.log(`Wrote ${out.replace(`${root}/`, "")}: ${Object.keys(tokens.themes).length} themes × ${Object.keys(CONDITIONS).length} conditions, ${count} variables each (phone, Light).`);
}

// No top-level await: the tests import this file too.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
