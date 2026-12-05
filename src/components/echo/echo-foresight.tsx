"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, CalendarRange, FlaskConical, RotateCcw } from "lucide-react";
import { datesIn } from "@/lib/continuity/capacity";
import { compareScenarios, runScenario, scenarioAvailability, scenarioBase, scenarioGoals, type ScenarioAsk, type ScenarioParams } from "@/lib/continuity/foresight";
import { workloadWords } from "@/lib/continuity/planner";
import { formatMinutes, MAX_DAY_MINUTES } from "@/lib/continuity";
import { CapacityBar, MinutesInput, dayName } from "@/components/continuity/horizon";
import horizon from "@/components/continuity/horizon.module.css";
import continuityStyles from "@/components/continuity/continuity.module.css";
import type { EchoController, EchoViewState } from "./controller";
import { useContinuity } from "./use-continuity";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — Foresight, inside Echo
   As things are, beside what if: the student's own time against a
   hypothetical one, days missed, another deadline, another estimate.
   The base is worked out once from the records; moving the slider
   re-runs only the window's arithmetic, on the device, with no
   request and no write. The hypothetical side is striped, dashed and
   labelled. "Use this plan" turns it into a plan to review: it makes
   the hypothetical time the time the planner uses, said as such.
   ════════════════════════════════════════════════════════════════ */

const STEP = 15;

export function EchoForesightPanel({ state, controller, ask, initial }: { state: EchoViewState; controller: EchoController; ask: ScenarioAsk; initial: ScenarioParams }) {
  const { ctx } = useContinuity(state, controller);
  const { availability, estimates } = state.planning;
  const goals = useMemo(() => scenarioGoals(ctx), [ctx]);
  const [current, setCurrent] = useState<ScenarioAsk>(() => ask);
  const base = useMemo(() => scenarioBase(ctx, current, estimates), [ctx, current, estimates]);
  // Nothing hypothetical until the student changes something (or the question did): "what if" starts as things are.
  const startPerDay = availability.perDay ?? availability.today ?? 120;
  const [params, setParams] = useState<ScenarioParams>(() => ({ ...initial }));
  const untouched = Object.keys(params).length === 0;
  const heading = useRef<HTMLHeadingElement>(null);
  const sliderId = useId();
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  // Only the scenario's own arithmetic runs on a change: the base above is worked out once per records.
  const actual = useMemo(() => (base ? runScenario(base, availability, {}, false) : null), [base, availability]);
  const what = useMemo(() => (base ? runScenario(base, availability, params, true) : null), [base, availability, params]);
  const comparison = actual && what ? compareScenarios(actual, what) : null;
  const remainingDays = base ? datesIn(base.today > base.window.start ? base.today : base.window.start, params.deadline && params.deadline > base.window.end ? params.deadline : base.window.end).slice(0, 31) : [];
  const perDay = params.perDayMinutes ?? startPerDay;
  const missed = new Set(params.missed ?? []);
  const actualOff = new Set(availability.off ?? []);
  // What "Use this plan" carries over: the time and the missed days. Another deadline is a goal change, approved on its own in the plan.
  const usesWords = `${params.perDayMinutes != null ? `${formatMinutes(perDay)} a day as your time` : "your time as it is"}${missed.size ? ", without the missed days" : ""}${params.deadline ? " (the goal keeps its own deadline)" : ""}`;

  const usePlan = () => {
    if (!base || !what) return;
    controller.setAvailability(scenarioAvailability(availability, params));
    controller.openPanel({ kind: "plan", ask: base.goal ? { purpose: "goal", goalId: base.goal.id } : { purpose: "week" } });
  };

  return (
    <section className={horizon.panel} aria-labelledby="horizon-foresight-title" data-testid="horizon-foresight" data-base={base?.id ?? ""}>
      <div className={horizon.head}>
        <div className="min-w-0">
          <p className={horizon.eyebrow}>What if</p>
          <h3 id="horizon-foresight-title" ref={heading} tabIndex={-1} data-stage-heading="" className={horizon.title}>
            {base ? base.title : "Explore your time"}
          </h3>
          <p className={horizon.lead}>Try a different amount of time, a missed day or another deadline. Nothing here is saved or changes your plan.</p>
        </div>
        <button type="button" className={continuityStyles.quiet} onClick={() => controller.closePanel()} data-testid="horizon-back">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          Back to Echo
        </button>
      </div>

      {(goals.length > 0 || current.custom) && (
        <label className={horizon.field}>
          Explore
          <select
            className="!w-full"
            value={current.custom ? "custom" : current.revisions ? "revisions" : (current.goalId ?? goals[0]?.progress.goal.id ?? "")}
            onChange={(e) => setCurrent(e.target.value === "revisions" ? { revisions: true } : e.target.value === "custom" ? current : { goalId: e.target.value })}
            data-testid="horizon-foresight-goal"
          >
            {goals.map((g) => (
              <option key={g.progress.goal.id} value={g.progress.goal.id}>
                {g.progress.goal.title}
              </option>
            ))}
            <option value="revisions">This week&apos;s due revisions</option>
            {current.custom && <option value="custom">{base?.title ?? "Your target"}</option>}
          </select>
        </label>
      )}

      {!base || !actual || !what ? (
        <div className={horizon.card} data-testid="horizon-foresight-empty">
          <p className={horizon.cardTitle}>There&apos;s nothing with a target to explore yet.</p>
          <p className={horizon.cardText}>Set a goal (study hours, topics, pages) and Echo can show what different amounts of time would reach.</p>
        </div>
      ) : (
        <>
          <div className={horizon.controls} data-testid="horizon-foresight-controls">
            <div className={horizon.controlsHead}>
              <span className={horizon.hypo}>
                <FlaskConical className="h-3 w-3" aria-hidden />
                Hypothetical
              </span>
              <button type="button" className={continuityStyles.quiet} onClick={() => setParams({})} disabled={untouched} data-testid="horizon-foresight-reset">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                Reset
              </button>
            </div>
            <div className={horizon.sliderRow}>
              <label htmlFor={sliderId} className={horizon.field}>
                Time on each day: <strong className="text-paper">{formatMinutes(perDay)}</strong>
              </label>
              <span className={horizon.fine}>0 to 16 h</span>
              <input
                id={sliderId}
                type="range"
                className={horizon.slider}
                min={0}
                max={MAX_DAY_MINUTES}
                step={STEP}
                value={perDay}
                onChange={(e) => setParams((p) => ({ ...p, perDayMinutes: Number(e.target.value), uniform: true }))}
                aria-valuetext={formatMinutes(perDay)}
                data-testid="horizon-foresight-slider"
              />
            </div>
            <MinutesInput label="Or type it exactly" value={perDay} onChange={(m) => m !== null && setParams((p) => ({ ...p, perDayMinutes: m, uniform: true }))} testId="horizon-foresight-exact" />
            {remainingDays.length > 0 && (
              <div className="grid gap-1.5">
                <p className={horizon.field}>Days you might miss</p>
                <div className={horizon.chips} role="group" aria-label="Days you might miss">
                  {remainingDays.map((d) => {
                    // A day the student already said they can't study is unavailable on both sides: shown so, not offered as a what-if.
                    const off = actualOff.has(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        className={horizon.chip}
                        aria-pressed={off || missed.has(d)}
                        disabled={off}
                        onClick={() => setParams((p) => ({ ...p, missed: missed.has(d) ? (p.missed ?? []).filter((x) => x !== d) : [...(p.missed ?? []), d] }))}
                        data-testid="horizon-foresight-miss"
                        data-date={d}
                        data-off={off ? "true" : "false"}
                      >
                        {d === base.today ? "Today" : dayName(d)}
                        {off ? " · unavailable" : ""}
                        <span className="sr-only">{off ? "" : missed.has(d) ? ": missed" : ""}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <label className={horizon.field}>
              Another last day (optional)
              <input type="date" min={base.today} value={params.deadline ?? ""} onChange={(e) => setParams((p) => ({ ...p, deadline: e.target.value || null }))} data-testid="horizon-foresight-deadline" />
            </label>
            {base.spec.kind !== "time" && (
              <MinutesInput key="unit" label={`Time for one ${base.spec.unit.replace(/s$/, "")}`} value={params.perUnitMinutes ?? base.perUnit?.minutes ?? undefined} onChange={(m) => setParams((p) => ({ ...p, perUnitMinutes: m }))} testId="horizon-foresight-unit" />
            )}
          </div>

          <div className={horizon.compare} data-testid="horizon-foresight-compare">
            <section aria-label="As things are" data-hypothetical="false" data-testid="horizon-foresight-actual">
              <p className={horizon.eyebrow}>As things are</p>
              <CapacityBar workload={actual.workload} testId="horizon-bar-actual" />
              <p className={horizon.cardText}>{workloadWords(actual.workload, { title: base.title })}</p>
              <dl className={horizon.outcomes}>
                {actual.outcomes.map((o) => (
                  <div key={o.label}>
                    <dt>{o.label}</dt>
                    <dd>{o.text}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section aria-label="What if, hypothetical" data-hypothetical="true" data-testid="horizon-foresight-what">
              <p className={horizon.eyebrow}>What if · hypothetical</p>
              <CapacityBar workload={what.workload} hypothetical testId="horizon-bar-what" />
              <p className={horizon.cardText} aria-live="polite" data-testid="horizon-foresight-words">
                {workloadWords(what.workload, { title: base.title })}
              </p>
              <dl className={horizon.outcomes}>
                {what.outcomes.map((o) => (
                  <div key={o.label}>
                    <dt>{o.label}</dt>
                    <dd>{o.text}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
          {comparison && (
            <p className={horizon.cardText} data-testid="horizon-foresight-change" data-changed={comparison.changed ? "true" : "false"}>
              {untouched ? "Move the time, miss a day or try another last day, and the two sides show the difference." : comparison.words}
            </p>
          )}
          <ul className={horizon.list} aria-label="What this rests on">
            {what.assumptions.map((a) => (
              <li key={a.text}>
                <span className={horizon.tag}>{a.provenance === "verified" ? "Recorded" : a.provenance === "estimate" ? "You said" : "Assumed"}</span>
                <span>{a.text}</span>
              </li>
            ))}
            {base.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <p className={horizon.fine}>{what.basis}</p>
          <div className={horizon.footer}>
            <button type="button" className={continuityStyles.action} data-primary="true" onClick={usePlan} data-testid="horizon-foresight-use">
              <CalendarRange className="h-3.5 w-3.5" aria-hidden />
              Use this plan
            </button>
            <span className={horizon.fine}>Opens a plan with {usesWords}, for you to review. Nothing is saved until you confirm it.</span>
          </div>
        </>
      )}
    </section>
  );
}
