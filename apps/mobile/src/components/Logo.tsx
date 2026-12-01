/*
 * The DoOrDie mark (src/components/layout/logo.tsx): a ring for the cycle
 * of days and one bright node for today, on a 32-unit grid, in the theme's
 * paper and accent. Decorative: the control around it carries the name.
 */
import { View } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import { rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

export function Logo({ size = 28 }: { size?: number }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <Circle cx={16} cy={16} r={12.5} stroke={rgb(t, "--paper", 0.3)} strokeWidth={1.5} />
        <Circle cx={16} cy={16} r={7} stroke={rgb(t, "--paper", 0.15)} strokeWidth={1.5} />
        <Line x1={16} y1={3.5} x2={16} y2={9} stroke={rgb(t, "--accent", 0.5)} strokeWidth={1.5} strokeLinecap="round" />
        <Circle cx={16} cy={3.5} r={2.4} fill={rgb(t, "--accent")} />
      </Svg>
    </View>
  );
}
