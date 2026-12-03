"use client";

import type { PlanReviewSnapshot } from "@/lib/types";
import { formatHours } from "@/lib/utils";

/* What a saved review froze: the period's completed, open, deferred and
   carried work by title, and the journal's figures, as they were when the
   review was finished. Later edits to the plan never change it. */

function TitleList({ titles, empty }: { titles: string[]; empty: string }) {
  if (!titles.length) return <p className="text-[0.75rem] text-paper/55">{empty}</p>;
  const shown = titles.slice(0, 6);
  return (
    <ul className="space-y-1">
      {shown.map((t, i) => (
        <li key={i} className="line-clamp-2 text-[0.8rem] leading-snug text-paper/80" title={t}>
          {t}
        </li>
      ))}
      {titles.length > shown.length && <li className="text-[0.72rem] text-paper/55">and {titles.length - shown.length} more</li>}
    </ul>
  );
}

export function PlanReviewEvidence({ snapshot }: { snapshot: PlanReviewSnapshot }) {
  const groups = [
    { label: "Objectives completed", titles: snapshot.objectives },
    { label: "Activities completed", titles: snapshot.activities },
    { label: "Milestones reached", titles: snapshot.milestones },
    { label: "Still open", titles: snapshot.remaining },
    { label: "Deferred", titles: snapshot.deferred },
    { label: "Carried forward", titles: snapshot.carried },
  ];
  return (
    <div className="space-y-3">
      <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map(({ label, titles }) => (
          <div key={label} className="min-w-0 rounded-xl border border-line bg-paper/[0.02] p-3">
            <dt className="mb-1.5 text-xs font-semibold text-paper/80">
              {label} · {titles.length}
            </dt>
            <dd>
              <TitleList titles={titles} empty="None" />
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-paper/65">
        Journal activity · {snapshot.journalDays} days logged · {formatHours(snapshot.studyHours)} studied · {snapshot.topics} topics completed
      </p>
    </div>
  );
}
