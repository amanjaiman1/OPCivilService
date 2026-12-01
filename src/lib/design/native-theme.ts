/* ════════════════════════════════════════════════════════════════
   WHICH THEME THE NATIVE APP PAINTS
   The native app has three themes: Light, Dark and Lavender (the product
   owner's decision of 2026-12-01). An account's saved theme is synced
   from the web, so it can be any of the web's seven, or a value an older
   version saved. This decides what the native app shows for each, and
   never changes what is saved: a web-only theme stays the account's
   theme on the web until the person picks another one on purpose.
   ════════════════════════════════════════════════════════════════ */

import { DEFAULT_THEME_MODE, legacyThemeMode, type ThemeMode } from "../theme";

export type NativeTheme = "light" | "dark" | "lavender";

export const NATIVE_THEME_IDS: readonly NativeTheme[] = ["light", "dark", "lavender"];

export function isNativeTheme(mode: unknown): mode is NativeTheme {
  return mode === "light" || mode === "dark" || mode === "lavender";
}

export interface NativeThemeChoice {
  /** What the native app paints. */
  theme: NativeTheme;
  /** The account's theme as the web reads the same saved value. Never rewritten here. */
  savedMode: ThemeMode;
  /** True when the saved theme exists only on the web, so the native app shows a stand-in. */
  webOnly: boolean;
}

/**
 * The theme to paint for a saved value. Legacy values mean what they mean
 * on the web (Blue Glass is Light, Auto follows the device). A web-only
 * theme is shown as the default, Lavender, and reported as such.
 */
export function nativeThemeFor(saved: unknown, deviceIsDark: boolean): NativeThemeChoice {
  const savedMode = legacyThemeMode(saved, deviceIsDark);
  if (isNativeTheme(savedMode)) return { theme: savedMode, savedMode, webOnly: false };
  const fallback = DEFAULT_THEME_MODE;
  return { theme: isNativeTheme(fallback) ? fallback : "lavender", savedMode, webOnly: true };
}

/** Which of the web's breakpoints a native screen width falls in. */
export type NativeLayout = "phone" | "tablet" | "wide";

export function layoutForWidth(width: number): NativeLayout {
  if (width <= 640) return "phone";
  if (width < 1024) return "tablet";
  return "wide";
}

/**
 * The generated token set to read (lib/design/tokens.generated.ts):
 * the layout, made nearly solid with reduced transparency, or the web's
 * no-blur fallback where the platform cannot blur.
 */
export function tokenCondition(layout: NativeLayout, reduced: boolean, canBlur: boolean) {
  if (reduced) return `${layout}Reduced` as const;
  if (!canBlur) return "phoneNoBlur" as const;
  return layout;
}
