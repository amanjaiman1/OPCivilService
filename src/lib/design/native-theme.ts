/* ════════════════════════════════════════════════════════════════
   WHICH THEME THE NATIVE APP PAINTS
   The product has three themes: Lavender (the default), Light and Dark,
   the same on the web and in the native app. An account's saved theme is
   synced, so it can also be a value an older version saved: the four
   themes retired on 1 December 2026, Blue Glass or Auto. Each means what
   it means on the web (lib/theme.ts, legacyThemeMode).
   ════════════════════════════════════════════════════════════════ */

import { THEME_MODES, legacyThemeMode, type ThemeMode } from "../theme";

export type NativeTheme = ThemeMode;

export const NATIVE_THEME_IDS: readonly NativeTheme[] = THEME_MODES.map((m) => m.id);

/** The theme to paint for a saved value, exactly as the web reads it. */
export function nativeThemeFor(saved: unknown, deviceIsDark: boolean): NativeTheme {
  return legacyThemeMode(saved, deviceIsDark);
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
