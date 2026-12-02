"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { useChronicle } from "@/lib/store";
import type { Habit, HabitCategory, HabitMetric, HabitSource } from "@/lib/types";
import {
  HABIT_METRICS,
  SOURCE_LABEL,
  describeSchedule,
  describeTarget,
  habitStreaks,
  isPausedNow,
  progressText,
  recentDays,
  suggestConnection,
  todayHabits,
  type HabitPreset,
  type MetricDef,
} from "@/lib/habit-engine";
import { habitCapability, habitCompletesText } from "@/lib/intent/capabilities";
import {
  HABIT_CATEGORIES,
  allowsWeeklyTotal,
  amountRange,
  applyInput,
  blankHabitPlan,
  habitPlanFromIntent,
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
  habitTemplates,
} from "@/lib/intent/habit-adapter";
import { resolveIntent } from "@/lib/intent/recognize";
import type { IntentAnswer } from "@/lib/intent/types";
import { normalizeWeekStart } from "@/lib/roadmap";
import { formatClock } from "@/lib/sleep";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/toast";
import { TimeField } from "@/components/sleep/time-field";
import { ChoiceList, INTENT_ICON, IntentInput, MoreOptions, TemplateGrid, TrackingNote } from "@/components/intent/intent-ui";
import { cn, formatDate } from "@/lib/utils";
import { DAY_LABEL, DAY_STYLE, HABIT_ICONS, useHabitContext, useTimeFormat } from "./habit-ui";

/* ════════════════════════════════════════════════════════════════
   BUILDING AND EDITING A HABIT (Project INTENT)
   A new habit starts from what the student wants to do consistently
   ("Study for 6 hours every day"), or a template. Where a record they
   already keep can check it off, that is chosen for them and said in one
   sentence; "Let me also mark it done myself" is the old hybrid, in
   words. The target reads as a sentence ("Wake up by 6:30 AM"), never as
   a stored number. A preview underneath runs the Habit Engine on the
   settings as they stand, against this account's real records.

   Editing keeps everything: id, streaks, check-offs, corrections, pauses
   and the day records count from. Nothing switches to automatic unless
   the student chooses it.
   ════════════════════════════════════════════════════════════════ */

const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const AUTO_SOURCES: { id: AutoSource; reads: string }[] = [
  { id: "journal", reads: "Study hours, subjects and finished topics" },
  { id: "life", reads: "Sleep, wake-up, exercise, walks, water, screen time" },
  { id: "revision", reads: "Topics you revise" },
  { id: "roadmap", reads: "Planned activities you finish" },
];

const metricDef = (id: HabitMetric): MetricDef => HABIT_METRICS.find((m) => m.id === id) ?? HABIT_METRICS[0];

const FIELD_ORDER: (keyof HabitPlanErrors)[] = ["name", "subject", "amount", "schedule", "days", "countFrom"];

export function HabitForm({
  open,
  onClose,
  habit,
  preset,
  connect,
  onSaved,
  intent,
}: {
  open: boolean;
  onClose: () => void;
  /** Edit this habit; otherwise a new one. */
  habit?: Habit | null;
  /** Start a new habit from a ready-made one. */
  preset?: HabitPreset | null;
  /** Open an existing manual habit ready to connect to a source. */
  connect?: { source: HabitSource; metric: HabitMetric } | null;
  onSaved?: (id: string) => void;
  /** Start a new habit from this sentence (from `?intent=`). */
  intent?: string;
}) {
  const habits = useChronicle((s) => s.habits);
  const subjects = useChronicle((s) => s.subjects);
  const dailyHourTarget = useChronicle((s) => s.profile.dailyHourTarget);
  const weekStart = normalizeWeekStart(useChronicle((s) => s.profile.weekStart));
  const addHabit = useChronicle((s) => s.addHabit);
  const updateHabit = useChronicle((s) => s.updateHabit);
  const deleteHabit = useChronicle((s) => s.deleteHabit);
  const setHabitPaused = useChronicle((s) => s.setHabitPaused);
  const toast = useToast();
  const ctx = useHabitContext();
  const timeFormat = useTimeFormat();
  const today = ctx.today;
  const formId = useId();
  const editing = Boolean(habit);

  const intentCtx = useMemo(
    () => ({ entity: "habit" as const, today, subjects: subjects.map((s) => ({ id: s.id, name: s.name })), dailyHourTarget, timeFormat }),
    [today, subjects, dailyHourTarget, timeFormat],
  );

  const [text, setText] = useState("");
  const [answers, setAnswers] = useState<Record<string, IntentAnswer>>({});
  const [plan, setPlan] = useState<HabitPlan>(() => blankHabitPlan(today, dailyHourTarget));
  const [explicit, setExplicit] = useState<Set<HabitPlanField>>(new Set());
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [custom, setCustom] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAnswers({});
    setSubmitted(false);
    setTrackingOpen(false);
    setCustom(false);
    if (habit) {
      const p = planFromHabit(habit, today, dailyHourTarget);
      const connected =
        connect && connect.source !== "manual"
          ? (() => {
              const m = metricDef(connect.metric);
              // Connected later: its check-offs so far keep counting, as before.
              return { ...p, mode: "records" as HabitMode, alsoManual: true, source: connect.source as AutoSource, metric: m.id, amount: String(startAmount(m, dailyHourTarget)), countFrom: habit.createdOn };
            })()
          : p;
      setText("");
      setPlan(connected);
      setExplicit(new Set<HabitPlanField>(["name", "mode", "amount", "clock", "subjectId", "scheduleKind", "days", "timesPerWeek", "category", "icon"]));
      setTemplateId(null);
      setMoreOpen(Boolean(habit.remindAt || isPausedNow(habit, today) || habit.description));
      setTrackingOpen(Boolean(connect));
    } else {
      const start = intent?.trim() ?? "";
      const base = preset ? planFromPreset(preset, today, dailyHourTarget) : blankHabitPlan(today, dailyHourTarget);
      setText(start);
      setPlan(start ? habitPlanFromIntent(resolveIntent(start, {}, intentCtx), base, new Set()) : base);
      setExplicit(new Set());
      setTemplateId(preset ? habitTemplates({ dailyHourTarget }).find((t) => t.preset.key === preset.key)?.id ?? null : null);
      setMoreOpen(false);
    }
    // Only when the form opens on something new.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, habit?.id, preset?.key, connect?.metric]);

  const result = useMemo(() => (!editing && text.trim() ? resolveIntent(text, answers, intentCtx) : null), [editing, text, answers, intentCtx]);
  const m = metricOfPlan(plan);
  const cap = habitCapability(m.id);
  const records = plan.mode === "records";
  const others = habits.filter((h) => h.id !== habit?.id);
  const errors = validateHabitPlan(plan, others, today);
  const shown: HabitPlanErrors = submitted ? errors : {};
  const hasSuggestion = editing || Boolean(text.trim()) || templateId !== null || custom;
  const subjectName = subjects.find((s) => s.id === plan.subjectId)?.name;
  const fmtTime = (hhmm: string) => formatClock(hhmm, timeFormat);
  const range = amountRange(plan);
  const mark = (...f: HabitPlanField[]) => setExplicit((s) => new Set([...s, ...f]));
  const set = <K extends keyof HabitPlan>(key: K, value: HabitPlan[K]) => {
    setPlan((p) => ({ ...p, [key]: value }));
    mark(key);
  };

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

  // For an existing habit you check off: a record you keep could check it off instead.
  const suggestion = useMemo(() => {
    if (!habit || plan.mode !== "self" || (habit.source !== undefined && habit.source !== "manual")) return null;
    return suggestConnection({ ...habit, name: plan.name || habit.name });
  }, [habit, plan.mode, plan.name]);

  // The engine, run on the settings as they stand.
  const preview = useMemo(() => {
    const input = planToInput(plan);
    const base: Habit = habit ?? { id: "preview", name: input.name || "New habit", createdOn: today, log: {}, cadence: "daily" };
    const h = applyInput(base, { ...input, name: input.name || base.name, schedule: input.schedule });
    if (records && m.unit !== "time" && !Number.isFinite(Number(plan.amount))) return null;
    return { habit: h, item: todayHabits([h], ctx)[0] ?? null, days: recentDays(h, ctx, 14), streak: habitStreaks(h, ctx) };
  }, [plan, habit, ctx, today, records, m.unit]);
  const streakBefore = useMemo(() => (habit ? habitStreaks(habit, ctx) : null), [habit, ctx]);

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setSubmitted(true);
    // Nothing chosen yet: the place to start is the sentence.
    if (!hasSuggestion) {
      document.getElementById(`${formId}-intent`)?.focus();
      return;
    }
    const first = FIELD_ORDER.find((k) => errors[k]);
    if (first) {
      if (first === "countFrom") setMoreOpen(true);
      window.setTimeout(() => document.getElementById(`${formId}-${first}`)?.focus(), 40);
      return;
    }
    const input = planToInput(plan);
    if (habit) {
      updateHabit(habit.id, input);
      if (plan.paused !== isPausedNow(habit, today)) setHabitPaused(habit.id, plan.paused);
      const before = planToInput(planFromHabit(habit, today, dailyHourTarget));
      const recount =
        before.source !== input.source ||
        before.metric !== input.metric ||
        before.target !== input.target ||
        before.subjectId !== input.subjectId ||
        before.countFrom !== input.countFrom ||
        JSON.stringify(before.schedule) !== JSON.stringify(input.schedule) ||
        before.allowManual !== input.allowManual;
      toast({
        title: "Habit updated",
        description: recount ? "Its days were worked out again from your records. Your check-offs and corrections are kept." : undefined,
      });
      onSaved?.(habit.id);
    } else {
      const id = addHabit(input);
      if (plan.paused) setHabitPaused(id, true);
      toast({
        title: `“${input.name}” created`,
        description: records
          ? `It updates from ${cap.module ?? SOURCE_LABEL[plan.source]}${input.allowManual ? ", and you can mark it done yourself" : ""}.`
          : "Check it off on the days it's due.",
        action: { label: "Undo", onClick: () => deleteHabit(id) },
      });
      onSaved?.(id);
    }
    onClose();
  }

  const templates = useMemo(() => {
    const names = new Set(habits.filter((h) => !h.archived).map((h) => h.name.toLowerCase()));
    return [
      ...habitTemplates({ dailyHourTarget })
        .filter((t) => !names.has(t.preset.name.toLowerCase()))
        .map((t) => ({ id: t.id, label: t.label, icon: HABIT_ICONS.find((i) => i.id === t.icon)?.icon ?? INTENT_ICON.check })),
      { id: "custom", label: "Something else", icon: INTENT_ICON.sparkles },
    ];
  }, [habits, dailyHourTarget]);

  const order = Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);
  const target = targetWords(plan, fmtTime);
  const weeklyTotal = plan.scheduleKind === "weeklyTotal";
  const scheduleChoices = [
    { value: "daily" as const, label: "Every day" },
    { value: "weekdays" as const, label: "Selected days", hint: "Rest days never break a streak." },
    { value: "weekly" as const, label: "A few days each week", hint: "Any days you like. The streak counts weeks." },
    ...(records && allowsWeeklyTotal(m) ? [{ value: "weeklyTotal" as const, label: "A total each week", hint: `The week's ${cap.unit.many || "amount"} add up to the target, on any days.` }] : []),
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit “${habit?.name}”` : "Build a habit"}
      description={
        editing
          ? "Changes apply to its whole history, worked out again from your records. Your check-offs and corrections stay."
          : "Say what you'd like to do consistently. DoOrDie checks it for you where it can."
      }
      className="sm:max-w-2xl"
      footer={
        <>
          {submitted && (!hasSuggestion || Object.keys(errors).length > 0) && (
            <p className="mr-auto text-xs text-danger" role="alert">
              {hasSuggestion ? "Fix the highlighted fields to save." : "Say what you'd like to do, or pick a suggestion."}
            </p>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId}>
            {editing ? "Save changes" : "Create habit"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-5">
        {!editing && (
          <section className="space-y-3">
            <IntentInput
              id={`${formId}-intent`}
              label="What would you like to do consistently?"
              placeholder="e.g. Study for 6 hours every day"
              value={text}
              onChange={(v) => applyText(v, answers)}
              result={result}
              onAnswer={(id, a) => answer(id, a)}
              helper="Type it in your own words, or start from a suggestion."
              autoFocus
            />
            {/* Suggestions while there's nothing typed; once there is, the sentence leads. */}
            {templates.length > 1 && !text.trim() && <TemplateGrid items={templates} selected={templateId} onSelect={pickTemplate} label="Suggested habits" />}
          </section>
        )}

        {editing && suggestion && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-accent/25 bg-accent/[0.06] p-3.5">
            <Sparkles className="h-4 w-4 shrink-0 text-accent" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-[0.84rem] font-semibold text-paper">Let DoOrDie track this for you</p>
              <p className="text-[0.76rem] text-paper/70">{suggestion.reason} Your check-offs so far keep counting.</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const next = metricDef(suggestion.metric);
                setPlan((p) => ({
                  ...p,
                  mode: "records",
                  alsoManual: true,
                  source: suggestion.source as AutoSource,
                  metric: next.id,
                  amount: String(startAmount(next, dailyHourTarget) / (habitCapability(next.id).displayScale ?? 1)),
                  countFrom: habit!.createdOn,
                }));
                mark("mode");
              }}
            >
              Use my records
            </Button>
          </div>
        )}

        {hasSuggestion && (
          <section aria-label={editing ? "The habit" : "Your habit"} className="space-y-5">
            <Field label="Habit name" hint="A short name you'll recognise at a glance." error={shown.name}>
              <Input
                id={`${formId}-name`}
                value={plan.name}
                maxLength={80}
                onChange={(e) => set("name", e.target.value)}
                placeholder="Name the habit"
                autoComplete="off"
              />
            </Field>

            {records && m.compare !== "check" && (
              <div className="space-y-3">
                {m.unit === "time" ? (
                  <div className="max-w-xs">
                    <TimeField
                      label={cap.verb}
                      value={plan.clock}
                      onChange={(v) => set("clock", v)}
                      format={timeFormat}
                      context={m.id === "bedtimeBy" ? "bed" : "wake"}
                      size="md"
                      sheetDescription={habitCompletesText(cap, target)}
                    />
                  </div>
                ) : (
                  <Field
                    label={weeklyTotal ? `${cap.verb.replace(/ at least$/, "")} in total each week` : cap.verb}
                    error={shown.amount}
                    hint={m.compare === "atMost" ? "A day at or under this counts." : undefined}
                  >
                    <UnitInput
                      id={`${formId}-amount`}
                      unit={Number(plan.amount) === 1 ? cap.unit.one : cap.unit.many}
                      type="number"
                      inputMode="decimal"
                      min={range.min}
                      max={range.max}
                      step={range.step}
                      value={plan.amount}
                      onChange={(e) => set("amount", e.target.value)}
                    />
                  </Field>
                )}
                {(m.needsSubject || m.subjectFilter) && (
                  <Field
                    label="Subject"
                    optional={!m.needsSubject}
                    hint={m.needsSubject ? "Only hours on this subject count." : "Leave it on any subject, or count one only."}
                    error={shown.subject}
                  >
                    <Select id={`${formId}-subject`} value={plan.subjectId} onChange={(e) => set("subjectId", e.target.value)} className="max-w-sm">
                      <option value="">{m.needsSubject ? "Choose a subject" : "Any subject"}</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
              </div>
            )}

            <div id={`${formId}-schedule`} tabIndex={-1} className="focus:outline-none">
              <ChoiceList
                name={`${formId}-how-often`}
                legend="How often?"
                hint={plan.scheduleKind ? undefined : "Choose how often you'd like to do it."}
                value={plan.scheduleKind}
                onChange={(v) => set("scheduleKind", v)}
                choices={scheduleChoices}
                columns
                error={shown.schedule}
              />
              {plan.scheduleKind === "weekdays" && (
                <div className="mt-3">
                  <div id={`${formId}-days`} tabIndex={-1} role="group" aria-label="Days it's due" className="flex flex-wrap gap-1.5 focus:outline-none">
                    {order.map((d) => {
                      const on = plan.days.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={on}
                          aria-label={WEEKDAY[d]}
                          onClick={() => set("days", on ? plan.days.filter((x) => x !== d) : [...plan.days, d])}
                          className={cn(
                            "h-11 min-w-[2.9rem] rounded-full border px-2 text-[0.78rem] font-semibold transition-colors duration-150",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
                            on ? "border-accent bg-accent text-accent-fg" : "border-line bg-paper/[0.03] text-paper/65 hover:text-paper",
                          )}
                        >
                          {WEEKDAY[d].slice(0, 3)}
                        </button>
                      );
                    })}
                  </div>
                  {shown.days && (
                    <p role="alert" className="mt-1 text-[0.72rem] font-medium text-danger">
                      {shown.days}
                    </p>
                  )}
                </div>
              )}
              {plan.scheduleKind === "weekly" && (
                <div className="mt-3 flex items-center gap-3">
                  <Select
                    aria-label="Days each week"
                    value={String(plan.timesPerWeek)}
                    onChange={(e) => set("timesPerWeek", Number(e.target.value))}
                    className="w-40"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? "day" : "days"}
                      </option>
                    ))}
                  </Select>
                  <span className="text-[0.8rem] text-paper/60">each week</span>
                </div>
              )}
            </div>

            <TrackingNote
              tone={records ? "auto" : "done"}
              heading={records ? "We'll check this automatically" : "Simply check it off when you're done"}
              text={
                records
                  ? weeklyTotal
                    ? `${cap.record ? `${cap.record.label.replace(/^\w/, (c) => c.toUpperCase())} in ${cap.module}.` : ""} When the week adds up to ${target}, the week is complete.`
                    : habitCompletesText(cap, target, subjectName, Number(plan.amount))
                  : "Tick it on My Habits, Home or in Daily Capture on the days it's due."
              }
            >
              {records && !weeklyTotal && (
                <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-card/60 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={plan.alsoManual}
                    onChange={(e) => set("alsoManual", e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--accent))]"
                  />
                  <span className="min-w-0">
                    <span className="block text-[0.82rem] font-semibold text-paper">Let me also mark it done myself</span>
                    <span className="mt-0.5 block text-[0.72rem] leading-snug text-paper/60">
                      If you did it but didn&apos;t record it in DoOrDie, you can still confirm it. A check-off never adds {cap.unit.many || "anything"} to your records.
                    </span>
                  </span>
                </label>
              )}
              {records && weeklyTotal && (
                <p className="mt-2 text-[0.72rem] text-paper/55">A weekly total adds up what you record, so there&apos;s nothing to check off by hand.</p>
              )}
              <button
                type="button"
                onClick={() => setTrackingOpen((o) => !o)}
                aria-expanded={trackingOpen}
                className="mt-2 block text-[0.76rem] font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                Change how it&apos;s tracked
              </button>
              {trackingOpen && (
                <div className="mt-3 space-y-3">
                  <ChoiceList<HabitMode>
                    name={`${formId}-mode`}
                    legend="How should it be tracked?"
                    value={plan.mode}
                    onChange={chooseMode}
                    choices={[
                      { value: "records", label: "From what I already record", hint: "Nothing extra to tick." },
                      { value: "self", label: "I'll check it off myself", hint: "For anything DoOrDie doesn't record." },
                    ]}
                  />
                  {records && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Updates from">
                        <Select value={plan.source} onChange={(e) => chooseSource(e.target.value as AutoSource)}>
                          {AUTO_SOURCES.map((s) => (
                            <option key={s.id} value={s.id}>
                              {SOURCE_LABEL[s.id]}: {s.reads}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="What counts">
                        <Select value={plan.metric} onChange={(e) => chooseMetric(e.target.value as HabitMetric)}>
                          {metricsFor(plan.source).map((x) => (
                            <option key={x.id} value={x.id}>
                              {habitCapability(x.id).name}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                  )}
                </div>
              )}
            </TrackingNote>

            {preview && !plan.scheduleKind && (
              <p className="inset-panel p-4 text-[0.8rem] text-paper/65">Choose how often, and you&apos;ll see how it would look today.</p>
            )}
            {preview && plan.scheduleKind && (
              <section aria-label="How it would look today" className="inset-panel space-y-3 p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="eyebrow">How it would look today</p>
                  <p className="text-[0.7rem] text-paper/50">Nothing is saved until you {editing ? "save" : "create it"}.</p>
                </div>
                <p className="text-[0.84rem] leading-relaxed text-paper/80">
                  <span className="font-semibold text-paper">{describeTarget(preview.habit, timeFormat)}</span>
                  {" · "}
                  {describeSchedule(preview.habit)}
                </p>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[0.8rem]">
                  <p>
                    <span className="text-paper/55">Today: </span>
                    <span className="font-semibold text-paper">
                      {preview.item
                        ? `${progressText(preview.item, timeFormat)}${preview.item.done ? "" : ` (${Math.round(preview.item.progress * 100)}%)`}`
                        : preview.days[preview.days.length - 1]?.status === "before"
                          ? `Starts ${formatDate(plan.countFrom)}`
                          : "Not due today"}
                    </span>
                  </p>
                  {(preview.streak.current > 0 || (streakBefore && streakBefore.current !== preview.streak.current)) && (
                    <p>
                      <span className="text-paper/55">Streak: </span>
                      <span className="font-semibold text-paper">
                        {streakBefore && streakBefore.current !== preview.streak.current ? (
                          <>
                            {streakBefore.current}
                            <ArrowRight className="mx-0.5 inline h-3 w-3 -translate-y-px text-paper/50" aria-hidden />
                            <span className="sr-only"> to </span>
                          </>
                        ) : null}
                        {preview.streak.current} {preview.streak.unit === "week" ? (preview.streak.current === 1 ? "week" : "weeks") : preview.streak.current === 1 ? "day" : "days"}
                      </span>
                    </p>
                  )}
                </div>
                <div>
                  <p className="mb-1.5 text-[0.7rem] text-paper/55">The last two weeks</p>
                  <ol className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1">
                    {preview.days.map((d) => (
                      <li key={d.date} className={cn("h-5 rounded-[4px]", DAY_STYLE[d.status])} aria-label={`${formatDate(d.date)}: ${DAY_LABEL[d.status]}`} />
                    ))}
                  </ol>
                </div>
              </section>
            )}

            <MoreOptions open={moreOpen} onToggle={setMoreOpen} summary={records ? "description, icon, start date, reminder, pause" : "description, icon, reminder, pause"}>
              <Field label="Description" optional hint="Why it matters, or what counts. Only you see it.">
                <Textarea value={plan.description} maxLength={280} onChange={(e) => set("description", e.target.value)} placeholder="What it's for" className="min-h-[64px]" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
                <Field label="Category" hint="Groups it with similar habits.">
                  <Select
                    value={plan.category}
                    onChange={(e) => {
                      const category = e.target.value as HabitCategory;
                      // A new habit filed under Revision, not yet set to anything else, is kept by revision itself.
                      if (category === "Revision" && !editing && !explicit.has("mode") && plan.mode === "self") {
                        setPlan((p) => ({ ...p, category, mode: "records", source: "revision", metric: "revisionPasses", amount: "1" }));
                        mark("category");
                        return;
                      }
                      set("category", category);
                    }}
                  >
                    {HABIT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div>
                  <p id={`${formId}-icon`} className="mb-2 text-[0.78rem] font-semibold text-paper/60">
                    Icon <span className="ml-1 font-normal text-paper/45">Optional</span>
                  </p>
                  <div role="group" aria-labelledby={`${formId}-icon`} className="flex flex-wrap gap-1">
                    {HABIT_ICONS.map(({ id, icon: Icon, label }) => {
                      const on = plan.icon === id;
                      return (
                        <Tooltip key={id} content={label} describe={false}>
                          <button
                            type="button"
                            aria-label={label}
                            aria-pressed={on}
                            onClick={() => set("icon", on ? "" : id)}
                            className={cn(
                              "grid h-9 w-9 place-items-center rounded-lg border transition-colors duration-150",
                              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
                              on ? "border-accent/50 bg-accent/15 text-accent" : "border-transparent bg-paper/[0.04] text-paper/60 hover:text-paper",
                            )}
                          >
                            <Icon className="h-4 w-4" aria-hidden />
                          </button>
                        </Tooltip>
                      );
                    })}
                  </div>
                </div>
              </div>
              {records && (
                <Field
                  label="Start counting from"
                  hint="Records from this day on count. Pick an earlier day to fill in history from what you've already recorded; move it any time and the days are worked out again."
                  error={shown.countFrom}
                >
                  <Input id={`${formId}-countFrom`} type="date" max={today} value={plan.countFrom} onChange={(e) => set("countFrom", e.target.value)} className="max-w-[12rem]" />
                </Field>
              )}
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p id={`${formId}-remind`} className="text-[0.84rem] font-semibold text-paper">
                    Remind me if it&apos;s still open
                  </p>
                  <p className="mt-0.5 text-[0.72rem] leading-relaxed text-paper/55">
                    A note in your notifications at this time, on days it&apos;s due and not done yet. Without one, the general habit reminder in Settings applies.
                  </p>
                </div>
                <Switch checked={plan.remind} onChange={(v) => set("remind", v)} label="Remind me if it's still open" describedBy={`${formId}-remind`} />
              </div>
              {plan.remind && (
                <div className="max-w-xs">
                  <TimeField label="Reminder time" value={plan.remindAt} onChange={(v) => set("remindAt", v)} format={timeFormat} size="md" />
                </div>
              )}
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p id={`${formId}-pause`} className="text-[0.84rem] font-semibold text-paper">
                    Paused
                  </p>
                  <p className="mt-0.5 text-[0.72rem] leading-relaxed text-paper/55">
                    For a break, an illness or a mock week. Paused days are neither kept nor missed, so streaks wait for you.
                  </p>
                </div>
                <Switch checked={plan.paused} onChange={(v) => set("paused", v)} label="Paused" describedBy={`${formId}-pause`} />
              </div>
            </MoreOptions>
          </section>
        )}
      </form>
    </Modal>
  );
}

/** A number field with its unit inside, on the right. Takes the props `Field` wires up. */
function UnitInput({ unit, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { unit?: string }) {
  return (
    <div className="relative max-w-[16rem]">
      <Input {...props} className={cn("tabular", unit && "pr-28", className)} />
      {unit && (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-[0.8rem] text-paper/50">
          {unit}
        </span>
      )}
    </div>
  );
}

