import assert from "node:assert/strict";
import { test } from "node:test";
import { THEME_MODES } from "../src/lib/theme";
import { DESIGN_TOKENS } from "../src/lib/design/tokens.generated";
import { NATIVE_THEME_IDS, layoutForWidth, nativeThemeFor, tokenCondition } from "../src/lib/design/native-theme";

test("Light, Dark and Lavender paint as themselves", () => {
  for (const id of ["light", "dark", "lavender"] as const) {
    assert.deepEqual(nativeThemeFor(id, false), { theme: id, savedMode: id, webOnly: false });
    assert.deepEqual(nativeThemeFor(id, true), { theme: id, savedMode: id, webOnly: false });
  }
});

test("every web theme has a native answer, and the web-only four keep their saved value", () => {
  for (const { id } of THEME_MODES) {
    const choice = nativeThemeFor(id, false);
    assert.ok(NATIVE_THEME_IDS.includes(choice.theme), id);
    assert.equal(choice.savedMode, id, `${id} must not be rewritten`);
    assert.equal(choice.webOnly, !["light", "dark", "lavender"].includes(id));
  }
  for (const id of ["aurora-jade", "royal-porcelain", "dreamscape", "emerald-liquid-glass"]) {
    assert.equal(nativeThemeFor(id, true).theme, "lavender");
  }
});

test("legacy and unknown values mean what they mean on the web", () => {
  assert.equal(nativeThemeFor("blue", false).theme, "light");
  assert.equal(nativeThemeFor("system", true).theme, "dark");
  assert.equal(nativeThemeFor("system", false).theme, "light");
  for (const odd of [undefined, null, "", "ivory", 42, {}, "LAVENDER"]) {
    assert.deepEqual(nativeThemeFor(odd, false), { theme: "lavender", savedMode: "lavender", webOnly: false }, String(odd));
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
