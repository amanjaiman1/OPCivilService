"use client";

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import type { Goal } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import { computeGoalProgress, type GoalData } from "@/lib/goals";
import { goalCapability, goalUnitWord, type GoalTypeId } from "@/lib/intent/capabilities";
import {
  blankPlan,
  changesMeasurement,
  goalFromPlan,
  keptPeriodLabel,
  periodPhrase,
  periodSpan,
  planFromGoal,
  planFromIntent,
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
import { editChanges, windowChange } from "@/lib/ascend";
import { INTENT_ICON } from "@/components/intent/intent-ui";
import { toISODate, uid } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   A GOAL BEING DECIDED (Project INTENT, kept whole for ASCEND)
   Everything the goal form knows while a goal is being created or
   edited: the sentence and what the INTENT Engine read in it, the
   one-question clarifications, the template, the plan and the fields
   the student set by hand (which a refined sentence never overwrites),
   and the goal the plan would save. The Goal Studio (/goals) and the
   goal dialog in Daily Capture both use it, so there is one INTENT
   form, not two. Moved here from goal-form.tsx without changing what
   it does; ASCEND adds only `dirty` and the period-change question.

   Editing an existing goal never re-reads its name: it opens on the
   goal's saved configuration, and a change to what it measures, or to
   which records it counts, asks for a yes, with the effect shown first.
   ════════════════════════════════════════════════════════════════ */

/** Whether a number typed for one goal type still means the same for another: hours to hours, not hours to mocks. */
function sameUnit(a: ReturnType<typeof goalCapability>, b: ReturnType<typeof goalCapability>): boolean {
  return a.unit.many === b.unit.many && Boolean(a.percent) === Boolean(b.percent) && a.tracking !== "self" && b.tracking !== "self";
}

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

export const TRACKING_LABEL: Record<GoalTracking, { label: string; hint: string }> = {
  auto: { label: "Update automatically from my records", hint: "Nothing to enter: it reads what you already record." },
  self: { label: "I'll enter my progress myself", hint: "For anything DoOrDie doesn't record." },
  steps: { label: "Use a checklist", hint: "Break it into steps and tick them off." },
  done: { label: "Just mark it complete", hint: "No number to track." },
};

export function useGoalDraft({
  open,
  initial,
  isNew,
  intent,
  data,
}: {
  open: boolean;
  initial: Goal;
  isNew: boolean;
  /** Start a new goal from this sentence (`?intent=`, an example, or the habit form). */
  intent?: string;
  data: GoalData;
}) {
  const subjects = useChronicle((s) => s.subjects);
  const dailyHourTarget = useChronicle((s) => s.profile.dailyHourTarget);
  const timeFormat = useChronicle((s) => s.profile.timeFormat);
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
  const [confirmPeriod, setConfirmPeriod] = useState(false);
  const [allTopics, setAllTopics] = useState(false);
  // What the draft opened as, so "changed" means changed by the student here.
  const start = useRef<{ text: string; plan: string }>({ text: "", plan: "" });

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
    setConfirmPeriod(false);
    setAllTopics(false);
    if (isNew) {
      const sentence = intent?.trim() ?? "";
      const preset = new Set<PlanField>(initial.category && initial.category !== "Study" ? ["category"] : []);
      const base: GoalPlan = { ...blankPlan(), category: initial.category ?? "Study" };
      const r = sentence ? resolve(sentence, {}, ctx) : null;
      const p = r ? planFromIntent(r, base, preset, today) : base;
      setText(sentence);
      setPlan(p);
      setExplicit(preset);
      setAutoType(r?.goal?.tracking === "auto" ? r.goal.metric : null);
      setMoreOpen(false);
      start.current = { text: sentence, plan: JSON.stringify(p) };
    } else {
      const p = planFromGoal(initial, today);
      setText("");
      setPlan(p);
      setExplicit(new Set<PlanField>(["title", "type", "target", "unit", "period", "subjectId", "category", "steps"]));
      setAutoType(goalCapability(p.type).tracking === "auto" ? p.type : null);
      setMoreOpen(Boolean(initial.metricLabel));
      start.current = { text: "", plan: JSON.stringify(p) };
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
  // ASCEND: a new time period for a goal that reads records changes which records count.
  const periodChange = useMemo(() => (!isNew && !measuring ? windowChange(initial, goal, today) : null), [isNew, measuring, initial, goal, today]);
  const show = (k: keyof PlanErrors) => (touched ? errors[k] : undefined);
  // Anything decided here since it opened, that Finish would keep and leaving would lose.
  // (Nothing is dirty until the draft has opened.)
  const dirty = start.current.plan !== "" && (isNew ? text !== start.current.text || JSON.stringify(plan) !== start.current.plan : editChanges(initial, goal));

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
    setConfirmPeriod(false);
  }

  function setSteps(steps: GoalPlan["steps"]) {
    setPlan((p) => ({ ...p, steps }));
    mark("steps");
  }

  /**
   * Ready to Finish: nothing to fix and every needed yes given. Otherwise it
   * shows what's wrong and moves the keyboard there, and returns false.
   */
  function check(): boolean {
    // Nothing chosen yet: the place to start is the sentence.
    if (!hasSuggestion) {
      setTouched(true);
      document.getElementById(`${formId}-intent`)?.focus();
      return false;
    }
    setTouched(true);
    if (!valid || (measuring && !confirmChange) || (periodChange && !confirmPeriod)) {
      const first = (["title", "target", "subject", "period", "deadline", "steps", "current"] as const).find((k) => errors[k]);
      if (first === "deadline" && plan.period !== "byDate") setMoreOpen(true);
      const target = first ?? (measuring && !confirmChange ? "confirm" : "confirm-period");
      window.setTimeout(() => document.getElementById(`${formId}-${target}`)?.focus(), 40);
      return false;
    }
    return true;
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

  return {
    formId,
    today,
    subjects,
    isNew,
    initial,
    text,
    result,
    answers,
    plan,
    setPlan,
    effective,
    title,
    explicit,
    mark,
    templateId,
    templates,
    cap,
    subjectName,
    subject,
    hasSuggestion,
    goal,
    keepLabel,
    errors,
    valid,
    preview,
    measuring,
    before,
    periodChange,
    confirmChange,
    setConfirmChange,
    confirmPeriod,
    setConfirmPeriod,
    show,
    touched,
    dirty,
    typesOpen,
    setTypesOpen,
    trackingOpen,
    setTrackingOpen,
    moreOpen,
    setMoreOpen,
    allTopics,
    setAllTopics,
    trackingChoices,
    unitWord,
    span,
    topicChoices,
    usesPeriodSelect,
    applyText,
    answer,
    pickTemplate,
    setType,
    setTracking,
    setPeriod,
    setSteps,
    check,
  };
}

export type GoalDraftState = ReturnType<typeof useGoalDraft>;
