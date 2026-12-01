/*
 * Development only: every native design primitive in the current theme,
 * for comparing against the web on a simulator or device. Not part of the
 * product; production builds never route here (app/index.tsx).
 */
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Bell, CalendarClock, Compass, Menu, Plus, Search, Target, Trash2 } from "lucide-react-native";
import { THEME_MODES } from "@/lib/theme";
import { Backdrop } from "~/components/Backdrop";
import { Button, IconButton } from "~/components/Button";
import { Card, Panel } from "~/components/Card";
import { Material } from "~/components/Material";
import { Progress } from "~/components/Progress";
import { Segmented } from "~/components/Segmented";
import { Text } from "~/components/Text";
import { accentFill, clearGlass, field, innerPanel, navActive, selectedChip, shellGlass } from "~/design/materials";
import { accentText, paper, rgb } from "~/design/tokens";
import { TEXT_ROLES, type TextRole } from "~/design/typography";
import { useAppearance } from "~/theme/AppearanceProvider";
import { useTheme } from "~/theme/ThemeProvider";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="eyebrow" onCanvas>
        {title}
      </Text>
      {children}
    </View>
  );
}

const PERIODS = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
] as const;

export default function DesignPreview() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { themeMode, setThemeMode, reduceTransparency, setReduceTransparency } = useAppearance();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["value"]>("month");

  return (
    <View style={styles.fill}>
      <Backdrop />
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40 }]}>
        <Material spec={shellGlass(t)} radius={20} style={styles.topbar}>
          <IconButton label="Open menu" icon={Menu} inShell />
          <View style={styles.flex} />
          <IconButton label="Search" icon={Search} inShell />
          <IconButton label="Tour" icon={Compass} inShell />
          <IconButton label="Notifications" icon={Bell} inShell />
        </Material>

        <Section title="Theme">
          <View style={styles.wrap}>
            {THEME_MODES.map((m) => (
              <Button
                key={m.id}
                label={m.label}
                size="sm"
                variant={themeMode === m.id ? "primary" : "outline"}
                onPress={() => setThemeMode(m.id)}
              />
            ))}
          </View>
          <Button
            label={reduceTransparency ? "Reduce transparency: on" : "Reduce transparency: off"}
            size="sm"
            variant="subtle"
            onPress={() => setReduceTransparency(!reduceTransparency)}
          />
          <Text variant="small" onCanvas alpha={0.6}>
            Painting {t.theme} ({t.condition}).
          </Text>
        </Section>

        <Section title="Type">
          <Card style={styles.cardBody}>
            {(Object.keys(TEXT_ROLES) as TextRole[]).map((role) => (
              <Text key={role} variant={role} numberOfLines={1}>
                {role}: Good morning, Meera. 173 days
              </Text>
            ))}
            <Text face="brand" weight={700} size={16.8} trackingEm={-0.03}>
              DoOrDie
            </Text>
            <Text italic alpha={0.6}>“Discipline is choosing between what you want now and what you want most.”</Text>
            <Text tabular weight={600} size={29.6} trackingEm={-0.035}>
              679 h · 3.9 / 5 · 110
            </Text>
          </Card>
        </Section>

        <Section title="Buttons">
          <View style={styles.wrap}>
            <Button label="Log today's study" icon={Plus} />
            <Button label="Journal" variant="outline" />
            <Button label="Subtle" variant="subtle" />
            <Button label="Delete" variant="danger" icon={Trash2} />
            <Button label="Solid" variant="solid" />
          </View>
          <View style={styles.wrap}>
            <Button label="Small" size="sm" />
            <Button label="Medium" size="md" variant="ghost" />
            <Button label="Large" size="lg" />
            <Button label="Disabled" disabled />
          </View>
          <View style={styles.wrap}>
            <IconButton label="Small" icon={Trash2} size="sm" iconSize={16} />
            <IconButton label="Medium" icon={Search} />
            <IconButton label="Large" icon={Bell} size="lg" />
            <IconButton label="Active" icon={Target} active />
          </View>
        </Section>

        <Section title="Materials">
          <Panel title="Goals" eyebrow="Short Term Goals" description="A panel: the card with its icon tile and header." icon={Target}>
            <Material spec={innerPanel(t)} radius={16} style={styles.inner}>
              <Text variant="small">An inner panel, inside a card.</Text>
            </Material>
          </Panel>
          <Material spec={field(t)} radius={12} style={styles.field}>
            <Text variant="fieldText" alpha={0.35}>
              A field at rest
            </Text>
          </Material>
          <Material spec={field(t, true)} radius={12} style={styles.field}>
            <Text variant="fieldText">A focused field</Text>
          </Material>
          <Segmented label="Period" value={period} onChange={setPeriod} options={PERIODS} />
          <View style={styles.bars}>
            <Progress value={44} label="Study target" />
            <Progress value={80} tone="positive" label="Positive" marker={{ at: 60, label: "Even pace" }} />
            <Progress value={30} tone="warning" label="Warning" />
            <Progress value={1} tone="danger" label="A sliver" />
            <Progress value={60} tone="neutral" label="Neutral" />
          </View>
          <View style={styles.wrap}>
            <Material spec={clearGlass(t, { bordered: true })} radius={999} style={styles.chip}>
              <Text variant="chip">Clear chip</Text>
            </Material>
            <Material spec={selectedChip(t)} radius={999} style={styles.chip}>
              <Text variant="chip" color={accentText(t)}>
                Selected chip
              </Text>
            </Material>
            <Material spec={accentFill(t)} radius={12} style={styles.chip}>
              <Text variant="chip" tone="accentFg">
                Accent fill
              </Text>
            </Material>
          </View>
          <Material spec={navActive(t)} radius={12} style={styles.navRow}>
            <CalendarClock size={16.8} color={accentText(t)} strokeWidth={2.1} />
            <Text variant="navItem" weight={600} color={t.vars["--nav-active-fg"]}>
              Short Term Goals
            </Text>
          </Material>
        </Section>

        <Section title="Colour">
          <View style={styles.wrap}>
            {["--accent", "--accent-2", "--positive", "--warning", "--danger", "--info", "--bloom-1", "--bloom-2", "--bloom-3", "--bloom-4", "--bloom-5", "--bloom-6"].map((name) => (
              <View key={name} style={styles.swatchWrap}>
                <View style={[styles.swatch, { backgroundColor: rgb(t, name), borderColor: paper(t, 0.1) }]} />
                <Text variant="small" alpha={0.6} onCanvas>
                  {name.slice(2)}
                </Text>
              </View>
            ))}
          </View>
        </Section>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  page: { paddingHorizontal: 16, gap: 24 },
  topbar: { height: 56, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8 },
  section: { gap: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center" },
  cardBody: { padding: 20, gap: 8 },
  inner: { padding: 14 },
  field: { minHeight: 44, paddingHorizontal: 14, paddingVertical: 10, justifyContent: "center" },
  bars: { gap: 14 },
  chip: { paddingHorizontal: 12, height: 32, justifyContent: "center" },
  navRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 8.8 },
  swatchWrap: { alignItems: "center", gap: 4, width: 64 },
  swatch: { width: 40, height: 40, borderRadius: 12, borderWidth: 1 },
});
