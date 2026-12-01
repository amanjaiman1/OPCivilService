# DoOrDie web app: design specification for the React Native reproduction

Source: `OPCivilService` at `d6489259b5d8560850c56dc808f55caf1d4451e0` (branch `feat/phase-05-native-exact-parity`, the same commit as `main`). This is a read-only analysis. No file was changed, nothing was installed and no build was run.

Scope: the three themes the native app keeps.

| Native theme | `ThemeMode` id | `data-surface` value |
|---|---|---|
| Light | `light` | `white` |
| Dark | `dark` | `black` |
| Lavender (default) | `lavender` | `lavender` |

The baseline also had four more themes. They were retired on 2026-12-01 (PR #88), so the product now has these three on the web too. §1.5 records them as they were. Theme ids, storage, sync and how retired values are read are in `THEME_PARITY.md`.

## 0. How to read this document

**Citations.** `file:line` or `file:start-end`, always at the baseline commit `d6489259`. PR #88 removed the retired themes' blocks, so later line numbers in `globals.css`, `bottom-nav.module.css`, `theme.ts`, `appearance.tsx`, `layout.tsx` and `store.ts` have moved since. Open a citation at `https://github.com/amanjaiman1/OPCivilService/blob/d6489259b5d8560850c56dc808f55caf1d4451e0/<path>#L<line>`. The token values for the three themes are unchanged: the token generator's output is identical before and after PR #88. Short prefixes:

| Prefix | File |
|---|---|
| `g:` | `src/app/globals.css` (2270 lines) |
| `elg:` | `src/app/emerald-liquid-glass.css` |
| `bn:` | `src/components/layout/bottom-nav.module.css` |
| `ct:` | `src/components/capture/capture-trigger.module.css` |
| `eo:` | `src/components/ui/entry-edit-outline.module.css` |
| `tw:` | `tailwind.config.ts` |

Other files are cited by path.

**Values.** Every value is copied from source. "Resolved" means:

- each `var(--x)` is replaced by the theme's own value of `--x`. Theme tokens are declared on `<html>`, so a token that references another token (for example `--nav-active-fg: rgb(var(--paper))`) is computed once on `<html>` and inherited already resolved;
- `calc()` on plain numbers is evaluated (for example `calc(0.85 * 0.8)` → `0.68`);
- `color-mix()` is computed with the CSS Color 5 rule (sRGB, premultiplied alpha). Channels are shown to 2 decimals and alpha to 4, and these cells are marked *computed*. Browsers keep more precision and quantise at paint;
- Tailwind's placeholder shadow layers `0 0 #0000` (unset ring and shadow variables) are left out of resolved shadow lists, because they draw nothing.

Nothing else is rounded. Generated tables were produced by a script that parses the CSS line by line, so the literal values are exact copies.

**Build output used as evidence.** The checkout contains a pre-existing, git-ignored build (`.next/static/css/98207f9a16424f51.css` for app CSS, `.next/static/css/be5e61dd31e99604.css` for fonts, both dated Dec 1 09:45). I did not create it. I used it only to confirm what Tailwind 3.4.19 generates from this config and in which order. Wherever source and build could disagree, the source is the reference. For every rule checked they agree.

**React Native baseline assumed** (from the brief): RN 0.88 supports web-syntax `boxShadow` (including `inset` and several layers), `backgroundImage` with `linear-gradient()` and `radial-gradient()`, `filter` (Android: blur, saturate and others; iOS: only brightness and opacity) and `mixBlendMode`. It has no `backdrop-filter` (needs a native blur view), no CSS `var()`, no `conic-gradient()` and no masks. Each material in §6 lists what falls outside that baseline.

---

## 1. Source map

### 1.1 Which file owns which tokens

| File | What it owns |
|---|---|
| `src/lib/types.ts:16` | `ThemeMode` union: `"light" \| "dark" \| "lavender" \| "aurora-jade" \| "royal-porcelain" \| "dreamscape" \| "emerald-liquid-glass"` |
| `src/lib/theme.ts` | mode → surface map `THEME_SURFACES` (32-40), `DEFAULT_THEME_MODE = "lavender"` (49), `THEME_MODES` labels and hints (57-65), legacy mapping (87-99), `applyThemeMode` (134-145), `applyTransparency` (121-128), the 450 ms switching window (111-115) |
| `src/app/layout.tsx` | font loading through `next/font/google` (17-30), the pre-paint script (95-123), the server default `data-surface="lavender"` (140), the font variables on `<body>` (145-147), the viewport `themeColor` (78) |
| `src/app/globals.css` | every theme token: base tokens (57-354), liquid-glass button tokens (366-433), web-only themes (437-596), phone blur values (599-606); quiet-text and Dark wash rules (618-688); animations (690-1352); base type (1354-1440); `@layer components` (1442-1602); `@layer utilities` (1604-1641); public-site prose (1643-1749); materials (1751-2046); fallbacks and Reduce transparency (2048-2183); appearance switching (2185-2194); reduced motion (2196-2205); progress (2207-2246); dock metrics (2249-2263); capture dialog height (2265-2270) |
| `src/app/emerald-liquid-glass.css` | the web-only Emerald Liquid Glass theme. Every selector is scoped to `[data-surface="emerald-liquid-glass"]` (elg:2-267), so no rule in it affects Light, Dark or Lavender |
| `tailwind.config.ts` | breakpoints (14-21), colour names → CSS variables (23-51), font families (52-63), letter spacing (64-67), radius (69-75), box shadows (76-85), background images (86-99), keyframes (103-148) and animations (149-162) |
| `postcss.config.mjs` | only `tailwindcss` (3-5). No autoprefixer, so no vendor prefixes are added beyond those written by hand |
| `src/components/layout/bottom-nav.module.css` | dock tokens `--dock-*` for Light and Lavender (bn:14-37) and the web-only themes; dock, lens and badge geometry (bn:7-287) |
| `src/components/capture/capture-trigger.module.css` | the dock's centre "Log entry" button (ct:1-47) |
| `src/components/ui/entry-edit-outline.module.css` | the animated outline on a section being edited (eo:1-53) |
| `src/components/pwa/theme-color-sync.tsx` | `<meta name="theme-color">` = hex of `--ink` (12-48) |
| `src/components/pwa/theme-mode-sync.tsx` | re-applies the stored theme after hydration (16-25) |
| `src/lib/store.ts`, `src/lib/account/scope.ts`, `src/lib/account/normalize.ts` | the stored preference, its per-account keys and its normalisation (see `THEME_PARITY.md`) |
| `public/offline.html` | the service worker's offline page with a hand-copied subset of tokens (offline.html:18-121). The copy is not identical (fewer backdrop layers, different `--quiet`), so it must not be used as a token source |
| `docs/design-system.md` | narrative guide. Partly out of date: it describes a bottom dock "with the four most used pages and More" (design-system.md:263), while the current dock holds Home, Log entry and Help (`bottom-nav.tsx:86-117`). Source wins |

Other CSS modules exist but sit outside the requested scope: `src/components/journal/feeling-sliders.module.css` (uses `font-weight: 650`, lines 9 and 55) and `src/components/marketing/mobile-site-menu.module.css` (public site).

### 1.2 How a theme is applied

**Attributes on `<html>`**

| Attribute | Values | Set by | Read by |
|---|---|---|---|
| `data-surface` | `white`, `black`, `lavender` (plus web-only surfaces) | server default `lavender` (layout.tsx:140); pre-paint script (layout.tsx:116, 120); `applyThemeMode` (theme.ts:138-141) | every theme block in `g:` and the dock tokens (`bn:14-18`, keyed on `html[data-surface=…]` only) |
| `data-theme-mode` | the `ThemeMode` id | layout.tsx:117; theme.ts:142 | no CSS. Only the e2e tests read it (`tests/e2e/accounts.e2e.mjs:1078`, `1310`) |
| `data-transparency` | `reduced`, or absent | layout.tsx:118; theme.ts:126-127 | `g:2074-2129`, `bn:175-179` |
| `data-appearance-switching` | present (empty) for 450 ms | theme.ts:111-115 | `g:2188-2194` |
| `data-quick-actions-dock` | `"true"` while the dock is shown | `bottom-nav.tsx:31-36` | `g:2254-2256` (defines `--bottom-nav-h`) |

The theme blocks match `[data-surface="…"]` on any element, not only `<html>`. That is how Appearance draws a miniature of each theme in its own colours (`appearance.tsx:29-50`, `tour/demos.tsx:1180-1201`). The dock tokens only follow `<html>`.

**Pre-paint script** (`layout.tsx:95-123`, inlined first in `<head>` at layout.tsx:142):

1. Account id: `'local'` when the Supabase environment variables are absent (layout.tsx:92-94, 99); otherwise `JSON.parse(localStorage['upsc-chronicle-auth']).user.id`, or none (layout.tsx:100-103).
2. `get(k)` reads `localStorage['upsc-chronicle-' + k + ':' + id]` (layout.tsx:104).
3. `mode = get('theme')`. If empty, an old `surface` key is read: `'white'` → `light`, any other value → `dark`, nothing → `lavender` (layout.tsx:110-111).
4. `'system'` → `dark` or `light` from `(prefers-color-scheme: dark)`; `'blue'` → `light`; anything unknown → `lavender` (layout.tsx:112-115).
5. Sets `data-surface` and `data-theme-mode`, and `data-transparency="reduced"` when `get('transparency') === 'reduced'` (layout.tsx:116-118).
6. On any exception it sets only `data-surface="lavender"` (layout.tsx:119-121).

**At runtime** `applyThemeMode` and `applyTransparency` (theme.ts:121-145) are called by the store setters with `animate: true` (`src/lib/store.ts:647-656`), on rehydration (store.ts:2136-2143), when a synced snapshot arrives (store.ts:666-676), by `ThemeModeSync` once data has hydrated (`theme-mode-sync.tsx:20-22`) and on sign-out, which returns to Lavender with transparency off (`src/lib/account/session.ts:113-118`).

**System bars.** The viewport `themeColor` is `#f7f6fc` (layout.tsx:78). `ThemeColorSync` rewrites `<meta name="theme-color">` to the hex of `--ink` whenever `data-surface` changes (`theme-color-sync.tsx:16-43`): Light `#d6eefb`, Dark `#000000`, Lavender `#f7f6fc`.

**Inert configuration.** `darkMode: ["class", '[data-theme="dark"]']` (tw:4) never activates. Nothing sets `data-theme` or a `.dark` class, and no `dark:` utility is used in `src` (0 matches).

### 1.3 How Tailwind classes map to CSS variables

Every colour name is an RGB triplet variable with an alpha slot (tw:26-50):

| Tailwind colour | Expression | Tailwind colour | Expression |
|---|---|---|---|
| `ink` | `rgb(var(--ink) / <alpha-value>)` | `positive` | `rgb(var(--positive) / <alpha-value>)` |
| `card` | `rgb(var(--card) / <alpha-value>)` | `warning` | `rgb(var(--warning) / <alpha-value>)` |
| `card-2` | `rgb(var(--card-2) / <alpha-value>)` | `danger` | `rgb(var(--danger) / <alpha-value>)` |
| `paper` | `rgb(var(--paper) / <alpha-value>)` | `info` | `rgb(var(--info) / <alpha-value>)` |
| `line` | `rgb(var(--line) / <alpha-value>)` | `bloom-1` … `bloom-6` | `rgb(var(--bloom-N) / <alpha-value>)` |
| `scrim` | `rgb(var(--scrim) / <alpha-value>)` | `background` (legacy) | `rgb(var(--ink) / <alpha-value>)` |
| `accent` | `rgb(var(--accent) / <alpha-value>)` | `foreground` (legacy) | `rgb(var(--paper) / <alpha-value>)` |
| `accent-fg` | `rgb(var(--accent-fg) / <alpha-value>)` | | |

`--accent-2`, `--accent-ink`, `--shadow`, `--selection`, `--vivid-*` and `--aura-*` have no Tailwind colour. They are reached through CSS rules, inline styles or arbitrary values.

Compiled forms (from the build):

| Class | Compiled declaration |
|---|---|
| `text-paper` | `--tw-text-opacity:1;color:rgb(var(--paper)/var(--tw-text-opacity,1))` |
| `text-paper/60` | `color:rgb(var(--paper)/.6)` |
| `bg-card` | `--tw-bg-opacity:1;background-color:rgb(var(--card)/var(--tw-bg-opacity,1))` |
| `bg-paper/[0.03]` | `background-color:rgb(var(--paper)/.03)` |
| `border-line` | `--tw-border-opacity:1;border-color:rgb(var(--line)/var(--tw-border-opacity,1))` |
| `ring-accent/45` (as `focus-visible:`) | `--tw-ring-color:rgb(var(--accent)/0.45)` |
| `fill-accent` | `fill:rgb(var(--accent)/1)` |
| `stroke-paper/30` | `stroke:rgb(var(--paper)/.3)` |
| `bg-[var(--nav-active)]` | `background-color:var(--nav-active)` |

So `X-name/NN` is always `rgb(var(--name) / 0.NN)`. The opacity steps allowed are 0 to 100 in steps of 5 (`scripts/check-opacity-utilities.mjs:19-21`). An off-scale step such as `/12` emits no CSS at all (script lines 5-10). Arbitrary values `/[0.xx]` are always allowed (script line 12).

**Cascade order.** `globals.css` opens with `@tailwind base; @tailwind components; @tailwind utilities;` (g:1-3) and has no `@tailwind variants`. Tailwind therefore emits base, then components (including `@layer components` from g:1442-1602), then plain utilities (including `@layer utilities` from g:1604-1641), then the rest of `globals.css` in file order, and appends every variant utility (`hover:`, `focus:`, `focus-visible:`, `active:`, `disabled:`, `group-hover:`, `placeholder:`, `sm:`, `lg:` …) after the end of `globals.css`. In the build the last `globals.css` rule (`--quick-actions-height`, g:2249) sits at byte 97649 and the first variant utility (`.placeholder\:text-paper\/25::placeholder`) at byte 98320. `docs/design-system.md:462-467` describes the same trap.

Two consequences follow. A plain utility loses to a later `globals.css` rule of equal specificity, which is how the materials repaint `bg-card`, `shadow-soft`, `text-accent` and the rest. A variant utility beats a `globals.css` rule of equal specificity, which is why hover and focus colours win.

**Utilities whose meaning `globals.css` changes**

| Utility as written | What it paints | Rule |
|---|---|---|
| `text-accent` (no opacity, no variant) | `rgb(var(--accent-ink))` | g:632-634 |
| `hover:text-accent`, `text-accent/NN` | `rgb(var(--accent) …)` (not overridden) | Tailwind |
| `text-paper/25` … `/55` | `rgb(var(--paper) / var(--quiet))` in every theme | g:618-628 |
| `text-paper/60`, `/65` | `rgb(var(--paper) / var(--quiet))` on Light and Lavender only | g:629-631 |
| `text-paper/25` … `/65` inside `<main>`, not inside a card or `.on-media`, Light and Lavender | `rgb(var(--paper) / var(--quiet-canvas))` | g:637-655 |
| `placeholder:text-paper/25` … `/40` on `input`, `textarea` | `rgb(var(--paper) / var(--quiet))` | g:659-666 |
| `fill-paper/30`, `fill-paper/35` (chart labels) | `rgb(var(--paper) / var(--quiet))` | g:668-670 |
| `stroke-paper/[0.06]` (gridlines, donut track) | `rgb(var(--paper) / var(--gridline))` | g:671-673 |
| Dark only: `bg-paper/[0.02]`, `bg-paper/[0.03]` | `rgb(var(--paper) / 0.045)` | g:677-679 |
| Dark only: `bg-paper/[0.04]` | `rgb(var(--paper) / 0.06)` | g:680-682 |
| Dark only: `hover:bg-paper/[0.05]`, `hover:bg-paper/[0.06]` | `rgb(var(--paper) / 0.09)` on hover | g:683-685 |
| Dark only: `border-paper/[0.06]`, `border-paper/[0.08]` | `rgb(var(--paper) / 0.12)` | g:686-688 |
| `bg-card`, `bg-card/60`, `/80`, `/85`, `/95` | the glass panel, inner surface or overlay (§6.5-6.7) | g:1832-1878 |
| `shadow-soft` | `--tw-shadow: var(--glass-drop)` | g:1865-1867 |
| `shadow-lift` | `--tw-shadow: var(--glass-drop-lift)` | g:1868-1870 |
| `bg-accent` | adds `--glass-gloss` and a lit top edge; on `button`/`a` the tinted glass (§6.11, §6.15) | g:1923-1930, 2008-2016 |
| `inset-panel`, `bg-card-2` | inner glass tint | g:1859-1862 |
| buttons and links with `lg-clear`, `glass-ghost`, or `border-line` + `rounded-full` (or `rounded-lg`/`rounded-xl` + centred content) | clear liquid glass (§6.12) | g:1954-1974 |
| `bg-scrim/40`, `/45`, `/50` under Reduce transparency | `rgb(var(--scrim) / 0.62)` | g:2127-2129, 2180-2182 |

### 1.4 Cascade outcomes that differ from what the source comments say

These are what the browser actually renders. Each was traced through specificity and the build's rule order. The native app should copy the rendered result unless the product owner decides otherwise.

1. **`shadow-accent` draws the accent at full opacity, not at `--accent-glow`.** `shadow-accent` is both a box-shadow utility (tw:83) and a shadow-colour utility generated from `colors.accent` (tw:35). Tailwind emits both, colour last. Build: `.shadow-accent{--tw-shadow:0 10px 26px -12px rgb(var(--accent)/var(--accent-glow,0.55));--tw-shadow-colored:0 10px 26px -12px var(--tw-shadow-color)}` followed by `.shadow-accent{--tw-shadow-color:rgb(var(--accent)/1);--tw-shadow:var(--tw-shadow-colored)}`. The resolved glow is `0 10px 26px -12px rgb(var(--accent) / 1)`: Light `rgb(14 107 196 / 1)`, Dark `rgb(245 245 245 / 1)`, Lavender `rgb(108 92 231 / 1)`. The comment at tw:81-82 ("barely any under Dark's white buttons") describes the intent, not the result. `shadow-accent` appears 25 times in `src`, including the primary `Button`, the selected `RatingPicker` pips and the `Segmented` pill. `--accent-glow` still applies where it is written out by hand: the avatar (`ui/avatar.tsx:30`), progress glows (`ui/progress.tsx:35-36`) and `.btn-primary` (g:1587, unused).
2. **A hovered `Card hover` loses its rim and outline.** `hover:shadow-lift` is a variant, so its `box-shadow: var(--tw-ring-offset-shadow,0 0 #0000), var(--tw-ring-shadow,0 0 #0000), var(--tw-shadow)` and its `--tw-shadow` (the config value from tw:79) come after, and beat, both the panel's box-shadow (g:1835-1840) and the glass override `:is(.shadow-lift, .hover\:shadow-lift:hover)` (g:1868-1870; same specificity 0,2,0, earlier). Rendered hover shadow: `0 1px 2px rgb(var(--shadow) / 0.05), 0 24px 48px -24px rgb(var(--shadow) / 0.26)` and nothing else. At rest the card has its rim, outline and `--glass-drop` (§6.5).
3. **Focus rings replace glass shadows.** `focus-visible:ring-2` (and `focus:ring-4` on fields) sets `box-shadow` at specificity 0,2,0, after the glass rules. On a `.lg-clear` button (0,1,0) or `:is(button,a,summary):where(…)` rule (0,1,1), keyboard focus replaces `--lg-shadow` with the ring. The tinted rule `:is(button, a).bg-accent:not([role="switch"])` (0,2,1) keeps its rims and adds the ring through `--tw-ring-*`.
4. **A focused text field is the solid card colour.** `fieldBase` includes `focus:bg-card` (`ui/form.tsx:25`). That variant (0,2,0, later) beats `.field:is(:focus, :focus-visible)` (g:1911-1913, 0,2,0, earlier). Focused fields paint `rgb(var(--card) / 1)`, not `--glass-field-focus-a`, and the ring `0 0 0 4px rgb(var(--accent) / 0.1)` (or `/0.3` for keyboard focus) replaces the field's inset shadow.
5. **An unchecked `Switch` is clear glass.** The off state uses `border-line` and `rounded-full` on a `<button>` (`ui/switch.tsx:32-35`), which matches g:1955 and g:1968 (neither excludes `[role="switch"]`). It paints `--lg-fill`, `--lg-sheen`, `--lg-shadow` and `--lg-border`, not `bg-paper/[0.08]`. The comment at g:1946-1947 says switches are left alone; only the quiet-icon rule (g:1978) and the tinted rule (g:2008) exclude them.
6. **Buttons inside the page never blur.** `.app-stage { --lg-blur: none; }` (g:1804-1806) applies to everything inside `<main>`. Clear-glass buttons blur only in the shell (top bar, rail, sidebar, drawer) and in portalled layers (dialogs, menus, toasts and tooltips render into `<body>`, outside the stage).
7. **The dock's house glyph.** `.house { fill: currentColor }` fills both paths of lucide `House`. The door is the first path (`node_modules/lucide-react/dist/esm/icons/house.mjs`, path `M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8`) and gets `stroke: var(--dock-edge)` (bn:229). By SVG paint order the outline path, drawn second and filled, covers the door, so the glyph should read as a solid house. This needs visual confirmation in a browser before the native icon is drawn.
8. **`.lg-lens` is unused.** g:2038-2046 says it is the Daily Capture tab lens, but no component uses the class. The selected capture tab is `bg-card text-accent shadow-soft ring-1 ring-line` (`capture/capture-workspace.tsx:995-997`), an inner glass surface inside the dialog.

### 1.5 Retired themes (not extracted)

These four were on the web at the baseline. PR #88 removes them, and a saved value of any of them now opens as Lavender on the web and in the native app. The table records where they were defined at `d6489259`.

| Id | Label | Surface | Defined in |
|---|---|---|---|
| `aurora-jade` | Aurora Jade | `aurora-jade` | theme.ts:36, 61; g:437-466, 530-588; g:2113-2120, 2168-2175; bn:16 |
| `royal-porcelain` | Royal Porcelain | `royal-porcelain` | theme.ts:37, 62; g:468-497, 530-588; g:2113-2120, 2168-2175; bn:17 |
| `dreamscape` | Dreamscape | `dreamscape` | theme.ts:38, 63; g:499-528, 530-596; g:2113-2120, 2168-2175; bn:18 |
| `emerald-liquid-glass` | Emerald Liquid Glass | `emerald-liquid-glass` | theme.ts:39, 64; `src/app/emerald-liquid-glass.css` (whole file); bn:39-88 |

Shared rules that these themes override, so a generator must not pick them up for the native three: `[data-surface="emerald-liquid-glass"]` re-declares every base token (elg:2-98) and restyles buttons, fields, switches, tracks and focus outlines for that surface only (elg:101-267). The `:is(aurora-jade, royal-porcelain, dreamscape)` group re-declares the shell, stage, nav, glass and `--lg-*` tokens (g:530-588). None of these selectors can match `white`, `black` or `lavender`.

---

## 2. Per-theme custom properties

Each of the three themes declares the same 80 custom properties plus `color-scheme`, split over two blocks:

| Theme | Token block | Liquid-glass button block |
|---|---|---|
| Light | `:root, [data-surface="white"]` g:57-154 | `:root, [data-surface="white"]` g:366-388 |
| Dark | `[data-surface="black"]` g:171-254 | `[data-surface="black"]` g:390-410 |
| Lavender | `[data-surface="lavender"]` g:272-354 | `[data-surface="lavender"]` g:412-433 |

Light's blocks also match `:root`, which is `<html>` itself, so Light's values sit under every theme. Dark and Lavender re-declare every one of the 80 properties (checked by script: none is missing from either), so nothing from Light shows through in them.

Kinds used in the tables:

- **RGB triplet**: three space-separated integers, never used bare. The CSS always wraps it as `rgb(var(--x))` or `rgb(var(--x) / α)`, so a native token must keep the triplet and the alpha separate. The hex column is the exact conversion of the triplet; alpha is never folded into it.
- **alias**: `var(--other)`, resolving to another triplet.
- **number**: an alpha or a scale factor used inside `rgb(… / var(--x))` or `calc()`.
- **colour**, **image layer(s)**, **box-shadow list**, **backdrop-filter**, **keyword**: complete CSS values.

### 2.1 Light (`data-surface="white"`)

81 declarations (80 custom properties and `color-scheme`).

| Variable | Kind | Literal value | Resolved | Hex | Line |
|---|---|---|---|---|---|
| `--ink` | RGB triplet | `214 238 251` |  | #d6eefb | 60 |
| `--card` | RGB triplet | `255 255 255` |  | #ffffff | 61 |
| `--card-2` | RGB triplet | `240 248 254` |  | #f0f8fe | 62 |
| `--paper` | RGB triplet | `22 49 71` |  | #163147 | 63 |
| `--line` | RGB triplet | `196 222 240` |  | #c4def0 | 64 |
| `--shadow` | RGB triplet | `32 88 132` |  | #205884 | 66 |
| `--scrim` | RGB triplet | `12 36 58` |  | #0c243a | 67 |
| `--wash` | number | `1` |  |  | 68 |
| `--aura-1` | RGB triplet | `100 188 235` |  | #64bceb | 69 |
| `--aura-2` | RGB triplet | `22 133 229` |  | #1685e5 | 70 |
| `--accent` | RGB triplet | `14 107 196` |  | #0e6bc4 | 71 |
| `--accent-2` | RGB triplet | `86 178 245` |  | #56b2f5 | 73 |
| `--accent-fg` | RGB triplet | `255 255 255` |  | #ffffff | 74 |
| `--accent-ink` | RGB triplet | `10 88 166` |  | #0a58a6 | 78 |
| `--accent-glow` | number | `0.6` |  |  | 79 |
| `--selection` | RGB triplet | `22 133 229` |  | #1685e5 | 80 |
| `--positive` | RGB triplet | `5 116 68` |  | #057444 | 82 |
| `--warning` | RGB triplet | `160 82 0` |  | #a05200 | 83 |
| `--danger` | RGB triplet | `196 43 43` |  | #c42b2b | 84 |
| `--info` | RGB triplet | `3 98 150` |  | #036296 | 85 |
| `--vivid-up` | RGB triplet | `36 183 107` |  | #24b76b | 87 |
| `--vivid-down` | RGB triplet | `239 85 79` |  | #ef554f | 88 |
| `--bloom-1` | RGB triplet | `22 133 229` |  | #1685e5 | 91 |
| `--bloom-2` | RGB triplet | `100 188 235` |  | #64bceb | 92 |
| `--bloom-3` | RGB triplet | `124 108 240` |  | #7c6cf0 | 93 |
| `--bloom-4` | RGB triplet | `36 183 107` |  | #24b76b | 94 |
| `--bloom-5` | RGB triplet | `242 169 59` |  | #f2a93b | 95 |
| `--bloom-6` | RGB triplet | `239 108 156` |  | #ef6c9c | 96 |
| `--quiet` | number | `0.7` |  |  | 99 |
| `--quiet-canvas` | number | `0.74` |  |  | 100 |
| `--gridline` | number | `0.1` |  |  | 101 |
| `--backdrop` | image layer(s) | `radial-gradient(64% 54% at 22% -12%, rgb(255 255 255 / 0.95), transparent 68%), radial-gradient(38% 62% at -6% 58%, rgb(100 188 235 / 0.62), transparent 72%), radial-gradient(44% 44% at 104% 6%, rgb(186 226 250 / 0.9), transparent 70%), radial-gradient(50% 44% at 68% 58%, rgb(255 255 255 / 0.32), transparent 72%), radial-gradient(56% 50% at 94% 106%, rgb(122 196 240 / 0.46), transparent 72%), radial-gradient(46% 40% at 16% 104%, rgb(160 222 248 / 0.5), transparent 72%), linear-gradient(165deg, rgb(226 243 253) 0%, rgb(211 236 251) 55%, rgb(198 230 249) 100%)` |  |  | 102 |
| `--shell-bg` | colour | `rgb(255 255 255 / 0.42)` |  |  | 110 |
| `--shell-border` | colour | `rgb(255 255 255 / 0.78)` |  |  | 111 |
| `--shell-shadow` | box-shadow list | `inset 0 1px 0 rgb(255 255 255 / 0.9), 0 0 0 1px rgb(32 88 132 / 0.04), 0 20px 44px -26px rgb(32 88 132 / 0.34)` |  |  | 112 |
| `--shell-filter` | backdrop-filter | `blur(24px) saturate(1.5)` |  |  | 113 |
| `--stage-bg` | colour | `rgb(255 255 255 / 0.28)` |  |  | 114 |
| `--stage-border` | colour | `rgb(255 255 255 / 0.62)` |  |  | 115 |
| `--stage-shadow` | box-shadow list | `inset 0 1px 0 rgb(255 255 255 / 0.75), 0 24px 60px -38px rgb(32 88 132 / 0.34)` |  |  | 116 |
| `--stage-image` | none | `none` |  |  | 117 |
| `--drawer-bg` | colour | `rgb(244 250 255 / 0.94)` |  |  | 119 |
| `--drawer-border` | colour | `rgb(255 255 255 / 0.8)` |  |  | 120 |
| `--nav-hover` | colour | `rgb(255 255 255 / 0.46)` |  |  | 121 |
| `--nav-active` | colour | `rgb(255 255 255 / 0.86)` |  |  | 122 |
| `--nav-active-fg` | colour | `rgb(var(--paper))` | `rgb(22 49 71)` |  | 123 |
| `--nav-active-ring` | colour | `rgb(255 255 255 / 0.95)` |  |  | 124 |
| `--glass-tint` | RGB triplet | `255 255 255` |  | #ffffff | 129 |
| `--glass-inner-tint` | RGB triplet | `255 255 255` |  | #ffffff | 130 |
| `--glass-edge` | RGB triplet | `255 255 255` |  | #ffffff | 131 |
| `--glass-panel-a` | number | `0.6` |  |  | 132 |
| `--glass-inner-a` | number | `0.5` |  |  | 133 |
| `--glass-chrome-a` | number | `0.42` |  |  | 134 |
| `--glass-overlay-a` | number | `0.9` |  |  | 135 |
| `--glass-field` | RGB triplet | `255 255 255` |  | #ffffff | 136 |
| `--glass-field-a` | number | `0.62` |  |  | 137 |
| `--glass-field-focus-a` | number | `0.94` |  |  | 138 |
| `--glass-field-border` | alias | `var(--paper)` | `22 49 71` | #163147 | 139 |
| `--glass-field-border-a` | number | `0.14` |  |  | 140 |
| `--glass-edge-a` | number | `0.85` |  |  | 141 |
| `--glass-rim-a` | number | `0.95` |  |  | 142 |
| `--glass-outline` | alias | `var(--shadow)` | `32 88 132` | #205884 | 143 |
| `--glass-outline-a` | number | `0.06` |  |  | 144 |
| `--glass-sheen` | image layer(s) | `linear-gradient(180deg, rgb(255 255 255 / 0.5) 0%, rgb(255 255 255 / 0.12) 36%, rgb(255 255 255 / 0) 62%, rgb(214 236 252 / 0.22) 100%)` |  |  | 145 |
| `--glass-glint` | image layer(s) | `radial-gradient(90% 60% at 0% 0%, rgb(255 255 255 / 0.3), rgb(255 255 255 / 0) 60%)` |  |  | 146 |
| `--glass-gloss` | image layer(s) | `linear-gradient(180deg, rgb(255 255 255 / 0.24), rgb(255 255 255 / 0) 58%)` |  |  | 147 |
| `--glass-inner-image` | none | `none` |  |  | 148 |
| `--glass-drop` | box-shadow list | `0 1px 2px rgb(var(--shadow) / 0.05), 0 16px 36px -22px rgb(var(--shadow) / 0.3)` | `0 1px 2px rgb(32 88 132 / 0.05), 0 16px 36px -22px rgb(32 88 132 / 0.3)` |  | 149 |
| `--glass-drop-lift` | box-shadow list | `0 2px 8px rgb(var(--shadow) / 0.08), 0 30px 64px -28px rgb(var(--shadow) / 0.42)` | `0 2px 8px rgb(32 88 132 / 0.08), 0 30px 64px -28px rgb(32 88 132 / 0.42)` |  | 150 |
| `--glass-chrome-filter` | backdrop-filter | `blur(24px) saturate(1.5)` |  |  | 151 |
| `--glass-overlay-filter` | backdrop-filter | `blur(28px) saturate(1.6)` |  |  | 152 |
| `color-scheme` | keyword | `light` |  |  | 153 |
| `--lg-fill` | colour | `rgb(255 255 255 / 0.52)` |  |  | 368 |
| `--lg-fill-hover` | colour | `rgb(255 255 255 / 0.8)` |  |  | 369 |
| `--lg-border` | colour | `rgb(32 88 132 / 0.13)` |  |  | 370 |
| `--lg-sheen` | image layer(s) | `linear-gradient(180deg, rgb(255 255 255 / 0.85) 0%, rgb(255 255 255 / 0.22) 46%, rgb(255 255 255 / 0.04) 70%, rgb(255 255 255 / 0.4) 100%)` |  |  | 371 |
| `--lg-shadow` | box-shadow list | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(255 255 255 / 0.65), inset 0 -2px 3px -2px rgb(32 88 132 / 0.2), inset 0 -8px 14px -10px rgb(255 255 255 / 0.95), 0 1px 2px rgb(32 88 132 / 0.08), 0 8px 18px -10px rgb(32 88 132 / 0.36)` |  |  | 372 |
| `--lg-tint-sheen` | image layer(s) | `linear-gradient(180deg, rgb(255 255 255 / 0.32) 0%, rgb(255 255 255 / 0.06) 26%, rgb(255 255 255 / 0) 36%, rgb(255 255 255 / 0) 72%, rgb(255 255 255 / 0.16) 100%)` |  |  | 379 |
| `--lg-tint-rims` | box-shadow list | `inset 1px 1.5px 0 rgb(255 255 255 / 0.55), inset -1px -1px 0 rgb(255 255 255 / 0.2), inset 0 0 0 1px rgb(255 255 255 / 0.1), inset 0 -8px 14px -10px rgb(255 255 255 / 0.45)` |  |  | 380 |
| `--lg-track` | colour | `rgb(32 88 132 / 0.05)` |  |  | 385 |
| `--lg-track-shadow` | box-shadow list | `inset 0 1px 2px rgb(32 88 132 / 0.1), inset 0 -1px 0 rgb(255 255 255 / 0.7)` |  |  | 386 |
| `--lg-blur` | backdrop-filter | `blur(14px) saturate(1.8)` |  |  | 387 |

### 2.2 Dark (`data-surface="black"`)

81 declarations (80 custom properties and `color-scheme`).

| Variable | Kind | Literal value | Resolved | Hex | Line |
|---|---|---|---|---|---|
| `--ink` | RGB triplet | `0 0 0` |  | #000000 | 172 |
| `--card` | RGB triplet | `20 20 22` |  | #141416 | 173 |
| `--card-2` | RGB triplet | `32 32 35` |  | #202023 | 174 |
| `--paper` | RGB triplet | `237 237 237` |  | #ededed | 175 |
| `--line` | RGB triplet | `40 40 44` |  | #28282c | 176 |
| `--shadow` | RGB triplet | `0 0 0` |  | #000000 | 177 |
| `--scrim` | RGB triplet | `0 0 0` |  | #000000 | 178 |
| `--wash` | number | `0.8` |  |  | 179 |
| `--aura-1` | RGB triplet | `0 0 0` |  | #000000 | 181 |
| `--aura-2` | RGB triplet | `0 0 0` |  | #000000 | 182 |
| `--accent` | RGB triplet | `245 245 245` |  | #f5f5f5 | 185 |
| `--accent-2` | RGB triplet | `150 150 160` |  | #9696a0 | 187 |
| `--accent-fg` | RGB triplet | `10 10 10` |  | #0a0a0a | 188 |
| `--accent-ink` | RGB triplet | `255 255 255` |  | #ffffff | 189 |
| `--accent-glow` | number | `0.12` |  |  | 190 |
| `--selection` | RGB triplet | `255 255 255` |  | #ffffff | 191 |
| `--positive` | RGB triplet | `74 222 128` |  | #4ade80 | 192 |
| `--warning` | RGB triplet | `250 204 21` |  | #facc15 | 193 |
| `--danger` | RGB triplet | `248 113 113` |  | #f87171 | 194 |
| `--info` | RGB triplet | `200 200 206` |  | #c8c8ce | 196 |
| `--vivid-up` | RGB triplet | `74 222 128` |  | #4ade80 | 197 |
| `--vivid-down` | RGB triplet | `248 113 113` |  | #f87171 | 198 |
| `--bloom-1` | RGB triplet | `236 236 236` |  | #ececec | 201 |
| `--bloom-2` | RGB triplet | `212 245 102` |  | #d4f566 | 202 |
| `--bloom-3` | RGB triplet | `251 146 60` |  | #fb923c | 203 |
| `--bloom-4` | RGB triplet | `103 232 249` |  | #67e8f9 | 204 |
| `--bloom-5` | RGB triplet | `244 114 182` |  | #f472b6 | 205 |
| `--bloom-6` | RGB triplet | `52 211 153` |  | #34d399 | 206 |
| `--quiet` | number | `0.56` |  |  | 207 |
| `--quiet-canvas` | number | `0.56` |  |  | 208 |
| `--gridline` | number | `0.1` |  |  | 209 |
| `--backdrop` | none | `none` |  |  | 210 |
| `--shell-bg` | colour | `rgb(0 0 0 / 0.7)` |  |  | 213 |
| `--shell-border` | colour | `rgb(255 255 255 / 0.09)` |  |  | 214 |
| `--shell-shadow` | box-shadow list | `inset 0 1px 0 rgb(255 255 255 / 0.05)` |  |  | 215 |
| `--shell-filter` | backdrop-filter | `blur(24px) saturate(1.2)` |  |  | 216 |
| `--stage-bg` | colour | `rgb(0 0 0)` |  |  | 217 |
| `--stage-border` | colour | `rgb(255 255 255 / 0.08)` |  |  | 218 |
| `--stage-shadow` | none | `none` |  |  | 219 |
| `--stage-image` | none | `none` |  |  | 220 |
| `--drawer-bg` | colour | `rgb(10 10 11 / 0.97)` |  |  | 221 |
| `--drawer-border` | colour | `rgb(255 255 255 / 0.08)` |  |  | 222 |
| `--nav-hover` | colour | `rgb(255 255 255 / 0.06)` |  |  | 223 |
| `--nav-active` | colour | `rgb(255 255 255 / 0.1)` |  |  | 224 |
| `--nav-active-fg` | colour | `rgb(var(--paper))` | `rgb(237 237 237)` |  | 225 |
| `--nav-active-ring` | colour | `rgb(255 255 255 / 0.12)` |  |  | 226 |
| `--glass-tint` | RGB triplet | `28 28 31` |  | #1c1c1f | 229 |
| `--glass-inner-tint` | RGB triplet | `52 52 56` |  | #343438 | 230 |
| `--glass-edge` | RGB triplet | `255 255 255` |  | #ffffff | 231 |
| `--glass-panel-a` | number | `0.72` |  |  | 232 |
| `--glass-inner-a` | number | `0.5` |  |  | 233 |
| `--glass-chrome-a` | number | `0.72` |  |  | 234 |
| `--glass-overlay-a` | number | `0.96` |  |  | 235 |
| `--glass-field` | RGB triplet | `255 255 255` |  | #ffffff | 236 |
| `--glass-field-a` | number | `0.05` |  |  | 237 |
| `--glass-field-focus-a` | number | `0.08` |  |  | 238 |
| `--glass-field-border` | alias | `var(--paper)` | `237 237 237` | #ededed | 239 |
| `--glass-field-border-a` | number | `0.14` |  |  | 240 |
| `--glass-edge-a` | number | `0.09` |  |  | 241 |
| `--glass-rim-a` | number | `0.1` |  |  | 242 |
| `--glass-outline` | RGB triplet | `0 0 0` |  | #000000 | 243 |
| `--glass-outline-a` | number | `0.35` |  |  | 244 |
| `--glass-sheen` | image layer(s) | `linear-gradient(180deg, rgb(255 255 255 / 0.04) 0%, rgb(255 255 255 / 0.01) 38%, rgb(255 255 255 / 0) 66%)` |  |  | 245 |
| `--glass-glint` | none | `none` |  |  | 246 |
| `--glass-gloss` | image layer(s) | `linear-gradient(180deg, rgb(255 255 255 / 0.28), rgb(255 255 255 / 0) 58%)` |  |  | 247 |
| `--glass-inner-image` | none | `none` |  |  | 248 |
| `--glass-drop` | box-shadow list | `0 1px 2px rgb(0 0 0 / 0.4), 0 16px 36px -20px rgb(0 0 0 / 0.75)` |  |  | 249 |
| `--glass-drop-lift` | box-shadow list | `0 2px 8px rgb(0 0 0 / 0.45), 0 30px 64px -28px rgb(0 0 0 / 0.85)` |  |  | 250 |
| `--glass-chrome-filter` | backdrop-filter | `blur(24px) saturate(1.2)` |  |  | 251 |
| `--glass-overlay-filter` | backdrop-filter | `blur(28px) saturate(1.2)` |  |  | 252 |
| `color-scheme` | keyword | `dark` |  |  | 253 |
| `--lg-fill` | colour | `rgb(255 255 255 / 0.07)` |  |  | 391 |
| `--lg-fill-hover` | colour | `rgb(255 255 255 / 0.13)` |  |  | 392 |
| `--lg-border` | colour | `rgb(255 255 255 / 0.14)` |  |  | 393 |
| `--lg-sheen` | image layer(s) | `linear-gradient(180deg, rgb(255 255 255 / 0.16) 0%, rgb(255 255 255 / 0.04) 46%, rgb(255 255 255 / 0) 70%, rgb(255 255 255 / 0.06) 100%)` |  |  | 394 |
| `--lg-shadow` | box-shadow list | `inset 1px 1.5px 0 rgb(255 255 255 / 0.32), inset -1px -1px 0 rgb(255 255 255 / 0.1), inset 0 -8px 14px -10px rgb(255 255 255 / 0.2), 0 8px 18px -10px rgb(0 0 0 / 0.9)` |  |  | 395 |
| `--lg-tint-sheen` | image layer(s) | `linear-gradient(180deg, rgb(255 255 255 / 0.9) 0%, rgb(255 255 255 / 0) 36%, rgb(0 0 0 / 0) 70%, rgb(0 0 0 / 0.07) 100%)` |  |  | 402 |
| `--lg-tint-rims` | box-shadow list | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(0 0 0 / 0.16), inset 0 -8px 14px -10px rgb(0 0 0 / 0.18)` |  |  | 403 |
| `--lg-track` | colour | `rgb(255 255 255 / 0.04)` |  |  | 407 |
| `--lg-track-shadow` | box-shadow list | `inset 0 1px 2px rgb(0 0 0 / 0.7), inset 0 -1px 0 rgb(255 255 255 / 0.05)` |  |  | 408 |
| `--lg-blur` | backdrop-filter | `blur(14px) saturate(1.4)` |  |  | 409 |

### 2.3 Lavender (`data-surface="lavender"`)

81 declarations (80 custom properties and `color-scheme`).

| Variable | Kind | Literal value | Resolved | Hex | Line |
|---|---|---|---|---|---|
| `--ink` | RGB triplet | `247 246 252` |  | #f7f6fc | 273 |
| `--card` | RGB triplet | `255 255 255` |  | #ffffff | 274 |
| `--card-2` | RGB triplet | `246 245 251` |  | #f6f5fb | 275 |
| `--paper` | RGB triplet | `24 24 40` |  | #181828 | 276 |
| `--line` | RGB triplet | `232 229 242` |  | #e8e5f2 | 277 |
| `--shadow` | RGB triplet | `76 60 160` |  | #4c3ca0 | 279 |
| `--scrim` | RGB triplet | `20 16 40` |  | #141028 | 280 |
| `--wash` | number | `1` |  |  | 281 |
| `--aura-1` | RGB triplet | `167 139 250` |  | #a78bfa | 282 |
| `--aura-2` | RGB triplet | `255 170 140` |  | #ffaa8c | 283 |
| `--accent` | RGB triplet | `108 92 231` |  | #6c5ce7 | 284 |
| `--accent-2` | RGB triplet | `199 125 255` |  | #c77dff | 285 |
| `--accent-fg` | RGB triplet | `255 255 255` |  | #ffffff | 286 |
| `--accent-ink` | RGB triplet | `88 72 214` |  | #5848d6 | 287 |
| `--accent-glow` | number | `0.45` |  |  | 288 |
| `--selection` | RGB triplet | `108 92 231` |  | #6c5ce7 | 289 |
| `--positive` | RGB triplet | `21 128 61` |  | #15803d | 290 |
| `--warning` | RGB triplet | `180 83 9` |  | #b45309 | 291 |
| `--danger` | RGB triplet | `200 30 30` |  | #c81e1e | 292 |
| `--info` | RGB triplet | `37 99 235` |  | #2563eb | 293 |
| `--vivid-up` | RGB triplet | `34 197 94` |  | #22c55e | 294 |
| `--vivid-down` | RGB triplet | `239 68 68` |  | #ef4444 | 295 |
| `--bloom-1` | RGB triplet | `108 92 231` |  | #6c5ce7 | 297 |
| `--bloom-2` | RGB triplet | `251 146 60` |  | #fb923c | 298 |
| `--bloom-3` | RGB triplet | `20 184 166` |  | #14b8a6 | 299 |
| `--bloom-4` | RGB triplet | `236 72 153` |  | #ec4899 | 300 |
| `--bloom-5` | RGB triplet | `245 158 11` |  | #f59e0b | 301 |
| `--bloom-6` | RGB triplet | `59 130 246` |  | #3b82f6 | 302 |
| `--quiet` | number | `0.65` |  |  | 303 |
| `--quiet-canvas` | number | `0.66` |  |  | 304 |
| `--gridline` | number | `0.08` |  |  | 305 |
| `--backdrop` | image layer(s) | `radial-gradient(42% 46% at 50% 16%, rgb(186 160 255 / 0.5), transparent 70%), radial-gradient(34% 40% at 22% 30%, rgb(255 196 168 / 0.5), transparent 70%), radial-gradient(30% 36% at 80% 24%, rgb(244 182 255 / 0.4), transparent 70%), radial-gradient(40% 44% at 6% 94%, rgb(120 226 212 / 0.38), transparent 70%), radial-gradient(40% 44% at 96% 96%, rgb(196 180 255 / 0.34), transparent 70%), linear-gradient(180deg, rgb(252 251 255) 0%, rgb(247 246 252) 60%, rgb(243 241 250) 100%)` |  |  | 306 |
| `--shell-bg` | colour | `rgb(255 255 255 / 0.78)` |  |  | 313 |
| `--shell-border` | colour | `rgb(234 231 244)` |  |  | 314 |
| `--shell-shadow` | box-shadow list | `0 1px 2px rgb(76 60 160 / 0.04), 0 12px 32px -20px rgb(76 60 160 / 0.2)` |  |  | 315 |
| `--shell-filter` | backdrop-filter | `blur(20px) saturate(1.4)` |  |  | 316 |
| `--stage-bg` | colour | `rgb(255 255 255 / 0.42)` |  |  | 317 |
| `--stage-border` | colour | `rgb(234 231 244 / 0.85)` |  |  | 318 |
| `--stage-shadow` | box-shadow list | `0 1px 2px rgb(76 60 160 / 0.03), 0 24px 60px -40px rgb(76 60 160 / 0.25)` |  |  | 319 |
| `--stage-image` | none | `none` |  |  | 320 |
| `--drawer-bg` | colour | `rgb(255 255 255 / 0.96)` |  |  | 321 |
| `--drawer-border` | colour | `rgb(234 231 244)` |  |  | 322 |
| `--nav-hover` | colour | `rgb(24 24 40 / 0.04)` |  |  | 323 |
| `--nav-active` | colour | `rgb(243 241 250)` |  |  | 324 |
| `--nav-active-fg` | colour | `rgb(var(--paper))` | `rgb(24 24 40)` |  | 325 |
| `--nav-active-ring` | colour | `rgb(232 229 242)` |  |  | 326 |
| `--glass-tint` | RGB triplet | `255 255 255` |  | #ffffff | 329 |
| `--glass-inner-tint` | RGB triplet | `246 245 251` |  | #f6f5fb | 330 |
| `--glass-edge` | RGB triplet | `234 231 244` |  | #eae7f4 | 331 |
| `--glass-panel-a` | number | `0.9` |  |  | 332 |
| `--glass-inner-a` | number | `0.9` |  |  | 333 |
| `--glass-chrome-a` | number | `0.82` |  |  | 334 |
| `--glass-overlay-a` | number | `0.97` |  |  | 335 |
| `--glass-field` | RGB triplet | `255 255 255` |  | #ffffff | 336 |
| `--glass-field-a` | number | `0.95` |  |  | 337 |
| `--glass-field-focus-a` | number | `1` |  |  | 338 |
| `--glass-field-border` | alias | `var(--paper)` | `24 24 40` | #181828 | 339 |
| `--glass-field-border-a` | number | `0.12` |  |  | 340 |
| `--glass-edge-a` | number | `1` |  |  | 341 |
| `--glass-rim-a` | number | `0.9` |  |  | 342 |
| `--glass-outline` | alias | `var(--shadow)` | `76 60 160` | #4c3ca0 | 343 |
| `--glass-outline-a` | number | `0.03` |  |  | 344 |
| `--glass-sheen` | none | `none` |  |  | 345 |
| `--glass-glint` | none | `none` |  |  | 346 |
| `--glass-gloss` | image layer(s) | `linear-gradient(180deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0) 60%)` |  |  | 347 |
| `--glass-inner-image` | none | `none` |  |  | 348 |
| `--glass-drop` | box-shadow list | `0 1px 2px rgb(76 60 160 / 0.04), 0 10px 28px -16px rgb(76 60 160 / 0.16)` |  |  | 349 |
| `--glass-drop-lift` | box-shadow list | `0 2px 6px rgb(76 60 160 / 0.06), 0 22px 48px -22px rgb(76 60 160 / 0.26)` |  |  | 350 |
| `--glass-chrome-filter` | backdrop-filter | `blur(20px) saturate(1.4)` |  |  | 351 |
| `--glass-overlay-filter` | backdrop-filter | `blur(24px) saturate(1.4)` |  |  | 352 |
| `color-scheme` | keyword | `light` |  |  | 353 |
| `--lg-fill` | colour | `rgb(255 255 255 / 0.72)` |  |  | 413 |
| `--lg-fill-hover` | colour | `rgb(255 255 255 / 0.95)` |  |  | 414 |
| `--lg-border` | colour | `rgb(76 60 160 / 0.14)` |  |  | 415 |
| `--lg-sheen` | image layer(s) | `linear-gradient(180deg, rgb(255 255 255 / 0.9) 0%, rgb(255 255 255 / 0.25) 46%, rgb(255 255 255 / 0.05) 70%, rgb(255 255 255 / 0.45) 100%)` |  |  | 416 |
| `--lg-shadow` | box-shadow list | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(255 255 255 / 0.7), inset 0 -2px 3px -2px rgb(76 60 160 / 0.18), inset 0 -8px 14px -10px rgb(255 255 255 / 0.95), 0 1px 2px rgb(76 60 160 / 0.07), 0 8px 18px -10px rgb(76 60 160 / 0.3)` |  |  | 417 |
| `--lg-tint-sheen` | image layer(s) | `linear-gradient(180deg, rgb(255 255 255 / 0.3) 0%, rgb(255 255 255 / 0.05) 26%, rgb(255 255 255 / 0) 36%, rgb(255 255 255 / 0) 72%, rgb(255 255 255 / 0.15) 100%)` |  |  | 424 |
| `--lg-tint-rims` | box-shadow list | `inset 1px 1.5px 0 rgb(255 255 255 / 0.5), inset -1px -1px 0 rgb(255 255 255 / 0.18), inset 0 0 0 1px rgb(255 255 255 / 0.1), inset 0 -8px 14px -10px rgb(255 255 255 / 0.4)` |  |  | 425 |
| `--lg-track` | colour | `rgb(76 60 160 / 0.05)` |  |  | 430 |
| `--lg-track-shadow` | box-shadow list | `inset 0 1px 2px rgb(76 60 160 / 0.09), inset 0 -1px 0 rgb(255 255 255 / 0.8)` |  |  | 431 |
| `--lg-blur` | backdrop-filter | `blur(14px) saturate(1.6)` |  |  | 432 |

### 2.4 Variant overrides, per theme

Only the properties a variant changes are listed; every other property keeps its value from §2.1-2.3. Sources:

- **≤640px**: `@media (max-width: 640px) { [data-surface] { … } }` g:599-606. Same values for all three themes.
- **Reduce transparency**: `[data-transparency="reduced"]` g:2074-2083 plus `[data-transparency="reduced"][data-surface="white"]` g:2086-2097, `…[data-surface="black"]` g:2098-2104, `…[data-surface="lavender"]` g:2105-2112. The OS setting `@media (prefers-reduced-transparency: reduce)` repeats exactly the same values for `[data-surface]` and each surface (g:2130-2175); a script comparison of the two sets found them identical.
- **No backdrop-filter support**: `@supports not ((-webkit-backdrop-filter: blur(1px)) or (backdrop-filter: blur(1px)))` g:2052-2069.

Precedence: every override block has the specificity of one attribute (0,1,0), or two for the per-theme reduced blocks (0,2,0), and they appear in the order phone (g:599) → no-backdrop-filter (g:2052) → reduced (g:2074) → OS reduced (g:2130). So under Reduce transparency the four blur values are `none` at every width, and the reduced `--shell-bg`, `--drawer-bg`, `--glass-chrome-a` and `--glass-overlay-a` win over the no-backdrop-filter ones. Cells show resolved values; `·` means "unchanged".

**Light**

| Variable | Default | ≤640px | Reduce transparency | No backdrop-filter |
|---|---|---|---|---|
| `--shell-filter` | `blur(24px) saturate(1.5)` | `blur(18px) saturate(1.4)` | `none` | · |
| `--glass-chrome-filter` | `blur(24px) saturate(1.5)` | `blur(16px) saturate(1.5)` | `none` | · |
| `--glass-overlay-filter` | `blur(28px) saturate(1.6)` | `blur(22px) saturate(1.6)` | `none` | · |
| `--lg-blur` | `blur(14px) saturate(1.8)` | `blur(8px) saturate(1.5)` | `none` | · |
| `--glass-panel-a` | `0.6` | · | `0.94` | · |
| `--glass-inner-a` | `0.5` | · | `0.94` | · |
| `--glass-chrome-a` | `0.42` | · | `0.96` | `0.93` |
| `--glass-overlay-a` | `0.9` | · | `0.98` | `0.97` |
| `--lg-fill` | `rgb(255 255 255 / 0.52)` | · | `rgb(250 253 255)` | · |
| `--lg-fill-hover` | `rgb(255 255 255 / 0.8)` | · | `rgb(238 246 252)` | · |
| `--glass-field-a` | `0.62` | · | `0.9` | · |
| `--glass-inner-tint` | `255 255 255` | · | `236 245 252` | · |
| `--shell-bg` | `rgb(255 255 255 / 0.42)` | · | `rgb(246 251 255 / 0.97)` | `rgb(244 250 255 / 0.95)` |
| `--stage-bg` | `rgb(255 255 255 / 0.28)` | · | `rgb(234 245 253 / 0.96)` | · |
| `--drawer-bg` | `rgb(244 250 255 / 0.94)` | · | `rgb(246 251 255)` | `rgb(244 250 255)` |
| `--nav-hover` | `rgb(255 255 255 / 0.46)` | · | `rgb(22 49 71 / 0.05)` | · |
| `--nav-active` | `rgb(255 255 255 / 0.86)` | · | `rgb(14 107 196 / 0.1)` | · |
| `--nav-active-ring` | `rgb(255 255 255 / 0.95)` | · | `rgb(14 107 196 / 0.22)` | · |

**Dark**

| Variable | Default | ≤640px | Reduce transparency | No backdrop-filter |
|---|---|---|---|---|
| `--shell-filter` | `blur(24px) saturate(1.2)` | `blur(18px) saturate(1.4)` | `none` | · |
| `--glass-chrome-filter` | `blur(24px) saturate(1.2)` | `blur(16px) saturate(1.5)` | `none` | · |
| `--glass-overlay-filter` | `blur(28px) saturate(1.2)` | `blur(22px) saturate(1.6)` | `none` | · |
| `--lg-blur` | `blur(14px) saturate(1.4)` | `blur(8px) saturate(1.5)` | `none` | · |
| `--glass-panel-a` | `0.72` | · | `0.94` | · |
| `--glass-inner-a` | `0.5` | · | `0.94` | · |
| `--glass-chrome-a` | `0.72` | · | `0.96` | `0.93` |
| `--glass-overlay-a` | `0.96` | · | `0.98` | `0.97` |
| `--lg-fill` | `rgb(255 255 255 / 0.07)` | · | `rgb(34 34 37)` | · |
| `--lg-fill-hover` | `rgb(255 255 255 / 0.13)` | · | `rgb(46 46 50)` | · |
| `--shell-bg` | `rgb(0 0 0 / 0.7)` | · | `rgb(0 0 0)` | `rgb(0 0 0 / 0.96)` |
| `--stage-bg` | `rgb(0 0 0)` | · | `rgb(0 0 0)` | · |
| `--drawer-bg` | `rgb(10 10 11 / 0.97)` | · | `rgb(10 10 11)` | `rgb(10 10 11)` |

**Lavender**

| Variable | Default | ≤640px | Reduce transparency | No backdrop-filter |
|---|---|---|---|---|
| `--shell-filter` | `blur(20px) saturate(1.4)` | `blur(18px) saturate(1.4)` | `none` | · |
| `--glass-chrome-filter` | `blur(20px) saturate(1.4)` | `blur(16px) saturate(1.5)` | `none` | · |
| `--glass-overlay-filter` | `blur(24px) saturate(1.4)` | `blur(22px) saturate(1.6)` | `none` | · |
| `--lg-blur` | `blur(14px) saturate(1.6)` | `blur(8px) saturate(1.5)` | `none` | · |
| `--glass-panel-a` | `0.9` | · | `0.94` | · |
| `--glass-inner-a` | `0.9` | · | `0.94` | · |
| `--glass-chrome-a` | `0.82` | · | `0.96` | `0.93` |
| `--glass-overlay-a` | `0.97` | · | `0.98` | `0.97` |
| `--lg-fill` | `rgb(255 255 255 / 0.72)` | · | `rgb(255 255 255)` | · |
| `--lg-fill-hover` | `rgb(255 255 255 / 0.95)` | · | `rgb(246 245 251)` | · |
| `--glass-field-a` | `0.95` | · | `1` | · |
| `--shell-bg` | `rgb(255 255 255 / 0.78)` | · | `rgb(255 255 255 / 0.98)` | `rgb(255 255 255 / 0.96)` |
| `--stage-bg` | `rgb(255 255 255 / 0.42)` | · | `rgb(251 250 255 / 0.97)` | · |
| `--drawer-bg` | `rgb(255 255 255 / 0.96)` | · | `rgb(255 255 255)` | `rgb(255 255 255)` |

### 2.5 Variables that are not per theme

| Variable | Value | Source | Notes |
|---|---|---|---|
| `--quick-actions-height` | `5rem`; `5.625rem` from 1024px | g:2250; g:2258-2263 | dock height and lens diameter |
| `--quick-actions-bottom` | `max(0.5rem, env(safe-area-inset-bottom))`; `max(1rem, env(safe-area-inset-bottom))` from 1024px | g:2251; g:2261 | dock offset from the bottom edge |
| `--bottom-nav-h` | `calc(var(--quick-actions-height) + var(--quick-actions-bottom))` | g:2254-2256 | only while `html[data-quick-actions-dock]`; every use has the fallback `0px` |
| `--dock-center-width` | `6rem`; `6.975rem` from 1024px | bn:8; bn:263 | width of the centre column and of the capture trigger |
| `--dock-glide` | `200ms`; `340ms` from 1024px | bn:9; bn:264 | lens travel time |
| `--dock-lens-offset` | `calc((100% + var(--dock-center-width)) / -4)` (Home); `calc((100% + var(--dock-center-width)) / 4)` (Help); unset → `0%` (centre) | bn:250-256; bn:142 | |
| `--font-sans` | `"Poppins", "Poppins Fallback"` | next/font class on `<body>` (layout.tsx:146; build `.__variable_2ac210`) | |
| `--font-brand` | `"Comfortaa", "Comfortaa Fallback"` | same (build `.__variable_f166df`) | |
| `--font-display` | `var(--font-sans)` on `body`; `var(--font-brand)` inside `.site-root` | g:1380; g:1391 | in the app every heading is Poppins |
| `--lg-blur` | `none` inside `.app-stage` and `.tour-root` | g:1805; g:927 | turns off button blur on page content |
| `--select-sheen` | not declared for these themes (only elg:87) | `ui/form.tsx:56` reads `var(--select-sheen, none)` | resolves to `none` |
| `--help-fab-space` | never declared | `ui/modal.tsx:181` reads it with fallback `0px` | resolves to `0px` |
| `--wash` | declared per theme (Light `1`, Dark `0.8`, Lavender `1`) | g:68, 179, 281 | no rule or class reads it; the comment at tw:90-92 is stale |
| `--aura-1`, `--aura-2` | per theme | g:69-70, 181-182, 282-283 | read by the `bg-aura` image (tw:93-94), used only on the public site (8 uses, in `src/app/(marketing)` and `src/components/marketing`), not in the app shell |
| `.on-media` palette | `--ink: 6 6 8; --card: 24 22 28; --paper: 255 255 255; --line: 78 74 84; --shadow: 0 0 0; --scrim: 0 0 0; color-scheme: dark` | g:1475-1484 | no component uses the class |

### 2.6 Dock tokens (`--dock-*`), per theme

Light and Lavender get the same declarations (`:global(html[data-surface="lavender"]) .wrap, :global(html[data-surface="white"]) .wrap, …` bn:14-37), resolved here with each theme's `--card`, `--accent` and `--paper`. Dark has no block, so every use falls back to the literal written at the use site; where one variable has different fallbacks at different sites, each is listed.

| Variable | Declared (Light and Lavender) | Light | Lavender | Dark: fallback at each use |
|---|---|---|---|---|
| `--dock-bg` | `linear-gradient(160deg, rgb(var(--card)), color-mix(in srgb, rgb(var(--card)) 79%, rgb(var(--accent))))` (bn:19) | `linear-gradient(160deg, rgb(255 255 255), rgb(204.39 223.92 242.61))` *computed* | `linear-gradient(160deg, rgb(255 255 255), rgb(224.13 220.77 249.96))` *computed* | `#0b0b0c` (bn:98) |
| `--dock-edge` | `color-mix(in srgb, rgb(var(--card)) 88%, rgb(var(--accent)))` (bn:20) | `rgb(226.08 237.24 247.92)` *computed* | `rgb(237.36 235.44 252.12)` *computed* | `rgb(255 255 255 / 0.11)` (bn:99)<br>`#0b0b0c` (bn:229) |
| `--dock-shadow` | `rgb(var(--accent) / 0.22)` (bn:21) | `rgb(14 107 196 / 0.22)` | `rgb(108 92 231 / 0.22)` | `rgb(0 0 0 / 0.28)` (bn:99)<br>`rgb(0 0 0 / 0.26)` (bn:158) |
| `--dock-icon` | `color-mix(in srgb, rgb(var(--paper)) 54%, rgb(var(--accent)))` (bn:22) | `rgb(18.32 75.68 128.5)` *computed* | `rgb(62.64 55.28 127.86)` *computed* | `#a7a7ad` (bn:205) |
| `--dock-active` | `color-mix(in srgb, rgb(var(--paper)) 23%, rgb(var(--accent)))` (bn:23) | `rgb(15.84 93.66 167.25)` *computed* | `rgb(88.68 76.36 187.07)` *computed* | `#fff` (bn:214)<br>`#fff` (bn:218) |
| `--dock-badge-bg` | `var(--dock-active)` (bn:24) | `rgb(15.84 93.66 167.25)` *computed* | `rgb(88.68 76.36 187.07)` *computed* | `#fff` (bn:243) |
| `--dock-badge-text` | `rgb(var(--card))` (bn:25) | `rgb(255 255 255)` | `rgb(255 255 255)` | `#111` (bn:244) |
| `--dock-outline-track` | `rgb(var(--accent) / 0.24)` (bn:26) | `rgb(14 107 196 / 0.24)` | `rgb(108 92 231 / 0.24)` | `rgb(255 255 255 / 0.2)` (bn:106)<br>`rgb(255 255 255 / 0.2)` (bn:118)<br>`rgb(255 255 255 / 0.2)` (bn:120)<br>`rgb(255 255 255 / 0.2)` (bn:123) |
| `--dock-outline-glow` | `rgb(var(--accent) / 0.55)` (bn:27) | `rgb(14 107 196 / 0.55)` | `rgb(108 92 231 / 0.55)` | `rgb(208 222 236 / 0.65)` (bn:119)<br>`rgb(208 222 236 / 0.65)` (bn:121) |
| `--dock-outline-peak` | `var(--dock-active)` (bn:28) | `rgb(15.84 93.66 167.25)` *computed* | `rgb(88.68 76.36 187.07)` *computed* | `#fff` (bn:122) |
| `--dock-lens-rim` | `rgb(var(--card) / 0.92)` (bn:30) | `rgb(255 255 255 / 0.92)` | `rgb(255 255 255 / 0.92)` | `rgb(235 247 255 / 0.62)` (bn:153) |
| `--dock-lens-base` | `color-mix(in srgb, rgb(var(--accent) / 0.25) 60%, rgb(var(--card) / 0.55))` (bn:31) | `rgb(157.3 195 231.08 / 0.37)` *computed* | `rgb(195.41 188.92 245.27 / 0.37)` *computed* | `rgb(24 25 28 / 0.3)` (bn:155) |
| `--dock-lens-solid` | `color-mix(in srgb, rgb(var(--card)) 89%, rgb(var(--accent)))` (bn:32) | `rgb(228.49 238.72 248.51)` *computed* | `rgb(238.83 237.07 252.36)` *computed* | `#161619` (bn:176)<br>`#161619` (bn:183) |
| `--dock-lens-core` | `color-mix(in srgb, rgb(var(--card) / 0.9) 70%, rgb(var(--accent) / 0.42))` (bn:33) | `rgb(214.83 230.33 245.17 / 0.756)` *computed* | `rgb(230.5 227.83 251 / 0.756)` *computed* | `rgb(0 0 0 / 0.72)` (bn:170) |
| `--dock-lens-glint` | `rgb(var(--card) / 0.95)` (bn:34) | `rgb(255 255 255 / 0.95)` | `rgb(255 255 255 / 0.95)` | `rgb(239 247 255 / 0.42)` (bn:158)<br>`rgb(236 245 255 / 0.6)` (bn:168)<br>`rgb(239 248 255 / 0.65)` (bn:169)<br>`rgb(255 255 255 / 0.6)` (ct:26) |
| `--dock-lens-tint` | `rgb(var(--accent) / 0.3)` (bn:35) | `rgb(14 107 196 / 0.3)` | `rgb(108 92 231 / 0.3)` | `rgb(178 211 245 / 0.21)` (bn:168)<br>`rgb(178 211 245 / 0.25)` (bn:169) |
| `--dock-lens-text` | `var(--dock-active)` (bn:36) | `rgb(15.84 93.66 167.25)` *computed* | `rgb(88.68 76.36 187.07)` *computed* | `#fff` (bn:259)<br>`#fff` (ct:15)<br>`#fff` (ct:19) |

---

## 3. Variants

### 3.1 Small screens and breakpoints

| Selector | Source | What changes |
|---|---|---|
| `@media (max-width: 640px) { [data-surface] { … } }` | g:599-606 | the four blur values, identical for all three themes: `--shell-filter: blur(18px) saturate(1.4)`, `--glass-chrome-filter: blur(16px) saturate(1.5)`, `--glass-overlay-filter: blur(22px) saturate(1.6)`, `--lg-blur: blur(8px) saturate(1.5)`. For Dark this raises saturation from 1.2/1.4 to 1.4-1.6 (§2.4) |
| `@media (max-width: 639px) { .capture-dialog { max-height: min(97dvh, calc(100dvh - env(safe-area-inset-top))); } }` | g:2266-2270 | Daily Capture sheet height on phones |
| `@media (min-width: 640px)` `.flap` | g:838-845 | countdown tiles grow (§6.27) |
| `@media (min-width: 1024px)` `.app-stage` | g:1810-1818 | the page panel appears; below 1024px the page sits straight on the backdrop |
| `@media (min-width: 1024px)` `:root` | g:2258-2263 | dock height `5.625rem`, bottom `max(1rem, env(safe-area-inset-bottom))` |
| `@media (min-width: 1024px)` dock | bn:261-278 | dock width, row height, centre width, icon size, glide time |
| `@media (min-width: 1024px)` trigger | ct:35-42 | trigger radius, plus size, label size |
| `@media (max-width: 1023px) and (prefers-reduced-motion: no-preference)` | bn:284-287; ct:44-47 | press feedback on the dock (scale 0.94) |

The `max-width: 640px` block includes 640px itself, while Tailwind's `sm:` starts at `min-width: 640px` (tw:15). At exactly 640px both apply.

Tailwind breakpoints (tw:14-21): `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px, `wide` 1440px, `2xl` 1536px. The shell also switches in JavaScript: `useMatchMedia("(min-width: 1024px)")` chooses rail and stage versus top bar, drawer and edge-to-edge page (`layout/app-shell.tsx:56`), and `(min-width: 1280px)` docks the sidebar (`app-shell.tsx:57`, 80). A phone-sized native app corresponds to the web below 640px: phone blur values, the top-bar layout, the drawer, sheets instead of centred dialogs (`ui/modal.tsx:152-156`), and the dock at its phone size.

### 3.2 Reduce transparency

Two triggers with the same values (§2.4):

- the account setting, as `data-transparency="reduced"` on `<html>` (g:2074-2129);
- the device setting, as `@media (prefers-reduced-transparency: reduce)` (g:2130-2183), with no attribute.

Either one is enough. The Appearance switch shows only the account setting (`layout/appearance.tsx:110-119`).

Besides the token changes in §2.4, the same two blocks contain:

| Rule | Source | Effect |
|---|---|---|
| `[data-transparency="reduced"] :is(.backdrop-blur, .backdrop-blur-sm, .backdrop-blur-md, .backdrop-blur-xl, .sm\:backdrop-blur-xl, .backdrop-blur-\[2px\])` | g:2122-2126 (OS: g:2176-2179) | `backdrop-filter: none` on scrims and blurred chips |
| `[data-transparency="reduced"] :is(.bg-scrim\/40, .bg-scrim\/45, .bg-scrim\/50)` | g:2127-2129 (OS: g:2180-2182) | `background-color: rgb(var(--scrim) / 0.62)`: Light `rgb(12 36 58 / 0.62)`, Dark `rgb(0 0 0 / 0.62)`, Lavender `rgb(20 16 40 / 0.62)`. `bg-scrim/15` and `bg-scrim/60` are not covered |
| `:global(html[data-transparency="reduced"]) .lens` | bn:175-179 (OS: bn:181-187) | the dock lens becomes `var(--dock-lens-solid, #161619)` with no blur (§6.21) |
| `[data-transparency="reduced"] .tour-stage` | g:1001-1003 (OS: g:1004-1008) | feature tour only |

What it amounts to per theme:

- **Light**: panes, tiles and dialogs become 94-98% white; tiles inside cards take a pale blue (`--glass-inner-tint: 236 245 252`); the selected nav item becomes an accent tint (`rgb(14 107 196 / 0.1)` with ring `rgb(14 107 196 / 0.22)`) instead of white; clear buttons are solid `rgb(250 253 255)`.
- **Dark**: the shell, stage and drawer become solid black or near-black; clear buttons are solid `rgb(34 34 37)` (hover `rgb(46 46 50)`).
- **Lavender**: clear buttons and fields become solid white; the shell is `rgb(255 255 255 / 0.98)`.
- **All**: every blur is off.

### 3.3 No `backdrop-filter` support

`@supports not ((-webkit-backdrop-filter: blur(1px)) or (backdrop-filter: blur(1px)))` (g:2052-2069) makes the blurred layers nearly solid: `--glass-chrome-a: 0.93`, `--glass-overlay-a: 0.97`, plus per-theme `--shell-bg` and `--drawer-bg` (§2.4). This is the web's own answer to "glass without blur" and a reasonable reference for any native surface drawn without a blur view. That use is my recommendation, not something the web specifies.

### 3.4 Reduced motion

| Rule | Source | Effect |
|---|---|---|
| `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; } }` | g:2197-2205 | every CSS animation and transition, including the theme-switch fade |
| `.flap-reel { animation: none; transition: none; }` | g:906-911 | countdown reels do not roll |
| `.tour-caret { display: none; }` | g:1218-1222 | tour only |
| `.progress-sheen::after { animation: none; opacity: 0; }` | g:2241-2246 | no light pass on progress bars |
| dock outline sweep only under `no-preference` | bn:129-131 | static ring outline otherwise |
| lens glide only under `no-preference` | bn:280-282 | lens jumps |
| press scale only under `no-preference` and below 1024px | bn:284-287; ct:44-47 | |
| entry outline orbit only under `no-preference` | eo:37-39 | |
| framer-motion `MotionConfig reducedMotion="user"` | `layout/app-shell.tsx:175`; `ui/toast.tsx:65` | transform and layout animations are skipped, opacity kept |
| `motion-reduce:!transition-none` / `motion-reduce:transition-none` | `ui/progress.tsx:136, 272, 285, 290`; `ui/misc.tsx:194` | progress fills and the segmented pill snap |
| JavaScript checks | `layout/bottom-nav.tsx:57`; `celebrate/confetti.tsx:23` | no tap preview on the dock; no confetti |

### 3.5 Appearance switching

```css
/* g:2188-2194 */
[data-appearance-switching] *,
[data-appearance-switching] *::before,
[data-appearance-switching] *::after {
  transition-property: background-color, border-color, box-shadow, color, fill, stroke, -webkit-backdrop-filter, backdrop-filter;
  transition-duration: 0.4s;
  transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
}
```

`easeAppearance` sets the attribute and removes it after 450 ms (theme.ts:111-115). Only a change the person makes eases: the store setters pass `animate: true` (store.ts:648, 653). The pre-paint script, hydration, a synced change from another device and sign-out switch instantly. `background-image` is not in the list, so gradients (the backdrop, sheens, glints) swap at once while colours, borders and shadows ease. The reduced-motion rule cuts the duration to 0.01ms.

### 3.6 Other conditional rules

| Rule | Source | Effect |
|---|---|---|
| `@supports (mask-composite: exclude)` | bn:112-132; eo:21-40 | the conic ring outlines exist only where masks work; otherwise a plain 1px or 1.5px border (bn:103-110; eo:10-19) |
| `@media (forced-colors: active)` | eo:46-53 | edit outline becomes `2px solid Highlight` |
| `[@media(hover:hover)]:opacity-0` | `ui/form.tsx:250` | list-row remove buttons are hidden until hover on pointer devices; always visible on touch |
| `@container` size queries | g:1019-1043 | feature tour pictures only |

---

## 4. Typography

### 4.1 Faces and loading

Two faces, confirmed in source: **Poppins** is the text face for everything in the app, headings and figures included, and **Comfortaa** is the brand face for the wordmark (and the public site's display type).

| Role | Face | Variable | How it is selected |
|---|---|---|---|
| All app text | Poppins | `--font-sans` | `body { font-family: var(--font-sans), system-ui, sans-serif }` (g:1383), where `--font-sans` is defined by the `next/font` class on `<body>` (layout.tsx:146); preflight writes the same stack on `html` (build), where the variable is not yet defined; `font-display` resolves to Poppins because `body { --font-display: var(--font-sans) }` (g:1380); `h1`-`h4` use `var(--font-display), var(--font-sans), system-ui, sans-serif` (g:1395-1401); `font-mono` is also Poppins (tw:62) and `kbd, code, pre, samp` are Poppins (g:1405-1411) |
| Wordmark | Comfortaa | `--font-brand` | `font-brand` = `var(--font-brand), var(--font-sans), sans-serif` (tw:61). Used 6 times: `layout/sidebar.tsx:113`, `layout/topbar.tsx:56`, `layout/command-palette.tsx:193`, `auth/auth-ui.tsx:22`, `tour/feature-tour.tsx:145`, `admin/admin-shell.tsx:78` |
| Public-site headings | Comfortaa | `--font-display` | `.site-root { --font-display: var(--font-brand) }` (g:1390-1392), set by `src/app/(marketing)/layout.tsx:21`. Not part of the app |

Loading through `next/font/google` (layout.tsx:17-30):

| Face | `subsets` | `variable` | `weight` | `display` |
|---|---|---|---|---|
| Comfortaa | `["latin"]` | `--font-brand` | `["400", "500", "600", "700"]` | `swap` |
| Poppins | `["latin"]` | `--font-sans` | `["300", "400", "500", "600", "700"]` | `swap` |

Both variable classes are on `<body>` (layout.tsx:146), with `antialiased` (`-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale`). `html` also sets `text-rendering: optimizeLegibility` (g:1360-1364). The variables resolve to `--font-sans: "Poppins","Poppins Fallback"` and `--font-brand: "Comfortaa","Comfortaa Fallback"` (build). `next/font` generates metric-matched fallbacks used until the web fonts load:

| Fallback | `src` | ascent-override | descent-override | line-gap-override | size-adjust |
|---|---|---|---|---|---|
| `Poppins Fallback` | `local("Arial")` | 93.62% | 31.21% | 8.92% | 112.16% |
| `Comfortaa Fallback` | `local("Arial")` | 74.95% | 19.91% | 0.00% | 117.54% |

(build `be5e61dd31e99604.css`). A native app that bundles the font files does not need these.

### 4.2 Weights in use

| Weight | Classes (count in `src/**/*.{ts,tsx}`) | CSS declarations | Face |
|---|---|---|---|
| 300 | `font-light`: 0 | none | loaded (layout.tsx:28) but unused |
| 400 | `font-normal`: 24; default body weight | | Poppins |
| 500 | `font-medium`: 221 | `.eyebrow` g:1503 | Poppins |
| 600 | `font-semibold`: 822 | `.flap` g:833; capture label ct:31; prose g:1679, 1686, 1728 (public) | Poppins; Comfortaa (palette footer, admin wordmark) |
| 650 | | `feeling-sliders.module.css:9, 55` | no 650 face is loaded; by CSS font matching a request above 500 takes the nearest heavier face, 700 |
| 700 | `font-bold`: 89 | dock badge bn:246; prose g:1661, 1669 (public); `feeling-sliders.module.css:114` | Poppins; Comfortaa (sidebar, top bar, auth wordmark) |

Preflight resets `h1`-`h6` to `font-size: inherit; font-weight: inherit` (build), so headings take their size and weight from classes only. For the native app: Poppins 400, 500, 600 and 700, and Comfortaa 600 and 700, cover every in-app use.

### 4.3 Sizes

`1rem` = 16px: no rule sets a root font size. `fontSize` is not extended (tw has no `fontSize` key), so Tailwind's default scale applies:

| Class | font-size / line-height | Uses |
|---|---|---|
| `text-xs` | `0.75rem` / `1rem` | 417 |
| `text-sm` | `0.875rem` / `1.25rem` | 488 |
| `text-base` | `1rem` / `1.5rem` | 67 |
| `text-lg` | `1.125rem` / `1.75rem` | 38 |
| `text-xl` | `1.25rem` / `1.75rem` | 22 |
| `text-2xl` | `1.5rem` / `2rem` | 35 |
| `text-3xl` | `1.875rem` / `2.25rem` | 3 |
| `text-4xl` | `2.25rem` / `2.5rem` | 3 |
| `text-5xl` | `3rem` / `1` | 1 |

Arbitrary sizes: 67 distinct values, 973 uses. They set only `font-size`, so the line height is inherited (`1.5` from preflight on `html`) unless a `leading-*` class is present. Top 20:

| # | Class | Uses | # | Class | Uses |
|---|---|---|---|---|---|
| 1 | `text-[0.7rem]` | 166 | 11 | `text-[0.76rem]` | 27 |
| 2 | `text-[0.72rem]` | 147 | 12 | `text-[0.74rem]` | 22 |
| 3 | `text-[0.78rem]` | 85 | 13 | `text-[0.84rem]` | 18 |
| 4 | `text-[0.68rem]` | 74 | 14 | `text-[0.65rem]` | 14 |
| 5 | `text-[0.8rem]` | 73 | 15 | `text-[0.62rem]` | 12 |
| 6 | `text-[0.75rem]` | 47 | 16 | `text-[1.05rem]` | 9 |
| 7 | `text-[0.95rem]` | 37 | 17 | `text-[0.9rem]` | 9 |
| 8 | `text-[0.66rem]` | 33 | 18 | `text-[1.02rem]` | 8 |
| 9 | `text-[0.6rem]` | 33 | 19 | `text-[2rem]` | 7 |
| 10 | `text-[0.82rem]` | 31 | 20 | `text-[0.88rem]` | 7 |

Counts include responsive and state variants (`sm:text-[0.78rem]` counts as a use).

### 4.4 Letter spacing

| Source | Value | Uses |
|---|---|---|
| `body` | `-0.015em` (g:1385) | everything by default |
| `h1, h2, h3, h4` | `-0.025em` (g:1400) | |
| `.eyebrow` | `-0.005em` (g:1505) | 100 |
| `.flap` | `-0.03em` (g:835) | |
| `tracking-snugg` | `-0.02em` (tw:66) | 99 |
| `tracking-tightest` | `-0.045em` (tw:65) | 47 |
| `tracking-[-0.02em]` | | 11 |
| `tracking-[-0.03em]` | | 9 |
| `tracking-wide` | `0.025em` | 8 |
| `tracking-wider` | `0.05em` | 4 |
| `tracking-[-0.04em]` | | 4 |
| `tracking-[0.08em]` | | 4 |
| `tracking-normal` | `0` | 4 |
| `tracking-[-0.035em]` | | 3 |
| `tracking-[-0.01em]` | | 3 |
| `tracking-[0.16em]`, `tracking-[0.12em]`, `tracking-tight` (`-0.025em`) | | 1 each |

All tracking is in `em`, and CSS turns an em length into pixels where it is declared, before it is inherited. React Native `letterSpacing` is in points:

- **Text that sets no spacing of its own** inherits the body's value, worked out at the body's 16px: **-0.24px at every size**. It is not -0.015 times the text's own size. Form controls inherit it too (Tailwind's preflight sets `letter-spacing: inherit` on them). This is `INHERITED_TRACKING_PX` in `apps/mobile/src/design/typography.ts`, and the `"inherit"` tracking of its text roles. Found on 2026-12-01 by measuring Daily Capture in both renderings: lines at 10.88px were 1.3% wider natively, and the revision queue wrapped a row the web keeps on one line.
- **A heading (`h1`–`h4`) with no tracking class** takes `-0.025em` of its own size: "Your weekly targets" (14px) is spaced -0.35px.
- **A tracking class** (`tracking-snugg`, `tracking-[0.08em]`, …) takes its em of the element's own size: `tracking-snugg` at 12.48px is -0.25px.

### 4.5 Line height

Default `1.5` (preflight on `html`, build). Named sizes carry their own (§4.3). Utilities: `leading-relaxed` `1.625` (243 uses), `leading-snug` `1.375` (40), `leading-none` `1` (25), `leading-tight` `1.25` (14), `leading-[1.1]`, `leading-[1.15]`, `leading-[1.08]` (4 each), `leading-[1.06]`, `leading-[1.2]`, `leading-[1.8]`, `leading-[1.75]`, `leading-[1.5]` (1 each). Fixed: `.eyebrow` `1.35` (g:1504), `.flap` `1` (g:834), capture label `1.15` (ct:32), dock badge `1` (bn:247). React Native needs absolute line heights: multiply by the font size.

### 4.6 Numerals

- `body`: `font-variant-numeric: lining-nums` (g:1384).
- `.tabular`: `font-variant-numeric: tabular-nums; font-feature-settings: "tnum"` (g:1517-1520). 229 uses: every figure, count, timer and chart label. There are no `tabular-nums` utility uses.
- `kbd, code, pre, samp`: `tabular-nums` (g:1405-1411).
- `.flap`: `tabular-nums lining-nums` (g:836).

React Native's `fontVariant: ['tabular-nums']` only works if the bundled font file contains the `tnum` feature. Check the chosen Poppins files before relying on it.

### 4.7 Text roles

| Role | Classes / CSS | Source |
|---|---|---|
| Page title (`h1`) | `text-[1.65rem] font-semibold leading-[1.15] tracking-[-0.03em] text-paper text-balance sm:text-[1.95rem]` | `ui/page-header.tsx:55` |
| Page line under the title | `mt-2 max-w-2xl text-[0.9rem] leading-relaxed text-paper/65`; tagline part `font-medium text-paper/90` | page-header.tsx:59-60 |
| Panel title (`h2`) | `text-[1rem] font-semibold leading-snug tracking-[-0.02em] text-paper` | `ui/panel.tsx:50` |
| Panel description | `mt-0.5 text-[0.78rem] leading-relaxed text-paper/60` | panel.tsx:54 |
| Card title (`h3`) | `font-display text-[0.95rem] font-semibold tracking-snugg text-paper` | `ui/card.tsx:52` |
| Section heading | `font-display text-[1.05rem] font-semibold tracking-[-0.02em] text-paper`; description `mt-1 text-[0.82rem] text-paper/60` | `ui/misc.tsx:38, 42` |
| Eyebrow | `font-size: 0.78rem; font-weight: 500; line-height: 1.35; letter-spacing: -0.005em; color: rgb(var(--paper) / 0.75)` | g:1500-1508 |
| Dialog title | `text-[1.08rem] font-semibold tracking-[-0.02em] text-paper`; description `mt-0.5 text-[0.84rem] text-paper/60` | `ui/modal.tsx:189, 194` |
| Confirm title | `text-base font-semibold tracking-snugg text-paper`; body `mt-1 text-sm leading-relaxed text-paper/55`; consequence `mt-2 text-[0.78rem] font-medium` | `ui/confirm-dialog.tsx:110, 114, 119` |
| Field label | `mb-2 block text-[0.78rem] font-semibold tracking-snugg text-paper/60` | `ui/form.tsx:15` |
| Field hint / error | `mt-1 text-[0.72rem] leading-relaxed text-paper/55` / `… font-medium text-danger` | form.tsx:130, 137 |
| Field text | `text-sm text-paper`; placeholder `text-paper/35` (raised to `--quiet`) | form.tsx:25 |
| Metric value | `tabular … text-[1.85rem] font-semibold leading-none tracking-[-0.035em] text-paper`; unit `text-[0.95rem] font-medium tracking-[-0.01em] text-paper/60` | panel.tsx:123, 125 |
| Stat value | `tabular font-display text-[1.6rem] font-semibold leading-tight tracking-[-0.035em] text-paper` | misc.tsx:70 |
| Badge | `text-[0.7rem] font-semibold tracking-snugg` | `ui/badge.tsx:33` |
| Button | `font-semibold tracking-snugg`; sm `text-xs`, md `text-sm`, lg `text-[0.95rem]` | `ui/button.tsx:53, 28-33` |
| Sidebar item | `text-[0.84rem]`, active `font-semibold`, rest `font-medium` | `layout/sidebar.tsx:34-38` |
| Sidebar group label | `px-3 pb-1.5 text-[0.72rem] font-medium text-paper/55` | sidebar.tsx:146 |
| Toast | title `text-[0.86rem] font-semibold leading-snug text-paper`; body `mt-0.5 text-[0.78rem] leading-relaxed text-paper/65` | `ui/toast.tsx:136-137` |
| Tooltip | `text-[0.74rem] leading-snug text-paper` | `ui/tooltip.tsx:167` |
| Segmented / chip | `text-xs font-semibold` | misc.tsx:209, 281 |
| Capture trigger label | `font-size: 0.75rem; font-weight: 600; line-height: 1.15` (from 1024px `0.8125rem`) | ct:29-33, 41 |
| Dock badge | `font-size: 0.625rem; font-weight: 700; line-height: 1` | bn:245-247 |
| Ring label | `tabular font-display font-semibold leading-none tracking-[-0.04em]`, size `max(11, round(size × 0.27))` px; `%` at `max(8, round(fontSize × 0.45))` px, `text-paper/55` | `ui/progress.tsx:162-167` |

### 4.8 The wordmark

"DoOrDie" in Comfortaa: bold and tracked `-0.03em` in the shell and the tour header, `-0.04em` on the sign-in screens; the palette footer and the admin shell use semibold with no tracking class:

| Place | Classes | Source |
|---|---|---|
| Sidebar / drawer | `block truncate font-brand text-[1.05rem] font-bold tracking-[-0.03em] text-paper`, with `text-[0.7rem] text-paper/55` "Prep, documented" under it | sidebar.tsx:113-114 |
| Phone top bar (signed out, from 400px wide) | `hidden font-brand text-[0.95rem] font-bold tracking-[-0.03em] text-paper min-[400px]:inline` | topbar.tsx:56 |
| Sign-in screens | `mt-4 font-brand text-[1.6rem] font-bold tracking-[-0.04em] text-paper` | auth-ui.tsx:22 |
| Command palette footer | `ml-auto font-brand font-semibold` (inherits `text-[0.65rem] text-paper/35`) | command-palette.tsx:185, 193 |

The logo mark (`layout/logo.tsx:5-38`) is an SVG on a 32×32 box: circle r 12.5 `stroke-paper/30` width 1.5; circle r 7 `stroke-paper/15` width 1.5; line from (16, 3.5) to (16, 9) `stroke-accent/50` width 1.5, round cap; dot r 2.4 at (16, 3.5) `fill-accent`. In the shell it is drawn at `h-6 w-6`.

### 4.9 Quiet text, per theme

Resolved alphas of `--paper` for secondary text (rules in §1.3):

| Written as | Light | Dark | Lavender |
|---|---|---|---|
| `text-paper/25` … `/55` on a pane, in the shell or in a dialog | 0.7 | 0.56 | 0.65 |
| `text-paper/60`, `/65` there | 0.7 | 0.6 / 0.65 (unchanged) | 0.65 |
| `text-paper/25` … `/65` straight on the page (inside `<main>`, outside any `bg-card`) | 0.74 | as above (Dark is excluded) | 0.66 |
| placeholders `/25` … `/40` | 0.7 | 0.56 | 0.65 |
| chart labels `fill-paper/30`, `/35` | 0.7 | 0.56 | 0.65 |
| gridlines `stroke-paper/[0.06]` | 0.1 | 0.1 | 0.08 |
| `text-paper/70` and above | as written | as written | as written |

### 4.10 Glyphs

Poppins' latin subset has no arrows and no `⌘`; the app draws them as lucide icons instead (`docs/design-system.md:225-233`). Characters listed there as safe: `− — · › » ± % ₹ • “ ” ’`.

---

## 5. Metrics

Tailwind's spacing scale is not extended, so `N` in `p-N`, `gap-N`, `h-N` means `N × 0.25rem` (`h-11` = 2.75rem = 44px at 16px per rem).

### 5.1 Radius

| Class | Value | Source | Uses |
|---|---|---|---|
| `rounded-sm` | `0.125rem` | Tailwind default | 4 |
| `rounded` | `0.25rem` | Tailwind default | 10 |
| `rounded-md` | `0.375rem` | Tailwind default | 30 |
| `rounded-lg` | `0.75rem` | tw:70 | 97 |
| `rounded-xl` | `1rem` | tw:71 | 186 |
| `rounded-2xl` | `1.25rem` | tw:72 | 189 |
| `rounded-3xl` | `1.75rem` | tw:73 | 24 (plus `rounded-t-3xl` 2) |
| `rounded-4xl` | `2.25rem` | tw:74 | 0 |
| `rounded-full` | `9999px` | Tailwind default | 343 |

Arbitrary radii in use: `rounded-[3px]` (6), `rounded-[1.75rem]` (5: rail, docked and flyout sidebar, admin shell, sign-in card), `rounded-[1.25rem]` (3: phone top bar, admin top bar, sign-in logo tile), `rounded-[1.4rem]` (2: desktop top bar, admin top bar), `rounded-[1px]`, `rounded-[2px]` (heatmap cells), `rounded-[0.3rem]` (2 each), `rounded-[1.6rem]`, `rounded-t-[4px]` (bar chart), `rounded-[4px]` (1 each).

Radii written in CSS: stage `1.75rem` (g:1816); `.inset-panel` `1rem` (g:1490); `.glass-strip` `1rem` (g:1897); flap `0.72rem`, from 640px `0.8rem` (g:821, 842); dock `999px` (bn:97); lens `50%` (bn:154); capture trigger `2rem`, from 1024px `2.25rem` (ct:14, 37); dock badge `1rem` (bn:242); edit outline `1rem` (eo:15); loading dots `999px` (g:792).

Conventions (from `docs/design-system.md:237-240`, matching the components): cards `rounded-2xl`; stage and sheets `1.75rem`; buttons, chips and pills `rounded-full`; list rows and fields `rounded-xl`.

### 5.2 Spacing conventions

Most used: `gap-2` (402), `gap-3` (284), `gap-1.5` (226), `gap-1` (146), `gap-4` (144); `p-5` (150), `p-4` (92), `p-6` (86); `px-3` (137), `px-4` (107), `px-3.5` (78), `px-2.5` (69), `px-5` (64); `py-2.5` (109), `py-2` (108), `py-3` (86), `py-1.5` (74).

| Region | Padding | Source |
|---|---|---|
| Page content | `px-4 pt-3`, `sm:px-6`, `lg:px-8 lg:pt-8`, `2xl:px-10`; `max-w-[1480px]`; bottom `calc(var(--bottom-nav-h,0px)+1.5rem)`, from 1024px `max(2.5rem, calc(var(--bottom-nav-h,0px)+1.5rem))` | `layout/app-shell.tsx:288` |
| `Panel` | `p-5`, `sm:p-6`; header `mb-4 gap-3` | `ui/panel.tsx:37, 40` |
| `CardHeader` / `CardBody` | `px-5 pb-3 pt-5` / `px-5 pb-5` | `ui/card.tsx:37, 64` |
| `MetricCard` | `p-5` | panel.tsx:146 |
| Dialog header / body / footer | `px-5 py-4 sm:px-6` / `px-4 py-4 sm:px-5 sm:py-5` / `px-4 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-5`, `gap-2` | `ui/modal.tsx:186, 206, 210` |
| `inset-panel` blocks | typically `px-3.5 py-3` | e.g. sidebar.tsx:168 |

### 5.3 Borders and hairlines

- `* { border-color: rgb(var(--line)); }` (g:1356-1358). Width is the Tailwind `border` (1px): `border` 446 uses, `border-t` 64, `border-b` 29, `border-2` 9.
- Hairline colour: Light `rgb(196 222 240)`, Dark `rgb(40 40 44)`, Lavender `rgb(232 229 242)`.
- A `bg-card` pane with `border-line` repaints its edge as `rgb(var(--glass-edge) / var(--glass-edge-a))`; an `inset-panel` uses `× 0.8`; a field uses `--glass-field-border`; a clear-glass button uses `--lg-border` (values in §6). Dividers inside cards and dialogs (`border-t border-line`, `border-b border-line`) keep the plain `--line`.
- Dashed: `EmptyState` `border border-dashed border-paper/15` (`ui/misc.tsx:95`); chart target lines `border-t border-dashed border-paper/25` (`charts/bar-chart.tsx:55, 76`) and `strokeDasharray="4 4"` (`charts/line-chart.tsx:125`).

### 5.4 Shadows

Tailwind `boxShadow` entries (tw:76-85), resolved, and what actually paints where they are used:

| Name | Config value | Light | Dark | Lavender | What actually paints |
|---|---|---|---|---|---|
| `soft` (tw:78) | `0 1px 2px rgb(var(--shadow) / 0.04), 0 12px 32px -18px rgb(var(--shadow) / 0.16)` | `0 1px 2px rgb(32 88 132 / 0.04), 0 12px 32px -18px rgb(32 88 132 / 0.16)` | `0 1px 2px rgb(0 0 0 / 0.04), 0 12px 32px -18px rgb(0 0 0 / 0.16)` | `0 1px 2px rgb(76 60 160 / 0.04), 0 12px 32px -18px rgb(76 60 160 / 0.16)` | Never painted as written: `.shadow-soft { --tw-shadow: var(--glass-drop) }` (g:1865-1867) replaces it, so it paints `--glass-drop` (row below). |
| `lift` (tw:79) | `0 1px 2px rgb(var(--shadow) / 0.05), 0 24px 48px -24px rgb(var(--shadow) / 0.26)` | `0 1px 2px rgb(32 88 132 / 0.05), 0 24px 48px -24px rgb(32 88 132 / 0.26)` | `0 1px 2px rgb(0 0 0 / 0.05), 0 24px 48px -24px rgb(0 0 0 / 0.26)` | `0 1px 2px rgb(76 60 160 / 0.05), 0 24px 48px -24px rgb(76 60 160 / 0.26)` | Replaced by `--glass-drop-lift` (g:1868-1870), except on `hover:shadow-lift`, which paints this config value (§1.4 item 2). |
| `glow` (tw:80) | `0 24px 60px -28px rgb(var(--shadow) / 0.35), 0 0 0 1px rgb(var(--line))` | `0 24px 60px -28px rgb(32 88 132 / 0.35), 0 0 0 1px rgb(196 222 240)` | `0 24px 60px -28px rgb(0 0 0 / 0.35), 0 0 0 1px rgb(40 40 44)` | `0 24px 60px -28px rgb(76 60 160 / 0.35), 0 0 0 1px rgb(232 229 242)` | Unused. |
| `accent` (tw:83) | `0 10px 26px -12px rgb(var(--accent) / var(--accent-glow, 0.55))` | `0 10px 26px -12px rgb(14 107 196 / 0.6)` | `0 10px 26px -12px rgb(245 245 245 / 0.12)` | `0 10px 26px -12px rgb(108 92 231 / 0.45)` | Replaced by the colour utility: paints `0 10px 26px -12px rgb(var(--accent) / 1)` (§1.4 item 1, row below). |
| `ring` (tw:84) | `0 0 0 1px rgb(var(--line))` | `0 0 0 1px rgb(196 222 240)` | `0 0 0 1px rgb(40 40 44)` | `0 0 0 1px rgb(232 229 242)` | Unused. |
| `--glass-drop` (painted by `shadow-soft`) | `var(--glass-drop)` | `0 1px 2px rgb(32 88 132 / 0.05), 0 16px 36px -22px rgb(32 88 132 / 0.3)` | `0 1px 2px rgb(0 0 0 / 0.4), 0 16px 36px -20px rgb(0 0 0 / 0.75)` | `0 1px 2px rgb(76 60 160 / 0.04), 0 10px 28px -16px rgb(76 60 160 / 0.16)` | g:149, 249, 349 |
| `--glass-drop-lift` (painted by `shadow-lift`) | `var(--glass-drop-lift)` | `0 2px 8px rgb(32 88 132 / 0.08), 0 30px 64px -28px rgb(32 88 132 / 0.42)` | `0 2px 8px rgb(0 0 0 / 0.45), 0 30px 64px -28px rgb(0 0 0 / 0.85)` | `0 2px 6px rgb(76 60 160 / 0.06), 0 22px 48px -22px rgb(76 60 160 / 0.26)` | g:150, 250, 350 |
| `shadow-accent` as rendered | `0 10px 26px -12px rgb(var(--accent) / 1)` | `0 10px 26px -12px rgb(14 107 196 / 1)` | `0 10px 26px -12px rgb(245 245 245 / 1)` | `0 10px 26px -12px rgb(108 92 231 / 1)` | build `.shadow-accent` rules |

`shadow-glow` and `shadow-ring` are not used by any component (0 matches; absent from the build).

### 5.5 Opacity scale

Allowed modifier steps: `0, 5, 10, … 100` (`scripts/check-opacity-utilities.mjs:19-21`) plus arbitrary `/[0.xx]`. Most used, by colour:

| Colour | Steps (uses) |
|---|---|
| `text-paper` | none (763), `/55` (277), `/60` (267), `/50` (192), `/45` (180), `/65` (160), `/70` (148), `/80` (118), `/40` (117), `/75` (113), `/35` (69), `/85` (32), `/30` (28), `/25` (12), `/90` (5) |
| `bg-paper` | `/[0.03]` (73), `/[0.06]` (64), `/[0.02]` (52), `/[0.05]` (33), `/[0.04]` (32), `/10` (16), `/15` (15), `/30` (12), `/[0.08]` (7) |
| `border-paper` | `/25` (63), `/30` (14), `/20` (14), `/[0.06]` (11), `/15` (9) |
| `bg-accent` | none (106), `/10` (49), `/15` (35), `/[0.06]` (17), `/[0.12]` (12), `/[0.08]` (9), `/[0.07]` (8) |
| `border-accent` | `/35` (24), `/40` (24), none (22), `/25` (15), `/30` (14) |
| `ring-accent` | `/45` (57), none (9) |
| `bg-scrim` | `/40` (3), `/45` (3), `/50` (2), `/15` (2), `/60` (1) |
| status tints `bg-positive`, `bg-danger`, `bg-warning` | `/10` and `/15` most often |

Secondary text below the theme floor is raised (§4.9). Disabled controls use `disabled:opacity-40` (`ui/button.tsx:56`, `ui/switch.tsx:34`).

### 5.6 Z-index layers

| Layer | Value | Where |
|---|---|---|
| Backdrop | `-z-10` | `app-shell.tsx:187` (`fixed inset-0`) |
| Local stacking | `z-10`, `z-20` | charts, graph, cards |
| Top bar, dock | `z-30` | `topbar.tsx:46`; `bottom-nav.tsx:73` |
| Drawer and flyout scrims | `z-40` | `app-shell.tsx:226, 258` |
| Drawer, flyout, dialogs, command palette | `z-50` | `app-shell.tsx:235, 266`; `ui/modal.tsx:152`; `command-palette.tsx:109` |
| Account and notification scrim / panel | `z-[55]` / `z-[56]` | `account/account-menu.tsx:96, 111`; `notifications/centre.tsx:198, 217` |
| Install prompt | `z-[60]` | `pwa/install-prompt.tsx:35` |
| "New version" bar | `z-[65]` | `pwa/pwa-layer.tsx:62` |
| Offline pill | `z-[70]` | `pwa/pwa-layer.tsx:45` |
| Toasts | `z-[75]` | `ui/toast.tsx:68` |
| Tooltips | `z-[80]` | `ui/tooltip.tsx:167` |
| Page progress bar | `90` | g:744 |
| Feature tour | `z-[95]` | `tour/feature-tour.tsx:127` |

Inside the dock: lens track `1`, lens `::before` `-1`, actions and capture trigger `2` (bn:140, 164, 189, 198).

### 5.7 Component dimensions

**Desktop shell (from 1024px)** (`layout/app-shell.tsx`)

| Part | Values | Source |
|---|---|---|
| Root | `relative flex h-[100dvh] overflow-hidden` | app-shell.tsx:178 |
| Rail column | `flex shrink-0 py-3 pl-3` | app-shell.tsx:191 |
| Rail | `w-[4.75rem]` (76px), `rounded-[1.75rem]`, `py-4`, `chrome-glass` | `layout/nav-rail.tsx:122` |
| Rail items | `h-11 w-11 rounded-2xl`; icon `h-[1.15rem] w-[1.15rem]` | nav-rail.tsx:85, 94 |
| Rail utilities | `gap-1.5 border-t border-line pt-3`; `IconButton size="lg"` with `rounded-2xl` | nav-rail.tsx:159-166 |
| Rail account button | `h-12 w-12 rounded-full`, avatar `md` | account-menu.tsx:49, 52 |
| Sidebar handle | `chrome-glass absolute -right-[1.85rem] top-1/2 h-9 w-9 -translate-y-1/2 rounded-full`; chevron `h-3.5 w-3.5`, rotates 180° when open | nav-rail.tsx:145-147 |
| Docked sidebar (from 1280px) | wrapper animates `width` 0 → `16rem`, `marginLeft` 0 → `0.75rem`, opacity 0 → 1 in 0.3 s, ease `[0.22, 1, 0.36, 1]`; aside `w-64` `chrome-glass rounded-[1.75rem]` | app-shell.tsx:200-207; `layout/sidebar.tsx:97-99` |
| Flyout sidebar (1024-1279px) | `fixed bottom-3 left-[6.25rem] top-3 z-50`; `drawer-surface rounded-[1.75rem] border border-line shadow-lift`, `w-64`; enters from `x: -12`, opacity 0, in 0.22 s; scrim `bg-scrim/15` | app-shell.tsx:224-247; sidebar.tsx:101 |
| Page column | `flex min-w-0 flex-1 flex-col gap-3 lg:py-3 lg:pl-3 lg:pr-3` | app-shell.tsx:284 |
| Top bar | `h-[3.75rem]` (60px), `rounded-[1.4rem]`, `px-2.5`, `gap-2` | `layout/topbar.tsx:47` |
| Search field in the top bar | `h-11 max-w-[44rem] flex-1 rounded-[1rem] px-3.5 gap-3`; icon `h-[1.1rem]`; text `text-[0.9rem]`; hover `bg-[var(--nav-hover)]` | topbar.tsx:71-74 |
| Stage | `rounded 1.75rem`, scrolls (`overflow-y-auto`) | app-shell.tsx:286; g:1810-1818 |

**Phone shell (below 1024px)**

| Part | Values | Source |
|---|---|---|
| Top bar | outer `px-3 pt-3`; bar `h-14` (56px), `rounded-[1.25rem]`, `px-2`, `gap-1.5` (`sm:gap-2`) | topbar.tsx:46-47 |
| Top bar items | menu `IconButton` (40px, icon `h-5 w-5`); logo `h-6 w-6` and wordmark when signed out; spacer; search `IconButton`; tour button `lg-clear h-10 w-10 rounded-full` (icon `h-5 w-5`); notifications `lg-clear h-10 w-10 rounded-full`; account `h-10 w-10 rounded-full` with avatar `sm` | topbar.tsx:48-111; `tour/tour-button.tsx:31-37`; centre.tsx:350; account-menu.tsx:47-52 |
| Page | edge to edge on the backdrop, no stage panel | g:1808-1818 |
| Drawer | `fixed inset-y-0 left-0 z-50`, `w-[17.5rem]` (280px), `drawer-surface`; spring `damping: 32, stiffness: 320` from `x: "-100%"`; scrim `bg-scrim/50 backdrop-blur-[2px]` | app-shell.tsx:256-271; sidebar.tsx:98 |
| Drawer header | `px-5 pb-3 pt-5`, logo tile `h-10 w-10 rounded-2xl border border-line bg-card shadow-soft` | sidebar.tsx:105-110 |
| Drawer search | `field flex w-full items-center gap-2.5 rounded-xl border border-line bg-paper/[0.03] px-3.5 py-2.5 text-sm text-paper/60`, icon `h-4 w-4` | sidebar.tsx:126-138 |
| Nav list | `space-y-5 px-3 pb-6 pt-2`, with `mask-fade-b`; groups `space-y-0.5` | sidebar.tsx:143-147 |
| Nav item | `gap-3 rounded-xl px-3 py-[0.55rem] text-[0.84rem]`; icon `h-[1.05rem] w-[1.05rem]`. Computed height: 0.55rem × 2 + 0.84rem × 1.5 = 2.36rem (37.76px) | sidebar.tsx:34, 42 |
| Count badge | `h-5 min-w-5 rounded-full bg-accent px-1.5 text-[0.62rem] font-semibold leading-none text-accent-fg` | sidebar.tsx:47 |
| Drawer footer | `space-y-2 border-t border-line p-3`; countdown `inset-panel px-3.5 py-3` with `Progress` `mt-2 h-1`; profile row avatar `md` and Appearance `IconButton` | sidebar.tsx:166-193 |

**Quick-actions dock** (`bottom-nav.module.css`, rendered by `layout/bottom-nav.tsx`)

| | Phone (below 1024px) | Desktop (from 1024px) | Source |
|---|---|---|---|
| Wrapper | `fixed inset-x-0 z-30 flex items-center justify-center pointer-events-none`; height `var(--quick-actions-height)` = `5rem`; bottom `max(0.5rem, env(safe-area-inset-bottom))` | height `5.625rem`; bottom `max(1rem, env(safe-area-inset-bottom))` | bottom-nav.tsx:73; bn:7-12; g:2249-2263 |
| Pill | `width: min(15.75rem, calc(100% - 2rem))`; grid `1fr auto 1fr`, one row `3.5rem`; `border-radius: 999px` | `width: 18.45rem`; row `3.9375rem` | bn:90-101, 267-270 |
| Pill without capture (`.compact`) | `width: min(11rem, calc(100% - 2rem))`; columns `1fr 1fr` | `width: 11.7rem` | bn:191-194, 272 |
| Centre column / trigger width | `--dock-center-width: 6rem` | `6.975rem` | bn:8, 263 |
| Lens | circle, diameter `var(--quick-actions-height)` (`5rem`), centred, so it rises `0.75rem` above and below the `3.5rem` pill (computed) | `5.625rem` over `3.9375rem` | bn:146-160 |
| Lens travel | `translateX(calc((100% + 6rem) / ±4))` of the pill width; at full width (15.75rem) that is ±5.4375rem (computed) | `(100% + 6.975rem) / ±4`, ±6.35625rem at 18.45rem (computed) | bn:250-256 |
| Action buttons | `min-height: 44px; height: 100%`; `touch-action: manipulation` | same | bn:196-207 |
| Icons | `1.375rem` square, `stroke-width: 2.25` | `1.4625rem` | bn:222-226, 274-277 |
| Help badge | `top: -0.4rem; left: 0.9rem; min-width: 1rem; height: 1rem; padding-inline: 0.2rem; border-radius: 1rem`; `0.625rem/700/1`; shows `9+` above 9 | same | bn:233-248; bottom-nav.tsx:114 |

**Capture trigger** (centre of the dock, `capture/capture-trigger.tsx`, ct:)

| | Phone | Desktop (from 1024px) | Source |
|---|---|---|---|
| Box | `width: var(--dock-center-width)` (`6rem`), `height: var(--quick-actions-height)` (`5rem`), `max-width: 45vw`, `grid-area: 1 / 2`, column flex centred, `gap: 0.3rem` | `6.975rem` × `5.625rem` | ct:1-16 |
| Radius | `2rem` | `2.25rem` | ct:14, 37 |
| Plus icon | lucide `Plus`, `1.625rem` square, `strokeWidth={2.5}` | `1.8rem` | ct:23-27, 40; capture-trigger.tsx:27 |
| Label | "Log entry", `0.75rem / 600 / 1.15` | `0.8125rem` | ct:29-33, 41; capture-trigger.tsx:28 |

**Controls**

| Control | Size | Padding / radius / text | Source |
|---|---|---|---|
| `Button` sm | `h-9` (36px) | `px-3.5`, `rounded-full`, `text-xs` | `ui/button.tsx:29` |
| `Button` md (default) | `h-10` (40px) | `px-4`, `text-sm` | button.tsx:30 |
| `Button` lg | `h-12` (48px) | `px-6`, `text-[0.95rem]` | button.tsx:31 |
| `Button` icon | `h-10 w-10` | `p-0` | button.tsx:32 |
| `IconButton` sm / md / lg | `h-8 w-8` / `h-10 w-10` / `h-11 w-11` | `rounded-full` | button.tsx:101 |
| Input, select | `min-h-11` (44px), `w-full` | `px-3.5 py-2.5`, `rounded-xl`, `text-sm`; select adds `pr-9` and a 16×16 chevron (`stroke='%23888' stroke-width='2'`) at `right 0.75rem center` | `ui/form.tsx:25, 53-58` |
| Textarea | `min-h-[88px]` | `leading-relaxed`, `resize-y` | form.tsx:41 |
| Switch | `h-6 w-11` (24 × 44px), 1px border | thumb `h-[1.125rem] w-[1.125rem]`, `top-0.5`, `left-0.5` → `left-[1.4375rem]` when on | `ui/switch.tsx:32-42` |
| Segmented control | track `p-1 gap-0.5 rounded-full border` | segments `py-1.5 px-3.5` (compact `px-2.5 sm:px-3.5`), `text-xs font-semibold`; pill `top-1 bottom-1` | `ui/misc.tsx:185, 193, 209-210` |
| Chip | | `px-3.5 py-1.5 rounded-full border text-xs font-semibold` | misc.tsx:281 |
| Badge | | `px-2.5 py-1 rounded-full text-[0.7rem] font-semibold` | `ui/badge.tsx:33` |
| Avatar xs / sm / md / lg | `h-6` / `h-8` / `h-9` / `h-11` square | text `0.56rem` / `0.66rem` / `0.72rem` / `text-sm` | `ui/avatar.tsx:4-9` |
| Rating pip | `h-9 flex-1` | `rounded-xl border text-xs font-semibold` | form.tsx:168 |
| Dialog close | `h-11 w-11` | `rounded-full border border-line` | `ui/modal.tsx:200` |
| Panel icon tile | `h-9 w-9` | `rounded-xl bg-accent/10 text-accent`, icon `h-[1.05rem]` | panel.tsx:43-44 |
| Page-header icon tile | `h-12 w-12` (from 640px) | `rounded-2xl border border-line bg-card shadow-soft text-accent`, icon `h-[1.3rem]` `strokeWidth={1.9}` | page-header.tsx:48-50 |
| Empty state | | `rounded-2xl border border-dashed border-paper/15 bg-paper/[0.015] px-6 py-14`; icon tile `h-12 w-12 rounded-2xl bg-accent/10 ring-1 ring-accent/15` | misc.tsx:95-100 |
| Dialog | phone: bottom sheet, full width, `rounded-t-3xl`, `max-h-[92dvh]`; from 640px: centred, `rounded-3xl`, `sm:max-w-lg` (32rem), `sm:p-4` around it | | modal.tsx:152-183 |
| Command palette | `max-w-xl` (36rem), `rounded-3xl`, `pt-[12vh]`; input row `h-14`; rows `rounded-2xl px-3 py-2.5` with `h-9 w-9 rounded-xl` icon tiles | | command-palette.tsx:109-167 |
| Account menu / notifications | phone: `fixed inset-x-2 bottom-2` sheets, `rounded-3xl` (notifications also `top-16`); from 640px floating, `w-[21rem]` / `w-[24rem]` | | account-menu.tsx:111-112; centre.tsx:217-218 |
| Toast | `max-w-sm` (24rem) | `rounded-2xl px-3.5 py-3 gap-3`; icon circle `h-7 w-7`; stack `bottom-[calc(var(--bottom-nav-h,0px)+0.75rem)]`, centred with `px-3` on phones, `sm:right-5` | `ui/toast.tsx:68, 105-109` |
| Tooltip | `max-w-[17rem]` | `rounded-xl px-3 py-2`; 8px from the trigger, 8px from screen edges; opens after 380 ms (120 ms on keyboard focus) | `ui/tooltip.tsx:33-40, 126, 167` |
| Progress bar | `h-1.5` track | `rounded-full`; fill at least `0.375rem` once above 0 | `ui/progress.tsx:121, 140` |
| Progress ring | default `size` 64, `stroke` 6; ticks from 56px (60 ticks from 84px, else 40) | | progress.tsx:184-218 |
| Heatmap cell | up to 20px, at least 11px, `gap` 3px, `rounded-[2px]`; aims at 13 weeks across | | `charts/heatmap.tsx:20-29, 76-79, 191` |

### 5.8 Touch targets

44px (`min-h-11`, `h-11`): fields (form.tsx:25), Daily Capture tabs (capture-workspace.tsx:996), `CaptureSectionButton` (capture-trigger.tsx:44), dock actions (`min-height: 44px`, bn:202), `IconButton size="lg"`, dialog close (modal.tsx:200). Below 44px: `IconButton` md 40px (every phone top-bar control), `IconButton` sm 32px, `Button` sm 36px, toast dismiss 28px (toast.tsx:155), list chip remove 24px, which the code marks as meeting WCAG 2.5.8 through the pill's padding (form.tsx:227-228). Dock actions and the trigger set `touch-action: manipulation` (bn:206; ct:6).

### 5.9 Safe areas

| Use | Expression | Source |
|---|---|---|
| Dock offset | `max(0.5rem, env(safe-area-inset-bottom))`; from 1024px `max(1rem, env(safe-area-inset-bottom))` | g:2251, 2261 |
| Content clearance above the dock | `calc(var(--bottom-nav-h,0px)+1.5rem)` | app-shell.tsx:288 |
| Toasts, update bar | `bottom-[calc(var(--bottom-nav-h,0px)+0.75rem)]` | toast.tsx:68; pwa-layer.tsx:62 |
| Dialog footer | `pb-[max(0.875rem,env(safe-area-inset-bottom))]` | modal.tsx:210 |
| Daily Capture sheet (below 640px) | `max-height: min(97dvh, calc(100dvh - env(safe-area-inset-top)))` | g:2268 |
| Feature tour header / footer | `pt-[max(env(safe-area-inset-top),0.85rem)]` / `pb-[max(env(safe-area-inset-bottom),0.9rem)]` | `tour/feature-tour.tsx:142, 201` |

The viewport export sets no `viewportFit` (layout.tsx:75-84), so how large the `env()` insets are on the web depends on the browser and display mode. The native app should use the device's real insets inside the same `max()` expressions. The top bar has no top inset term; on the web it sits `0.75rem` below the top of the viewport (topbar.tsx:46).

---

## 6. Materials

### 6.0 How the materials work, and how to read this section

The layers, back to front (g:1751-1780):

| Layer | Selector | Blur |
|---|---|---|
| backdrop | `.app-backdrop` | none (static gradients) |
| shell | `.chrome-glass` (rail, sidebar, top bar), `.drawer-surface` | `--shell-filter` |
| stage | `.app-stage` (the page panel, from 1024px) | none |
| panel | `.bg-card` (cards) | none |
| inner | `.bg-card` inside `.bg-card`, `.inset-panel`, `.bg-card-2` | none |
| overlay | `.bg-card` + `.shadow-lift`, `.glass-overlay` (dialogs, menus, palette, tooltips, toasts) | `--glass-overlay-filter`, except a dialog over a blurred scrim (`.glass-on-scrim`) |
| sticky header | `.glass-sticky.glass-sticky` | `--glass-chrome-filter` |
| field | `.field` | none |
| buttons | liquid glass, clear or tinted (g:1932-2046) | `--lg-blur`, but `none` inside the page (`.app-stage`, g:1804-1806) |

The materials are matched from classes the markup already has (`bg-card`, `border-line`, `rounded-full` …), not from a dedicated class on each component (g:1768-1772). Each rule has the weight of one utility, so it beats the plain utility it replaces and loses to `hover:` and `focus:` variants (§1.3).

Reading the tables:

- A **Source** block reproduces the rule verbatim with its line range.
- The **resolved** table lists only declarations whose value depends on a variable. Fixed values are in the source block.
- `backdrop-filter` rows stand for both `backdrop-filter` and `-webkit-backdrop-filter`, which are always written with the same value.
- Rows marked **↳** show a variant and appear only where the value differs from the row above: `≤640px` (g:599-606), `reduced transparency` (attribute or OS setting, §3.2), `no backdrop-filter` (§3.3), `inside .app-stage` (page content, where `--lg-blur: none`).
- Tailwind placeholder layers `0 0 #0000` are dropped from shadows. When the element also has a Tailwind ring (keyboard focus), the ring layers appear where `var(--tw-ring-offset-shadow…)` and `var(--tw-ring-shadow…)` sit in the list.

**React Native gaps**, flagged on each recipe:

| Flag | CSS feature | Native approach (suggestion) |
|---|---|---|
| **BF** | `backdrop-filter: blur() saturate()` | a native blur view. `saturate()` has no direct equivalent in common blur views, so the saturation boost is lost or must be approximated with the tint |
| **CONIC** | `conic-gradient()` | not in RN; draw with react-native-svg or Skia, or pre-render |
| **MASK** | `mask` / `mask-composite: exclude` | not in RN; an SVG stroke ring or a masked view library |
| **PROP** | `@property` + animated custom property | animate the angle directly (Reanimated) |
| **MIX** | `color-mix()` | precompute the colours (values given in §2.6) |
| **SVGF** | SVG filter `url(#…)` | not in RN core; react-native-svg filter support depends on its version, or use a pre-blurred stroke |
| **PSEUDO** | `::before` / `::after` | extra child views |
| **DROP** | `filter: drop-shadow()` | RN `filter` supports it on Android only; iOS needs a shadow on a wrapping view or an SVG glow |
| **CALC** | `min()`, `max()`, `calc()` with `env()` or `%` | compute in layout code |

No rule in scope uses `mix-blend-mode` (0 matches in `src`).

### 6.1 Backdrop

The environment behind everything: `<div aria-hidden className="app-backdrop pointer-events-none fixed inset-0 -z-10" />` (`layout/app-shell.tsx:187`). `body` paints `rgb(var(--ink))` as well (g:1381). Dark has no gradient (`--backdrop: none`).

**Source**

```css
/* src/app/globals.css:1784-1787 */
.app-backdrop {
  background-color: rgb(var(--ink));
  background-image: var(--backdrop);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` (g:1785) | `rgb(214 238 251)` | `rgb(0 0 0)` | `rgb(247 246 252)` |
| `background-image` (g:1786) | `radial-gradient(64% 54% at 22% -12%, rgb(255 255 255 / 0.95), transparent 68%), radial-gradient(38% 62% at -6% 58%, rgb(100 188 235 / 0.62), transparent 72%), radial-gradient(44% 44% at 104% 6%, rgb(186 226 250 / 0.9), transparent 70%), radial-gradient(50% 44% at 68% 58%, rgb(255 255 255 / 0.32), transparent 72%), radial-gradient(56% 50% at 94% 106%, rgb(122 196 240 / 0.46), transparent 72%), radial-gradient(46% 40% at 16% 104%, rgb(160 222 248 / 0.5), transparent 72%), linear-gradient(165deg, rgb(226 243 253) 0%, rgb(211 236 251) 55%, rgb(198 230 249) 100%)` | `none` | `radial-gradient(42% 46% at 50% 16%, rgb(186 160 255 / 0.5), transparent 70%), radial-gradient(34% 40% at 22% 30%, rgb(255 196 168 / 0.5), transparent 70%), radial-gradient(30% 36% at 80% 24%, rgb(244 182 255 / 0.4), transparent 70%), radial-gradient(40% 44% at 6% 94%, rgb(120 226 212 / 0.38), transparent 70%), radial-gradient(40% 44% at 96% 96%, rgb(196 180 255 / 0.34), transparent 70%), linear-gradient(180deg, rgb(252 251 255) 0%, rgb(247 246 252) 60%, rgb(243 241 250) 100%)` |

Gaps: none beyond stacking seven `radial-gradient()`/`linear-gradient()` layers (Light) or six (Lavender) in one `backgroundImage`. Percentages such as `64% 54% at 22% -12%` are ellipse radii and centres relative to the element; positions outside 0-100% are deliberate.

### 6.2 Shell glass (`.chrome-glass`)

Used by the top bar (`topbar.tsx:47`), the rail (`nav-rail.tsx:122`), the docked sidebar (`sidebar.tsx:99`) and the sidebar handle (`nav-rail.tsx:145`). The quick-actions dock does not use it (it has its own material, §6.21), although g:1758-1759 still lists it.

**Source**

```css
/* src/app/globals.css:1789-1795 */
.chrome-glass {
  background-color: var(--shell-bg);
  border: 1px solid var(--shell-border);
  box-shadow: var(--shell-shadow);
  -webkit-backdrop-filter: var(--shell-filter);
  backdrop-filter: var(--shell-filter);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` (g:1790) | `rgb(255 255 255 / 0.42)` | `rgb(0 0 0 / 0.7)` | `rgb(255 255 255 / 0.78)` |
| ↳ reduced transparency | `rgb(246 251 255 / 0.97)` | `rgb(0 0 0)` | `rgb(255 255 255 / 0.98)` |
| ↳ no backdrop-filter | `rgb(244 250 255 / 0.95)` | `rgb(0 0 0 / 0.96)` | `rgb(255 255 255 / 0.96)` |
| `border` (g:1791) | `1px solid rgb(255 255 255 / 0.78)` | `1px solid rgb(255 255 255 / 0.09)` | `1px solid rgb(234 231 244)` |
| `box-shadow` (g:1792) | `inset 0 1px 0 rgb(255 255 255 / 0.9), 0 0 0 1px rgb(32 88 132 / 0.04), 0 20px 44px -26px rgb(32 88 132 / 0.34)` | `inset 0 1px 0 rgb(255 255 255 / 0.05)` | `0 1px 2px rgb(76 60 160 / 0.04), 0 12px 32px -20px rgb(76 60 160 / 0.2)` |
| `backdrop-filter` (g:1794) | `blur(24px) saturate(1.5)` | `blur(24px) saturate(1.2)` | `blur(20px) saturate(1.4)` |
| ↳ ≤640px | `blur(18px) saturate(1.4)` | `blur(18px) saturate(1.4)` | `blur(18px) saturate(1.4)` |
| ↳ reduced transparency | `none` | `none` | `none` |

Gaps: **BF**.

### 6.3 Stage (`.app-stage`)

`<main className="app-stage no-scrollbar relative min-h-0 flex-1 overflow-y-auto">` (`app-shell.tsx:286`). Below 1024px it only sets `--lg-blur: none`; the page sits on the backdrop. A phone-sized native app therefore never draws the stage panel.

**Source**

```css
/* src/app/globals.css:1804-1806 */
.app-stage {
  --lg-blur: none;
}
```

```css
/* src/app/globals.css:1810-1818 */
@media (min-width: 1024px) {
  .app-stage {
    background-color: var(--stage-bg);
    background-image: var(--stage-image);
    border: 1px solid var(--stage-border);
    box-shadow: var(--stage-shadow);
    border-radius: 1.75rem;
  }
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` — from 1024px (g:1812) | `rgb(255 255 255 / 0.28)` | `rgb(0 0 0)` | `rgb(255 255 255 / 0.42)` |
| ↳ reduced transparency | `rgb(234 245 253 / 0.96)` | · | `rgb(251 250 255 / 0.97)` |
| `background-image` — from 1024px (g:1813) | `none` | `none` | `none` |
| `border` — from 1024px (g:1814) | `1px solid rgb(255 255 255 / 0.62)` | `1px solid rgb(255 255 255 / 0.08)` | `1px solid rgb(234 231 244 / 0.85)` |
| `box-shadow` — from 1024px (g:1815) | `inset 0 1px 0 rgb(255 255 255 / 0.75), 0 24px 60px -38px rgb(32 88 132 / 0.34)` | `none` | `0 1px 2px rgb(76 60 160 / 0.03), 0 24px 60px -40px rgb(76 60 160 / 0.25)` |

Gaps: none.

### 6.4 Drawer and flyout (`.drawer-surface`)

The phone drawer (`sidebar.tsx:98`, `w-[17.5rem]`) and the 1024-1279px flyout (`sidebar.tsx:101`, which adds `rounded-[1.75rem] border border-line shadow-lift`, so its left, top and bottom edges are `rgb(var(--line))` and its right edge `var(--drawer-border)`, with `box-shadow` = `var(--glass-drop-lift)`).

**Source**

```css
/* src/app/globals.css:1822-1827 */
.drawer-surface {
  background-color: var(--drawer-bg);
  border-right: 1px solid var(--drawer-border);
  -webkit-backdrop-filter: var(--shell-filter);
  backdrop-filter: var(--shell-filter);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` (g:1823) | `rgb(244 250 255 / 0.94)` | `rgb(10 10 11 / 0.97)` | `rgb(255 255 255 / 0.96)` |
| ↳ reduced transparency | `rgb(246 251 255)` | `rgb(10 10 11)` | `rgb(255 255 255)` |
| ↳ no backdrop-filter | `rgb(244 250 255)` | `rgb(10 10 11)` | `rgb(255 255 255)` |
| `border-right` (g:1824) | `1px solid rgb(255 255 255 / 0.8)` | `1px solid rgb(255 255 255 / 0.08)` | `1px solid rgb(234 231 244)` |
| `backdrop-filter` (g:1826) | `blur(24px) saturate(1.5)` | `blur(24px) saturate(1.2)` | `blur(20px) saturate(1.4)` |
| ↳ ≤640px | `blur(18px) saturate(1.4)` | `blur(18px) saturate(1.4)` | `blur(18px) saturate(1.4)` |
| ↳ reduced transparency | `none` | `none` | `none` |

Gaps: **BF**.

### 6.5 Panel: every `bg-card` surface (the `Card`)

`Card` is `min-w-0 rounded-2xl border border-line bg-card shadow-soft`; with `hover` it adds `transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-accent/35 hover:shadow-lift` (`ui/card.tsx:20-22`). `Panel` and `MetricCard` are cards (`ui/panel.tsx:37, 146`). Panels do not blur: their glass is translucency, a top sheen, a corner glint and a lit edge (g:1774-1779).

The resolved table assumes `shadow-soft`, as on `Card`. "Card hover (rendered)" rows apply the cascade outcome from §1.4 item 2.

**Source**

```css
/* src/app/globals.css:1832-1841 */
:is(.bg-card, .bg-card\/60, .bg-card\/80, .bg-card\/85, .bg-card\/95) {
  background-color: rgb(var(--glass-tint) / var(--glass-panel-a));
  background-image: var(--glass-glint), var(--glass-sheen);
  box-shadow:
    inset 0 1px 0 0 rgb(255 255 255 / var(--glass-rim-a)),
    0 0 0 1px rgb(var(--glass-outline) / var(--glass-outline-a)),
    var(--tw-ring-offset-shadow, 0 0 #0000),
    var(--tw-ring-shadow, 0 0 #0000),
    var(--tw-shadow, 0 0 #0000);
}
```

```css
/* src/app/globals.css:1844-1846 */
:is(.bg-card, .bg-card\/60, .bg-card\/80, .bg-card\/85, .bg-card\/95):where(.border-line) {
  border-color: rgb(var(--glass-edge) / var(--glass-edge-a));
}
```

```css
/* src/app/globals.css:1848-1850 */
.bg-card:where(.hover\:shadow-lift):hover {
  background-color: rgb(var(--glass-tint) / calc(var(--glass-panel-a) + 0.1));
}
```

```css
/* src/app/globals.css:1865-1867 */
.shadow-soft {
  --tw-shadow: var(--glass-drop);
}
```

```css
/* src/app/globals.css:1868-1870 */
:is(.shadow-lift, .hover\:shadow-lift:hover) {
  --tw-shadow: var(--glass-drop-lift);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` — rest (g:1833) | `rgb(255 255 255 / 0.6)` | `rgb(28 28 31 / 0.72)` | `rgb(255 255 255 / 0.9)` |
| ↳ reduced transparency | `rgb(255 255 255 / 0.94)` | `rgb(28 28 31 / 0.94)` | `rgb(255 255 255 / 0.94)` |
| `background-image` — rest (g:1834) | `radial-gradient(90% 60% at 0% 0%, rgb(255 255 255 / 0.3), rgb(255 255 255 / 0) 60%), linear-gradient(180deg, rgb(255 255 255 / 0.5) 0%, rgb(255 255 255 / 0.12) 36%, rgb(255 255 255 / 0) 62%, rgb(214 236 252 / 0.22) 100%)` | `none, linear-gradient(180deg, rgb(255 255 255 / 0.04) 0%, rgb(255 255 255 / 0.01) 38%, rgb(255 255 255 / 0) 66%)` | `none, none` |
| `box-shadow` — rest (g:1835) | `inset 0 1px 0 0 rgb(255 255 255 / 0.95), 0 0 0 1px rgb(32 88 132 / 0.06), 0 1px 2px rgb(32 88 132 / 0.05), 0 16px 36px -22px rgb(32 88 132 / 0.3)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.1), 0 0 0 1px rgb(0 0 0 / 0.35), 0 1px 2px rgb(0 0 0 / 0.4), 0 16px 36px -20px rgb(0 0 0 / 0.75)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.9), 0 0 0 1px rgb(76 60 160 / 0.03), 0 1px 2px rgb(76 60 160 / 0.04), 0 10px 28px -16px rgb(76 60 160 / 0.16)` |
| `border-color` — where `border-line` (g:1845) | `rgb(255 255 255 / 0.85)` | `rgb(255 255 255 / 0.09)` | `rgb(234 231 244 / 1)` |
| `background-color` — hover, interactive cards (g:1849) | `rgb(255 255 255 / 0.7)` | `rgb(28 28 31 / 0.82)` | `rgb(255 255 255 / 1)` |
| ↳ reduced transparency | `rgb(255 255 255 / 1)` (`calc(0.94 + 0.1)` = 1.04, clamped to 1) | `rgb(28 28 31 / 1)` (clamped) | `rgb(255 255 255 / 1)` (clamped) |
| `--tw-shadow` (g:1866) | `0 1px 2px rgb(32 88 132 / 0.05), 0 16px 36px -22px rgb(32 88 132 / 0.3)` | `0 1px 2px rgb(0 0 0 / 0.4), 0 16px 36px -20px rgb(0 0 0 / 0.75)` | `0 1px 2px rgb(76 60 160 / 0.04), 0 10px 28px -16px rgb(76 60 160 / 0.16)` |
| `--tw-shadow` (g:1869) | `0 2px 8px rgb(32 88 132 / 0.08), 0 30px 64px -28px rgb(32 88 132 / 0.42)` | `0 2px 8px rgb(0 0 0 / 0.45), 0 30px 64px -28px rgb(0 0 0 / 0.85)` | `0 2px 6px rgb(76 60 160 / 0.06), 0 22px 48px -22px rgb(76 60 160 / 0.26)` |
| Card hover (rendered): `box-shadow` (tw:79, §1.4 item 2) | `0 1px 2px rgb(32 88 132 / 0.05), 0 24px 48px -24px rgb(32 88 132 / 0.26)` | `0 1px 2px rgb(0 0 0 / 0.05), 0 24px 48px -24px rgb(0 0 0 / 0.26)` | `0 1px 2px rgb(76 60 160 / 0.05), 0 24px 48px -24px rgb(76 60 160 / 0.26)` |
| Card hover (rendered): `border-color` (card.tsx:22) | `rgb(14 107 196 / 0.35)` | `rgb(245 245 245 / 0.35)` | `rgb(108 92 231 / 0.35)` |
| Card hover: `transform` (card.tsx:22) | `translateY(-0.125rem)` | `translateY(-0.125rem)` | `translateY(-0.125rem)` |

States: rest and hover as above; no pressed, selected or disabled styling on `Card`. Interactive `MetricCard` (`href` set) is a `Card hover` with a full-cover link (`panel.tsx:146-150`).

Gaps: none in RN 0.88 terms (layered gradients and multi-layer shadows are supported); the inset `0 0 0 1px` outline and inset top rim are `inset` shadows.

### 6.6 Inner surface: a `bg-card` inside a card or overlay, `.inset-panel`, `.bg-card-2`

A tile, chip or block inside a card is a lighter, flatter pane (g:1852-1862). It keeps the panel's box-shadow and edge. `.inset-panel` starts from `@layer components` (g:1487-1491) and is repainted here. `.bg-card-2` has no uses in `src`.

**Source**

```css
/* src/app/globals.css:1487-1491 */
  .inset-panel {
    background-color: rgb(var(--card-2));
    border: 1px solid rgb(var(--line) / 0.8);
    border-radius: 1rem;
  }
```

```css
/* src/app/globals.css:1855-1858 */
:is(.bg-card, .bg-card\/60, .bg-card\/80, .bg-card\/85, .bg-card\/95):where(:is(.bg-card, .bg-card\/60, .bg-card\/80, .bg-card\/85, .bg-card\/95, .glass-overlay) *) {
  background-color: rgb(var(--glass-inner-tint) / var(--glass-inner-a));
  background-image: var(--glass-inner-image);
}
```

```css
/* src/app/globals.css:1859-1862 */
:is(.inset-panel, .bg-card-2) {
  background-color: rgb(var(--glass-inner-tint) / var(--glass-inner-a));
  border-color: rgb(var(--glass-edge) / calc(var(--glass-edge-a) * 0.8));
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` — card in card (g:1856) | `rgb(255 255 255 / 0.5)` | `rgb(52 52 56 / 0.5)` | `rgb(246 245 251 / 0.9)` |
| ↳ reduced transparency | `rgb(236 245 252 / 0.94)` | `rgb(52 52 56 / 0.94)` | `rgb(246 245 251 / 0.94)` |
| `background-image` — card in card (g:1857) | `none` | `none` | `none` |
| `background-color` — `.inset-panel` (g:1860) | `rgb(255 255 255 / 0.5)` | `rgb(52 52 56 / 0.5)` | `rgb(246 245 251 / 0.9)` |
| ↳ reduced transparency | `rgb(236 245 252 / 0.94)` | `rgb(52 52 56 / 0.94)` | `rgb(246 245 251 / 0.94)` |
| `border-color` — `.inset-panel` (g:1861) | `rgb(255 255 255 / 0.68)` | `rgb(255 255 255 / 0.072)` | `rgb(234 231 244 / 0.8)` |

Gaps: none.

### 6.7 Overlay: dialogs, sheets, menus, palette, tooltips, toasts

`:is(.bg-card, .bg-card\/95):where(.shadow-lift)` and `.glass-overlay` (g:1873-1878). It is declared after the inner rule, so a menu opened inside a card is still an overlay (g:1852-1854).

| Component | Classes | Blur |
|---|---|---|
| `Modal` panel | `glass-on-scrim … rounded-t-3xl border border-line bg-card shadow-lift … sm:rounded-3xl` | none: `.glass-on-scrim`, over a blurred scrim (`ui/modal.tsx:180`) |
| Command palette | `glass-on-scrim … rounded-3xl border border-line bg-card shadow-lift` | none (`command-palette.tsx:124`) |
| Account menu, notifications | `… rounded-3xl border border-line bg-card shadow-lift …` | `--glass-overlay-filter` (`account-menu.tsx:111`; `centre.tsx:217`) |
| Tooltip | `glass-overlay … rounded-xl border border-line px-3 py-2 … shadow-lift` | `--glass-overlay-filter`; no sheen, rim or outline because it is not `bg-card` (`ui/tooltip.tsx:167`) |
| Toast | `glass-overlay … rounded-2xl border border-line px-3.5 py-3 shadow-lift` | same (`ui/toast.tsx:105`) |
| Chart tooltips | `rounded-lg border border-line bg-card … shadow-lift` | `--glass-overlay-filter` (`charts/bar-chart.tsx:88`, `line-chart.tsx:167`, `heatmap.tsx:226`). They render inside a card, so the inner rule (g:1855-1858) also matches and sets `background-image: var(--glass-inner-image)` (`none`); the overlay rule sets only the colour and blur |

**Source**

```css
/* src/app/globals.css:1873-1878 */
:is(.bg-card, .bg-card\/95):where(.shadow-lift),
.glass-overlay {
  background-color: rgb(var(--glass-tint) / var(--glass-overlay-a));
  -webkit-backdrop-filter: var(--glass-overlay-filter);
  backdrop-filter: var(--glass-overlay-filter);
}
```

```css
/* src/app/globals.css:1881-1884 */
.glass-on-scrim {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` (g:1875) | `rgb(255 255 255 / 0.9)` | `rgb(28 28 31 / 0.96)` | `rgb(255 255 255 / 0.97)` |
| ↳ reduced transparency | `rgb(255 255 255 / 0.98)` | `rgb(28 28 31 / 0.98)` | `rgb(255 255 255 / 0.98)` |
| ↳ no backdrop-filter | `rgb(255 255 255 / 0.97)` | `rgb(28 28 31 / 0.97)` | · |
| `backdrop-filter` (g:1877) | `blur(28px) saturate(1.6)` | `blur(28px) saturate(1.2)` | `blur(24px) saturate(1.4)` |
| ↳ ≤640px | `blur(22px) saturate(1.6)` | `blur(22px) saturate(1.6)` | `blur(22px) saturate(1.6)` |
| ↳ reduced transparency | `none` | `none` | `none` |
| `backdrop-filter` — `.glass-on-scrim` (g:1883) | `none` | `none` | `none` |
| `bg-card` overlay: `background-image` (from the panel rule) (g:1834) | `radial-gradient(90% 60% at 0% 0%, rgb(255 255 255 / 0.3), rgb(255 255 255 / 0) 60%), linear-gradient(180deg, rgb(255 255 255 / 0.5) 0%, rgb(255 255 255 / 0.12) 36%, rgb(255 255 255 / 0) 62%, rgb(214 236 252 / 0.22) 100%)` | `none, linear-gradient(180deg, rgb(255 255 255 / 0.04) 0%, rgb(255 255 255 / 0.01) 38%, rgb(255 255 255 / 0) 66%)` | `none, none` |
| `bg-card` overlay: `box-shadow` (panel rule + `shadow-lift`) (g:1835-1840, 1868-1870) | `inset 0 1px 0 0 rgb(255 255 255 / 0.95), 0 0 0 1px rgb(32 88 132 / 0.06), 0 2px 8px rgb(32 88 132 / 0.08), 0 30px 64px -28px rgb(32 88 132 / 0.42)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.1), 0 0 0 1px rgb(0 0 0 / 0.35), 0 2px 8px rgb(0 0 0 / 0.45), 0 30px 64px -28px rgb(0 0 0 / 0.85)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.9), 0 0 0 1px rgb(76 60 160 / 0.03), 0 2px 6px rgb(76 60 160 / 0.06), 0 22px 48px -22px rgb(76 60 160 / 0.26)` |
| `bg-card` overlay: `border-color` (`border-line`) (g:1845) | `rgb(255 255 255 / 0.85)` | `rgb(255 255 255 / 0.09)` | `rgb(234 231 244 / 1)` |
| tooltip / toast (`.glass-overlay`, not `bg-card`): `box-shadow` (g:1868-1870) | `0 2px 8px rgb(32 88 132 / 0.08), 0 30px 64px -28px rgb(32 88 132 / 0.42)` | `0 2px 8px rgb(0 0 0 / 0.45), 0 30px 64px -28px rgb(0 0 0 / 0.85)` | `0 2px 6px rgb(76 60 160 / 0.06), 0 22px 48px -22px rgb(76 60 160 / 0.26)` |
| tooltip / toast: `border-color` (border-line) | `rgb(196 222 240)` | `rgb(40 40 44)` | `rgb(232 229 242)` |

Entry and exit motion: dialog root fades in 0.15 s; the panel goes from `opacity 0, scale 0.98, y 16` to `1, 1, 0` in 0.2 s with ease `[0.22, 1, 0.36, 1]` and exits to `opacity 0, scale 0.98, y 8`; corner dialogs use scale 0.94 (`ui/modal.tsx:157-178`). Tooltips: `opacity 0, scale 0.96, y ±3` → `1, 1, 0` in 0.16 s, exit `scale 0.97` in 0.1 s (tooltip.tsx:161-164). Toasts: spring `stiffness 420, damping 32` from `opacity 0, y 16, scale 0.97`; exit `opacity 0, y 8, scale 0.98` in 0.16 s (toast.tsx:97-100). Account menu: `opacity 0, y 10, scale 0.98` → `1, 0, 1` in 0.2 s (account-menu.tsx:104-108).

Gaps: **BF** on menus, sheets, tooltips and toasts. Dialogs over a scrim have no blur of their own, but the scrim blurs (§6.23).

### 6.8 Sticky header glass (`.glass-sticky.glass-sticky`, `.glass-strip`)

Sticky headers with content scrolling under them: `components/journal/journal-list.tsx` and `components/journal/topics-explorer.tsx` (2 uses). The doubled class outweighs responsive utilities such as `sm:bg-card/80` (g:1886-1888). `.glass-strip` rounds a full-width header into a strip (g:1895-1899).

**Source**

```css
/* src/app/globals.css:1889-1894 */
.glass-sticky.glass-sticky {
  background-color: rgb(var(--glass-tint) / var(--glass-chrome-a));
  background-image: var(--glass-sheen);
  -webkit-backdrop-filter: var(--glass-chrome-filter);
  backdrop-filter: var(--glass-chrome-filter);
}
```

```css
/* src/app/globals.css:1896-1899 */
.glass-strip {
  border-radius: 1rem;
  padding-inline: 0.75rem;
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` (g:1890) | `rgb(255 255 255 / 0.42)` | `rgb(28 28 31 / 0.72)` | `rgb(255 255 255 / 0.82)` |
| ↳ reduced transparency | `rgb(255 255 255 / 0.96)` | `rgb(28 28 31 / 0.96)` | `rgb(255 255 255 / 0.96)` |
| ↳ no backdrop-filter | `rgb(255 255 255 / 0.93)` | `rgb(28 28 31 / 0.93)` | `rgb(255 255 255 / 0.93)` |
| `background-image` (g:1891) | `linear-gradient(180deg, rgb(255 255 255 / 0.5) 0%, rgb(255 255 255 / 0.12) 36%, rgb(255 255 255 / 0) 62%, rgb(214 236 252 / 0.22) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.04) 0%, rgb(255 255 255 / 0.01) 38%, rgb(255 255 255 / 0) 66%)` | `none` |
| `backdrop-filter` (g:1893) | `blur(24px) saturate(1.5)` | `blur(24px) saturate(1.2)` | `blur(20px) saturate(1.4)` |
| ↳ ≤640px | `blur(16px) saturate(1.5)` | `blur(16px) saturate(1.5)` | `blur(16px) saturate(1.5)` |
| ↳ reduced transparency | `none` | `none` | `none` |

Gaps: **BF**.

### 6.9 Field (`.field`)

Inputs, selects and textareas through `fieldBase` = `field min-h-11 w-full rounded-xl border border-line bg-paper/[0.03] px-3.5 py-2.5 text-sm text-paper placeholder:text-paper/35 transition-all focus:border-accent/60 focus:bg-card focus:outline-none focus:ring-4 focus:ring-accent/10 focus-visible:ring-accent/30` (`ui/form.tsx:24-25`). Also the drawer's search button (`sidebar.tsx:132`); `field` appears as a class 46 times in `src`. `.field` excludes these elements from the clear-glass button rules (`:not(.field)`, g:1955, 1968, 1972).

The "rendered focus" rows apply §1.4 item 4. The `Select` adds a chevron image `data:image/svg+xml,…stroke='%23888' stroke-width='2'…path d='m6 9 6 6 6-6'` at `right 0.75rem center` plus `var(--select-sheen, none)` (form.tsx:54-58); the chevron is a fixed `#888` in every theme.

**Source**

```css
/* src/app/globals.css:1902-1907 */
.field {
  background-color: rgb(var(--glass-field) / var(--glass-field-a));
  box-shadow:
    inset 0 1px 2px rgb(var(--glass-outline) / 0.08),
    0 1px 0 rgb(255 255 255 / calc(var(--glass-rim-a) * 0.5));
}
```

```css
/* src/app/globals.css:1908-1910 */
.field:where(.border-line) {
  border-color: rgb(var(--glass-field-border) / var(--glass-field-border-a));
}
```

```css
/* src/app/globals.css:1911-1913 */
.field:is(:focus, :focus-visible) {
  background-color: rgb(var(--glass-field) / var(--glass-field-focus-a));
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` — rest (g:1903) | `rgb(255 255 255 / 0.62)` | `rgb(255 255 255 / 0.05)` | `rgb(255 255 255 / 0.95)` |
| ↳ reduced transparency | `rgb(255 255 255 / 0.9)` | · | `rgb(255 255 255 / 1)` |
| `box-shadow` — rest (g:1904) | `inset 0 1px 2px rgb(32 88 132 / 0.08), 0 1px 0 rgb(255 255 255 / 0.475)` | `inset 0 1px 2px rgb(0 0 0 / 0.08), 0 1px 0 rgb(255 255 255 / 0.05)` | `inset 0 1px 2px rgb(76 60 160 / 0.08), 0 1px 0 rgb(255 255 255 / 0.45)` |
| `border-color` — where `border-line` (g:1909) | `rgb(22 49 71 / 0.14)` | `rgb(237 237 237 / 0.14)` | `rgb(24 24 40 / 0.12)` |
| `background-color` — focus (overridden for `fieldBase`) (g:1912) | `rgb(255 255 255 / 0.94)` | `rgb(255 255 255 / 0.08)` | `rgb(255 255 255 / 1)` |
| `fieldBase` focused (rendered): `background-color` (form.tsx:25 `focus:bg-card`) | `rgb(255 255 255 / 1)` | `rgb(20 20 22 / 1)` | `rgb(255 255 255 / 1)` |
| `fieldBase` focused: `border-color` (`focus:border-accent/60`) | `rgb(14 107 196 / 0.6)` | `rgb(245 245 245 / 0.6)` | `rgb(108 92 231 / 0.6)` |
| `fieldBase` focused, pointer: `box-shadow` (`focus:ring-4 focus:ring-accent/10`) | `0 0 0 4px rgb(14 107 196 / 0.1)` | `0 0 0 4px rgb(245 245 245 / 0.1)` | `0 0 0 4px rgb(108 92 231 / 0.1)` |
| `fieldBase` focused, keyboard: `box-shadow` (`focus-visible:ring-accent/30`) | `0 0 0 4px rgb(14 107 196 / 0.3)` | `0 0 0 4px rgb(245 245 245 / 0.3)` | `0 0 0 4px rgb(108 92 231 / 0.3)` |
| text colour (`text-paper`) | `rgb(22 49 71)` | `rgb(237 237 237)` | `rgb(24 24 40)` |
| placeholder colour (g:659-666) | `rgb(22 49 71 / 0.7)` | `rgb(237 237 237 / 0.56)` | `rgb(24 24 40 / 0.65)` |

Placeholder colour: `rgb(var(--paper) / var(--quiet))` (§4.9). Error state: the message below the field is `text-danger` (form.tsx:137); the control gets `aria-invalid` but no border change. Disabled: no field-specific style.

Gaps: none.

### 6.10 Glass ghost (`.glass-ghost`)

A faint frosted fill for outline controls (g:1915-1920). On a `button`, `a` or `summary` the clear-glass rule wins (§6.12), so this fill only shows on other elements. Used 6 times (`dashboard/widgets.tsx`, `journal/journal-list.tsx`, `journal/topics-explorer.tsx`, `layout/appearance.tsx:141`).

**Source**

```css
/* src/app/globals.css:1918-1920 */
.glass-ghost {
  background-color: rgb(var(--glass-inner-tint) / var(--glass-inner-a));
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` (g:1919) | `rgb(255 255 255 / 0.5)` | `rgb(52 52 56 / 0.5)` | `rgb(246 245 251 / 0.9)` |
| ↳ reduced transparency | `rgb(236 245 252 / 0.94)` | `rgb(52 52 56 / 0.94)` | `rgb(246 245 251 / 0.94)` |

### 6.11 Accent fill on non-interactive elements (`.bg-accent`)

Applies to every `bg-accent` element (g:1922-1930). On a `button` or `a` (not a switch) the tinted-glass rule replaces it (§6.15). Seen on the avatar, the solid badge, the segmented control's sliding pill, the sidebar count badge, checked switch tracks and status dots. Only the bare `bg-accent` class matches: `bg-accent/NN` classes, such as the heatmap's `bg-accent/90`, get no gloss.

The last row adds `shadow-accent`, as on the segmented pill (`ui/misc.tsx:193`), resolved with §1.4 item 1.

**Source**

```css
/* src/app/globals.css:1923-1930 */
.bg-accent {
  background-image: var(--glass-gloss);
  box-shadow:
    inset 0 1px 0 0 rgb(255 255 255 / 0.36),
    var(--tw-ring-offset-shadow, 0 0 #0000),
    var(--tw-ring-shadow, 0 0 #0000),
    var(--tw-shadow, 0 0 #0000);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-image` (g:1924) | `linear-gradient(180deg, rgb(255 255 255 / 0.24), rgb(255 255 255 / 0) 58%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.28), rgb(255 255 255 / 0) 58%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0) 60%)` |
| `box-shadow` (g:1925) | `inset 0 1px 0 0 rgb(255 255 255 / 0.36)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.36)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.36)` |
| `background-color` (`bg-accent` utility) (Tailwind) | `rgb(14 107 196 / 1)` | `rgb(245 245 245 / 1)` | `rgb(108 92 231 / 1)` |
| with `shadow-accent` (segmented pill): `box-shadow` (misc.tsx:193) | `inset 0 1px 0 0 rgb(255 255 255 / 0.36), 0 10px 26px -12px rgb(14 107 196 / 1)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.36), 0 10px 26px -12px rgb(245 245 245 / 1)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.36), 0 10px 26px -12px rgb(108 92 231 / 1)` |

Gaps: none.

### 6.12 Liquid glass, clear

"Clear glass" (g:1951-1974) covers:

- `.lg-clear`: the `Button` variants ghost, outline, subtle and danger, `IconButton`, `Chip`, the tour button, the notifications trigger and 27 class uses in all;
- any `button`, `a` or `summary` with `.glass-ghost`;
- any `button`, `a` or `summary` with `.border-line` and `.rounded-full`, or `.border-line` and `.rounded-lg`/`.rounded-xl` with `.justify-center`/`.place-items-center` (the dialog close button, the unchecked switch, outline pills);
- never a `.field`.

**Source**

```css
/* src/app/globals.css:1954-1964 */
.lg-clear,
:is(button, a, summary):where(.glass-ghost, .border-line:is(.rounded-full, :is(.rounded-lg, .rounded-xl):is(.justify-center, .place-items-center))):not(.field) {
  background-color: var(--lg-fill);
  background-image: var(--lg-sheen);
  box-shadow:
    var(--lg-shadow),
    var(--tw-ring-offset-shadow, 0 0 #0000),
    var(--tw-ring-shadow, 0 0 #0000);
  -webkit-backdrop-filter: var(--lg-blur);
  backdrop-filter: var(--lg-blur);
}
```

```css
/* src/app/globals.css:1967-1970 */
.lg-clear:where(.border-line),
:is(button, a, summary).border-line:where(.rounded-full, :is(.rounded-lg, .rounded-xl):is(.justify-center, .place-items-center), .glass-ghost):not(.field) {
  border-color: var(--lg-border);
}
```

```css
/* src/app/globals.css:1971-1974 */
.lg-clear:is(:hover, [aria-expanded="true"], [aria-current="page"], .lg-on),
:is(button, a, summary):where(.glass-ghost, .border-line:is(.rounded-full, :is(.rounded-lg, .rounded-xl):is(.justify-center, .place-items-center))):not(.field):hover {
  background-color: var(--lg-fill-hover);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` — rest (g:1956) | `rgb(255 255 255 / 0.52)` | `rgb(255 255 255 / 0.07)` | `rgb(255 255 255 / 0.72)` |
| ↳ reduced transparency | `rgb(250 253 255)` | `rgb(34 34 37)` | `rgb(255 255 255)` |
| `background-image` — rest (g:1957) | `linear-gradient(180deg, rgb(255 255 255 / 0.85) 0%, rgb(255 255 255 / 0.22) 46%, rgb(255 255 255 / 0.04) 70%, rgb(255 255 255 / 0.4) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.16) 0%, rgb(255 255 255 / 0.04) 46%, rgb(255 255 255 / 0) 70%, rgb(255 255 255 / 0.06) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.9) 0%, rgb(255 255 255 / 0.25) 46%, rgb(255 255 255 / 0.05) 70%, rgb(255 255 255 / 0.45) 100%)` |
| `box-shadow` — rest (g:1958) | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(255 255 255 / 0.65), inset 0 -2px 3px -2px rgb(32 88 132 / 0.2), inset 0 -8px 14px -10px rgb(255 255 255 / 0.95), 0 1px 2px rgb(32 88 132 / 0.08), 0 8px 18px -10px rgb(32 88 132 / 0.36)` | `inset 1px 1.5px 0 rgb(255 255 255 / 0.32), inset -1px -1px 0 rgb(255 255 255 / 0.1), inset 0 -8px 14px -10px rgb(255 255 255 / 0.2), 0 8px 18px -10px rgb(0 0 0 / 0.9)` | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(255 255 255 / 0.7), inset 0 -2px 3px -2px rgb(76 60 160 / 0.18), inset 0 -8px 14px -10px rgb(255 255 255 / 0.95), 0 1px 2px rgb(76 60 160 / 0.07), 0 8px 18px -10px rgb(76 60 160 / 0.3)` |
| `backdrop-filter` — rest (g:1963) | `blur(14px) saturate(1.8)` | `blur(14px) saturate(1.4)` | `blur(14px) saturate(1.6)` |
| ↳ ≤640px | `blur(8px) saturate(1.5)` | `blur(8px) saturate(1.5)` | `blur(8px) saturate(1.5)` |
| ↳ reduced transparency | `none` | `none` | `none` |
| ↳ inside .app-stage | `none` | `none` | `none` |
| `border-color` — edge, where `border-line` (g:1969) | `rgb(32 88 132 / 0.13)` | `rgb(255 255 255 / 0.14)` | `rgb(76 60 160 / 0.14)` |
| `background-color` — hover, expanded, current, `.lg-on` (g:1973) | `rgb(255 255 255 / 0.8)` | `rgb(255 255 255 / 0.13)` | `rgb(255 255 255 / 0.95)` |
| ↳ reduced transparency | `rgb(238 246 252)` | `rgb(46 46 50)` | `rgb(246 245 251)` |

States: hover, `[aria-expanded="true"]`, `[aria-current="page"]` and `.lg-on` (an active `IconButton`, `ui/button.tsx:102`) all take `--lg-fill-hover`. Pressed: the `Button` component adds `active:scale-[0.97]`; ghost and outline add `hover:-translate-y-px` (button.tsx:21-22, 54). Keyboard focus: the ring replaces `--lg-shadow` (§1.4 item 3). Disabled: `disabled:opacity-40 disabled:pointer-events-none` (button.tsx:56). The border colour above applies only where the element has `border-line`; `hover:border-paper/25` (ghost) or `/30` (outline) win on hover.

Gaps: **BF** (shell and overlays only; inside the page there is no blur).

### 6.13 Quiet icon buttons

A `button` with `rounded-md`/`rounded-lg`/`rounded-xl`/`rounded-full` and `place-items-center`, without a resting `bg-` class, `.border`, `[role="switch"]`, `.chrome-glass` or `.lg-clear` (g:1976-1990). The attribute tests `[class^="bg-"]` and `[class*=" bg-"]` only see resting utilities: `hover:bg-…` does not opt out. Examples: the account trigger (`account-menu.tsx:47-50`), list-row remove buttons (`ui/form.tsx:228, 250`). Values are identical to §6.12 (same variables), without the border rule.

**Source**

```css
/* src/app/globals.css:1978-1987 */
button:is(.rounded-md, .rounded-lg, .rounded-xl, .rounded-full).place-items-center:not([class^="bg-"], [class*=" bg-"], .border, [role="switch"], .chrome-glass, .lg-clear) {
  background-color: var(--lg-fill);
  background-image: var(--lg-sheen);
  box-shadow:
    var(--lg-shadow),
    var(--tw-ring-offset-shadow, 0 0 #0000),
    var(--tw-ring-shadow, 0 0 #0000);
  -webkit-backdrop-filter: var(--lg-blur);
  backdrop-filter: var(--lg-blur);
}
```

```css
/* src/app/globals.css:1988-1990 */
button:is(.rounded-md, .rounded-lg, .rounded-xl, .rounded-full).place-items-center:not([class^="bg-"], [class*=" bg-"], .border, [role="switch"], .chrome-glass, .lg-clear):hover {
  background-color: var(--lg-fill-hover);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` — rest (g:1979) | `rgb(255 255 255 / 0.52)` | `rgb(255 255 255 / 0.07)` | `rgb(255 255 255 / 0.72)` |
| ↳ reduced transparency | `rgb(250 253 255)` | `rgb(34 34 37)` | `rgb(255 255 255)` |
| `background-image` — rest (g:1980) | `linear-gradient(180deg, rgb(255 255 255 / 0.85) 0%, rgb(255 255 255 / 0.22) 46%, rgb(255 255 255 / 0.04) 70%, rgb(255 255 255 / 0.4) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.16) 0%, rgb(255 255 255 / 0.04) 46%, rgb(255 255 255 / 0) 70%, rgb(255 255 255 / 0.06) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.9) 0%, rgb(255 255 255 / 0.25) 46%, rgb(255 255 255 / 0.05) 70%, rgb(255 255 255 / 0.45) 100%)` |
| `box-shadow` — rest (g:1981) | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(255 255 255 / 0.65), inset 0 -2px 3px -2px rgb(32 88 132 / 0.2), inset 0 -8px 14px -10px rgb(255 255 255 / 0.95), 0 1px 2px rgb(32 88 132 / 0.08), 0 8px 18px -10px rgb(32 88 132 / 0.36)` | `inset 1px 1.5px 0 rgb(255 255 255 / 0.32), inset -1px -1px 0 rgb(255 255 255 / 0.1), inset 0 -8px 14px -10px rgb(255 255 255 / 0.2), 0 8px 18px -10px rgb(0 0 0 / 0.9)` | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(255 255 255 / 0.7), inset 0 -2px 3px -2px rgb(76 60 160 / 0.18), inset 0 -8px 14px -10px rgb(255 255 255 / 0.95), 0 1px 2px rgb(76 60 160 / 0.07), 0 8px 18px -10px rgb(76 60 160 / 0.3)` |
| `backdrop-filter` — rest (g:1986) | `blur(14px) saturate(1.8)` | `blur(14px) saturate(1.4)` | `blur(14px) saturate(1.6)` |
| ↳ ≤640px | `blur(8px) saturate(1.5)` | `blur(8px) saturate(1.5)` | `blur(8px) saturate(1.5)` |
| ↳ reduced transparency | `none` | `none` | `none` |
| ↳ inside .app-stage | `none` | `none` | `none` |
| `background-color` — hover (g:1989) | `rgb(255 255 255 / 0.8)` | `rgb(255 255 255 / 0.13)` | `rgb(255 255 255 / 0.95)` |
| ↳ reduced transparency | `rgb(238 246 252)` | `rgb(46 46 50)` | `rgb(246 245 251)` |

### 6.14 Selected chip

A `button` or `a` with `bg-accent/10` or `bg-accent/15` and a rounded class keeps an accent wash under the glass (g:1992-2005). Examples: an active `Chip` (`border-accent/35 bg-accent/15 text-accent`, `ui/misc.tsx:283`), the toast's action (`ui/toast.tsx:146`), the chosen clock format (`appearance.tsx:141`). The `0.14` fill replaces the class's own `/10` or `/15`, and the hover `0.2` beats `hover:bg-accent/15` (specificity 0,2,1 against 0,2,0).

**Source**

```css
/* src/app/globals.css:1993-2002 */
:is(button, a):is(.bg-accent\/10, .bg-accent\/15):where(.rounded-full, .rounded-lg, .rounded-xl, .lg-clear) {
  background-color: rgb(var(--accent) / 0.14);
  background-image: var(--lg-sheen);
  box-shadow:
    var(--lg-shadow),
    var(--tw-ring-offset-shadow, 0 0 #0000),
    var(--tw-ring-shadow, 0 0 #0000);
  -webkit-backdrop-filter: var(--lg-blur);
  backdrop-filter: var(--lg-blur);
}
```

```css
/* src/app/globals.css:2003-2005 */
:is(button, a):is(.bg-accent\/10, .bg-accent\/15):where(.rounded-full, .rounded-lg, .rounded-xl, .lg-clear):hover {
  background-color: rgb(var(--accent) / 0.2);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` — rest (g:1994) | `rgb(14 107 196 / 0.14)` | `rgb(245 245 245 / 0.14)` | `rgb(108 92 231 / 0.14)` |
| `background-image` — rest (g:1995) | `linear-gradient(180deg, rgb(255 255 255 / 0.85) 0%, rgb(255 255 255 / 0.22) 46%, rgb(255 255 255 / 0.04) 70%, rgb(255 255 255 / 0.4) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.16) 0%, rgb(255 255 255 / 0.04) 46%, rgb(255 255 255 / 0) 70%, rgb(255 255 255 / 0.06) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.9) 0%, rgb(255 255 255 / 0.25) 46%, rgb(255 255 255 / 0.05) 70%, rgb(255 255 255 / 0.45) 100%)` |
| `box-shadow` — rest (g:1996) | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(255 255 255 / 0.65), inset 0 -2px 3px -2px rgb(32 88 132 / 0.2), inset 0 -8px 14px -10px rgb(255 255 255 / 0.95), 0 1px 2px rgb(32 88 132 / 0.08), 0 8px 18px -10px rgb(32 88 132 / 0.36)` | `inset 1px 1.5px 0 rgb(255 255 255 / 0.32), inset -1px -1px 0 rgb(255 255 255 / 0.1), inset 0 -8px 14px -10px rgb(255 255 255 / 0.2), 0 8px 18px -10px rgb(0 0 0 / 0.9)` | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(255 255 255 / 0.7), inset 0 -2px 3px -2px rgb(76 60 160 / 0.18), inset 0 -8px 14px -10px rgb(255 255 255 / 0.95), 0 1px 2px rgb(76 60 160 / 0.07), 0 8px 18px -10px rgb(76 60 160 / 0.3)` |
| `backdrop-filter` — rest (g:2001) | `blur(14px) saturate(1.8)` | `blur(14px) saturate(1.4)` | `blur(14px) saturate(1.6)` |
| ↳ ≤640px | `blur(8px) saturate(1.5)` | `blur(8px) saturate(1.5)` | `blur(8px) saturate(1.5)` |
| ↳ reduced transparency | `none` | `none` | `none` |
| ↳ inside .app-stage | `none` | `none` | `none` |
| `background-color` — hover (g:2004) | `rgb(14 107 196 / 0.2)` | `rgb(245 245 245 / 0.2)` | `rgb(108 92 231 / 0.2)` |
| text (`text-accent`) (g:633) | `rgb(10 88 166)` | `rgb(255 255 255)` | `rgb(88 72 214)` |
| border (`border-accent/35`, active `Chip`) (misc.tsx:283) | `rgb(14 107 196 / 0.35)` | `rgb(245 245 245 / 0.35)` | `rgb(108 92 231 / 0.35)` |

Gaps: **BF** outside the page.

### 6.15 Liquid glass, tinted (primary buttons and accent links)

`:is(button, a).bg-accent:not([role="switch"])` (g:2007-2016). The primary `Button` is `bg-accent text-accent-fg shadow-accent hover:brightness-[1.06] hover:-translate-y-px active:translate-y-0` (`ui/button.tsx:16-17`), so its shadow list ends with the full-alpha accent glow from §1.4 item 1.

**Source**

```css
/* src/app/globals.css:2008-2016 */
:is(button, a).bg-accent:not([role="switch"]) {
  background-color: rgb(var(--accent));
  background-image: var(--lg-tint-sheen);
  box-shadow:
    var(--lg-tint-rims),
    var(--tw-ring-offset-shadow, 0 0 #0000),
    var(--tw-ring-shadow, 0 0 #0000),
    var(--tw-shadow, 0 0 #0000);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` — primary `Button` (with `shadow-accent`) (g:2009) | `rgb(14 107 196)` | `rgb(245 245 245)` | `rgb(108 92 231)` |
| `background-image` — primary `Button` (with `shadow-accent`) (g:2010) | `linear-gradient(180deg, rgb(255 255 255 / 0.32) 0%, rgb(255 255 255 / 0.06) 26%, rgb(255 255 255 / 0) 36%, rgb(255 255 255 / 0) 72%, rgb(255 255 255 / 0.16) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.9) 0%, rgb(255 255 255 / 0) 36%, rgb(0 0 0 / 0) 70%, rgb(0 0 0 / 0.07) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.3) 0%, rgb(255 255 255 / 0.05) 26%, rgb(255 255 255 / 0) 36%, rgb(255 255 255 / 0) 72%, rgb(255 255 255 / 0.15) 100%)` |
| `box-shadow` — primary `Button` (with `shadow-accent`) (g:2011) | `inset 1px 1.5px 0 rgb(255 255 255 / 0.55), inset -1px -1px 0 rgb(255 255 255 / 0.2), inset 0 0 0 1px rgb(255 255 255 / 0.1), inset 0 -8px 14px -10px rgb(255 255 255 / 0.45), 0 10px 26px -12px rgb(14 107 196 / 1)` | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(0 0 0 / 0.16), inset 0 -8px 14px -10px rgb(0 0 0 / 0.18), 0 10px 26px -12px rgb(245 245 245 / 1)` | `inset 1px 1.5px 0 rgb(255 255 255 / 0.5), inset -1px -1px 0 rgb(255 255 255 / 0.18), inset 0 0 0 1px rgb(255 255 255 / 0.1), inset 0 -8px 14px -10px rgb(255 255 255 / 0.4), 0 10px 26px -12px rgb(108 92 231 / 1)` |
| text (`text-accent-fg`) (button.tsx:17) | `rgb(255 255 255)` | `rgb(10 10 10)` | `rgb(255 255 255)` |

States: hover `filter: brightness(1.06)` and `translateY(-1px)`; pressed `scale(0.97)` and `translateY(0)`; keyboard focus adds `0 0 0 2px rgb(var(--ink))` then `0 0 0 4px rgb(var(--accent) / 0.45)` (ring offset 2px in the canvas colour, `button.tsx:55`) after the rims; disabled `opacity: 0.4`. `brightness()` is available on iOS and Android through RN `filter`.

Gaps: none (the glow is an outer shadow with negative spread).

### 6.16 Status fills on buttons (`bg-danger`, `bg-positive`, `bg-warning`)

Fixed white glass rims over the status colour; nothing in the rule depends on the theme except the fill colour from the utility (g:2018-2027).

**Source**

```css
/* src/app/globals.css:2018-2027 */
:is(button, a):is(.bg-danger, .bg-positive, .bg-warning) {
  background-image: linear-gradient(180deg, rgb(255 255 255 / 0.3) 0%, rgb(255 255 255 / 0.05) 26%, rgb(255 255 255 / 0) 36%, rgb(255 255 255 / 0) 72%, rgb(255 255 255 / 0.15) 100%);
  box-shadow:
    inset 1px 1.5px 0 rgb(255 255 255 / 0.5),
    inset -1px -1px 0 rgb(255 255 255 / 0.18),
    inset 0 -8px 14px -10px rgb(255 255 255 / 0.4),
    var(--tw-ring-offset-shadow, 0 0 #0000),
    var(--tw-ring-shadow, 0 0 #0000),
    var(--tw-shadow, 0 0 #0000);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-image` (g:2019) | `linear-gradient(180deg, rgb(255 255 255 / 0.3) 0%, rgb(255 255 255 / 0.05) 26%, rgb(255 255 255 / 0) 36%, rgb(255 255 255 / 0) 72%, rgb(255 255 255 / 0.15) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.3) 0%, rgb(255 255 255 / 0.05) 26%, rgb(255 255 255 / 0) 36%, rgb(255 255 255 / 0) 72%, rgb(255 255 255 / 0.15) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.3) 0%, rgb(255 255 255 / 0.05) 26%, rgb(255 255 255 / 0) 36%, rgb(255 255 255 / 0) 72%, rgb(255 255 255 / 0.15) 100%)` |
| `box-shadow` (g:2020) | `inset 1px 1.5px 0 rgb(255 255 255 / 0.5), inset -1px -1px 0 rgb(255 255 255 / 0.18), inset 0 -8px 14px -10px rgb(255 255 255 / 0.4)` | `inset 1px 1.5px 0 rgb(255 255 255 / 0.5), inset -1px -1px 0 rgb(255 255 255 / 0.18), inset 0 -8px 14px -10px rgb(255 255 255 / 0.4)` | `inset 1px 1.5px 0 rgb(255 255 255 / 0.5), inset -1px -1px 0 rgb(255 255 255 / 0.18), inset 0 -8px 14px -10px rgb(255 255 255 / 0.4)` |
| `bg-danger` fill | `rgb(196 43 43 / 1)` | `rgb(248 113 113 / 1)` | `rgb(200 30 30 / 1)` |
| `bg-positive` fill | `rgb(5 116 68 / 1)` | `rgb(74 222 128 / 1)` | `rgb(21 128 61 / 1)` |
| `bg-warning` fill | `rgb(160 82 0 / 1)` | `rgb(250 204 21 / 1)` | `rgb(180 83 9 / 1)` |

### 6.17 Segmented control (`.lg-track` and its pill)

Track `lg-track no-scrollbar relative flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-line p-1`; the pill is a `span` with `absolute bottom-1 left-0 top-1 rounded-full bg-accent shadow-accent` that slides with `transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]` (`ui/misc.tsx:185, 193-194`). The pill is an accent fill (§6.11, last row), not tinted glass, because it is a `span`. Segments: active `text-accent-fg`; inactive `text-paper/60 hover:bg-[var(--nav-hover)] hover:text-paper` (misc.tsx:211).

**Source**

```css
/* src/app/globals.css:2031-2036 */
.lg-track {
  background-color: var(--lg-track);
  background-image: none;
  border-color: var(--lg-border);
  box-shadow: var(--lg-track-shadow);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` (g:2032) | `rgb(32 88 132 / 0.05)` | `rgb(255 255 255 / 0.04)` | `rgb(76 60 160 / 0.05)` |
| `border-color` (g:2034) | `rgb(32 88 132 / 0.13)` | `rgb(255 255 255 / 0.14)` | `rgb(76 60 160 / 0.14)` |
| `box-shadow` (g:2035) | `inset 0 1px 2px rgb(32 88 132 / 0.1), inset 0 -1px 0 rgb(255 255 255 / 0.7)` | `inset 0 1px 2px rgb(0 0 0 / 0.7), inset 0 -1px 0 rgb(255 255 255 / 0.05)` | `inset 0 1px 2px rgb(76 60 160 / 0.09), inset 0 -1px 0 rgb(255 255 255 / 0.8)` |
| pill (`span.bg-accent.shadow-accent`): `background-color` (misc.tsx:193) | `rgb(14 107 196 / 1)` | `rgb(245 245 245 / 1)` | `rgb(108 92 231 / 1)` |
| pill: `background-image` (g:1924) | `linear-gradient(180deg, rgb(255 255 255 / 0.24), rgb(255 255 255 / 0) 58%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.28), rgb(255 255 255 / 0) 58%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0) 60%)` |
| pill: `box-shadow` (g:1925-1929, §1.4 item 1) | `inset 0 1px 0 0 rgb(255 255 255 / 0.36), 0 10px 26px -12px rgb(14 107 196 / 1)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.36), 0 10px 26px -12px rgb(245 245 245 / 1)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.36), 0 10px 26px -12px rgb(108 92 231 / 1)` |
| active segment text (misc.tsx:211) | `rgb(255 255 255)` | `rgb(10 10 10)` | `rgb(255 255 255)` |
| inactive segment text (misc.tsx:211, g:629-631) | `rgb(22 49 71 / 0.7)` | `rgb(237 237 237 / 0.6)` | `rgb(24 24 40 / 0.65)` |
| inactive segment hover: `background-color` (misc.tsx:211) | `rgb(255 255 255 / 0.46)` | `rgb(255 255 255 / 0.06)` | `rgb(24 24 40 / 0.04)` |
| ↳ reduced transparency | `rgb(22 49 71 / 0.05)` | · | · |

### 6.18 `.lg-lens` (defined, unused)

**Source**

```css
/* src/app/globals.css:2038-2046 */
/* The selected tab in Daily Capture's tab bar: a lens of tinted glass that
   glides along the clear bar (components/capture/capture-workspace.tsx). */
.lg-lens {
  background-color: rgb(var(--accent) / 0.15);
  background-image: var(--lg-sheen);
  box-shadow:
    var(--lg-shadow),
    inset 0 0 0 1px rgb(var(--accent) / 0.22);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background-color` (g:2041) | `rgb(14 107 196 / 0.15)` | `rgb(245 245 245 / 0.15)` | `rgb(108 92 231 / 0.15)` |
| `background-image` (g:2042) | `linear-gradient(180deg, rgb(255 255 255 / 0.85) 0%, rgb(255 255 255 / 0.22) 46%, rgb(255 255 255 / 0.04) 70%, rgb(255 255 255 / 0.4) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.16) 0%, rgb(255 255 255 / 0.04) 46%, rgb(255 255 255 / 0) 70%, rgb(255 255 255 / 0.06) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.9) 0%, rgb(255 255 255 / 0.25) 46%, rgb(255 255 255 / 0.05) 70%, rgb(255 255 255 / 0.45) 100%)` |
| `box-shadow` (g:2043) | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(255 255 255 / 0.65), inset 0 -2px 3px -2px rgb(32 88 132 / 0.2), inset 0 -8px 14px -10px rgb(255 255 255 / 0.95), 0 1px 2px rgb(32 88 132 / 0.08), 0 8px 18px -10px rgb(32 88 132 / 0.36), inset 0 0 0 1px rgb(14 107 196 / 0.22)` | `inset 1px 1.5px 0 rgb(255 255 255 / 0.32), inset -1px -1px 0 rgb(255 255 255 / 0.1), inset 0 -8px 14px -10px rgb(255 255 255 / 0.2), 0 8px 18px -10px rgb(0 0 0 / 0.9), inset 0 0 0 1px rgb(245 245 245 / 0.22)` | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(255 255 255 / 0.7), inset 0 -2px 3px -2px rgb(76 60 160 / 0.18), inset 0 -8px 14px -10px rgb(255 255 255 / 0.95), 0 1px 2px rgb(76 60 160 / 0.07), 0 8px 18px -10px rgb(76 60 160 / 0.3), inset 0 0 0 1px rgb(108 92 231 / 0.22)` |

### 6.19 The `Button` component and `IconButton`

`ui/button.tsx`. Base classes: `inline-flex items-center justify-center gap-2 rounded-full font-semibold tracking-snugg transition-all duration-200 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-ink select-none disabled:pointer-events-none disabled:opacity-40` (button.tsx:53-56). The default variant is `primary` and the default size `md` (button.tsx:48).

| Variant | Classes (button.tsx:14-26) | Material | Text | Border | Hover |
|---|---|---|---|---|---|
| `primary` | `bg-accent text-accent-fg shadow-accent hover:brightness-[1.06] hover:-translate-y-px active:translate-y-0` | tinted glass §6.15 | `rgb(var(--accent-fg))` | none | brightness 1.06, up 1px |
| `solid` | `bg-paper text-ink hover:opacity-90 hover:-translate-y-px active:translate-y-0` | no glass: flat `rgb(var(--paper))` | `rgb(var(--ink))` | none | opacity 0.9, up 1px |
| `ghost` | `lg-clear text-paper border border-line hover:border-paper/25 hover:-translate-y-px` | clear glass §6.12 | `rgb(var(--paper))` | `--lg-border` | `--lg-fill-hover`, border `rgb(var(--paper) / 0.25)`, up 1px |
| `outline` | `lg-clear text-paper border border-line hover:border-paper/30 hover:-translate-y-px` | clear glass | `rgb(var(--paper))` | `--lg-border` | as ghost, border `/0.3` |
| `subtle` | `lg-clear text-paper/70 hover:text-paper` | clear glass, no border | `rgb(var(--paper) / 0.7)` | none | `--lg-fill-hover`, text `rgb(var(--paper))` |
| `danger` | `lg-clear text-danger border border-danger/30 hover:border-danger/55 hover:bg-danger/10` | clear glass | `rgb(var(--danger))` | `rgb(var(--danger) / 0.3)` | border `/0.55`; background `rgb(var(--danger) / 0.1)` (the variant beats `.lg-clear:hover`), sheen kept |

`solid` has no uses (`variant="solid"`: 0 matches). Sizes are in §5.7.

`IconButton` (button.tsx:74-111): `lg-clear grid shrink-0 place-items-center rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45` plus size `h-8 w-8` / `h-10 w-10` / `h-11 w-11`; inactive `text-paper/65 hover:text-paper` (raised to `--quiet` on Light, §4.9), active `lg-on text-[color:var(--nav-active-fg)]`. It always has a tooltip with its label (button.tsx:81-93).

### 6.20 Navigation states (sidebar, rail, palette)

None of these links match a glass rule (no `border-line`, and the quiet-icon rule is for `button` only), so they paint exactly the classes below.

| Element | Active | Inactive | Source |
|---|---|---|---|
| Sidebar item | `bg-[var(--nav-active)] font-semibold text-[color:var(--nav-active-fg)] shadow-[inset_0_0_0_1px_var(--nav-active-ring),0_8px_18px_-14px_rgb(var(--shadow)/0.55)]`; icon `text-accent`, `strokeWidth` 2.1 | `font-medium text-paper/70 hover:bg-[var(--nav-hover)] hover:text-paper`; icon `text-paper/55 group-hover:text-paper`, `strokeWidth` 1.85 | sidebar.tsx:36-43 |
| Rail link | `bg-[var(--nav-active)] text-accent shadow-[inset_0_0_0_1px_var(--nav-active-ring),0_6px_16px_-10px_rgb(var(--shadow)/0.45)]`; `strokeWidth` 2.1 | `text-paper/60 hover:bg-[var(--nav-hover)] hover:text-paper`; `strokeWidth` 1.85 | nav-rail.tsx:89-94 |
| Rail utility link (Settings) | `lg-clear text-accent` | `lg-clear text-paper/65 hover:text-paper` | nav-rail.tsx:87-88 |
| Palette row | `bg-[var(--nav-active)] shadow-[inset_0_0_0_1px_var(--nav-active-ring)]`; icon tile `bg-accent text-accent-fg` | `hover:bg-[var(--nav-hover)]`; icon tile `bg-accent/10 text-accent` | command-palette.tsx:156-164 |
| Panel link ("Full view ›") | | `rounded-full px-2 py-1 text-[0.75rem] font-medium text-paper/65 hover:bg-[var(--nav-hover)] hover:text-paper` | panel.tsx:72 |

Keyboard focus on sidebar and rail items: `focus-visible:ring-2 focus-visible:ring-accent/45` (sidebar.tsx:35; nav-rail.tsx:86).

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| sidebar active: `background-color` (sidebar.tsx:37) | `rgb(255 255 255 / 0.86)` | `rgb(255 255 255 / 0.1)` | `rgb(243 241 250)` |
| ↳ reduced transparency | `rgb(14 107 196 / 0.1)` | · | · |
| sidebar active: `box-shadow` (sidebar.tsx:37) | `inset 0 0 0 1px rgb(255 255 255 / 0.95), 0 8px 18px -14px rgb(32 88 132/0.55)` | `inset 0 0 0 1px rgb(255 255 255 / 0.12), 0 8px 18px -14px rgb(0 0 0/0.55)` | `inset 0 0 0 1px rgb(232 229 242), 0 8px 18px -14px rgb(76 60 160/0.55)` |
| ↳ reduced transparency | `inset 0 0 0 1px rgb(14 107 196 / 0.22), 0 8px 18px -14px rgb(32 88 132/0.55)` | · | · |
| sidebar active: text (sidebar.tsx:37) | `rgb(22 49 71)` | `rgb(237 237 237)` | `rgb(24 24 40)` |
| sidebar active: icon (sidebar.tsx:42) | `rgb(10 88 166)` | `rgb(255 255 255)` | `rgb(88 72 214)` |
| sidebar inactive: text (sidebar.tsx:38) | `rgb(22 49 71 / 0.7)` | `rgb(237 237 237 / 0.7)` | `rgb(24 24 40 / 0.7)` |
| sidebar inactive: icon (sidebar.tsx:42, g:618-628) | `rgb(22 49 71 / 0.7)` | `rgb(237 237 237 / 0.56)` | `rgb(24 24 40 / 0.65)` |
| sidebar / rail hover: `background-color` (sidebar.tsx:38) | `rgb(255 255 255 / 0.46)` | `rgb(255 255 255 / 0.06)` | `rgb(24 24 40 / 0.04)` |
| ↳ reduced transparency | `rgb(22 49 71 / 0.05)` | · | · |
| rail active: `box-shadow` (nav-rail.tsx:90) | `inset 0 0 0 1px rgb(255 255 255 / 0.95), 0 6px 16px -10px rgb(32 88 132/0.45)` | `inset 0 0 0 1px rgb(255 255 255 / 0.12), 0 6px 16px -10px rgb(0 0 0/0.45)` | `inset 0 0 0 1px rgb(232 229 242), 0 6px 16px -10px rgb(76 60 160/0.45)` |
| ↳ reduced transparency | `inset 0 0 0 1px rgb(14 107 196 / 0.22), 0 6px 16px -10px rgb(32 88 132/0.45)` | · | · |
| rail active: icon (nav-rail.tsx:90) | `rgb(10 88 166)` | `rgb(255 255 255)` | `rgb(88 72 214)` |
| rail inactive: icon (nav-rail.tsx:91) | `rgb(22 49 71 / 0.7)` | `rgb(237 237 237 / 0.6)` | `rgb(24 24 40 / 0.65)` |
| palette active row: `box-shadow` (command-palette.tsx:158) | `inset 0 0 0 1px rgb(255 255 255 / 0.95)` | `inset 0 0 0 1px rgb(255 255 255 / 0.12)` | `inset 0 0 0 1px rgb(232 229 242)` |
| ↳ reduced transparency | `inset 0 0 0 1px rgb(14 107 196 / 0.22)` | · | · |

Gaps: none.

### 6.21 The quick-actions dock and its lens (`bottom-nav.module.css`)

Structure (`layout/bottom-nav.tsx:72-120`):

```
nav.wrap[data-quick-actions]            fixed, bottom var(--quick-actions-bottom), z-30, pointer-events none
└ div.dock[data-lens-side]               the pill; .compact when capture is unavailable
  ├ span.lensTrack > span.lens           only when capture is available
  ├ AppLink.action.home > House.house    "Home", aria-current="page" on /dashboard
  ├ CaptureTrigger.capture               "Log entry" (§6.22)
  └ button.action.help > span.helpIcon > MessageCircleQuestion (+ span.badge)
```

`data-lens-side` is `home`, `help` or `center`. On a desktop it follows a mouse hovering an action (bottom-nav.tsx:40-44, 76). On a phone a tap first moves the lens to the tapped side for 260 ms (`TAP_PREVIEW_MS`, bottom-nav.tsx:17, 56-68) and then navigates or opens Help; with reduced motion, or without capture, it acts at once. Otherwise the lens rests in the centre under the capture trigger.

The pill has no blur in these three themes; only Emerald adds one (bn:62-65). Light and Lavender paint an opaque gradient, Dark an opaque near-black. Only the lens blurs, over the pill and over the page where it overhangs the pill by 0.75rem above and below (§5.7).

In the resolved table, Light and Lavender values with decimals come from `color-mix()` and are computed (§2.6). The ring's `from` angle is shown at its initial `0deg`; it is animated to `360deg`.

**Source**

```css
/* src/components/layout/bottom-nav.module.css:90-101 */
.dock {
  position: relative;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  grid-template-rows: 3.5rem;
  align-items: center;
  width: min(15.75rem, calc(100% - 2rem));
  border-radius: 999px;
  background: var(--dock-bg, #0b0b0c);
  box-shadow: 0 12px 30px var(--dock-shadow, rgb(0 0 0 / 0.28)), inset 0 1px 0 var(--dock-edge, rgb(255 255 255 / 0.11));
  pointer-events: auto;
}
```

```css
/* src/components/layout/bottom-nav.module.css:103-110 */
.dock::after {
  position: absolute;
  inset: 0;
  border: 1px solid var(--dock-outline-track, rgb(255 255 255 / 0.2));
  border-radius: inherit;
  content: "";
  pointer-events: none;
}
```

```css
/* src/components/layout/bottom-nav.module.css:112-132 */
@supports (mask-composite: exclude) {
  .dock::after {
    border: 0;
    padding: 2px;
    background: conic-gradient(
      from var(--quick-actions-outline-angle, 0deg),
      var(--dock-outline-track, rgb(255 255 255 / 0.2)) 0deg 72deg,
      var(--dock-outline-glow, rgb(208 222 236 / 0.65)) 120deg,
      var(--dock-outline-track, rgb(255 255 255 / 0.2)) 151deg 226deg,
      var(--dock-outline-glow, rgb(208 222 236 / 0.65)) 271deg,
      var(--dock-outline-peak, #fff) 300deg,
      var(--dock-outline-track, rgb(255 255 255 / 0.2)) 337deg 360deg
    );
    mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    mask-composite: exclude;
  }

  @media (prefers-reduced-motion: no-preference) {
    .dock::after { animation: dock-outline-sweep 5s linear infinite; }
  }
}
```

```css
/* src/components/layout/bottom-nav.module.css:134-136 */
@keyframes dock-outline-sweep {
  to { --quick-actions-outline-angle: 360deg; }
}
```

```css
/* src/components/layout/bottom-nav.module.css:138-144 */
.lensTrack {
  position: absolute;
  z-index: 1;
  inset: 0;
  transform: translateX(var(--dock-lens-offset, 0%));
  pointer-events: none;
}
```

```css
/* src/components/layout/bottom-nav.module.css:146-160 */
.lens {
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--quick-actions-height);
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border: 1px solid var(--dock-lens-rim, rgb(235 247 255 / 0.62));
  border-radius: 50%;
  background: var(--dock-lens-base, rgb(24 25 28 / 0.3));
  -webkit-backdrop-filter: blur(12px) saturate(1.3);
  backdrop-filter: blur(12px) saturate(1.3);
  box-shadow: inset 0 0 13px var(--dock-lens-glint, rgb(239 247 255 / 0.42)), 0 7px 18px var(--dock-shadow, rgb(0 0 0 / 0.26));
  pointer-events: none;
}
```

```css
/* src/components/layout/bottom-nav.module.css:162-173 */
.lens::before {
  position: absolute;
  z-index: -1;
  inset: 0;
  border-radius: inherit;
  background:
    radial-gradient(ellipse 55% 19% at 50% 1%, var(--dock-lens-glint, rgb(236 245 255 / 0.6)), var(--dock-lens-tint, rgb(178 211 245 / 0.21)) 63%, transparent 81%),
    radial-gradient(ellipse 56% 21% at 50% 99%, var(--dock-lens-glint, rgb(239 248 255 / 0.65)), var(--dock-lens-tint, rgb(178 211 245 / 0.25)) 62%, transparent 83%),
    linear-gradient(180deg, transparent, var(--dock-lens-core, rgb(0 0 0 / 0.72)) 23% 77%, transparent);
  content: "";
  pointer-events: none;
}
```

```css
/* src/components/layout/bottom-nav.module.css:175-179 */
:global(html[data-transparency="reduced"]) .lens {
  background: var(--dock-lens-solid, #161619);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
```

```css
/* src/components/layout/bottom-nav.module.css:196-207 */
.action {
  position: relative;
  z-index: 2;
  grid-row: 1;
  display: grid;
  place-items: center;
  min-height: 44px;
  height: 100%;
  border-radius: inherit;
  color: var(--dock-icon, #a7a7ad);
  touch-action: manipulation;
}
```

```css
/* src/components/layout/bottom-nav.module.css:212-215 */
.action[aria-current="page"],
.action:active {
  color: var(--dock-active, #fff);
}
```

```css
/* src/components/layout/bottom-nav.module.css:217-220 */
.action:focus-visible {
  outline: 2px solid var(--dock-active, #fff);
  outline-offset: -5px;
}
```

```css
/* src/components/layout/bottom-nav.module.css:222-226 */
.action svg {
  width: 1.375rem;
  height: 1.375rem;
  stroke-width: 2.25;
}
```

```css
/* src/components/layout/bottom-nav.module.css:228-228 */
.house { fill: currentColor; }
```

```css
/* src/components/layout/bottom-nav.module.css:229-229 */
.house path:first-child { stroke: var(--dock-edge, #0b0b0c); }
```

```css
/* src/components/layout/bottom-nav.module.css:233-248 */
.badge {
  position: absolute;
  top: -0.4rem;
  left: 0.9rem;
  display: grid;
  place-items: center;
  min-width: 1rem;
  height: 1rem;
  padding-inline: 0.2rem;
  border-radius: 1rem;
  background: var(--dock-badge-bg, #fff);
  color: var(--dock-badge-text, #111);
  font-size: 0.625rem;
  font-weight: 700;
  line-height: 1;
}
```

```css
/* src/components/layout/bottom-nav.module.css:250-259 */
.dock[data-lens-side="home"] {
  --dock-lens-offset: calc((100% + var(--dock-center-width)) / -4);
}

.dock[data-lens-side="help"] {
  --dock-lens-offset: calc((100% + var(--dock-center-width)) / 4);
}

.dock[data-lens-side="home"] .home,
.dock[data-lens-side="help"] .help { color: var(--dock-lens-text, #fff); }
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background` — pill (bn:98) | `linear-gradient(160deg, rgb(255 255 255), rgb(204.39 223.92 242.61))` | `#0b0b0c` | `linear-gradient(160deg, rgb(255 255 255), rgb(224.13 220.77 249.96))` |
| `box-shadow` — pill (bn:99) | `0 12px 30px rgb(14 107 196 / 0.22), inset 0 1px 0 rgb(226.08 237.24 247.92)` | `0 12px 30px rgb(0 0 0 / 0.28), inset 0 1px 0 rgb(255 255 255 / 0.11)` | `0 12px 30px rgb(108 92 231 / 0.22), inset 0 1px 0 rgb(237.36 235.44 252.12)` |
| `border` — ring, no mask support (bn:106) | `1px solid rgb(14 107 196 / 0.24)` | `1px solid rgb(255 255 255 / 0.2)` | `1px solid rgb(108 92 231 / 0.24)` |
| `background` — ring, with mask support (bn:116) | `conic-gradient(from 0deg, rgb(14 107 196 / 0.24) 0deg 72deg, rgb(14 107 196 / 0.55) 120deg, rgb(14 107 196 / 0.24) 151deg 226deg, rgb(14 107 196 / 0.55) 271deg, rgb(15.84 93.66 167.25) 300deg, rgb(14 107 196 / 0.24) 337deg 360deg)` | `conic-gradient(from 0deg, rgb(255 255 255 / 0.2) 0deg 72deg, rgb(208 222 236 / 0.65) 120deg, rgb(255 255 255 / 0.2) 151deg 226deg, rgb(208 222 236 / 0.65) 271deg, #fff 300deg, rgb(255 255 255 / 0.2) 337deg 360deg)` | `conic-gradient(from 0deg, rgb(108 92 231 / 0.24) 0deg 72deg, rgb(108 92 231 / 0.55) 120deg, rgb(108 92 231 / 0.24) 151deg 226deg, rgb(108 92 231 / 0.55) 271deg, rgb(88.68 76.36 187.07) 300deg, rgb(108 92 231 / 0.24) 337deg 360deg)` |
| `width` — lens (bn:150) | `5rem` | `5rem` | `5rem` |
| `border` — lens (bn:153) | `1px solid rgb(255 255 255 / 0.92)` | `1px solid rgb(235 247 255 / 0.62)` | `1px solid rgb(255 255 255 / 0.92)` |
| `background` — lens (bn:155) | `rgb(157.3 195 231.08 / 0.37)` | `rgb(24 25 28 / 0.3)` | `rgb(195.41 188.92 245.27 / 0.37)` |
| `box-shadow` — lens (bn:158) | `inset 0 0 13px rgb(255 255 255 / 0.95), 0 7px 18px rgb(14 107 196 / 0.22)` | `inset 0 0 13px rgb(239 247 255 / 0.42), 0 7px 18px rgb(0 0 0 / 0.26)` | `inset 0 0 13px rgb(255 255 255 / 0.95), 0 7px 18px rgb(108 92 231 / 0.22)` |
| `background` — lens highlights (bn:167) | `radial-gradient(ellipse 55% 19% at 50% 1%, rgb(255 255 255 / 0.95), rgb(14 107 196 / 0.3) 63%, transparent 81%), radial-gradient(ellipse 56% 21% at 50% 99%, rgb(255 255 255 / 0.95), rgb(14 107 196 / 0.3) 62%, transparent 83%), linear-gradient(180deg, transparent, rgb(214.83 230.33 245.17 / 0.756) 23% 77%, transparent)` | `radial-gradient(ellipse 55% 19% at 50% 1%, rgb(236 245 255 / 0.6), rgb(178 211 245 / 0.21) 63%, transparent 81%), radial-gradient(ellipse 56% 21% at 50% 99%, rgb(239 248 255 / 0.65), rgb(178 211 245 / 0.25) 62%, transparent 83%), linear-gradient(180deg, transparent, rgb(0 0 0 / 0.72) 23% 77%, transparent)` | `radial-gradient(ellipse 55% 19% at 50% 1%, rgb(255 255 255 / 0.95), rgb(108 92 231 / 0.3) 63%, transparent 81%), radial-gradient(ellipse 56% 21% at 50% 99%, rgb(255 255 255 / 0.95), rgb(108 92 231 / 0.3) 62%, transparent 83%), linear-gradient(180deg, transparent, rgb(230.5 227.83 251 / 0.756) 23% 77%, transparent)` |
| `background` — lens, reduced transparency (bn:176) | `rgb(228.49 238.72 248.51)` | `#161619` | `rgb(238.83 237.07 252.36)` |
| `color` — action (bn:205) | `rgb(18.32 75.68 128.5)` | `#a7a7ad` | `rgb(62.64 55.28 127.86)` |
| `color` — current page or pressed (bn:214) | `rgb(15.84 93.66 167.25)` | `#fff` | `rgb(88.68 76.36 187.07)` |
| `outline` — keyboard focus (bn:218) | `2px solid rgb(15.84 93.66 167.25)` | `2px solid #fff` | `2px solid rgb(88.68 76.36 187.07)` |
| `fill` — house (bn:228) | `currentColor` | `currentColor` | `currentColor` |
| `stroke` — house door path (bn:229) | `rgb(226.08 237.24 247.92)` | `#0b0b0c` | `rgb(237.36 235.44 252.12)` |
| `background` — help badge (bn:243) | `rgb(15.84 93.66 167.25)` | `#fff` | `rgb(88.68 76.36 187.07)` |
| `color` — help badge (bn:244) | `rgb(255 255 255)` | `#111` | `rgb(255 255 255)` |
| `color` — action under the lens (bn:259) | `rgb(15.84 93.66 167.25)` | `#fff` | `rgb(88.68 76.36 187.07)` |

States: an action is `--dock-active` when it is the current page or pressed (bn:212-215), and `--dock-lens-text` while the lens sits under it (bn:258-259). Keyboard focus: `outline: 2px solid var(--dock-active, #fff); outline-offset: -5px` (bn:217-220). Pressing the capture trigger below 1024px scales the lens to 0.94 (bn:284-287). The lens glides with `transform var(--dock-glide) cubic-bezier(0.2, 0.76, 0.24, 1)` (bn:280-282); below 1024px its own scale eases over `180ms ease-out` (bn:285). The ring outline turns once every 5 s (bn:129-136). Reduce transparency makes the lens solid `--dock-lens-solid` with no blur (bn:175-187). The Help badge shows the unread count, or `9+` (bottom-nav.tsx:114).

Icons: lucide `House` and `MessageCircleQuestion`, `1.375rem` (`1.4625rem` from 1024px), `stroke-width: 2.25` from CSS (bn:222-226), which overrides lucide's `strokeWidth` attribute of 2. `House` is filled with `currentColor` (bn:228); see §1.4 item 7 about its door.

Gaps: **CONIC** + **MASK** + **PROP** + **PSEUDO** (the rotating ring outline, `::after`); **BF** (lens `blur(12px) saturate(1.3)`); **PSEUDO** (lens highlights, `::before`, three gradient layers); **MIX** (all Light and Lavender dock colours); **CALC** (`min(15.75rem, calc(100% - 2rem))`, lens offsets).

### 6.22 Capture trigger (`capture-trigger.module.css`)

`<button aria-label="Log entry" …><Plus className={styles.plus} strokeWidth={2.5} /><span className={styles.label}>Log entry</span></button>` (`capture/capture-trigger.tsx:15-29`), sitting on the lens in the dock's centre column. It has no fill or border of its own.

**Source**

```css
/* src/components/capture/capture-trigger.module.css:1-16 */
.trigger {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  touch-action: manipulation;
  grid-area: 1 / 2;
  position: relative;
  isolation: isolate;
  width: var(--dock-center-width);
  height: var(--quick-actions-height);
  max-width: 45vw;
  gap: 0.3rem;
  border-radius: 2rem;
  color: var(--dock-lens-text, #fff);
}
```

```css
/* src/components/capture/capture-trigger.module.css:18-21 */
.trigger:focus-visible {
  outline: 2px solid var(--dock-lens-text, #fff);
  outline-offset: 3px;
}
```

```css
/* src/components/capture/capture-trigger.module.css:23-27 */
.plus {
  width: 1.625rem;
  height: 1.625rem;
  filter: drop-shadow(0 0 5px var(--dock-lens-glint, rgb(255 255 255 / 0.6)));
}
```

```css
/* src/components/capture/capture-trigger.module.css:29-33 */
.label {
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.15;
}
```

```css
/* src/components/capture/capture-trigger.module.css:35-47 */
@media (min-width: 1024px) {
  .trigger {
    border-radius: 2.25rem;
  }

  .plus { width: 1.8rem; height: 1.8rem; }
  .label { font-size: 0.8125rem; }
}

@media (max-width: 1023px) and (prefers-reduced-motion: no-preference) {
  .trigger { transition: transform 180ms ease-out; }
  .trigger:active { transform: scale(0.94); }
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `width` (ct:10), from `--dock-center-width` on `.wrap` (bn:8; `6.975rem` from 1024px, bn:263) | `6rem` | `6rem` | `6rem` |
| `height` (ct:11) | `5rem` | `5rem` | `5rem` |
| `color` (ct:15) | `rgb(15.84 93.66 167.25)` | `#fff` | `rgb(88.68 76.36 187.07)` |
| `outline` — keyboard focus (ct:19) | `2px solid rgb(15.84 93.66 167.25)` | `2px solid #fff` | `2px solid rgb(88.68 76.36 187.07)` |
| `filter` — plus icon (ct:26) | `drop-shadow(0 0 5px rgb(255 255 255 / 0.95))` | `drop-shadow(0 0 5px rgb(255 255 255 / 0.6))` | `drop-shadow(0 0 5px rgb(255 255 255 / 0.95))` |

States: pressed below 1024px with motion allowed: `transform: scale(0.94)` over `180ms ease-out` (ct:44-47); keyboard focus outline as in the table. Shortcut `Alt+N` (capture-trigger.tsx:20).

Gaps: **DROP** on the plus icon; `isolation: isolate` (ct:9) has no native counterpart and is not needed in a view hierarchy.

### 6.23 Scrims

Resolved per theme (`--scrim`: Light `12 36 58`, Dark `0 0 0`, Lavender `20 16 40`). Tailwind blur sizes: `backdrop-blur-sm` 4px, `backdrop-blur-[2px]` 2px, `backdrop-blur-md` 12px (build).

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| dialog, palette: `background-color` (`bg-scrim/45`) (modal.tsx:165, command-palette.tsx:116) | `rgb(12 36 58 / 0.45)` | `rgb(0 0 0 / 0.45)` | `rgb(20 16 40 / 0.45)` |
| ↳ reduced transparency | `rgb(12 36 58 / 0.62)` | `rgb(0 0 0 / 0.62)` | `rgb(20 16 40 / 0.62)` |
| dialog, palette: `backdrop-filter` (`backdrop-blur-md`) | `blur(12px)` | `blur(12px)` | `blur(12px)` |
| ↳ reduced transparency | `none` | `none` | `none` |
| corner dialog from 640px: `background-color` (`sm:bg-scrim/15`) (modal.tsx:165) | `rgb(12 36 58 / 0.15)` | `rgb(0 0 0 / 0.15)` | `rgb(20 16 40 / 0.15)` |
| ↳ reduced transparency | `rgb(12 36 58 / 0.62)` | `rgb(0 0 0 / 0.62)` | `rgb(20 16 40 / 0.62)` |
| corner dialog from 640px: `backdrop-filter` (`sm:backdrop-blur-[2px]`) | `blur(2px)` | `blur(2px)` | `blur(2px)` |
| ↳ reduced transparency | `none` | `none` | `none` |
| phone drawer: `background-color` (`bg-scrim/50`) (app-shell.tsx:258) | `rgb(12 36 58 / 0.5)` | `rgb(0 0 0 / 0.5)` | `rgb(20 16 40 / 0.5)` |
| ↳ reduced transparency | `rgb(12 36 58 / 0.62)` | `rgb(0 0 0 / 0.62)` | `rgb(20 16 40 / 0.62)` |
| phone drawer: `backdrop-filter` (`backdrop-blur-[2px]`) | `blur(2px)` | `blur(2px)` | `blur(2px)` |
| ↳ reduced transparency | `none` | `none` | `none` |
| account, notifications below 640px: `background-color` (`bg-scrim/40`) (account-menu.tsx:96, centre.tsx:198) | `rgb(12 36 58 / 0.4)` | `rgb(0 0 0 / 0.4)` | `rgb(20 16 40 / 0.4)` |
| ↳ reduced transparency | `rgb(12 36 58 / 0.62)` | `rgb(0 0 0 / 0.62)` | `rgb(20 16 40 / 0.62)` |
| account, notifications below 640px: `backdrop-filter` (`backdrop-blur-sm`) | `blur(4px)` | `blur(4px)` | `blur(4px)` |
| ↳ reduced transparency | `none` | `none` | `none` |
| flyout sidebar: `background-color` (`bg-scrim/15`, no blur) (app-shell.tsx:226) | `rgb(12 36 58 / 0.15)` | `rgb(0 0 0 / 0.15)` | `rgb(20 16 40 / 0.15)` |

Gaps: **BF**.

### 6.24 Progress bars and rings

The colours are inline styles built from `TONE` (`ui/progress.tsx:31-42`); the rest is CSS (g:2207-2246).

**Source**

```css
/* src/app/globals.css:2210-2215 */
.progress-disc {
  background: radial-gradient(circle at 50% 28%, rgb(var(--card) / 0.95), rgb(var(--card) / 0.35) 72%);
  box-shadow:
    inset 0 1px 2px rgb(0 0 0 / 0.07),
    0 0 0 1px rgb(var(--paper) / 0.05);
}
```

```css
/* src/app/globals.css:2217-2219 */
.progress-track {
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.08);
}
```

```css
/* src/app/globals.css:2223-2235 */
.progress-sheen {
  overflow: hidden;
}
.progress-sheen::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(100deg, transparent 15%, rgb(255 255 255 / 0.5) 50%, transparent 85%);
  transform: translateX(-110%);
  animation: progress-sheen 1.5s cubic-bezier(0.22, 1, 0.36, 1) 0.45s 1 both;
  pointer-events: none;
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background` — ring disc (g:2211) | `radial-gradient(circle at 50% 28%, rgb(255 255 255 / 0.95), rgb(255 255 255 / 0.35) 72%)` | `radial-gradient(circle at 50% 28%, rgb(20 20 22 / 0.95), rgb(20 20 22 / 0.35) 72%)` | `radial-gradient(circle at 50% 28%, rgb(255 255 255 / 0.95), rgb(255 255 255 / 0.35) 72%)` |
| `box-shadow` — ring disc (g:2212) | `inset 0 1px 2px rgb(0 0 0 / 0.07), 0 0 0 1px rgb(22 49 71 / 0.05)` | `inset 0 1px 2px rgb(0 0 0 / 0.07), 0 0 0 1px rgb(237 237 237 / 0.05)` | `inset 0 1px 2px rgb(0 0 0 / 0.07), 0 0 0 1px rgb(24 24 40 / 0.05)` |
| bar track: `background-color` (`bg-paper/10`) (progress.tsx:121) | `rgb(22 49 71 / 0.1)` | `rgb(237 237 237 / 0.1)` | `rgb(24 24 40 / 0.1)` |
| bar track: `box-shadow` (g:2218) | `inset 0 1px 2px rgb(0 0 0 / 0.08)` | `inset 0 1px 2px rgb(0 0 0 / 0.08)` | `inset 0 1px 2px rgb(0 0 0 / 0.08)` |
| accent fill: `background-image` (progress.tsx:33-34, 142) | `linear-gradient(90deg, rgb(86 178 245), rgb(14 107 196))` | `linear-gradient(90deg, rgb(150 150 160), rgb(245 245 245))` | `linear-gradient(90deg, rgb(199 125 255), rgb(108 92 231))` |
| accent fill: `box-shadow` (progress.tsx:35, 142) | `0 0 10px -2px rgb(14 107 196 / 0.6)` | `0 0 10px -2px rgb(245 245 245 / 0.12)` | `0 0 10px -2px rgb(108 92 231 / 0.45)` |
| positive fill: `background-image` (progress.tsx:38) | `linear-gradient(90deg, rgb(5 116 68 / 0.55), rgb(5 116 68))` | `linear-gradient(90deg, rgb(74 222 128 / 0.55), rgb(74 222 128))` | `linear-gradient(90deg, rgb(21 128 61 / 0.55), rgb(21 128 61))` |
| positive fill: `box-shadow` (progress.tsx:38) | `0 0 10px -2px rgb(5 116 68 / 0.35)` | `0 0 10px -2px rgb(74 222 128 / 0.35)` | `0 0 10px -2px rgb(21 128 61 / 0.35)` |
| warning fill: `background-image` (progress.tsx:39) | `linear-gradient(90deg, rgb(160 82 0 / 0.55), rgb(160 82 0))` | `linear-gradient(90deg, rgb(250 204 21 / 0.55), rgb(250 204 21))` | `linear-gradient(90deg, rgb(180 83 9 / 0.55), rgb(180 83 9))` |
| warning fill: `box-shadow` (progress.tsx:39) | `0 0 10px -2px rgb(160 82 0 / 0.35)` | `0 0 10px -2px rgb(250 204 21 / 0.35)` | `0 0 10px -2px rgb(180 83 9 / 0.35)` |
| danger fill: `background-image` (progress.tsx:40) | `linear-gradient(90deg, rgb(196 43 43 / 0.55), rgb(196 43 43))` | `linear-gradient(90deg, rgb(248 113 113 / 0.55), rgb(248 113 113))` | `linear-gradient(90deg, rgb(200 30 30 / 0.55), rgb(200 30 30))` |
| danger fill: `box-shadow` (progress.tsx:40) | `0 0 10px -2px rgb(196 43 43 / 0.35)` | `0 0 10px -2px rgb(248 113 113 / 0.35)` | `0 0 10px -2px rgb(200 30 30 / 0.35)` |
| neutral fill: `background-image` (progress.tsx:41) | `linear-gradient(90deg, rgb(22 49 71 / 0.25), rgb(22 49 71 / 0.5))` | `linear-gradient(90deg, rgb(237 237 237 / 0.25), rgb(237 237 237 / 0.5))` | `linear-gradient(90deg, rgb(24 24 40 / 0.25), rgb(24 24 40 / 0.5))` |
| bar marker (`bg-paper/45`) (progress.tsx:149) | `rgb(22 49 71 / 0.45)` | `rgb(237 237 237 / 0.45)` | `rgb(24 24 40 / 0.45)` |
| ring track stroke (`stroke-paper/10`) (progress.tsx:245) | `rgb(22 49 71 / 0.1)` | `rgb(237 237 237 / 0.1)` | `rgb(24 24 40 / 0.1)` |
| ring ticks stroke (`stroke-paper/25`) (progress.tsx:255) | `rgb(22 49 71 / 0.25)` | `rgb(237 237 237 / 0.25)` | `rgb(24 24 40 / 0.25)` |
| ring arc gradient, accent tone (progress.tsx:237-240) | `rgb(86 178 245) → rgb(14 107 196)` | `rgb(150 150 160) → rgb(245 245 245)` | `rgb(199 125 255) → rgb(108 92 231)` |
| ring glow opacity, accent tone (progress.tsx:36, 273) | `0.6` | `0.12` | `0.45` |
| ring bead fill (progress.tsx:293) | `rgb(255 255 255)` | `rgb(20 20 22)` | `rgb(255 255 255)` |

Ring structure (progress.tsx:222-309): the disc (`.progress-disc`, inset `round(stroke × 1.45)`); an SVG rotated `-90deg` with a track circle `stroke-paper/10`, optional ticks (`stroke-paper/25`, `strokeDasharray 0.01 (c / n − 0.01)`, width `max(1, stroke × 0.24)`), a blurred copy of the arc (`feGaussianBlur stdDeviation = max(1.5, stroke × 0.75)`, filter region `-60% -60% 220% 220%`, opacity = the tone's `glowOpacity`), the arc itself (gradient from `x1 0% y1 0%` to `x2 100% y2 100%`, round caps), and a bead at the arc's end (`r = max(1.2, stroke × 0.36)`, `fill: rgb(var(--card))`). Motion: `stroke-dashoffset 1.1s` and `transform 1.1s` with `cubic-bezier(0.22, 1, 0.36, 1)`; bars ease `width 0.9s` with the same curve and start filling when 15% visible (progress.tsx:66, 141, 219).

Gaps: **SVGF** (ring glow); **PSEUDO** (bar sheen).

### 6.25 Switch, badge, avatar

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| switch on: track `background-color` / `border-color` (switch.tsx:35) | `rgb(14 107 196 / 1)` | `rgb(245 245 245 / 1)` | `rgb(108 92 231 / 1)` |
| switch on: track `background-image` (g:1924) | `linear-gradient(180deg, rgb(255 255 255 / 0.24), rgb(255 255 255 / 0) 58%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.28), rgb(255 255 255 / 0) 58%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0) 60%)` |
| switch on: track `box-shadow` (g:1925-1929) | `inset 0 1px 0 0 rgb(255 255 255 / 0.36)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.36)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.36)` |
| switch on: thumb (switch.tsx:41) | `rgb(255 255 255 / 1)` | `rgb(10 10 10 / 1)` | `rgb(255 255 255 / 1)` |
| switch off: track `background-color` (g:1956 (§1.4 item 5)) | `rgb(255 255 255 / 0.52)` | `rgb(255 255 255 / 0.07)` | `rgb(255 255 255 / 0.72)` |
| ↳ reduced transparency | `rgb(250 253 255)` | `rgb(34 34 37)` | `rgb(255 255 255)` |
| switch off: track `background-image` (g:1957) | `linear-gradient(180deg, rgb(255 255 255 / 0.85) 0%, rgb(255 255 255 / 0.22) 46%, rgb(255 255 255 / 0.04) 70%, rgb(255 255 255 / 0.4) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.16) 0%, rgb(255 255 255 / 0.04) 46%, rgb(255 255 255 / 0) 70%, rgb(255 255 255 / 0.06) 100%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.9) 0%, rgb(255 255 255 / 0.25) 46%, rgb(255 255 255 / 0.05) 70%, rgb(255 255 255 / 0.45) 100%)` |
| switch off: track `box-shadow` (g:1958-1961) | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(255 255 255 / 0.65), inset 0 -2px 3px -2px rgb(32 88 132 / 0.2), inset 0 -8px 14px -10px rgb(255 255 255 / 0.95), 0 1px 2px rgb(32 88 132 / 0.08), 0 8px 18px -10px rgb(32 88 132 / 0.36)` | `inset 1px 1.5px 0 rgb(255 255 255 / 0.32), inset -1px -1px 0 rgb(255 255 255 / 0.1), inset 0 -8px 14px -10px rgb(255 255 255 / 0.2), 0 8px 18px -10px rgb(0 0 0 / 0.9)` | `inset 1px 1.5px 0 rgb(255 255 255 / 1), inset -1px -1px 0 rgb(255 255 255 / 0.7), inset 0 -2px 3px -2px rgb(76 60 160 / 0.18), inset 0 -8px 14px -10px rgb(255 255 255 / 0.95), 0 1px 2px rgb(76 60 160 / 0.07), 0 8px 18px -10px rgb(76 60 160 / 0.3)` |
| switch off: track `border-color` (g:1969) | `rgb(32 88 132 / 0.13)` | `rgb(255 255 255 / 0.14)` | `rgb(76 60 160 / 0.14)` |
| switch off: track hover `background-color` (g:1973) | `rgb(255 255 255 / 0.8)` | `rgb(255 255 255 / 0.13)` | `rgb(255 255 255 / 0.95)` |
| ↳ reduced transparency | `rgb(238 246 252)` | `rgb(46 46 50)` | `rgb(246 245 251)` |
| switch off: thumb (`bg-paper/60`) (switch.tsx:41) | `rgb(22 49 71 / 0.6)` | `rgb(237 237 237 / 0.6)` | `rgb(24 24 40 / 0.6)` |
| badge `default`: bg / text / border (badge.tsx:15) | `rgb(22 49 71 / 0.05) / rgb(22 49 71 / 0.75) / rgb(196 222 240)` | `rgb(237 237 237 / 0.05) / rgb(237 237 237 / 0.75) / rgb(40 40 44)` | `rgb(24 24 40 / 0.05) / rgb(24 24 40 / 0.75) / rgb(232 229 242)` |
| badge `solid`: bg / text (badge.tsx:16, g:1923-1930) | `rgb(14 107 196 / 1) + linear-gradient(180deg, rgb(255 255 255 / 0.24), rgb(255 255 255 / 0) 58%) / rgb(255 255 255)` | `rgb(245 245 245 / 1) + linear-gradient(180deg, rgb(255 255 255 / 0.28), rgb(255 255 255 / 0) 58%) / rgb(10 10 10)` | `rgb(108 92 231 / 1) + linear-gradient(180deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0) 60%) / rgb(255 255 255)` |
| badge `outline`: text / border (badge.tsx:17) | `rgb(22 49 71 / 0.7) / rgb(196 222 240)` | `rgb(237 237 237 / 0.7) / rgb(40 40 44)` | `rgb(24 24 40 / 0.7) / rgb(232 229 242)` |
| badge `ghost`: text (badge.tsx:18, g:618-628) | `rgb(22 49 71 / 0.7)` | `rgb(237 237 237 / 0.56)` | `rgb(24 24 40 / 0.65)` |
| badge `accent`: bg / text / border (badge.tsx:19) | `rgb(14 107 196 / 0.15) / rgb(10 88 166) / rgb(14 107 196 / 0.25)` | `rgb(245 245 245 / 0.15) / rgb(255 255 255) / rgb(245 245 245 / 0.25)` | `rgb(108 92 231 / 0.15) / rgb(88 72 214) / rgb(108 92 231 / 0.25)` |
| badge `positive`: bg / text / border (badge.tsx:20) | `rgb(5 116 68 / 0.15) / rgb(5 116 68) / rgb(5 116 68 / 0.25)` | `rgb(74 222 128 / 0.15) / rgb(74 222 128) / rgb(74 222 128 / 0.25)` | `rgb(21 128 61 / 0.15) / rgb(21 128 61) / rgb(21 128 61 / 0.25)` |
| badge `warning`: bg / text / border (badge.tsx:21) | `rgb(160 82 0 / 0.15) / rgb(160 82 0) / rgb(160 82 0 / 0.25)` | `rgb(250 204 21 / 0.15) / rgb(250 204 21) / rgb(250 204 21 / 0.25)` | `rgb(180 83 9 / 0.15) / rgb(180 83 9) / rgb(180 83 9 / 0.25)` |
| badge `danger`: bg / text / border (badge.tsx:22) | `rgb(196 43 43 / 0.15) / rgb(196 43 43) / rgb(196 43 43 / 0.25)` | `rgb(248 113 113 / 0.15) / rgb(248 113 113) / rgb(248 113 113 / 0.25)` | `rgb(200 30 30 / 0.15) / rgb(200 30 30) / rgb(200 30 30 / 0.25)` |
| avatar: `background-color` / text (avatar.tsx:29) | `rgb(14 107 196 / 1) / rgb(255 255 255 / 1)` | `rgb(245 245 245 / 1) / rgb(10 10 10 / 1)` | `rgb(108 92 231 / 1) / rgb(255 255 255 / 1)` |
| avatar: `background-image` (g:1924) | `linear-gradient(180deg, rgb(255 255 255 / 0.24), rgb(255 255 255 / 0) 58%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.28), rgb(255 255 255 / 0) 58%)` | `linear-gradient(180deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0) 60%)` |
| avatar: `box-shadow` (g:1925-1929, avatar.tsx:30) | `inset 0 1px 0 0 rgb(255 255 255 / 0.36), inset 0 1px 0 rgb(255 255 255/0.28), 0 6px 16px -8px rgb(14 107 196/0.6)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.36), inset 0 1px 0 rgb(255 255 255/0.28), 0 6px 16px -8px rgb(245 245 245/0.12)` | `inset 0 1px 0 0 rgb(255 255 255 / 0.36), inset 0 1px 0 rgb(255 255 255/0.28), 0 6px 16px -8px rgb(108 92 231/0.45)` |

Switch thumb: `absolute top-0.5 h-[1.125rem] w-[1.125rem] rounded-full transition-all duration-200`, `left-0.5` → `left-[1.4375rem]` (`ui/switch.tsx:40-41`). The off track is clear glass (§1.4 item 5).

### 6.26 Focus and selection

| Rule | Source | Light | Dark | Lavender |
|---|---|---|---|---|
| `:focus-visible { outline: 2px solid rgb(var(--accent) / 0.55); outline-offset: 2px; }` | g:1418-1421 | `rgb(14 107 196 / 0.55)` | `rgb(245 245 245 / 0.55)` | `rgb(108 92 231 / 0.55)` |
| `focus-visible:ring-2 focus-visible:ring-accent/45` (most controls) | Tailwind | `0 0 0 2px rgb(14 107 196 / 0.45)` | `0 0 0 2px rgb(245 245 245 / 0.45)` | `0 0 0 2px rgb(108 92 231 / 0.45)` |
| `::selection { background: rgb(var(--selection) / 0.2); color: rgb(var(--paper)); }` | g:1413-1416 | `rgb(22 133 229 / 0.2)` on `rgb(22 49 71)` | `rgb(255 255 255 / 0.2)` on `rgb(237 237 237)` | `rgb(108 92 231 / 0.2)` on `rgb(24 24 40)` |

Scrollbars (g:1423-1440) are web-only.

### 6.27 Exam countdown tiles (`.flap`)

A split-flap tile per digit (`components/dashboard/exam-countdown.tsx`), "violet on Lavender, blue on Light and charcoal on Dark, always with white figures" (g:803-809). Lavender uses the base values (g:812-815); Light and Dark override four variables (g:894-904).

**Source**

```css
/* src/app/globals.css:811-837 */
.flap {
  --flap-from: 128 112 242;
  --flap-to: 86 70 212;
  --flap-glow: 108 92 231;
  --flap-rim: 0 0 0 0 transparent;
  position: relative;
  display: block;
  width: 2.3rem;
  height: 3.05rem;
  overflow: hidden;
  border-radius: 0.72rem;
  background:
    linear-gradient(180deg, rgb(255 255 255 / 0.16) 0%, rgb(255 255 255 / 0.04) 50%, rgb(0 0 0 / 0.1) 50%, rgb(0 0 0 / 0) 100%),
    linear-gradient(180deg, rgb(var(--flap-from)), rgb(var(--flap-to)));
  color: rgb(255 255 255);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.34),
    inset 0 -1px 0 rgb(0 0 0 / 0.2),
    inset var(--flap-rim),
    0 12px 24px -14px rgb(var(--flap-glow) / 0.9),
    0 2px 5px -1px rgb(var(--shadow) / 0.2);
  font-size: 1.9rem;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums lining-nums;
}
```

```css
/* src/app/globals.css:847-868 */
.flap::before,
.flap::after {
  content: "";
  position: absolute;
  z-index: 1;
  inset-inline: 0;
  top: 50%;
  pointer-events: none;
}
.flap::before {
  height: 1px;
  margin-top: -1px;
  background: rgb(0 0 0 / 0.3);
  box-shadow: 0 1px 0 rgb(255 255 255 / 0.14);
}
.flap::after {
  height: 6px;
  margin-top: -3.5px;
  background:
    radial-gradient(circle at 0 50%, rgb(0 0 0 / 0.32) 0 2.5px, transparent 3px),
    radial-gradient(circle at 100% 50%, rgb(0 0 0 / 0.32) 0 2.5px, transparent 3px);
}
```

```css
/* src/app/globals.css:894-904 */
[data-surface="white"] .flap {
  --flap-from: 36 142 230;
  --flap-to: 10 88 166;
  --flap-glow: 14 107 196;
}
[data-surface="black"] .flap {
  --flap-from: 50 50 54;
  --flap-to: 22 22 24;
  --flap-glow: 0 0 0;
  --flap-rim: 0 0 0 1px rgb(255 255 255 / 0.09);
}
```

Lavender takes the base values; Light and Dark override `--flap-from`, `--flap-to`, `--flap-glow` (and Dark `--flap-rim`).

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `background` (g:822) | `linear-gradient(180deg, rgb(255 255 255 / 0.16) 0%, rgb(255 255 255 / 0.04) 50%, rgb(0 0 0 / 0.1) 50%, rgb(0 0 0 / 0) 100%), linear-gradient(180deg, rgb(36 142 230), rgb(10 88 166))` | `linear-gradient(180deg, rgb(255 255 255 / 0.16) 0%, rgb(255 255 255 / 0.04) 50%, rgb(0 0 0 / 0.1) 50%, rgb(0 0 0 / 0) 100%), linear-gradient(180deg, rgb(50 50 54), rgb(22 22 24))` | `linear-gradient(180deg, rgb(255 255 255 / 0.16) 0%, rgb(255 255 255 / 0.04) 50%, rgb(0 0 0 / 0.1) 50%, rgb(0 0 0 / 0) 100%), linear-gradient(180deg, rgb(128 112 242), rgb(86 70 212))` |
| `box-shadow` (g:826) | `inset 0 1px 0 rgb(255 255 255 / 0.34), inset 0 -1px 0 rgb(0 0 0 / 0.2), inset 0 0 0 0 transparent, 0 12px 24px -14px rgb(14 107 196 / 0.9), 0 2px 5px -1px rgb(32 88 132 / 0.2)` | `inset 0 1px 0 rgb(255 255 255 / 0.34), inset 0 -1px 0 rgb(0 0 0 / 0.2), inset 0 0 0 1px rgb(255 255 255 / 0.09), 0 12px 24px -14px rgb(0 0 0 / 0.9), 0 2px 5px -1px rgb(0 0 0 / 0.2)` | `inset 0 1px 0 rgb(255 255 255 / 0.34), inset 0 -1px 0 rgb(0 0 0 / 0.2), inset 0 0 0 0 transparent, 0 12px 24px -14px rgb(108 92 231 / 0.9), 0 2px 5px -1px rgb(76 60 160 / 0.2)` |

From 640px: `width: 2.55rem; height: 3.35rem; border-radius: 0.8rem; font-size: 2.1rem` (g:838-845). The reel rolls from 9 down to the digit, `flap-roll 1.5s cubic-bezier(0.16, 1, 0.3, 1)`, and again over `0.9s` when the day changes (g:870-889). A leading zero tile is dimmed: `.flap-lead .flap-reel { opacity: 0.38 }` (g:890-892).

Gaps: **PSEUDO** (hinge and pins).

### 6.28 Loading states

**Source**

```css
/* src/app/globals.css:1535-1564 */
  .boot-ring {
    border-radius: 9999px;
    background: conic-gradient(
      from 210deg,
      #22d3ee,
      #2b4cff,
      #7c2bf0,
      #ff2bd6,
      #22d3ee
    );
    -webkit-mask: radial-gradient(
      farthest-side,
      transparent 52%,
      #000 53%
    );
    mask: radial-gradient(farthest-side, transparent 52%, #000 53%);
    animation: boot-ring-spin 1.4s linear infinite;
  }
  /* On Dark the ring is white with a fading tail, like the rest of the
     theme. The theme is set before first paint, so a cold start in Dark
     never shows the coloured ring. */
  [data-surface="black"] .boot-ring {
    background: conic-gradient(
      from 210deg,
      rgb(255 255 255 / 0.08),
      rgb(255 255 255 / 0.35),
      rgb(255 255 255 / 0.95),
      rgb(255 255 255 / 0.08)
    );
  }
```

```css
/* src/app/globals.css:784-801 */
.loading-dots {
  display: inline-flex;
  gap: 0.45rem;
}
.loading-dots > span {
  display: block;
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 999px;
  background: rgb(var(--paper) / 0.55);
  animation: loading-dot 1s ease-in-out infinite both;
}
.loading-dots > span:nth-child(2) {
  animation-delay: 0.15s;
}
.loading-dots > span:nth-child(3) {
  animation-delay: 0.3s;
}
```

```css
/* src/app/globals.css:740-750 */
.route-progress {
  position: fixed;
  inset-inline: 0;
  top: 0;
  z-index: 90;
  height: 3px;
  pointer-events: none;
  transform-origin: 0 50%;
  background: rgb(var(--accent));
  box-shadow: 0 0 10px rgb(var(--accent) / 0.55);
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| loading dots `background` (g:793) | `rgb(22 49 71 / 0.55)` | `rgb(237 237 237 / 0.55)` | `rgb(24 24 40 / 0.55)` |
| page progress bar `background` (g:748) | `rgb(14 107 196)` | `rgb(245 245 245)` | `rgb(108 92 231)` |
| page progress bar `box-shadow` (g:749) | `0 0 10px rgb(14 107 196 / 0.55)` | `0 0 10px rgb(245 245 245 / 0.55)` | `0 0 10px rgb(108 92 231 / 0.55)` |
| boot ring `background` (g:1537-1544, 1556-1563) | `conic-gradient(from 210deg, #22d3ee, #2b4cff, #7c2bf0, #ff2bd6, #22d3ee)` | `conic-gradient(from 210deg, rgb(255 255 255 / 0.08), rgb(255 255 255 / 0.35), rgb(255 255 255 / 0.95), rgb(255 255 255 / 0.08))` | `conic-gradient(from 210deg, #22d3ee, #2b4cff, #7c2bf0, #ff2bd6, #22d3ee)` |
| boot ring mask (g:1550) | `radial-gradient(farthest-side, transparent 52%, #000 53%)` | `radial-gradient(farthest-side, transparent 52%, #000 53%)` | `radial-gradient(farthest-side, transparent 52%, #000 53%)` |

The boot ring is `h-[4.5rem] w-[4.5rem]` (`ui/loading.tsx:33`). The page-change dots are hidden below 1024px, where the top progress bar is the only signal (loading.tsx:52-62).

Gaps: **CONIC** + **MASK** (boot ring).

### 6.29 Edit outline (`entry-edit-outline.module.css`)

Marks the section of a draft that just changed, for 1750 ms (`ui/entry-edit-outline.ts:7, 34`).

**Source**

```css
/* src/components/ui/entry-edit-outline.module.css:10-19 */
.editing::after {
  position: absolute;
  z-index: 1;
  inset: var(--entry-outline-inset, 2px);
  border: 1.5px solid rgb(var(--accent) / 0.7);
  border-radius: 1rem;
  box-shadow: inset 0 0 0.75rem rgb(var(--accent) / 0.13), 0 0 0.65rem rgb(var(--accent) / 0.12);
  content: "";
  pointer-events: none;
}
```

```css
/* src/components/ui/entry-edit-outline.module.css:21-40 */
@supports (mask-composite: exclude) {
  .editing::after {
    border: 0;
    padding: 2px;
    background: conic-gradient(
      from var(--entry-outline-angle, 0deg),
      rgb(var(--accent) / 0.28) 0% 19%,
      rgb(var(--accent) / 0.58) 31%,
      rgb(var(--accent) / 0.98) 43%,
      rgb(var(--accent) / 0.42) 57%,
      rgb(var(--accent) / 0.28) 68% 100%
    );
    mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    mask-composite: exclude;
  }

  @media (prefers-reduced-motion: no-preference) {
    .editing::after { animation: entry-outline-orbit 1.3s linear infinite; }
  }
}
```

| Declaration | Light | Dark | Lavender |
|---|---|---|---|
| `inset` — no mask support (eo:13) | `2px` | `2px` | `2px` |
| `border` — no mask support (eo:14) | `1.5px solid rgb(14 107 196 / 0.7)` | `1.5px solid rgb(245 245 245 / 0.7)` | `1.5px solid rgb(108 92 231 / 0.7)` |
| `box-shadow` — no mask support (eo:16) | `inset 0 0 0.75rem rgb(14 107 196 / 0.13), 0 0 0.65rem rgb(14 107 196 / 0.12)` | `inset 0 0 0.75rem rgb(245 245 245 / 0.13), 0 0 0.65rem rgb(245 245 245 / 0.12)` | `inset 0 0 0.75rem rgb(108 92 231 / 0.13), 0 0 0.65rem rgb(108 92 231 / 0.12)` |
| `background` — with mask support (eo:25) | `conic-gradient(from 0deg, rgb(14 107 196 / 0.28) 0% 19%, rgb(14 107 196 / 0.58) 31%, rgb(14 107 196 / 0.98) 43%, rgb(14 107 196 / 0.42) 57%, rgb(14 107 196 / 0.28) 68% 100%)` | `conic-gradient(from 0deg, rgb(245 245 245 / 0.28) 0% 19%, rgb(245 245 245 / 0.58) 31%, rgb(245 245 245 / 0.98) 43%, rgb(245 245 245 / 0.42) 57%, rgb(245 245 245 / 0.28) 68% 100%)` | `conic-gradient(from 0deg, rgb(108 92 231 / 0.28) 0% 19%, rgb(108 92 231 / 0.58) 31%, rgb(108 92 231 / 0.98) 43%, rgb(108 92 231 / 0.42) 57%, rgb(108 92 231 / 0.28) 68% 100%)` |

Gaps: **CONIC** + **MASK** + **PROP** + **PSEUDO**.

### 6.30 Native gaps at a glance

| Feature | Where (in scope) |
|---|---|
| `backdrop-filter` with `saturate()` | shell glass, drawer, overlays (menus, sheets, tooltips, toasts), sticky headers, clear and chip glass in the shell and overlays, scrims, the dock lens |
| `conic-gradient()` | dock ring outline (bn:116-124), edit outline (eo:25-32), boot ring (g:1537-1544, 1557-1563), feature-tour sweep (g:1074-1080) |
| `mask` / `mask-composite` | the same four, plus `.mask-fade-b` on the sidebar's nav list (g:1613-1616, `sidebar.tsx:143`) |
| `@property` animated angle | dock outline (bn:1-5, 134-136), edit outline (eo:1-5, 42-44), tour sweep (g:1062-1066, 1091-1095) |
| `color-mix()` | dock tokens (bn:19-33), 7 uses, Light and Lavender |
| SVG filter `url(#…)` | progress ring glow (`ui/progress.tsx:241-243, 271`). Other `url(#…)` uses are SVG gradient fills (`charts/line-chart.tsx:129`, `charts/sparkline.tsx:69`, progress arc strokes), which react-native-svg supports |
| `::before` / `::after` | dock ring and lens, flap hinge, progress sheen, edit outline, tour pieces |
| `filter: drop-shadow()` | capture trigger plus icon (ct:26) |
| `filter: brightness()` | primary button hover (`button.tsx:17`), supported by RN on both platforms |
| `text-shadow` | flap digits `0 1px 1px rgb(0 0 0 / 0.2)` (g:882); RN has `textShadow*` props |
| `mix-blend-mode` | not used |

---

## 7. Chart and data-visualisation colours

### 7.1 Data tokens per theme

All are RGB triplets declared in the theme blocks (lines in §2.1-2.3).

| Token | Light | Dark | Lavender |
|---|---|---|---|
| `--accent` | `14 107 196` #0e6bc4 | `245 245 245` #f5f5f5 | `108 92 231` #6c5ce7 |
| `--accent-2` | `86 178 245` #56b2f5 | `150 150 160` #9696a0 | `199 125 255` #c77dff |
| `--accent-ink` | `10 88 166` #0a58a6 | `255 255 255` #ffffff | `88 72 214` #5848d6 |
| `--accent-fg` | `255 255 255` #ffffff | `10 10 10` #0a0a0a | `255 255 255` #ffffff |
| `--positive` | `5 116 68` #057444 | `74 222 128` #4ade80 | `21 128 61` #15803d |
| `--warning` | `160 82 0` #a05200 | `250 204 21` #facc15 | `180 83 9` #b45309 |
| `--danger` | `196 43 43` #c42b2b | `248 113 113` #f87171 | `200 30 30` #c81e1e |
| `--info` | `3 98 150` #036296 | `200 200 206` #c8c8ce | `37 99 235` #2563eb |
| `--vivid-up` | `36 183 107` #24b76b | `74 222 128` #4ade80 | `34 197 94` #22c55e |
| `--vivid-down` | `239 85 79` #ef554f | `248 113 113` #f87171 | `239 68 68` #ef4444 |
| `--bloom-1` | `22 133 229` #1685e5 | `236 236 236` #ececec | `108 92 231` #6c5ce7 |
| `--bloom-2` | `100 188 235` #64bceb | `212 245 102` #d4f566 | `251 146 60` #fb923c |
| `--bloom-3` | `124 108 240` #7c6cf0 | `251 146 60` #fb923c | `20 184 166` #14b8a6 |
| `--bloom-4` | `36 183 107` #24b76b | `103 232 249` #67e8f9 | `236 72 153` #ec4899 |
| `--bloom-5` | `242 169 59` #f2a93b | `244 114 182` #f472b6 | `245 158 11` #f59e0b |
| `--bloom-6` | `239 108 156` #ef6c9c | `52 211 153` #34d399 | `59 130 246` #3b82f6 |
| `--gridline` (alpha) | `0.1` | `0.1` | `0.08` |
| `--quiet` (alpha) | `0.7` | `0.56` | `0.65` |

Rules for which colour a chart uses (`docs/design-system.md:414-426`, matching the components): single series → the accent; categorical → `--bloom-1` … `--bloom-6`; directional → `positive` / `danger` / `warning`, with trend strokes in `--vivid-up` / `--vivid-down`; intensity → the accent at rising strength.

### 7.2 Where each chart takes its colours

| Chart / view | Colours | Source |
|---|---|---|
| `BarChart` (single series, default) | `rgb(var(--accent))`; opacity 1 for the hovered and the last bar, otherwise `0.62` | `charts/bar-chart.tsx:67, 82-83` |
| `BarChart multicolor` | `rgb(var(--bloom-N))` cycling 1-6; opacity 1 / `0.78` | bar-chart.tsx:7-14, 67, 83 |
| Bar chart details | missing value: `border-t border-dashed border-paper/25`, 3px; goal line `border-t border-dashed border-paper/25` with label `text-[0.6rem] text-paper/40`; x labels `text-[0.6rem] text-paper/35`; bars `rounded-t-[4px]`, at least 1.5% high | bar-chart.tsx:55-60, 76-81, 105 |
| `LineChart` | line `stroke-accent`, width 2, round joins and caps; area `linearGradient` `rgb(var(--accent))` at `stopOpacity 0.20` → `0`; dots `r 2.5` (`4` hovered) `fill-ink stroke-accent` width 1.5, hovered `fill-accent`; gridlines `stroke-paper/[0.06]` (→ `--gridline`); axis labels `fill-paper/30 text-[9px] tabular` (→ `--quiet`); target `stroke-paper/40`, `strokeDasharray="4 4"` | `charts/line-chart.tsx:88-150` |
| `Sparkline` | `accent` tone uses `--bloom-1` (not `--accent`); `up` → `--vivid-up`; `down` → `--vivid-down`; stroke 1.75; area gradient `stopOpacity 0.22` → `0` | `charts/sparkline.tsx:7-11, 64-70` |
| `Donut` | segments `rgb(var(--bloom-N))` cycling 1-6, `strokeLinecap="butt"`; track `stroke-paper/[0.06]` (→ `--gridline`); default size 160, thickness 18 | `charts/donut.tsx:12-19, 23-24, 63-83` |
| `Heatmap` (calendar) | level 0 `bg-paper/[0.05]`, 1 `bg-accent/25`, 2 `bg-accent/45`, 3 `bg-accent/65`, 4 `bg-accent/90`; hover `ring-1 ring-accent/50`; labels `text-paper/30`, `/35`, `/40` (→ `--quiet`) | `charts/heatmap.tsx:8-14, 143, 170, 191, 211` |
| `MatrixHeatmap` | steps by share of max: `> 0` `rgb(var(--accent) / 0.12)` with `text-accent`; `> 0.25` `/ 0.25` with `text-paper`; `> 0.5` `/ 0.45` with `text-paper`; `≥ 1` `rgb(var(--accent))` with `text-accent-fg`; empty `rgb(var(--paper) / 0.03)`; cell border `border-paper/[0.05]` | `charts/matrix.tsx:9-19, 100-105` |
| Topic status (subjects, knowledge graph, analytics) | untouched `bg-paper/10`, learning `bg-accent/30`, revised `bg-accent/60`, mastered `bg-accent` | `src/app/(product)/(app)/subjects/page.tsx:58-63`; `knowledge-graph/page.tsx:18-23`; `graph/analytics.tsx:25-30`; `graph/node-detail.tsx:31-36` |
| Topic picker dots | untouched `bg-paper/25`, learning `bg-accent/45`, revised `bg-accent/75`, mastered `bg-accent` | `journal/topic-picker.tsx:11-16` |
| Habit calendars | done `bg-accent`; partial `bg-accent/35`; missed `bg-danger/30`; open `bg-transparent ring-1 ring-inset ring-accent/60`; rest `bg-paper/[0.06]`; paused `bg-warning/25`; before / future `bg-transparent` | `habits/habit-ui.tsx:116-125` |
| Journal subject shares | `bg-accent`, `bg-accent/70`, `/50`, `/35`, `/25`, `/15` in row order | `journal/journal-editor.tsx:120` |
| Metric change | up `text-positive`, down `text-danger`, neutral `text-paper/60` | `ui/panel.tsx:133` |
| Progress tones | §6.24 | `ui/progress.tsx:31-42` |
| Confetti | read at run time from `--accent`, `--bloom-2` … `--bloom-5`, `--paper` | `celebrate/confetti.tsx:34-47` |

### 7.3 Ramps resolved per theme

| Step | Expression | Light | Dark | Lavender |
|---|---|---|---|---|
| Heatmap level 0 | `rgb(var(--paper) / 0.05)` | `rgb(22 49 71 / 0.05)` | `rgb(237 237 237 / 0.05)` | `rgb(24 24 40 / 0.05)` |
| Heatmap level 1 | `rgb(var(--accent) / 0.25)` | `rgb(14 107 196 / 0.25)` | `rgb(245 245 245 / 0.25)` | `rgb(108 92 231 / 0.25)` |
| Heatmap level 2 | `rgb(var(--accent) / 0.45)` | `rgb(14 107 196 / 0.45)` | `rgb(245 245 245 / 0.45)` | `rgb(108 92 231 / 0.45)` |
| Heatmap level 3 | `rgb(var(--accent) / 0.65)` | `rgb(14 107 196 / 0.65)` | `rgb(245 245 245 / 0.65)` | `rgb(108 92 231 / 0.65)` |
| Heatmap level 4 | `rgb(var(--accent) / 0.9)` | `rgb(14 107 196 / 0.9)` | `rgb(245 245 245 / 0.9)` | `rgb(108 92 231 / 0.9)` |
| Matrix empty | `rgb(var(--paper) / 0.03)` | `rgb(22 49 71 / 0.03)` | `rgb(237 237 237 / 0.03)` | `rgb(24 24 40 / 0.03)` |
| Matrix step 1 (text `rgb(var(--accent-ink))`) | `rgb(var(--accent) / 0.12)` | `rgb(14 107 196 / 0.12)` | `rgb(245 245 245 / 0.12)` | `rgb(108 92 231 / 0.12)` |
| Matrix step 2 (text `rgb(var(--paper))`) | `rgb(var(--accent) / 0.25)` | `rgb(14 107 196 / 0.25)` | `rgb(245 245 245 / 0.25)` | `rgb(108 92 231 / 0.25)` |
| Matrix step 3 (text `rgb(var(--paper))`) | `rgb(var(--accent) / 0.45)` | `rgb(14 107 196 / 0.45)` | `rgb(245 245 245 / 0.45)` | `rgb(108 92 231 / 0.45)` |
| Matrix step 4 (text `rgb(var(--accent-fg))`) | `rgb(var(--accent))` | `rgb(14 107 196)` | `rgb(245 245 245)` | `rgb(108 92 231)` |
| Topic untouched | `rgb(var(--paper) / 0.1)` | `rgb(22 49 71 / 0.1)` | `rgb(237 237 237 / 0.1)` | `rgb(24 24 40 / 0.1)` |
| Topic learning | `rgb(var(--accent) / 0.3)` | `rgb(14 107 196 / 0.3)` | `rgb(245 245 245 / 0.3)` | `rgb(108 92 231 / 0.3)` |
| Topic revised | `rgb(var(--accent) / 0.6)` | `rgb(14 107 196 / 0.6)` | `rgb(245 245 245 / 0.6)` | `rgb(108 92 231 / 0.6)` |
| Topic mastered | `rgb(var(--accent) / 1)` | `rgb(14 107 196 / 1)` | `rgb(245 245 245 / 1)` | `rgb(108 92 231 / 1)` |
| Habit done | `rgb(var(--accent) / 1)` | `rgb(14 107 196 / 1)` | `rgb(245 245 245 / 1)` | `rgb(108 92 231 / 1)` |
| Habit partial | `rgb(var(--accent) / 0.35)` | `rgb(14 107 196 / 0.35)` | `rgb(245 245 245 / 0.35)` | `rgb(108 92 231 / 0.35)` |
| Habit missed | `rgb(var(--danger) / 0.3)` | `rgb(196 43 43 / 0.3)` | `rgb(248 113 113 / 0.3)` | `rgb(200 30 30 / 0.3)` |
| Habit open (inset ring) | `rgb(var(--accent) / 0.6)` | `rgb(14 107 196 / 0.6)` | `rgb(245 245 245 / 0.6)` | `rgb(108 92 231 / 0.6)` |
| Habit rest | `rgb(var(--paper) / 0.06)` | `rgb(22 49 71 / 0.06)` | `rgb(237 237 237 / 0.06)` | `rgb(24 24 40 / 0.06)` |
| Habit paused | `rgb(var(--warning) / 0.25)` | `rgb(160 82 0 / 0.25)` | `rgb(250 204 21 / 0.25)` | `rgb(180 83 9 / 0.25)` |

---

## 8. Iconography

- Library: `lucide-react` `^1.18.0` (`package.json`), installed `1.18.0` (`node_modules/lucide-react/package.json:4`). 166 files import from it.
- Defaults (`node_modules/lucide-react/dist/esm/defaultAttributes.mjs`): `width 24`, `height 24`, `viewBox "0 0 24 24"`, `fill "none"`, `stroke "currentColor"`, `strokeWidth 2`, `strokeLinecap "round"`, `strokeLinejoin "round"`. `absoluteStrokeWidth` is off and no `LucideProvider` is used (0 matches), so the stroke is 2 units of the 24-unit box and scales with the icon: at 16px it draws 1.333px (computed).
- Size comes from classes (`h-4 w-4` …), not the `size` prop.

**Stroke widths.** Of 814 JSX elements that render a directly imported lucide icon, 805 keep the default 2. Explicit values: `3` (5: small checks and crosses), `2.6` (2), `2.5` (1: the capture plus, capture-trigger.tsx:27), `4.5` (1: the 0.45rem check in capture tabs). Icons passed as components: `strokeWidth={active ? 2.1 : 1.85}` (sidebar.tsx:43, nav-rail.tsx:94, admin-shell.tsx:55), `{active ? 2.2 : 1.9}` (capture-workspace.tsx:1005), `{1.9}` (page-header.tsx:50). The dock sets `stroke-width: 2.25` in CSS (bn:225).

**Sizes** on lucide elements: `h-3.5 w-3.5` (14px) 309, `h-4 w-4` (16px) 302, `h-3 w-3` (12px) 128, `h-5 w-5` (20px) 29, `h-2.5 w-2.5` (10px) 23, `h-[1.1rem] w-[1.1rem]` 6, `h-[1.15rem] w-[1.15rem]` 2, `h-[1.05rem] w-[1.05rem]` 2, `h-8 w-8` 2, `h-6 w-6` 1, `h-[0.45rem] w-[0.45rem]` 1, CSS-module sizes 2 (dock `1.375rem`, capture plus `1.625rem`), and 7 whose class is computed or absent. Typical pairing: `h-4` in buttons and rows, `h-3.5` in chips, meta lines and badges, `h-5` in the phone top bar and dialogs.

**Colours.** Icons inherit `currentColor`:

| Place and state | Light | Dark | Lavender | Source |
|---|---|---|---|---|
| Sidebar item, active (`text-accent`) | `rgb(10 88 166)` | `rgb(255 255 255)` | `rgb(88 72 214)` | sidebar.tsx:42 |
| Sidebar item, inactive (`text-paper/55`) | `rgb(22 49 71 / 0.7)` | `rgb(237 237 237 / 0.56)` | `rgb(24 24 40 / 0.65)` | sidebar.tsx:42 |
| Sidebar item, hover; any icon on hover (`text-paper`) | `rgb(22 49 71)` | `rgb(237 237 237)` | `rgb(24 24 40)` | sidebar.tsx:42 |
| Rail link, active | `rgb(10 88 166)` | `rgb(255 255 255)` | `rgb(88 72 214)` | nav-rail.tsx:90 |
| Rail link, inactive (`text-paper/60`) | `rgb(22 49 71 / 0.7)` | `rgb(237 237 237 / 0.6)` | `rgb(24 24 40 / 0.65)` | nav-rail.tsx:91 |
| `IconButton`, inactive (`text-paper/65`) | `rgb(22 49 71 / 0.7)` | `rgb(237 237 237 / 0.65)` | `rgb(24 24 40 / 0.65)` | button.tsx:102 |
| `IconButton`, active (`lg-on`) | `rgb(22 49 71)` | `rgb(237 237 237)` | `rgb(24 24 40)` | button.tsx:102 |
| Dock action, resting | `rgb(18.32 75.68 128.5)` | `#a7a7ad` | `rgb(62.64 55.28 127.86)` | bn:205 |
| Dock action, current page or pressed | `rgb(15.84 93.66 167.25)` | `#fff` | `rgb(88.68 76.36 187.07)` | bn:214 |
| Dock action under the lens; capture plus and label | `rgb(15.84 93.66 167.25)` | `#fff` | `rgb(88.68 76.36 187.07)` | bn:259; ct:15 |
| Page-header tile, panel tile, metric label (`text-accent`) | `rgb(10 88 166)` | `rgb(255 255 255)` | `rgb(88 72 214)` | page-header.tsx:48; panel.tsx:43, 116 |
| Toast success / info / error icons | `rgb(5 116 68)` / `rgb(10 88 166)` / `rgb(196 43 43)` | `rgb(74 222 128)` / `rgb(255 255 255)` / `rgb(248 113 113)` | `rgb(21 128 61)` / `rgb(88 72 214)` / `rgb(200 30 30)` | toast.tsx:110-112 (on `/15` tints of the same colours; info's tint is `rgb(var(--accent) / 0.15)`) |

---

## 9. Tokens the native generator must extract

Every item is a selector (or variable) and a line range, so a script can read it from the CSS. `g` = `src/app/globals.css`, `bn` = `src/components/layout/bottom-nav.module.css`, `ct` = `src/components/capture/capture-trigger.module.css`, `eo` = `src/components/ui/entry-edit-outline.module.css`.

**A. Theme tokens (per theme, all 80 + `color-scheme`)**

- Light: `:root, [data-surface="white"]` (written on two lines) g:57-154 and g:366-388.
- Dark: `[data-surface="black"]` g:171-254 and g:390-410.
- Lavender: `[data-surface="lavender"]` g:272-354 and g:412-433.
- Names, grouped:
  - core triplets: `--ink --card --card-2 --paper --line --shadow --scrim`
  - accent: `--accent --accent-2 --accent-fg --accent-ink --accent-glow --selection`
  - status and trend: `--positive --warning --danger --info --vivid-up --vivid-down`
  - charts: `--bloom-1 --bloom-2 --bloom-3 --bloom-4 --bloom-5 --bloom-6`
  - text floors: `--quiet --quiet-canvas --gridline`
  - ambient (unused in the app): `--wash --aura-1 --aura-2`
  - backdrop: `--backdrop`
  - shell, stage, drawer: `--shell-bg --shell-border --shell-shadow --shell-filter --stage-bg --stage-border --stage-shadow --stage-image --drawer-bg --drawer-border`
  - navigation: `--nav-hover --nav-active --nav-active-fg --nav-active-ring`
  - glass: `--glass-tint --glass-inner-tint --glass-edge --glass-panel-a --glass-inner-a --glass-chrome-a --glass-overlay-a --glass-field --glass-field-a --glass-field-focus-a --glass-field-border --glass-field-border-a --glass-edge-a --glass-rim-a --glass-outline --glass-outline-a --glass-sheen --glass-glint --glass-gloss --glass-inner-image --glass-drop --glass-drop-lift --glass-chrome-filter --glass-overlay-filter`
  - liquid glass: `--lg-fill --lg-fill-hover --lg-border --lg-sheen --lg-shadow --lg-tint-sheen --lg-tint-rims --lg-track --lg-track-shadow --lg-blur`
  - `color-scheme`
- Resolve `var()` on the theme's own map; three tokens are aliases or references (`--nav-active-fg`, `--glass-field-border`, `--glass-outline`), and Light's `--glass-drop` / `--glass-drop-lift` reference `--shadow`.

**B. Variant overrides**

- Phone: `@media (max-width: 640px) { [data-surface] }` g:599-606.
- Reduce transparency: `[data-transparency="reduced"]` g:2074-2083; `[data-transparency="reduced"][data-surface="white"]` g:2086-2097; `…="black"]` g:2098-2104; `…="lavender"]` g:2105-2112; blur and scrim rules g:2122-2129. OS mirror g:2130-2183 (identical values).
- No backdrop-filter: `@supports not (…)` g:2052-2069.
- Theme switching: `[data-appearance-switching] *` g:2188-2194 and the 450 ms window in `src/lib/theme.ts:111-115`.
- Reduced motion: g:2197-2205, g:906-911, g:1218-1222, g:2241-2246.

**C. Text-colour remapping**

- `.text-accent` g:632-634; quiet text g:618-631 and g:637-655; placeholders g:659-666; chart labels g:668-670; gridlines g:671-673; Dark wash boosts g:677-688.

**D. Materials** (selector → lines)

- `.app-backdrop` g:1784-1787 · `.chrome-glass` g:1789-1795 · `.app-stage` g:1804-1806, g:1810-1818 · `.drawer-surface` g:1822-1827
- panel `:is(.bg-card, .bg-card\/60, .bg-card\/80, .bg-card\/85, .bg-card\/95)` g:1832-1841, edge g:1844-1846, hover g:1848-1850
- inner g:1855-1858, `:is(.inset-panel, .bg-card-2)` g:1859-1862 (base `.inset-panel` g:1487-1491)
- `.shadow-soft` g:1865-1867 · `:is(.shadow-lift, .hover\:shadow-lift:hover)` g:1868-1870
- overlay `:is(.bg-card, .bg-card\/95):where(.shadow-lift), .glass-overlay` g:1873-1878 · `.glass-on-scrim` g:1881-1884
- `.glass-sticky.glass-sticky` g:1889-1894 · `.glass-strip` g:1896-1899
- `.field` g:1902-1913 · `.glass-ghost` g:1918-1920 · `.bg-accent` g:1923-1930
- clear glass g:1954-1974 · quiet icon buttons g:1978-1990 · selected chip g:1993-2005 · tinted g:2008-2016 · status fills g:2018-2027 · `.lg-track` g:2031-2036 · `.lg-lens` g:2040-2046 (unused)
- progress g:2210-2246 · `.flap` g:811-904 · `.boot-ring` g:1535-1570 · `.loading-dots` g:771-801 · `.route-progress` g:722-764 · `.eyebrow` g:1500-1508 · `.tabular` g:1517-1520 · `:focus-visible` g:1418-1421 · `::selection` g:1413-1416 · base type g:1360-1411
- Dock: tokens bn:14-37 (Light and Lavender; Dark uses the `var()` fallbacks at bn:98-259), `.wrap` bn:7-12, `.dock` bn:90-101, `.dock::after` bn:103-132, keyframes bn:134-136, `.lensTrack` bn:138-144, `.lens` bn:146-160, `.lens::before` bn:162-173, reduced lens bn:175-187, `.compact` bn:191-194, `.action` bn:196-229, `.badge` bn:233-248, lens sides bn:250-259, desktop bn:261-278, motion bn:280-287; metrics g:2249-2263.
- Capture trigger: ct:1-47.
- Edit outline: eo:1-53.

**E. Tailwind**

- `tailwind.config.ts`: `screens` 14-21, `colors` 23-51, `fontFamily` 52-63, `letterSpacing` 64-67, `borderRadius` 69-75, `boxShadow` 76-85 (remember §1.4 item 1 for `accent`), `backgroundImage` 86-99, `keyframes` 103-148, `animation` 149-162. Spacing, font sizes, line heights and the rest of radius are Tailwind 3.4 defaults.
- Component class strings to translate: `src/components/ui/button.tsx:14-33, 53-56, 98-103`; `ui/card.tsx:20-22`; `ui/form.tsx:15, 24-25, 41, 53-58`; `ui/switch.tsx:32-42`; `ui/badge.tsx:14-23, 33`; `ui/avatar.tsx:4-9, 29-30`; `ui/misc.tsx:185-216, 281-285`; `ui/modal.tsx:152-210`; `ui/toast.tsx:68, 105-155`; `ui/tooltip.tsx:167`; `ui/progress.tsx:31-42, 121-142, 234-293`; `ui/panel.tsx:37-78, 123-146`; `ui/page-header.tsx:43-67`; `layout/topbar.tsx:46-111`; `layout/sidebar.tsx:26-193`; `layout/nav-rail.tsx:84-166`; `layout/app-shell.tsx:178-299`.

**F. Fonts**

- `src/app/layout.tsx:17-30` (families, weights, variables); g:1375-1411 and g:1500-1520 (base text, headings, eyebrow, tabular).

---

## 10. Values I could not resolve, and ambiguities

1. **`color-mix()` results** (§2.6) are computed with the CSS Color 5 algorithm and shown to 2 decimals. Browsers may differ in the last digit when they quantise to 8-bit colour.
2. **The dock's house glyph** (§1.4 item 7): by SVG paint order the door is hidden under the filled outline. Confirm in a browser before drawing the native icon.
3. **`shadow-accent`** (§1.4 item 1): the rendered glow is full-opacity accent, while the comments describe a per-theme strength (`--accent-glow`). Which one the native app copies is a product decision.
4. **Card hover shadow** (§1.4 item 2) and **unchecked switch glass** (§1.4 item 5) are also places where the cascade overrides what the comments say. They are documented as rendered.
5. **`env(safe-area-inset-*)`**: with no `viewport-fit=cover`, the inset size on the web depends on the browser. Native should use real insets.
6. **`font-weight: 650`** in `feeling-sliders.module.css` should render as Poppins 700 by CSS font matching; not checked in a browser.
7. **`backdrop-filter: saturate()`** has no direct counterpart in common native blur views; every blurred material's saturation boost (1.2 to 1.8) needs a decision.
8. **Stale comments**: `.lg-lens` (g:2038-2039, unused), `--wash` (tw:90-92, unused), the dock listed under `.chrome-glass` (g:1758-1759), switches "left as switches" (g:1946-1947) and the dock description in `docs/design-system.md:263`.
