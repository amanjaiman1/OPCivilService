/*
 * The web's design tokens, as the native app reads them.
 *
 * Values come from the generated file (src/lib/design/tokens.generated.ts),
 * which mirrors the web's CSS for each theme and condition. These helpers
 * apply the few colour rules the web's CSS applies on top, so text, accents
 * and washes come out as they do in a browser.
 */
import { DESIGN_TOKENS } from "@/lib/design/tokens.generated";
import { tripletColor } from "@/lib/design/css-values";
import type { NativeTheme } from "@/lib/design/native-theme";

export type TokenCondition = keyof (typeof DESIGN_TOKENS)["themes"]["light"];
export type ThemeVars = Readonly<Record<string, string>>;

/** A CSS module's declarations for one theme, by selector, resolved. */
export type RuleSet = Readonly<Record<string, Readonly<Record<string, string>>>>;

/** The component recipes written in globals.css (the flap board, the ring's disc, the loaders), by component. */
export type Recipes = Readonly<Record<"flap" | "progress" | "loadingDots" | "bootRing", RuleSet>>;
/** CSS modules besides the dock's, resolved for the theme: the feeling sliders. */
export type Modules = Readonly<Record<"feeling", RuleSet>>;

export interface Tokens {
  theme: NativeTheme;
  condition: TokenCondition;
  vars: ThemeVars;
  dock: Readonly<Record<string, string>>;
  /** What bottom-nav.module.css and capture-trigger.module.css paint for this theme. */
  dockRules: { dock: RuleSet; trigger: RuleSet };
  /** What globals.css paints for the components that keep their look there. */
  recipes: Recipes;
  modules: Modules;
  shadows: Readonly<Record<string, string | null>>;
}

export function tokensFor(theme: NativeTheme, condition: TokenCondition, wide: boolean, tablet = wide): Tokens {
  const reduced = condition.endsWith("Reduced");
  const dockCondition = wide ? (reduced ? "wideReduced" : "wide") : reduced ? "narrowReduced" : "narrow";
  return {
    theme,
    condition,
    vars: DESIGN_TOKENS.themes[theme][condition] as ThemeVars,
    dock: DESIGN_TOKENS.dock[theme][wide ? "wide" : "narrow"],
    dockRules: DESIGN_TOKENS.dockRules[theme][dockCondition] as Tokens["dockRules"],
    recipes: DESIGN_TOKENS.recipes[theme][tablet ? "tablet" : "phone"] as Recipes,
    modules: DESIGN_TOKENS.modules[theme][reduced ? "phoneReduced" : "phone"] as Modules,
    shadows: DESIGN_TOKENS.shadows[theme],
  };
}

/** A declaration a CSS module writes for this theme; throws when the CSS has none, so drift fails loudly. */
export function rule(rules: RuleSet, selector: string, prop: string): string {
  const value = rules[selector]?.[prop];
  if (value === undefined) throw new Error(`The web's CSS has no "${prop}" for ${selector}.`);
  return value;
}

/** A variable's raw value; throws if the web doesn't define it, so a typo fails loudly. */
export function v(tokens: Tokens, name: string): string {
  const value = tokens.vars[name];
  if (value === undefined) throw new Error(`The web defines no ${name} for ${tokens.theme} (${tokens.condition}).`);
  return value;
}

/** A number token such as `--glass-panel-a`. */
export function n(tokens: Tokens, name: string): number {
  return parseFloat(v(tokens, name));
}

/** An RGB triplet token with an alpha: `rgb(var(--paper) / 0.6)` in CSS. */
export function rgb(tokens: Tokens, name: string, alpha = 1): string {
  return tripletColor(v(tokens, name), alpha);
}

const QUIET_STEPS = [0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55];
const LIGHT_QUIET_STEPS = [0.6, 0.65];

/**
 * Secondary text, as `text-paper/<alpha>` renders on the web
 * (globals.css, "Quiet text"). Steps below the theme's floor are raised to
 * it; on light themes /60 and /65 are too. Text straight on the page, on no
 * pane, takes the canvas floor (`placement: "canvas"`, not on Dark).
 */
export function paper(tokens: Tokens, alpha = 1, placement: "pane" | "canvas" = "pane"): string {
  const dark = tokens.theme === "dark";
  const quiet = QUIET_STEPS.includes(alpha) || (!dark && LIGHT_QUIET_STEPS.includes(alpha));
  if (!quiet) return rgb(tokens, "--paper", alpha);
  if (placement === "canvas" && !dark) return rgb(tokens, "--paper", n(tokens, "--quiet-canvas"));
  return rgb(tokens, "--paper", n(tokens, "--quiet"));
}

/** Accent-coloured text and icons: the deeper `--accent-ink` (`.text-accent` on the web). */
export function accentText(tokens: Tokens): string {
  return rgb(tokens, "--accent-ink");
}

/** Chart labels (`fill-paper/30`, `/35`) and gridlines (`stroke-paper/[0.06]`). */
export function chartLabel(tokens: Tokens): string {
  return rgb(tokens, "--paper", n(tokens, "--quiet"));
}
export function gridline(tokens: Tokens): string {
  return rgb(tokens, "--paper", n(tokens, "--gridline"));
}

/** Faint paper washes for wells and inputs; Dark takes one more step, as on the web. */
export function wash(tokens: Tokens, alpha: 0.02 | 0.03 | 0.04 | 0.05 | 0.06 | 0.08): string {
  if (tokens.theme === "dark") {
    if (alpha === 0.02 || alpha === 0.03) return rgb(tokens, "--paper", 0.045);
    if (alpha === 0.04) return rgb(tokens, "--paper", 0.06);
  }
  return rgb(tokens, "--paper", alpha);
}

/** Hairline borders (`border-line`), and the faint paper borders Dark strengthens. */
export function line(tokens: Tokens, alpha = 1): string {
  return rgb(tokens, "--line", alpha);
}
export function paperBorder(tokens: Tokens, alpha: 0.06 | 0.08 | 0.1 | 0.12 | 0.25 | 0.3): string {
  if (tokens.theme === "dark" && (alpha === 0.06 || alpha === 0.08)) return rgb(tokens, "--paper", 0.12);
  return rgb(tokens, "--paper", alpha);
}

/** A CSS length token in px (`--quick-actions-height: 80px`). */
export function px(value: string): number {
  // CSS writes a zero length without a unit.
  if (/^-?0*\.?0+$/.test(value.trim())) return 0;
  const m = value.match(/^(-?\d*\.?\d+)px$/);
  if (!m) throw new Error(`Not a px length: "${value}"`);
  return parseFloat(m[1]);
}
