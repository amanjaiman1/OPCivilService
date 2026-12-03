"use client";

import { useMemo, useState } from "react";
import { ArchiveRestore, ArrowRight, ChevronDown, Sparkles } from "lucide-react";
import type { Habit, HabitMetric, HabitSource } from "@/lib/types";
import { describeSchedule, describeSource, describeTarget, habitConsistency, isAutomatic, isPausedNow, suggestConnection, type HabitContext } from "@/lib/habit-engine";
import { statsOf, type HabitStats } from "@/lib/rhythm";
import { addDays } from "@/lib/roadmap";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTimeFormat } from "./habit-ui";
import { CalendarKey, CompactCalendar } from "./rhythm-calendar";
import { HabitGlyph } from "./rhythm-parts";
import styles from "./rhythm.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — My Habits, the collection
   Every active habit as one calm card: what it is and what counts,
   where its progress comes from, its streak, how often it was kept over
   the last 30 days, and its last five weeks on the Rhythm Calendar.
   Opening one opens its journey. A habit you check off that your
   records could keep is offered the connection, never switched over.

   Consistency side by side (this week, this month, the last 90 days,
   the streak and the best) waits behind one button; archived habits
   behind another, each restorable with its history.
   ════════════════════════════════════════════════════════════════ */

const keptLine = (c: { due: number; kept: number; unit: "day" | "week" }) =>
  c.due ? `${c.kept} of ${c.due} ${c.unit === "week" ? (c.due === 1 ? "week" : "weeks") : c.due === 1 ? "day" : "days"} kept` : "Nothing due yet";

export function RhythmCollection({
  habits,
  archived,
  ctx,
  onOpen,
  onConnect,
  onRestore,
  highlight,
}: {
  habits: Habit[];
  archived: Habit[];
  ctx: HabitContext;
  onOpen: (h: Habit) => void;
  onConnect: (h: Habit, c: { source: HabitSource; metric: HabitMetric }) => void;
  onRestore: (h: Habit) => void;
  highlight: string | null;
}) {
  const [compare, setCompare] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  if (!habits.length && !archived.length) return null;

  return (
    <section className={styles.collection} aria-labelledby="rhythm-collection-title" data-testid="rhythm-collection">
      <div className={styles.sectionHead}>
        <div className="min-w-0">
          <h2 id="rhythm-collection-title" className={styles.sectionTitle}>
            Your habits
          </h2>
          <p className={styles.sectionSub}>Open one for its calendar, the records behind each day, and corrections.</p>
        </div>
      </div>

      {habits.length > 0 ? (
        <ul className={styles.cards}>
          {habits.map((h) => (
            <li key={h.id}>
              <HabitCard habit={h} stats={statsOf(h, ctx)} today={ctx.today} onOpen={() => onOpen(h)} onConnect={(c) => onConnect(h, c)} highlight={highlight === h.id} />
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.quietLine}>No active habits. Restore one below, or build a new one.</p>
      )}

      {habits.length > 0 && <CalendarKey />}

      <div className={styles.more}>
        {habits.length > 0 && (
          <button type="button" className={styles.disclosure} aria-expanded={compare} onClick={() => setCompare((o) => !o)} data-testid="rhythm-compare-toggle">
            Compare consistency <ChevronDown className={cn("h-4 w-4 transition-transform", compare && "rotate-180")} aria-hidden />
          </button>
        )}
        {archived.length > 0 && (
          <button type="button" className={styles.disclosure} aria-expanded={showArchived} onClick={() => setShowArchived((o) => !o)} data-testid="rhythm-archived-toggle">
            Archived habits ({archived.length}) <ChevronDown className={cn("h-4 w-4 transition-transform", showArchived && "rotate-180")} aria-hidden />
          </button>
        )}
      </div>
      {compare && <ConsistencyCompare habits={habits} ctx={ctx} onOpen={onOpen} />}
      {showArchived && (
        <ul className={styles.archived} aria-label="Archived habits" data-testid="rhythm-archived">
          {archived.map((h) => (
            <li key={h.id} className={styles.archivedRow}>
              <HabitGlyph habit={h} size="sm" />
              <button type="button" className={styles.archivedName} onClick={() => onOpen(h)} aria-label={`Open habit: ${h.name}`}>
                {h.name}
              </button>
              <Button size="sm" variant="ghost" onClick={() => onRestore(h)}>
                <ArchiveRestore className="h-3.5 w-3.5" aria-hidden /> Restore
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function HabitCard({
  habit: h,
  stats,
  today,
  onOpen,
  onConnect,
  highlight,
}: {
  habit: Habit;
  stats: HabitStats;
  today: string;
  onOpen: () => void;
  onConnect: (c: { source: HabitSource; metric: HabitMetric }) => void;
  highlight: boolean;
}) {
  const timeFormat = useTimeFormat();
  const paused = isPausedNow(h, today);
  const suggestion = suggestConnection(h);
  const unit = stats.streaks.unit === "week" ? "wk" : "d";
  return (
    <article className={styles.card} data-testid="rhythm-card" data-habit-id={h.id} data-highlight={highlight ? "true" : undefined} data-paused={paused ? "true" : undefined}>
      <header className={styles.cardHead}>
        <HabitGlyph habit={h} />
        <div className="min-w-0 flex-1">
          <h3 className={styles.cardTitle}>
            <button type="button" className={styles.cardOpen} onClick={onOpen} aria-label={`Open habit: ${h.name}`}>
              {h.name}
            </button>
          </h3>
          <p className={styles.cardWhat}>{isAutomatic(h) ? `${describeTarget(h, timeFormat)} · ${describeSchedule(h)}` : describeSchedule(h)}</p>
        </div>
        {paused && <span className={styles.pausedTag}>Paused</span>}
      </header>
      <p className={styles.cardSource}>{describeSource(h)}</p>
      <div className={styles.cardBody}>
        <dl className={styles.figures}>
          <div>
            <dt>Streak</dt>
            <dd>
              {stats.streaks.current}
              <span className={styles.figureUnit}>{unit}</span>
            </dd>
          </div>
          <div>
            <dt>Best</dt>
            <dd>
              {stats.streaks.longest}
              <span className={styles.figureUnit}>{unit}</span>
            </dd>
          </div>
          <div className={styles.figureWide}>
            <dt>Last 30 days</dt>
            <dd className={styles.figureWords}>{keptLine(stats.last30)}</dd>
          </div>
        </dl>
        <CompactCalendar habit={h} weeks={stats.weeks} />
      </div>
      {suggestion && (
        <p className={styles.suggest}>
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            {suggestion.reason}{" "}
            <button type="button" className={styles.textButton} onClick={() => onConnect({ source: suggestion.source, metric: suggestion.metric })}>
              Let DoOrDie track this
            </button>
          </span>
        </p>
      )}
      <button type="button" className={styles.cardMore} onClick={onOpen} aria-label={`Journey of ${h.name}`}>
        Open journey <ArrowRight className="h-3.5 w-3.5" aria-hidden />
      </button>
    </article>
  );
}

/** Weekly and monthly consistency for every habit, side by side: rows on a phone, never a table to scroll sideways. */
function ConsistencyCompare({ habits, ctx, onOpen }: { habits: Habit[]; ctx: HabitContext; onOpen: (h: Habit) => void }) {
  const rows = useMemo(() => {
    const monthFrom = `${ctx.today.slice(0, 7)}-01`;
    return habits.map((h) => {
      const s = statsOf(h, ctx);
      return {
        habit: h,
        week: s.week,
        month: habitConsistency(h, ctx, monthFrom, ctx.today),
        last90: habitConsistency(h, ctx, addDays(ctx.today, -89), ctx.today),
        streaks: s.streaks,
      };
    });
  }, [habits, ctx]);
  const rate = (r: number | null) => (r === null ? "–" : `${Math.round(r * 100)}%`);
  return (
    <div className={styles.compare} data-testid="rhythm-compare">
      <p className={styles.compareNote}>Only days a habit was due count. Today counts once it&apos;s done.</p>
      <div className={styles.compareHead} aria-hidden>
        <span>Habit</span>
        <span>This week</span>
        <span>This month</span>
        <span>Last 90 days</span>
        <span>Streak · best</span>
      </div>
      <ul className={styles.compareRows}>
        {rows.map(({ habit, week, month, last90, streaks }) => (
          <li key={habit.id} className={styles.compareRow}>
            <button type="button" className={styles.compareName} onClick={() => onOpen(habit)}>
              {habit.name}
            </button>
            <span data-label="This week">{week.due ? `${week.kept}/${week.due}` : "–"}</span>
            <span data-label="This month">{rate(month.rate)}</span>
            <span data-label="Last 90 days">{rate(last90.rate)}</span>
            <span data-label="Streak · best">
              {streaks.current} · {streaks.longest} {streaks.unit === "week" ? "wk" : "d"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
