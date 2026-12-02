"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { MODE, PRIORITY, STATE_LABEL } from "@/lib/popups/content";
import type { CampaignState, DeliveryMode, PopupPriority } from "@/lib/popups/types";
import { cn } from "@/lib/utils";

export const STATE_TONE: Record<CampaignState, "ghost" | "warning" | "positive" | "outline" | "default" | "accent" | "danger"> = {
  draft: "ghost",
  scheduled: "warning",
  live: "positive",
  paused: "danger",
  ended: "outline",
  expired: "outline",
  archived: "default",
};

export function StateBadge({ state }: { state: CampaignState }) {
  return <Badge tone={STATE_TONE[state]}>{STATE_LABEL[state]}</Badge>;
}

export function PriorityBadge({ priority }: { priority: PopupPriority }) {
  if (priority === "normal") return null;
  return <Badge tone={priority === "critical" ? "danger" : priority === "high" ? "warning" : "outline"}>{PRIORITY[priority].label} priority</Badge>;
}

export function ModeBadge({ mode }: { mode: DeliveryMode }) {
  return <Badge tone={mode === "test" ? "warning" : "outline"}>{MODE[mode].label}</Badge>;
}

export const n = (v: number | null | undefined) => (v ?? 0).toLocaleString("en-IN");

/** A link drawn as a small clear button, for moving to another page (a button inside a link isn't allowed). */
export function LinkButton({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "lg-clear inline-flex h-9 items-center justify-center gap-2 rounded-full border border-line px-3.5 text-xs font-semibold tracking-snugg text-paper",
        "transition-all duration-200 ease-out hover:-translate-y-px hover:border-paper/25",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-ink",
        className,
      )}
    >
      {children}
    </Link>
  );
}
