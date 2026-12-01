/*
 * The web's Card (src/components/ui/card.tsx: `rounded-2xl border
 * border-line bg-card shadow-soft`), Panel (ui/panel.tsx: a card with
 * `p-5`, an optional icon tile, eyebrow, title, description and action),
 * PanelLink (the quiet "Full view ›" in a panel's header) and MetricCard
 * (a headline number).
 */
import { type ComponentType, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { ChevronRight, type LucideProps } from "lucide-react-native";
import { panel, type Depth } from "~/design/materials";
import { accentText, paper, rgb, v } from "~/design/tokens";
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
  // As on the web: a header only with a title, an eyebrow or an action.
  const hasHeader = Boolean(title || eyebrow || action);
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
          {action ? <View style={styles.action}>{action}</View> : null}
        </View>
      ) : null}
      {children}
    </Card>
  );
}

/** The quiet "Full view ›" link in a panel's header: `px-2 py-1 text-[0.75rem] font-medium text-paper/65`. */
export function PanelLink({ label, onPress }: { label: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onPress} hitSlop={8}>
      {({ pressed }) => (
        <View style={[styles.panelLink, pressed && { backgroundColor: v(t, "--nav-hover") }]}>
          <Text size={12} weight={500} leading={1.5} color={pressed ? paper(t) : paper(t, 0.65)}>
            {label}
          </Text>
          <ChevronRight size={14} color={pressed ? paper(t) : paper(t, 0.65)} strokeWidth={2} />
        </View>
      )}
    </Pressable>
  );
}

export type DeltaTone = "up" | "down" | "neutral";

export interface MetricCardProps {
  label: string;
  value: string | number;
  unit?: string;
  hint?: string;
  icon?: ComponentType<LucideProps>;
  /** A sparkline or similar. On a phone the figure gets the width, so it shows from 640px, as on the web. */
  chart?: ReactNode;
  delta?: { text: string; tone: DeltaTone; label?: string };
  /** The whole card opens a page. */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function MetricCard({ label, value, unit, hint, icon: Icon, chart, delta, onPress, style }: MetricCardProps) {
  const t = useTheme();
  const deltaColour = delta?.tone === "up" ? rgb(t, "--positive") : delta?.tone === "down" ? rgb(t, "--danger") : paper(t, 0.6);
  const body = (
    <>
      <View style={styles.metricTop}>
        <View style={styles.eyebrowRow}>
          {Icon ? <Icon size={14} color={accentText(t)} strokeWidth={2} /> : null}
          <Text variant="eyebrow" numberOfLines={1} style={styles.shrink}>
            {label}
          </Text>
        </View>
        {chart && t.layout !== "phone" ? <View style={styles.chart}>{chart}</View> : null}
      </View>
      <View style={styles.metricBottom}>
        <View style={styles.valueRow}>
          <Text variant="metricValue" tabular>
            {value}
          </Text>
          {/* `leading-none` on the figure carries to its unit. */}
          {unit ? (
            <Text variant="metricUnit" leading={1}>
              {unit}
            </Text>
          ) : null}
        </View>
        <View style={styles.hintRow}>
          {hint ? (
            <Text size={12} leading={1.5} alpha={0.6} numberOfLines={1} style={styles.shrink}>
              {hint}
            </Text>
          ) : (
            <View />
          )}
          {delta ? (
            <Text
              size={12}
              leading={1.5}
              weight={600}
              tabular
              color={deltaColour}
              accessibilityLabel={delta.label ? `${delta.text} ${delta.label}` : delta.text}
            >
              {delta.text}
            </Text>
          ) : null}
        </View>
      </View>
    </>
  );
  return (
    <Card style={[styles.metric, style]}>
      {onPress ? (
        <Pressable accessibilityRole="link" onPress={onPress} style={styles.fill}>
          {body}
        </Pressable>
      ) : (
        body
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { minWidth: 0 },
  panel: { padding: 20 },
  header: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 16 },
  heading: { flexDirection: "row", alignItems: "flex-start", gap: 12, flexShrink: 1, minWidth: 0 },
  headingText: { flexShrink: 1, minWidth: 0 },
  action: { flexShrink: 0 },
  // `rounded-xl`, which the web's Tailwind config sets to 1rem.
  iconTile: { width: 36, height: 36, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  eyebrowGap: { marginBottom: 4 },
  description: { marginTop: 2 },
  panelLink: { flexDirection: "row", alignItems: "center", gap: 2, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  metric: { padding: 20 },
  fill: { flex: 1 },
  metricTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  chart: { marginRight: -4, marginTop: -4, flexShrink: 0 },
  metricBottom: { marginTop: "auto", paddingTop: 16 },
  valueRow: { flexDirection: "row", alignItems: "baseline", gap: 4 },
  hintRow: { marginTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
});
