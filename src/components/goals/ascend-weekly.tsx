"use client";

import { ArrowUpRight, Flag, Route, Target } from "lucide-react";
import { AppLink } from "@/components/layout/app-link";
import { roadmapHref, StatusBadge } from "@/components/roadmap/shared";
import { Badge } from "@/components/ui/badge";
import type { ISODate } from "@/lib/types";
import { dayLabel } from "@/lib/ascend";
import type { WeeklyGoalItem } from "@/lib/weekly-goal-items";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — From your weekly Roadmap
   The objectives and milestones of weekly Roadmap plans, read straight
   from the Roadmap (lib/weekly-goal-items.ts), so there is one record
   and it is counted once. They are not goals: they are kept and ticked
   off in the Roadmap, which each row opens. Archived plans' targets are
   shown only under All goals, and marked, as before. A goal that a
   Roadmap plan merely mentions is a goal, shown with the goals; its
   Roadmap links are in its workspace.
   ════════════════════════════════════════════════════════════════ */

export function AscendWeekly({ rows, total, filtering }: { rows: WeeklyGoalItem[]; total: number; filtering: boolean; today: ISODate }) {
  if (!total) return null;
  return (
    <section className={styles.weekly} aria-labelledby="ascend-weekly-title" data-testid="goal-weekly">
      <div className={styles.sectionHead}>
        <div className="min-w-0">
          <h2 id="ascend-weekly-title" className={styles.sectionTitle}>
            <Route className="h-4 w-4 shrink-0 text-accent" aria-hidden /> From your weekly Roadmap
          </h2>
          <p className={styles.sectionSub}>
            Objectives and milestones from your weekly plans. They live in the Roadmap: open one to update it there. They aren&apos;t counted with your goals.
          </p>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className={styles.quietLine}>{filtering ? "No shared Roadmap targets match." : "None in this view."}</p>
      ) : (
        <ul className={styles.weeklyList}>
          {rows.map(({ planId, planTitle, item, due, archived, overdue }) => {
            const milestone = item.kind === "milestone";
            const Icon = milestone ? Flag : Target;
            return (
              <li key={`${planId}:${item.id}`}>
                <AppLink href={roadmapHref({ plan: planId, item: item.id })} className={styles.weeklyRow} data-testid="goal-weekly-item">
                  <span className={styles.weeklyIcon}>
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className={styles.weeklyBody}>
                    <span className={styles.weeklyTitle}>{item.title}</span>
                    <span className={styles.weeklyMeta}>
                      {milestone ? "Milestone" : "Objective"} · {planTitle} · {item.targetDate ? "Due" : "Week ends"} {dayLabel(due)}
                    </span>
                    <span className={styles.weeklyBadges}>
                      <StatusBadge status={item.status} />
                      {archived && <Badge tone="ghost">Archived plan</Badge>}
                      {overdue && <Badge tone="warning">Past its date</Badge>}
                    </span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-paper/50" aria-hidden />
                </AppLink>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
