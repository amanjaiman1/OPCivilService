/*
 * Home (src/app/(product)/(app)/dashboard/page.tsx) on a phone: the panels
 * in the web's phone reading order, 16px apart, with the boot ring while
 * the account's records are read. A new cloud account also gets the card
 * that asks for its first study session, from the notification rules.
 *
 * Not here yet: the tablet grid (from 768px the web arranges the same
 * panels in twelve columns).
 */
import { Pressable, StyleSheet, View } from "react-native";
import { Plus } from "lucide-react-native";
import { activePlans } from "@/lib/roadmap";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { Loading } from "~/components/BootRing";
import { Material } from "~/components/Material";
import { Text } from "~/components/Text";
import { tintedGlass } from "~/design/materials";
import { rgb, v } from "~/design/tokens";
import { useNotifications } from "~/notifications/NotificationsProvider";
import { useShell } from "~/shell/ShellContext";
import { useTheme } from "~/theme/ThemeProvider";
import {
  ActivityPanel,
  CoachNudge,
  FocusPanel,
  GoalsPanel,
  HabitsPanel,
  MetricGrid,
  MockPanel,
  RevisionPanel,
  RoadmapWeekCard,
  TodayPanel,
  TrendPanel,
  WelcomePanel,
} from "./panels";

/**
 * Until a new cloud account's first study session: the rules' own notice
 * ("first-study-entry") with Capture's button. The web's card loses `bg-card`
 * to the accent wash when its classes merge, so it is a tinted pane, not
 * glass, with the soft drop; the button is tinted glass without a glow.
 */
function FirstStudyEntry() {
  const t = useTheme();
  const { mode, openCapture } = useShell();
  const { inbox, ready, evaluated } = useNotifications();
  const note = inbox.items.find((item) => item.ruleId === "first-study-entry");
  if (mode !== "cloud" || !ready || !evaluated || !note || !openCapture) return null;
  const fg = rgb(t, "--accent-fg");
  return (
    <View style={[styles.first, { borderColor: rgb(t, "--accent", 0.25), backgroundColor: rgb(t, "--accent", 0.06), boxShadow: v(t, "--glass-drop") }]}>
      <View style={styles.firstText}>
        <Text size={14} weight={600} leading={20 / 14} accessibilityRole="header">
          {note.title}
        </Text>
        <Text size={12} leading={16 / 12} alpha={0.7} style={styles.mt4}>
          {note.body}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={note.cta} accessibilityHint="Opens Daily Capture" onPress={() => openCapture({})}>
        <Material spec={tintedGlass(t, false)} radius={12} style={styles.firstButton}>
          <Plus size={16} color={fg} strokeWidth={2} />
          <Text size={14} weight={600} leading={20 / 14} color={fg}>
            {note.cta}
          </Text>
        </Material>
      </Pressable>
    </View>
  );
}

export function HomeScreen() {
  const hydrated = useHasHydrated();
  const hasPlans = useChronicle((s) => activePlans(s.plans).length > 0);
  if (!hydrated) return <Loading />;
  return (
    <View style={styles.grid}>
      <WelcomePanel />
      <MetricGrid />
      <FirstStudyEntry />
      <TodayPanel />
      <RevisionPanel />
      <ActivityPanel />
      <TrendPanel />
      <FocusPanel />
      <MockPanel />
      <GoalsPanel />
      {hasPlans ? <RoadmapWeekCard /> : null}
      <HabitsPanel />
      <CoachNudge />
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 16 },
  mt4: { marginTop: 4 },
  first: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, borderWidth: 1, borderRadius: 20, padding: 16 },
  firstText: { flexShrink: 1, minWidth: 0 },
  firstButton: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 },
});
