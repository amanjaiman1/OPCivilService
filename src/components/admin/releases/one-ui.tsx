"use client";

import Link from "next/link";
import { Check, CircleAlert, CircleDashed, Hourglass, Megaphone, Pause, Radio } from "lucide-react";
import { When } from "@/components/admin/ui";
import { useAdmin } from "@/lib/platform/client";
import { presentCount } from "@/lib/discover/studio";
import type { AnnouncementOutcome, ReleaseInsights } from "@/lib/discover/studio-api";
import { cn } from "@/lib/utils";

/* Discover ONE's small shared parts: the steps of a mode, honest status
   pills, the figures, and downloads. Words, never fabricated states: every
   status here is read from the server's answer. */

/** Saves a value as a JSON file the owner keeps. */
export function downloadJson(name: string, value: unknown) {
  const blob = new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: "application/json" });
  downloadBlob(name, blob);
}

export function downloadText(name: string, text: string, type = "text/markdown") {
  downloadBlob(name, new Blob([text], { type }));
}

function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The steps of a mode, as a rail: where you are, what's done, what's next. */
export function StepRail<T extends string>({
  steps,
  current,
  done,
  onStep,
  label,
}: {
  steps: readonly { id: T; number: string; title: string }[];
  current: T;
  done: (id: T) => boolean;
  onStep?: (id: T) => void;
  label: string;
}) {
  return (
    <nav aria-label={label}>
      <ol className="flex flex-wrap items-center gap-2" data-testid="mode-steps">
        {steps.map((s, i) => {
          const isCurrent = s.id === current;
          const isDone = done(s.id) && !isCurrent;
          const inner = (
            <>
              <span
                className={cn(
                  "grid h-6 w-6 shrink-0 place-items-center rounded-full text-[0.68rem] font-bold tabular",
                  isCurrent ? "bg-accent text-accent-fg" : isDone ? "bg-positive/15 text-positive" : "bg-paper/[0.06] text-paper/55",
                )}
                aria-hidden
              >
                {isDone ? <Check className="h-3.5 w-3.5" /> : s.number}
              </span>
              <span className={cn("text-sm font-semibold", isCurrent ? "text-paper" : "text-paper/65")}>{s.title}</span>
            </>
          );
          return (
            <li key={s.id} className="flex items-center gap-2">
              {onStep ? (
                <button
                  type="button"
                  onClick={() => onStep(s.id)}
                  aria-current={isCurrent ? "step" : undefined}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full px-2.5 transition hover:bg-paper/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
                  data-testid={`mode-step-${s.id}`}
                >
                  {inner}
                  <span className="sr-only">{isDone ? " (done)" : isCurrent ? " (you are here)" : ""}</span>
                </button>
              ) : (
                <span className="inline-flex min-h-11 items-center gap-2 px-2.5" aria-current={isCurrent ? "step" : undefined}>
                  {inner}
                </span>
              )}
              {i < steps.length - 1 && <span aria-hidden className="h-px w-5 bg-line sm:w-8" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export type PillTone = "positive" | "accent" | "warning" | "danger" | "quiet";
const PILL: Record<PillTone, string> = {
  positive: "bg-positive/15 text-positive",
  accent: "bg-accent/15 text-accent",
  warning: "bg-warning/15 text-warning",
  danger: "bg-danger/[0.12] text-danger",
  quiet: "bg-paper/[0.06] text-paper/65",
};

export function Pill({ tone, children, className, testId }: { tone: PillTone; children: React.ReactNode; className?: string; testId?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.7rem] font-semibold", PILL[tone], className)} data-testid={testId}>
      {children}
    </span>
  );
}

/** An announcement's state, as Popup Studio says it is. */
export function announcementWords(state: AnnouncementOutcome["state"] | "pending"): { label: string; tone: PillTone; icon: React.ElementType } {
  switch (state) {
    case "active":
      return { label: "Active", tone: "positive", icon: Radio };
    case "scheduled":
      return { label: "Scheduled", tone: "accent", icon: Radio };
    case "paused":
      return { label: "Paused", tone: "warning", icon: Pause };
    case "ended":
      return { label: "Ended", tone: "quiet", icon: Megaphone };
    case "draft":
      return { label: "Draft", tone: "quiet", icon: CircleDashed };
    case "failed":
      return { label: "Failed", tone: "danger", icon: CircleAlert };
    case "pending":
      return { label: "Awaiting confirmation", tone: "accent", icon: Hourglass };
    default:
      return { label: "Not created", tone: "quiet", icon: Megaphone };
  }
}

/** Reads Popup Studio's brief of a campaign (status and state) into the same words. */
export function campaignState(popup: { status: string; state: string } | null | undefined): AnnouncementOutcome["state"] {
  if (!popup || popup.status === "archived") return "none";
  if (popup.status === "published") return popup.state === "live" ? "active" : popup.state === "scheduled" ? "scheduled" : "ended";
  if (popup.status === "paused") return "paused";
  if (popup.status === "ended") return "ended";
  return "draft";
}

export function AnnouncementPill({ state, testId }: { state: AnnouncementOutcome["state"] | "pending"; testId?: string }) {
  const w = announcementWords(state);
  const Icon = w.icon;
  return (
    <Pill tone={w.tone} testId={testId}>
      <Icon className="h-3 w-3" aria-hidden /> {w.label}
    </Pill>
  );
}

/** How a release is being explored: counts of five or more, from students' own synced progress. */
export function Figures({ id, compact = false }: { id: string; compact?: boolean }) {
  const insights = useAdmin<ReleaseInsights>(`releases/${id}/insights`);
  const f = insights.data;
  if (insights.error) return <p className="text-xs text-paper/55">Figures couldn&apos;t be read: {insights.error.message}</p>;
  if (!f) return <p className="text-xs text-paper/50">Counting…</p>;
  if (!f.available) return <p className="text-xs text-paper/55">{f.reason}</p>;
  const cell = (label: string, n: number | null | undefined) => (
    <div className="min-w-0 rounded-xl border border-line px-3 py-2">
      <p className="truncate text-[0.68rem] text-paper/55">{label}</p>
      <p className="tabular text-sm font-semibold text-paper">{n === null || n === undefined ? `fewer than ${f.minimum ?? 5}` : presentCount(n)}</p>
    </div>
  );
  return (
    <div className="space-y-2" data-testid="release-figures">
      <div className={cn("grid gap-2", compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4")}>
        {cell("Opened it", f.reached)}
        {cell("Explored all of it", f.completed)}
        {cell("Still exploring", f.inProgress)}
        {cell("Dismissed the announcement", f.dismissed)}
      </div>
      <p className="text-[0.7rem] leading-relaxed text-paper/50">
        Counted from students&apos; own synced progress, five or more at a time; staff accounts, the demo and accounts kept in one browser aren&apos;t counted. As of <When at={f.asOf} />.
      </p>
    </div>
  );
}

/** A link styled as a button (Next's Link, so the Admin Center stays one page). */
export function LinkButton({
  href,
  children,
  variant = "ghost",
  size = "md",
  className,
  testId,
  external,
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "ghost" | "subtle";
  size?: "sm" | "md" | "lg";
  className?: string;
  testId?: string;
  external?: boolean;
}) {
  const look =
    variant === "primary"
      ? "bg-accent text-accent-fg shadow-accent hover:brightness-[1.06]"
      : variant === "subtle"
        ? "lg-clear text-paper/70 hover:text-paper"
        : "lg-clear border border-line text-paper hover:border-paper/25";
  const sz = size === "sm" ? "h-9 px-3.5 text-xs" : size === "lg" ? "h-12 px-6 text-[0.95rem]" : "h-10 px-4 text-sm";
  return (
    <Link
      href={href}
      className={cn("inline-flex max-w-full items-center justify-center gap-2 rounded-full font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45", look, sz, className)}
      data-testid={testId}
      {...(external ? { target: "_blank", rel: "noopener" } : {})}
    >
      {children}
    </Link>
  );
}
