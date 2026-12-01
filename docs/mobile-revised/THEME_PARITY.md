# Theme parity: web → React Native

Source: `OPCivilService` at `d6489259b5d8560850c56dc808f55caf1d4451e0` (branch `feat/phase-05-native-exact-parity`, the same commit as `main`). Read-only analysis. Token values, materials and the cascade are in `DESIGN_SPECIFICATION.md`; this file covers ids, defaults, legacy values, storage, sync and switching.

The product keeps three themes, on the web and in the native app: **Lavender** (the default), **Light** and **Dark** (product owner, 2026-12-01). The other four are retired by PR #88; see §5.

Line citations below are to the baseline `d6489259`. PR #88 moves some lines in `theme.ts`, `store.ts`, `appearance.tsx`, `layout.tsx` and `globals.css`.

## 1. Theme ids, labels and hints

`THEME_MODES` (`src/lib/theme.ts:57-65`), surfaces from `THEME_SURFACES` (theme.ts:32-40), Appearance icons from `MODE_ICON` (`src/components/layout/appearance.tsx:14-22`). The union type is `ThemeMode` (`src/lib/types.ts:16`).

| `ThemeMode` id | Label | Hint | `data-surface` | Icon (lucide) | Status |
|---|---|---|---|---|---|
| `light` | Light | Frosted glass on a soft sky blue | `white` | `Sun` | kept |
| `dark` | Dark | Pure black, for the night | `black` | `Moon` | kept |
| `lavender` | Lavender | Crisp white on a soft pastel glow | `lavender` | `Flower2` | kept (default) |
| `aurora-jade` | Aurora Jade | Mint glass and a fresh jade accent | `aurora-jade` | `Leaf` | retired (PR #88) |
| `royal-porcelain` | Royal Porcelain | Pearl white glass over warm champagne | `royal-porcelain` | `Gem` | retired (PR #88) |
| `dreamscape` | Dreamscape | Pink, orchid and periwinkle glass | `dreamscape` | `Sparkles` | retired (PR #88) |
| `emerald-liquid-glass` | Emerald Liquid Glass | Clear glass controls on pure white with emerald accents | `emerald-liquid-glass` | `Gem` | retired (PR #88) |

At the baseline `isThemeMode(v)` accepted all seven ids (theme.ts:67-69). After PR #88 it accepts only the three kept ones.

Per-theme system values the native shell needs:

| Theme | `color-scheme` | `<meta name="theme-color">` (hex of `--ink`) |
|---|---|---|
| Light | `light` (`src/app/globals.css:153`) | `#d6eefb` |
| Dark | `dark` (globals.css:253) | `#000000` |
| Lavender | `light` (globals.css:353) | `#f7f6fc` |

The meta colour is computed at run time from `--ink` by `ThemeColorSync` (`src/components/pwa/theme-color-sync.tsx:16-43`); the static default is `#f7f6fc` (`src/app/layout.tsx:78`). The installed web app declares `appleWebApp.statusBarStyle: "default"` (layout.tsx:54-57). Choosing native status-bar content colours from `color-scheme` (dark content on Light and Lavender, light content on Dark) is my recommendation; the web does not specify it.

## 2. Default theme

`DEFAULT_THEME_MODE = "lavender"` (theme.ts:49): "What a new account, a signed-out screen and the public site wear" (theme.ts:44-48). It is used by:

- the server HTML, `<html data-surface="lavender">` (layout.tsx:140);
- the pre-paint script when nothing is stored, the value is unknown, or reading fails (layout.tsx:111, 115, 120);
- the store's initial state (`src/lib/store.ts:633`) and the blank state after sign-out or an account switch (store.ts:2168-2172);
- rehydration when the stored value is not a valid id (store.ts:2137);
- sign-out, which also turns Reduce transparency off (`src/lib/account/session.ts:113-118`);
- `legacyThemeMode` and `themeModeFromSurface` for anything unrecognised (theme.ts:91, 98);
- the offline page (`public/offline.html:2`, 294).

## 3. Legacy values and normalisation

**`legacyThemeMode(saved, prefersDark = systemPrefersDark())`** (theme.ts:87-92)

| Saved value | Result |
|---|---|
| any valid `ThemeMode` id | unchanged |
| `"blue"` (the retired Blue Glass theme) | `light` |
| `"system"` (the retired Auto option) | `dark` if `(prefers-color-scheme: dark)` matches on this device, else `light` (`DARK_QUERY`, theme.ts:71-79) |
| anything else, or nothing | `lavender` |

**`themeModeFromSurface(surface)`** (theme.ts:95-99), for data saved before themes existed, when only a surface was stored:

| Old surface | Result |
|---|---|
| `"white"` (Ivory) | `light` |
| `"black"`, `"navy"`, `"velvet"`, `"abyss"` | `dark` |
| anything else | `lavender` |

**Where each mapping runs**

| Place | What it does | Source |
|---|---|---|
| Pre-paint script | `theme` key → `system` resolved from the device, `blue` → `light`, unknown → `lavender`; if no `theme` key, the old `surface` key: `'white'` → `light`, **any other non-empty value → `dark`**, none → `lavender` | layout.tsx:110-115 |
| `normalizeSnapshot` | drops `wallpaper`, `wallpaperDim`, `palette`, `material`; an invalid `themeMode` → `legacyThemeMode`; a missing `themeMode` with a `surface` → `themeModeFromSurface`; drops `surface`; a non-boolean `reduceTransparency` → `false` | `src/lib/account/normalize.ts:181-210` |
| Store migrations | v<8: `surface = "white"` (looks reset once); v<12: `themeMode = themeModeFromSurface(surface)`, `surface` deleted; v<13: `reduceTransparency = false`; v<15: wallpaper fields deleted; v<16: `themeMode = legacyThemeMode(themeMode)`, `palette` and `material` deleted | store.ts:2032-2087 |
| Rehydration | invalid id → default | store.ts:2137 |

The pre-paint script and `themeModeFromSurface` disagree on an unrecognised old surface: the script paints Dark, the function returns Lavender. Only data from before store v12 can carry a bare surface, so this is an edge case, but a native client should follow `themeModeFromSurface`, because that is what ends up stored and synced.

Retired choices, for reference (theme.ts:19-24; `src/lib/account/scope.ts:32-39`): Blue Glass, Auto, the five surfaces, colour palettes, the Liquid Glass material and wallpapers. Their old keys (`upsc-chronicle-surface`, `-palette`, `-material`, `-wallpaper`, `-wallpaper-dim`) are no longer read, only removed on sign-out.

Stale comments: `normalize.ts:197` ("Two themes, Light and Dark") and `store.ts:153` ("Light or Dark") predate the current seven themes.

## 4. Where the preference is stored and synced

**In memory and on the device**

| Item | Value | Source |
|---|---|---|
| Store fields | `themeMode: ThemeMode`; `reduceTransparency: boolean` | store.ts:152-156 |
| Setters | `setThemeMode(m)`: `applyThemeMode(m, { animate: true })`, `writeAppearance("theme", m)`, `set({ themeMode: m })`. `setReduceTransparency(v)`: `applyTransparency(v, { animate: true })`, `writeAppearance("transparency", v ? "reduced" : "auto")`, `set(…)` | store.ts:647-656 |
| Persisted store | the whole zustand store under `upsc-chronicle-store:<accountId>` | scope.ts:4, 16; store.ts:629-2148 |
| Pre-paint keys | `upsc-chronicle-theme:<accountId>` = the `ThemeMode` id; `upsc-chronicle-transparency:<accountId>` = `reduced` or `auto` | `writeAppearance`, scope.ts:178-183; read by layout.tsx:104-118 |
| Account id | the Supabase user id from `localStorage['upsc-chronicle-auth']` (`src/lib/supabase.ts:18`), or `local` when cloud sync is not configured | layout.tsx:99-103; scope.ts:19-20 |
| Written | on every change (setters), on rehydration (store.ts:2141-2142) and when a synced snapshot is applied (store.ts:669-676) | |
| Removed | on full sign-out, with the other per-account keys | scope.ts:23-29, 170 |

**Synced with the account**

- `SNAPSHOT_KEYS` includes `"themeMode"` and `"reduceTransparency"` (store.ts:481-517, entries at 507-508), so both are part of the snapshot the sync engine uploads.
- Server storage: table `chronicle_state`, column `data` (the snapshot object). Paths: `chronicle_state.data.themeMode` and `chronicle_state.data.reduceTransparency`. Saved through RPC `chronicle_save` with `p_data`, `p_base_version`, `p_schema`, `p_device` (`src/lib/sync/supabase-transport.ts:181-193`); read with `.from("chronicle_state").select("user_id, data, version, updated_at, schema_version")` (supabase-transport.ts:162-178). The schema number is `STORE_VERSION = 19` (store.ts:534). The e2e tests read the same paths (`tests/e2e/accounts.e2e.mjs:710-711, 1008-1009, 1035, 1042`).
- Incoming snapshots go through `normalizeSnapshot`, then the theme is written to the pre-paint keys and applied without animation (store.ts:658-679).
- Conflicts: the three-way merge keeps a change made on only one device; if both devices changed `themeMode` differently, this device's value is kept and the other is reported as a conflict (`src/lib/sync/merge.ts:172-177, 228-230`).

**Reduce transparency preference**

- Stored as `reduceTransparency: boolean` (store.ts:155-156), default `false` (store.ts:634), synced in the same snapshot (store.ts:508), cached for pre-paint as `reduced` / `auto` (store.ts:654).
- On screen it is the attribute `data-transparency="reduced"` on `<html>` (theme.ts:121-128).
- Independently, the CSS also honours the device setting `@media (prefers-reduced-transparency: reduce)` (globals.css:2130-2183) with identical values. The device setting is not stored and does not change the switch.
- UI: Appearance, "Reduce transparency" with the description "Nearly solid panels and no blur, in any theme, for easier reading. Devices that ask for less transparency get this automatically." and a `Switch` (appearance.tsx:110-119).
- Native suggestion: keep the stored flag as the app setting and combine it with the OS flag (React Native's `AccessibilityInfo.isReduceTransparencyEnabled()` on iOS is the obvious counterpart; verify against the RN version used). The values to apply are in `DESIGN_SPECIFICATION.md` §2.4 and §3.2.

## 5. The four retired themes

At the baseline, Aurora Jade, Royal Porcelain, Dreamscape and Emerald Liquid Glass were valid `ThemeMode` ids that a web user could pick, so a synced snapshot can still carry them. They were defined in:

- `globals.css:437-596`, `2113-2120` and `2168-2175`
- `src/app/emerald-liquid-glass.css` (the whole file)
- `bottom-nav.module.css:16-18` and `39-88`
- `public/offline.html:65-121`

**Decision (product owner, 2026-12-01).** Keep only Lavender (the default), Light and Dark, and drop the other four. PR #88 removes them from the web. Their values were never extracted for native.

**Rule, the same on web and native.** A saved value of a retired theme means the default, **Lavender**, wherever it comes from:

- `legacyThemeMode()`, which also covers the cloud (`normalizeSnapshot`) and upgrades (`migrate`)
- this device's saved store: rehydration writes `lavender` back, so the picker marks it and the account syncs it
- the pre-paint script and the offline page

`surfaceFor()` and `applyThemeMode()` fall back to Lavender for any value no theme has. The native app reads saved values with the same `legacyThemeMode()` (`src/lib/design/native-theme.ts`). Legacy values (`blue`, `system`, bare surfaces) mean what §3 says.

## 6. How theme switching is animated

| Aspect | Value | Source |
|---|---|---|
| Trigger | only a change the person makes (`animate: true` from the store setters); pre-paint, hydration, sync and sign-out switch instantly | store.ts:648, 653; theme.ts:134-145 |
| Window | `data-appearance-switching` on `<html>` for 450 ms | theme.ts:111-115 |
| What eases | `background-color, border-color, box-shadow, color, fill, stroke, -webkit-backdrop-filter, backdrop-filter` on every element and pseudo-element | globals.css:2188-2194 |
| Duration and curve | `0.4s`, `cubic-bezier(0.22, 1, 0.36, 1)` | globals.css:2192-2193 |
| What does not ease | `background-image` (backdrop gradients, sheens, glints) swaps at once | not in the list at globals.css:2191 |
| Reduced motion | the global rule shortens transitions to `0.01ms` | globals.css:2197-2205 |
| Theme colour bar | `<meta name="theme-color">` changes at once when `data-surface` changes | theme-color-sync.tsx:39-43 |

The Appearance picker itself: a radio group in two columns (three from 640px), each option a card with a live miniature of the theme drawn in that theme's tokens; the chosen card has `border-accent ring-1 ring-accent/40` and a check badge `h-5 w-5 rounded-full bg-accent text-accent-fg` (appearance.tsx:29-50, 77-104). The dialog is titled "Appearance" with "Personalise how your chronicle looks. Saved with your account." (appearance.tsx:166-167). After PR #88 the web picker lists Light, Dark and Lavender, and the native picker lists the same three.

## 7. Status per native theme

| Theme | Tokens extracted | Native implemented | Visually verified |
|---|---|---|---|
| Light (`light`, `white`) | Yes (`DESIGN_SPECIFICATION.md` §2.1, §2.4, §2.6, §6) | No | No |
| Dark (`dark`, `black`) | Yes (§2.2, §2.4, §2.6, §6) | No | No |
| Lavender (`lavender`, `lavender`) | Yes (§2.3, §2.4, §2.6, §6) | No | No |
