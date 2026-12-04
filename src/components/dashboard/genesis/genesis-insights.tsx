"use client";

import { ActivityPanel, FocusPanel, GoalsPanel, MetricGrid, MockPanel } from "@/components/dashboard/widgets";
import { useFeatureAccess } from "@/components/features/feature-access";
import { canAccessFeature } from "@/lib/features";
import styles from "./genesis.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — More insights
   Everything the old Home showed at once, here on request: the headline
   figures (streak, total hours, days studied, average mood), the year of
   study, where the hours went, mock performance and goal progress. The
   same components and calculations as before, in their own code chunk,
   so the first screen doesn't wait for them.
   ════════════════════════════════════════════════════════════════ */

export default function GenesisInsights() {
  const access = useFeatureAccess();
  const can = (f: Parameters<typeof canAccessFeature>[1]) => canAccessFeature(access, f);
  return (
    <div className={styles.insights} data-genesis-insights="">
      {can("journal") && <MetricGrid className={styles.insightWide} />}
      {can("journal") && <ActivityPanel className={styles.insightWide} />}
      {can("subjects") && <FocusPanel />}
      {can("mocks") && <MockPanel />}
      {can("goals") && <GoalsPanel className={styles.insightWide} />}
    </div>
  );
}
