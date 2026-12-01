/*
 * Backdrop blur, from the web's `backdrop-filter: blur(Npx) saturate(s)`.
 *
 * iOS blurs whatever is behind a BlurView. Android 12+ blurs the content of
 * a BlurTargetView (the page, provided by the shell); older Android has no
 * efficient blur, so the theme falls back to the web's own no-blur values
 * (tokens condition `phoneNoBlur`).
 *
 * The px-to-intensity mapping is exact on Android (expo-blur divides the
 * intensity by its reduction factor, 4, to get the radius) and a starting
 * point on iOS, where intensity drives the system blur. Both are calibrated
 * against the web references on devices; see docs/mobile-revised/DESIGN_SPECIFICATION.md
 * and DEVICE_VERIFICATION.md. `saturate()` has no native blur equivalent;
 * the tint layers carry the colour instead, and the difference is recorded
 * in COMPONENT_PARITY.md.
 */
import { createContext, useContext, type ComponentRef, type RefObject } from "react";
import { Platform, type View } from "react-native";
import type { BlurTint } from "expo-blur";
import type { NativeTheme } from "@/lib/design/native-theme";

export type BlurTargetRef = RefObject<ComponentRef<typeof View> | null>;

export const ANDROID_BLUR_REDUCTION = 4;

/** Whether this device can blur at all, without the slow pre-Android-12 path. */
export const CAN_BLUR =
  Platform.OS === "ios" || Platform.OS === "web" || (Platform.OS === "android" && Number(Platform.Version) >= 31);

/** expo-blur's intensity (1–100) for a CSS blur radius in px. */
export function blurIntensity(radiusPx: number): number {
  return Math.max(1, Math.min(100, Math.round(radiusPx * ANDROID_BLUR_REDUCTION)));
}

/** The least-tinted system material, so the web's own tint layer decides the colour. */
export function blurTint(theme: NativeTheme): BlurTint {
  return theme === "dark" ? "systemUltraThinMaterialDark" : "systemUltraThinMaterialLight";
}

/** The view an Android BlurView blurs: the page under the shell. */
export const BlurTargetContext = createContext<BlurTargetRef | null>(null);

export function useBlurTarget(): BlurTargetRef | null {
  return useContext(BlurTargetContext);
}
