import type { ThemeMode } from "./types";

/* ════════════════════════════════════════════════════════════════
   Appearance themes.

     • Crimson Liquid Glass (the default): a pure white canvas, crystal
       glass in white, crimson and obsidian, with optical highlights.
     • Light: frosted white panes on a soft sky-blue backdrop, navy text,
       one luminous blue.
     • Dark: pure black, charcoal glass cards on a #000 background, with
       white for what's interactive.
     • Lavender: crisp white panels on a near-white backdrop with pastel
       glows, and one violet. The default before Crimson Liquid Glass.

   The mode is what's saved and synced; the screen shows its surface, the
   `data-surface` attribute on <html>.
   Reduce transparency (`data-transparency="reduced"`) makes any theme
   nearly solid, for anyone who finds see-through panels hard to read.

   Older versions also offered a separate Blue Glass theme, Auto, colour
   palettes, a Liquid Glass material, and four more themes (Aurora Jade,
   Royal Porcelain, Dreamscape and Emerald Liquid Glass, from 26 November
   to 1 December 2026). Those are retired: Blue Glass became Light, Auto
   resolves to whichever theme the device shows, the four themes open as
   Lavender (the default when they were retired, so every account that had
   one lands in the same place), and the palette and material choices are
   dropped (`legacyThemeMode` and `account/normalize.ts`).

   When Crimson Liquid Glass became the default, an account that had
   Lavender saved kept it. Older versions saved the default along with the
   account's data, so a Lavender picked on purpose and a Lavender that was
   only the default look the same, and keeping both is the choice that
   overwrites nobody's (docs/crimson-liquid-glass.md).

   The colour values live as CSS variables: globals.css for Light, Dark and
   Lavender, crimson-liquid-glass.css for the default. The inline script
   in app/layout.tsx applies the saved theme before first paint, so a reload
   never flashes the wrong one.
   ════════════════════════════════════════════════════════════════ */

export type { ThemeMode } from "./types";

/** The surfaces the CSS knows. */
export const THEME_SURFACES = {
  "crimson-liquid-glass": "crimson",
  light: "white",
  dark: "black",
  lavender: "lavender",
} as const satisfies Record<ThemeMode, string>;

export type Surface = (typeof THEME_SURFACES)[ThemeMode];

/**
 * What a new account, a signed-out screen and the public site wear. An
 * account keeps whichever theme it has saved; this only fills in where
 * nothing was chosen, or where what was saved means nothing today.
 */
export const DEFAULT_THEME_MODE: ThemeMode = "crimson-liquid-glass";

/** The four themes retired on 1 December 2026. Each opens as Lavender. */
export const RETIRED_THEMES = ["aurora-jade", "royal-porcelain", "dreamscape", "emerald-liquid-glass"] as const;

export interface ThemeModeMeta {
  id: ThemeMode;
  label: string;
  hint: string;
}

/** The themes in the order Appearance offers them: the default first. */
export const THEME_MODES: ThemeModeMeta[] = [
  { id: "crimson-liquid-glass", label: "Crimson Liquid Glass", hint: "Porcelain purity. Crimson intensity. Optical precision." },
  { id: "light", label: "Light", hint: "Frosted glass on a soft sky blue" },
  { id: "dark", label: "Dark", hint: "Pure black, for the night" },
  { id: "lavender", label: "Lavender", hint: "Crisp white on a soft pastel glow" },
];

export function isThemeMode(v: unknown): v is ThemeMode {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(THEME_SURFACES, v);
}

export const DARK_QUERY = "(prefers-color-scheme: dark)";

export function systemPrefersDark(): boolean {
  try {
    return typeof window !== "undefined" && window.matchMedia(DARK_QUERY).matches;
  } catch {
    return false;
  }
}

/**
 * The theme a value saved by any version means today. Blue Glass was the
 * look Light now has; Auto becomes whichever theme this device shows; the
 * old five surfaces were one light and four dark ones. The four retired
 * themes ("aurora-jade", "royal-porcelain", "dreamscape",
 * "emerald-liquid-glass") are Lavender. Nothing saved, or anything
 * unrecognisable, is the default.
 */
export function legacyThemeMode(saved: unknown, prefersDark = systemPrefersDark()): ThemeMode {
  if (isThemeMode(saved)) return saved;
  if (saved === "blue") return "light";
  if (saved === "system") return prefersDark ? "dark" : "light";
  if ((RETIRED_THEMES as readonly unknown[]).includes(saved)) return "lavender";
  return DEFAULT_THEME_MODE;
}

/** The mode an old saved surface meant: Ivory was light, the rest dark. */
export function themeModeFromSurface(surface: unknown): ThemeMode {
  if (surface === "white") return "light";
  if (surface === "black" || surface === "navy" || surface === "velvet" || surface === "abyss") return "dark";
  return DEFAULT_THEME_MODE;
}

/**
 * The surface a mode paints. A value no theme has paints the theme it means
 * today (`legacyThemeMode`): a retired theme Lavender's, anything else the
 * default's.
 */
export function surfaceFor(mode: ThemeMode): Surface {
  return THEME_SURFACES[isThemeMode(mode) ? mode : legacyThemeMode(mode)];
}

let easeTimer = 0;

/**
 * A short window in which colours, edges and shadows ease into the new look
 * instead of snapping. The global reduced-motion rule shortens it to nothing.
 */
function easeAppearance(root: HTMLElement): void {
  root.setAttribute("data-appearance-switching", "");
  window.clearTimeout(easeTimer);
  easeTimer = window.setTimeout(() => root.removeAttribute("data-appearance-switching"), 450);
}

/**
 * Puts Reduce transparency on screen: translucent surfaces become nearly
 * solid and blur turns off, in the same theme.
 */
export function applyTransparency(reduced: boolean, opts: { animate?: boolean } = {}): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if ((root.getAttribute("data-transparency") === "reduced") === reduced) return;
  if (opts.animate) easeAppearance(root);
  if (reduced) root.setAttribute("data-transparency", "reduced");
  else root.removeAttribute("data-transparency");
}

/**
 * Puts a mode on screen. Safe to call on the server, where it does nothing.
 * `animate` eases the change, for a switch the person just made.
 */
export function applyThemeMode(mode: ThemeMode, opts: { animate?: boolean } = {}): Surface {
  const shown = isThemeMode(mode) ? mode : legacyThemeMode(mode);
  const surface = surfaceFor(shown);
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    if (root.getAttribute("data-surface") !== surface) {
      if (opts.animate) easeAppearance(root);
      root.setAttribute("data-surface", surface);
    }
    root.setAttribute("data-theme-mode", shown);
  }
  return surface;
}
