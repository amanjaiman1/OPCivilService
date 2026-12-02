"use client";

import { useDeferredValue, useEffect, useId, useMemo, useState } from "react";
import { Plus, Trash2, TriangleAlert } from "lucide-react";
import type { Goal, GoalCategory, GoalPriority } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import { GOAL_CATEGORIES, GOAL_PRIORITIES, computeGoalProgress, emptyGoal as emptyGoalRecord, type GoalData } from "@/lib/goals";
import { GOAL_CAPABILITIES, goalCapability, goalTypeOf, goalUnitWord, goalUpdatesText, type GoalTypeId } from "@/lib/intent/capabilities";
import {
  PERIOD_OPTIONS,
  blankPlan,
  changesMeasurement,
  goalFromPlan,
  keptPeriodLabel,
  periodPhrase,
  periodSpan,
  planFromGoal,
  planFromIntent,
  progressSentence,
  suggestedTitle,
  validatePlan,
  withPeriod,
  type GoalPlan,
  type PlanErrors,
  type PlanField,
} from "@/lib/intent/goal-adapter";
import { defaultGoalTarget, resolveIntent as resolve } from "@/lib/intent/recognize";
import { goalTemplates, planFromTemplate } from "@/lib/intent/templates";
import type { GoalTracking, IntentAnswer, PeriodChoice } from "@/lib/intent/types";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Segmented } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { ChoiceList, INTENT_ICON, IntentInput, MoreOptions, TemplateGrid, TrackingNote } from "@/components/intent/intent-ui";
import { cn, daysBetween, formatDate, formatDayShort, round, toISODate, uid } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   CREATING AND EDITING A GOAL (Project INTENT)
   A new goal starts from what the student wants ("Study 40 hours this
   week") or a template, never from a list of metrics. The INTENT Engine
   suggests what to count, how much and over what period; the form shows
   it as a short, editable suggestion and says in one sentence how
   progress will move. Every earlier capability is still here, under
   "Change" and "More options".

   Editing an existing goal never re-reads its name: it opens on the
   goal's saved configuration, and a change to what it measures asks for
   a yes, with the effect on today's progress shown first.
   ════════════════════════════════════════════════════════════════ */

/** A new goal as the form starts it (lib/goals.ts, shared with Project Echo). */
export const emptyGoal = (): Goal => emptyGoalRecord();

const TRACKING_LABEL: Record<GoalTracking, { label: string; hint: string }> = {
  auto: { label: "Update automatically from my records", hint: "Nothing to enter: it reads what you already record." },
  self: { label: "I'll enter my progress myself", hint: "For anything DoOrDie doesn't record." },
  steps: { label: "Use a checklist", hint: "Break it into steps and tick them off." },
  done: { label: "Just mark it complete", hint: "No number to track." },
};

const UNIT_SUGGESTIONS = ["lectures", "pages", "questions", "chapters"];

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Swap a value inside a title when it appears there exactly once. */
function swap(title: string, from: string, to: string): string {
  if (!from || !to || from === to) return title;
  const re = new RegExp(`(^|[^\\w.])${escapeRe(from)}(?=$|[^\\w.])`, "gi");
  const hits = title.match(re);
  if (!hits || hits.length !== 1) return title;
  return title.replace(re, (_m, lead: string) => `${lead}${to}`);
}

export function GoalForm({
  open,
  initial,
  isNew,
  onClose,
  data,
  intent,
}: {
  open: boolean;
  initial: Goal;
  isNew: boolean;
  onClose: () => void;
  data: GoalData;
  /** Start a new goal from this sentence (from `?intent=`). */
  intent?: string;
}) {
  const subjects = useChronicle((s) => s.subjects);
  const dailyHourTarget = useChronicle((s) => s.profile.dailyHourTarget);
  const timeFormat = useChronicle((s) => s.profile.timeFormat);
  const upsertGoal = useChronicle((s) => s.upsertGoal);
  const logGoalProgress = useChronicle((s) => s.logGoalProgress);
  const toast = useToast();
  const formId = useId();
  const today = toISODate(new Date());

  const [text, setText] = useState("");
  const [answers, setAnswers] = useState<Record<string, IntentAnswer>>({});
  const [plan, setPlan] = useState<GoalPlan>(blankPlan);
  const [explicit, setExplicit] = useState<Set<PlanField>>(new Set());
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [autoType, setAutoType] = useState<GoalTypeId | null>(null);
  const [typesOpen, setTypesOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const [confirmChange, setConfirmChange] = useState(false);
  const [allTopics, setAllTopics] = useState(false);

  const ctx = useMemo(
    () => ({ entity: "goal" as const, today, subjects: subjects.map((s) => ({ id: s.id, name: s.name })), dailyHourTarget, timeFormat }),
    [today, subjects, dailyHourTarget, timeFormat],
  );

  useEffect(() => {
    if (!open) return;
    setAnswers({});
    setTemplateId(null);
    setTypesOpen(false);
    setTrackingOpen(false);
    setTouched(false);
    setConfirmChange(false);
    setAllTopics(false);
    if (isNew) {
      const start = intent?.trim() ?? "";
      const preset = new Set<PlanField>(initial.category && initial.category !== "Study" ? ["category"] : []);
      const base: GoalPlan = { ...blankPlan(), category: initial.category ?? "Study" };
      const r = start ? resolve(start, {}, ctx) : null;
      setText(start);
      setPlan(r ? planFromIntent(r, base, preset, today) : base);
      setExplicit(preset);
      setAutoType(r?.goal?.tracking === "auto" ? r.goal.metric : null);
      setMoreOpen(false);
    } else {
      const p = planFromGoal(initial, today);
      setText("");
      setPlan(p);
      setExplicit(new Set<PlanField>(["title", "type", "target", "unit", "period", "subjectId", "category", "steps"]));
      setAutoType(goalCapability(p.type).tracking === "auto" ? p.type : null);
      setMoreOpen(Boolean(initial.metricLabel));
    }
    // Only when the form opens on something new.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial.id]);

  const result = useMemo(() => (isNew && text.trim() ? resolve(text, answers, ctx) : null), [isNew, text, answers, ctx]);
  const cap = goalCapability(plan.type);
  const subjectName = subjects.find((s) => s.id === plan.subjectId)?.name;
  const hasSuggestion = !isNew || Boolean(text.trim()) || templateId !== null || explicit.has("type");

  // The name: the student's own, or their sentence with any changed number swapped in, or one worked out from a template.
  const title = useMemo(() => {
    if (explicit.has("title")) return plan.title;
    if (result) {
      let t = result.title;
      if (result.quantity) t = swap(t, String(result.quantity.value), plan.target);
      if (result.period && plan.period && plan.period !== "keep") t = swap(t, periodPhrase(result.period), periodPhrase(plan.period, plan.deadline));
      return t;
    }
    return hasSuggestion ? suggestedTitle(plan, subjectName) : "";
  }, [explicit, plan, result, hasSuggestion, subjectName]);

  const effective: GoalPlan = { ...plan, title };
  const planKey = JSON.stringify(effective);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const goal = useMemo(() => goalFromPlan(effective, initial, today), [planKey, initial, today]);
  const keepLabel = useMemo(() => (!isNew && planFromGoal(initial, today).period === "keep" ? keptPeriodLabel(initial) : null), [isNew, initial, today]);
  const errors: PlanErrors = validatePlan(effective, initial, today, isNew);
  const valid = Object.keys(errors).length === 0;
  const deferredGoal = useDeferredValue(goal);
  const preview = useMemo(() => (open && hasSuggestion ? computeGoalProgress(deferredGoal, data, today) : null), [open, hasSuggestion, deferredGoal, data, today]);
  const measuring = !isNew && changesMeasurement(initial, effective);
  const before = useMemo(() => (measuring ? computeGoalProgress(initial, data, today) : null), [measuring, initial, data, today]);
  const show = (k: keyof PlanErrors) => (touched ? errors[k] : undefined);

  const mark = (...fields: PlanField[]) => setExplicit((s) => new Set([...s, ...fields]));

  function applyText(next: string, nextAnswers: Record<string, IntentAnswer>) {
    setText(next);
    setTemplateId(null);
    if (!next.trim()) return;
    const r = resolve(next, nextAnswers, ctx);
    if (r.goal?.tracking === "auto") setAutoType(r.goal.metric);
    setPlan((p) => planFromIntent(r, p, explicit, today));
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
    const t = goalTemplates({ dailyHourTarget }).find((x) => x.id === id);
    if (!t) return;
    setTemplateId(id);
    setText("");
    setAnswers({});
    setExplicit(new Set<PlanField>());
    setPlan((p) => planFromTemplate(t, p, today));
    setAutoType(goalCapability(t.type).tracking === "auto" ? t.type : null);
    setTypesOpen(false);
  }

  function setType(type: GoalTypeId) {
    const next = goalCapability(type);
    setPlan((p) => ({
      ...p,
      type,
      target:
        next.tracking === "done" || next.tracking === "steps"
          ? ""
          : explicit.has("target") && sameUnit(goalCapability(p.type), next)
            ? p.target
            : String(defaultGoalTarget(next.metric, p.period === "keep" ? undefined : p.period ?? undefined) ?? p.target ?? ""),
      steps: next.tracking === "steps" && p.steps.length === 0 ? [{ id: uid("gm"), title: "" }, { id: uid("gm"), title: "" }] : p.steps,
      category: explicit.has("category") ? p.category : next.category,
      period: !next.usesPeriod && p.period !== "keep" ? null : p.period,
    }));
    if (next.tracking === "auto") setAutoType(type);
    mark("type");
    setTypesOpen(false);
    setConfirmChange(false);
  }

  function setTracking(t: GoalTracking) {
    if (t === "auto" && autoType) setType(autoType);
    else if (t === "self") setType("manual");
    else if (t === "steps") setType("milestones");
    else if (t === "done") setType("done");
  }

  // A new period brings its own end date; a date chosen by hand stays only for "By a date".
  function setPeriod(choice: PeriodChoice | "keep") {
    if (choice === "keep") setPlan((p) => ({ ...p, period: "keep", deadline: initial.deadline ?? "" }));
    else setPlan((p) => withPeriod(p, choice, today, false));
    mark("period");
  }

  function setSteps(steps: GoalPlan["steps"]) {
    setPlan((p) => ({ ...p, steps }));
    mark("steps");
  }

  function save() {
    // Nothing chosen yet: the place to start is the sentence.
    if (!hasSuggestion) {
      setTouched(true);
      document.getElementById(`${formId}-intent`)?.focus();
      return;
    }
    setTouched(true);
    if (!valid || (measuring && !confirmChange)) {
      const first = (["title", "target", "subject", "period", "deadline", "steps", "current"] as const).find((k) => errors[k]);
      if (first === "deadline" && plan.period !== "byDate") setMoreOpen(true);
      window.setTimeout(() => document.getElementById(`${formId}-${first ?? "confirm"}`)?.focus(), 40);
      return;
    }
    upsertGoal(goal);
    // A number typed here by hand is a reading too: keep it in the history.
    if (goalCapability(goalTypeOf(goal)).tracking === "self" && (goal.current ?? 0) !== (initial.current ?? 0)) {
      logGoalProgress(goal.id, goal.current ?? 0);
    }
    if (isNew) toast({ title: `“${goal.title}” created`, description: goalUpdatesText(cap, subjectName) });
    onClose();
  }

  const templates = useMemo(
    () => goalTemplates({ dailyHourTarget }).map((t) => ({ id: t.id, label: t.label, hint: t.hint, icon: INTENT_ICON[t.icon] })),
    [dailyHourTarget],
  );
  const trackingChoices = (["auto", "self", "steps", "done"] as GoalTracking[])
    .filter((t) => t !== "auto" || autoType)
    .map((t) => ({ value: t, ...TRACKING_LABEL[t] }));
  const unitWord = goalUnitWord(cap, Number(plan.target), plan.unit);
  const span = plan.period && plan.period !== "keep" ? periodSpan(plan.period, today) : null;
  const subject = subjects.find((s) => s.id === plan.subjectId);
  const topicChoices = cap.tracking === "steps" && subject ? subject.topics.filter((t) => !plan.steps.some((s) => s.title.trim().toLowerCase() === t.name.toLowerCase())) : [];
  const usesPeriodSelect = cap.tracking === "self" || (cap.tracking === "auto" && cap.usesPeriod);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isNew ? "Create a goal" : "Edit goal"}
      description={isNew ? "Say what you want to achieve. DoOrDie handles the tracking." : "Changes keep the goal's history, steps and links."}
      className="sm:max-w-xl"
      footer={
        <>
          {touched && (!hasSuggestion || !valid || (measuring && !confirmChange)) && (
            <p className="mr-auto text-xs text-danger" role="alert">
              {!hasSuggestion ? "Say what you want to achieve, or pick a suggestion." : !valid ? "Fix the highlighted fields to save." : "Confirm the change to how it's measured."}
            </p>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>{isNew ? "Create goal" : "Save changes"}</Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="space-y-5"
      >
        {isNew && (
          <section className="space-y-3">
            <IntentInput
              id={`${formId}-intent`}
              label="What do you want to achieve?"
              placeholder="e.g. Study 40 hours this week"
              value={text}
              onChange={(v) => applyText(v, answers)}
              result={result}
              onAnswer={(id, a) => answer(id, a)}
              helper="Type it in your own words, or start from a suggestion."
              autoFocus
            />
            {/* Suggestions while there's nothing typed; once there is, the sentence leads. */}
            {!text.trim() && <TemplateGrid items={templates} selected={templateId} onSelect={pickTemplate} label="Suggested goals" />}
            {!text.trim() && (
              <button
                type="button"
                onClick={() => setTypesOpen((o) => !o)}
                aria-expanded={typesOpen}
                className="text-[0.76rem] font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                {typesOpen ? "Hide goal types" : "More goal types"}
              </button>
            )}
          </section>
        )}

        {typesOpen && <TypePicker value={plan.type} onPick={setType} />}

        {hasSuggestion && (
          <section aria-label={isNew ? "Suggested goal" : "The goal"} className="space-y-4">
            {isNew && <p className="eyebrow">Suggested goal</p>}
            <div className="flex items-center gap-3 rounded-2xl border border-line bg-paper/[0.02] p-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent" aria-hidden>
                {(() => {
                  const Icon = INTENT_ICON[cap.icon];
                  return <Icon className="h-[1.1rem] w-[1.1rem]" />;
                })()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[0.88rem] font-semibold text-paper">{cap.name}</p>
                <p className="truncate text-[0.72rem] text-paper/55">{cap.summary}</p>
              </div>
              <Button type="button" size="sm" variant="subtle" onClick={() => setTypesOpen((o) => !o)} aria-expanded={typesOpen}>
                Change
              </Button>
            </div>

            <Field label="Goal name" error={show("title")}>
              <Input
                id={`${formId}-title`}
                value={title}
                onChange={(e) => {
                  setPlan((p) => ({ ...p, title: e.target.value }));
                  mark("title");
                }}
                placeholder="Name your goal"
                maxLength={140}
              />
            </Field>

            {(cap.tracking === "auto" || cap.tracking === "self") && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={cap.tracking === "self" ? "Target" : cap.targetLabel}
                  error={show("target")}
                  hint={cap.id === "mockAverage" ? "The average percentage across the mocks you record in the period." : undefined}
                >
                  <UnitInput
                    id={`${formId}-target`}
                    unit={cap.tracking === "self" ? plan.unit : unitWord}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={cap.percent ? 100 : undefined}
                    step="any"
                    value={plan.target}
                    onChange={(e) => {
                      setPlan((p) => ({ ...p, target: e.target.value }));
                      mark("target");
                    }}
                  />
                </Field>
                {cap.tracking === "self" ? (
                  <Field label="What are you counting?" hint={plan.unit ? undefined : "e.g. lectures, pages, questions"}>
                    <Input
                      id={`${formId}-unit`}
                      value={plan.unit}
                      onChange={(e) => {
                        setPlan((p) => ({ ...p, unit: e.target.value }));
                        mark("unit");
                      }}
                      placeholder="lectures"
                      maxLength={20}
                      list={`${formId}-units`}
                    />
                  </Field>
                ) : (
                  usesPeriodSelect && <PeriodField id={`${formId}-period`} plan={plan} keepLabel={keepLabel} onChange={setPeriod} error={show("period")} span={span} today={today} />
                )}
              </div>
            )}
            <datalist id={`${formId}-units`}>
              {UNIT_SUGGESTIONS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>

            {cap.tracking === "self" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Already completed" optional error={show("current")}>
                  <UnitInput
                    id={`${formId}-current`}
                    unit={plan.unit}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={plan.current}
                    onChange={(e) => setPlan((p) => ({ ...p, current: e.target.value }))}
                  />
                </Field>
                <PeriodField id={`${formId}-period`} plan={plan} keepLabel={keepLabel} onChange={setPeriod} error={show("period")} span={span} today={today} />
              </div>
            )}

            {plan.period === "byDate" && usesPeriodSelect && (
              <Field label="Finish by" error={show("deadline")}>
                <Input
                  id={`${formId}-deadline`}
                  type="date"
                  value={plan.deadline}
                  min={isNew ? today : undefined}
                  onChange={(e) => {
                    setPlan((p) => ({ ...p, deadline: e.target.value }));
                    mark("deadline");
                  }}
                  className="max-w-[12rem]"
                />
              </Field>
            )}

            {(cap.needsSubject || cap.id === "studyHours") && (
              <div>
                {cap.needsSubject ? (
                  <Field label="Subject" error={show("subject")}>
                    <Select
                      id={`${formId}-subject`}
                      value={plan.subjectId}
                      onChange={(e) => {
                        setPlan((p) => ({ ...p, subjectId: e.target.value }));
                        mark("subjectId");
                      }}
                    >
                      <option value="">Choose a subject…</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ) : null}
                {cap.id === "studyHours" && (
                  <button type="button" onClick={() => setType("subjectHours")} className="text-[0.76rem] font-semibold text-accent hover:underline">
                    Count one subject only
                  </button>
                )}
                {cap.id === "subjectHours" && (
                  <button type="button" onClick={() => setType("studyHours")} className="mt-1.5 text-[0.76rem] font-semibold text-accent hover:underline">
                    Count all study hours instead
                  </button>
                )}
              </div>
            )}

            {cap.tracking === "steps" && (
              <StepsEditor
                id={`${formId}-steps`}
                steps={plan.steps}
                onChange={setSteps}
                error={show("steps")}
                topics={allTopics ? topicChoices : topicChoices.slice(0, 8)}
                moreTopics={allTopics ? 0 : Math.max(0, topicChoices.length - 8)}
                onAllTopics={() => setAllTopics(true)}
                subjectName={subject?.name}
              />
            )}

            {(cap.tracking === "steps" || cap.tracking === "done" || (cap.tracking === "auto" && !cap.usesPeriod)) && (
              <Field label="Due date" optional error={show("deadline")}>
                <Input
                  id={`${formId}-deadline`}
                  type="date"
                  value={plan.deadline}
                  min={isNew ? today : undefined}
                  onChange={(e) => {
                    setPlan((p) => ({ ...p, deadline: e.target.value, period: p.period === "keep" ? "keep" : e.target.value ? "byDate" : null }));
                    mark("deadline");
                  }}
                  className="max-w-[12rem]"
                />
              </Field>
            )}

            {result?.offerSteps && cap.tracking === "done" && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-paper/[0.02] p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.84rem] font-semibold text-paper">Break this into steps?</p>
                  <p className="text-[0.74rem] text-paper/60">
                    Tick each one off as you go{subjectName ? `, or pick from your ${subjectName} topics` : ""}. You can also keep it as one thing to mark complete.
                  </p>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => setType("milestones")}>
                  Break into steps
                </Button>
              </div>
            )}

            <TrackingNote
              tone={cap.tracking}
              heading={
                cap.tracking === "auto" ? "Updates automatically" : cap.tracking === "self" ? "You'll update your progress" : cap.tracking === "steps" ? "Tick off each step" : "Mark it complete when it's done"
              }
              text={goalUpdatesText(cap, subjectName)}
            >
              {cap.limitation && <p className="mt-1.5 text-[0.72rem] leading-relaxed text-paper/55">{cap.limitation}</p>}
              <button
                type="button"
                onClick={() => setTrackingOpen((o) => !o)}
                aria-expanded={trackingOpen}
                className="mt-2 text-[0.76rem] font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                Change how progress is updated
              </button>
              {trackingOpen && (
                <ChoiceList
                  className="mt-3"
                  name={`${formId}-tracking`}
                  legend="How should progress update?"
                  value={cap.tracking}
                  onChange={setTracking}
                  choices={trackingChoices}
                />
              )}
            </TrackingNote>

            {preview && <ProgressLine p={preview} plan={effective} unit={unitWord} />}

            {measuring && before && (
              <div className="rounded-2xl border border-warning/35 bg-warning/[0.08] p-3.5" role="group" aria-labelledby={`${formId}-confirm-label`}>
                <p id={`${formId}-confirm-label`} className="flex items-start gap-2 text-[0.84rem] font-semibold text-paper">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
                  This changes how the goal is measured
                </p>
                <p className="mt-1 text-[0.78rem] leading-relaxed text-paper/75">
                  From {goalCapability(goalTypeOf(initial)).name.toLowerCase()} ({figure(before.current, goalUnitWord(goalCapability(goalTypeOf(initial)), before.target, initial.unit))} now) to{" "}
                  {cap.name.toLowerCase()} ({figure(preview?.current ?? null, unitWord)} now). Your earlier updates, steps and links are kept.
                </p>
                <label className="mt-2.5 flex min-h-11 cursor-pointer items-center gap-2.5 text-[0.8rem] font-semibold text-paper">
                  <input
                    id={`${formId}-confirm`}
                    type="checkbox"
                    checked={confirmChange}
                    onChange={(e) => setConfirmChange(e.target.checked)}
                    className="h-4 w-4 accent-[rgb(var(--accent))]"
                  />
                  Change how it&apos;s measured
                </label>
              </div>
            )}

            <MoreOptions open={moreOpen} onToggle={setMoreOpen} summary="category, priority, deadline, notes">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Category">
                  <Select
                    value={plan.category}
                    onChange={(e) => {
                      setPlan((p) => ({ ...p, category: e.target.value as GoalCategory }));
                      mark("category");
                    }}
                  >
                    {GOAL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div>
                  <p className="mb-2 text-[0.78rem] font-semibold tracking-snugg text-paper/60">Priority</p>
                  <Segmented
                    label="Priority"
                    value={plan.priority}
                    onChange={(v) => setPlan((p) => ({ ...p, priority: v as GoalPriority }))}
                    options={GOAL_PRIORITIES.map((p) => ({ label: p, value: p }))}
                  />
                </div>
              </div>
              {usesPeriodSelect && plan.period !== "byDate" && (
                <Field
                  label="Deadline"
                  optional
                  hint={plan.period && plan.period !== "keep" && plan.period.startsWith("this") ? "Set by the time period. Choose an earlier day to finish sooner." : "Leave it empty to keep going with no end date."}
                  error={show("deadline")}
                >
                  <Input
                    id={`${formId}-deadline`}
                    type="date"
                    value={plan.deadline}
                    min={isNew ? today : undefined}
                    onChange={(e) => {
                      setPlan((p) => ({ ...p, deadline: e.target.value }));
                      mark("deadline");
                    }}
                    className="max-w-[12rem]"
                  />
                </Field>
              )}
              {cap.tracking !== "steps" && (
                <StepsEditor id={`${formId}-optional-steps`} steps={plan.steps} onChange={setSteps} optional topics={[]} moreTopics={0} onAllTopics={() => undefined} />
              )}
              <Field label={cap.tracking === "done" ? "What done looks like" : "Notes for the goal card"} optional>
                <Textarea
                  value={plan.description}
                  onChange={(e) => setPlan((p) => ({ ...p, description: e.target.value }))}
                  placeholder={cap.tracking === "done" ? "e.g. Registered and paid for the series" : "Shown on the goal when it has no number to show"}
                  maxLength={140}
                  className="min-h-[64px]"
                />
              </Field>
            </MoreOptions>
          </section>
        )}
      </form>
    </Modal>
  );
}

/** Whether a number typed for one goal type still means the same for another: hours to hours, not hours to mocks. */
function sameUnit(a: ReturnType<typeof goalCapability>, b: ReturnType<typeof goalCapability>): boolean {
  return a.unit.many === b.unit.many && Boolean(a.percent) === Boolean(b.percent) && a.tracking !== "self" && b.tracking !== "self";
}

function figure(value: number | null, unit: string): string {
  if (value == null) return "nothing yet";
  return `${round(value, 1)}${unit === "%" ? "%" : unit ? ` ${unit}` : ""}`;
}

/** The time period, with the dates it covers today said underneath. */
function PeriodField({
  id,
  plan,
  keepLabel,
  onChange,
  error,
  span,
  today,
}: {
  id: string;
  plan: GoalPlan;
  /** An edited goal's saved period, when no choice matches it exactly. */
  keepLabel: string | null;
  onChange: (p: PeriodChoice | "keep") => void;
  error?: string;
  span: { start: string; end: string } | null;
  today: string;
}) {
  const once = PERIOD_OPTIONS.filter((o) => o.group === "once");
  const repeat = PERIOD_OPTIONS.filter((o) => o.group === "repeat");
  const choice = plan.period;
  const hint =
    choice === "keep"
      ? "As it was saved. Choose a period to change it."
      : choice === "byDate"
        ? plan.deadline && plan.deadline >= today
          ? `Counts from today until ${formatDate(plan.deadline)}: ${daysBetween(today, plan.deadline) + 1} days.`
          : "Counts from today until the date."
        : choice === "none"
          ? "Counts from the day you set it, with no end date."
          : span && choice
            ? choice.startsWith("every")
              ? `Starts again each ${choice.replace("every", "").toLowerCase()}. Now: ${formatDayShort(span.start)} – ${formatDayShort(span.end)}.`
              : choice === "today"
                ? `Just today, ${formatDate(today)}.`
                : `${formatDayShort(span.start)} – ${formatDayShort(span.end)}, then it's done.`
            : "When it counts from, and until.";
  return (
    <Field label="Time period" hint={hint} error={error}>
      <Select id={id} value={choice ?? ""} onChange={(e) => onChange(e.target.value as PeriodChoice | "keep")}>
        {!choice && <option value="">Choose a time period…</option>}
        {keepLabel && <option value="keep">{keepLabel} (as saved)</option>}
        <optgroup label="One time">
          {once.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </optgroup>
        <optgroup label="Repeats">
          {repeat.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </optgroup>
        <option value="none">No end date</option>
      </Select>
    </Field>
  );
}

/** Every goal type, the common ones first, each in a few plain words. */
function TypePicker({ value, onPick }: { value: GoalTypeId; onPick: (t: GoalTypeId) => void }) {
  const common = GOAL_CAPABILITIES.filter((c) => !c.advanced);
  const more = GOAL_CAPABILITIES.filter((c) => c.advanced);
  const group = (title: string, list: typeof GOAL_CAPABILITIES) => (
    <div>
      <p className="mb-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-paper/50">{title}</p>
      <div className="grid gap-1.5 sm:grid-cols-2" role="group" aria-label={title}>
        {list.map((c) => {
          const Icon = INTENT_ICON[c.icon];
          const on = c.id === value;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(c.id)}
              className={cn(
                "flex min-h-[3.25rem] items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
                on ? "border-accent/50 bg-accent/10" : "border-line hover:border-paper/25",
              )}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              <span className="min-w-0">
                <span className="block text-[0.8rem] font-semibold text-paper">{c.name}</span>
                <span className="block text-[0.7rem] leading-snug text-paper/55">
                  {c.summary}
                  {c.module ? ` · ${c.module}` : ""}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
  return (
    <section aria-label="Goal types" className="space-y-3 rounded-2xl border border-line bg-paper/[0.02] p-3">
      {group("Goal types", common)}
      {group("More goal types", more)}
    </section>
  );
}

/** "24 of 40 hours so far this week (60%)": the goal as it would read today. */
function ProgressLine({ p, plan, unit }: { p: ReturnType<typeof computeGoalProgress>; plan: GoalPlan; unit: string }) {
  const line = progressSentence(p, plan, unit);
  if (!line) return null;
  return (
    <p className="rounded-xl bg-paper/[0.04] px-3.5 py-2.5 text-[0.8rem] text-paper/75">
      <span className="font-semibold text-paper">Your current progress: </span>
      {line}
    </p>
  );
}

/** A number field with its unit inside, on the right. Takes the props `Field` wires up. */
function UnitInput({ unit, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { unit?: string }) {
  return (
    <div className="relative">
      <Input {...props} className={cn("tabular", unit && "pr-24", className)} />
      {unit && (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3.5 flex max-w-[5.5rem] items-center truncate text-[0.8rem] text-paper/50">
          {unit}
        </span>
      )}
    </div>
  );
}

function StepsEditor({
  id,
  steps,
  onChange,
  optional,
  error,
  topics,
  moreTopics,
  onAllTopics,
  subjectName,
}: {
  id: string;
  steps: GoalPlan["steps"];
  onChange: (m: GoalPlan["steps"]) => void;
  optional?: boolean;
  error?: string;
  topics: { id: string; name: string }[];
  moreTopics: number;
  onAllTopics: () => void;
  subjectName?: string;
}) {
  return (
    <div>
      <p id={id} tabIndex={-1} className="mb-2 text-[0.78rem] font-semibold tracking-snugg text-paper/70 focus:outline-none">
        {optional ? (
          <>
            Steps <span className="font-normal text-paper/45">· optional, ticked off on the way</span>
          </>
        ) : (
          "Steps to complete"
        )}
      </p>
      {steps.length > 0 && (
        <ul className="mb-2 space-y-2">
          {steps.map((m, i) => (
            <li key={m.id} className="flex items-center gap-2">
              <Input
                value={m.title}
                onChange={(e) => onChange(steps.map((x) => (x.id === m.id ? { ...x, title: e.target.value } : x)))}
                placeholder={`Step ${i + 1}`}
                aria-label={`Step ${i + 1}`}
                maxLength={120}
                className="flex-1"
              />
              <Input
                type="date"
                value={m.dueOn ?? ""}
                onChange={(e) => onChange(steps.map((x) => (x.id === m.id ? { ...x, dueOn: e.target.value || undefined } : x)))}
                aria-label={`Step ${i + 1} due`}
                className="hidden w-40 shrink-0 sm:block"
              />
              <button
                type="button"
                onClick={() => onChange(steps.filter((x) => x.id !== m.id))}
                aria-label={`Remove step ${i + 1}`}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-paper/45 hover:bg-paper/[0.06] hover:text-paper"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => onChange([...steps, { id: uid("gm"), title: "" }])}
        className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
      >
        <Plus className="h-3.5 w-3.5" /> Add a step
      </button>
      {topics.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-[0.72rem] text-paper/60">Add from your {subjectName} topics:</p>
          <div className="flex flex-wrap gap-1.5">
            {topics.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChange([...steps.filter((s) => s.title.trim()), { id: uid("gm"), title: t.name }])}
                className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line px-3 py-1 text-[0.74rem] font-semibold text-paper/75 hover:border-accent/45 hover:text-accent"
              >
                <Plus className="h-3 w-3" aria-hidden /> {t.name}
              </button>
            ))}
            {moreTopics > 0 && (
              <button type="button" onClick={onAllTopics} className="min-h-9 px-2 text-[0.74rem] font-semibold text-accent hover:underline">
                {moreTopics} more
              </button>
            )}
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="field-error mt-1 text-[0.72rem] font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
