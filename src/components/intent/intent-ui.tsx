"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  CalendarDays,
  Check,
  CircleCheck,
  Clock,
  Droplets,
  Dumbbell,
  Flag,
  Flame,
  Flower2,
  Footprints,
  HelpCircle,
  Info,
  Library,
  ListChecks,
  Moon,
  Newspaper,
  NotebookPen,
  PenLine,
  Repeat,
  Route,
  Smartphone,
  Sparkles,
  Sunrise,
  Target,
  TrendingUp,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { IconKey } from "@/lib/intent/capabilities";
import type { IntentAnswer, IntentResult } from "@/lib/intent/types";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — the pieces both forms share
   The intention box and what it understood, the one-question
   clarification, the template grid, a radio list of plain choices, and
   the note that says in one sentence how progress will move. Theme-aware
   through the app's semantic tokens only (accent, paper, line, card).
   ════════════════════════════════════════════════════════════════ */

export const INTENT_ICON: Record<IconKey, LucideIcon> = {
  clock: Clock,
  book: BookOpen,
  check: CircleCheck,
  repeat: Repeat,
  target: Target,
  trending: TrendingUp,
  list: ListChecks,
  flag: Flag,
  newspaper: Newspaper,
  notebook: NotebookPen,
  brain: Brain,
  flame: Flame,
  calendar: CalendarDays,
  moon: Moon,
  sunrise: Sunrise,
  dumbbell: Dumbbell,
  footprints: Footprints,
  droplets: Droplets,
  smartphone: Smartphone,
  route: Route,
  pen: PenLine,
  sparkles: Sparkles,
  lotus: Flower2,
  library: Library,
  award: Award,
  zap: Zap,
};

/** A value that settles a moment after it stops changing, for polite announcements. */
function useSettled<T>(value: T, ms = 700): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return settled;
}

/**
 * The intention box: one input, what the engine understood under it as
 * quiet checkmarks, and one question when it needs one. The understood
 * strip appears once and then only changes its words, so typing doesn't
 * set it flickering; screen readers hear a summary after typing pauses.
 */
export function IntentInput({
  id,
  label,
  placeholder,
  value,
  onChange,
  result,
  onAnswer,
  helper,
  autoFocus,
  heading,
  labelClassName,
  inputClassName,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  result: IntentResult | null;
  onAnswer: (clarifyId: string, answer: IntentAnswer, label: string) => void;
  helper?: string;
  autoFocus?: boolean;
  /** The question is the page's heading (the Goal Studio): the label sits inside an <h1>. */
  heading?: boolean;
  /** In place of the label's own type, for a page that sets it larger. */
  labelClassName?: string;
  /** Added to the input's classes. */
  inputClassName?: string;
}) {
  const reduce = useReducedMotion();
  const understood = result?.understood ?? [];
  const summary = useSettled(
    result?.clarify ? result.clarify.question : understood.length ? `Understood: ${understood.map((u) => u.label).join(", ")}` : "",
  );
  const describedBy = `${id}-understood`;
  const labelEl = (
    <label htmlFor={id} className={labelClassName ?? "mb-2 block text-[0.95rem] font-semibold tracking-snugg text-paper"}>
      {label}
    </label>
  );
  return (
    <div>
      {heading ? <h1 className="m-0">{labelEl}</h1> : labelEl}
      <div className="relative">
        {/* Above the field: some themes paint fields solid. */}
        <Sparkles className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-accent" aria-hidden />
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          maxLength={200}
          autoComplete="off"
          autoFocus={autoFocus}
          enterKeyHint="done"
          aria-describedby={describedBy}
          className={cn(
            "field min-h-12 w-full rounded-2xl border border-line bg-paper/[0.03] py-3 pl-10 pr-4 text-[0.95rem] text-paper placeholder:text-paper/40 transition-all focus:border-accent/60 focus:bg-card focus:outline-none focus:ring-4 focus:ring-accent/10",
            inputClassName,
          )}
        />
      </div>
      <div id={describedBy} className="min-h-[1.75rem] pt-2">
        {understood.length > 0 ? (
          <ul className="flex flex-wrap items-center gap-1.5" aria-label="What DoOrDie understood">
            {/* A new item fades in; none slides with `layout`. This sits inside
                a dialog, and a layout animation there kept the dialog from
                finishing its exit: it faded out but stayed over the page,
                invisible, taking every click (the same as the `layoutId`
                pill in Segmented, ui/misc.tsx). */}
            {understood.map((u) => (
              <motion.li
                key={u.key}
                initial={reduce ? false : { opacity: 0, y: 2 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="inline-flex items-center gap-1 rounded-full bg-positive/10 px-2.5 py-1 text-[0.74rem] font-semibold text-positive"
              >
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                {u.label}
              </motion.li>
            ))}
          </ul>
        ) : (
          helper && <p className="text-[0.76rem] text-paper/55">{helper}</p>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {summary}
      </p>
      <AnimatePresence initial={false}>
        {result?.clarify && (
          <motion.div
            key={result.clarify.id + result.clarify.question}
            initial={reduce ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <Clarify result={result} onAnswer={onAnswer} />
          </motion.div>
        )}
      </AnimatePresence>
      {result?.note && !result.clarify && (
        <p className="mt-1 flex items-start gap-1.5 text-[0.76rem] leading-relaxed text-paper/65">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
          {result.note}
        </p>
      )}
    </div>
  );
}

function Clarify({ result, onAnswer }: { result: IntentResult; onAnswer: (clarifyId: string, answer: IntentAnswer, label: string) => void }) {
  const c = result.clarify!;
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="mt-2 rounded-2xl border border-accent/25 bg-accent/[0.06] p-3.5">
      <p id={headingId} className="flex items-start gap-2 text-[0.84rem] font-semibold leading-snug text-paper">
        <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
        {c.question}
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {c.options.map((o) =>
          o.answer.href ? (
            <Link
              key={o.id}
              href={o.answer.href}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-accent/35 bg-card px-3.5 py-2 text-[0.8rem] font-semibold text-accent transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
            >
              {o.label}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          ) : (
            <button
              key={o.id}
              type="button"
              onClick={() => onAnswer(c.id, o.answer, o.label)}
              className="inline-flex min-h-10 items-center rounded-full border border-line bg-card px-3.5 py-2 text-left text-[0.8rem] font-semibold text-paper transition-colors hover:border-accent/45 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
            >
              {o.label}
            </button>
          ),
        )}
      </div>
    </section>
  );
}

export interface TemplateItem {
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
}

/**
 * Compact templates as pills that wrap: every label whole, at any width,
 * with no sideways scrolling. Each is a toggle button, so the chosen one is
 * announced; its hint is read out too, and shown on hover.
 */
export function TemplateGrid({
  items,
  selected,
  onSelect,
  label,
}: {
  items: TemplateItem[];
  selected: string | null;
  onSelect: (id: string) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {items.map(({ id, label: text, hint, icon: Icon }) => {
        const on = selected === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            title={hint}
            onClick={() => onSelect(id)}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.8rem] font-semibold transition-[border-color,background-color,color,transform] duration-200 active:scale-[0.97]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
              on ? "border-accent/50 bg-accent/10 text-accent" : "border-line bg-paper/[0.02] text-paper/80 hover:border-paper/25 hover:text-paper",
            )}
          >
            <Icon className="h-4 w-4 shrink-0 text-accent" aria-hidden />
            <span>{text}</span>
            {hint && <span className="sr-only">: {hint}</span>}
          </button>
        );
      })}
    </div>
  );
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
}

/** A radio group of plain choices, keyboard-navigable with the arrow keys as native radios are. */
export function ChoiceList<T extends string>({
  name,
  legend,
  value,
  onChange,
  choices,
  className,
  columns,
  error,
  describedBy,
  hint,
}: {
  name: string;
  legend: string;
  /** A line under the legend, such as a prompt to choose. */
  hint?: string;
  value: T | null;
  onChange: (v: T) => void;
  choices: Choice<T>[];
  className?: string;
  columns?: boolean;
  error?: string;
  describedBy?: string;
}) {
  const legendId = useId();
  return (
    <fieldset className={className} aria-describedby={describedBy}>
      <legend id={legendId} className="mb-2 text-[0.82rem] font-semibold text-paper">
        {legend}
        {hint && <span className="mt-0.5 block text-[0.74rem] font-medium text-accent">{hint}</span>}
      </legend>
      <div className={cn("grid gap-1.5", columns && "sm:grid-cols-2")}>
        {choices.map((c) => {
          const on = value === c.value;
          return (
            <label
              key={c.value}
              className={cn(
                "flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition-colors duration-150",
                "focus-within:ring-2 focus-within:ring-accent/45",
                on ? "border-accent/45 bg-accent/[0.07]" : "border-line hover:border-paper/25",
                c.disabled && "cursor-not-allowed opacity-50",
              )}
            >
              <input
                type="radio"
                name={name}
                value={c.value}
                checked={on}
                disabled={c.disabled}
                onChange={() => onChange(c.value)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--accent))]"
              />
              <span className="min-w-0">
                <span className="block text-[0.84rem] font-semibold text-paper">{c.label}</span>
                {c.hint && <span className="mt-0.5 block text-[0.72rem] leading-snug text-paper/60">{c.hint}</span>}
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="field-error mt-1.5 text-[0.72rem] font-medium text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/**
 * How progress moves, in one heading and one sentence. The icon is never
 * the only signal: the heading says it in words.
 */
export function TrackingNote({
  tone,
  heading,
  text,
  action,
  children,
}: {
  tone: "auto" | "self" | "steps" | "done";
  heading: string;
  text: string;
  action?: { label: string; href: string } | null;
  children?: React.ReactNode;
}) {
  const Icon = tone === "auto" ? CircleCheck : tone === "self" ? PenLine : tone === "steps" ? ListChecks : Flag;
  return (
    <div className={cn("rounded-2xl border p-3.5", tone === "auto" ? "border-positive/25 bg-positive/[0.06]" : "border-line bg-paper/[0.03]")}>
      <p className={cn("flex items-center gap-2 text-[0.86rem] font-semibold", tone === "auto" ? "text-positive" : "text-paper")}>
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        {heading}
      </p>
      <p className="mt-1 text-[0.8rem] leading-relaxed text-paper/75">{text}</p>
      {action && (
        <Link href={action.href} className="mt-2 inline-flex items-center gap-1 text-[0.76rem] font-semibold text-accent hover:underline">
          {action.label}
          <ArrowRight className="h-3 w-3" aria-hidden />
        </Link>
      )}
      {children}
    </div>
  );
}

/** "More options": a disclosure the form can open itself, to show a field that needs attention. */
export function MoreOptions({
  open,
  onToggle,
  summary,
  children,
}: {
  open: boolean;
  onToggle: (open: boolean) => void;
  summary: string;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const id = useId();
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <div className="rounded-2xl border border-line px-4">
      <button
        ref={ref}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => onToggle(!open)}
        className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left text-[0.84rem] font-semibold text-paper/85 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
      >
        <span>
          More options <span className="font-normal text-paper/50">{summary}</span>
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={reduce ? { duration: 0 } : { duration: 0.25 }} aria-hidden>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="m6 9 6 6 6-6" />
          </svg>
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            className="-mx-1 overflow-hidden px-1"
          >
            <div className="space-y-4 pb-4 pt-1">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
