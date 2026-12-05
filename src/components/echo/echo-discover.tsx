"use client";

import { useEffect, useMemo, useRef } from "react";
import { ArrowLeft, BookOpenText, CalendarRange, ChevronRight, Compass, NotebookPen, PenLine, Repeat, Sparkles, Sunrise, Target, TrendingUp, type LucideIcon } from "lucide-react";
import { discoverCatalogue, EXAMPLE_EFFECT, exampleNames, type CapabilityId } from "@/lib/nexus/suggestions";
import type { EchoAction } from "@/lib/continuity/types";
import { useToday } from "@/lib/hooks";
import horizon from "@/components/continuity/horizon.module.css";
import continuityStyles from "@/components/continuity/continuity.module.css";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoAction } from "./echo-actions";
import { PanelBack } from "./echo-back";
import { useAwareness } from "./echo-home";
import { useFlowOrigin } from "./flow";
import lucid from "./lucid.module.css";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · LUCID — "More things Echo can do"
   Everything Echo does, found by what the student wants, in everyday
   words: record something, plan, know what to revise, understand
   progress, reach a goal, get back on track, correct something, and
   the rest. Choosing one shows how Echo does it without any words (a
   guided step, a plan, a question answered, a view), and words to try
   for those who'd rather say it; a word to try goes into the composer
   to finish, and is never sent by itself.

   Nothing here saves: every action opens a view, asks a question or
   prepares words for Echo's review (the same review typed words get).
   ════════════════════════════════════════════════════════════════ */

const ICON: Record<CapabilityId, LucideIcon> = { record: NotebookPen, plan: CalendarRange, revise: Repeat, progress: TrendingUp, goal: Target, recover: Sunrise, correct: PenLine, more: BookOpenText };
const ACTION_ICON: Partial<Record<EchoAction["kind"], LucideIcon>> = { panel: ChevronRight, plan: CalendarRange, ask: ChevronRight, map: ChevronRight, foresight: Compass, comeback: Sunrise, history: ChevronRight, compose: PenLine };

export function EchoDiscoverPanel({ state, controller, intention }: { state: EchoViewState; controller: EchoController; intention?: string }) {
  const data = useAwareness();
  const today = useToday();
  const names = useMemo(() => exampleNames(data, today), [data, today]);
  const catalogue = useMemo(() => discoverCatalogue(names), [names]);
  const action = useEchoAction(controller, state);
  const markOrigin = useFlowOrigin();
  const heading = useRef<HTMLHeadingElement>(null);
  const category = catalogue.find((c) => c.id === intention) ?? null;
  useEffect(() => heading.current?.focus({ preventScroll: true }), [category]);

  const open = (id: CapabilityId, from: Element) => {
    markOrigin(from);
    controller.openPanel({ kind: "discover", intention: id });
  };
  const run = (a: EchoAction, from: Element) => {
    markOrigin(from);
    action.run(a);
  };
  // Words to try go into the composer, to finish or send: the view closes and the caret is at the end.
  const tryWords = (text: string) => action.run({ id: "discover-example", label: text, kind: "compose", text });

  return (
    <section className={`${horizon.panel} ${continuityStyles.scope}`} aria-labelledby="echo-discover-title" data-testid="echo-discover" data-category={category?.id ?? ""}>
      <div className={horizon.head}>
        <div className="min-w-0">
          <p className={horizon.eyebrow}>
            <Sparkles className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
            More things Echo can do
          </p>
          <h3 id="echo-discover-title" ref={heading} tabIndex={-1} data-stage-heading="" className={horizon.title}>
            {category ? category.title : "What would you like to do?"}
          </h3>
          <p className={horizon.lead}>{category ? category.summary : "Choose what you need. Echo shows you how, one step at a time, and nothing is saved until you check it."}</p>
        </div>
        {category ? (
          <button type="button" className={continuityStyles.quiet} onClick={() => controller.openPanel({ kind: "discover" })} data-testid="echo-discover-back">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            All options
          </button>
        ) : (
          <PanelBack panel={state.panel} onBack={() => controller.backPanel()} />
        )}
      </div>

      {!category ? (
        <ul className={lucid.intents} aria-label="What you can do with Echo">
          {catalogue.map((c) => {
            const Icon = ICON[c.id];
            return (
              <li key={c.id}>
                <button type="button" className={lucid.intent} onClick={(e) => open(c.id, e.currentTarget)} data-testid="echo-discover-intention" data-category={c.id}>
                  <Icon className="h-4 w-4" aria-hidden />
                  <span className={lucid.intentTitle}>{c.title}</span>
                  <span className={lucid.intentSummary}>{c.summary}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          {category.guided.length > 0 && (
            <ul className={lucid.guided} aria-label={`${category.title}: start here`}>
              {category.guided.map((a) => {
                const Icon = ACTION_ICON[a.kind] ?? ChevronRight;
                return (
                  <li key={a.id}>
                    <button type="button" className={lucid.guidedAction} onClick={(e) => run(a, e.currentTarget)} data-testid="echo-discover-guided" data-kind={a.kind} data-action={a.id}>
                      <span>{a.label}</span>
                      <Icon className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {category.examples.length > 0 && (
            <div className="grid gap-2">
              <p className={lucid.label}>Or say it in your own words</p>
              <ul className={lucid.examples}>
                {category.examples.map((ex) => (
                  <li key={ex.text}>
                    <button type="button" className={lucid.example} onClick={() => tryWords(ex.text)} data-testid="echo-example" data-kind={ex.kind}>
                      <span className={lucid.exampleText}>{ex.text}</span>
                      <span className={lucid.exampleDoes}>
                        {ex.does}
                        <span className={lucid.exampleKind}>{EXAMPLE_EFFECT[ex.kind]}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className={horizon.fine}>A sentence goes into the box for you to change or send. A question only reads your records; anything else is shown for you to check before it&apos;s saved.</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
