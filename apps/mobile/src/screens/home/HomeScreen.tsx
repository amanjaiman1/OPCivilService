/*
 * Home (src/app/(product)/(app)/dashboard/page.tsx) on a phone: the panels
 * in the web's phone reading order, 16px apart, with the boot ring while
 * the account's records are read.
 *
 * Not here yet: the "first study entry" card, which shows only for cloud
 * accounts with that notice, and the tablet grid (from 768px the web
 * arranges the same panels in twelve columns).
 */
import { StyleSheet, View } from "react-native";
import { activePlans } from "@/lib/roadmap";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { Loading } from "~/components/BootRing";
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

export function HomeScreen() {
  const hydrated = useHasHydrated();
  const hasPlans = useChronicle((s) => activePlans(s.plans).length > 0);
  if (!hydrated) return <Loading />;
  return (
    <View style={styles.grid}>
      <WelcomePanel />
      <MetricGrid />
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
});
