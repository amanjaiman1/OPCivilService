"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, Check, Droplets, ListChecks, Moon, Smile, Undo2 } from "lucide-react";
import type { QuickLogId, QuickLogOffer } from "@/lib/project-one/quick-log";
import { sleepChoices } from "@/lib/project-one/quick-log";
import { cn, formatHours } from "@/lib/utils";
import styles from "./project-one.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE — Quick Log, on the page
   A few buttons for what's recorded most, each changing the open draft
   and saying what it now holds ("Polity: 2h 30m"), with Undo. A second
   press of the same button within half a second is ignored, so a double
   tap counts once.
   Sleep and mood open a short choice first: nothing is assumed.
   The rules are lib/project-one/quick-log.ts.
   ════════════════════════════════════════════════════════════════ */

const ICON: Record<QuickLogId, typeof BookOpen> = { study: BookOpen, water: Droplets, sleep: Moon, mood: Smile, habit: ListChecks };
const MOODS = [
  { value: 1, label: "Drained" },
  { value: 2, label: "Low" },
  { value: 3, label: "Steady" },
  { value: 4, label: "Good" },
  { value: 5, label: "In flow" },
];
const LOCK_MS = 500;

export interface QuickResult {
  text: string;
  undo: () => void;
}

export function QuickLog({
  offers,
  subjects,
  subjectId,
  onSubject,
  habits,
  onStudy,
  onWater,
  onSleep,
  onMood,
  onHabit,
  mood,
}: {
  offers: QuickLogOffer[];
  subjects: { id: string; name: string }[];
  /** The subject a study press goes to: the last one studied, until another is picked. */
  subjectId: string | null;
  onSubject: (id: string) => void;
  /** Habits checked off by hand that are due and open. */
  habits: { id: string; name: string }[];
  onStudy: (subjectId: string) => QuickResult | null;
  onWater: () => QuickResult | null;
  onSleep: (hours: number) => QuickResult | null;
  onMood: (value: number) => QuickResult | null;
  onHabit: (habitId: string) => QuickResult | null;
  /** The mood the draft holds now, to show which is chosen. */
  mood: number;
}) {
  const [open, setOpen] = useState<QuickLogId | null>(null);
  const [result, setResult] = useState<QuickResult | null>(null);
  const lastPress = useRef<Partial<Record<QuickLogId, number>>>({});
  const subject = subjects.find((s) => s.id === subjectId) ?? null;

  // A result says what happened once; it goes after a while so the row stays calm.
  useEffect(() => {
    if (!result) return;
    const t = window.setTimeout(() => setResult(null), 9000);
    return () => window.clearTimeout(t);
  }, [result]);

  if (!offers.length) return null;

  const press = (id: QuickLogId, fn: () => QuickResult | null) => {
    const now = Date.now();
    if (now - (lastPress.current[id] ?? 0) < LOCK_MS) return;
    lastPress.current[id] = now;
    const r = fn();
    if (r) setResult(r);
    setOpen(null);
  };

  return (
    <section className={styles.section} aria-labelledby="day-quick-title" data-testid="day-quick-log">
      <div className={styles.sectionHead}>
        <h3 id="day-quick-title" className={styles.sectionTitle}>
          Quick log
        </h3>
        <p className={styles.sectionHint}>One tap adds to your entry. Nothing is saved until you finish.</p>
      </div>
      <div className={styles.chips}>
        {offers.map((o) => {
          const Icon = ICON[o.id];
          const picks = o.id === "sleep" || o.id === "mood" || (o.id === "habit" && habits.length > 1);
          const label = o.id === "study" && subject ? `+30 min ${subject.name}` : o.id === "habit" && habits.length === 1 ? `Check in: ${habits[0].name}` : o.label;
          return (
            <button
              key={o.id}
              type="button"
              className={styles.chip}
              aria-expanded={picks ? open === o.id : undefined}
              data-testid={`quick-${o.id}`}
              onClick={() => {
                if (picks) return setOpen((x) => (x === o.id ? null : o.id));
                if (o.id === "study" && subject) press("study", () => onStudy(subject.id));
                else if (o.id === "water") press("water", onWater);
                else if (o.id === "habit" && habits[0]) press("habit", () => onHabit(habits[0].id));
              }}
              disabled={o.id === "study" && !subject}
            >
              <span className={styles.chipIcon} aria-hidden>
                <Icon className="h-3.5 w-3.5" />
              </span>
              <span className="max-w-[14rem] truncate">{label}</span>
            </button>
          );
        })}
      </div>
      {offers.some((o) => o.id === "study") && subjects.length > 1 && (
        <label className="mt-2 inline-flex items-center gap-2 text-[0.76rem] text-paper/60">
          <span>Study goes to</span>
          <select
            value={subjectId ?? ""}
            onChange={(e) => onSubject(e.target.value)}
            className="field min-h-9 max-w-[14rem] rounded-full border border-line bg-card px-3 py-1 text-[0.78rem] font-semibold text-paper"
            aria-label="Subject for quick study time"
            data-testid="quick-study-subject"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {open === "sleep" && (
        <div className={styles.picker} role="group" aria-label="How long did you sleep?" data-testid="quick-sleep-picker">
          <p className="text-[0.84rem] font-semibold text-paper">How long did you sleep last night?</p>
          <div className={cn(styles.options, "mt-2")}>
            {sleepChoices().map((h) => (
              <button key={h} type="button" className={styles.option} onClick={() => press("sleep", () => onSleep(h))}>
                {formatHours(h)}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[0.72rem] text-paper/55">For bedtime and wake-up, open Life.</p>
        </div>
      )}
      {open === "mood" && (
        <div className={styles.picker} role="group" aria-label="How did the day feel?" data-testid="quick-mood-picker">
          <p className="text-[0.84rem] font-semibold text-paper">How did the day feel?</p>
          <div className={cn(styles.options, "mt-2")}>
            {MOODS.map((m) => (
              <button key={m.value} type="button" className={styles.option} aria-pressed={mood === m.value} onClick={() => press("mood", () => onMood(m.value))}>
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {open === "habit" && habits.length > 1 && (
        <div className={styles.picker} role="group" aria-label="Which habit did you do?" data-testid="quick-habit-picker">
          <p className="text-[0.84rem] font-semibold text-paper">Which habit did you do?</p>
          <div className={cn(styles.options, "mt-2")}>
            {habits.map((h) => (
              <button key={h.id} type="button" className={styles.option} onClick={() => press("habit", () => onHabit(h.id))}>
                {h.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {result && (
        <p className={styles.result} role="status" data-testid="quick-result">
          <Check className="h-4 w-4 shrink-0 text-positive" aria-hidden />
          <span className="min-w-0 flex-1">{result.text}</span>
          <button
            type="button"
            className="inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 text-[0.78rem] font-semibold text-accent hover:bg-accent/10"
            onClick={() => {
              result.undo();
              setResult(null);
            }}
            data-testid="quick-undo"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden /> Undo
          </button>
        </p>
      )}
    </section>
  );
}
