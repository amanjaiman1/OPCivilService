"use client";

import { Check, RotateCcw } from "lucide-react";
import { useMemo } from "react";
import { IntentInput, TrackingNote } from "@/components/intent/intent-ui";
import { Button } from "@/components/ui/button";
import { GOAL_SENTENCES, HABIT_SENTENCES } from "@/lib/discover/demos/fixtures";
import { intentGoalEngine, intentHabitEngine, type IntentDemoAction, type IntentDemoState } from "@/lib/discover/demos/intent";
import type { IntentResult } from "@/lib/intent/types";
import styles from "../discover.module.css";
import type { DemoProps } from "../demo-stage";
import { useDemoSession } from "./use-session";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "Write a goal", "Write a habit"
   INTENT's real recogniser (lib/discover/demos/intent.ts) behind the
   real intention box (components/intent/intent-ui.tsx), on made-up
   subjects. What it understood, which record would keep it up to date,
   and the one question it asks when the words could mean two things.
   An answer that would open another form in the app is said, never
   followed, and "Save" saves nothing: it says it would have.
   ════════════════════════════════════════════════════════════════ */

const MISSING: Record<IntentResult["missing"][number], string> = { target: "how much", period: "by when", schedule: "how often", subject: "which subject", unit: "what to count" };

function IntentSample({ id, owner, entity }: DemoProps & { entity: "goal" | "habit" }) {
  const engine = entity === "goal" ? intentGoalEngine : intentHabitEngine;
  const { state, dispatch } = useDemoSession<IntentDemoState, IntentDemoAction>(id, entity === "goal" ? "intent-goal" : "intent-habit", engine, owner);
  const examples = entity === "goal" ? GOAL_SENTENCES : HABIT_SENTENCES;
  // The real box, minus answers that would leave the sample: those are said below instead.
  const shown = useMemo((): IntentResult | null => {
    const r = state?.result;
    if (!r?.clarify) return r ?? null;
    return { ...r, clarify: { ...r.clarify, options: r.clarify.options.filter((o) => !o.answer.href) } };
  }, [state?.result]);
  const leaving = state?.result?.clarify?.options.filter((o) => o.answer.href) ?? [];
  if (!state) return null;
  const v = state.view;
  const ready = Boolean(v && v.missing.length === 0 && !v.question);
  const auto = Boolean(v?.tracking?.automatic);
  return (
    <div className={styles.demoGrid} data-testid={`discover-intent-${entity}`}>
      <div className={styles.panel}>
        <div className={styles.examples} role="group" aria-label="Examples">
          {examples.map((text, i) => (
            <button key={text} type="button" className={styles.exampleChip} aria-pressed={state.text === text} onClick={() => dispatch({ type: "example", index: i })} data-testid={`discover-intent-example-${i}`}>
              {text}
            </button>
          ))}
        </div>
        <IntentInput
          id={`discover-${entity}-sentence`}
          label={entity === "goal" ? "Your goal, in your own words" : "Your habit, in your own words"}
          placeholder={entity === "goal" ? "Study 40 hours this week" : "Wake up before 6 AM"}
          value={state.text}
          onChange={(text) => dispatch({ type: "type", text })}
          result={shown}
          onAnswer={(_clarify, _answer, label) => {
            const option = state.result?.clarify?.options.find((o) => o.label === label);
            if (option) dispatch({ type: "answer", option: option.id });
          }}
          helper="Try one of the examples, or write your own."
        />
        {leaving.length > 0 && (
          <p className={styles.notice} data-testid="discover-intent-elsewhere">
            In the app, “{leaving.map((o) => o.label).join("” or “")}” opens the other form. The sample stays here.
          </p>
        )}
      </div>
      <div className={styles.panel} aria-live="polite">
        <p className={styles.featureLabel}>What the form would save</p>
        {v ? (
          <>
            <p className={styles.resultTitle} data-testid="discover-intent-title">
              {v.title || "—"}
            </p>
            {v.understood.length > 0 && (
              <ul className={styles.resultRow} aria-label="Understood">
                {v.understood.map((u) => (
                  <li key={u} className={styles.chip}>
                    <Check className="h-3 w-3" aria-hidden /> {u}
                  </li>
                ))}
              </ul>
            )}
            {v.tracking && (
              <TrackingNote
                tone={auto ? "auto" : entity === "goal" ? "self" : "done"}
                heading={entity === "goal" ? (auto ? "Updates automatically" : "You'll update your progress") : auto ? "We'll check this automatically" : "Simply check it off when you're done"}
                text={v.tracking.how}
              />
            )}
            {state.saved ? (
              <p className={styles.notice} role="status" data-testid="discover-intent-saved">
                Saved in the sample. Nothing was added to your {entity === "goal" ? "goals" : "habits"}.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => dispatch({ type: "save" })} disabled={!ready} data-testid="discover-intent-save">
                  Save in the sample
                </Button>
                <Button variant="outline" onClick={() => dispatch({ type: "clear" })}>
                  <RotateCcw className="h-4 w-4" aria-hidden /> Clear
                </Button>
              </div>
            )}
            {!ready && v.missing.length > 0 && <p className={styles.small}>The form would still ask {v.missing.map((m) => MISSING[m]).join(", ")}.</p>}
          </>
        ) : (
          <p className={styles.body}>Write a {entity}, and what the form understands appears here.</p>
        )}
      </div>
    </div>
  );
}

export function IntentGoalDemo(props: DemoProps) {
  return <IntentSample {...props} entity="goal" />;
}

export function IntentHabitDemo(props: DemoProps) {
  return <IntentSample {...props} entity="habit" />;
}
