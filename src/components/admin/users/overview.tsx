"use client";

/* ════════════════════════════════════════════════════════════════
   ADMIN → USERS: THE ACTIVITY OVERVIEW (Project PULSE)
   Four figures over every account, whatever the list is filtered to:
   total, online now, active in the last 24 hours, inactive for 30 days
   or more. Each is also the shortcut to exactly those accounts. They
   come with every page of the list (one query in the database), so
   they cost no request of their own. A figure that couldn't be worked
   out says so: never a zero standing in for "unknown".
   ════════════════════════════════════════════════════════════════ */

import { Activity, Check, Hourglass, Users } from "lucide-react";
import { PresenceDot } from "./activity";
import type { UserActivity } from "@/lib/platform/user-directory";
import type { UserDirectoryInfo, UserSummary } from "@/lib/platform/types";
import { cn } from "@/lib/utils";

const n = (v: number) => v.toLocaleString("en-IN");
const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "0%");

interface CardSpec {
  id: "total" | "online" | "24h" | "inactive";
  label: string;
  /** The activity filter it opens; "all" for every account. */
  target: UserActivity;
  value: (s: UserSummary) => number | null;
  hint: (s: UserSummary, v: number) => string;
  icon: React.ReactNode;
}

const CARDS: CardSpec[] = [
  {
    id: "total",
    label: "Total users",
    target: "all",
    value: (s) => s.total,
    hint: () => "Every account, any status",
    icon: <Users className="h-3.5 w-3.5 text-accent" aria-hidden />,
  },
  {
    id: "online",
    label: "Online now",
    target: "online",
    value: (s) => s.online,
    hint: (_s, v) => (v ? "On the site this moment" : "Nobody on the site right now"),
    icon: <PresenceDot state="online" />,
  },
  {
    id: "24h",
    label: "Active in the last 24 hours",
    target: "24h",
    value: (s) => s.active24h,
    hint: (s, v) => `${share(v, s.total)} of all accounts`,
    icon: <Activity className="h-3.5 w-3.5 text-accent" aria-hidden />,
  },
  {
    id: "inactive",
    label: "Inactive for 30+ days",
    target: "inactive_30d",
    value: (s) => s.inactive30d,
    hint: (s) => (s.noActivity ? `Plus ${n(s.noActivity)} with no recorded activity` : "Last active over 30 days ago"),
    icon: <Hourglass className="h-3.5 w-3.5 text-accent" aria-hidden />,
  },
];

/** Why a figure isn't there. */
function missing(directory: UserDirectoryInfo | undefined): string {
  if (directory?.state === "not_set_up") return "Needs the activity update";
  if (directory?.state === "failed") return "Couldn't be read just now";
  return "Not available";
}

export function ActivityOverview({
  directory,
  loading,
  selected,
  onPick,
}: {
  /** From the latest answer; undefined until the first arrives (or from an older server). */
  directory: UserDirectoryInfo | undefined;
  loading: boolean;
  /** The card whose accounts the list shows exactly, if any. */
  selected: UserActivity | null;
  onPick: (target: UserActivity) => void;
}) {
  const summary = directory?.summary ?? null;
  return (
    <section aria-label="Activity overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="users-overview">
      {CARDS.map((card) => {
        const value = summary ? card.value(summary) : null;
        const waiting = !directory && loading;
        const known = value !== null && summary !== null;
        const on = known && selected === card.target;
        return (
          <button
            key={card.id}
            type="button"
            onClick={() => onPick(card.target)}
            disabled={!known}
            aria-pressed={on}
            data-card={card.id}
            data-value={known ? value : ""}
            className={cn(
              "group relative flex min-h-[6.75rem] min-w-0 flex-col rounded-2xl border bg-card p-3.5 text-left shadow-soft sm:p-4",
              "transition-[transform,border-color,box-shadow] duration-200 ease-out",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-ink",
              on ? "border-accent/45 shadow-lift" : "border-line",
              known && !on && "hover:-translate-y-0.5 hover:border-accent/30 hover:shadow-lift",
              !known && "cursor-default",
            )}
          >
            <span className="flex items-start justify-between gap-2">
              <span className="eyebrow flex min-w-0 items-start gap-1.5">
                <span className="mt-px grid h-4 w-3.5 shrink-0 place-items-center">{card.icon}</span>
                <span className="line-clamp-2 leading-snug">{card.label}</span>
              </span>
              {on && (
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent text-accent-fg">
                  <Check className="h-3 w-3" aria-hidden />
                  <span className="sr-only">Showing these accounts</span>
                </span>
              )}
            </span>
            <span className="mt-auto pt-3">
              {waiting ? (
                // The list below shows the one loader for this wait; here, only the space the figure will take.
                <>
                  <span aria-hidden className="block h-7 w-14 rounded-lg bg-paper/[0.05]" />
                  <span aria-hidden className="mt-2 block h-3 w-24 rounded bg-paper/[0.04]" />
                  <span aria-hidden className="block h-[0.95rem] wide:hidden" />
                  <span className="sr-only">Loading</span>
                </>
              ) : known ? (
                <>
                  <span className={cn("tabular block text-[1.7rem] font-semibold leading-none tracking-[-0.035em] sm:text-[1.85rem]", card.id === "online" && value ? "text-positive" : "text-paper")}>
                    {n(value)}
                  </span>
                  <span className="mt-1.5 line-clamp-2 min-h-[2.5em] text-[0.74rem] leading-[1.25] text-paper/60 wide:min-h-0">{card.hint(summary, value)}</span>
                </>
              ) : (
                <>
                  <span className="tabular block text-[1.7rem] font-semibold leading-none tracking-[-0.035em] text-paper/35 sm:text-[1.85rem]" aria-hidden>
                    –
                  </span>
                  <span className="mt-1.5 line-clamp-2 min-h-[2.5em] text-[0.74rem] leading-[1.25] text-paper/55 wide:min-h-0">{missing(directory)}</span>
                </>
              )}
            </span>
          </button>
        );
      })}
    </section>
  );
}
