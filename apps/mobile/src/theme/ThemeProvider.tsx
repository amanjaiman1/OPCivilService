/*
 * The theme the native app paints, and the conditions it paints under.
 *
 * Inputs:
 *   - the account's saved theme and its Reduce transparency switch (synced
 *     with the web; until the shared store is wired in, the caller passes them)
 *   - the device: dark appearance (for the legacy "system" value), Reduce
 *     transparency (iOS) and Reduce motion, and the window width
 * Output: the tokens for Light, Dark or Lavender under the matching
 * condition, as the web would compute them on the same screen.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AccessibilityInfo, Platform, useColorScheme, useWindowDimensions } from "react-native";
import { layoutForWidth, nativeThemeFor, tokenCondition, type NativeThemeChoice, type NativeLayout } from "@/lib/design/native-theme";
import { CAN_BLUR } from "~/design/blur";
import { tokensFor, type Tokens } from "~/design/tokens";

export interface ThemeState extends Tokens {
  choice: NativeThemeChoice;
  layout: NativeLayout;
  /** Reduce transparency: the account's switch or the device's setting. */
  reducedTransparency: boolean;
  /** Reduce motion, from the device. Transform animations are skipped; fades stay, as on the web. */
  reducedMotion: boolean;
}

const ThemeContext = createContext<ThemeState | null>(null);

function useDeviceFlag(read: () => Promise<boolean>, event: "reduceTransparencyChanged" | "reduceMotionChanged"): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    read().then((value) => live && setOn(value)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener(event, setOn);
    return () => {
      live = false;
      sub.remove();
    };
  }, [read, event]);
  return on;
}

const readReduceTransparency = () =>
  Platform.OS === "ios" ? AccessibilityInfo.isReduceTransparencyEnabled() : Promise.resolve(false);
const readReduceMotion = () => AccessibilityInfo.isReduceMotionEnabled();

export function ThemeProvider({
  savedTheme,
  reduceTransparency = false,
  children,
}: {
  /** The account's `themeMode`, exactly as stored. */
  savedTheme: unknown;
  /** The account's Reduce transparency switch. */
  reduceTransparency?: boolean;
  children: ReactNode;
}) {
  const scheme = useColorScheme();
  const { width } = useWindowDimensions();
  const deviceTransparency = useDeviceFlag(readReduceTransparency, "reduceTransparencyChanged");
  const reducedMotion = useDeviceFlag(readReduceMotion, "reduceMotionChanged");

  const value = useMemo<ThemeState>(() => {
    const choice = nativeThemeFor(savedTheme, scheme === "dark");
    const layout = layoutForWidth(width);
    const reducedTransparency = reduceTransparency || deviceTransparency;
    const condition = tokenCondition(layout, reducedTransparency, CAN_BLUR);
    return {
      ...tokensFor(choice.theme, condition, layout === "wide"),
      choice,
      layout,
      reducedTransparency,
      reducedMotion,
    };
  }, [savedTheme, scheme, width, reduceTransparency, deviceTransparency, reducedMotion]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeState {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme() needs a <ThemeProvider> above it.");
  return value;
}
