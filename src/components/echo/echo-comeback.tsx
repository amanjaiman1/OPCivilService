"use client";

import { useEffect, useRef } from "react";
import { ArrowLeft, BookOpen, CalendarRange, Repeat, Sunrise } from "lucide-react";
import Link from "next/link";
import { comebackDecision, comebackOf, lastActivityWords, missingDayWords, type Comeback } from "@/lib/continuity/comeback";
import { withAvailability } from "@/lib/continuity/availability";
import { TimeChoices } from "@/components/continuity/horizon";
import horizon from "@/components/continuity/horizon.module.css";
import continuityStyles from "@/components/continuity/continuity.module.css";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoAction } from "./echo-actions";
import { useEchoInternals, useEchoRecords } from "./echo-runtime";
import { useContinuity } from "./use-continuity";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — coming back
   A calm card on Echo's home, never a screen in the way: the last day
   preparation was recorded and what it was, at most three things that
   wait, and how much time there is today. Choosing a time opens the
   recovery plan; Skip puts the card away while the records stay as
   they are. Study done without recording it can be recorded now,
   through Echo's ordinary review; nothing is filled in for the
   student. No streaks, no warnings: picking up is meant to be easy.
   ════════════════════════════════════════════════════════════════ */

export function ComebackCard({ comeback: c, onTime, onUnrecorded, onSkip }: { comeback: Comeback; onTime: (minutes: number) => void; onUnrecorded: () => void; onSkip: () => void }) {
  const line = lastActivityWords(c);
  return (
    <section className={`${horizon.scope} ${continuityStyles.scope} ${horizon.welcome}`} aria-labelledby="horizon-welcome-title" data-testid="horizon-comeback" data-gap={String(c.gapDays)}>
      {/* Skip, among the time choices, is the way to put this away: one large target, not a second small one up here. */}
      <div className="min-w-0">
        <p className={horizon.eyebrow}>
          <Sunrise className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
          Welcome back
        </p>
        <h4 id="horizon-welcome-title" className={horizon.cardTitle}>
          {c.title}
        </h4>
        {line && (
          <p className={horizon.cardText} data-testid="horizon-comeback-last">
            {line}
            {c.topic ? (c.topic.inProgress ? ` You were on ${c.topic.name}.` : ` Next in ${c.subject?.name ?? "that subject"}: ${c.topic.name}.`) : ""}
          </p>
        )}
      </div>
      {c.counts.length > 0 && (
        <ul className={horizon.counts} aria-label="What waits" data-testid="horizon-comeback-counts">
          {c.counts.map((k) => (
            <li key={k.key}>
              <Link href={k.href}>{k.label}</Link>
            </li>
          ))}
        </ul>
      )}
      <p className={horizon.cardText}>How much time do you have today?</p>
      <TimeChoices label="Time today" options={[60, 180]} value={undefined} onChoose={onTime} onSkip={onSkip} testId="horizon-comeback-time" />
      <button type="button" className={`${continuityStyles.quiet} justify-self-start`} onClick={onUnrecorded} data-testid="horizon-comeback-unrecorded">
        I studied but didn&apos;t record it
      </button>
    </section>
  );
}

/** The comeback card, wired: the time chosen opens the recovery plan; Skip is recorded as the Study Coach's decision. */
export function useComebackCard(state: EchoViewState, controller: EchoController, comeback: Comeback, today?: string) {
  const recordCoachDecision = useEchoRecords((s) => s.recordCoachDecision);
  return {
    onTime: (minutes: number) => {
      controller.setAvailability(withAvailability(state.planning.availability, { today: minutes }, today));
      controller.openPanel({ kind: "plan", ask: { purpose: "recovery" } });
    },
    onUnrecorded: () => controller.openPanel({ kind: "comeback", unrecorded: true }),
    onSkip: () => recordCoachDecision(comebackDecision(comeback, "dismissed")),
  };
}

/** The comeback as a panel: asked for in words ("help me get back on track"), or study done without recording it. */
export function EchoComebackPanel({ state, controller, unrecorded, day }: { state: EchoViewState; controller: EchoController; unrecorded: boolean; day?: string }) {
  const { ctx } = useContinuity(state, controller);
  const { close } = useEchoInternals();
  const action = useEchoAction(controller, state);
  const c = comebackOf(ctx);
  const card = useComebackCard(state, controller, c, ctx.day.today);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const line = lastActivityWords(c);
  return (
    <section className={horizon.panel} aria-labelledby="horizon-comeback-title" data-testid="horizon-comeback-panel" data-state={c.state} data-unrecorded={String(unrecorded)}>
      <div className={horizon.head}>
        <div className="min-w-0">
          <p className={horizon.eyebrow}>{unrecorded ? "Studied without recording it" : "Getting back on track"}</p>
          <h3 id="horizon-comeback-title" ref={heading} tabIndex={-1} data-stage-heading="" className={horizon.title}>
            {unrecorded ? "Let's add what you did" : c.state === "new" ? "Let's start with today" : "Ready to continue?"}
          </h3>
          {line && <p className={horizon.lead}>{line}</p>}
        </div>
        <button type="button" className={continuityStyles.quiet} onClick={() => controller.closePanel()} data-testid="horizon-back">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          Back to Echo
        </button>
      </div>
      {unrecorded ? (
        <div className={horizon.card} data-testid="horizon-unrecorded">
          <p className={horizon.cardText}>Echo only knows what&apos;s recorded. Add the days you studied, and every figure works them out again. Nothing is filled in for you.</p>
          <div className="grid gap-2">
            <button
              type="button"
              className={continuityStyles.action}
              data-primary="true"
              onClick={() =>
                action.run({
                  id: "record-missing",
                  label: "Record what you studied",
                  kind: "compose",
                  text: missingDayWords(c, ctx.day.today, day),
                })
              }
              data-testid="horizon-record-missing"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden />
              Record what you studied
            </button>
            <button
              type="button"
              className={continuityStyles.action}
              onClick={() =>
                controller.openPanel({
                  kind: "plan",
                  ask: { purpose: "recovery" },
                })
              }
              data-testid="horizon-continue-commitments"
            >
              <CalendarRange className="h-3.5 w-3.5" aria-hidden />
              Continue with my current commitments
            </button>
            <Link href="/revision" className={continuityStyles.action} onClick={close} data-testid="horizon-review-queue">
              <Repeat className="h-3.5 w-3.5" aria-hidden />
              Review my revision queue
            </Link>
            <button
              type="button"
              className={continuityStyles.quiet}
              onClick={() => {
                card.onSkip();
                controller.closePanel();
              }}
              data-testid="horizon-skip-recovery"
            >
              Skip for now
            </button>
          </div>
          <p className={horizon.fine}>Write the day and what you studied, for example “On Monday I studied Polity for 3 hours”. You review it before it&apos;s saved.</p>
        </div>
      ) : (
        <div className={horizon.welcome} data-testid="horizon-comeback-choose">
          {c.counts.length > 0 && (
            <ul className={horizon.counts} aria-label="What waits">
              {c.counts.map((k) => (
                <li key={k.key}>
                  <Link href={k.href} onClick={close}>
                    {k.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className={horizon.cardText}>How much time do you have today? It&apos;s a starting point, not a limit.</p>
          <TimeChoices label="Time today" options={[60, 180]} value={state.planning.availability.today} onChoose={card.onTime} testId="horizon-comeback-time" />
          <button type="button" className={`${continuityStyles.quiet} justify-self-start`} onClick={() => controller.openPanel({ kind: "comeback", unrecorded: true })} data-testid="horizon-comeback-unrecorded">
            I studied but didn&apos;t record it
          </button>
        </div>
      )}
    </section>
  );
}
