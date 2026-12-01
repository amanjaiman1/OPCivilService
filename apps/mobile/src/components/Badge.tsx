/*
 * The web's Badge (src/components/ui/badge.tsx): a small rounded label in
 * one of eight tones, `px-2.5 py-1`, 11.2px semibold, with an optional
 * icon 6px before the text.
 */
import { type ComponentType } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { LucideProps } from "lucide-react-native";
import { accentText, line, paper, rgb, wash, type Tokens } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { Text } from "./Text";

export type BadgeTone = "default" | "solid" | "outline" | "ghost" | "accent" | "positive" | "warning" | "danger";

function toneStyle(t: Tokens, tone: BadgeTone): { bg: string; fg: string; border: string } {
  switch (tone) {
    case "solid":
      return { bg: rgb(t, "--accent"), fg: rgb(t, "--accent-fg"), border: "transparent" };
    case "outline":
      return { bg: "transparent", fg: paper(t, 0.7), border: line(t) };
    case "ghost":
      return { bg: "transparent", fg: paper(t, 0.5), border: "transparent" };
    case "accent":
      return { bg: rgb(t, "--accent", 0.15), fg: accentText(t), border: rgb(t, "--accent", 0.25) };
    case "positive":
    case "warning":
    case "danger":
      return { bg: rgb(t, `--${tone}`, 0.15), fg: rgb(t, `--${tone}`), border: rgb(t, `--${tone}`, 0.25) };
    default:
      return { bg: wash(t, 0.05), fg: paper(t, 0.75), border: line(t) };
  }
}

export function Badge({
  label,
  tone = "default",
  icon: Icon,
  style,
}: {
  label: string;
  tone?: BadgeTone;
  icon?: ComponentType<LucideProps>;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const s = toneStyle(t, tone);
  return (
    <View style={[styles.badge, { backgroundColor: s.bg, borderColor: s.border }, style]}>
      {Icon ? <Icon size={12} color={s.fg} strokeWidth={2} /> : null}
      <Text variant="badge" color={s.fg} numberOfLines={1} style={styles.text}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  text: { flexShrink: 1 },
});
