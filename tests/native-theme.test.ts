import assert from "node:assert/strict";
import { test } from "node:test";
import { THEME_MODES, THEME_SURFACES } from "../src/lib/theme";
import { DESIGN_TOKENS } from "../src/lib/design/tokens.generated";
import { NATIVE_THEMES } from "../scripts/design/extract-tokens.mjs";
import { NATIVE_THEME_IDS, layoutForWidth, nativeThemeFor, tokenCondition } from "../src/lib/design/native-theme";

test("the native app has the web's three themes, and tokens for each", () => {
  assert.deepEqual([...NATIVE_THEME_IDS], ["light", "dark", "lavender"]);
  assert.deepEqual(NATIVE_THEME_IDS, THEME_MODES.map((m) => m.id));
  // The token generator paints the same surfaces the web does.
  assert.deepEqual(NATIVE_THEMES, THEME_SURFACES);
  assert.deepEqual(Object.keys(DESIGN_TOKENS.themes).sort(), [...NATIVE_THEME_IDS].sort());
});

test("Light, Dark and Lavender paint as themselves", () => {
  for (const id of NATIVE_THEME_IDS) {
    assert.equal(nativeThemeFor(id, false), id);
    assert.equal(nativeThemeFor(id, true), id);
  }
});

test("retired, legacy and unknown values mean what they mean on the web", () => {
  for (const retired of ["aurora-jade", "royal-porcelain", "dreamscape", "emerald-liquid-glass"]) {
    assert.equal(nativeThemeFor(retired, true), "lavender", retired);
  }
  assert.equal(nativeThemeFor("blue", false), "light");
  assert.equal(nativeThemeFor("system", true), "dark");
  assert.equal(nativeThemeFor("system", false), "light");
  for (const odd of [undefined, null, "", "ivory", 42, {}, "LAVENDER"]) {
    assert.equal(nativeThemeFor(odd, false), "lavender", String(odd));
  }
});

test("screen widths follow the web's breakpoints, and every condition exists in the tokens", () => {
  assert.equal(layoutForWidth(320), "phone");
  assert.equal(layoutForWidth(640), "phone");
  assert.equal(layoutForWidth(641), "tablet");
  assert.equal(layoutForWidth(1023), "tablet");
  assert.equal(layoutForWidth(1024), "wide");
  for (const layout of ["phone", "tablet", "wide"] as const) {
    for (const reduced of [false, true]) {
      for (const canBlur of [false, true]) {
        const condition = tokenCondition(layout, reduced, canBlur);
        for (const theme of NATIVE_THEME_IDS) assert.ok(DESIGN_TOKENS.themes[theme][condition], `${theme} ${condition}`);
      }
    }
  }
});
