"use client";

import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Habit, ISODate } from "@/lib/types";
import { evaluateWeek, habitMonth, habitSchedule, type DayStatus, type HabitContext, type HabitDay } from "@/lib/habit-engine";
import { DAY_WORDS, calendarSummary, dayWords, isWeeklySchedule, weekWords, type RhythmWeek } from "@/lib/rhythm";
import { addDays } from "@/lib/roadmap";
import { cn, formatDate, fromISODate } from "@/lib/utils";
import styles from "./rhythm.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — the Rhythm Calendar
   The engine's own day states, each with its own mark as well as its
   colour: kept a filled disc with a check, partly a half disc, not
   kept a plain open ring (never red), today still open an accent ring,
   a rest day a short dash, a paused day two bars, and days before the
   habit began or still to come a faint point. Rest and paused days look
   like what they are, never like a miss.

   A habit kept so many days a week, or a weekly total, is counted by
   the week, so each week ends with the week's own result (evaluateWeek):
   kept, still open, or not kept, with its days or its total.

   The compact calendar (five weeks) sits on each habit; the month
   calendar, whose days open the records behind them and the
   corrections, is in the habit's journey.
   ════════════════════════════════════════════════════════════════ */

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** One day's mark, drawn by CSS from its state. */
function Mark({ status, label, size = "sm" }: { status: DayStatus; label?: string; size?: "sm" | "md" }) {
  return <span className={styles.mark} data-status={status} data-size={size} title={label} aria-hidden />;
}

function WeekResult({ h, week }: { h: Habit; week: NonNullable<RhythmWeek["week"]> }) {
  const total = habitSchedule(h).kind === "weeklyTotal";
  if (week.status === "before") return <span className={styles.weekMark} aria-hidden />;
  return (
    <span className={styles.weekMark} data-status={week.status} title={weekWords(h, week)} aria-hidden>
      {week.status === "paused" ? "‖" : total ? (week.done ? "✓" : week.status === "open" ? "·" : "○") : `${week.achieved}/${week.required}`}
    </span>
  );
}

export function CompactCalendar({ habit, weeks }: { habit: Habit; weeks: RhythmWeek[] }) {
  const weekly = isWeeklySchedule(habit);
  return (
    <div className={styles.compact} data-testid="rhythm-calendar" data-weekly={weekly ? "true" : undefined}>
      <p className="sr-only">{calendarSummary(habit, weeks)}</p>
      <div className={styles.compactGrid} aria-hidden>
        {weeks.map((w) => (
          <div key={w.start} className={styles.compactWeek}>
            {w.days.map((d) => (
              <Mark key={d.date} status={d.status} label={`${formatDate(d.date)}: ${dayWords(habit, d)}`} />
            ))}
            {weekly && (w.week ? <WeekResult h={habit} week={w.week} /> : <span className={styles.weekMark} />)}
          </div>
        ))}
      </div>
    </div>
  );
}

function monthLabel(key: string): string {
  return fromISODate(`${key}-01`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export function shiftMonth(key: string, by: number): string {
  const d = fromISODate(`${key}-01`);
  const next = new Date(d.getFullYear(), d.getMonth() + by, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
}

export function monthEnd(key: string): ISODate {
  const d = fromISODate(`${key}-01`);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return `${key}-${String(last.getDate()).padStart(2, "0")}`;
}

/** A month, a button a day: choosing one opens it below (the records behind it, and corrections). */
export function MonthCalendar({
  habit,
  ctx,
  month,
  onMonth,
  selected,
  onSelect,
  keptLine,
}: {
  habit: Habit;
  ctx: HabitContext;
  month: string;
  onMonth: (m: string) => void;
  selected: ISODate;
  onSelect: (d: ISODate) => void;
  /** "80% kept this month", from the engine. */
  keptLine: string;
}) {
  const cells = useMemo(() => habitMonth(habit, ctx, month), [habit, ctx, month]);
  const weekly = isWeeklySchedule(habit);
  const rows = useMemo(() => {
    const out: (HabitDay | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) out.push(cells.slice(i, i + 7));
    return out;
  }, [cells]);
  const weekOf = (row: (HabitDay | null)[]) => {
    const any = row.find(Boolean) as HabitDay | undefined;
    if (!any) return null;
    const i = row.indexOf(any);
    return evaluateWeek(habit, ctx, addDays(any.date, -i));
  };
  const headers = Array.from({ length: 7 }, (_, i) => WEEKDAY_SHORT[(ctx.weekStart + i) % 7]);
  const canGoForward = month < ctx.today.slice(0, 7);

  return (
    <section className={styles.month} aria-labelledby="rhythm-month-title" data-testid="rhythm-month">
      <div className={styles.monthHead}>
        <h3 id="rhythm-month-title" className={styles.monthTitle}>
          {monthLabel(month)}
        </h3>
        <span className={styles.monthKept}>{keptLine}</span>
        <div className={styles.monthNav}>
          <button type="button" aria-label="Previous month" onClick={() => onMonth(shiftMonth(month, -1))} className={styles.iconButton}>
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" aria-label="Next month" disabled={!canGoForward} onClick={() => onMonth(shiftMonth(month, 1))} className={styles.iconButton}>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
      <div className={styles.monthGrid} data-weekly={weekly ? "true" : undefined}>
        <div className={styles.monthRow} aria-hidden>
          {headers.map((d) => (
            <span key={d} className={styles.monthDow}>
              {d}
            </span>
          ))}
          {weekly && <span className={styles.monthDow}>Week</span>}
        </div>
        {rows.map((row, r) => {
          const week = weekly ? weekOf(row) : null;
          return (
            <div key={r} className={styles.monthRow}>
              {row.map((c, i) =>
                c ? (
                  <button
                    key={c.date}
                    type="button"
                    disabled={c.status === "future"}
                    aria-pressed={selected === c.date}
                    aria-label={`${formatDate(c.date)}: ${dayWords(habit, c)}${c.override ? ", corrected by you" : ""}`}
                    onClick={() => onSelect(c.date)}
                    className={cn(styles.day, selected === c.date && styles.daySelected)}
                    data-status={c.status}
                    data-today={c.date === ctx.today ? "true" : undefined}
                  >
                    <span className={styles.dayNum}>{Number(c.date.slice(8))}</span>
                    <Mark status={c.status} size="md" />
                    {c.override && <span className={styles.dayCorrected} aria-hidden />}
                  </button>
                ) : (
                  <span key={`pad-${r}-${i}`} className={styles.dayPad} aria-hidden />
                ),
              )}
              {weekly && (
                <span className={styles.monthWeek} title={week ? weekWords(habit, week) : undefined}>
                  {week && week.status !== "before" ? <WeekResult h={habit} week={week} /> : null}
                  {week && week.status !== "before" && <span className="sr-only">{weekWords(habit, week)}</span>}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <CalendarKey weekly={weekly} corrected />
    </section>
  );
}

/** The calendar's key: each mark, in words. */
export function CalendarKey({ weekly, corrected }: { weekly?: boolean; corrected?: boolean }) {
  const shown: DayStatus[] = ["done", "partial", "missed", "rest", "paused"];
  return (
    <ul className={styles.key} aria-label="What the marks mean">
      {shown.map((s) => (
        <li key={s}>
          <Mark status={s} />
          {s === "rest" && weekly ? "Any day this week" : DAY_WORDS[s]}
        </li>
      ))}
      {corrected && (
        <li>
          <span className={styles.keyCorrected} aria-hidden />
          Corrected by you
        </li>
      )}
    </ul>
  );
}
