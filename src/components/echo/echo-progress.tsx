"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Compass, Map as MapIcon, Repeat, TrendingUp } from "lucide-react";
import { COVERAGE_BASIS, REVISION_BASIS, learningSummary, measureText } from "@/lib/continuity/learning";
import { daySummary, dayWords } from "@/lib/continuity/selectors";
import type { EchoAction } from "@/lib/continuity/types";
import { progressAnswers } from "@/lib/nexus/awareness";
import { useToday } from "@/lib/hooks";
import { Remaining } from "@/components/continuity/briefing";
import { EmptyState, FreshnessIndicator } from "@/components/continuity/primitives";
import { Reveal } from "@/components/flow/stage";
import horizon from "@/components/continuity/horizon.module.css";
import continuityStyles from "@/components/continuity/continuity.module.css";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoAction } from "./echo-actions";
import { PanelBack } from "./echo-back";
import { useAwareness } from "./echo-home";
import { useFlowOrigin } from "./flow";
import { useContinuity } from "./use-continuity";
import lucid from "./lucid.module.css";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · LUCID — "See my progress"
   The answers a student looks for, in the order they look: how much of
   the syllabus is completed, what is due for revision, how this week is
   going, and the goals. Three figures first; the goals in one sentence
   with the few that need attention; the subjects, the what-if and the
   revision queue one press away; how each figure is worked out behind
   "How Echo knows this".

   Nothing here is worked out on its own: the figures are the Learning
   Map's (learningSummary), the briefing's (dailyBriefing) and the
   answers' (progressAnswers, the functions the typed questions use), so
   this view, the map and the answers can't disagree. Reading only.
   ════════════════════════════════════════════════════════════════ */

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const SHOWN_GOALS = 3;

export function EchoProgressPanel({ state, controller }: { state: EchoViewState; controller: EchoController }) {
  const { ctx, briefing } = useContinuity(state, controller);
  const data = useAwareness();
  const today = useToday();
  const health = state.permissions.health;
  const summary = useMemo(() => learningSummary(ctx), [ctx]);
  const answers = useMemo(() => progressAnswers(data, today, { health }), [data, today, health]);
  const action = useEchoAction(controller, state);
  const markOrigin = useFlowOrigin();
  const heading = useRef<HTMLHeadingElement>(null);
  const [allGoals, setAllGoals] = useState(false);
  const [how, setHow] = useState(false);
  const howId = useId();
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const run = (a: EchoAction, from: Element | null) => {
    markOrigin(from);
    action.run(a);
  };
  const t = summary.totals;
  const loading = summary.status === "loading" || briefing.phase === "loading";
  const week = answers.week;
  const goals = answers.goals;
  const hasGoals = ctx.records.goals.length > 0;
  const goalItems = allGoals ? goals.items : goals.items.slice(0, SHOWN_GOALS);
  const coverage = t.coverage.status === "available" ? (t.coverage.numerator === 0 ? "None yet" : `${t.coverage.numerator} of ${t.coverage.denominator}`) : "No syllabus yet";
  const pct = t.coverage.status === "available" && t.coverage.numerator > 0 ? Math.round(t.coverage.ratio * 100) : null;
  const studied = Number(week.figure?.value ?? 0);

  return (
    <section className={`${horizon.panel} ${continuityStyles.scope}`} aria-labelledby="echo-progress-title" data-testid="echo-progress" data-status={summary.status}>
      <div className={horizon.head}>
        <div className="min-w-0">
          <p className={horizon.eyebrow}>
            <TrendingUp className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
            See my progress
          </p>
          <h3 id="echo-progress-title" ref={heading} tabIndex={-1} data-stage-heading="" className={horizon.title}>
            Your progress so far
          </h3>
          <p className={horizon.lead}>From your own records. Looking never changes anything.</p>
        </div>
        <PanelBack panel={state.panel} onBack={() => controller.backPanel()} />
      </div>
      <FreshnessIndicator sync={ctx.sync} loading={loading} />

      {loading ? (
        <EmptyState kind="loading" />
      ) : (
        <>
          {/* Level 1: three figures, each with what it means. */}
          <dl className={lucid.stats} data-testid="echo-progress-figures">
            <div className={lucid.stat} data-testid="echo-progress-covered">
              <dt>Syllabus completed</dt>
              <dd>
                <span className={lucid.statValue}>{coverage}</span>
                <span className={lucid.statNote}>{t.coverage.status === "available" ? (pct !== null ? `topics, ${pct === 0 ? "under 1" : pct}%` : `of ${plural(t.coverage.denominator, "topic")}`) : "Add subjects and topics in Subject Progress"}</span>
              </dd>
            </div>
            <div className={lucid.stat} data-testid="echo-progress-due">
              <dt>Due for revision</dt>
              <dd>
                <span className={lucid.statValue}>{t.due ? plural(t.due, "topic") : "Nothing"}</span>
                <span className={lucid.statNote}>{t.due ? (t.overdue ? `${t.overdue} overdue` : "due today") : summary.revisionItems ? "Nothing is due today" : "Your revision queue is empty"}</span>
              </dd>
            </div>
            <div className={lucid.stat} data-testid="echo-progress-week">
              <dt>Studied this week</dt>
              <dd>
                <span className={lucid.statValue}>{studied > 0 ? `${week.figure?.value} ${studied === 1 ? "hour" : "hours"}` : "Nothing yet"}</span>
                <span className={lucid.statNote}>{studied > 0 && week.items[0] ? `Most: ${week.items[0].label}, ${week.items[0].detail}` : (week.period?.range ?? "This week")}</span>
              </dd>
            </div>
          </dl>

          {briefing.today && (
            <p className={horizon.cardText} data-testid="continuity-today">
              <strong className="font-semibold text-paper">{dayWords(briefing.today)} so far:</strong> {daySummary(briefing.today)}.
            </p>
          )}
          <Remaining briefing={briefing} plannedOnly />

          {/* Level 2: the goals, in one sentence, and the few that need attention. */}
          <div className={horizon.card} data-testid="echo-progress-goals">
            <p className={horizon.cardTitle}>{goals.headline}</p>
            {goalItems.length > 0 && (
              <ul className={lucid.rows}>
                {goalItems.map((i) => (
                  <li key={i.label} className={lucid.row}>
                    <span className={lucid.rowLabel}>{i.label}</span>
                    {i.detail && <span className={lucid.rowDetail}>{i.detail}</span>}
                  </li>
                ))}
              </ul>
            )}
            {goals.note && <p className={horizon.fine}>{goals.note}</p>}
            <div className={horizon.footer}>
              {hasGoals ? (
                <button type="button" className={continuityStyles.action} data-primary="false" onClick={(e) => run({ id: "progress-foresight", label: "Can I reach my goal?", kind: "foresight", scenario: {} }, e.currentTarget)} data-testid="echo-open-foresight">
                  <Compass className="h-3.5 w-3.5" aria-hidden />
                  Can I reach my goal?
                </button>
              ) : (
                <button type="button" className={continuityStyles.action} data-primary="false" onClick={() => run({ id: "progress-goal", label: "Create a goal", kind: "compose", text: "Set a goal to " }, null)} data-testid="echo-progress-new-goal">
                  Create a goal
                </button>
              )}
              {!allGoals && goals.items.length > SHOWN_GOALS && (
                <button type="button" className={continuityStyles.quiet} onClick={() => setAllGoals(true)} data-testid="echo-progress-all-goals">
                  Show all {goals.items.length}
                </button>
              )}
            </div>
          </div>

          {/* Deeper: every subject, the revision queue. */}
          <div className={horizon.footer}>
            <button type="button" className={continuityStyles.action} data-primary="true" onClick={(e) => run({ id: "progress-map", label: "See every subject", kind: "map" }, e.currentTarget)} data-testid="echo-open-map">
              <MapIcon className="h-3.5 w-3.5" aria-hidden />
              See every subject
            </button>
            {t.due > 0 && (
              <button type="button" className={continuityStyles.action} data-primary="false" onClick={(e) => run({ id: "progress-revise", label: "What should I revise?", kind: "ask", text: "What should I revise today?" }, e.currentTarget)} data-testid="echo-progress-revise">
                <Repeat className="h-3.5 w-3.5" aria-hidden />
                What should I revise?
              </button>
            )}
          </div>

          {/* Level 3: how each figure is worked out, and from which records. */}
          <div className="grid gap-1">
            <button type="button" className={`${continuityStyles.quiet} justify-self-start`} aria-expanded={how} aria-controls={howId} onClick={() => setHow((h) => !h)} data-testid="echo-progress-how">
              How Echo knows this
              <ChevronDown className="h-3.5 w-3.5" aria-hidden />
            </button>
            <Reveal open={how} id={howId}>
              <ul className={horizon.list} data-testid="echo-progress-how-detail">
                <li>
                  <span>
                    <strong>Syllabus completed:</strong> {COVERAGE_BASIS.charAt(0).toLowerCase() + COVERAGE_BASIS.slice(1)} ({measureText(t.coverage)}).
                  </span>
                </li>
                <li>
                  <span>
                    <strong>Revised at least once:</strong> {REVISION_BASIS.charAt(0).toLowerCase() + REVISION_BASIS.slice(1)} ({measureText(t.revisionCoverage)}).
                  </span>
                </li>
                <li>
                  <span>
                    <strong>Due for revision:</strong> your revision schedule, for topics still in your syllabus{summary.unlinkedRevisions ? `; ${plural(summary.unlinkedRevisions, "item")} for topics no longer in it ${summary.unlinkedRevisions === 1 ? "isn't" : "aren't"} counted` : ""}.
                  </span>
                </li>
                <li>
                  <span>
                    <strong>Studied this week:</strong> the hours in your Daily Journal, {week.period?.range ?? "this week"}.
                  </span>
                </li>
                <li>
                  <span>
                    <strong>Goals:</strong> each measured from the records it counts, as Short Term Goals measures it.
                  </span>
                </li>
              </ul>
            </Reveal>
          </div>
        </>
      )}
    </section>
  );
}
