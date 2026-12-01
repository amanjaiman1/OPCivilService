/*
 * The room the quick actions dock takes at the bottom of the screen
 * (`--bottom-nav-h` on the web): its height plus its distance from the
 * bottom edge, which is at least the home indicator's inset. Pages and
 * toasts keep clear of it. Kept apart from the dock itself, so they don't
 * load its drawing code.
 */
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { rule } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

/** The first px length in a CSS value: "80px", "max(8px, env(safe-area-inset-bottom))". */
export function firstPx(value: string): number {
  const m = value.match(/(-?\d*\.?\d+)px/);
  if (!m) throw new Error(`No px length in "${value}"`);
  return parseFloat(m[1]);
}

export function useDockSpace(): number {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const r = t.dockRules.dock;
  return firstPx(rule(r, ".wrap", "height")) + Math.max(firstPx(rule(r, ".wrap", "bottom")), insets.bottom);
}
