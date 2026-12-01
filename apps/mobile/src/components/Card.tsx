/*
 * The web's Card (src/components/ui/card.tsx: `rounded-2xl border
 * border-line bg-card shadow-soft`) and Panel (ui/panel.tsx: a card with
 * `p-5`, an optional icon tile, eyebrow, title, description and action).
 */
import { type ComponentType, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { LucideProps } from "lucide-react-native";
import { panel, type Depth } from "~/design/materials";
import { accentText, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { Material } from "./Material";
import { Text } from "./Text";

export const CARD_RADIUS = 20;

export function Card({ children, depth = "soft", style }: { children?: ReactNode; depth?: Depth; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <Material spec={panel(t, depth)} radius={CARD_RADIUS} style={[styles.card, style]}>
      {children}
    </Material>
  );
}

export interface PanelProps {
  title?: string;
  eyebrow?: string;
  description?: string;
  icon?: ComponentType<LucideProps>;
  action?: ReactNode;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Panel({ title, eyebrow, description, icon: Icon, action, children, style }: PanelProps) {
  const t = useTheme();
  const hasHeader = Boolean(title || eyebrow || description || Icon || action);
  return (
    <Card style={[styles.panel, style]}>
      {hasHeader ? (
        <View style={styles.header}>
          <View style={styles.heading}>
            {Icon ? (
              <View style={[styles.iconTile, { backgroundColor: rgb(t, "--accent", 0.1) }]}>
                <Icon size={16.8} color={accentText(t)} strokeWidth={2} />
              </View>
            ) : null}
            <View style={styles.headingText}>
              {eyebrow ? (
                <Text variant="eyebrow" style={title ? styles.eyebrowGap : undefined}>
                  {eyebrow}
                </Text>
              ) : null}
              {title ? (
                <Text variant="panelTitle" accessibilityRole="header">
                  {title}
                </Text>
              ) : null}
              {description ? (
                <Text variant="panelDescription" style={styles.description}>
                  {description}
                </Text>
              ) : null}
            </View>
          </View>
          {action ? <View>{action}</View> : null}
        </View>
      ) : null}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { minWidth: 0 },
  panel: { padding: 20 },
  header: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 16 },
  heading: { flexDirection: "row", alignItems: "flex-start", gap: 12, flexShrink: 1, minWidth: 0 },
  headingText: { flexShrink: 1, minWidth: 0 },
  // `rounded-xl`, which the web's Tailwind config sets to 1rem.
  iconTile: { width: 36, height: 36, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  eyebrowGap: { marginBottom: 4 },
  description: { marginTop: 2 },
});
