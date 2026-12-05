"use client";

import { useEffect, useId, useRef, useState } from "react";
import { motion } from "framer-motion";
import { CalendarCheck2, CircleCheck, Flag, Lock, PenLine, Repeat, Route, Timer, TriangleAlert, type LucideIcon } from "lucide-react";
import { FLOW_EASE } from "@/components/flow/motion";
import { useMatchMedia } from "@/lib/hooks";
import type { DayPlan, Unplaced } from "@/lib/continuity/allocate";
import type { EligibleDay, Workload } from "@/lib/continuity/capacity";
import { EPSILON } from "@/lib/continuity/capacity";
import { MAX_DAY_MINUTES } from "@/lib/continuity/availability";
import type { PlanAlternative } from "@/lib/continuity/planner";
import { formatAmount, formatMinutes } from "@/lib/continuity/quantity";
import type { PlanTask } from "@/lib/continuity/work";
import { cn, fromISODate } from "@/lib/utils";
import styles from "./horizon.module.css";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — the planning experience's pieces
   Presentational: each shows what it is given and calls back; none
   writes. The capacity bar keeps recorded progress, time still to come
   and a hypothetical apart (solid, light, striped), with the words
   beside it, so a hypothetical is never shown as work done.
   ════════════════════════════════════════════════════════════════ */

export const dayName = (iso: string) => {
  const d = fromISODate(iso);
  return `${d.toLocaleDateString("en-GB", { weekday: "long" })} ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}`;
};
const shortDay = (iso: string) => {
  const d = fromISODate(iso);
  return `${d.toLocaleDateString("en-GB", { weekday: "short" })} ${d.getDate()}`;
};

/* ── the steps ─────────────────────────────────────────────── */

export const PLAN_STEPS = ["Your request", "Your time", "The plan", "Choices", "Review", "Saved"] as const;

export function StepTrail({ current, steps = PLAN_STEPS }: { current: number; steps?: readonly string[] }) {
  return (
    <ol className={styles.steps} aria-label="Steps">
      {steps.map((s, i) => (
        <li key={s} className={styles.step} data-state={i < current ? "done" : i === current ? "current" : "next"} aria-current={i === current ? "step" : undefined}>
          {i < current && <CircleCheck className="h-3 w-3" aria-hidden />}
          {s}
        </li>
      ))}
    </ol>
  );
}

/* ── the capacity bar ──────────────────────────────────────── */

/** Recorded progress (solid), the time to come (light, or striped when hypothetical), the shortfall (an outline), and the target's mark. */
export function CapacityBar({ workload: w, hypothetical = false, testId }: { workload: Workload; hypothetical?: boolean; testId?: string }) {
  const s = w.spec;
  const verified = Math.max(0, w.verified ?? 0);
  const time = Math.max(0, w.capacity.units ?? 0);
  const shortfall = Math.max(0, w.shortfall ?? 0);
  const scale = Math.max(w.target, verified + time, verified) || 1;
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / scale) * 100))}%`;
  const showTime = w.capacity.units !== null && w.status !== "achieved";
  const label = [
    `Recorded ${formatAmount(verified, s, "down")}`,
    showTime ? `${hypothetical ? "hypothetical time" : "your time"} ${formatAmount(time, s, "down")}` : "",
    shortfall > EPSILON ? `${formatAmount(shortfall, s, "up")} short` : "",
    `of ${formatAmount(w.target, s)}`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div className={styles.bar} data-testid={testId ?? "horizon-bar"} data-hypothetical={hypothetical ? "true" : "false"}>
      <div className={styles.track} role="img" aria-label={label}>
        <span className={styles.done} style={{ width: pct(verified) }} />
        {showTime && <span className={styles.time} data-hypothetical={hypothetical ? "true" : "false"} style={{ width: pct(Math.min(time, scale - verified)) }} />}
        {shortfall > EPSILON && <span className={styles.short} style={{ width: pct(shortfall) }} />}
        <span className={styles.target} style={{ left: pct(w.target) }} aria-hidden />
      </div>
      <ul className={styles.legend} aria-hidden>
        <li>
          <span className={styles.key} data-kind="done" />
          Recorded {formatAmount(verified, s, "down")}
        </li>
        {showTime && (
          <li>
            <span className={styles.key} data-kind={hypothetical ? "hypothetical" : "time"} />
            {hypothetical ? "Hypothetical time" : "Your time"} {formatAmount(time, s, "down")}
          </li>
        )}
        {shortfall > EPSILON && (
          <li>
            <span className={styles.key} data-kind="short" />
            Short {formatAmount(shortfall, s, "up")}
          </li>
        )}
        <li>Target {formatAmount(w.target, s)}</li>
      </ul>
    </div>
  );
}

/* ── time ──────────────────────────────────────────────────── */

const choiceWords = (m: number) => (m % 60 ? formatMinutes(m) : `${m / 60} ${m === 60 ? "hour" : "hours"}`);

/** Hours and minutes, typed; never more than 16 hours. `onChange(null)` clears it. */
export function MinutesInput({ label, value, onChange, testId }: { label: string; value: number | undefined; onChange: (minutes: number | null) => void; testId?: string }) {
  const id = useId();
  const box = useRef<HTMLFieldSetElement>(null);
  const [h, setH] = useState(value !== undefined ? String(Math.floor(value / 60)) : "");
  const [m, setM] = useState(value !== undefined ? String(value % 60) : "");
  const [problem, setProblem] = useState("");
  // Follows a change made elsewhere (a slider), but never while the student is typing in it.
  useEffect(() => {
    if (box.current?.contains(document.activeElement)) return;
    setH(value !== undefined ? String(Math.floor(value / 60)) : "");
    setM(value !== undefined ? String(value % 60) : "");
  }, [value]);
  const commit = (hh: string, mm: string) => {
    if (!hh.trim() && !mm.trim()) {
      setProblem("");
      onChange(null);
      return;
    }
    const hours = Number(hh || 0);
    const mins = Number(mm || 0);
    if (!Number.isFinite(hours) || !Number.isFinite(mins) || hours < 0 || mins < 0 || mins > 59) return setProblem("Use whole hours and 0 to 59 minutes.");
    const total = Math.round(hours * 60 + mins);
    if (total > MAX_DAY_MINUTES) return setProblem("More than 16 hours in a day can't be planned here.");
    setProblem("");
    onChange(total);
  };
  return (
    <fieldset ref={box} className="grid gap-1.5" data-testid={testId}>
      <legend className={styles.field}>{label}</legend>
      <div className={styles.timeInput}>
        <label className={styles.field} htmlFor={`${id}-h`}>
          Hours
          <input
            id={`${id}-h`}
            type="number"
            inputMode="numeric"
            min={0}
            max={16}
            value={h}
            onChange={(e) => {
              setH(e.target.value);
              commit(e.target.value, m);
            }}
            data-testid={testId ? `${testId}-hours` : undefined}
          />
        </label>
        <label className={styles.field} htmlFor={`${id}-m`}>
          Minutes
          <input
            id={`${id}-m`}
            type="number"
            inputMode="numeric"
            min={0}
            max={59}
            step={5}
            value={m}
            onChange={(e) => {
              setM(e.target.value);
              commit(h, e.target.value);
            }}
            data-testid={testId ? `${testId}-minutes` : undefined}
          />
        </label>
      </div>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </fieldset>
  );
}

/** Large time choices: editable starting points, never limits. */
export function TimeChoices({
  options,
  value,
  onChoose,
  onSkip,
  onPreset,
  skipLabel = "Skip",
  customLabel = "Choose my time",
  label,
  testId = "horizon-time",
}: {
  options: number[];
  value: number | undefined;
  onChoose: (minutes: number) => void;
  /** LUCID: one of the large choices was pressed (not typed): the question is answered. */
  onPreset?: (minutes: number) => void;
  onSkip?: () => void;
  skipLabel?: string;
  customLabel?: string;
  label: string;
  testId?: string;
}) {
  const [custom, setCustom] = useState(value !== undefined && !options.includes(value));
  return (
    <div className="grid gap-2" data-testid={testId}>
      <div className={styles.choices} role="group" aria-label={label}>
        {options.map((m) => (
          <button key={m} type="button" className={styles.choice} aria-pressed={!custom && value === m} onClick={() => (setCustom(false), onChoose(m), onPreset?.(m))} data-testid={`${testId}-${m}`}>
            {choiceWords(m)}
          </button>
        ))}
        <button type="button" className={styles.choice} aria-pressed={custom} aria-expanded={custom} onClick={() => setCustom((c) => !c)} data-testid={`${testId}-custom`}>
          {customLabel}
        </button>
        {onSkip && (
          <button type="button" className={styles.choice} onClick={onSkip} data-testid={`${testId}-skip`}>
            {skipLabel}
          </button>
        )}
      </div>
      {custom && <MinutesInput label="Your time" value={value} onChange={(m) => m !== null && onChoose(m)} testId={`${testId}-input`} />}
    </div>
  );
}

/**
 * "How long does a revision usually take you?": common values to pick, or the student's own. Never assumed.
 * LUCID: a time typed under "Other" is used once the student says so ("Use 40 min"), so the question
 * doesn't move on after the first digit.
 */
export function EstimatePrompt({ question, value, onChange, options = [15, 25, 30, 45, 60, 90], testId, children }: { question: string; value: number | undefined; onChange: (m: number) => void; options?: number[]; testId: string; children?: React.ReactNode }) {
  const [custom, setCustom] = useState(value !== undefined && !options.includes(value));
  const [draft, setDraft] = useState<number | null>(null);
  return (
    <div className="grid gap-2" data-testid={testId}>
      <p className={styles.cardText}>{question}</p>
      {children}
      <div className={styles.chips} role="group" aria-label={question}>
        {options.map((m) => (
          <button key={m} type="button" className={styles.chip} aria-pressed={!custom && value === m} onClick={() => (setCustom(false), onChange(m))} data-testid={`${testId}-${m}`}>
            {formatMinutes(m)}
          </button>
        ))}
        <button type="button" className={styles.chip} aria-pressed={custom} onClick={() => setCustom((c) => !c)} data-testid={`${testId}-other`}>
          Other
        </button>
      </div>
      {custom && (
        <div className="grid justify-items-start gap-2">
          <MinutesInput label="Time for one" value={value} onChange={(m) => setDraft(m && m > 0 ? m : null)} testId={`${testId}-input`} />
          <button type="button" className={styles.chip} disabled={!draft} onClick={() => draft && onChange(draft)} data-testid={`${testId}-use`}>
            {draft ? `Use ${formatMinutes(draft)}` : "Type a time first"}
          </button>
        </div>
      )}
    </div>
  );
}

/* ── the plan ──────────────────────────────────────────────── */

const KIND_ICON: Record<PlanTask["kind"], LucideIcon> = { revision: Repeat, planned: Route, topic: PenLine };

function slotMeta(task: PlanTask, date: string, fixed: boolean): string {
  const parts: string[] = [];
  if (fixed) parts.push("planned by you for this day");
  else if (task.kind === "revision" && task.revisionDue) parts.push(task.revisionDue < date ? `due since ${shortDay(task.revisionDue)}` : "due this day");
  else if (task.plan?.targetDate && task.plan.targetDate !== date) parts.push(`moves from ${shortDay(task.plan.targetDate)}`);
  else if (task.plan && !task.plan.targetDate) parts.push("on this week's plan, no date yet");
  if (task.kind === "topic") parts.push(task.reason.replace(/\.$/, ""));
  if (task.estimate) parts.push(task.estimate.provenance === "recorded" ? `${formatMinutes(task.estimate.minutes)}, from your journal` : `${formatMinutes(task.estimate.minutes)}, your estimate`);
  return parts.join(" · ");
}

export function DayList({ days, today, testId = "horizon-days" }: { days: DayPlan[]; today: string; testId?: string }) {
  return (
    <ol className={styles.days} data-testid={testId}>
      {days.map((d) => (
        <DayRow key={d.day.date} day={d} today={today} />
      ))}
    </ol>
  );
}

function DayRow({ day: d, today }: { day: DayPlan; today: string }) {
  const known = d.day.minutes !== null;
  const reduce = useMatchMedia("(prefers-reduced-motion: reduce)");
  return (
    <li className={styles.day} data-today={d.day.date === today ? "true" : "false"} data-testid="horizon-day" data-date={d.day.date}>
      <div className={styles.dayHead}>
        <span className={styles.dayName}>{d.day.date === today ? `Today, ${dayName(d.day.date)}` : dayName(d.day.date)}</span>
        <span className={styles.dayTime}>{known ? `${formatMinutes(d.day.minutes!, "down")} · ${d.left !== null ? `${formatMinutes(d.left, "down")} free` : ""}` : "No time given"}</span>
      </div>
      {d.slots.length ? (
        <ul className={styles.slots}>
          {d.slots.map((s, i) => {
            const Icon = s.fixed ? Lock : KIND_ICON[s.task.kind];
            return (
              // LUCID: the day's work arrives in its order, 30 ms apart (opacity and a 4 px rise); a slot already on screen stays still.
              <motion.li
                key={s.task.id}
                initial={reduce ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(i, 6) * 0.03, ease: FLOW_EASE }}
                className={styles.slot}
                data-testid="horizon-slot"
                data-kind={s.task.kind}
                data-fixed={s.fixed ? "true" : "false"}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                <span>
                  <span className={styles.slotTitle}>{s.task.title}</span>
                  <span className={styles.slotMeta}>{slotMeta(s.task, s.date, s.fixed)}</span>
                </span>
                <span className={styles.slotMinutes}>{s.minutes !== null ? formatMinutes(s.minutes) : "time?"}</span>
              </motion.li>
            );
          })}
        </ul>
      ) : (
        <p className={styles.fine}>{known ? "Nothing planned: the time is free." : "Tell Echo your time for this day to plan it."}</p>
      )}
    </li>
  );
}

const UNPLACED: Record<Unplaced["reason"], string> = {
  noEstimate: "needs an estimate",
  noTime: "doesn't fit in the time you gave",
  tooLong: "longer than any of your days",
  dayUnavailable: "planned for a day you have no time",
};

export function UnplacedList({ items, testId = "horizon-unplaced" }: { items: Unplaced[]; testId?: string }) {
  if (!items.length) return null;
  return (
    <ul className={styles.list} data-testid={testId}>
      {items.map((u) => (
        <li key={u.task.id} data-reason={u.reason}>
          <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
          <span>
            <strong>{u.task.title}</strong>: {UNPLACED[u.reason]}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function DeferredList({ tasks }: { tasks: PlanTask[] }) {
  if (!tasks.length) return null;
  return (
    <ul className={styles.list} data-testid="horizon-deferred">
      {tasks.map((t) => (
        <li key={t.id}>
          <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            <strong>{t.title}</strong>: {t.reason}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ── alternatives ──────────────────────────────────────────── */

const ALT_ICON: Record<PlanAlternative["id"], LucideIcon> = { keep: Flag, workload: Route, target: PenLine, deadline: CalendarCheck2, none: CircleCheck };

export function Alternatives({ alternatives, chosen, onChoose }: { alternatives: PlanAlternative[]; chosen: PlanAlternative["id"]; onChoose: (id: PlanAlternative["id"]) => void }) {
  const name = useId();
  return (
    <fieldset className={styles.alts} data-testid="horizon-alternatives">
      <legend className={styles.eyebrow}>Your choices</legend>
      {alternatives.map((a) => {
        const Icon = ALT_ICON[a.id];
        return (
          <label key={a.id} className={styles.alt} data-testid="horizon-alternative" data-alt={a.id}>
            <input type="radio" name={name} value={a.id} checked={chosen === a.id} onChange={() => onChoose(a.id)} />
            <span className={cn(styles.altLabel, "inline-flex items-center gap-1.5")}>
              <Icon className="h-3.5 w-3.5" aria-hidden />
              {a.label}
              {a.separate && <span className={styles.tag}>approved on its own</span>}
            </span>
            <span className={styles.altText}>{a.summary}</span>
            {a.detail.map((d) => (
              <span key={d} className={styles.altText}>
                {d}
              </span>
            ))}
          </label>
        );
      })}
    </fieldset>
  );
}

/* ── a few figures ─────────────────────────────────────────── */

export function Figures({ items, testId = "horizon-figures" }: { items: { label: string; value: string }[]; testId?: string }) {
  return (
    <dl className={styles.figures} data-testid={testId}>
      {items.map((f) => (
        <div key={f.label} className={styles.figure}>
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Verdict({ fits, children, testId = "horizon-verdict" }: { fits: boolean; children: React.ReactNode; testId?: string }) {
  return (
    <p className={styles.verdict} data-fits={fits ? "true" : "false"} data-testid={testId} role="status">
      {fits ? <CircleCheck className="h-4 w-4 text-positive" aria-hidden /> : <Timer className="h-4 w-4 text-warning" aria-hidden />}
      <span>{children}</span>
    </p>
  );
}

export type { EligibleDay };
