/*
 * The web's two faces, bundled with the app (no network font loading):
 * Poppins for all text, Comfortaa for the wordmark. Each face is
 * registered under its own name ("Poppins-600"), so the weight is chosen by
 * name and never left to the platform's font matching, which differs
 * between iOS and Android for static font files.
 *
 * Weights: the web loads Poppins 300–700 and Comfortaa 400–700
 * (src/app/layout.tsx); the app uses Poppins 400, 500, 600 and 700 and
 * Comfortaa 600 and 700 (DESIGN_SPECIFICATION.md §4.2). The web asks for
 * weight 650 in one place (feeling sliders), which a browser draws with 700.
 *
 * Italic: the web has no italic Poppins loaded, so a browser slants the
 * upright face. iOS will not slant a custom font, so the app bundles
 * Poppins Italic 400 for the few italic lines (the quote on Home). It is the
 * designed italic rather than a slanted upright: recorded as a deviation.
 */
import {
  Poppins_400Regular,
  Poppins_400Regular_Italic,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from "@expo-google-fonts/poppins";
import { Comfortaa_600SemiBold, Comfortaa_700Bold } from "@expo-google-fonts/comfortaa";

export type Weight = 400 | 500 | 600 | 650 | 700;
export type Face = "text" | "brand";

export const FONT_ASSETS = {
  "Poppins-400": Poppins_400Regular,
  "Poppins-400-italic": Poppins_400Regular_Italic,
  "Poppins-500": Poppins_500Medium,
  "Poppins-600": Poppins_600SemiBold,
  "Poppins-700": Poppins_700Bold,
  "Comfortaa-600": Comfortaa_600SemiBold,
  "Comfortaa-700": Comfortaa_700Bold,
} as const;

export function fontFamily(face: Face, weight: Weight, italic = false): keyof typeof FONT_ASSETS {
  if (face === "brand") return weight >= 650 ? "Comfortaa-700" : "Comfortaa-600";
  if (italic) return "Poppins-400-italic";
  if (weight >= 650) return "Poppins-700";
  return `Poppins-${weight}` as keyof typeof FONT_ASSETS;
}

/**
 * The letter spacing text inherits from the page. The web sets
 * `body { letter-spacing: -0.015em }`, and CSS turns an em length into
 * pixels where it is declared, at the body's 16px, before it is inherited:
 * text that sets no spacing of its own is spaced -0.24px at any size.
 */
export const INHERITED_TRACKING_PX = -0.24;

/** Letter spacing in the web's em, as React Native's points for a size; "inherit" is the page's. */
export function tracking(em: number | "inherit", size: number): number {
  if (em === "inherit") return INHERITED_TRACKING_PX;
  return Math.round(em * size * 1000) / 1000;
}

/** The web's text roles (DESIGN_SPECIFICATION.md §4.7), in px. `tracking` is in em of the role's size, or "inherit" where the web sets none. */
export const TEXT_ROLES = {
  pageTitle: { size: 26.4, weight: 600, leading: 1.15, tracking: -0.03 },
  pageTitleWide: { size: 31.2, weight: 600, leading: 1.15, tracking: -0.03 },
  pageLine: { size: 14.4, weight: 400, leading: 1.625, tracking: "inherit", alpha: 0.65 },
  panelTitle: { size: 16, weight: 600, leading: 1.375, tracking: -0.02 },
  panelDescription: { size: 12.48, weight: 400, leading: 1.625, tracking: "inherit", alpha: 0.6 },
  cardTitle: { size: 15.2, weight: 600, leading: 1.5, tracking: -0.02 },
  sectionHeading: { size: 16.8, weight: 600, leading: 1.5, tracking: -0.02 },
  eyebrow: { size: 12.48, weight: 500, leading: 1.35, tracking: -0.005, alpha: 0.75 },
  dialogTitle: { size: 17.28, weight: 600, leading: 1.5, tracking: -0.02 },
  dialogDescription: { size: 13.44, weight: 400, leading: 1.5, tracking: "inherit", alpha: 0.6 },
  fieldLabel: { size: 12.48, weight: 600, leading: 1.5, tracking: -0.02, alpha: 0.6 },
  fieldHint: { size: 11.52, weight: 400, leading: 1.625, tracking: "inherit", alpha: 0.55 },
  fieldText: { size: 14, weight: 400, leading: 1.428, tracking: "inherit" },
  metricValue: { size: 29.6, weight: 600, leading: 1, tracking: -0.035 },
  metricUnit: { size: 15.2, weight: 500, leading: 1.5, tracking: -0.01, alpha: 0.6 },
  badge: { size: 11.2, weight: 600, leading: 1.5, tracking: -0.02 },
  buttonSm: { size: 12, weight: 600, leading: 1.333, tracking: -0.02 },
  buttonMd: { size: 14, weight: 600, leading: 1.428, tracking: -0.02 },
  buttonLg: { size: 15.2, weight: 600, leading: 1.5, tracking: -0.02 },
  navItem: { size: 13.44, weight: 500, leading: 1.5, tracking: "inherit" },
  navGroup: { size: 11.52, weight: 500, leading: 1.5, tracking: "inherit", alpha: 0.55 },
  toastTitle: { size: 13.76, weight: 600, leading: 1.375, tracking: "inherit" },
  toastBody: { size: 12.48, weight: 400, leading: 1.625, tracking: "inherit", alpha: 0.65 },
  chip: { size: 12, weight: 600, leading: 1.333, tracking: "inherit" },
  body: { size: 14, weight: 400, leading: 1.428, tracking: "inherit" },
  small: { size: 12, weight: 400, leading: 1.333, tracking: "inherit" },
} as const satisfies Record<string, { size: number; weight: Weight; leading: number; tracking: number | "inherit"; alpha?: number }>;

export type TextRole = keyof typeof TEXT_ROLES;
