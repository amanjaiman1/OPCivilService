"use client";

import { CircleAlert, CircleCheck, CircleDashed } from "lucide-react";
import { useAdmin } from "@/lib/platform/client";
import { LIFECYCLE_LABEL, type ReleaseLifecycle, type WorkingState } from "@/lib/discover/studio";
import type { ReleaseReference } from "@/lib/discover/studio-api";
import { cn } from "@/lib/utils";

/* The small parts Release Studio's pages share: where a release is in its
   life, the vocabulary this version of the app offers, and words. */

const TONE: Record<ReleaseLifecycle, string> = {
  draft: "bg-paper/[0.06] text-paper/75",
  review: "bg-warning/15 text-warning",
  published: "bg-positive/15 text-positive",
  archived: "bg-paper/[0.05] text-paper/50",
};

export function LifecycleBadge({ status, workingState, className }: { status: ReleaseLifecycle; workingState?: WorkingState; className?: string }) {
  const pending = status === "published" && workingState === "review";
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.7rem] font-semibold", TONE[status], className)} data-status={status}>
      {LIFECYCLE_LABEL[status]}
      {pending && <span className="font-medium text-paper/60">· changes in review</span>}
    </span>
  );
}

export function StageMark({ complete, issues }: { complete: boolean; issues: number }) {
  if (issues > 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[0.7rem] font-semibold text-danger">
        <CircleAlert className="h-3.5 w-3.5" aria-hidden /> {issues}
        <span className="sr-only"> to fix</span>
      </span>
    );
  }
  return complete ? (
    <CircleCheck className="h-3.5 w-3.5 text-positive" aria-label="Done" />
  ) : (
    <CircleDashed className="h-3.5 w-3.5 text-paper/40" aria-label="Not checked yet" />
  );
}

/** This version's inventory, notes and allowlists: the same for every release, loaded once. */
export function useReference() {
  return useAdmin<ReleaseReference>("releases/reference", { live: false });
}

/** A fresh key for a state change, so a retried request changes nothing. */
export const requestKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`).toLowerCase();

/** "#86 to #111". */
export const prRange = (first: number, last: number) => `#${first} to #${last}`;

/** Characters used of a limit, for a field's hint. */
export function Count({ value, max }: { value: string | undefined; max: number }) {
  const n = value?.length ?? 0;
  return <span className={cn("tabular", n > max ? "text-danger" : "text-paper/45")}>{n}/{max}</span>;
}

/** Words for availability requirements, as the Studio says them. */
export function requirementWords(r: ReleaseReference["inventory"][number]["availability"]): string {
  switch (r.kind) {
    case "feature":
      return `Accounts with ${r.feature}`;
    case "background":
      return "Works by itself";
    case "public":
      return "Public website";
    case "echo":
      return `Echo (${r.input})`;
    case "focus":
      return "Focus Mode";
    case "permission":
      return `Staff: ${r.permission}`;
    case "unreleased":
      return "Not released";
    case "archived":
      return "Retired";
  }
}
