"use client";

import { useMemo } from "react";
import { Flag } from "lucide-react";
import type { ISODate, PlanItem, RoadmapPlan } from "@/lib/types";
import { WEEKDAY_NAMES, addDays, descendantIds, formatDay, monthKeyOf, weekPlanFor, weeksOfMonth } from "@/lib/roadmap";
import { cn } from "@/lib/utils";

function itemsByDate(plans: RoadmapPlan[], ids: Set<string>): Map<ISODate, PlanItem[]> {
  const out = new Map<ISODate, PlanItem[]>();
  for (const p of plans) {
    if (!ids.has(p.id)) continue;
    for (const it of p.items ?? []) {
      if (!it.targetDate) continue;
      out.set(it.targetDate, [...(out.get(it.targetDate) ?? []), it]);
    }
  }
  return out;
}

/**
 * The month at a glance: what's due on which day (from this plan and the
 * weeks under it), and which weeks have a plan. A picture of the plan, not
 * a place to edit it; the weeks list below does that.
 */
export function MonthCalendar({
  plan,
  plans,
  weekStart,
  today,
}: {
  plan: RoadmapPlan;
  plans: RoadmapPlan[];
  weekStart: number;
  today: ISODate;
}) {
  const key = monthKeyOf(plan.start);
  const ids = useMemo(() => new Set([plan.id, ...descendantIds(plans, plan.id)]), [plans, plan.id]);
  const due = useMemo(() => itemsByDate(plans, ids), [plans, ids]);
  const rows = weeksOfMonth(key, weekStart);
  const heads = Array.from({ length: 7 }, (_, i) => WEEKDAY_NAMES[(weekStart + i) % 7].slice(0, 3));

  return (
    <div className="overflow-hidden rounded-2xl border border-line" role="img" aria-label={`Calendar of ${formatDay(plan.start)} to ${formatDay(plan.end)} with due dates and planned weeks`}>
      <div className="grid grid-cols-7 border-b border-line bg-paper/[0.03] text-center text-[0.72rem] font-semibold text-paper/55">
        {heads.map((h) => (
          <div key={h} className="py-1.5">
            {h}
          </div>
        ))}
      </div>
      {rows.map((start) => {
        const planned = weekPlanFor(plans, start);
        return (
          <div key={start} className={cn("grid grid-cols-7 border-b border-line last:border-b-0", planned && "bg-accent/[0.05]")}>
            {Array.from({ length: 7 }, (_, i) => {
              const d = addDays(start, i);
              const inMonth = monthKeyOf(d) === key;
              const list = inMonth ? (due.get(d) ?? []) : [];
              const acts = list.filter((x) => x.kind === "activity");
              const miles = list.filter((x) => x.kind === "milestone");
              const left = acts.filter((x) => x.status !== "completed").length;
              return (
                <div
                  key={d}
                  className={cn(
                    "min-h-[3.25rem] border-r border-line p-1 text-[0.68rem] last:border-r-0 sm:min-h-[3.75rem] sm:p-1.5",
                    !inMonth && "text-paper/30",
                  )}
                >
                  <span
                    className={cn(
                      "tabular inline-grid h-5 min-w-5 place-items-center rounded-full px-1 font-semibold",
                      d === today ? "bg-accent text-accent-fg" : inMonth ? "text-paper/80" : "text-paper/35",
                    )}
                  >
                    {Number(d.slice(8))}
                  </span>
                  {inMonth && (acts.length > 0 || miles.length > 0) && (
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 leading-none">
                      {miles.length > 0 && <Flag className="h-3 w-3 text-accent" aria-hidden />}
                      {acts.length > 0 && (
                        <span className={cn("tabular", left ? "text-paper/70" : "text-positive")}>
                          {left ? `${left} due` : "done"}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
