"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Flag, Info, Link2, Plus, Sparkles, Target, Trash2, TriangleAlert } from "lucide-react";
import type { ISODate, PlanItem, PlanItemKind, PlanLevel, RoadmapPlan } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import { batchAccountWrites, didAccountSnapshotWriteFail, getActiveAccountId } from "@/lib/account/scope";
import { useAccount } from "@/components/account/account-session";
import {
  CATEGORY_SUGGESTIONS,
  LIMITS,
  MONTH_NAMES,
  PLAN_PRIORITIES,
  WEEKDAY_NAMES,
  blankPlan,
  carryable,
  formatDay,
  formatDayShort,
  formatSpan,
  isArchived,
  isISODate,
  monthEnd,
  monthKeyOf,
  monthStart,
  outsidePlan,
  overlapDays,
  overlappingWeeks,
  parentCandidates,
  periodLabel,
  planName,
  samePeriod,
  timingOf,
  validatePlan,
  weekEnd,
  yearRange,
  type PlanErrors,
} from "@/lib/roadmap";
import {
  INTENTION_EXAMPLES,
  ITEM_MEANING,
  ITEM_NOUN,
  LEVEL_PROMISE,
  LEVEL_TITLE,
  NO_OPTIONS,
  carrySourceFor,
  childrenToCreate,
  count,
  draftPlanFor,
  independentsFor,
  landedAsIntended,
  periodChoices,
  periodChosen,
  periodInWords,
  planFieldsSignature,
  planToSave,
  splitLines,
  studioConflict,
  studioItem,
  studioSignature,
  studioWorkSignature,
  withPeriod,
  type StudioOptions,
  type StudioRequest,
} from "@/lib/horizon";
import { relatedGoalFor } from "@/lib/intent/related";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";
import { GoalPicker } from "./goal-picker";
import { LevelMark, useHorizon } from "./horizon-bits";
import { dropStudio, keepStudio, keptStudio } from "./horizon-drafts";
import { useToday, useWeekStart } from "./shared";
import styles from "./horizon.module.css";
import { useUnsavedWork } from "@/lib/work-in-progress";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — the Planning Studio
   A page of its own, in four steps, for making a plan or changing one:

     1 Direction   how far ahead: the next 7 days, a month or a year,
                   and exactly which (custom years and the week start
                   kept); a period that already has a plan says so and
                   offers that plan instead
     2 Intention   what you'd like to achieve: the name, the focus, and
                   for a year or month its strategic objectives
     3 Actions     what you'll actually do: activities, a week's
                   objectives (shared with Short Term Goals) and
                   milestones, each with optional details; and, only if
                   ticked, child plans, plans brought in, and last
                   week's unfinished work
     4 Review      what will be saved, then Finish planning

   Only the period is needed. Finish planning is on screen at every step,
   so a plan can be made in one press once the period is right.

   Nothing is saved until Finish. Then, in one write: validate, save
   through the store's own actions, read the plan back to check it
   landed as meant, and only then go back where you came from with the
   plan marked. If this browser refuses to store it, the plans are put
   back as they were and you stay here with everything you wrote, and a
   Try again. Pressing Finish twice saves once; another account opening
   meanwhile stops the save; a plan deleted, archived or changed
   elsewhere while you edit it is said, never overwritten silently.

   Left another way (Back, the phone's back gesture, another page), what
   was written is kept in memory for this account (horizon-drafts.ts)
   and offered again; leaving with the Back button asks first.
   ════════════════════════════════════════════════════════════════ */

export interface StudioState {
  level: PlanLevel | null;
  plan: RoadmapPlan;
  items: PlanItem[];
  options: StudioOptions;
  parentTouched: boolean;
  customDates: boolean;
  step: number;
  /** Editing: the plan's own fields when the Studio opened, to notice a change made elsewhere. */
  openedSig: string | null;
}

export interface StudioFinished {
  planId: string;
  isNew: boolean;
  savedAt: string;
}

type Failure =
  | { kind: "storage" | "error" | "account" | "deleted" | "archived" | "changed" }
  | { kind: "taken"; twin?: RoadmapPlan };

const STEPS = ["Direction", "Intention", "Actions", "Review"] as const;
const LEVELS: PlanLevel[] = ["week", "month", "year"];

export function requestKey(r: StudioRequest): string {
  return r.mode === "edit" ? `edit:${r.planId}` : `new:${r.level ?? ""}:${r.start ?? r.month ?? r.year ?? ""}:${r.parentId === null ? "none" : (r.parentId ?? "")}:${r.carryFrom ?? ""}`;
}

const clonePlan = (p: RoadmapPlan): RoadmapPlan => ({
  ...p,
  objectives: p.objectives ? [...p.objectives] : undefined,
  goalIds: p.goalIds ? [...p.goalIds] : undefined,
});

const isCalendarYear = (p: RoadmapPlan) => p.year != null && p.start === `${p.year}-01-01` && p.end === `${p.year}-12-31`;

function freshState(request: StudioRequest, plans: RoadmapPlan[], today: ISODate, weekStart: number): StudioState | null {
  if (request.mode === "edit") {
    const stored = plans.find((p) => p.id === request.planId);
    if (!stored) return null;
    return {
      level: stored.level,
      plan: clonePlan(stored),
      items: [],
      options: { ...NO_OPTIONS, adopt: false },
      parentTouched: true,
      customDates: stored.level === "year" && !isCalendarYear(stored),
      step: 1,
      openedSig: planFieldsSignature(stored),
    };
  }
  const level = request.level ?? null;
  const skip = periodChosen(request);
  return {
    level,
    plan: draftPlanFor(request, level ?? "week", plans, today, weekStart),
    items: [],
    // Nothing is carried, created or brought in unless ticked in step 3, where it's offered.
    options: { ...NO_OPTIONS },
    parentTouched: request.parentId !== undefined,
    customDates: false,
    step: skip ? 1 : 0,
    openedSig: null,
  };
}

export function HorizonStudio({ request, plans, onFinished }: { request: StudioRequest; plans: RoadmapPlan[]; onFinished: (r: StudioFinished) => void }) {
  const { mode, accountId } = useAccount();
  const today = useToday();
  const weekStart = useWeekStart();
  const nav = useHorizon();
  const confirm = useConfirm();
  const reduce = useReducedMotion();
  const ids = useId();

  const key = requestKey(request);
  const fresh = useRef<StudioState | null>(null);
  if (fresh.current === null) fresh.current = freshState(request, plans, today, weekStart);
  // A new plan: only what was written counts as a change (choosing the period isn't); a plan being changed: anything.
  const sign = (x: StudioState) => (request.mode === "edit" ? studioSignature(x) : studioWorkSignature(x));
  const baseline = useRef(fresh.current ? sign(fresh.current) : "");
  const resumedFrom = useRef(keptStudio<StudioState>(accountId)?.requestKey === key);
  const [state, setStateRaw] = useState<StudioState | null>(() => (resumedFrom.current ? keptStudio<StudioState>(accountId)!.state : fresh.current));
  const stateRef = useRef(state);
  const setState = useCallback((fn: (s: StudioState) => StudioState) => {
    setStateRaw((s) => {
      if (!s) return s;
      const next = fn(s);
      stateRef.current = next;
      return next;
    });
  }, []);
  stateRef.current = state;

  const [asNew, setAsNew] = useState(false);
  const editing = request.mode === "edit" && !asNew;
  const [touched, setTouched] = useState(false);
  const [phase, setPhase] = useState<"idle" | "saving">("idle");
  const [failure, setFailure] = useState<Failure | null>(null);
  // "Keep my changes" after a change made elsewhere: read by the save that follows it.
  const overwrite = useRef(false);
  const busy = useRef(false);
  const finished = useRef(false);
  const discarded = useRef(false);
  const owner = useRef(getActiveAccountId());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const stage = useRef<HTMLDivElement>(null);
  const direction = useRef(1);

  const dirty = state ? sign(state) !== baseline.current : false;

  // The demo's bar sticks to the top of the page too: the Studio's bar sticks just under it.
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>('main [role="region"][aria-label="Demo"]');
    const el = root.current;
    if (!bar || !el) return;
    const place = () => el.style.setProperty("--horizon-stick", `${bar.offsetHeight + 8}px`);
    place();
    const watch = new ResizeObserver(place);
    watch.observe(bar);
    return () => watch.disconnect();
  }, []);

  // Unsaved changes: nothing that waits for a calm moment (a release's announcement) interrupts them.
  useUnsavedWork("horizon-studio", dirty, "The plan you're making");

  // Closing or reloading the tab with something unsaved asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (finished.current || discarded.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Left without Finish (Back, another page): what was written is kept for a moment, to come back to.
  useEffect(
    () => () => {
      const s = stateRef.current;
      if (finished.current || discarded.current || !s || owner.current !== getActiveAccountId() || !accountId) return;
      if (sign(s) === baseline.current) return;
      keepStudio<StudioState>({ accountId, requestKey: key, request, label: s.plan.title?.trim() || planName({ ...s.plan, title: undefined }), state: s });
    },
    // As it closes only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Ctrl/Cmd+Enter finishes from anywhere in the Studio.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !document.querySelector('[role="dialog"][aria-modal="true"]')) {
        e.preventDefault();
        void finish();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const stored = request.mode === "edit" ? plans.find((p) => p.id === request.planId) : undefined;

  if (!state) {
    return (
      <div className={styles.view} data-testid="horizon-studio-missing">
        <div className={styles.missing}>
          <p className={styles.missingTitle}>This plan isn&apos;t here any more</p>
          <p className={styles.missingText}>It may have been deleted, on this device or another.</p>
          <Button variant="ghost" onClick={() => nav.leave({ kind: "journey" }, { replace: true })}>
            Back to the Roadmap
          </Button>
        </div>
      </div>
    );
  }
  if (editing && stored && isArchived(plans, stored) && !failure) {
    return (
      <div className={styles.view} data-testid="horizon-studio-archived">
        <div className={styles.missing}>
          <p className={styles.missingTitle}>“{planName(stored)}” is archived</p>
          <p className={styles.missingText}>It&apos;s kept as history. Restore it from its page to plan in it again.</p>
          <Button variant="ghost" onClick={() => nav.leave({ kind: "plan", planId: stored.id }, { replace: true })}>
            Open the plan
          </Button>
        </div>
      </div>
    );
  }

  const s = state;
  const level = s.level;
  const plan = s.plan;
  const errors: PlanErrors = level ? validatePlan(plan, plans) : {};
  const twin = level ? samePeriod(plans, plan) : undefined;
  const periodOk = Boolean(level) && !errors.year && !errors.dates && !errors.period && !errors.parent;
  const show = (k: keyof PlanErrors) => (touched || k === "period" ? errors[k] : undefined);

  const independents = level && !editing ? independentsFor(plans, plan) : [];
  const children = level && !editing ? childrenToCreate(plans, plan, weekStart) : [];
  const carrySource = level === "week" && !editing ? carrySourceFor(plans, plan, request.carryFrom) : undefined;
  const carryList = carrySource ? carryable(plans, carrySource) : [];

  function goStep(i: number) {
    direction.current = i >= s.step ? 1 : -1;
    setState((x) => ({ ...x, step: i }));
    requestAnimationFrame(() => {
      document.querySelector("main")?.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      stage.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    });
  }

  /** The first thing on this step that needs attention, brought into view with the cursor on it. */
  function showProblem() {
    requestAnimationFrame(() => {
      const el = stage.current?.querySelector<HTMLElement>('[data-testid="horizon-period-taken"], [role="alert"], [aria-invalid="true"]');
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      const target = el.matches("input, select, textarea, button") ? el : el.querySelector<HTMLElement>("button, input, select");
      target?.focus({ preventScroll: true });
    });
  }

  function next() {
    if (s.step === 0) {
      setTouched(true);
      if (!periodOk) {
        showProblem();
        return;
      }
    }
    if (s.step === 1 && errors.title) {
      setTouched(true);
      showProblem();
      return;
    }
    goStep(Math.min(3, s.step + 1));
  }

  const patchPlan = (p: Partial<RoadmapPlan>) => setState((x) => ({ ...x, plan: { ...x.plan, ...p } }));

  function chooseLevel(lv: PlanLevel) {
    if (editing) return;
    setState((x) => {
      const base = draftPlanFor({ ...request, level: lv, start: lv === "week" ? request.start : undefined }, lv, plans, today, weekStart, x.plan.createdAt);
      const keep = { title: x.plan.title, focus: x.plan.focus, outcomes: x.plan.outcomes, notes: x.plan.notes, goalIds: x.plan.goalIds, objectives: lv === "week" ? undefined : x.plan.objectives };
      // Items the new level doesn't hold stay out (a year has no activities; only a week has item objectives).
      const items = x.items.filter((i) => (lv === "year" ? i.kind === "milestone" : lv === "month" ? i.kind !== "objective" : true));
      return { ...x, level: lv, plan: { ...base, id: x.level === lv ? x.plan.id : base.id, ...keep }, items, customDates: false, parentTouched: request.parentId !== undefined, options: { ...x.options, children: false } };
    });
  }

  function setPeriod(next: Partial<Pick<RoadmapPlan, "start" | "end" | "year">>) {
    setState((x) => ({ ...x, plan: withPeriod(x.plan, next, plans, x.parentTouched || editing) }));
  }

  async function exit() {
    if (dirty) {
      const ok = await confirm({
        title: "Leave without saving this plan?",
        description: "Nothing here has been saved yet. Keep planning, or let it go.",
        confirmLabel: "Discard plan",
        cancelLabel: "Keep planning",
        tone: "danger",
      });
      if (!ok) return;
      discarded.current = true;
      dropStudio();
    }
    nav.leave(nav.origin ?? (editing && stored ? { kind: "plan", planId: stored.id } : { kind: "journey" }), { replace: true });
  }

  /** Finish planning: everything in one write, checked, or nothing changed at all. */
  async function finish() {
    // Once finished, further presses (before the page has moved on) do nothing.
    if (busy.current || finished.current || !stateRef.current?.level) return;
    busy.current = true;
    setPhase("saving");
    setFailure(null);
    setTouched(true);
    let before: RoadmapPlan[] | null = null;
    try {
      // "Saving…" is painted first: the write itself holds the page while it runs.
      await new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done, 0)));
      const cur = stateRef.current;
      if (!alive.current || !cur || !cur.level) return;
      if (getActiveAccountId() !== owner.current) {
        setFailure({ kind: "account" });
        return;
      }
      const store = useChronicle.getState();
      before = store.plans;
      const there = before.find((p) => p.id === cur.plan.id);
      if (editing) {
        const conflict = studioConflict(cur.openedSig, there, before);
        if (conflict && !(conflict === "changed" && overwrite.current)) {
          setFailure({ kind: conflict });
          return;
        }
      }
      const errs = validatePlan(cur.plan, before);
      if (Object.keys(errs).length) {
        if (errs.period) setFailure({ kind: "taken", twin: samePeriod(before, cur.plan) });
        if (cur.step !== 0 && (errs.year || errs.dates || errs.period || errs.parent)) goStep(0);
        else if (cur.step !== 1 && errs.title) goStep(1);
        return;
      }
      const tooLong = cur.items.find((i) => i.title.trim().length > LIMITS.itemTitle);
      if (tooLong) {
        if (cur.step !== 2) goStep(2);
        return;
      }
      const intended = planToSave(cur.plan, cur.items, editing ? there : undefined);
      let saved = false;
      batchAccountWrites(() => {
        saved = store.savePlan(intended);
        if (!saved || editing) return;
        const now = () => useChronicle.getState();
        const latest = now().plans;
        if (cur.options.adopt) {
          const adopt = independentsFor(latest, intended);
          if (adopt.length) now().setPlanParent(adopt.map((p) => p.id), intended.id);
        }
        if (cur.options.children) {
          const kids = childrenToCreate(now().plans, intended, weekStart);
          if (kids.length) now().addPlans(kids);
        }
        if (cur.options.carry && intended.level === "week") {
          const from = carrySourceFor(now().plans, intended, request.carryFrom);
          const list = from ? carryable(now().plans, from) : [];
          if (from && list.length) now().carryForward(from.id, list.map((i) => i.id), intended.id);
        }
      });
      if (!saved) {
        setFailure({ kind: "taken", twin: samePeriod(useChronicle.getState().plans, intended) });
        return;
      }
      const back = useChronicle.getState().plans.find((p) => p.id === intended.id);
      if (!back || !landedAsIntended(intended, back)) {
        // Not what was meant: all of it is undone, and the plan stays here to try again.
        useChronicle.setState({ plans: before });
        setFailure({ kind: "error" });
        return;
      }
      if (mode !== "demo" && didAccountSnapshotWriteFail()) {
        // This browser didn't keep it: the plans go back as they were, and the plan stays here to try again.
        useChronicle.setState({ plans: before });
        setFailure({ kind: "storage" });
        return;
      }
      finished.current = true;
      dropStudio();
      onFinished({ planId: intended.id, isNew: !editing, savedAt: back.updatedAt });
    } catch {
      // Whatever part of the write happened is undone too.
      if (before && useChronicle.getState().plans !== before) useChronicle.setState({ plans: before });
      setFailure({ kind: "error" });
    } finally {
      busy.current = false;
      if (alive.current) setPhase("idle");
    }
  }

  function useLatest() {
    const latest = useChronicle.getState().plans.find((p) => p.id === request.planId);
    if (!latest) return;
    setState((x) => ({ ...x, plan: clonePlan(latest), openedSig: planFieldsSignature(latest), customDates: latest.level === "year" && !isCalendarYear(latest) }));
    overwrite.current = false;
    setFailure(null);
  }

  function saveAsNew() {
    setAsNew(true);
    setState((x) => {
      const fresh = blankPlan(x.plan.level, { start: x.plan.start, year: x.plan.year, month: monthKeyOf(x.plan.start) });
      // The plan as it was opened goes with it, items too; their carry links pointed at the plan that's gone.
      const kept = (x.plan.items ?? []).map(({ carriedFrom: _from, carriedTo: _to, ...it }) => it);
      const out: RoadmapPlan = { ...x.plan, id: fresh.id, createdAt: fresh.createdAt, updatedAt: fresh.updatedAt, items: kept };
      delete out.review;
      delete out.archivedAt;
      if (out.parentId && !useChronicle.getState().plans.some((p) => p.id === out.parentId)) delete out.parentId;
      return { ...x, plan: out, openedSig: null };
    });
    setFailure(null);
  }

  const canVisit = (i: number) => i === 0 || (Boolean(level) && (periodOk || i <= s.step));
  const stepTitle = STEPS[s.step];
  const defaultName = level ? planName({ ...plan, title: undefined }) : "";

  return (
    <section ref={root} className={styles.studio} aria-label={editing ? `Changing “${planName(plan)}”` : "Planning Studio"} data-testid="horizon-studio" data-step={s.step}>
      <h1 className="sr-only">{editing ? `Change “${planName(stored ?? plan)}”` : "Plan something new"}</h1>

      {/* Back, where you are, Finish: a glass bar that stays at the top. */}
      <div className={styles.studioBar}>
        <button type="button" className={styles.backButton} onClick={() => void exit()} disabled={phase === "saving"} data-testid="horizon-studio-back" aria-label={editing ? "Back to the plan" : "Back to the Roadmap"}>
          <ArrowLeft className="h-4 w-4" aria-hidden />
          <span className={styles.backLong}>{editing ? "Back to the plan" : "Back to the Roadmap"}</span>
        </button>
        <nav aria-label="Planning steps" className={styles.stepperWrap}>
          <ol className={styles.stepper}>
            {STEPS.map((label, i) => (
              <li key={label}>
                <button
                  type="button"
                  className={styles.stepButton}
                  aria-current={i === s.step ? "step" : undefined}
                  data-done={i < s.step ? "true" : undefined}
                  disabled={!canVisit(i) || phase === "saving"}
                  onClick={() => goStep(i)}
                >
                  <span className={styles.stepNum} aria-hidden>
                    {i < s.step ? <Check className="h-3 w-3" strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={styles.stepLabel}>
                    <span className="sr-only">Step {i + 1}: </span>
                    {label}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <span className={styles.stepShort} aria-hidden>
            {s.step + 1}/4 · {stepTitle}
          </span>
        </nav>
        <span className={styles.studioSave} data-testid="horizon-studio-save" role="status">
          {phase === "saving" ? "Saving…" : failure && (failure.kind === "storage" || failure.kind === "error") ? "Couldn't save" : "Not saved yet"}
        </span>
        <Button onClick={() => void finish()} busy={phase === "saving"} disabled={!level} className={styles.finish} hint="Saves the plan and takes you back. You can change it any time." data-testid="horizon-finish">
          {phase !== "saving" && <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden />}
          Finish planning
        </Button>
      </div>

      {resumedFrom.current && !failure && (
        <p className={styles.studioNote} role="status" data-testid="horizon-studio-resumed">
          <Info className="h-4 w-4 shrink-0" aria-hidden /> Here&apos;s what you were planning. It isn&apos;t saved until you press Finish planning.
        </p>
      )}
      {failure && (
        <FailureNotice
          failure={failure}
          onRetry={() => void finish()}
          onOpen={(id) => nav.go({ kind: "plan", planId: id })}
          onKeepMine={() => {
            overwrite.current = true;
            setFailure(null);
            void finish();
          }}
          onUseLatest={useLatest}
          onSaveAsNew={saveAsNew}
          planId={plan.id}
        />
      )}

      <div ref={stage} className={styles.studioStage}>
        <AnimatePresence mode="wait" initial={false} custom={direction.current}>
          <motion.div
            key={s.step}
            custom={direction.current}
            initial={reduce ? false : { opacity: 0, x: direction.current * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: direction.current * -16 }}
            transition={{ duration: reduce ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={styles.studioStep}
            data-testid={`horizon-step-${s.step}`}
          >
            {s.step === 0 && (
              <StepDirection
                state={s}
                editing={editing}
                plans={plans}
                errors={errors}
                show={show}
                twin={twin}
                chooseLevel={chooseLevel}
                setPeriod={setPeriod}
                setState={setState}
                today={today}
                weekStart={weekStart}
                onOpenTwin={(id) => nav.go({ kind: "plan", planId: id })}
              />
            )}
            {s.step === 1 && <StepIntention state={s} patchPlan={patchPlan} show={show} defaultName={defaultName} />}
            {s.step === 2 && (
              <StepActions
                state={s}
                setState={setState}
                editing={editing}
                stored={editing ? stored : undefined}
                independents={independents}
                childPlans={children}
                carrySource={carrySource}
                carryCount={carryList.length}
              />
            )}
            {s.step === 3 && (
              <StepReview
                state={s}
                plans={plans}
                editing={editing}
                stored={editing ? stored : undefined}
                defaultName={defaultName}
                independents={s.options.adopt ? independents.length : 0}
                childPlans={s.options.children ? children.length : 0}
                carry={s.options.carry && carrySource ? { from: carrySource, n: carryList.length } : null}
                onEdit={goStep}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className={styles.studioFoot}>
        {s.step > 0 ? (
          <Button variant="ghost" onClick={() => goStep(s.step - 1)} disabled={phase === "saving"} data-testid="horizon-step-back">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back
          </Button>
        ) : (
          <span />
        )}
        {s.step < 3 ? (
          <Button variant={s.step === 0 && !level ? "ghost" : "outline"} onClick={next} disabled={!level || phase === "saving"} data-testid="horizon-step-next">
            Next: {STEPS[s.step + 1]} <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        ) : (
          <Button size="lg" onClick={() => void finish()} busy={phase === "saving"} disabled={!level} data-testid="horizon-finish-bottom">
            {phase !== "saving" && <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden />}
            Finish planning
          </Button>
        )}
      </div>
      <p className={styles.studioHint} id={`${ids}-hint`}>
        {level ? (
          <>
            Only the period is needed. Finish planning saves {editing ? "your changes" : "it"} as it is now{s.step < 3 ? "; the other steps are optional" : ""}.
          </>
        ) : (
          "Choose how far ahead you'd like to plan."
        )}
      </p>
    </section>
  );
}

/* ── what went wrong, and what to do ─────────────────────────────── */

function FailureNotice({
  failure,
  onRetry,
  onOpen,
  onKeepMine,
  onUseLatest,
  onSaveAsNew,
  planId,
}: {
  failure: Failure;
  onRetry: () => void;
  onOpen: (id: string) => void;
  onKeepMine: () => void;
  onUseLatest: () => void;
  onSaveAsNew: () => void;
  planId: string;
}) {
  let text: string;
  let actions: React.ReactNode = null;
  switch (failure.kind) {
    case "storage":
      text = "This browser didn't keep your plan, so it isn't saved on this device yet. Everything you wrote is still here.";
      actions = (
        <Button size="sm" onClick={onRetry} data-testid="horizon-retry">
          Try again
        </Button>
      );
      break;
    case "error":
      text = "Something went wrong while saving. Everything you wrote is still here.";
      actions = (
        <Button size="sm" onClick={onRetry} data-testid="horizon-retry">
          Try again
        </Button>
      );
      break;
    case "account":
      text = "Another account is open now, so this plan wasn't saved to it.";
      break;
    case "taken":
      text = failure.twin ? `You already have a plan for ${periodLabel(failure.twin)}: “${planName(failure.twin)}”.` : "That period already has a plan.";
      actions = failure.twin ? (
        <Button size="sm" variant="outline" onClick={() => onOpen(failure.twin!.id)}>
          Open that plan
        </Button>
      ) : null;
      break;
    case "deleted":
      text = "This plan was deleted in another tab or on another device. What you wrote here is still here.";
      actions = (
        <Button size="sm" onClick={onSaveAsNew} data-testid="horizon-save-as-new">
          Save as a new plan
        </Button>
      );
      break;
    case "archived":
      text = "This plan was archived in another tab or on another device. Restore it to make changes.";
      actions = (
        <Button size="sm" variant="outline" onClick={() => onOpen(planId)}>
          Open the plan
        </Button>
      );
      break;
    case "changed":
      text = "This plan was changed in another tab or on another device while you were editing it.";
      actions = (
        <>
          <Button size="sm" onClick={onKeepMine} data-testid="horizon-keep-mine">
            Keep my changes
          </Button>
          <Button size="sm" variant="ghost" onClick={onUseLatest}>
            Use the latest version
          </Button>
        </>
      );
      break;
  }
  return (
    <div className={styles.notice} data-tone="problem" role="alert" data-testid="horizon-studio-failure" data-kind={failure.kind}>
      <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{text}</span>
      {actions && <span className={styles.noticeActions}>{actions}</span>}
    </div>
  );
}

/* ── 1 · Direction ───────────────────────────────────────────────── */

function StepDirection({
  state: s,
  editing,
  plans,
  errors,
  show,
  twin,
  chooseLevel,
  setPeriod,
  setState,
  today,
  weekStart,
  onOpenTwin,
}: {
  state: StudioState;
  editing: boolean;
  plans: RoadmapPlan[];
  errors: PlanErrors;
  show: (k: keyof PlanErrors) => string | undefined;
  twin?: RoadmapPlan;
  chooseLevel: (lv: PlanLevel) => void;
  setPeriod: (p: Partial<Pick<RoadmapPlan, "start" | "end" | "year">>) => void;
  setState: (fn: (s: StudioState) => StudioState) => void;
  today: ISODate;
  weekStart: number;
  onOpenTwin: (id: string) => void;
}) {
  const plan = s.plan;
  const level = s.level;
  const updateProfile = useChronicle((x) => x.updateProfile);
  const candidates = useMemo(() => (level && level !== "year" ? parentCandidates(plans, plan) : []), [plans, plan, level]);
  const overlaps = level === "week" ? overlappingWeeks(plans, plan) : [];
  const thisYear = Number(today.slice(0, 4));
  const years = useMemo(() => {
    const list = new Set<number>();
    for (let y = thisYear - 2; y <= thisYear + 6; y++) list.add(y);
    if (plan.year) list.add(plan.year);
    list.add(Number(plan.start.slice(0, 4)));
    return [...list].sort((a, b) => a - b);
  }, [thisYear, plan.year, plan.start]);
  const choices = level ? periodChoices(level, today, weekStart) : [];
  const t = timingOf(plan, today);
  /* Changing a plan's dates may leave plans under it, or dated items, outside them: allowed, and said. */
  const strays = useMemo(() => {
    if (!editing) return { children: 0, items: 0 };
    const stored = plans.find((p) => p.id === plan.id);
    return {
      children: plans.filter((p) => p.parentId === plan.id && overlapDays(p.start, p.end, plan.start, plan.end) === 0).length,
      items: (stored?.items ?? []).filter((it) => outsidePlan(it, plan)).length,
    };
  }, [editing, plans, plan]);

  return (
    <div className={styles.stepBody}>
      <header className={styles.stepHead}>
        <p className={styles.eyebrow}>Step 1 · Choose your direction</p>
        <h2 className={styles.stepTitle} tabIndex={-1}>
          {editing ? "When is this plan for?" : "How far ahead would you like to plan?"}
        </h2>
        {!editing && <p className={styles.stepLede}>Start small if you like. You can always plan further ahead later.</p>}
      </header>

      {!editing ? (
        <div className={styles.levelCards} role="radiogroup" aria-label="How far ahead">
          {LEVELS.map((lv, i) => (
            <button
              key={lv}
              type="button"
              role="radio"
              aria-checked={level === lv}
              className={styles.levelCard}
              data-level={lv}
              onClick={() => chooseLevel(lv)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowRight" && e.key !== "ArrowDown" && e.key !== "ArrowLeft" && e.key !== "ArrowUp") return;
                e.preventDefault();
                const next = LEVELS[(i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : LEVELS.length - 1)) % LEVELS.length];
                chooseLevel(next);
                (e.currentTarget.parentElement?.querySelector(`[data-level="${next}"]`) as HTMLElement | null)?.focus();
              }}
              tabIndex={level ? (level === lv ? 0 : -1) : i === 0 ? 0 : -1}
              data-testid={`horizon-level-${lv}`}
            >
              <LevelArt level={lv} />
              <span className={styles.levelCardTitle}>{LEVEL_TITLE[lv]}</span>
              <span className={styles.levelCardText}>{LEVEL_PROMISE[lv]}</span>
              {lv === "week" && <span className={styles.recommend}>A good place to start</span>}
              <span className={styles.levelCardCheck} aria-hidden>
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className={styles.fixedLevel}>
          <LevelMark level={plan.level} /> {plan.level === "week" ? "A weekly plan" : plan.level === "month" ? "A monthly plan" : "A yearly plan"}
        </p>
      )}

      {level && (
        <fieldset className={styles.periodBox} data-testid="horizon-period">
          <legend className={styles.periodLegend}>{level === "week" ? "Which week?" : level === "month" ? "Which month?" : "Which year?"}</legend>
          {!(level === "year" && s.customDates) && (
            <div className={styles.chips} role="group" aria-label="Quick choices">
              {choices.map((c) => {
                const on = level === "week" ? plan.start === c.start : level === "month" ? monthKeyOf(plan.start) === monthKeyOf(c.start) : plan.year === c.year;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={styles.periodChip}
                    aria-pressed={on}
                    onClick={() => (level === "year" ? setPeriod({ year: c.year, ...yearRange(c.year!) }) : setPeriod({ start: c.start, end: c.end }))}
                  >
                    <span className={styles.periodChipLabel}>{c.label}</span>
                    <span className={styles.periodChipSpan}>{level === "week" ? formatSpan(c.start, c.end) : level === "month" ? MONTH_NAMES[Number(c.start.slice(5, 7)) - 1] : String(c.year)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {level === "week" && (
            <div className={styles.periodFields}>
              <Field label="First day of the week" error={show("dates")}>
                <Input type="date" value={plan.start} onChange={(e) => isISODate(e.target.value) && setPeriod({ start: e.target.value, end: weekEnd(e.target.value) })} data-testid="horizon-week-start" />
              </Field>
              <label className={styles.weekStart} title="A setting for all your weekly plans, saved as you change it.">
                Weeks start on
                <Select
                  value={String(weekStart)}
                  onChange={(e) => {
                    const ws = Number(e.target.value);
                    // "This week" or "Next week" stays that, on the new days.
                    const was = periodChoices("week", today, weekStart).findIndex((c) => c.start === plan.start);
                    updateProfile({ weekStart: ws });
                    if (was >= 0) {
                      const now = periodChoices("week", today, ws)[was];
                      setPeriod({ start: now.start, end: now.end });
                    }
                  }}
                  className="h-9 w-auto py-1 text-[0.8rem]"
                  aria-describedby="horizon-week-start-hint"
                >
                  {WEEKDAY_NAMES.map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </Select>
              </label>
              <p id="horizon-week-start-hint" className={styles.weekStartHint}>
                Your setting for every weekly plan, kept as soon as you change it.
              </p>
            </div>
          )}

          {level === "month" && (
            <div className={styles.periodFields}>
              <Field label="Month">
                <Select
                  value={plan.start.slice(5, 7)}
                  onChange={(e) => {
                    const key = `${plan.start.slice(0, 4)}-${e.target.value}`;
                    setPeriod({ start: monthStart(key), end: monthEnd(key) });
                  }}
                >
                  {MONTH_NAMES.map((m, i) => (
                    <option key={m} value={String(i + 1).padStart(2, "0")}>
                      {m}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Year">
                <Select
                  value={plan.start.slice(0, 4)}
                  onChange={(e) => {
                    const key = `${e.target.value}-${plan.start.slice(5, 7)}`;
                    setPeriod({ start: monthStart(key), end: monthEnd(key) });
                  }}
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}

          {level === "year" && (
            <div className={styles.periodStack}>
              <div className={styles.periodFields}>
                <Field label="Year" error={show("year")}>
                  <Select
                    value={String(plan.year ?? thisYear)}
                    onChange={(e) => {
                      const year = Number(e.target.value);
                      setPeriod(s.customDates ? { year } : { year, ...yearRange(year) });
                    }}
                  >
                    {years.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <label className={styles.checkRow}>
                <input
                  type="checkbox"
                  checked={s.customDates}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setState((x) => ({ ...x, customDates: on, plan: on ? x.plan : withPeriod(x.plan, yearRange(x.plan.year ?? thisYear), plans, x.parentTouched) }));
                  }}
                />
                My year doesn&apos;t run January to December
              </label>
              {s.customDates && (
                <div className={styles.periodFields}>
                  <Field label="Starts">
                    <Input type="date" value={plan.start} onChange={(e) => isISODate(e.target.value) && setPeriod({ start: e.target.value })} data-testid="horizon-year-start" />
                  </Field>
                  <Field label="Ends">
                    <Input type="date" value={plan.end} onChange={(e) => isISODate(e.target.value) && setPeriod({ end: e.target.value })} data-testid="horizon-year-end" />
                  </Field>
                </div>
              )}
              {show("dates") && (
                <p className={styles.fieldError} role="alert">
                  {errors.dates}
                </p>
              )}
            </div>
          )}

          <p className={styles.periodSays} data-testid="horizon-period-says">
            <span className={styles.periodSaysMain}>{periodInWords(plan)}</span>
            <span className={styles.periodSaysNote}>
              {t.state === "current" ? (t.daysLeft === 0 ? "Today is its last day" : `${t.daysLeft} day${t.daysLeft === 1 ? "" : "s"} left in it`) : t.state === "upcoming" ? `Starts ${formatDay(plan.start)}` : `Ended ${formatDay(plan.end)}`}
              {level === "week" && new Date(`${plan.start}T12:00:00`).getDay() !== weekStart ? ` · starts on a ${WEEKDAY_NAMES[new Date(`${plan.start}T12:00:00`).getDay()]}` : ""}
            </span>
          </p>

          {twin && (
            <div className={styles.notice} data-tone="info" role="alert" data-testid="horizon-period-taken">
              <Info className="h-4 w-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">
                You already have a plan for {periodLabel(twin)}: <strong>{planName(twin)}</strong>
                {twin.archivedAt ? " (archived)" : ""}. Open it instead, or choose another {level}.
              </span>
              <span className={styles.noticeActions}>
                <Button size="sm" variant="outline" onClick={() => onOpenTwin(twin.id)}>
                  Open that plan
                </Button>
              </span>
            </div>
          )}
          {overlaps.length > 0 && !twin && (
            <p className={styles.softNote}>
              Overlaps {overlaps.map((w) => planName(w)).join(", ")}. That&apos;s allowed; each keeps its own activities.
            </p>
          )}
          {editing && (strays.children > 0 || strays.items > 0) && (
            <p className={styles.notice} data-tone="info" data-testid="horizon-strays">
              <Info className="h-4 w-4 shrink-0" aria-hidden />
              <span>
                {strays.children > 0 && `${count(strays.children, "plan under this one would", "plans under this one would")} fall outside the new dates. `}
                {strays.items > 0 && `${count(strays.items, "item has a date", "items have dates")} outside the new period. `}
                Nothing is moved for you; they stay as they are and are marked.
              </span>
            </p>
          )}

          {level !== "year" && (
            <div className={styles.parentRow}>
              <Field
                label="Part of"
                error={show("parent")}
                hint={
                  candidates.length
                    ? level === "week"
                      ? "A month or year this week counts towards. Optional."
                      : "A year this month counts towards. Optional."
                    : `No ${level === "week" ? "monthly or yearly" : "yearly"} plan covers these dates, so it stands on its own.`
                }
              >
                <Select
                  value={plan.parentId ?? ""}
                  onChange={(e) => setState((x) => ({ ...x, parentTouched: true, plan: { ...x.plan, parentId: e.target.value || undefined } }))}
                  disabled={!candidates.length && !plan.parentId}
                  data-testid="horizon-parent"
                >
                  <option value="">On its own</option>
                  {plan.parentId && !candidates.some((c) => c.id === plan.parentId) && (
                    <option value={plan.parentId}>
                      {(() => {
                        const p = plans.find((x) => x.id === plan.parentId);
                        return p ? `${planName(p)} (outside these dates)` : "A plan that no longer exists";
                      })()}
                    </option>
                  )}
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {planName(c)}
                      {c.title?.trim() ? ` · ${periodLabel(c)}` : ""} ({c.level === "year" ? "yearly" : "monthly"} plan)
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}
        </fieldset>
      )}
    </div>
  );
}

/** A small picture for each level: seven steps, a month's four weeks to a flag, a year's arc to a summit. */
function LevelArt({ level }: { level: PlanLevel }) {
  return (
    <svg viewBox="0 0 96 40" className={styles.levelArt} aria-hidden focusable="false">
      {level === "week" && (
        <>
          <path d="M6 30C24 30 30 18 48 18S72 30 90 30" className={styles.laPath} />
          {[6, 20, 34, 48, 62, 76, 90].map((x, i) => (
            <circle key={x} cx={x} cy={i === 3 ? 18 : i === 2 || i === 4 ? 21 : i === 1 || i === 5 ? 26 : 30} r={i === 0 ? 3.4 : 2.4} className={i === 0 ? styles.laDotOn : styles.laDot} />
          ))}
        </>
      )}
      {level === "month" && (
        <>
          <path d="M6 32C26 32 30 22 48 22S70 12 86 12" className={styles.laPath} />
          {[
            [6, 32],
            [26, 29],
            [48, 22],
            [68, 16],
          ].map(([x, y], i) => (
            <circle key={x} cx={x} cy={y} r={i === 0 ? 3.6 : 3} className={i === 0 ? styles.laDotOn : styles.laDot} />
          ))}
          <path d="M86 12V2M86 2l7 3-7 3" className={styles.laFlag} />
        </>
      )}
      {level === "year" && (
        <>
          <path d="M4 34Q48 -2 92 34" className={styles.laPath} />
          <path d="M40 18l8-11 8 11" className={styles.laPeak} />
          <circle cx="4" cy="34" r="3.6" className={styles.laDotOn} />
          <circle cx="92" cy="34" r="2.6" className={styles.laDot} />
        </>
      )}
    </svg>
  );
}

/* ── 2 · Intention ───────────────────────────────────────────────── */

function StepIntention({
  state: s,
  patchPlan,
  show,
  defaultName,
}: {
  state: StudioState;
  patchPlan: (p: Partial<RoadmapPlan>) => void;
  show: (k: keyof PlanErrors) => string | undefined;
  defaultName: string;
}) {
  const plan = s.plan;
  const level = s.level ?? "week";
  const objectives = plan.objectives ?? [];
  const goals = useChronicle((x) => x.goals);
  const [more, setMore] = useState(Boolean(plan.outcomes || plan.notes || plan.goalIds?.length));
  // The objective just added takes the cursor before the next key is read (rows are keyed by place, so not autoFocus).
  const [focusAt, setFocusAt] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (focusAt === null) return;
    (document.querySelector(`input[aria-label="Objective ${focusAt + 1}"]`) as HTMLInputElement | null)?.focus();
    setFocusAt(null);
  }, [focusAt]);
  const noun = level === "week" ? "week" : level === "month" ? "month" : "year";
  const titleRef = useRef<HTMLInputElement>(null);
  return (
    <div className={styles.stepBody}>
      <header className={styles.stepHead}>
        <p className={styles.eyebrow}>Step 2 · Define your intention</p>
        <h2 className={styles.stepTitle} tabIndex={-1}>
          What would you like to achieve?
        </h2>
        <p className={styles.stepLede}>A few words in your own language are enough. Everything here is optional.</p>
      </header>

      <div className={styles.intentField}>
        <Field label="Title" hint={`Optional. Without one it's called “${defaultName}”.`} error={show("title")}>
          <Input
            ref={titleRef}
            value={plan.title ?? ""}
            onChange={(e) => patchPlan({ title: e.target.value })}
            placeholder={`e.g. ${INTENTION_EXAMPLES[level][0]}`}
            maxLength={LIMITS.title}
            className={styles.intentInput}
            data-testid="horizon-title"
            autoComplete="off"
          />
        </Field>
        {!(plan.title ?? "").trim() && (
          <div className={styles.examples} role="group" aria-label="Examples you can start from">
            <span className={styles.examplesLabel}>For example</span>
            {INTENTION_EXAMPLES[level].map((ex) => (
              <button
                key={ex}
                type="button"
                className={styles.exampleChip}
                onClick={() => {
                  patchPlan({ title: ex });
                  requestAnimationFrame(() => titleRef.current?.focus());
                }}
              >
                {ex}
              </button>
            ))}
          </div>
        )}
      </div>

      <Field label="Focus" hint="Optional.">
        <Textarea
          value={plan.focus ?? ""}
          onChange={(e) => patchPlan({ focus: e.target.value })}
          placeholder={`What is this ${noun} mainly about?`}
          maxLength={600}
          className="min-h-[72px]"
          data-testid="horizon-focus"
        />
      </Field>

      {level !== "week" && (
        <div className={styles.listEditor}>
          <p className={styles.listLabel}>
            Objectives <span className={styles.listLabelQuiet}>· the few things this {noun} is for</span>
          </p>
          <p className={styles.listHint}>{ITEM_MEANING.objective} For a {noun}, these are your direction; the work itself goes in its weeks and activities.</p>
          {objectives.length > 0 && (
            <ol className={styles.listRows}>
              {objectives.map((o, i) => (
                <li key={i} className={styles.listRow}>
                  <span className={styles.listNum} aria-hidden>
                    {i + 1}
                  </span>
                  <Input
                    value={o}
                    onChange={(e) => patchPlan({ objectives: objectives.map((x, j) => (j === i ? e.target.value : x)) })}
                    placeholder={`Objective ${i + 1}`}
                    aria-label={`Objective ${i + 1}`}
                    maxLength={200}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (objectives.length < LIMITS.objectives && o.trim()) {
                          patchPlan({ objectives: [...objectives.slice(0, i + 1), "", ...objectives.slice(i + 1)] });
                          setFocusAt(i + 1);
                        }
                      }
                    }}
                  />
                  <button type="button" className={styles.rowIcon} onClick={() => patchPlan({ objectives: objectives.filter((_, j) => j !== i) })} aria-label={`Remove objective ${i + 1}`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ol>
          )}
          {objectives.length < LIMITS.objectives && (
            <button
              type="button"
              className={styles.addRow}
              onClick={() => {
                patchPlan({ objectives: [...objectives, ""] });
                setFocusAt(objectives.length);
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden /> Add an objective
            </button>
          )}
        </div>
      )}

      <div className={styles.details}>
        <button type="button" className={styles.detailsToggle} aria-expanded={more} onClick={() => setMore((m) => !m)} data-testid="horizon-more-details">
          <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", more && "rotate-180")} aria-hidden /> More details
          <span className={styles.detailsHint}>Expected outcomes, notes, linked goals</span>
        </button>
        {more && (
          <div className={styles.detailsBody}>
            <Field label="Expected outcomes">
              <Textarea value={plan.outcomes ?? ""} onChange={(e) => patchPlan({ outcomes: e.target.value })} placeholder="How you'll know it went well" maxLength={1000} className="min-h-[64px]" />
            </Field>
            <Field label="Notes">
              <Textarea value={plan.notes ?? ""} onChange={(e) => patchPlan({ notes: e.target.value })} placeholder={`Anything to remember about this ${noun}`} maxLength={LIMITS.text} className="min-h-[64px]" />
            </Field>
            <GoalPicker goals={goals} value={plan.goalIds ?? []} onChange={(ids) => patchPlan({ goalIds: ids })} multiple label="Goals it works towards" />
            <p className={styles.listHint}>Linking only points at a goal. Its progress stays in Short Term Goals and never changes because of this plan.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── 3 · Actions ─────────────────────────────────────────────────── */

const KINDS_FOR: Record<PlanLevel, PlanItemKind[]> = { week: ["activity", "objective", "milestone"], month: ["activity", "milestone"], year: ["milestone"] };

function StepActions({
  state: s,
  setState,
  editing,
  stored,
  independents,
  childPlans: children,
  carrySource,
  carryCount,
}: {
  state: StudioState;
  setState: (fn: (s: StudioState) => StudioState) => void;
  editing: boolean;
  stored?: RoadmapPlan;
  independents: RoadmapPlan[];
  childPlans: RoadmapPlan[];
  carrySource?: RoadmapPlan;
  carryCount: number;
}) {
  const level = s.level ?? "week";
  const kinds = KINDS_FOR[level];
  const room = LIMITS.items - (stored?.items?.length ?? 0) - s.items.length;
  const noun = level === "week" ? "week" : level === "month" ? "month" : "year";
  const existing = stored?.items ?? [];
  return (
    <div className={styles.stepBody}>
      <header className={styles.stepHead}>
        <p className={styles.eyebrow}>Step 3 · Make it actionable</p>
        <h2 className={styles.stepTitle} tabIndex={-1}>
          {level === "year" ? "Which points would you like to reach?" : "What will you actually do?"}
        </h2>
        <p className={styles.stepLede}>Write it in your own words. Only what you add here is saved, exactly as you write it. Dates, priorities and goals are optional.</p>
      </header>

      <dl className={styles.legend}>
        {(["activity", "objective", "milestone"] as const)
          .filter((k) => kinds.includes(k) || (k === "objective" && level !== "week"))
          .map((k) => (
            <div key={k} className={styles.legendItem} data-kind={k}>
              <dt>{k === "activity" ? "Activity" : k === "objective" ? "Objective" : "Milestone"}</dt>
              <dd>
                {ITEM_MEANING[k]}
                {k === "objective" && level !== "week" ? ` A ${noun}'s objectives are in the step before.` : ""}
              </dd>
            </div>
          ))}
      </dl>

      {editing && existing.length > 0 && (
        <p className={styles.softNote} data-testid="horizon-existing-items">
          Already in this plan: {[["activity", "activities"], ["objective", "objectives"], ["milestone", "milestones"]]
            .map(([k, many]) => {
              const n = existing.filter((i) => i.kind === k).length;
              return n ? count(n, k, many) : "";
            })
            .filter(Boolean)
            .join(", ")}
          . They stay as they are; tick them off or change them on the plan itself. Anything you add here is added after them.
        </p>
      )}

      {kinds.map((kind) => (
        <ItemEditor key={kind} kind={kind} level={level} state={s} setState={setState} room={room} />
      ))}

      {!editing && (independents.length > 0 || children.length > 0 || (carrySource && carryCount > 0)) && (
        <fieldset className={styles.startPoints}>
          <legend className={styles.listLabel}>Starting points</legend>
          <p className={styles.listHint}>Only what you tick happens.</p>
          {carrySource && carryCount > 0 && (
            <label className={styles.checkRow} data-testid="horizon-option-carry">
              <input type="checkbox" checked={s.options.carry} onChange={(e) => setState((x) => ({ ...x, options: { ...x.options, carry: e.target.checked } }))} />
              <span>
                Bring {count(carryCount, "unfinished item", "unfinished items")} from {planName(carrySource)}
                <span className={styles.checkHint}>Each is copied into this week. The originals stay in that week, marked as carried forward.</span>
              </span>
            </label>
          )}
          {children.length > 0 && (
            <label className={styles.checkRow} data-testid="horizon-option-children">
              <input type="checkbox" checked={s.options.children} onChange={(e) => setState((x) => ({ ...x, options: { ...x.options, children: e.target.checked } }))} />
              <span>
                {level === "year" ? `Also create an empty monthly plan for each of its ${count(children.length, "unplanned month", "unplanned months")}` : `Also create an empty weekly plan for each of its ${count(children.length, "unplanned week", "unplanned weeks")}`}
                <span className={styles.checkHint}>Blank, to fill in when you get there. You can skip this and plan them one by one.</span>
              </span>
            </label>
          )}
          {independents.length > 0 && (
            <label className={styles.checkRow} data-testid="horizon-option-adopt">
              <input type="checkbox" checked={s.options.adopt} onChange={(e) => setState((x) => ({ ...x, options: { ...x.options, adopt: e.target.checked } }))} />
              <span>
                Bring in the {count(independents.length, "plan", "plans")} you already have for this {noun}
                <span className={styles.checkHint}>{independents.map((p) => planName(p)).join(", ")}</span>
              </span>
            </label>
          )}
        </fieldset>
      )}
    </div>
  );
}

function ItemEditor({ kind, level, state: s, setState, room }: { kind: PlanItemKind; level: PlanLevel; state: StudioState; setState: (fn: (s: StudioState) => StudioState) => void; room: number }) {
  const goals = useChronicle((x) => x.goals);
  const subjects = useChronicle((x) => x.subjects);
  // One suggestion list per section: ids stay unique with all three sections on the page.
  const categoriesId = `${useId().replace(/:/g, "")}-categories`;
  const [open, setOpen] = useState<string | null>(null);
  const [kept, setKept] = useState<Set<string>>(() => new Set());
  // The row just added takes the cursor as it appears (autoFocus), so typing straight away lands in it.
  const [focusId, setFocusId] = useState<string | null>(null);
  const items = s.items.filter((i) => i.kind === kind);
  const label = kind === "activity" ? "Activity" : kind === "objective" ? "Objective" : "Milestone";
  const article = kind === "activity" || kind === "objective" ? "an" : "a";
  const listId = useId();
  const subjectRefs = useMemo(() => subjects.map((x) => ({ id: x.id, name: x.name })), [subjects]);

  const update = (id: string, patch: Partial<PlanItem>) => setState((x) => ({ ...x, items: x.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const remove = (id: string) => setState((x) => ({ ...x, items: x.items.filter((i) => i.id !== id) }));
  const focusRow = (n: number) => (document.querySelector(`input[aria-label="${label} ${n}"]`) as HTMLInputElement | null)?.focus();

  /** New rows after `afterId` (or at the end), one per title. */
  function insert(titles: string[], afterId?: string) {
    if (!titles.length || room <= 0) return;
    const fresh = titles.slice(0, room).map((t) => studioItem(kind, t));
    setState((x) => {
      const list = [...x.items];
      const at = afterId ? list.findIndex((i) => i.id === afterId) + 1 : list.length;
      list.splice(at, 0, ...fresh);
      return { ...x, items: list };
    });
    setFocusId(fresh[fresh.length - 1].id);
  }

  return (
    <section className={styles.listEditor} aria-labelledby={`${listId}-title`} data-kind={kind} data-testid={`horizon-editor-${kind}`}>
      <p id={`${listId}-title`} className={styles.listLabel}>
        {kind === "activity" ? (level === "week" ? "Activities" : `Activities for the ${level} as a whole`) : kind === "objective" ? "This week's objectives" : "Milestones"}
        {items.length > 0 && <span className={styles.listLabelQuiet}> · {items.filter((i) => i.title.trim()).length}</span>}
      </p>
      <p className={styles.listHint}>
        {ITEM_MEANING[kind]}
        {kind === "activity" && " Press Enter for the next one, or paste a list: each line becomes one."}
        {kind === "objective" && " Weekly objectives also appear in Short Term Goals, as one shared record: tick one in either place and both show it."}
        {kind === "milestone" && " Give it a date if it has one."}
      </p>
      {items.length > 0 && (
        <ol className={styles.listRows}>
          {items.map((it, i) => {
            const n = i + 1;
            const related = !kept.has(it.id) && !it.goalId && it.title.trim().length >= 4 ? relatedGoalFor({ title: it.title, subjectId: it.subjectId, goalId: it.goalId }, goals, subjectRefs) : null;
            const goal = it.goalId ? goals.find((g) => g.id === it.goalId) : undefined;
            const expanded = open === it.id;
            return (
              <li key={it.id} className={styles.itemRow} data-kind={kind}>
                <div className={styles.itemLine}>
                  <span className={styles.itemDot} aria-hidden data-kind={kind}>
                    {kind === "milestone" ? <Flag className="h-3 w-3" /> : null}
                  </span>
                  <Input
                    value={it.title}
                    onChange={(e) => update(it.id, { title: e.target.value })}
                    onPaste={(e) => {
                      const text = e.clipboardData.getData("text");
                      const lines = splitLines(text);
                      if (lines.length < 2) return;
                      e.preventDefault();
                      if (it.title.trim()) insert(lines, it.id);
                      else {
                        const [first, ...rest] = lines;
                        update(it.id, { title: first });
                        insert(rest, it.id);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) {
                        e.preventDefault();
                        if (it.title.trim()) insert([""], it.id);
                      } else if (e.key === "Backspace" && !it.title && items.length > 1) {
                        e.preventDefault();
                        remove(it.id);
                        requestAnimationFrame(() => focusRow(Math.max(1, n - 1)));
                      }
                    }}
                    placeholder={kind === "activity" ? (n === 1 ? "e.g. Read chapter 1" : n === 2 ? "e.g. Make revision notes" : "e.g. Solve 25 practice questions") : kind === "objective" ? "e.g. Revise the Revolt of 1857" : "e.g. Chapter test on Sunday"}
                    aria-label={`${label} ${n}`}
                    autoFocus={it.id === focusId}
                    aria-invalid={it.title.trim().length > LIMITS.itemTitle || undefined}
                    maxLength={LIMITS.itemTitle}
                    className={styles.itemInput}
                    autoComplete="off"
                  />
                  <button type="button" className={styles.rowIcon} aria-expanded={expanded} aria-label={`Details for ${label.toLowerCase()} ${n}`} onClick={() => setOpen(expanded ? null : it.id)} data-on={it.targetDate || it.priority || it.subjectId || it.goalId || it.category ? "true" : undefined}>
                    <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", expanded && "rotate-180")} aria-hidden />
                  </button>
                  <button type="button" className={styles.rowIcon} onClick={() => remove(it.id)} aria-label={`Remove ${label.toLowerCase()} ${n}`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                {it.title.trim().length > LIMITS.itemTitle && (
                  <p className={styles.fieldError} role="alert">
                    Keep it under {LIMITS.itemTitle} characters.
                  </p>
                )}
                {(it.targetDate || goal || (it.priority && it.priority !== "Medium")) && !expanded && (
                  <p className={styles.itemFacts}>
                    {it.targetDate && <span>{kind === "milestone" ? "Due" : "By"} {formatDayShort(it.targetDate)}</span>}
                    {it.priority && it.priority !== "Medium" && <span>{it.priority} priority</span>}
                    {goal && (
                      <span>
                        <Target className="inline h-3 w-3 align-[-1px]" aria-hidden /> {goal.title}
                      </span>
                    )}
                  </p>
                )}
                {related && (
                  <p className={styles.related}>
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">
                      This may belong to your “{related.goal.title}” goal. <span className={styles.relatedWhy}>{related.reason}.</span>
                    </span>
                    <button type="button" className={styles.linkButton} onClick={() => update(it.id, { goalId: related.goal.id })}>
                      <Link2 className="h-3.5 w-3.5" aria-hidden /> Link to this goal
                    </button>
                    <button type="button" className={styles.linkButton} onClick={() => setKept((k) => new Set(k).add(it.id))}>
                      Keep separate
                    </button>
                  </p>
                )}
                {expanded && (
                  <div className={styles.itemDetails}>
                    <Field label={kind === "milestone" ? "Due" : "Target date"} hint="Optional.">
                      <Input type="date" value={it.targetDate ?? ""} onChange={(e) => update(it.id, { targetDate: isISODate(e.target.value) ? e.target.value : undefined })} />
                    </Field>
                    {kind === "activity" && (
                      <Field label="Priority">
                        <Select value={it.priority ?? "Medium"} onChange={(e) => update(it.id, { priority: e.target.value as PlanItem["priority"] })}>
                          {PLAN_PRIORITIES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    )}
                    {kind !== "milestone" && (
                      <Field label="Subject">
                        <Select value={it.subjectId ?? ""} onChange={(e) => update(it.id, { subjectId: e.target.value || undefined })}>
                          <option value="">None</option>
                          {subjects.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    )}
                    {kind === "activity" && (
                      <Field label="Category">
                        <Input value={it.category ?? ""} onChange={(e) => update(it.id, { category: e.target.value || undefined })} list={categoriesId} maxLength={40} placeholder="e.g. Reading" />
                      </Field>
                    )}
                    <div className={styles.itemGoal}>
                      <GoalPicker
                        goals={goals}
                        value={it.goalId ? [it.goalId] : []}
                        onChange={(idsPicked) => update(it.id, { goalId: idsPicked[0], goalMilestoneId: undefined })}
                        label="Related goal"
                      />
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {room > 0 ? (
        <button
          type="button"
          className={styles.addRow}
          onClick={() => {
            const blank = items.find((i) => !i.title.trim());
            if (blank) {
              focusRow(items.indexOf(blank) + 1);
              return;
            }
            insert([""]);
          }}
          data-testid={`horizon-add-${kind}`}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden /> Add {article} {kind}
        </button>
      ) : (
        <p className={styles.softNote}>A plan holds up to {LIMITS.items} items. Split the work across another plan.</p>
      )}
      <datalist id={categoriesId}>
        {CATEGORY_SUGGESTIONS.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </section>
  );
}

/* ── 4 · Review and Finish ───────────────────────────────────────── */

function StepReview({
  state: s,
  plans,
  editing,
  stored,
  defaultName,
  independents,
  childPlans: children,
  carry,
  onEdit,
}: {
  state: StudioState;
  plans: RoadmapPlan[];
  editing: boolean;
  stored?: RoadmapPlan;
  defaultName: string;
  independents: number;
  childPlans: number;
  carry: { from: RoadmapPlan; n: number } | null;
  onEdit: (step: number) => void;
}) {
  const goals = useChronicle((x) => x.goals);
  const plan = s.plan;
  const level = s.level ?? "week";
  const items = s.items.filter((i) => i.title.trim());
  const by = (k: PlanItemKind) => items.filter((i) => i.kind === k);
  const objectives = (plan.objectives ?? []).map((o) => o.trim()).filter(Boolean);
  const linked = goals.filter((g) => (plan.goalIds ?? []).includes(g.id));
  const parent = plan.parentId ? plans.find((p) => p.id === plan.parentId) : undefined;
  const name = plan.title?.trim() || defaultName;
  const existing = stored?.items ?? [];
  return (
    <div className={styles.stepBody}>
      <header className={styles.stepHead}>
        <p className={styles.eyebrow}>Step 4 · Review and finish</p>
        <h2 className={styles.stepTitle} tabIndex={-1}>
          {editing ? "Here's the plan, with your changes" : "Here's your plan"}
        </h2>
        <p className={styles.stepLede}>Check it over. Finish planning saves it; you can change anything later.</p>
      </header>

      <article className={styles.preview} data-testid="horizon-preview" data-level={level}>
        <header className={styles.previewHead}>
          <LevelMark level={level} />
          <span className="min-w-0">
            <span className={styles.previewPeriod}>{periodInWords(plan)}</span>
            <span className={styles.previewName} data-testid="horizon-preview-name">
              {name}
            </span>
            {!plan.title?.trim() && <span className={styles.previewQuiet}>Named by its dates. Add a title in step 2 if you like.</span>}
          </span>
          <button type="button" className={styles.linkButton} onClick={() => onEdit(1)}>
            Change
          </button>
        </header>
        <dl className={styles.previewList}>
          <PreviewRow label="Part of" onEdit={() => onEdit(0)} empty="On its own">
            {parent ? planName(parent) : level === "year" ? "A yearly plan sits at the top" : null}
          </PreviewRow>
          <PreviewRow label="Focus" onEdit={() => onEdit(1)} empty="None yet">
            {plan.focus?.trim() || null}
          </PreviewRow>
          {level !== "week" && (
            <PreviewRow label="Objectives" onEdit={() => onEdit(1)} empty="None yet">
              {objectives.length ? (
                <ol className={styles.previewItems}>
                  {objectives.map((o, i) => (
                    <li key={i}>{o}</li>
                  ))}
                </ol>
              ) : null}
            </PreviewRow>
          )}
          {KINDS_FOR[level].map((k) => (
            <PreviewRow key={k} label={editing ? `New ${ITEM_NOUN[k].many}` : k === "objective" ? "This week's objectives" : ITEM_NOUN[k].many[0].toUpperCase() + ITEM_NOUN[k].many.slice(1)} onEdit={() => onEdit(2)} empty="None yet">
              {by(k).length ? (
                <ul className={styles.previewItems}>
                  {by(k).map((i) => (
                    <li key={i.id}>
                      {i.title}
                      {i.targetDate && <span className={styles.previewQuiet}> · {k === "milestone" ? "due" : "by"} {formatDayShort(i.targetDate)}</span>}
                    </li>
                  ))}
                </ul>
              ) : null}
            </PreviewRow>
          ))}
          {editing && existing.length > 0 && (
            <PreviewRow label="Already in it" empty="">
              {count(existing.length, "item", "items")}, unchanged
            </PreviewRow>
          )}
          {(linked.length > 0 || (plan.goalIds?.length ?? 0) > 0) && (
            <PreviewRow label="Goals it works towards" onEdit={() => onEdit(1)} empty="">
              {linked.map((g) => g.title).join(", ")}
            </PreviewRow>
          )}
          {(children > 0 || independents > 0 || carry) && (
            <PreviewRow label="Also" empty="">
              <ul className={styles.previewItems}>
                {children > 0 && <li>Creates {level === "year" ? count(children, "empty monthly plan", "empty monthly plans") : count(children, "empty weekly plan", "empty weekly plans")} inside it</li>}
                {independents > 0 && <li>Brings in {count(independents, "plan you already have", "plans you already have")}</li>}
                {carry && (
                  <li>
                    Brings {count(carry.n, "unfinished item", "unfinished items")} from {planName(carry.from)}
                  </li>
                )}
              </ul>
            </PreviewRow>
          )}
        </dl>
      </article>
      <p className={styles.softNote}>Finish planning saves the plan, not your progress: nothing is marked done until you tick it off.</p>
    </div>
  );
}

function PreviewRow({ label, children, empty, onEdit }: { label: string; children: React.ReactNode; empty: string; onEdit?: () => void }) {
  const has = children !== null && children !== undefined && children !== false && children !== "";
  return (
    <div className={styles.previewRow} data-empty={has ? undefined : "true"}>
      <dt className={styles.previewLabel}>{label}</dt>
      <dd className={styles.previewValue}>{has ? children : <span className={styles.previewQuiet}>{empty}</span>}</dd>
      {onEdit && !has && (
        <dd className={styles.previewEdit}>
          <button type="button" className={styles.linkButton} onClick={onEdit}>
            Add
          </button>
        </dd>
      )}
    </div>
  );
}
