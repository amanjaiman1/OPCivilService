/*
 * The web's materials, as recipes the native Material component can draw.
 *
 * Each function mirrors one rule in src/app/globals.css (cited per recipe)
 * and builds it from the theme's tokens, so a token change on the web
 * changes the native material with it. Values stay CSS strings: React Native
 * 0.88 reads web-syntax `boxShadow` and `backgroundImage` gradients. Only
 * the backdrop blur is a native view (see ./blur.ts).
 */
import { parseBackdropFilter, resolveCssValue } from "@/lib/design/css-values";
import { n, rgb, v, type Tokens } from "./tokens";

export interface MaterialSpec {
  backgroundColor?: string;
  /** One or more CSS gradients, comma-separated. */
  backgroundImage?: string;
  borderColor?: string;
  borderWidth?: number;
  /** Outer and inset shadows together, in CSS syntax. */
  boxShadow?: string;
  /** The backdrop blur behind the surface, from the web's backdrop-filter. */
  blur?: { radius: number; saturate: number } | null;
}

/** Tailwind's shadow on a pane: the web maps `shadow-soft` and `shadow-lift` to the glass drops. */
export type Depth = "none" | "soft" | "lift";

const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ");

function drop(t: Tokens, depth: Depth): string | null {
  if (depth === "soft") return v(t, "--glass-drop");
  if (depth === "lift") return v(t, "--glass-drop-lift");
  return null;
}

function blurOf(t: Tokens, name: string): MaterialSpec["blur"] {
  const filter = parseBackdropFilter(v(t, name));
  return filter ? { radius: filter.blur, saturate: filter.saturate } : null;
}

/** `.app-backdrop` (globals.css): the theme's canvas, painted once behind everything. */
export function backdrop(t: Tokens): MaterialSpec {
  return { backgroundColor: rgb(t, "--ink"), backgroundImage: v(t, "--backdrop") };
}

/** `.chrome-glass` (globals.css): the top bar and the docked shell. */
export function shellGlass(t: Tokens): MaterialSpec {
  return {
    backgroundColor: v(t, "--shell-bg"),
    borderColor: v(t, "--shell-border"),
    borderWidth: 1,
    boxShadow: v(t, "--shell-shadow"),
    blur: blurOf(t, "--shell-filter"),
  };
}

/** `.drawer-surface` (globals.css): the phone's navigation drawer. Its edge is on the right only. */
export function drawerSurface(t: Tokens): MaterialSpec & { borderRightColor: string } {
  return {
    backgroundColor: v(t, "--drawer-bg"),
    borderRightColor: v(t, "--drawer-border"),
    blur: blurOf(t, "--shell-filter"),
  };
}

/**
 * A pane: every `bg-card` surface (globals.css), with `border-line` taking
 * the glass edge. `depth` is the card's Tailwind shadow.
 */
export function panel(t: Tokens, depth: Depth = "soft", bordered = true): MaterialSpec {
  return {
    backgroundColor: rgb(t, "--glass-tint", n(t, "--glass-panel-a")),
    backgroundImage: join(v(t, "--glass-glint"), v(t, "--glass-sheen")),
    borderColor: bordered ? rgb(t, "--glass-edge", n(t, "--glass-edge-a")) : undefined,
    borderWidth: bordered ? 1 : undefined,
    boxShadow: join(
      `inset 0 1px 0 0 rgba(255, 255, 255, ${n(t, "--glass-rim-a")})`,
      `0 0 0 1px ${rgb(t, "--glass-outline", n(t, "--glass-outline-a"))}`,
      drop(t, depth),
    ),
  };
}

/**
 * A `bg-card` surface inside a card or an overlay (globals.css, "Inner"):
 * the inner fill and image in place of the pane's, with the pane's rim,
 * outline, edge and drop kept, as the browser applies the two rules.
 * Daily Capture's sheets of fields, its tab bar and its selected tab.
 */
export function nestedCard(t: Tokens, depth: Depth = "none", bordered = true): MaterialSpec {
  const image = t.vars["--glass-inner-image"];
  return {
    ...panel(t, depth, bordered),
    backgroundColor: rgb(t, "--glass-inner-tint", n(t, "--glass-inner-a")),
    backgroundImage: image && image !== "none" ? image : undefined,
  };
}

/** A pane inside a pane (globals.css) and `.inset-panel` / `.bg-card-2` (globals.css): lighter and flatter. */
export function innerPanel(t: Tokens, bordered = true): MaterialSpec {
  const image = t.vars["--glass-inner-image"];
  return {
    backgroundColor: rgb(t, "--glass-inner-tint", n(t, "--glass-inner-a")),
    backgroundImage: image && image !== "none" ? image : undefined,
    borderColor: bordered ? rgb(t, "--glass-edge", n(t, "--glass-edge-a") * 0.8) : undefined,
    borderWidth: bordered ? 1 : undefined,
  };
}

/**
 * Dialogs, sheets, menus and the palette (globals.css): a pane with the overlay
 * fill. `onScrim` drops its own blur when a blurred scrim is behind it
 * (`.glass-on-scrim`), one backdrop filter per layer.
 */
export function overlay(t: Tokens, onScrim: boolean): MaterialSpec {
  return {
    ...panel(t, "lift"),
    backgroundColor: rgb(t, "--glass-tint", n(t, "--glass-overlay-a")),
    blur: onScrim ? null : blurOf(t, "--glass-overlay-filter"),
  };
}

/** `.glass-sticky` (globals.css): headers that stay put while a page scrolls under them. */
export function stickyGlass(t: Tokens): MaterialSpec {
  return {
    backgroundColor: rgb(t, "--glass-tint", n(t, "--glass-chrome-a")),
    backgroundImage: v(t, "--glass-sheen"),
    blur: blurOf(t, "--glass-chrome-filter"),
  };
}

/** `.field` (globals.css): inputs, selects and time buttons, at rest or focused. */
export function field(t: Tokens, focused = false): MaterialSpec {
  return {
    backgroundColor: rgb(t, "--glass-field", n(t, focused ? "--glass-field-focus-a" : "--glass-field-a")),
    borderColor: focused ? rgb(t, "--accent", 0.6) : rgb(t, "--glass-field-border", n(t, "--glass-field-border-a")),
    borderWidth: 1,
    boxShadow: join(
      `inset 0 1px 2px ${rgb(t, "--glass-outline", 0.08)}`,
      `0 1px 0 rgba(255, 255, 255, ${n(t, "--glass-rim-a") * 0.5})`,
      // The focus ring: `focus:ring-4 focus:ring-accent/10`.
      focused && `0 0 0 4px ${rgb(t, "--accent", 0.1)}`,
    ),
  };
}

/** `.glass-ghost` (globals.css): outline controls' faint frosted fill. */
export function ghost(t: Tokens): MaterialSpec {
  return { backgroundColor: rgb(t, "--glass-inner-tint", n(t, "--glass-inner-a")) };
}

/** `.bg-accent` on something that isn't a button (globals.css): gloss and a lit top edge. */
export function accentFill(t: Tokens): MaterialSpec {
  return {
    backgroundColor: rgb(t, "--accent"),
    backgroundImage: v(t, "--glass-gloss"),
    boxShadow: "inset 0 1px 0 0 rgba(255, 255, 255, 0.36)",
  };
}

/**
 * Clear liquid glass (globals.css): quiet buttons, icon buttons and chips.
 * Buttons on the page have no blur (`.app-stage { --lg-blur: none }`);
 * those in the shell keep it.
 */
export function clearGlass(t: Tokens, opts: { inShell?: boolean; lit?: boolean; bordered?: boolean } = {}): MaterialSpec {
  return {
    backgroundColor: v(t, opts.lit ? "--lg-fill-hover" : "--lg-fill"),
    backgroundImage: v(t, "--lg-sheen"),
    borderColor: opts.bordered ? v(t, "--lg-border") : undefined,
    borderWidth: opts.bordered ? 1 : undefined,
    boxShadow: v(t, "--lg-shadow"),
    blur: opts.inShell ? blurOf(t, "--lg-blur") : null,
  };
}

/**
 * The accent glow under primary buttons (`shadow-accent`). On the web,
 * Tailwind's colour utility of the same name wins, so the glow is the full
 * accent rather than `--accent-glow`. Native copies what the web shows (the
 * product owner's decision of 1 December 2026). If the web ever fixes the
 * clash, change this to `--accent-glow` with it.
 */
export function accentGlow(t: Tokens): string {
  return `0 10px 26px -12px ${rgb(t, "--accent", 1)}`;
}

/** Tinted liquid glass (globals.css): the primary action and selected segments. */
export function tintedGlass(t: Tokens, glow = true): MaterialSpec {
  return {
    backgroundColor: rgb(t, "--accent"),
    backgroundImage: v(t, "--lg-tint-sheen"),
    boxShadow: join(v(t, "--lg-tint-rims"), glow && accentGlow(t)),
  };
}

/** A selected chip (globals.css): an accent wash under clear glass. */
export function selectedChip(t: Tokens, opts: { inShell?: boolean; lit?: boolean } = {}): MaterialSpec {
  return {
    backgroundColor: rgb(t, "--accent", opts.lit ? 0.2 : 0.14),
    backgroundImage: v(t, "--lg-sheen"),
    boxShadow: v(t, "--lg-shadow"),
    blur: opts.inShell ? blurOf(t, "--lg-blur") : null,
  };
}

/** Danger, success and warning fills on buttons (globals.css). */
export function statusFill(t: Tokens, tone: "danger" | "positive" | "warning"): MaterialSpec {
  return {
    backgroundColor: rgb(t, `--${tone}`),
    backgroundImage:
      "linear-gradient(180deg, rgba(255, 255, 255, 0.3) 0%, rgba(255, 255, 255, 0.05) 26%, rgba(255, 255, 255, 0) 36%, rgba(255, 255, 255, 0) 72%, rgba(255, 255, 255, 0.15) 100%)",
    boxShadow:
      "inset 1px 1.5px 0 rgba(255, 255, 255, 0.5), inset -1px -1px 0 rgba(255, 255, 255, 0.18), inset 0 -8px 14px -10px rgba(255, 255, 255, 0.4)",
  };
}

/** A segmented control's groove (`.lg-track`). */
export function segmentedTrack(t: Tokens): MaterialSpec {
  return {
    backgroundColor: v(t, "--lg-track"),
    borderColor: v(t, "--lg-border"),
    borderWidth: 1,
    boxShadow: v(t, "--lg-track-shadow"),
  };
}

/** The current page in the drawer and search (`layout/sidebar.tsx:36`). */
export function navActive(t: Tokens): MaterialSpec {
  return {
    backgroundColor: v(t, "--nav-active"),
    boxShadow: join(`inset 0 0 0 1px ${v(t, "--nav-active-ring")}`, `0 8px 18px -14px ${rgb(t, "--shadow", 0.55)}`),
  };
}

/**
 * The darkening behind sheets and the drawer: `bg-scrim/<alpha>` with its
 * backdrop blur. With reduced transparency the page dims further instead of
 * blurring (globals.css).
 */
export function scrim(t: Tokens, alpha: 0.15 | 0.4 | 0.45 | 0.5, blurPx: number): MaterialSpec {
  const reduced = t.condition.endsWith("Reduced");
  if (reduced) return { backgroundColor: rgb(t, "--scrim", alpha >= 0.4 ? 0.62 : alpha), blur: null };
  return {
    backgroundColor: rgb(t, "--scrim", alpha),
    blur: blurPx > 0 ? { radius: blurPx, saturate: 1 } : null,
  };
}

/** Resolves a CSS expression against the theme, for the rare recipe written inline. */
export function css(t: Tokens, value: string): string {
  const resolved = resolveCssValue(value, t.vars);
  if (resolved === null) throw new Error(`Could not resolve "${value}" for ${t.theme}.`);
  return resolved;
}
