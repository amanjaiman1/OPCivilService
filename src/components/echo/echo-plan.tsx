"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, CalendarDays, CalendarRange, ChevronDown, Compass, ListChecks, Route, Sun, Target, type LucideIcon } from "lucide-react";
import { buildPlan, workloadWords, type AlternativeId, type PlanAsk, type PlanProposal } from "@/lib/continuity/planner";
import { withAvailability } from "@/lib/continuity/availability";
import { comebackOf } from "@/lib/continuity/comeback";
import { scenarioGoals } from "@/lib/continuity/foresight";
import { formatAmount, formatMinutes, formatPace } from "@/lib/continuity/quantity";
import type { Estimates } from "@/lib/continuity/work";
import { EvidenceList } from "@/components/continuity/primitives";
import { Alternatives, CapacityBar, DayList, DeferredList, EstimatePrompt, Figures, MinutesInput, StepTrail, TimeChoices, UnplacedList, Verdict, dayName } from "@/components/continuity/horizon";
import horizon from "@/components/continuity/horizon.module.css";
import continuityStyles from "@/components/continuity/continuity.module.css";
import { Reveal } from "@/components/flow/stage";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoAction } from "./echo-actions";
import { PanelBack } from "./echo-back";
import { useFlowOrigin } from "./flow";
import { useContinuity } from "./use-continuity";
import lucid from "./lucid.module.css";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON and LUCID — the planner, inside Echo
   One question at a time, then the plan:

     A  What would you like to plan? (from "Plan my study": today, this
        week, a goal, or the preparation already planned)
     B  How much time do you have? (1, 2 or 3 hours, or your own), then
        a line of what was said, with Change
     C  How long things take, one question at a time, each saying which
        work it covers; never assumed
     D  The plan: the days in order, the time used against the time
        given, what doesn't fit and why, and what was planned by you
     E  "Review my plan": Echo's own review, where the records are
        checked again and nothing is saved until Confirm

   The plan is worked out again whenever the records, the day or the
   time given change, so the one on screen is always the current one.
   The arithmetic and the records behind it are behind "How this was
   worked out".
   ════════════════════════════════════════════════════════════════ */

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const ESTIMATE_QUESTION = {
  revision: "How long does a revision usually take you?",
  topic: "How long does studying one topic to completion usually take you?",
  item: "How long does a planned activity usually take you?",
} as const;
const ESTIMATE_WORD = { revision: "a revision", topic: "a topic", item: "a planned activity" } as const;
const TIME_PRESETS = [60, 120, 180];

export function EchoPlanPanel({ state, controller, ask, choose = false }: { state: EchoViewState; controller: EchoController; ask: PlanAsk; choose?: boolean }) {
  return choose ? <PlanObjective state={state} controller={controller} /> : <PlanView state={state} controller={controller} ask={ask} />;
}

/* ── A: what to plan ───────────────────────────────────────── */

const OBJECTIVES: { id: "today" | "week" | "goal" | "adjust"; label: string; hint: string; icon: LucideIcon; ask?: PlanAsk }[] = [
  { id: "today", label: "Today", hint: "What fits in the time you have today", icon: Sun, ask: { purpose: "today" } },
  { id: "week", label: "This week", hint: "The days left this week", icon: CalendarDays, ask: { purpose: "week" } },
  { id: "goal", label: "A specific goal", hint: "What reaching one of your goals takes", icon: Target },
  { id: "adjust", label: "Continue existing preparation", hint: "This week's plan, fitted to the days left", icon: Route, ask: { purpose: "adjust" } },
];

function PlanObjective({ state, controller }: { state: EchoViewState; controller: EchoController }) {
  const { ctx } = useContinuity(state, controller);
  const action = useEchoAction(controller, state);
  const markOrigin = useFlowOrigin();
  const goals = useMemo(() => scenarioGoals(ctx), [ctx]);
  const [goalStep, setGoalStep] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), [goalStep]);
  // The plan opens from the choice pressed, and Back from it returns here.
  const go = (ask: PlanAsk, from: Element) => {
    markOrigin(from);
    controller.openPanel({ kind: "plan", ask, ...(state.panel ? { from: state.panel } : {}) });
  };
  return (
    <section className={`${horizon.panel} ${continuityStyles.scope}`} aria-labelledby="horizon-plan-title" data-testid="horizon-plan" data-phase="choose" data-purpose="">
      <div className={horizon.head}>
        <div className="min-w-0">
          <p className={horizon.eyebrow}>Plan my study</p>
          <h3 id="horizon-plan-title" ref={heading} tabIndex={-1} data-stage-heading="" className={horizon.title}>
            {goalStep ? "Which goal?" : "What would you like to plan?"}
          </h3>
          <p className={horizon.lead}>{goalStep ? "Echo works out what reaching it takes in your time." : "Echo fits your work into your time. Nothing is saved until you review it."}</p>
        </div>
        {goalStep ? (
          <button type="button" className={continuityStyles.quiet} onClick={() => setGoalStep(false)} data-testid="horizon-objective-back">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Back
          </button>
        ) : (
          <PanelBack panel={state.panel} onBack={() => controller.backPanel()} />
        )}
      </div>
      <StepTrail current={0} />
      {!goalStep ? (
        <div className={lucid.choices} role="group" aria-labelledby="horizon-plan-title">
          {OBJECTIVES.map((o) => (
            <button key={o.id} type="button" className={lucid.choice} onClick={(e) => (o.ask ? go(o.ask, e.currentTarget) : setGoalStep(true))} data-testid={`horizon-objective-${o.id}`}>
              <o.icon className="h-4 w-4" aria-hidden />
              <span className={lucid.choiceLabel}>{o.label}</span>
              <span className={lucid.choiceHint}>{o.hint}</span>
            </button>
          ))}
        </div>
      ) : goals.length ? (
        <div className={lucid.choices} role="group" aria-labelledby="horizon-plan-title">
          {goals.map((g) => (
            <button key={g.progress.goal.id} type="button" className={lucid.choice} onClick={(e) => go({ purpose: "goal", goalId: g.progress.goal.id }, e.currentTarget)} data-testid={`horizon-objective-goal-${g.progress.goal.id}`}>
              <Target className="h-4 w-4" aria-hidden />
              <span className={lucid.choiceLabel}>{g.progress.goal.title}</span>
              <span className={lucid.choiceHint}>
                {g.progress.current != null && g.progress.target != null ? `${formatAmount(g.progress.current, g.spec, "down")} of ${formatAmount(g.progress.target, g.spec)} so far` : "Nothing recorded towards it yet"}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className={horizon.card} data-testid="horizon-objective-no-goals">
          <p className={horizon.cardTitle}>You have no goal with a target to plan towards yet.</p>
          <p className={horizon.cardText}>Set one (study hours, topics or pages) and Echo can plan towards it.</p>
          <div className={horizon.footer}>
            <button type="button" className={continuityStyles.action} data-primary="true" onClick={() => action.run({ id: "plan-new-goal", label: "Create a goal", kind: "compose", text: "Set a goal to " })} data-testid="horizon-objective-new-goal">
              Create a goal
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ── B–E: the time, the estimates, the plan, the review ────── */

function PlanView({ state, controller, ask }: { state: EchoViewState; controller: EchoController; ask: PlanAsk }) {
  const { ctx } = useContinuity(state, controller);
  const action = useEchoAction(controller, state);
  const { availability, estimates } = state.planning;
  const plan = useMemo(() => buildPlan(ctx, ask, state.planning), [ctx, ask, state.planning]);
  const [chosen, setChosen] = useState<AlternativeId>("keep");
  const [showMath, setShowMath] = useState(false);
  const [busy, setBusy] = useState(false);
  const mathId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  // A new plan (new records, new time) starts from "keep my current goal" again: a choice made on an older plan doesn't carry.
  useEffect(() => setChosen("keep"), [plan.versions]);

  const alt = plan.alternatives.find((a) => a.id === chosen) ?? null;
  const changes = alt ? alt.changes : plan.changes;
  const today = ctx.day.today;
  const singleDay = plan.period.start === plan.period.end;
  const dayValue = plan.period.start === today ? availability.today : availability.days?.[plan.period.start];
  const timeGiven = singleDay ? dayValue !== undefined : availability.perDay !== undefined;
  // The time question, until it's answered; then one line of what was said, with Change.
  const [editTime, setEditTime] = useState(() => !timeGiven);
  const [editEstimates, setEditEstimates] = useState(false);
  const [asked, setAsked] = useState(0);
  const estimateNeeds = plan.needs.filter((n): n is Extract<PlanProposal["needs"][number], { kind: "estimate" }> => n.kind === "estimate");
  const units = plan.needs.find((n) => n.kind === "units");
  const unitPrompt = Boolean(units && plan.goal && plan.goal.workload.status === "needsEstimate");
  const pending = estimateNeeds.length + (unitPrompt ? 1 : 0);
  const step = plan.phase === "loading" ? 0 : plan.phase === "needsAvailability" || plan.phase === "needsEstimates" ? 1 : plan.alternatives.length ? 3 : 2;

  const setDayTime = (m: number) => controller.setAvailability(withAvailability(availability, singleDay && plan.period.start !== today ? { day: { date: plan.period.start, minutes: m } } : { today: m }, today));
  const answer = (next: Estimates) => {
    setAsked((a) => a + 1);
    controller.setEstimates(next);
  };
  const review = async () => {
    if (!changes.length || busy) return;
    setBusy(true);
    try {
      const cb = ask.purpose === "recovery" ? comebackOf(ctx) : null;
      await controller.proposePlan(changes, {
        planId: plan.id,
        title: plan.title,
        origin: alt?.separate ? "goal" : ask.purpose === "recovery" ? "recovery" : "plan",
        ...(cb && (cb.state === "gap" || cb.state === "continuing") ? { comeback: { fingerprint: cb.fingerprint } } : {}),
        next: alt?.separate ? null : plan.next,
        ask,
      });
    } finally {
      setBusy(false);
    }
  };

  const g = plan.goal;
  const need = estimateNeeds[0];
  const covers = need ? plan.tasks.filter((t) => need.itemIds.includes(t.plan?.itemId ?? t.id)).map((t) => t.title) : [];
  const given = [
    estimates.revision ? `${ESTIMATE_WORD.revision} ${formatMinutes(estimates.revision)}` : "",
    estimates.topic ? `${ESTIMATE_WORD.topic} ${formatMinutes(estimates.topic)}` : "",
    Object.keys(estimates.items ?? {}).length ? `${plural(Object.keys(estimates.items ?? {}).length, "planned activity", "planned activities")} ${formatMinutes(Object.values(estimates.items ?? {})[0] ?? 0)}` : "",
  ].filter(Boolean);
  const offDays = availability.off?.filter((d) => d >= plan.period.start && d <= plan.period.end) ?? [];

  return (
    <section className={`${horizon.panel} ${continuityStyles.scope}`} aria-labelledby="horizon-plan-title" data-testid="horizon-plan" data-phase={plan.phase} data-purpose={ask.purpose} data-versions={plan.versions}>
      <div className={horizon.head}>
        <div className="min-w-0">
          <p className={horizon.eyebrow}>{plan.title}</p>
          <h3 id="horizon-plan-title" ref={heading} tabIndex={-1} data-stage-heading="" className={horizon.title}>
            {plan.objective || "Planning"}
          </h3>
          <p className={horizon.lead}>
            {singleDay ? dayName(plan.period.start) : `${dayName(plan.period.start)} to ${dayName(plan.period.end)}`}
            {" · "}
            {ctx.sync.label}
          </p>
        </div>
        <PanelBack panel={state.panel} onBack={() => controller.backPanel()} />
      </div>
      <StepTrail current={step} />

      {plan.phase === "loading" ? (
        <p className={horizon.cardText} role="status">
          Loading your records…
        </p>
      ) : (
        <>
          {/* ── B: your time ── */}
          {timeGiven && !editTime ? (
            <div className={lucid.compact} data-testid="horizon-time-summary">
              <span>
                {singleDay ? (
                  <>
                    <strong>{formatMinutes(dayValue ?? 0, "down")}</strong> {plan.period.start === today ? "today" : `on ${dayName(plan.period.start)}`}
                  </>
                ) : (
                  <>
                    <strong>{formatMinutes(availability.perDay ?? 0, "down")}</strong> a day
                    {availability.today !== undefined ? ` · ${formatMinutes(availability.today, "down")} left today` : ""}
                    {offDays.length ? ` · ${plural(offDays.length, "day")} you can't study` : ""}
                  </>
                )}
              </span>
              <button type="button" className={continuityStyles.quiet} onClick={() => setEditTime(true)} data-testid="horizon-time-change">
                Change
              </button>
            </div>
          ) : (
            <div className={horizon.card} data-testid="horizon-time-card">
              <p className={horizon.cardTitle}>{singleDay ? `How much time do you have ${plan.period.start === today ? "today" : `on ${dayName(plan.period.start)}`}?` : "How much time do you have on each day?"}</p>
              {singleDay ? (
                <TimeChoices label="Time" options={TIME_PRESETS} value={dayValue} onChoose={setDayTime} onPreset={() => setEditTime(false)} />
              ) : (
                <>
                  <MinutesInput label="On each day" value={availability.perDay} onChange={(m) => controller.setAvailability(withAvailability(availability, { perDay: m }))} testId="horizon-per-day" />
                  <MinutesInput label="Still free today" value={availability.today} onChange={(m) => controller.setAvailability(withAvailability(availability, { today: m }, today))} testId="horizon-today" />
                  <div className={horizon.chips} role="group" aria-label="Days you can't study">
                    {[...plan.days.map((d) => d.date), ...plan.excluded.filter((e) => e.why === "off").map((e) => e.date)]
                      .sort()
                      .map((date) => {
                        const off = availability.off?.includes(date) ?? false;
                        return (
                          <button key={date} type="button" className={horizon.chip} aria-pressed={off} onClick={() => controller.setAvailability(withAvailability(availability, { off: { date, on: !off } }))} data-testid="horizon-day-off" data-date={date}>
                            {dayName(date)}
                            <span className="sr-only">{off ? ": marked unavailable" : ": available"}</span>
                          </button>
                        );
                      })}
                  </div>
                  <p className={horizon.fine}>Press a day you can&apos;t study. Your time is yours to say: Echo never assumes a day is free.</p>
                </>
              )}
              {timeGiven && (
                <div className={horizon.footer}>
                  <button type="button" className={continuityStyles.action} data-primary="false" onClick={() => setEditTime(false)} data-testid="horizon-time-done">
                    Done
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ── C: how long things take, one question at a time ── */}
          {pending > 0 && plan.phase !== "needsAvailability" && (singleDay ? !editTime : true) && (
            <div className={horizon.card} data-testid="horizon-estimates">
              {pending + asked > 1 && (
                <p className={lucid.counter}>
                  Question {asked + 1} of {asked + pending}
                </p>
              )}
              {need ? (
                <EstimatePrompt
                  key={need.for}
                  question={ESTIMATE_QUESTION[need.for]}
                  value={need.for === "revision" ? estimates.revision : need.for === "topic" ? estimates.topic : undefined}
                  onChange={(m) =>
                    answer(need.for === "revision" ? { ...estimates, revision: m } : need.for === "topic" ? { ...estimates, topic: m } : { ...estimates, items: { ...(estimates.items ?? {}), ...Object.fromEntries(need.itemIds.map((id) => [id, m])) } })
                  }
                  testId={`horizon-estimate-${need.for}`}
                >
                  <p className={horizon.fine} data-testid="horizon-estimate-covers">
                    It&apos;s for {covers.length ? `${covers.slice(0, 3).join(", ")}${covers.length > 3 ? ` and ${plural(covers.length - 3, "more")}` : ""}` : plural(need.count, "task")}. Echo uses your answer only for this plan.
                  </p>
                </EstimatePrompt>
              ) : (
                plan.goal &&
                units && (
                  <EstimatePrompt
                    question={`How long does one ${plan.goal.spec.unit.replace(/s$/, "")} usually take you?`}
                    value={estimates.perUnit?.[plan.goal.goal.id]}
                    onChange={(m) => answer({ ...estimates, perUnit: { ...(estimates.perUnit ?? {}), [plan.goal!.goal.id]: m } })}
                    testId="horizon-estimate-unit"
                  >
                    <p className={horizon.fine}>{units.reason}</p>
                  </EstimatePrompt>
                )
              )}
            </div>
          )}
          {units && !unitPrompt && <p className={horizon.cardText}>{units.reason}</p>}
          {given.length > 0 && plan.phase !== "needsAvailability" && (singleDay ? !editTime : true) && (
            <div className={lucid.compact} data-testid="horizon-estimates-summary">
              <span>
                Your estimates: <strong>{given.join(" · ")}</strong>
              </span>
              <button type="button" className={continuityStyles.quiet} aria-expanded={editEstimates} onClick={() => setEditEstimates((e) => !e)} data-testid="horizon-estimates-change">
                {editEstimates ? "Done" : "Change"}
              </button>
            </div>
          )}
          {editEstimates && (
            <div className={horizon.card} data-testid="horizon-estimates-edit">
              {estimates.revision !== undefined && <EstimatePrompt question={ESTIMATE_QUESTION.revision} value={estimates.revision} onChange={(m) => controller.setEstimates({ ...estimates, revision: m })} testId="horizon-estimate-edit-revision" />}
              {estimates.topic !== undefined && <EstimatePrompt question={ESTIMATE_QUESTION.topic} value={estimates.topic} onChange={(m) => controller.setEstimates({ ...estimates, topic: m })} testId="horizon-estimate-edit-topic" />}
              {Object.keys(estimates.items ?? {}).length > 0 && (
                <EstimatePrompt
                  question={ESTIMATE_QUESTION.item}
                  value={Object.values(estimates.items ?? {})[0]}
                  onChange={(m) => controller.setEstimates({ ...estimates, items: Object.fromEntries(Object.keys(estimates.items ?? {}).map((id) => [id, m])) })}
                  testId="horizon-estimate-edit-item"
                />
              )}
            </div>
          )}

          {/* ── D: the plan ── */}
          {plan.phase === "nothingToPlan" ? (
            <div className={horizon.card} data-testid="horizon-nothing">
              <p className={horizon.cardTitle}>Nothing in your records needs planning for these days.</p>
              <p className={horizon.cardText}>No revision is due, and nothing open is on this week&apos;s Roadmap. Your time is free for whatever you choose.</p>
            </div>
          ) : plan.phase !== "ready" ? (
            <p className={horizon.fine} data-testid="horizon-waiting">
              {plan.phase === "needsAvailability"
                ? !plan.days.length && plan.excluded.length
                  ? `${singleDay ? `${dayName(plan.period.start)} is` : "Every day here is"} marked unavailable or has no time. Give ${singleDay ? "it" : "a day"} some time, and Echo plans it.`
                  : "Once you say how much time you have, Echo fits your work into it."
                : "Echo times nothing it hasn't been told: say how long these take, and the plan follows."}
            </p>
          ) : (
            <div className={horizon.card} data-tone="primary" data-testid="horizon-proposal">
              {g && (
                <>
                  <p className={horizon.cardTitle}>“{g.goal.title}”</p>
                  <CapacityBar workload={g.workload} />
                  <Verdict fits={g.workload.status === "fits" || g.workload.status === "achieved"}>{workloadWords(g.workload, g.goal)}</Verdict>
                </>
              )}
              {!g && <Verdict fits={plan.summary.fits}>{plan.summary.fits ? "Everything in this plan fits your time." : "Not all of it fits: what doesn't is listed below, unchanged."}</Verdict>}
              <TimeUse plan={plan} singleDay={singleDay} />
              <DayList days={plan.allocation.days} today={today} />
              {plan.allocation.unplaced.length > 0 && (
                <div className="grid gap-1.5">
                  <p className={horizon.eyebrow}>Not in the plan</p>
                  <UnplacedList items={plan.allocation.unplaced} />
                </div>
              )}
              {plan.notes.map((n) => (
                <p key={n} className={horizon.fine}>
                  {n}
                </p>
              ))}
              <button type="button" className={`${continuityStyles.quiet} justify-self-start`} aria-expanded={showMath} aria-controls={mathId} onClick={() => setShowMath((v) => !v)} data-testid="horizon-math">
                How this was worked out
                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              </button>
              <Reveal open={showMath} id={mathId}>
                <div className="grid gap-2" data-testid="horizon-math-detail">
                  <Figures
                    testId="horizon-math-figures"
                    items={[
                      { label: singleDay ? "Your time" : "Your time, all days", value: plan.summary.knownDays ? formatMinutes(plan.summary.available, "down") : "Not given yet" },
                      { label: "Already planned by you", value: plan.summary.committed ? formatMinutes(plan.summary.committed) : "Nothing timed" },
                      { label: "Work in the plan", value: plan.summary.needed ? formatMinutes(plan.summary.needed, "up") : "—" },
                      { label: "Fits", value: plan.summary.fits ? "Yes" : "Not all of it" },
                    ]}
                  />
                  {g && (
                    <ul className={horizon.list}>
                      <li>Recorded: {formatAmount(g.workload.verified ?? 0, g.spec)}, as Short Term Goals measures it from {g.spec.source}.</li>
                      <li>Remaining: {formatAmount(g.workload.remaining ?? 0, g.spec, "up")} (target {formatAmount(g.workload.target, g.spec)} less what&apos;s recorded).</li>
                      <li>
                        Days with time: {g.workload.eligibleDays}
                        {g.workload.excluded.length ? `, not counting ${plural(g.workload.excluded.length, "day")} you can't study` : ""}.
                      </li>
                      {g.workload.pace !== null && <li>Needed: {formatPace(g.workload.pace, g.spec)} (remaining ÷ days).</li>}
                      {g.workload.capacity.units !== null && <li>Your time holds {formatAmount(g.workload.capacity.units, g.spec, "down")}, so it reaches {formatAmount(g.workload.projected ?? 0, g.spec, "down")} at most.</li>}
                    </ul>
                  )}
                  <p className={horizon.fine}>Due revisions and dated work first, then what you committed to this week, then what you were learning: each on the earliest day with room for it. Work you planned for a day stays on that day. Nothing is split, and nothing without a time is timed.</p>
                  <EvidenceList evidence={plan.evidence} />
                </div>
              </Reveal>
            </div>
          )}

          {/* ── choices, when it doesn't all fit ── */}
          {plan.alternatives.length > 0 && <Alternatives alternatives={plan.alternatives} chosen={chosen} onChoose={setChosen} />}
          {alt?.id === "workload" && alt.allocation && (
            <div className={horizon.card} data-testid="horizon-workload-plan">
              <p className={horizon.cardTitle}>The most important work first</p>
              <DayList days={alt.allocation.days} today={today} testId="horizon-workload-days" />
              <p className={horizon.eyebrow}>Waits</p>
              <DeferredList tasks={alt.allocation.deferred} />
            </div>
          )}

          {/* ── E: what saving does, and the review ── */}
          {plan.phase === "ready" && (
            <div className={horizon.card} data-testid="horizon-changes">
              <p className={horizon.cardTitle}>{chosen === "none" ? "Nothing changes" : changes.length ? `Saving makes ${plural(changes.length, "change")}` : "Nothing needs saving"}</p>
              {changes.length > 0 ? (
                <ul className={horizon.list}>
                  {changes.map((c) => (
                    <li key={`${c.kind}:${"taskId" in c ? c.taskId : c.label}`}>
                      <ListChecks className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span>{c.label}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={horizon.cardText}>
                  {chosen === "none" ? "Your records stay exactly as they are." : "Everything in this plan is already on your Roadmap and revision schedule, on these days."}
                </p>
              )}
              {plan.held.length > 0 && <p className={horizon.fine}>Then, once that is saved: {plan.held.map((h) => h.label).join("; ")}.</p>}
              <p className={horizon.fine}>A plan is not work done: nothing counts as studied, completed or revised until you record it.</p>
              <div className={horizon.footer}>
                {changes.length > 0 && chosen !== "none" && (
                  <button type="button" className={continuityStyles.action} data-primary="true" onClick={review} disabled={busy} aria-busy={busy} data-testid="horizon-review">
                    <CalendarRange className="h-3.5 w-3.5" aria-hidden />
                    {alt?.separate ? "Review this change" : "Review my plan"}
                  </button>
                )}
                {plan.next && chosen !== "none" && (
                  <button type="button" className={continuityStyles.action} data-primary={changes.length ? "false" : "true"} onClick={() => action.run(plan.next!)} data-testid="horizon-next">
                    {plan.next.label}
                  </button>
                )}
                <button
                  type="button"
                  className={continuityStyles.quiet}
                  onClick={() => controller.openPanel({ kind: "foresight", ask: plan.goal ? { goalId: plan.goal.goal.id } : {}, params: {} })}
                  data-testid="horizon-to-foresight"
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden />
                  What if my time changes?
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** The time given against the time the plan uses: planned (solid), free (the track), what doesn't fit (an outline), with the words. */
function TimeUse({ plan, singleDay }: { plan: PlanProposal; singleDay: boolean }) {
  const available = plan.summary.available;
  const placed = plan.allocation.days.reduce((n, d) => n + d.slots.reduce((m, s) => m + (s.minutes ?? 0), 0), 0);
  const free = plan.allocation.days.reduce((n, d) => n + Math.max(0, d.left ?? 0), 0);
  const over = plan.allocation.unplaced.filter((u) => u.reason === "noTime" || u.reason === "tooLong").reduce((n, u) => n + (u.task.estimate?.minutes ?? 0), 0);
  const scale = Math.max(available, placed + over, 1);
  const pct = (m: number) => `${Math.max(0, Math.min(100, (m / scale) * 100))}%`;
  const label = [`Planned ${formatMinutes(placed)} of your ${formatMinutes(available, "down")}`, free > 0 ? `${formatMinutes(free, "down")} free` : "", over > 0 ? `${formatMinutes(over, "up")} doesn't fit` : ""].filter(Boolean).join(", ");
  return (
    <div className={lucid.capacity} data-testid="horizon-figures">
      <div className={lucid.capTrack} role="img" aria-label={label}>
        <span className={lucid.capPlanned} style={{ flexBasis: pct(Math.min(placed, scale)) }} />
        {over > 0 && <span className={lucid.capOver} style={{ flexBasis: pct(over), marginLeft: "auto" }} />}
      </div>
      <p className={lucid.capWords}>
        <span>
          Your time <strong>{formatMinutes(available, "down")}</strong>
          {singleDay ? "" : ` over ${plural(plan.summary.knownDays, "day")}`}
        </span>
        <span>
          Planned <strong>{formatMinutes(placed)}</strong>
        </span>
        {free > 0 && (
          <span>
            Free <strong>{formatMinutes(free, "down")}</strong>
          </span>
        )}
        {over > 0 && (
          <span>
            Doesn&apos;t fit <strong>{formatMinutes(over, "up")}</strong>
          </span>
        )}
      </p>
    </div>
  );
}
