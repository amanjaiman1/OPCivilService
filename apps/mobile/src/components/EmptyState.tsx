/*
 * The web's EmptyState (src/components/ui/misc.tsx): a dashed, faint box
 * with an icon tile, a title, a line and an action, centred.
 */
import { type ComponentType, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { LucideProps } from "lucide-react-native";
import { accentText, paperBorder, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { Text } from "./Text";

export function EmptyState({ icon: Icon, title, description, action }: { icon?: ComponentType<LucideProps>; title: string; description?: string; action?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={[styles.box, { borderColor: paperBorder(t, 0.12), backgroundColor: rgb(t, "--paper", 0.015) }]}>
      {Icon ? (
        <View style={[styles.tile, { backgroundColor: rgb(t, "--accent", 0.1), boxShadow: `0 0 0 1px ${rgb(t, "--accent", 0.15)}` }]}>
          <Icon size={20} color={accentText(t)} strokeWidth={2} />
        </View>
      ) : null}
      <Text size={15.2} weight={600} leading={1.5} trackingEm={-0.01} style={styles.centre}>
        {title}
      </Text>
      {description ? (
        <Text size={12.8} leading={1.625} alpha={0.6} style={[styles.centre, styles.description]}>
          {description}
        </Text>
      ) : null}
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderStyle: "dashed", borderRadius: 20, paddingHorizontal: 24, paddingVertical: 56 },
  tile: { width: 48, height: 48, borderRadius: 20, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  centre: { textAlign: "center" },
  description: { marginTop: 6, maxWidth: 384 },
  action: { marginTop: 20 },
});
