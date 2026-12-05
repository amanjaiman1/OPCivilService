"use client";

import { useMemo } from "react";
import type { PlanItemStatus } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import { normalizeWeekStart, STATUS_LABEL, type ExecutionCounts } from "@/lib/roadmap";
import type { GoalData } from "@/lib/goals";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui/progress";

/** Today in the device's calendar, kept current past midnight (the app's shared clock). */
export { useToday } from "@/lib/hooks";

export function useWeekStart(): number {
  return normalizeWeekStart(useChronicle((s) => s.profile.weekStart));
}

/** Everything a goal measures itself from, for showing its own progress (from Goals). */
export function useGoalData(): GoalData {
  const journal = useChronicle((s) => s.journal);
  const subjects = useChronicle((s) => s.subjects);
  const mocks = useChronicle((s) => s.mocks);
  const revisions = useChronicle((s) => s.revisions);
  const books = useChronicle((s) => s.books);
  const currentAffairs = useChronicle((s) => s.currentAffairs);
  const reflections = useChronicle((s) => s.reflections);
  const mistakes = useChronicle((s) => s.mistakes);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const plans = useChronicle((s) => s.plans);
  return useMemo(
    () => ({ journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog, plans }),
    [journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog, plans],
  );
}

/* ── links into the Roadmap, for the rest of the app ───────────────
   The Roadmap reads its view from the address (lib/horizon.ts
   parseView), so these keep working from Goals, the journal, reviews
   and the dashboard: a plan, an item in it, a list of plans, or what's
   past its date. */

export type RoadmapTab = "overview" | "plans" | "years" | "months" | "weeks" | "find";

export interface RoadmapLocation {
  tab?: RoadmapTab;
  plan?: string;
  item?: string;
  /** My plans, starting on what's past its date. */
  overdue?: boolean;
}

export function roadmapHref(loc: RoadmapLocation): string {
  const q = new URLSearchParams();
  if (loc.plan) q.set("plan", loc.plan);
  else if (loc.tab && loc.tab !== "overview") q.set("tab", loc.tab);
  if (loc.item) q.set("item", loc.item);
  if (loc.overdue) q.set("overdue", "1");
  const s = q.toString();
  return s ? `/roadmap?${s}` : "/roadmap";
}

/* ── small pieces ────────────────────────────────────────────────── */

const STATUS_TONE: Record<PlanItemStatus, React.ComponentProps<typeof Badge>["tone"]> = {
  notStarted: "outline",
  inProgress: "accent",
  completed: "positive",
  deferred: "ghost",
};

export function StatusBadge({ status }: { status: PlanItemStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

/**
 * How much of the planned work is done. Always labelled as roadmap
 * execution, so it is never read as a goal's progress.
 */
export function ExecutionBar({
  counts,
  label = "Planned work done",
  compact,
  className,
}: {
  counts: Pick<ExecutionCounts, "total" | "completed" | "pct">;
  label?: string;
  compact?: boolean;
  className?: string;
}) {
  const pct = counts.pct ?? 0;
  // Spans throughout, so the bar can sit inside a button (a plan card).
  return (
    <span className={cn("block", className)}>
      {!compact && (
        <span className="mb-1.5 flex items-baseline justify-between gap-3">
          <span className="text-[0.72rem] font-semibold text-paper/70">{label}</span>
          <span className="tabular text-[0.72rem] text-paper/60">
            {counts.total ? `${counts.completed} of ${counts.total} · ${pct}%` : "Nothing planned yet"}
          </span>
        </span>
      )}
      <Progress
        value={pct}
        tone={counts.total > 0 && pct >= 100 ? "positive" : "accent"}
        label={label}
        valueText={counts.total ? `${counts.completed} of ${counts.total} done` : "Nothing planned yet"}
      />
    </span>
  );
}
