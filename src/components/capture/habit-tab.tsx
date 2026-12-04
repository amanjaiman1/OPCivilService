"use client";

import { useEntryEditOutline } from "@/components/ui/entry-edit-outline";

import { memo } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Check, Flame, ListChecks, Plus, Sparkles } from "lucide-react";
import type { Habit, ISODate } from "@/lib/types";
import {
  SOURCE_LABEL,
  habitMetric,
  habitSchedule,
  habitSource,
  isAutomatic,
  progressText,
  type HabitToday,
  type TodaySummary,
} from "@/lib/habit-engine";
import type { HabitSource } from "@/lib/types";
import { habitCapability } from "@/lib/intent/capabilities";
import { EmptyState } from "@/components/ui/misc";
import { RadialProgress } from "@/components/ui/progress";
import { HabitBar, habitIcon, useTimeFormat } from "@/components/habits/habit-ui";
import { cn, formatDate } from "@/lib/utils";

/**
 * Habits, in Your day (Project ONE): every habit due on the day, as the
 * Habit Engine sees it, in two groups. Habits you check in yourself get a
 * check-in, saved when the day is finished. Connected habits fill in from
 * what the day records (study time, Life readings, revision, the Roadmap),
 * including unsaved edits elsewhere in Your day as a preview, and are never
 * written to: the engine reads them from those records.
 */
export function HabitTab({
  date,
  list,
  summary,
  saved,
  drafts,
  onToggle,
  hasHabits,
  previewing,
  onRecord,
  isToday = true,
  outlineEnabled = true,
}: {
  date: ISODate;
  /** The day's habits, evaluated with unsaved edits applied. */
  list: HabitToday[];
  summary: TodaySummary;
  /** The habits as saved, to tell unsaved check-ins apart. */
  saved: Habit[];
  drafts: Record<string, boolean>;
  onToggle: (habitId: string, want: boolean) => void;
  hasHabits: boolean;
  /** Unsaved Day Update or Life edits are part of what's shown. */
  previewing: boolean;
  /** Switch to the tab where a habit's activity is recorded. */
  onRecord?: (source: Exclude<HabitSource, "manual">) => void;
  /** The day shown is today, so "Completed today" is the right heading. */
  isToday?: boolean;
  outlineEnabled?: boolean;
}) {
  const timeFormat = useTimeFormat();
  // Two kinds, each with what's still open first: the ones you tick, and the ones your records complete.
  const open = (a: HabitToday, b: HabitToday) => Number(a.done) - Number(b.done);
  const manual = list.filter((t) => !isAutomatic(t.habit)).sort(open);
  const connected = list.filter((t) => isAutomatic(t.habit)).sort(open);
  const savedById = new Map(saved.map((h) => [h.id, h] as const));
  const outline = useEntryEditOutline(Object.fromEntries(
    list.map(({ habit }) => [habit.id, [drafts[habit.id]]]),
  ), date, outlineEnabled);

  if (!hasHabits) {
    return (
      <EmptyState
        icon={<ListChecks className="h-5 w-5" />}
        title="No habits yet"
        description="Build a habit like “Study 6 hours every day”. Habits that match what you record check themselves off; the rest you tick here."
        action={
          <Link
            href="/habits?new=1"
            className="inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-2 text-[0.8rem] font-semibold text-paper hover:border-paper/25"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden /> Create a habit
          </Link>
        }
      />
    );
  }

  const row = (t: HabitToday) => {
    const before = savedById.get(t.habit.id);
    const unsaved = t.habit.id in drafts && (before?.log?.[date] === true) !== drafts[t.habit.id];
    return <HabitRow key={t.habit.id} item={t} date={date} unsaved={unsaved} onToggle={onToggle} onRecord={onRecord} timeFormat={timeFormat} outlineClassName={outline(t.habit.id)} />;
  };

  return (
    <div className="divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-card shadow-soft">
      <div className="flex flex-wrap items-center gap-4 p-4 sm:p-6">
        <RadialProgress
          value={summary.percent ?? 0}
          tone={summary.percent === 100 ? "positive" : "accent"}
          ariaLabel="Habits done"
          size={64}
          stroke={6}
          label={<span className="tabular text-[0.82rem] font-semibold text-paper">{summary.percent ?? 0}%</span>}
        />
        <div className="min-w-0 flex-1">
          <p className="text-[1.02rem] font-semibold tracking-snugg text-paper">
            {summary.due ? `${summary.done} of ${summary.due} done` : "Nothing due"}
            <span className="font-normal text-paper/55"> · {formatDate(date)}</span>
          </p>
          <p className="mt-0.5 text-[0.78rem] text-paper/60">
            {summary.due
              ? summary.pending
                ? `${summary.pending} still open. Connected habits fill in as you record.`
                : "Everything due is done."
              : "None of your habits is due on this day. Rest days never break a streak."}
          </p>
          {previewing && (
            <p className="mt-1 inline-flex items-center gap-1 text-[0.72rem] text-accent">
              <Sparkles className="h-3 w-3" aria-hidden /> Includes what you&rsquo;ve entered here but not saved yet
            </p>
          )}
        </div>
        <Link href="/habits" className="inline-flex items-center gap-1 text-[0.78rem] font-semibold text-accent hover:underline">
          My Habits <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      {[
        { id: "habits-manual", title: "Check in yourself", hint: "Tap the circle when you've done it.", items: manual },
        {
          id: "habits-connected",
          title: "Connected habits",
          hint: isToday ? "These complete themselves from what you record today. Nothing to tick." : `These complete themselves from what's recorded for ${formatDate(date)}.`,
          items: connected,
        },
      ].map(
        (g) =>
          g.items.length > 0 && (
            <section key={g.id} aria-labelledby={g.id} className="px-4 pt-4 sm:px-6" data-testid={g.id}>
              <h2 id={g.id} className="text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-paper/50">
                {g.title}
              </h2>
              <p className="mt-0.5 text-[0.74rem] text-paper/55">{g.hint}</p>
              <div>
                <ul className="divide-y divide-line">{g.items.map(row)}</ul>
              </div>
            </section>
          ),
      )}
      <div className="h-2" aria-hidden />
    </div>
  );
}

/** Where a connected habit's progress comes from, in the student's words. */
function connectedFrom(h: Habit): string {
  const source = habitSource(h);
  const metric = habitMetric(h).id;
  if (source === "journal") return metric === "topicsCompleted" ? "the topics you complete in Daily Journal" : /hour/i.test(String(metric)) ? "your recorded study time" : "your Daily Journal";
  if (source === "life") return "your Life readings";
  if (source === "revision") return "your revision";
  if (source === "roadmap") return "your Roadmap";
  return SOURCE_LABEL[source];
}

const HabitRow = memo(function HabitRow({
  item,
  date,
  unsaved,
  onToggle,
  onRecord,
  timeFormat,
  outlineClassName,
}: {
  item: HabitToday;
  date: ISODate;
  unsaved: boolean;
  onToggle: (habitId: string, want: boolean) => void;
  onRecord?: (source: Exclude<HabitSource, "manual">) => void;
  timeFormat: ReturnType<typeof useTimeFormat>;
  outlineClassName?: string;
}) {
  const h = item.habit;
  const Icon = habitIcon(h);
  const auto = isAutomatic(h);
  const source = habitSource(h);
  // The same rules as My Habits: a weekly total adds amounts, so there's
  // nothing to tick for one day, and a day settled by a correction is changed
  // from the habit's calendar.
  const checkable = (!auto || h.allowManual) && habitSchedule(h).kind !== "weeklyTotal";
  const checked = h.log?.[date] === true;
  const settled = item.day.via === "override";
  const fromSource = auto && item.day.via === "source" && item.day.done;
  const canToggle = checkable && !settled && (!item.done || checked);
  const cap = habitCapability(habitMetric(h).id);

  return (
    <li className={cn("flex min-w-0 items-center gap-3 py-3", outlineClassName)}>
      <motion.span
        animate={{ scale: item.done ? [1, 1.12, 1] : 1 }}
        transition={{ duration: 0.3 }}
        className={cn(
          "grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors duration-300",
          item.done ? "bg-positive/15 text-positive" : "bg-accent/10 text-accent",
        )}
        aria-hidden
      >
        <Icon className="h-[1.1rem] w-[1.1rem]" />
      </motion.span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <span className="min-w-0 truncate text-[0.88rem] font-semibold text-paper">{h.name}</span>
          <span className={cn("tabular shrink-0 text-[0.74rem]", item.done ? "font-semibold text-positive" : "text-paper/65")}>
            {progressText(item, timeFormat)}
          </span>
        </div>
        <HabitBar value={item.progress} done={item.done} className="mt-1.5" />
        <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.69rem] text-paper/55">
          <span className="truncate">
            {settled
              ? "Corrected for this day"
              : fromSource
                ? `Completed automatically from ${connectedFrom(h)}`
                : item.day.via === "manual"
                  ? "Checked off by you"
                  : auto
                    ? `Completes itself from ${connectedFrom(h)}${checkable ? " · or mark it done yourself" : ""}`
                    : "You check it off"}
          </span>
          {item.streak > 1 && (
            <span className="inline-flex shrink-0 items-center gap-0.5 text-warning">
              <Flame className="h-3 w-3" aria-hidden />
              {item.streak} {item.streakUnit === "week" ? "weeks" : "days"}
            </span>
          )}
          {unsaved && <span className="shrink-0 font-semibold text-accent">Unsaved</span>}
        </p>
      </div>
      {auto && !item.done && !settled && onRecord && (
        <button
          type="button"
          onClick={() => onRecord(source as Exclude<HabitSource, "manual">)}
          className="inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-[0.74rem] font-semibold text-accent transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
        >
          {cap.record?.label ?? "Record"}
        </button>
      )}
      {canToggle ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          aria-label={checked ? `Untick ${h.name}` : auto ? `Mark ${h.name} done yourself` : `Mark ${h.name} done`}
          onClick={() => onToggle(h.id, !checked)}
          className={cn(
            "grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
            checked ? "border-positive bg-positive/15 text-positive" : "border-paper/25 text-transparent hover:border-positive/60 hover:text-positive/60",
          )}
        >
          <Check className="h-5 w-5" strokeWidth={2.6} />
        </button>
      ) : item.done ? (
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-positive" title={settled ? "Corrected on My Habits" : `Completed from ${SOURCE_LABEL[source]}`}>
          <Check className="h-5 w-5" strokeWidth={2.6} aria-label="Done" />
        </span>
      ) : null}
    </li>
  );
});
