"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, FlaskConical, Lock, Map as MapIcon, MessageCircleQuestion, Timer, X } from "lucide-react";
import type { Answer } from "@/lib/nexus/awareness";
import { cn } from "@/lib/utils";
import { Reveal } from "@/components/flow/stage";
import continuityStyles from "@/components/continuity/continuity.module.css";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoAction } from "./echo-actions";
import styles from "@/components/nexus/nexus.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — an answer from your records
   What Echo read the question as, the answer in one sentence and one
   figure, what it is made of, where the figures come from, and what can
   be done next. Reading only: nothing here writes, and the actions only
   fill the composer, open a page or prepare a Focus session to start.
   ECHO CONTINUITY · LUCID: the answer and its first three lines, then
   "Show all"; a what-if says it is one; where the figures come from is
   behind "How Echo knows this".
   ════════════════════════════════════════════════════════════════ */

const FIRST = 3;

export function AnswerCard({ answer, state, controller }: { answer: Answer; state: EchoViewState; controller: EchoController }) {
  const action = useEchoAction(controller, state);
  const field = useRef<HTMLTextAreaElement | null>(null);
  const actions = answer.actions.filter((a) => a.kind !== "focus" || action.focusAvailable);
  // ONE ECHO: a question with choices ("Which goal did you mean?") offers them as equals: none is filled in as the answer.
  const choosing = actions.length > 1 && actions.every((a) => a.kind === "resolve");
  const [all, setAll] = useState(false);
  const [how, setHow] = useState(false);
  const howId = useId();
  const items = all ? answer.items : answer.items.slice(0, FIRST);
  return (
    <section className={cn(styles.answer, styles.scope, continuityStyles.scope)} aria-labelledby="echo-answer-headline" data-testid="echo-answer" data-kind={answer.kind}>
      <div className={styles.answerTop}>
        {answer.figure ? (
          <div className={styles.figure} aria-hidden>
            <span className={styles.figureValue}>{answer.figure.value}</span>
            <span className={styles.figureUnit}>{answer.figure.unit}</span>
          </div>
        ) : (
          <span className={styles.figure} aria-hidden>
            {answer.needsPermission ? <Lock className="mx-auto h-5 w-5 text-accent" /> : <MessageCircleQuestion className="mx-auto h-5 w-5 text-accent" />}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className={styles.answerUnderstood}>{answer.understood}</p>
          <p id="echo-answer-headline" className={styles.answerHeadline} data-testid="echo-answer-headline">
            {answer.headline}
          </p>
          {answer.period && answer.period.label !== "so far" && <p className={styles.answerRange}>{answer.period.range}</p>}
          {answer.kind === "scenario" && (
            <p className={styles.answerRange} data-testid="echo-answer-whatif">
              <FlaskConical className="mr-1 inline h-3 w-3 align-[-1px]" aria-hidden />
              A what-if, from your records. Nothing changes.
            </p>
          )}
        </div>
        <button type="button" className={styles.micButton} onClick={() => controller.dismissAnswer()} aria-label="Close the answer" data-testid="echo-answer-close">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {answer.items.length > 0 && (
        <ul className={styles.answerItems}>
          {items.map((i) => (
            <li key={`${i.label}|${i.detail ?? ""}`} className={styles.answerItem}>
              <span className={styles.answerItemLabel}>{i.href ? <Link href={i.href}>{i.label}</Link> : i.label}</span>
              {i.detail && <span className={styles.answerItemDetail}>{i.detail}</span>}
            </li>
          ))}
        </ul>
      )}

      {answer.items.length > FIRST && !all && (
        <button type="button" className={cn(continuityStyles.quiet, "justify-self-start")} onClick={() => setAll(true)} data-testid="echo-answer-all">
          Show all {answer.items.length}
        </button>
      )}

      {answer.note && <p className={styles.fine}>{answer.note}</p>}

      {answer.needsPermission === "health" && (
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.action}
            data-primary="true"
            onClick={async () => {
              await controller.setPermission("health", true);
              controller.ask(state.voice.utterance?.transcript ?? "");
            }}
            data-testid="echo-answer-allow-health"
          >
            Allow health readings for this sitting
          </button>
        </div>
      )}

      {actions.length > 0 && (
        <div className={styles.actions} {...(choosing ? { role: "group", "aria-labelledby": "echo-answer-headline" } : {})}>
          {actions.map((a, i) => (
            <button key={`${a.id}:${i}`} type="button" className={styles.action} data-primary={i === 0 && !choosing ? "true" : "false"} onClick={() => action.run(a, field.current)} data-testid="echo-answer-action" data-kind={a.kind}>
              {a.kind === "focus" ? <Timer className="h-3.5 w-3.5" aria-hidden /> : a.kind === "map" ? <MapIcon className="h-3.5 w-3.5" aria-hidden /> : null}
              {a.label}
              {a.kind === "link" ? <ArrowRight className="h-3.5 w-3.5" aria-hidden /> : null}
            </button>
          ))}
        </div>
      )}

      {answer.sources.length > 0 && (
        <div className="grid gap-1">
          <button type="button" className={cn(continuityStyles.quiet, "justify-self-start")} aria-expanded={how} aria-controls={howId} onClick={() => setHow((h) => !h)} data-testid="echo-answer-how">
            How Echo knows this
            <ChevronDown className="h-3.5 w-3.5" aria-hidden />
          </button>
          <Reveal open={how} id={howId}>
            <p className={styles.sources} data-testid="echo-answer-sources">
              <span>{answer.understood}, from your records in</span>
              {answer.sources.map((s) => (
                <Link key={s.href} href={s.href}>
                  {s.label}
                </Link>
              ))}
            </p>
          </Reveal>
        </div>
      )}
    </section>
  );
}
