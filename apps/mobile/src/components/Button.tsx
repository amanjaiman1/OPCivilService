/*
 * The web's Button and IconButton (src/components/ui/button.tsx), in liquid
 * glass: primary is tinted with the accent, the rest are clear glass. Sizes,
 * press scale (0.97) and the disabled fade (0.4) are the web's.
 */
import { type ComponentType, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from "react-native-reanimated";
import type { LucideProps } from "lucide-react-native";
import { MOTION } from "@/lib/design/motion";
import { clearGlass, tintedGlass, type MaterialSpec } from "~/design/materials";
import { paper, rgb, v } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { Material } from "./Material";
import { Text } from "./Text";

type Variant = "primary" | "solid" | "ghost" | "outline" | "subtle" | "danger";
type Size = "sm" | "md" | "lg";

const SIZES: Record<Size, { height: number; paddingX: number; role: "buttonSm" | "buttonMd" | "buttonLg"; icon: number }> = {
  sm: { height: 36, paddingX: 14, role: "buttonSm", icon: 14 },
  md: { height: 40, paddingX: 16, role: "buttonMd", icon: 16 },
  lg: { height: 48, paddingX: 24, role: "buttonLg", icon: 16 },
};

const control = MOTION.feedback.control;
const easing = Easing.bezier(...(control.ease as [number, number, number, number]));

function usePressScale(to: number) {
  const scale = useSharedValue(1);
  const { reducedMotion } = useTheme();
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return {
    style,
    onPressIn: () => {
      if (!reducedMotion) scale.set(withTiming(to, { duration: control.duration, easing }));
    },
    onPressOut: () => {
      scale.set(withTiming(1, { duration: control.duration, easing }));
    },
  };
}

export interface ButtonProps extends Omit<PressableProps, "children" | "style"> {
  label: string;
  variant?: Variant;
  size?: Size;
  icon?: ComponentType<LucideProps>;
  iconAfter?: ComponentType<LucideProps>;
  /** Inside the top bar or a sheet header, where clear glass keeps its blur. */
  inShell?: boolean;
  /** A height other than the size's, where the web sets one (`min-h-11` on Capture's buttons). */
  height?: number;
  /** The trailing icon's colour, where the web dims it (`text-paper/60`). */
  iconAfterColor?: string;
  /** The space between the icon and the label, where the web sets another than 8px (`gap-1.5`). */
  gap?: number;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  variant = "primary",
  size = "md",
  icon: Icon,
  iconAfter: IconAfter,
  inShell = false,
  height,
  iconAfterColor,
  gap,
  disabled,
  style,
  ...rest
}: ButtonProps) {
  const t = useTheme();
  const press = usePressScale(0.97);
  const dims = { ...SIZES[size], ...(height ? { height } : null) };

  let spec: MaterialSpec;
  let color: string;
  if (variant === "primary") {
    spec = tintedGlass(t);
    color = rgb(t, "--accent-fg");
  } else if (variant === "solid") {
    spec = { backgroundColor: rgb(t, "--paper") };
    color = rgb(t, "--ink");
  } else if (variant === "danger") {
    spec = { ...clearGlass(t, { inShell }), borderColor: rgb(t, "--danger", 0.3), borderWidth: 1 };
    color = rgb(t, "--danger");
  } else {
    spec = clearGlass(t, { inShell, bordered: variant !== "subtle" });
    color = variant === "subtle" ? paper(t, 0.7) : rgb(t, "--paper");
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[disabled && styles.disabled, style]}
      {...rest}
    >
      <Animated.View style={press.style}>
        <Material spec={spec} radius={dims.height / 2} style={[styles.row, { height: dims.height, paddingHorizontal: dims.paddingX }, gap !== undefined && { gap }]}>
          {Icon ? <Icon size={dims.icon} color={color} strokeWidth={2} /> : null}
          <Text variant={dims.role} color={color} numberOfLines={1}>
            {label}
          </Text>
          {IconAfter ? <IconAfter size={dims.icon} color={iconAfterColor ?? color} strokeWidth={2} /> : null}
        </Material>
      </Animated.View>
    </Pressable>
  );
}

export interface IconButtonProps extends Omit<PressableProps, "children" | "style"> {
  /** Always named: the icon alone says nothing to a screen reader. */
  label: string;
  icon: ComponentType<LucideProps>;
  size?: "xs" | "sm" | "md" | "lg";
  /** The `lg-on` state: lit glass and the active colour. */
  active?: boolean;
  inShell?: boolean;
  iconSize?: number;
  /** The icon's colour, where the web writes another than `text-paper/65` (or, lit, than the active colour). */
  color?: string;
  style?: StyleProp<ViewStyle>;
  /** Drawn over the button and placed by the caller: a count, a dot. */
  badge?: ReactNode;
}

const ICON_BUTTON_SIZE = { xs: 28, sm: 32, md: 40, lg: 44 } as const;

export function IconButton({ label, icon: Icon, size = "md", active = false, inShell = false, iconSize = 20, color: tint, style, badge, ...rest }: IconButtonProps) {
  const t = useTheme();
  const press = usePressScale(0.97);
  const d = ICON_BUTTON_SIZE[size];
  const color = tint ?? (active ? v(t, "--nav-active-fg") : paper(t, 0.65));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      hitSlop={d < 44 ? (44 - d) / 2 : 0}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={style}
      {...rest}
    >
      <Animated.View style={press.style}>
        <Material spec={clearGlass(t, { inShell, lit: active })} radius={d / 2} style={[styles.center, { width: d, height: d }]}>
          <Icon size={iconSize} color={color} strokeWidth={2} />
        </Material>
        {badge ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {badge}
          </View>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  center: { alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
});
