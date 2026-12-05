"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Compass, PlayCircle, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { WalkthroughMeta } from "@/lib/walkthroughs/registry";
import type { ReplicaSchema } from "@/lib/walkthroughs/schema";
import type { LessonIntro } from "@/lib/walkthroughs/lumen";
import type { Practice, PracticeResult } from "@/lib/walkthroughs/types";
import { acceptStep, isEmpty, stepProblem } from "@/lib/walkthroughs/practice";
import { Replica } from "./replica";
import { Connected } from "./connected";
import { Completion } from "./completion";
import { useSandbox } from "./sandbox";
import { CloseButton, LessonFrame, useLessonKeys } from "./shell";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — Let me try
   The student does it themselves, on a replica of the real form and
   made-up records. One step at a time: the control the step is about is
   lit and editable, everything else steps back; a gentle sentence says
   what to change when something isn't right; what the real app would
   work out from it (a goal's tracking, a mock's score) appears as it
   would. The last step's button finishes, and the completion shows what
   their entry would have changed, worked out by the real rules.

   It is practice, and says so the whole time: nothing reaches the
   account. Start over throws the example away; closing does too.
   ════════════════════════════════════════════════════════════════ */

/** The frame every practice shares: header, the practice notice, the stage and the rail. */
export function PracticeLayout({
  meta,
  titleId,
  onClose,
  onRestart,
  stage,
  rail,
  stageRef,
  view,
}: {
  meta: WalkthroughMeta;
  titleId: string;
  onClose: () => void;
  onRestart: () => void;
  stage: ReactNode;
  rail: ReactNode;
  stageRef?: React.RefObject<HTMLDivElement>;
  /** Which step or view is showing: a new one starts at the top of the stage. */
  view?: string | number;
}) {
  const root = useRef<HTMLDivElement>(null);
  const own = useRef<HTMLDivElement>(null);
  const stageEl = stageRef ?? own;
  useLayoutEffect(() => {
    stageEl.current?.scrollTo({ top: 0 });
  }, [view, stageEl]);
  const Icon = meta.icon;
  return (
    <LessonFrame size="stage" label={`${meta.title} lesson`} describedBy={titleId} onDismiss={onClose} rootRef={root}>
      {/* The notice wraps onto its own full line on a phone, so it's always read whole. */}
      <header className="relative z-10 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line px-3 pb-2.5 pt-[max(env(safe-area-inset-top),0.7rem)] sm:px-5 sm:pt-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <Icon className="h-[1.1rem] w-[1.1rem]" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.9rem] font-semibold text-paper">
            {meta.title}
            <span className="ml-2 hidden rounded-full bg-paper/[0.06] px-2 py-0.5 text-[0.66rem] font-semibold text-paper/65 min-[480px]:inline">Let me try</span>
          </p>
        </div>
        <p className="order-last flex basis-full items-start gap-1.5 text-[0.72rem] font-semibold leading-snug text-positive sm:-mt-1 sm:pl-12" data-testid="lumen-practice-notice">
          <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>Practice mode — Nothing is saved to your account.</span>
        </p>
        <button
          type="button"
          onClick={onRestart}
          className="hidden min-h-10 items-center gap-1.5 rounded-full border border-line bg-card/60 px-3 text-[0.78rem] font-semibold text-paper/75 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 min-[480px]:inline-flex"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Start over
        </button>
        <button type="button" onClick={onRestart} aria-label="Start over" className="grid h-11 w-11 place-items-center rounded-full border border-line bg-card/60 text-paper/70 min-[480px]:hidden">
          <RotateCcw className="h-4 w-4" aria-hidden />
        </button>
        <CloseButton onClick={onClose} />
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row short:flex-row">
        <div ref={stageEl} className="lumen-stage no-scrollbar relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 sm:px-6 sm:py-6" data-testid="lumen-stage">
          <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col justify-center">{stage}</div>
        </div>
        <aside className="lumen-rail relative flex shrink-0 flex-col border-t border-line px-4 pb-[max(env(safe-area-inset-bottom),0.9rem)] pt-3.5 sm:px-6 lg:w-[23rem] lg:border-l lg:border-t-0 lg:pb-5 lg:pt-6 short:w-[42%] short:border-l short:border-t-0 short:py-2">
          {rail}
        </aside>
      </div>
    </LessonFrame>
  );
}

/** The completion of a practice: what was learned, what it changed, and where to go next. */
export function PracticeDone({
  meta,
  intro,
  result,
  titleId,
  reduce,
  canShow,
  canGuide,
  onAgain,
  onShow,
  onGuide,
  onCta,
  onClose,
}: {
  meta: WalkthroughMeta;
  intro: LessonIntro;
  result: PracticeResult;
  titleId: string;
  reduce: boolean;
  canShow: boolean;
  canGuide: boolean;
  onAgain: () => void;
  onShow: () => void;
  onGuide: () => void;
  onCta: () => void;
  onClose: () => void;
}) {
  return {
    stage: (
      <div className="space-y-6">
        <Completion motif={intro.motif} visual={result.visual} reduce={reduce} speed={1} />
        {result.links.length > 0 && <Connected source={{ title: "Your practice entry", lines: ["On example records", "Nothing was saved"], icon: meta.icon }} links={result.links} reduce={reduce} />}
      </div>
    ),
    rail: (
      <>
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto max-h-[38vh] lg:max-h-none short:max-h-none">
          <p className="flex items-center gap-1.5 text-[0.72rem] font-semibold text-positive">
            <Sparkles className="h-3.5 w-3.5" aria-hidden /> Practice complete
          </p>
          <h2 id={titleId} className="mt-1 text-balance font-display text-[1.3rem] font-bold leading-tight tracking-tightest text-paper sm:text-[1.7rem]">
            {result.title}
          </h2>
          <p className="mt-1.5 text-pretty text-[0.92rem] leading-relaxed text-paper/75">{result.text}</p>
          <p className="mt-3 text-[0.8rem] text-paper/60">That was practice: nothing was saved to your account.</p>
        </div>
        {/* Practise again is Start over, in the header. */}
        <EndActions
          cta={meta.cta.label}
          onCta={() => {
            onCta();
            onClose();
          }}
          onGuide={canGuide ? onGuide : undefined}
          other={canShow ? { label: "Show me", icon: PlayCircle, run: onShow } : { label: "Practise again", icon: RotateCcw, run: onAgain }}
          onDone={onClose}
        />
      </>
    ),
  };
}

/**
 * The end of a lesson, in one shape everywhere: the real action first, then
 * Guide me on the real page where the page has a guide, then the other way
 * to learn and Done, side by side. Labels never wrap inside their buttons.
 */
export function EndActions({
  cta,
  onCta,
  onGuide,
  other,
  onDone,
}: {
  cta: string;
  onCta: () => void;
  onGuide?: () => void;
  other?: { label: string; icon: typeof PlayCircle; run: () => void };
  onDone: () => void;
}) {
  const Other = other?.icon;
  // A little tighter on a phone, so the picture above keeps its room; the main action stays 44px.
  return (
    <div className="mt-3 flex shrink-0 flex-col gap-1.5 sm:gap-2">
      <Button size="lg" onClick={onCta} className="h-11 w-full sm:h-12" data-testid="lumen-cta">
        {cta} <ArrowRight className="h-4 w-4" aria-hidden />
      </Button>
      <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
        {onGuide && (
          <Button variant="ghost" onClick={onGuide} className="col-span-2 h-10 whitespace-nowrap sm:h-11" title="A light guide on the real page. It changes nothing.">
            <Compass className="h-4 w-4" aria-hidden /> Guide me on the real page
          </Button>
        )}
        {other && Other && (
          <Button variant="ghost" onClick={other.run} className="h-10 whitespace-nowrap px-3 sm:h-11">
            <Other className="h-4 w-4" aria-hidden /> {other.label}
          </Button>
        )}
        <Button variant="ghost" onClick={onDone} className={cn("h-10 whitespace-nowrap px-3 sm:h-11", !other && "col-span-2")}>
          Done
        </Button>
      </div>
    </div>
  );
}

export function LetMeTry({
  meta,
  intro,
  schema,
  practice,
  reduce,
  canGuide,
  onComplete,
  onClose,
  onShow,
  onGuide,
  onCta,
}: {
  meta: WalkthroughMeta;
  intro: LessonIntro;
  schema: ReplicaSchema;
  practice: Practice;
  reduce: boolean;
  canGuide: boolean;
  onComplete: () => void;
  onClose: (outcome: { completed: boolean }) => void;
  onShow: () => void;
  onGuide: () => void;
  onCta: () => void;
}) {
  const sandbox = useSandbox();
  const titleId = useId();
  const stageRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [result, setResult] = useState<PracticeResult | null>(null);
  const [announce, setAnnounce] = useState("");
  const done = useRef(false);
  const step = practice.steps[index];

  // A step begins: its view, a fresh word, and its control brought into view.
  useEffect(() => {
    if (!step) return;
    if (step.set) sandbox.set({ ...step.set });
    setProblem(null);
    setAnnounce(`Step ${index + 1} of ${practice.steps.length}. ${step.title}. ${step.text}`);
    const t = window.setTimeout(() => {
      const el = stageRef.current?.querySelector<HTMLElement>(`[data-demo="${step.at.replace(/["\\]/g, "\\$&")}"]`);
      el?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    }, 60);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const accept = useCallback(() => {
    if (!step) return;
    const values = sandbox.snapshot();
    const p = stepProblem(step, values);
    if (p) {
      setProblem(p);
      setAnnounce(p);
      return;
    }
    const next = acceptStep(step, values);
    if (next !== values) sandbox.set({ ...next });
    if (index < practice.steps.length - 1) {
      setIndex(index + 1);
      return;
    }
    const r = practice.result(next);
    setResult(r);
    setAnnounce(`${r.title} ${r.text}`);
    if (!done.current) {
      done.current = true;
      onComplete();
    }
  }, [step, sandbox, index, practice, onComplete]);

  const restart = useCallback(() => {
    sandbox.reset(practice.initial);
    setResult(null);
    setProblem(null);
    setIndex(0);
  }, [sandbox, practice.initial]);

  const close = useCallback(() => onClose({ completed: done.current }), [onClose]);
  useLessonKeys({ close });

  if (result) {
    const view = PracticeDone({ meta, intro, result, titleId, reduce, canShow: true, canGuide, onAgain: restart, onShow, onGuide, onCta, onClose: close });
    return <PracticeLayout meta={meta} titleId={titleId} onClose={close} onRestart={restart} stage={view.stage} rail={view.rail} stageRef={stageRef} view="done" />;
  }

  const empty = isEmpty(sandbox.values[step.at]);
  return (
    <PracticeLayout
      meta={meta}
      titleId={titleId}
      onClose={close}
      onRestart={restart}
      stageRef={stageRef}
      view="steps"
      stage={
        <Replica
          schema={schema}
          practice={{
            at: step.at,
            input: step.input,
            choices: step.choices,
            tick: step.tick,
            min: step.min,
            max: step.max,
            problem,
            onPress: (demo) => demo === step.at && accept(),
            onSubmit: accept,
          }}
        />
      }
      rail={
        <>
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto max-h-[38vh] lg:max-h-none short:max-h-none">
            {index === 0 && <p className="mb-2 text-[0.8rem] font-medium text-paper/70">{practice.title}</p>}
            <p className="text-[0.72rem] font-semibold text-paper/55">
              Step {index + 1} of {practice.steps.length}
              {step.optional ? " · Optional" : ""}
            </p>
            <h2 id={titleId} className="mt-1 text-balance font-display text-[1.25rem] font-bold leading-tight tracking-tightest text-paper sm:text-[1.45rem] short:text-[1.1rem]">
              {step.title}
            </h2>
            <p className="mt-1.5 text-pretty text-[0.92rem] leading-relaxed text-paper/75 short:text-[0.82rem]">{step.text}</p>
            {step.example && step.input !== "press" && (
              <button
                type="button"
                onClick={() => {
                  sandbox.set({ [step.at]: step.example!.value });
                  setProblem(null);
                }}
                className="mt-3 inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-dashed border-accent/40 px-3 text-left text-[0.78rem] font-semibold text-paper/80 hover:border-accent hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
                <span className="truncate">Use an example: {step.example.label}</span>
              </button>
            )}
            {problem && (
              <p className="mt-3 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-[0.82rem] font-medium text-paper" aria-hidden>
                {problem}
              </p>
            )}
          </div>
          <div className="mt-3 flex shrink-0 items-center gap-2">
            <Button variant="ghost" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} aria-label="Back" className="h-11 w-11 shrink-0 px-0">
              <ArrowLeft className="h-4 w-4" aria-hidden />
            </Button>
            {step.input === "press" ? (
              <p className={cn("ml-auto flex-1 text-right text-[0.8rem] font-semibold text-accent")}>Press it in the form to continue.</p>
            ) : (
              <Button onClick={accept} className="ml-auto h-11 min-w-[9rem] flex-1 px-5 sm:flex-none" data-testid="lumen-next">
                {step.optional && empty ? "Skip" : index === practice.steps.length - 1 ? "Finish" : "Next"} <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            )}
          </div>
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {announce}
          </p>
        </>
      }
    />
  );
}
