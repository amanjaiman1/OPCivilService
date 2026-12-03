"use client";

import { useCallback, useId, useMemo, useRef, useState } from "react";
import { useChronicle } from "@/lib/store";
import type { Habit, HabitCategory, HabitMetric, HabitSource } from "@/lib/types";
import { HABIT_METRICS, habitStreaks, isPausedNow, recentDays, suggestConnection, todayHabits, type HabitPreset, type MetricDef } from "@/lib/habit-engine";
import { habitCapability } from "@/lib/intent/capabilities";
import {
  allowsWeeklyTotal,
  amountRange,
  applyInput,
  blankHabitPlan,
  habitPlanFromIntent,
  habitTemplates,
  metricOfPlan,
  metricsFor,
  planFromHabit,
  planFromPreset,
  planToInput,
  startAmount,
  targetWords,
  validateHabitPlan,
  type AutoSource,
  type HabitMode,
  type HabitPlan,
  type HabitPlanErrors,
  type HabitPlanField,
} from "@/lib/intent/habit-adapter";
import { resolveIntent } from "@/lib/intent/recognize";
import type { IntentAnswer } from "@/lib/intent/types";
import { normalizeWeekStart } from "@/lib/roadmap";
import { formatClock } from "@/lib/sleep";
import { INTENT_ICON } from "@/components/intent/intent-ui";
import { HABIT_ICONS, useHabitContext, useTimeFormat } from "./habit-ui";

/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — the habit being decided
   The INTENT form's state and rules, as the old habit dialog had them
   (Project INTENT), now for the Habit Studio: a sentence read by the
   INTENT Engine (lib/intent/recognize.ts) into a plan
   (lib/intent/habit-adapter.ts), templates, one clarifying question,
   fields set by hand that a later sentence never overwrites, and a
   preview that runs the Habit Engine on the plan against this account's
   real records. Nothing is saved here: Finish is use-habit-saver.ts.

   Editing keeps everything: id, streaks, check-offs, corrections,
   pauses and the day records count from. Nothing switches to automatic
   unless the student chooses it.
   ════════════════════════════════════════════════════════════════ */

const metricDef = (id: HabitMetric): MetricDef => HABIT_METRICS.find((m) => m.id === id) ?? HABIT_METRICS[0];

/** The order the Studio takes the student to a field that needs fixing. */
const FIELD_ORDER: (keyof HabitPlanErrors)[] = ["name", "subject", "amount", "schedule", "days", "countFrom"];

export interface HabitDraftInit {
  /** Edit this habit; otherwise a new one. */
  habit: Habit | null;
  /** Start a new habit from a ready-made one. */
  preset?: HabitPreset | null;
  /** Open an existing habit you check off, ready to read a source instead. */
  connect?: { source: HabitSource; metric: HabitMetric } | null;
  /** Start a new habit from this sentence (`?intent=`, or an example). */
  intent?: string;
}

function initialPlan(init: HabitDraftInit, today: string, dailyHourTarget: number, intentCtx: Parameters<typeof resolveIntent>[2]) {
  const { habit, preset, connect, intent } = init;
  if (habit) {
    const p = planFromHabit(habit, today, dailyHourTarget);
    if (connect && connect.source !== "manual") {
      const m = metricDef(connect.metric);
      // Connected later: its check-offs so far keep counting, as before.
      return {
        text: "",
        templateId: null,
        plan: { ...p, mode: "records" as HabitMode, alsoManual: true, source: connect.source as AutoSource, metric: m.id, amount: String(startAmount(m, dailyHourTarget)), countFrom: habit.createdOn },
      };
    }
    return { text: "", templateId: null, plan: p };
  }
  const start = intent?.trim() ?? "";
  const base = preset ? planFromPreset(preset, today, dailyHourTarget) : blankHabitPlan(today, dailyHourTarget);
  return {
    text: start,
    templateId: preset ? (habitTemplates({ dailyHourTarget }).find((t) => t.preset.key === preset.key)?.id ?? null) : null,
    plan: start ? habitPlanFromIntent(resolveIntent(start, {}, intentCtx), base, new Set()) : base,
  };
}

export function useHabitDraft(init: HabitDraftInit, { ignoreIds = [] as string[] } = {}) {
  const habits = useChronicle((s) => s.habits);
  const subjects = useChronicle((s) => s.subjects);
  const dailyHourTarget = useChronicle((s) => s.profile.dailyHourTarget);
  const weekStart = normalizeWeekStart(useChronicle((s) => s.profile.weekStart));
  const ctx = useHabitContext();
  const timeFormat = useTimeFormat();
  const today = ctx.today;
  const formId = useId();
  const habit = init.habit;
  const editing = Boolean(habit);

  const intentCtx = useMemo(
    () => ({ entity: "habit" as const, today, subjects: subjects.map((s) => ({ id: s.id, name: s.name })), dailyHourTarget, timeFormat }),
    [today, subjects, dailyHourTarget, timeFormat],
  );

  // As the Studio opens: from the habit, the sentence, the template, or nothing.
  const opened = useRef<ReturnType<typeof initialPlan> | null>(null);
  if (!opened.current) opened.current = initialPlan(init, today, dailyHourTarget, intentCtx);
  const first = opened.current;

  const [text, setText] = useState(first.text);
  const [answers, setAnswers] = useState<Record<string, IntentAnswer>>({});
  const [plan, setPlan] = useState<HabitPlan>(first.plan);
  const [explicit, setExplicit] = useState<Set<HabitPlanField>>(
    () => new Set<HabitPlanField>(editing ? ["name", "mode", "amount", "clock", "subjectId", "scheduleKind", "days", "timesPerWeek", "category", "icon"] : []),
  );
  const [templateId, setTemplateId] = useState<string | null>(first.templateId);
  const [custom, setCustom] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(Boolean(init.connect));
  const [moreOpen, setMoreOpen] = useState(Boolean(init.connect) || Boolean(habit && (habit.remindAt || isPausedNow(habit, today) || habit.description)));

  const result = useMemo(() => (!editing && text.trim() ? resolveIntent(text, answers, intentCtx) : null), [editing, text, answers, intentCtx]);
  const m = metricOfPlan(plan);
  const cap = habitCapability(m.id);
  const records = plan.mode === "records";
  const ignore = useMemo(() => new Set([habit?.id, ...ignoreIds].filter(Boolean) as string[]), [habit?.id, ignoreIds]);
  const others = useMemo(() => habits.filter((h) => !ignore.has(h.id)), [habits, ignore]);
  const errors = validateHabitPlan(plan, others, today);
  const shown: HabitPlanErrors = submitted ? errors : {};
  const hasSuggestion = editing || Boolean(text.trim()) || templateId !== null || custom;
  const subjectName = subjects.find((s) => s.id === plan.subjectId)?.name;
  const fmtTime = useCallback((hhmm: string) => formatClock(hhmm, timeFormat), [timeFormat]);
  const range = amountRange(plan);
  const weeklyTotal = plan.scheduleKind === "weeklyTotal";
  const target = targetWords(plan, fmtTime);
  const valid = hasSuggestion && Object.keys(errors).length === 0;

  const mark = useCallback((...f: HabitPlanField[]) => setExplicit((s) => new Set([...s, ...f])), []);
  const set = useCallback(
    <K extends keyof HabitPlan>(key: K, value: HabitPlan[K]) => {
      setPlan((p) => ({ ...p, [key]: value }));
      mark(key);
    },
    [mark],
  );

  function applyText(next: string, nextAnswers: Record<string, IntentAnswer>) {
    setText(next);
    setTemplateId(null);
    setCustom(false);
    if (!next.trim()) return;
    const r = resolveIntent(next, nextAnswers, intentCtx);
    setPlan((p) => habitPlanFromIntent(r, p, explicit));
  }

  function answer(clarifyId: string, a: IntentAnswer) {
    if (a.text) {
      setAnswers({});
      applyText(a.text, {});
      return;
    }
    const next = { ...answers, [clarifyId]: a };
    setAnswers(next);
    applyText(text, next);
  }

  function pickTemplate(id: string) {
    setText("");
    setAnswers({});
    setExplicit(new Set());
    if (id === "custom") {
      setTemplateId("custom");
      setCustom(true);
      setPlan({ ...blankHabitPlan(today, dailyHourTarget), category: "Other" });
      window.setTimeout(() => document.getElementById(`${formId}-name`)?.focus(), 30);
      return;
    }
    const t = habitTemplates({ dailyHourTarget }).find((x) => x.id === id);
    if (!t) return;
    setTemplateId(id);
    setPlan(planFromPreset(t.preset, today, dailyHourTarget));
  }

  // Switching what's measured resets what only made sense for the old one.
  function chooseMetric(id: HabitMetric) {
    setPlan((p) => {
      const next = metricDef(id);
      return {
        ...p,
        mode: "records",
        source: next.source === "manual" ? p.source : (next.source as AutoSource),
        metric: id,
        amount: String(startAmount(next, dailyHourTarget) / (habitCapability(id).displayScale ?? 1)),
        clock: next.unit === "time" ? (id === "bedtimeBy" ? "23:00" : "06:30") : p.clock,
        subjectId: next.needsSubject || next.subjectFilter ? p.subjectId : "",
        scheduleKind: p.scheduleKind === "weeklyTotal" && !allowsWeeklyTotal(next) ? "daily" : p.scheduleKind,
      };
    });
    mark("mode", "metric", "amount");
  }
  function chooseSource(source: AutoSource) {
    if (source === plan.source && plan.mode === "records") return;
    chooseMetric(metricsFor(source)[0].id);
  }
  function chooseMode(mode: HabitMode) {
    setPlan((p) => ({ ...p, mode, scheduleKind: mode === "self" && p.scheduleKind === "weeklyTotal" ? "daily" : p.scheduleKind }));
    mark("mode");
  }
  /** Revision as the category of a new habit not yet set otherwise: kept by revision itself, as before. */
  function chooseCategory(category: HabitCategory) {
    if (category === "Revision" && !editing && !explicit.has("mode") && plan.mode === "self") {
      setPlan((p) => ({ ...p, category, mode: "records", source: "revision", metric: "revisionPasses", amount: "1" }));
      mark("category");
      return;
    }
    set("category", category);
  }

  // For an existing habit you check off: a record you keep could check it off instead.
  const suggestion = useMemo(() => {
    if (!habit || plan.mode !== "self" || (habit.source !== undefined && habit.source !== "manual")) return null;
    return suggestConnection({ ...habit, name: plan.name || habit.name });
  }, [habit, plan.mode, plan.name]);
  function connectRecords() {
    if (!suggestion || !habit) return;
    const next = metricDef(suggestion.metric);
    setPlan((p) => ({
      ...p,
      mode: "records",
      alsoManual: true,
      source: suggestion.source as AutoSource,
      metric: next.id,
      amount: String(startAmount(next, dailyHourTarget) / (habitCapability(next.id).displayScale ?? 1)),
      countFrom: habit.createdOn,
    }));
    mark("mode");
  }

  // The engine, run on the plan as it stands, against this account's records.
  const preview = useMemo(() => {
    const input = planToInput(plan);
    const base: Habit = habit ?? { id: "preview", name: input.name || "New habit", createdOn: today, log: {}, cadence: "daily" };
    const h = applyInput(base, { ...input, name: input.name || base.name, schedule: input.schedule });
    if (records && m.unit !== "time" && !Number.isFinite(Number(plan.amount))) return null;
    return { habit: h, item: todayHabits([h], ctx)[0] ?? null, days: recentDays(h, ctx, 14), streak: habitStreaks(h, ctx) };
  }, [plan, habit, ctx, today, records, m.unit]);
  const streakBefore = useMemo(() => (habit ? habitStreaks(habit, ctx) : null), [habit, ctx]);

  const templates = useMemo(() => {
    const names = new Set(habits.filter((h) => !h.archived).map((h) => h.name.toLowerCase()));
    return [
      ...habitTemplates({ dailyHourTarget })
        .filter((t) => !names.has(t.preset.name.toLowerCase()))
        .map((t) => ({ id: t.id, label: t.label, icon: HABIT_ICONS.find((i) => i.id === t.icon)?.icon ?? INTENT_ICON.check })),
      { id: "custom", label: "Something else", icon: INTENT_ICON.sparkles },
    ];
  }, [habits, dailyHourTarget]);

  const scheduleChoices = [
    { value: "daily" as const, label: "Every day" },
    { value: "weekdays" as const, label: "Selected days", hint: "Rest days never break a streak." },
    { value: "weekly" as const, label: "A few days each week", hint: "Any days you like. The streak counts weeks." },
    ...(records && allowsWeeklyTotal(m)
      ? [{ value: "weeklyTotal" as const, label: "A total each week", hint: `The week's ${cap.unit.many || "amount"} add up to the target, on any days.` }]
      : []),
  ];
  const order = Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);

  // What there is to lose by leaving.
  const startInput = useMemo(() => JSON.stringify({ ...planToInput(first.plan), paused: first.plan.paused }), [first]);
  // A new habit: anything typed, chosen or set since it opened (a Studio opened on an example, untouched, has nothing to lose).
  const dirty = editing
    ? JSON.stringify({ ...planToInput(plan), paused: plan.paused }) !== startInput
    : text !== first.text || templateId !== first.templateId || custom || explicit.size > 0;

  /** Finish's first step: everything needed is there, or the Studio takes the student to what isn't. */
  function check(): boolean {
    setSubmitted(true);
    if (!hasSuggestion) {
      document.getElementById(`${formId}-intent`)?.focus();
      return false;
    }
    const firstError = FIELD_ORDER.find((k) => errors[k]);
    if (firstError) {
      // The fields under More options open to show what needs fixing.
      if (firstError === "countFrom" || (firstError === "subject" && !m.needsSubject)) setMoreOpen(true);
      window.setTimeout(() => {
        const el = document.getElementById(`${formId}-${firstError}`);
        el?.scrollIntoView({ block: "center" });
        el?.focus({ preventScroll: true });
      }, 40);
      return false;
    }
    return true;
  }

  return {
    formId,
    habit,
    editing,
    today,
    ctx,
    timeFormat,
    fmtTime,
    text,
    result,
    plan,
    setPlan,
    set,
    mark,
    m,
    cap,
    records,
    errors,
    shown,
    submitted,
    hasSuggestion,
    valid,
    subjectName,
    subjects,
    range,
    weeklyTotal,
    target,
    templates,
    templateId,
    scheduleChoices,
    order,
    preview,
    streakBefore,
    suggestion,
    trackingOpen,
    setTrackingOpen,
    moreOpen,
    setMoreOpen,
    dirty,
    initialPlan: first.plan,
    applyText: (v: string) => applyText(v, answers),
    answer,
    pickTemplate,
    chooseMetric,
    chooseSource,
    chooseMode,
    chooseCategory,
    connectRecords,
    check,
  };
}

export type HabitDraft = ReturnType<typeof useHabitDraft>;
