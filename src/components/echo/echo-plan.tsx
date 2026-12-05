"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CalendarRange, ChevronDown, Compass, ListChecks } from "lucide-react";
import { buildPlan, workloadWords, type AlternativeId, type PlanAsk, type PlanProposal } from "@/lib/continuity/planner";
import { withAvailability } from "@/lib/continuity/availability";
import { comebackOf } from "@/lib/continuity/comeback";
import { formatAmount, formatMinutes, formatPace } from "@/lib/continuity/quantity";
import { EvidenceList } from "@/components/continuity/primitives";
import { Alternatives, CapacityBar, DayList, DeferredList, EstimatePrompt, Figures, MinutesInput, StepTrail, TimeChoices, UnplacedList, Verdict, dayName } from "@/components/continuity/horizon";
import horizon from "@/components/continuity/horizon.module.css";
import continuityStyles from "@/components/continuity/continuity.module.css";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoAction } from "./echo-actions";
import { useContinuity } from "./use-continuity";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — the planner, inside Echo
   Understand the request → confirm the time → a plan that fits →
   choices when it doesn't → Echo's own review → saved and verified.
   One column, the essentials first; the arithmetic a press away.
   The plan is worked out again whenever the records, the day or the
   time given change, so the one on screen is always the current one;
   only "Review these changes" hands it to Echo's review, where the
   records are checked again and nothing is saved until Confirm.
   ════════════════════════════════════════════════════════════════ */

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const ESTIMATE_QUESTION = { revision: "About how long does one revision take you?", topic: "About how long does studying one topic to completion take you?", item: "About how long does each planned activity take you?" } as const;

export function EchoPlanPanel({ state, controller, ask }: { state: EchoViewState; controller: EchoController; ask: PlanAsk }) {
  const { ctx } = useContinuity(state, controller);
  const action = useEchoAction(controller, state);
  const { availability, estimates } = state.planning;
  const plan = useMemo(() => buildPlan(ctx, ask, state.planning), [ctx, ask, state.planning]);
  const [chosen, setChosen] = useState<AlternativeId>("keep");
  const [showMath, setShowMath] = useState(false);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  // A new plan (new records, new time) starts from "keep my target" again: a choice made on an older plan doesn't carry.
  useEffect(() => setChosen("keep"), [plan.versions]);

  const alt = plan.alternatives.find((a) => a.id === chosen) ?? null;
  const changes = alt ? alt.changes : plan.changes;
  const today = ctx.day.today;
  const estimateNeeds = plan.needs.filter((n): n is Extract<PlanProposal["needs"][number], { kind: "estimate" }> => n.kind === "estimate");
  const units = plan.needs.find((n) => n.kind === "units");
  const singleDay = plan.period.start === plan.period.end;
  const step = plan.phase === "loading" ? 0 : plan.phase === "needsAvailability" || plan.phase === "needsEstimates" ? 1 : plan.alternatives.length ? 3 : 2;

  const setToday = (m: number) => controller.setAvailability(withAvailability(availability, singleDay && plan.period.start !== today ? { day: { date: plan.period.start, minutes: m } } : { today: m }, today));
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
  const figures = [
    { label: singleDay ? "Your time" : "Your time, all days", value: plan.summary.knownDays ? formatMinutes(plan.summary.available, "down") : "Not given yet" },
    { label: "Already planned", value: plan.summary.committed ? formatMinutes(plan.summary.committed) : "Nothing timed" },
    { label: "Work in the plan", value: plan.summary.needed ? formatMinutes(plan.summary.needed, "up") : "—" },
    { label: "Fits", value: plan.phase !== "ready" ? "Not yet known" : plan.summary.fits ? "Yes" : "Not all of it" },
  ];

  return (
    <section className={horizon.panel} aria-labelledby="horizon-plan-title" data-testid="horizon-plan" data-phase={plan.phase} data-purpose={ask.purpose} data-versions={plan.versions}>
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
        <button type="button" className={continuityStyles.quiet} onClick={() => controller.closePanel()} data-testid="horizon-back">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          Back to Echo
        </button>
      </div>
      <StepTrail current={step} />

      {plan.phase === "loading" ? (
        <p className={horizon.cardText} role="status">
          Loading your records…
        </p>
      ) : (
        <>
          {/* ── your time ── */}
          <div className={horizon.card} data-testid="horizon-time-card">
            <p className={horizon.cardTitle}>{singleDay ? `How much time do you have ${plan.period.start === today ? "today" : `on ${dayName(plan.period.start)}`}?` : "How much time do you have on each day?"}</p>
            {singleDay ? (
              <TimeChoices
                label="Time"
                options={[60, 120, 180]}
                value={plan.period.start === today ? availability.today : availability.days?.[plan.period.start]}
                onChoose={setToday}
              />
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
            {estimateNeeds.map((n) => (
              <EstimatePrompt
                key={n.for}
                question={`${ESTIMATE_QUESTION[n.for]} (${plural(n.count, "task")} ${n.count === 1 ? "needs" : "need"} it)`}
                value={n.for === "revision" ? estimates.revision : n.for === "topic" ? estimates.topic : undefined}
                onChange={(m) =>
                  controller.setEstimates(
                    n.for === "revision" ? { ...estimates, revision: m } : n.for === "topic" ? { ...estimates, topic: m } : { ...estimates, items: { ...(estimates.items ?? {}), ...Object.fromEntries(n.itemIds.map((id) => [id, m])) } },
                  )
                }
                testId={`horizon-estimate-${n.for}`}
              />
            ))}
            {units && <p className={horizon.cardText}>{units.reason}</p>}
            {units && plan.goal && plan.goal.workload.status === "needsEstimate" && (
              <EstimatePrompt
                question={`About how long does one ${plan.goal.spec.unit.replace(/s$/, "")} take you?`}
                value={estimates.perUnit?.[plan.goal.goal.id]}
                onChange={(m) => controller.setEstimates({ ...estimates, perUnit: { ...(estimates.perUnit ?? {}), [plan.goal!.goal.id]: m } })}
                testId="horizon-estimate-unit"
              />
            )}
          </div>

          {/* ── the plan ── */}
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
              <Figures items={figures} />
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
              <button type="button" className={continuityStyles.quiet} aria-expanded={showMath} onClick={() => setShowMath((v) => !v)} data-testid="horizon-math">
                How this was worked out
                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              </button>
              {showMath && (
                <div className="grid gap-2" data-testid="horizon-math-detail">
                  {g && (
                    <ul className={horizon.list}>
                      <li>Recorded: {formatAmount(g.workload.verified ?? 0, g.spec)}, measured by the Goals Engine from {g.spec.source}.</li>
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
              )}
            </div>
          )}

          {/* ── choices ── */}
          {plan.alternatives.length > 0 && <Alternatives alternatives={plan.alternatives} chosen={chosen} onChoose={setChosen} />}
          {alt?.id === "workload" && alt.allocation && (
            <div className={horizon.card} data-testid="horizon-workload-plan">
              <p className={horizon.cardTitle}>With optional work waiting</p>
              <DayList days={alt.allocation.days} today={today} testId="horizon-workload-days" />
              <p className={horizon.eyebrow}>Waits</p>
              <DeferredList tasks={alt.allocation.deferred} />
            </div>
          )}

          {/* ── what saving does ── */}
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
                    {alt?.separate ? "Review this change" : `Review ${plural(changes.length, "change")}`}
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
