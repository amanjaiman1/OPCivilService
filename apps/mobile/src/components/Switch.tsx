/*
 * The web's pill switch (src/components/ui/switch.tsx): 44 × 24 with an
 * 18px knob. As a browser paints it under globals.css:
 *   - off: clear liquid glass with its edge (`border-line rounded-full` on a
 *     button takes the clear-glass rule), the knob in `paper/60` 2px in;
 *   - on: the accent fill with its gloss and lit top edge (`.bg-accent`) and
 *     an accent edge, the knob in `accent-fg` 23px in.
 * The knob slides over 200ms on Tailwind's default curve; the colours
 * change at once, as `transition-colors` leaves the gloss and rims to jump.
 * With reduced motion the knob jumps too. Disabled, it's at 40%.
 *
 * Off, the web also blurs what's behind it when it sits in a sheet or a
 * panel. There, what's behind it is the overlay's own near-opaque glass, so
 * the blur shows nothing; the app leaves it out rather than draw a blur
 * view for every switch in a list (see the parity register).
 */
import { useEffect } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { accentFill, clearGlass } from "~/design/materials";
import { rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { Material } from "./Material";

const TRAVEL = 21; // from `left-0.5` to `left-[1.4375rem]`
const EASE = Easing.bezier(0.4, 0, 0.2, 1);

export function Switch({
  checked,
  onChange,
  label,
  hint,
  disabled = false,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  /** Its name for screen readers (`aria-label`). */
  label: string;
  /** The line that explains it (`aria-describedby`), read after the name. */
  hint?: string;
  disabled?: boolean;
}) {
  const t = useTheme();
  const at = useSharedValue(checked ? 1 : 0);
  useEffect(() => {
    at.set(t.reducedMotion ? (checked ? 1 : 0) : withTiming(checked ? 1 : 0, { duration: 200, easing: EASE }));
  }, [checked, t.reducedMotion, at]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * TRAVEL }] }));
  const spec = checked
    ? { ...accentFill(t), borderWidth: 1, borderColor: rgb(t, "--accent") }
    : clearGlass(t, { bordered: true });

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      hitSlop={10}
      style={[styles.hit, disabled && styles.disabled]}
    >
      <Material spec={spec} radius={999} style={styles.track}>
        <Animated.View style={[styles.knob, { backgroundColor: checked ? rgb(t, "--accent-fg") : rgb(t, "--paper", 0.6) }, slide]} />
      </Material>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { flexShrink: 0 },
  disabled: { opacity: 0.4 },
  track: { width: 44, height: 24 },
  knob: { position: "absolute", top: 2, left: 2, width: 18, height: 18, borderRadius: 9 },
});
