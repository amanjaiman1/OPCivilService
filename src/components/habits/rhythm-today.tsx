"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, Plus } from "lucide-react";
import type { Habit, ISODate } from "@/lib/types";
import { describeSource, habitMetric, isAutomatic, progressText, type HabitToday } from "@/lib/habit-engine";
import { EXAMPLE_HABITS, checkInOf, type Resting, type TodayRhythm } from "@/lib/rhythm";
import { Button } from "@/components/ui/button";
import { ShowMeHowButton } from "@/components/walkthrough/walkthrough-button";
import { cn, formatDate } from "@/lib/utils";
import { HABIT_ICONS, useTimeFormat } from "./habit-ui";
import { CheckButton, HabitGlyph, SourceLink, StatePill, Streak, rowStateOf } from "./rhythm-parts";
import { RhythmRing } from "./rhythm-ring";
import styles from "./rhythm.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — Today's Rhythm
   The page opens on today: the Rhythm Ring (done out of due), then
   what's still to do, each habit as it actually stands (ready for a
   check-in, not recorded yet, partly done, this week so far), what's
   already done, quietly, with a check-in still easy to take back, and
   the habits not asked of today (a rest day, paused, starting later).

   Only a habit you check off has a check button. One that reads your
   records points to where they're kept, so nothing is entered twice;
   one that also lets you mark it done yourself says so in words.
   ════════════════════════════════════════════════════════════════ */

export function RhythmHero({ empty, onNew }: { empty: boolean; onNew: () => void }) {
  return (
    <section className={styles.hero} aria-labelledby="rhythm-title">
      <div className={styles.heroText}>
        <h1 id="rhythm-title" className={styles.heroTitle}>
          My Habits
        </h1>
        <p className={styles.heroStatement}>Find your rhythm.</p>
        <p className={styles.heroLede}>Small actions. Repeated with purpose.</p>
        <div className={styles.heroActions}>
          {!empty && (
            <Button size="lg" onClick={onNew} className={styles.bigButton} data-testid="habit-new">
              <Plus className="h-[1.1rem] w-[1.1rem]" aria-hidden /> New habit
            </Button>
          )}
          <ShowMeHowButton />
        </div>
      </div>
      <RhythmWave className={styles.heroWave} />
    </section>
  );
}

/** Three quiet arcs, a pulse kept steady: the page's mark. Drawn once, never looping. */
function RhythmWave({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden>
      <path d="M8 84 C 32 84, 40 40, 64 40 S 96 84, 120 84 S 144 56, 152 56" className={styles.waveLine} pathLength={1} />
      <circle cx="64" cy="40" r="4.5" className={styles.waveDot} />
      <circle cx="120" cy="84" r="3.5" className={styles.waveDotSoft} />
      <circle cx="152" cy="56" r="3" className={styles.waveDotSoft} />
    </svg>
  );
}

/** An empty My Habits: one welcome, one action, and sentences to begin from that save nothing. */
export function RhythmFirst({ onStart, onExample }: { onStart: () => void; onExample: (text: string) => void }) {
  return (
    <section className={styles.first} aria-labelledby="rhythm-first-title" data-testid="rhythm-empty">
      <div className={styles.firstPulse} aria-hidden>
        <span />
        <span />
        <span />
      </div>
      <h2 id="rhythm-first-title" className={styles.firstTitle}>
        Consistency begins with one small action.
      </h2>
      <p className={styles.firstText}>Choose one thing you&apos;d like to do regularly. Where your records can show it, DoOrDie checks it for you.</p>
      <Button size="lg" onClick={onStart} className={styles.bigButton} data-testid="habit-first">
        <Plus className="h-[1.1rem] w-[1.1rem]" aria-hidden /> Build my first habit
      </Button>
      <div className={styles.examples}>
        <p className={styles.examplesLabel}>Or begin with one of these</p>
        <ul className={styles.exampleList}>
          {EXAMPLE_HABITS.map((e) => {
            const Icon = HABIT_ICONS.find((i) => i.id === e.icon)?.icon;
            return (
              <li key={e.template}>
                <button type="button" className={styles.example} onClick={() => onExample(e.text)} data-testid="habit-example">
                  {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden />}
                  <span>{e.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className={styles.examplesNote}>Choosing one fills in the Habit Studio. Nothing is saved until you finish.</p>
      </div>
    </section>
  );
}

export function TodayRhythmList({
  rhythm,
  fresh,
  today,
  onOpen,
  onToggle,
  highlight,
}: {
  rhythm: TodayRhythm;
  fresh: boolean;
  today: ISODate;
  onOpen: (h: Habit) => void;
  onToggle: (t: HabitToday) => void;
  highlight: string | null;
}) {
  const { summary } = rhythm;
  // A habit just checked off stays where it was a moment, its check drawn, before joining Done.
  const [settling, setSettling] = useState<Set<string>>(new Set());
  const timers = useRef(new Map<string, number>());
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  const toggle = (t: HabitToday) => {
    const willBeDone = !checkInOf(t).checked && !t.done;
    onToggle(t);
    if (!willBeDone) return;
    const id = t.habit.id;
    setSettling((s) => new Set(s).add(id));
    window.clearTimeout(timers.current.get(id));
    timers.current.set(
      id,
      window.setTimeout(() => {
        setSettling((s) => {
          const next = new Set(s);
          next.delete(id);
          return next;
        });
        timers.current.delete(id);
      }, 1400),
    );
  };
  const pending = rhythm.due.filter((t) => !t.done || settling.has(t.habit.id));
  const done = rhythm.done.filter((t) => !settling.has(t.habit.id));
  const line = summary.due
    ? summary.pending
      ? `${summary.pending} still to do. Habits that read your records update as you record.`
      : "Everything due today is done."
    : "Rest days and paused habits never break a streak.";

  return (
    <section className={styles.today} aria-labelledby="rhythm-today-title" data-testid="rhythm-today">
      <div className={styles.todayHead}>
        <div className={styles.ringBox} data-testid="rhythm-summary">
          <RhythmRing items={rhythm.due.map((t) => ({ id: t.habit.id, done: t.done, progress: t.progress }))} label={summary.due ? `${summary.done} of ${summary.due} habits done today` : "Nothing due today"} />
          <div className={styles.ringCenter} aria-hidden>
            {summary.due ? (
              <>
                <span className={styles.ringCount}>
                  {summary.done}
                  <span className={styles.ringOf}>/{summary.due}</span>
                </span>
                <span className={styles.ringWords}>today</span>
              </>
            ) : (
              <span className={styles.ringNone}>Rest</span>
            )}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className={styles.eyebrow}>Today · {formatDate(today)}</p>
          <h2 id="rhythm-today-title" className={styles.todayTitle}>
            {summary.due ? `${summary.done} of ${summary.due} done` : "Nothing due today"}
          </h2>
          <p className={styles.todayLine}>{line}</p>
        </div>
      </div>

      {fresh && (
        <p className={styles.fresh} data-testid="rhythm-fresh-start">
          <span className="font-semibold text-paper">A new day is another opportunity.</span> Continue at your own pace.
        </p>
      )}

      {pending.length > 0 && (
        <ul className={styles.rows} aria-label="Still to do today">
          {pending.map((t) => (
            <RhythmRow key={t.habit.id} t={t} onOpen={onOpen} onToggle={toggle} highlight={highlight === t.habit.id} settling={settling.has(t.habit.id)} />
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <div className={styles.doneGroup} data-testid="rhythm-done">
          <p className={styles.groupLabel}>
            <Check className="h-3.5 w-3.5" aria-hidden /> Done today · {done.length}
          </p>
          <ul className={styles.doneRows} aria-label="Done today">
            {done.map((t) => (
              <DoneRow key={t.habit.id} t={t} onOpen={onOpen} onToggle={onToggle} highlight={highlight === t.habit.id} />
            ))}
          </ul>
        </div>
      )}

      {rhythm.resting.length > 0 && <NotToday resting={rhythm.resting} onOpen={onOpen} highlight={highlight} />}
    </section>
  );
}

/** One habit still open today, as it actually stands, with the one thing to do about it. */
function RhythmRow({
  t,
  onOpen,
  onToggle,
  highlight,
  settling,
}: {
  t: HabitToday;
  onOpen: (h: Habit) => void;
  onToggle: (t: HabitToday) => void;
  highlight: boolean;
  settling: boolean;
}) {
  const timeFormat = useTimeFormat();
  const h = t.habit;
  const state = rowStateOf(t);
  const auto = isAutomatic(h);
  const { can, checked, settled } = checkInOf(t);
  const measured = auto || Boolean(t.week);
  // A bar only where a day fills up: an amount towards a target, or a week's count. A time or a limit is met or not.
  const filling = Boolean(t.week) || habitMetric(h).compare === "atLeast";
  const showCheck = can && !settled && (!t.day.done || checked);
  return (
    <li
      className={cn(styles.row, settling && styles.rowSettling)}
      data-testid="rhythm-row"
      data-habit-id={h.id}
      data-state={state}
      data-highlight={highlight ? "true" : undefined}
    >
      <HabitGlyph habit={h} done={t.done} />
      <div className={styles.rowBody}>
        <div className={styles.rowTop}>
          <button type="button" className={styles.rowName} onClick={() => onOpen(h)} aria-label={`Open habit: ${h.name}`}>
            {h.name}
          </button>
          <StatePill state={state} />
        </div>
        {measured && (
          <>
            <p className={styles.rowFigure}>{progressText(t, timeFormat)}</p>
            {filling && (
              <span className={styles.bar} aria-hidden>
                <span className={styles.barFill} style={{ transform: `scaleX(${Math.max(0, Math.min(1, t.progress))})` }} />
              </span>
            )}
          </>
        )}
        <p className={styles.rowMeta}>
          <span>{describeSource(h)}</span>
          <Streak current={t.streak} unit={t.streakUnit} />
        </p>
      </div>
      <div className={styles.rowAction}>
        {showCheck ? (
          <CheckButton name={h.name} checked={checked} hybrid={auto} onToggle={() => onToggle(t)} testId="habit-check" />
        ) : auto && !t.done && !settled ? (
          <SourceLink habit={h} primary />
        ) : settled ? (
          <button type="button" className={styles.textButton} onClick={() => onOpen(h)}>
            Corrected · open
          </button>
        ) : null}
      </div>
    </li>
  );
}

/** Done today: quiet, still readable, and a check-in still easy to take back. */
function DoneRow({ t, onOpen, onToggle, highlight }: { t: HabitToday; onOpen: (h: Habit) => void; onToggle: (t: HabitToday) => void; highlight: boolean }) {
  const timeFormat = useTimeFormat();
  const h = t.habit;
  const state = rowStateOf(t);
  const { can, checked, settled } = checkInOf(t);
  return (
    <li className={styles.doneRow} data-testid="rhythm-row" data-habit-id={h.id} data-state={state} data-highlight={highlight ? "true" : undefined}>
      <HabitGlyph habit={h} done size="sm" />
      <button type="button" className={styles.doneName} onClick={() => onOpen(h)} aria-label={`Open habit: ${h.name}`}>
        {h.name}
      </button>
      <span className={styles.doneFigure}>{progressText(t, timeFormat)}</span>
      <StatePill state={state} className={styles.donePill} />
      {can && checked && !settled ? (
        <CheckButton name={h.name} checked onToggle={() => onToggle(t)} testId="habit-check" />
      ) : (
        <span className={styles.doneSeal} aria-hidden>
          <Check className="h-3.5 w-3.5" />
        </span>
      )}
    </li>
  );
}

function NotToday({ resting, onOpen, highlight }: { resting: Resting[]; onOpen: (h: Habit) => void; highlight: string | null }) {
  return (
    <div className={styles.notToday} data-testid="rhythm-not-today">
      <p className={styles.groupLabel}>Not today</p>
      <ul className={styles.restList}>
        {resting.map((r) => (
          <li key={r.habit.id} data-testid="rhythm-rest" data-habit-id={r.habit.id} data-reason={r.reason} data-highlight={highlight === r.habit.id ? "true" : undefined}>
            <button type="button" className={styles.restItem} onClick={() => onOpen(r.habit)} aria-label={`Open habit: ${r.habit.name}`}>
              <span className={styles.restName}>{r.habit.name}</span>
              <span className={styles.restWhy}>
                {r.reason === "paused" ? "Paused" : r.reason === "starts" ? `Starts ${formatDate(r.next as string)}` : `Rest day${r.next ? ` · next ${dayName(r.next)}` : ""}`}
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function dayName(iso: ISODate): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" });
}
