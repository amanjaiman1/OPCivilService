/*
 * A person's initials on the accent (src/components/ui/avatar.tsx): the
 * account in the top bar and the drawer. Decorative; the control around it
 * carries the name for screen readers.
 */
import { StyleSheet } from "react-native";
import { initialsOf } from "@/lib/initials";
import { accentFill } from "~/design/materials";
import { n, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { Material } from "./Material";
import { Text } from "./Text";

const SIZES = {
  xs: { box: 24, text: 8.96 },
  sm: { box: 32, text: 10.56 },
  md: { box: 36, text: 11.52 },
  lg: { box: 44, text: 14 },
} as const;

export function Avatar({ name, size = "md" }: { name: string; size?: keyof typeof SIZES }) {
  const t = useTheme();
  const s = SIZES[size];
  const fill = accentFill(t);
  // `.bg-accent`'s gloss and lit edge, plus the avatar's own shadow.
  const boxShadow = `${fill.boxShadow}, inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 6px 16px -8px ${rgb(t, "--accent", n(t, "--accent-glow"))}`;
  return (
    <Material
      spec={{ ...fill, boxShadow }}
      radius={s.box / 2}
      style={[styles.avatar, { width: s.box, height: s.box }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text size={s.text} weight={600} leading={1} trackingEm={0} tone="accentFg">
        {initialsOf(name)}
      </Text>
    </Material>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: "center", justifyContent: "center" },
});
