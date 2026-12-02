import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { readKey, setActiveAccount, setStorageBackend, writeKey } from "@/lib/account/scope";
import { normalizeSnapshot } from "@/lib/account/normalize";
import { useChronicle, blankChronicleState, readCloudSnapshot, STORE_VERSION } from "@/lib/store";
import { DEFAULT_THEME_MODE, RETIRED_THEMES as RETIRED, THEME_MODES, applyThemeMode, isThemeMode, legacyThemeMode, surfaceFor } from "@/lib/theme";
import { buildSampleChronicle } from "@/lib/demo/sample-chronicle";

const store = () => useChronicle.getState();

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  useChronicle.setState(blankChronicleState());
});

const RETIRED_THEMES = ["aurora-jade", "royal-porcelain", "dreamscape", "emerald-liquid-glass"];

test("there are four themes and Crimson Liquid Glass is the default", () => {
  assert.deepEqual(
    THEME_MODES.map((m) => m.label),
    ["Crimson Liquid Glass", "Light", "Dark", "Lavender"],
  );
  const crimson = THEME_MODES[0];
  assert.equal(crimson.id, "crimson-liquid-glass");
  assert.equal(crimson.hint, "Porcelain purity. Crimson intensity. Optical precision.");
  assert.equal(DEFAULT_THEME_MODE, "crimson-liquid-glass");
  assert.equal(store().themeMode, "crimson-liquid-glass");
  for (const { id } of THEME_MODES) assert.equal(isThemeMode(id), true);
  for (const retired of ["blue", "system", "ocean", "crimson", ...RETIRED_THEMES]) assert.equal(isThemeMode(retired), false);
  assert.deepEqual([...RETIRED], RETIRED_THEMES);
  assert.equal(surfaceFor("crimson-liquid-glass"), "crimson");
  assert.equal(surfaceFor("light"), "white");
  assert.equal(surfaceFor("dark"), "black");
  assert.equal(surfaceFor("lavender"), "lavender");
});

test("Crimson Liquid Glass is chosen, synced, painted before load, and read back from the cloud", () => {
  setActiveAccount("account-a");
  store().setThemeMode("light");
  store().setThemeMode("crimson-liquid-glass");
  assert.equal(store().themeMode, "crimson-liquid-glass");
  assert.equal(readCloudSnapshot().themeMode, "crimson-liquid-glass");
  assert.equal(readKey("upsc-chronicle-theme:account-a"), "crimson-liquid-glass");
  assert.equal(legacyThemeMode("crimson-liquid-glass"), "crimson-liquid-glass");
  assert.equal(normalizeSnapshot({ themeMode: "crimson-liquid-glass" as const }).themeMode, "crimson-liquid-glass");
  useChronicle.setState({ themeMode: "dark" });
  store().applyCloudSnapshot({ themeMode: "crimson-liquid-glass" });
  assert.equal(store().themeMode, "crimson-liquid-glass");
});

test("a new account, a signed-out screen, the demo and a fresh store all start in Crimson Liquid Glass", async () => {
  // Signing out, switching account, a new account: the blank state.
  useChronicle.setState({ themeMode: "dark" });
  useChronicle.setState(blankChronicleState());
  assert.equal(store().themeMode, "crimson-liquid-glass");
  // The demo shows what a new account sees.
  assert.equal(buildSampleChronicle().themeMode, "crimson-liquid-glass");
  // A store saved with no theme in it at all: the upgrade invents none, and
  // it opens in the default.
  const migrate = useChronicle.persist.getOptions().migrate!;
  const none = migrate({ journal: [] }, 19) as unknown as Record<string, unknown>;
  assert.equal("themeMode" in none, false);
  setActiveAccount("account-a");
  writeKey("upsc-chronicle-store:account-a", JSON.stringify({ state: { journal: [] }, version: STORE_VERSION }));
  await useChronicle.persist.rehydrate();
  assert.equal(store().themeMode, "crimson-liquid-glass");
  // A snapshot from the cloud that carries no theme leaves the default in place.
  useChronicle.setState(blankChronicleState());
  store().applyCloudSnapshot({ journal: [] });
  assert.equal(store().themeMode, "crimson-liquid-glass");
});

test("anything unrecognisable opens in Crimson Liquid Glass, wherever it's read", async () => {
  const migrate = useChronicle.persist.getOptions().migrate!;
  for (const junk of ["ocean", "", "crimson", "CRIMSON-LIQUID-GLASS", 42, null, {}, ["dark"]]) {
    assert.equal(legacyThemeMode(junk), "crimson-liquid-glass", JSON.stringify(junk));
    assert.equal(surfaceFor(junk as never), "crimson", JSON.stringify(junk));
    assert.equal(normalizeSnapshot({ themeMode: junk as never }).themeMode, "crimson-liquid-glass", JSON.stringify(junk));
    const upgraded = migrate({ themeMode: junk, journal: [] }, 15) as unknown as Record<string, unknown>;
    assert.equal(upgraded.themeMode, "crimson-liquid-glass", JSON.stringify(junk));
  }
  // This device's own copy holding a value no version ever wrote.
  setActiveAccount("account-a");
  writeKey("upsc-chronicle-store:account-a", JSON.stringify({ state: { ...blankChronicleState(), themeMode: "ocean" }, version: STORE_VERSION }));
  await useChronicle.persist.rehydrate();
  assert.equal(store().themeMode, "crimson-liquid-glass");
});

test("an account that saved Lavender keeps it when Crimson Liquid Glass becomes the default", async () => {
  // Older versions saved the default along with everything else, so a
  // Lavender chosen on purpose looks the same as one that never was: both stay.
  const migrate = useChronicle.persist.getOptions().migrate!;
  const kept = migrate({ themeMode: "lavender", journal: [] }, 19) as unknown as Record<string, unknown>;
  assert.equal(kept.themeMode, "lavender");
  assert.equal(normalizeSnapshot({ themeMode: "lavender" as const }).themeMode, "lavender");
  store().applyCloudSnapshot({ themeMode: "lavender" });
  assert.equal(store().themeMode, "lavender");
  setActiveAccount("account-a");
  writeKey("upsc-chronicle-store:account-a", JSON.stringify({ state: { ...blankChronicleState(), themeMode: "lavender" }, version: 19 }));
  await useChronicle.persist.rehydrate();
  assert.equal(store().themeMode, "lavender", "the copy saved by the version before this one");
  // Light and Dark are kept the same way.
  for (const mode of ["light", "dark"] as const) {
    assert.equal((migrate({ themeMode: mode, journal: [] }, 19) as unknown as Record<string, unknown>).themeMode, mode);
  }
});

test("the store version is raised, so an app from before Crimson Liquid Glass can't save over it", () => {
  // The server refuses a save from a lower schema once a higher one has
  // written the account (lib/store.ts, STORE_VERSION). The version before
  // this one would read the new theme as unknown and save Lavender over it.
  assert.equal(STORE_VERSION, 20);
  const migrate = useChronicle.persist.getOptions().migrate!;
  const journal = [{ id: "j1", date: "2026-12-01", totalHours: 6, blocks: [], mood: 4, energy: 3, motivation: 3, focus: 3 }];
  const after = migrate(structuredClone({ themeMode: "dark", reduceTransparency: true, journal }), 19) as unknown as Record<string, unknown>;
  assert.equal(after.themeMode, "dark");
  assert.equal(after.reduceTransparency, true);
  assert.deepEqual(after.journal, journal, "the upgrade changes no data");
});

test("putting a mode on screen paints its surface, and a value no theme has paints what it means", () => {
  // The DOM-free path: on the server it only reports the surface.
  assert.equal(applyThemeMode("crimson-liquid-glass"), "crimson");
  assert.equal(applyThemeMode("lavender"), "lavender");
  assert.equal(applyThemeMode("dreamscape" as never), "lavender");
  assert.equal(applyThemeMode("ocean" as never), "crimson");
});

test("Lavender is kept as it is: chosen, synced, painted before load, and read back from the cloud", () => {
  setActiveAccount("account-a");
  store().setThemeMode("lavender");
  assert.equal(store().themeMode, "lavender");
  assert.equal(readCloudSnapshot().themeMode, "lavender");
  assert.equal(readKey("upsc-chronicle-theme:account-a"), "lavender");
  // Never mistaken for an older value.
  assert.equal(legacyThemeMode("lavender"), "lavender");
  assert.equal(normalizeSnapshot({ themeMode: "lavender" as const }).themeMode, "lavender");
  useChronicle.setState(blankChronicleState());
  store().applyCloudSnapshot({ themeMode: "lavender" });
  assert.equal(store().themeMode, "lavender");
  // Upgrading a store saved with it keeps it.
  const migrate = useChronicle.persist.getOptions().migrate!;
  const after = migrate({ themeMode: "lavender", journal: [] }, 15) as unknown as Record<string, unknown>;
  assert.equal(after.themeMode, "lavender");
});

test("the four retired themes open as Lavender, from the cloud, an upgrade or this device's own copy", async () => {
  const migrate = useChronicle.persist.getOptions().migrate!;
  for (const mode of RETIRED_THEMES) {
    // Read anywhere, the value means Lavender (the default when they were
    // retired, and still where every one of them lands) and paints its surface.
    assert.equal(legacyThemeMode(mode), "lavender", mode);
    assert.equal(surfaceFor(mode as never), "lavender", mode);

    // From another device, through the cloud.
    assert.equal(normalizeSnapshot({ themeMode: mode as never }).themeMode, "lavender", mode);
    useChronicle.setState(blankChronicleState());
    store().applyCloudSnapshot({ themeMode: mode as never });
    assert.equal(store().themeMode, "lavender", mode);

    // From a store saved by an older version.
    const upgraded = migrate({ themeMode: mode, journal: [] }, 15) as unknown as Record<string, unknown>;
    assert.equal(upgraded.themeMode, "lavender", mode);

    // From this device's copy, saved by the version before this one: the
    // store itself changes, so the picker and the next sync say Lavender.
    setActiveAccount("account-a");
    writeKey(
      "upsc-chronicle-store:account-a",
      JSON.stringify({ state: { ...blankChronicleState(), themeMode: mode }, version: STORE_VERSION }),
    );
    await useChronicle.persist.rehydrate();
    assert.equal(store().themeMode, "lavender", mode);
  }
});

test("a theme an older version saved opens as the theme it means today", () => {
  // Blue Glass became Light.
  assert.equal(legacyThemeMode("blue"), "light");
  // Auto settles on the theme the device shows.
  assert.equal(legacyThemeMode("system", true), "dark");
  assert.equal(legacyThemeMode("system", false), "light");
  // Light and Dark are kept, so an account that saved Light stays Light;
  // nothing saved, or anything unknown, is the default, Crimson Liquid Glass.
  assert.equal(legacyThemeMode("dark"), "dark");
  assert.equal(legacyThemeMode("light"), "light");
  assert.equal(legacyThemeMode("ocean"), "crimson-liquid-glass");
  assert.equal(legacyThemeMode(undefined), "crimson-liquid-glass");

  // From another device, through the cloud.
  assert.equal(normalizeSnapshot({ themeMode: "blue" as never }).themeMode, "light");
  store().applyCloudSnapshot({ themeMode: "blue" as never });
  assert.equal(store().themeMode, "light");
});

test("the theme follows the account: synced, painted before load, and cleared on sign-out", () => {
  setActiveAccount("account-a");
  store().setThemeMode("dark");
  store().setReduceTransparency(true);
  // Synced with the account's data.
  assert.equal(readCloudSnapshot().themeMode, "dark");
  assert.equal(readCloudSnapshot().reduceTransparency, true);
  // Remembered under this account's own keys for the next cold start's first paint.
  assert.equal(readKey("upsc-chronicle-theme:account-a"), "dark");
  assert.equal(readKey("upsc-chronicle-transparency:account-a"), "reduced");
  assert.equal(readKey("upsc-chronicle-theme:account-b"), null, "no other account's key is touched");

  // Another device's choice arrives through the cloud and is painted next time too.
  store().applyCloudSnapshot({ themeMode: "light" });
  assert.equal(store().themeMode, "light");
  assert.equal(readKey("upsc-chronicle-theme:account-a"), "light");

  // Signing out (or switching account) goes back to the default look.
  useChronicle.setState(blankChronicleState());
  assert.equal(store().themeMode, "crimson-liquid-glass");
  assert.equal(store().reduceTransparency, false);
});

test("an account that saved Light keeps it when the default changes", () => {
  const migrate = useChronicle.persist.getOptions().migrate!;
  const kept = migrate({ themeMode: "light", journal: [] }, 16) as unknown as Record<string, unknown>;
  assert.equal(kept.themeMode, "light");
  assert.equal(normalizeSnapshot({ themeMode: "light" as const }).themeMode, "light");
  store().applyCloudSnapshot({ themeMode: "light" });
  assert.equal(store().themeMode, "light");
});

test("colour palettes, Liquid Glass and wallpapers an older version saved are dropped, and nothing else changes", () => {
  const old = {
    themeMode: "dark" as const,
    palette: "lagoon",
    material: "glass",
    wallpaper: "ocean",
    wallpaperDim: 0.24,
    reduceTransparency: true,
    journal: [],
  };
  const next = normalizeSnapshot(old) as Record<string, unknown>;
  for (const k of ["palette", "material", "wallpaper", "wallpaperDim"]) assert.equal(k in next, false, `${k} dropped`);
  assert.equal(next.themeMode, "dark");
  assert.equal(next.reduceTransparency, true);
  assert.deepEqual(next.journal, []);

  // Pulled from another device, none of it reaches the store or the next upload.
  store().applyCloudSnapshot(old as never);
  const state = store() as unknown as Record<string, unknown>;
  const snap = readCloudSnapshot() as unknown as Record<string, unknown>;
  for (const k of ["palette", "material", "wallpaper"]) {
    assert.equal(k in state, false, `${k} not in the store`);
    assert.equal(k in snap, false, `${k} not synced`);
  }
  assert.equal(snap.themeMode, "dark");
});

test("upgrading a saved store settles the look once and keeps every record", () => {
  const migrate = useChronicle.persist.getOptions().migrate!;
  const journal = [{ id: "j1", date: "2026-11-01", totalHours: 5, blocks: [], mood: 4, energy: 3, motivation: 3, focus: 3 }];
  const saved = (themeMode: string) => ({ themeMode, palette: "rose", material: "glass", reduceTransparency: true, journal });

  const blue = migrate(structuredClone(saved("blue")), 15) as unknown as Record<string, unknown>;
  assert.equal(blue.themeMode, "light", "Blue Glass opens as Light");
  assert.equal("palette" in blue, false);
  assert.equal("material" in blue, false);
  assert.equal(blue.reduceTransparency, true, "Reduce transparency is kept");
  assert.deepEqual(blue.journal, journal);

  // Auto settles on the theme this device shows when it upgrades.
  const g = globalThis as { window?: unknown };
  g.window = { matchMedia: () => ({ matches: true }) };
  try {
    const auto = migrate(structuredClone(saved("system")), 15) as unknown as Record<string, unknown>;
    assert.equal(auto.themeMode, "dark");
  } finally {
    delete g.window;
  }
  const autoLight = migrate(structuredClone(saved("system")), 15) as unknown as Record<string, unknown>;
  assert.equal(autoLight.themeMode, "light", "a device with no dark preference opens in Light");

  const dark = migrate(structuredClone(saved("dark")), 15) as unknown as Record<string, unknown>;
  assert.equal(dark.themeMode, "dark");
});
