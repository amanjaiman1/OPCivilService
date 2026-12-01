import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { extractTokens, renderModule, NATIVE_THEMES, CONDITIONS } from "../scripts/design/extract-tokens.mjs";
import { DESIGN_TOKENS } from "../src/lib/design/tokens.generated";
import {
  colorMix,
  evaluateCalc,
  normalizeColorSyntax,
  parseBackdropFilter,
  resolveCssValue,
  substituteVars,
  tripletColor,
} from "../src/lib/design/css-values";

const root = join(__dirname, "..");

/* ── The committed tokens are the web's CSS ──────────────────────── */

test("the native design tokens are up to date with the web's CSS", async () => {
  const tokens = await extractTokens();
  const committed = readFileSync(join(root, "src/lib/design/tokens.generated.ts"), "utf8");
  assert.equal(
    committed,
    renderModule(tokens),
    "src/lib/design/tokens.generated.ts is out of date. Run `npm run design:tokens`, then check the native app against the change.",
  );
});

test("every native theme has its tokens under every condition", () => {
  const core = ["--ink", "--card", "--paper", "--line", "--shadow", "--scrim", "--accent", "--accent-fg", "--glass-tint",
    "--glass-panel-a", "--shell-bg", "--shell-filter", "--drawer-bg", "--nav-active", "--lg-fill", "--lg-shadow", "--backdrop"];
  assert.deepEqual(Object.keys(DESIGN_TOKENS.themes).sort(), Object.keys(NATIVE_THEMES).sort());
  for (const [theme, conditions] of Object.entries(DESIGN_TOKENS.themes)) {
    assert.deepEqual(Object.keys(conditions).sort(), Object.keys(CONDITIONS).sort(), theme);
    for (const [condition, vars] of Object.entries(conditions)) {
      for (const name of core) {
        assert.ok((vars as Record<string, string>)[name], `${theme} ${condition} lacks ${name}`);
      }
      for (const name of ["--ink", "--card", "--paper", "--accent"]) {
        assert.doesNotThrow(() => tripletColor((vars as Record<string, string>)[name]), `${theme} ${condition} ${name}`);
      }
      assert.ok(!Object.values(vars).some((v) => /var\(|color-mix\(/.test(v as string)), `${theme} ${condition} left a var() or color-mix()`);
    }
  }
});

test("reduced transparency and the phone's lighter blur reach the tokens", () => {
  const light = DESIGN_TOKENS.themes.light;
  assert.equal(light.phone["--shell-filter"], "blur(18px) saturate(1.4)");
  assert.equal(light.phoneReduced["--shell-filter"], "none");
  assert.notEqual(light.phone["--glass-panel-a"], light.phoneReduced["--glass-panel-a"]);
  assert.equal(light.wide["--quick-actions-height"], "90px");
  assert.equal(light.phone["--quick-actions-height"], "80px");
});

test("the dock has every colour in every theme, with Dark on the rules' own fallbacks", () => {
  const names = ["--dock-bg", "--dock-edge", "--dock-shadow", "--dock-icon", "--dock-active", "--dock-badge-bg", "--dock-badge-text",
    "--dock-outline-track", "--dock-outline-glow", "--dock-outline-peak", "--dock-lens-rim", "--dock-lens-base", "--dock-lens-solid",
    "--dock-lens-core", "--dock-lens-glint", "--dock-lens-tint", "--dock-lens-text"];
  for (const theme of Object.keys(NATIVE_THEMES) as (keyof typeof DESIGN_TOKENS.dock)[]) {
    for (const width of ["narrow", "wide"] as const) {
      for (const name of names) assert.ok((DESIGN_TOKENS.dock[theme][width] as Record<string, string>)[name], `${theme} ${width} ${name}`);
    }
  }
  assert.equal(DESIGN_TOKENS.dock.dark.narrow["--dock-bg"], "#0b0b0c");
  assert.equal(DESIGN_TOKENS.dock.lavender.narrow["--dock-center-width"], "96px");
  assert.equal(DESIGN_TOKENS.dock.lavender.wide["--dock-center-width"], "111.6px");
});

test("the dock's rules are the CSS module's, resolved where each is used", () => {
  const dark = DESIGN_TOKENS.dockRules.dark.narrow;
  // Dark sets no dock variables, so each rule's own fallback applies, and they differ by place.
  assert.equal(dark.dock[".dock"].background, "#0b0b0c");
  assert.match(dark.dock[".lens::before"].background, /rgba\(236, 245, 255, 0\.6\)/);
  assert.match(dark.dock[".lens::before"].background, /rgba\(239, 248, 255, 0\.65\)/);
  assert.match(dark.dock[".lens"]["box-shadow"], /^inset 0 0 13px rgba\(239, 247, 255, 0\.42\)/);
  assert.equal(dark.trigger[".plus"].filter, "drop-shadow(0 0 5px rgba(255, 255, 255, 0.6))");
  // Reduced transparency: a solid lens, no blur.
  assert.equal(DESIGN_TOKENS.dockRules.dark.narrowReduced.dock[".lens"].background, "#161619");
  assert.equal(DESIGN_TOKENS.dockRules.dark.narrowReduced.dock[".lens"]["backdrop-filter"], "none");
  // Light and Lavender mix their own colours; sizes change at 1024px.
  assert.match(DESIGN_TOKENS.dockRules.lavender.narrow.dock[".dock"].background, /^linear-gradient\(160deg, /);
  assert.equal(DESIGN_TOKENS.dockRules.lavender.narrow.trigger[".trigger"].width, "96px");
  assert.equal(DESIGN_TOKENS.dockRules.lavender.wide.trigger[".trigger"].width, "111.6px");
  assert.equal(DESIGN_TOKENS.dockRules.light.wide.dock[".dock"].width, "295.2px");
});

test("component recipes in globals.css are resolved per theme, with each theme's own override", () => {
  const flap = (theme: "light" | "dark" | "lavender") => DESIGN_TOKENS.recipes[theme].phone.flap[".flap"];
  // Violet on Lavender, blue on Light, charcoal with a rim on Dark.
  assert.match(flap("lavender").background, /linear-gradient\(180deg, rgb\(128, 112, 242\), rgb\(86, 70, 212\)\)$/);
  assert.match(flap("light").background, /linear-gradient\(180deg, rgb\(36, 142, 230\), rgb\(10, 88, 166\)\)$/);
  assert.match(flap("dark")["box-shadow"], /inset 0 0 0 1px rgba\(255, 255, 255, 0\.09\)/);
  // The tile grows from 640px.
  assert.deepEqual([flap("lavender").width, flap("lavender").height], ["36.8px", "48.8px"]);
  assert.deepEqual([DESIGN_TOKENS.recipes.lavender.tablet.flap[".flap"].width, DESIGN_TOKENS.recipes.lavender.tablet.flap[".flap"].height], ["40.8px", "53.6px"]);
  // Variables are the theme's: the ring's disc is the card colour.
  assert.match(DESIGN_TOKENS.recipes.lavender.phone.progress[".progress-disc"].background, /rgba\(255, 255, 255, 0\.95\)/);
  assert.match(DESIGN_TOKENS.recipes.dark.phone.bootRing[".boot-ring"].background, /^conic-gradient\(/);
});

test("the feeling sliders' CSS module is resolved per theme, with its own variables", () => {
  const lavender = DESIGN_TOKENS.modules.lavender.phone.feeling;
  // `--feeling-thumb: 3rem` reaches the rules that use it.
  assert.equal(lavender[".travel"].inset, "0 24px");
  assert.equal(lavender[".fill"].inset, "0 auto 0 -24px");
  // Dark has its own fill and its own text colour on the lit side.
  assert.match(DESIGN_TOKENS.modules.dark.phone.feeling[".fill"].background, /0\.55\), rgba\([^)]*0\.8\)\)$/);
  assert.ok(DESIGN_TOKENS.modules.dark.phone.feeling['.status[data-side="start"]'].color);
  // Reduced transparency: the lens loses its blur.
  assert.equal(DESIGN_TOKENS.modules.lavender.phoneReduced.feeling[".lens"]["backdrop-filter"], "none");
});

/* ── The CSS value helpers ───────────────────────────────────────── */

test("var() uses the variable, its fallback only when missing, and refuses loops", () => {
  const vars = { "--a": "1px", "--b": "var(--a)", "--loop": "var(--loop)" };
  assert.equal(substituteVars("var(--b)", vars), "1px");
  assert.equal(substituteVars("var(--missing, 2px)", vars), "2px");
  assert.equal(substituteVars("var(--a, var(--missing))", vars), "1px");
  assert.equal(substituteVars("var(--missing)", vars), null);
  assert.equal(substituteVars("var(--loop)", vars), null);
  assert.equal(substituteVars("var(--loop, 3px)", vars), "3px");
});

test("calc() is worked out when the units agree, and left alone otherwise", () => {
  assert.equal(evaluateCalc("calc(0.5 + 0.1)"), "0.6");
  assert.equal(evaluateCalc("calc(0.36 * 0.5)"), "0.18");
  assert.equal(evaluateCalc("calc(2px * 3)"), "6px");
  assert.equal(evaluateCalc("calc(100% - 32px)"), "calc(100% - 32px)");
});

test("colours come out in the comma syntax React Native reads", () => {
  assert.equal(normalizeColorSyntax("rgb(255 255 255 / 0.5)"), "rgba(255, 255, 255, 0.5)");
  assert.equal(normalizeColorSyntax("rgb(22 49 71/0.035)"), "rgba(22, 49, 71, 0.035)");
  assert.equal(normalizeColorSyntax("0 0 0 1px rgb(1 2 3)"), "0 0 0 1px rgb(1, 2, 3)");
  assert.equal(normalizeColorSyntax("#0000"), "rgba(0, 0, 0, 0)");
  assert.equal(resolveCssValue("rgb(var(--c) / calc(var(--a) * 0.5))", { "--c": "10 20 30", "--a": "0.6" }), "rgba(10, 20, 30, 0.3)");
});

test("color-mix() follows CSS Color 5 in sRGB", () => {
  assert.equal(colorMix("in srgb, rgb(24, 24, 40) 23%, rgb(108, 92, 231)"), "rgb(88.68, 76.36, 187.07)");
  assert.equal(colorMix("in srgb, rgb(255, 255, 255) 50%, rgba(0, 0, 0, 0) 50%"), "rgba(255, 255, 255, 0.5)");
  assert.equal(colorMix("in srgb, rgb(255, 0, 0) 30%, rgb(0, 0, 255) 30%"), "rgba(127.5, 0, 127.5, 0.6)");
});

test("backdrop filters become blur radius and saturation", () => {
  assert.deepEqual(parseBackdropFilter("blur(18px) saturate(1.4)"), { blur: 18, saturate: 1.4 });
  assert.deepEqual(parseBackdropFilter("blur(12px) saturate(130%)"), { blur: 12, saturate: 1.3 });
  assert.equal(parseBackdropFilter("none"), null);
});
