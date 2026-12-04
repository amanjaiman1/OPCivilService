import { DEFAULT_THEME_MODE, isThemeMode, surfaceFor, THEME_MODES, type ThemeMode } from "../../theme";
import { DemoActionError, type DemoEngine } from "../demo-runtime";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "Try every theme"
   Each theme's colours are CSS custom properties on `[data-surface]`
   (app/globals.css), with no `:root` qualifier, so they apply to
   whatever element carries the attribute and everything inside it.
   A preview is therefore just attributes for one element: the Phase 02
   component spreads `scope` on its preview card.

   This never calls applyThemeMode or applyTransparency (which change
   the whole document), never touches the account's profile, and never
   writes storage: the theme a student chose stays exactly as it was.
   Leaving the preview drops the attributes with the element.
   ════════════════════════════════════════════════════════════════ */

export interface AppearanceDemoState {
  mode: ThemeMode;
  label: string;
  /** Attributes for the preview element only. */
  scope: { "data-surface": string; "data-theme-mode": ThemeMode; "data-transparency"?: "reduced" };
  reducedTransparency: boolean;
  options: { id: ThemeMode; label: string }[];
  simulated: true;
}

export type AppearanceDemoAction = { type: "preview"; mode: string } | { type: "transparency"; reduced: boolean };

function stateFor(mode: ThemeMode, reducedTransparency: boolean): AppearanceDemoState {
  const meta = THEME_MODES.find((m) => m.id === mode);
  return {
    mode,
    label: meta?.label ?? mode,
    scope: {
      "data-surface": surfaceFor(mode),
      "data-theme-mode": mode,
      ...(reducedTransparency ? { "data-transparency": "reduced" as const } : {}),
    },
    reducedTransparency,
    options: THEME_MODES.map((m) => ({ id: m.id, label: m.label })),
    simulated: true,
  };
}

export const appearanceEngine: DemoEngine<AppearanceDemoState, AppearanceDemoAction> = {
  init: () => stateFor(DEFAULT_THEME_MODE, false),
  reduce(state, action) {
    if (action.type === "preview") {
      // Only the four themes Appearance offers: a retired or unknown value is refused, never shown.
      if (!isThemeMode(action.mode) || !THEME_MODES.some((m) => m.id === action.mode)) throw new DemoActionError("That isn't one of the themes.");
      return stateFor(action.mode, state.reducedTransparency);
    }
    if (action.type === "transparency") return stateFor(state.mode, Boolean(action.reduced));
    throw new DemoActionError("Unknown action.");
  },
};
