"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Hand, MoreHorizontal, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { EASE_OUT } from "@/components/tour/kit";
import type { Chapter, DemoAction, DemoValues, FieldTag, Scene } from "@/lib/walkthroughs/types";
import type { WalkthroughMeta } from "@/lib/walkthroughs/registry";
import type { ReplicaSchema } from "@/lib/walkthroughs/schema";
import type { Definition } from "@/lib/walkthroughs/definitions";
import type { LessonIntro } from "@/lib/walkthroughs/lumen";
import { ACTION_MS, DEFAULT_HOLD_S, DEFAULT_SPEED, PLAYBACK_SPEEDS, revealArrivedMs, speedLabel, waitsForPerson } from "@/lib/walkthroughs/playback";
import { Replica } from "./replica";
import { Connected } from "./connected";
import { GuidedPointer } from "./pointer";
import { Visualization } from "./stage";
import { Completion } from "./completion";
import { EndActions } from "./practice";
import { useSandbox } from "./sandbox";
import { CloseButton, LessonFrame, useLessonKeys } from "./shell";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — Show me
   A short demonstration on one meaningful example. A thin header says
   which feature and how far along; the stage in the middle shows the
   form or the picture; beside it (below it on a phone) one headline and
   one sentence explain the step, with the action that matters now:
   Continue. Small steps move on by themselves after a moment to read,
   and Continue fills as they do; the important ones wait. Nothing ever
   closes by itself. Speed, chapters and starting again sit in the menu.

   Every step starts from the same state however it's reached (playing
   through, Back, a chapter jump, a replay): its starting values are
   worked out from the lesson, never left over from the step before, and
   a step that's left stops its timeline at once.
   ════════════════════════════════════════════════════════════════ */

interface Step {
  chapter: number;
  s: Scene;
}

const TAG_WORDS: Record<FieldTag, string> = {
  Required: "Required",
  Optional: "Optional",
  Automatic: "Happens automatically",
  "Your choice": "Your choice",
  Simulated: "Example only: nothing is saved",
};

/** The values a step starts from: the lesson's start, with every earlier step applied, as reduced motion applies them. */
function startingValues(initial: DemoValues, steps: Step[]): DemoValues[] {
  const out: DemoValues[] = [];
  let v: Record<string, DemoValues[string]> = { ...initial };
  for (const { s } of steps) {
    out.push({ ...v });
    if (s.kind !== "form") continue;
    if (s.set) Object.assign(v, s.set);
    for (const a of s.actions) v = applyTo(v, a);
  }
  return out;
}

function applyTo(v: Record<string, DemoValues[string]>, a: DemoAction): Record<string, DemoValues[string]> {
  switch (a.do) {
    case "type":
      return { ...v, [a.field ?? a.at]: a.text };
    case "pick":
      return { ...v, [a.field ?? a.at]: a.value };
    case "tap":
      return a.patch ? { ...v, ...a.patch } : v;
    case "set":
      return { ...v, ...a.patch };
    case "save":
      return a.result ? { ...v, ...a.result } : v;
    default:
      return v;
  }
}

export function ShowMe({
  meta,
  intro,
  schema,
  def,
  reduce,
  resume,
  canTry,
  canGuide,
  onComplete,
  onClose,
  onTry,
  onGuide,
  onCta,
}: {
  meta: WalkthroughMeta;
  intro: LessonIntro;
  schema: ReplicaSchema;
  def: Definition;
  reduce: boolean;
  resume: number;
  canTry: boolean;
  canGuide: boolean;
  onComplete: () => void;
  onClose: (outcome: { completed: boolean; chapter: number }) => void;
  onTry: () => void;
  onGuide: () => void;
  onCta: () => void;
}) {
  const sandbox = useSandbox();
  const titleId = useId();
  const root = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  // The essential path, or one of the deeper chapters.
  const [track, setTrack] = useState<number | null>(null);
  const chapters = useMemo<Chapter[]>(() => (track === null ? def.chapters : [def.extras![track]]), [track, def]);
  const steps = useMemo<Step[]>(() => chapters.flatMap((c, ci) => c.scenes.map((s) => ({ chapter: ci, s }))), [chapters]);
  const starts = useMemo(() => startingValues(def.initial, steps), [def.initial, steps]);
  const startAt = Math.max(0, steps.findIndex((s) => s.chapter === Math.min(resume, def.chapters.length - 1)));
  const [index, setIndex] = useState(track === null ? startAt : 0);
  const [nonce, setNonce] = useState(0);
  const [playing, setPlaying] = useState(!reduce);
  const [speed, setSpeed] = useState<number>(DEFAULT_SPEED);
  const [phase, setPhase] = useState<"playing" | "reading" | "waiting">("playing");
  const [readMs, setReadMs] = useState(0);
  const [caption, setCaption] = useState("");
  const [announce, setAnnounce] = useState("");
  const [menu, setMenu] = useState(false);
  const completed = useRef(false);
  const closing = useRef(false);

  const step = steps[Math.min(index, steps.length - 1)];
  const scene = step.s;
  const atEnd = index >= steps.length - 1;
  const sceneKey = `${track ?? "main"}:${index}:${nonce}`;

  const pausedRef = useRef(!playing);
  pausedRef.current = !playing || reduce;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const token = useRef(0);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    onClose({ completed: completed.current, chapter: track === null ? step.chapter : 0 });
  }, [onClose, step.chapter, track]);

  const go = useCallback(
    (to: number) => {
      const target = Math.max(0, Math.min(steps.length - 1, to));
      setIndex(target);
      setMenu(false);
      const s = steps[target].s;
      setAnnounce(`Step ${target + 1} of ${steps.length}. ${s.title}. ${s.text}`);
    },
    [steps],
  );

  // Run the step's timeline. A form step plays its actions, then reads for a
  // moment and moves on, unless it's a pause; a picture plays its
  // choreography and waits; the outcomes arrive and wait; the end waits.
  useEffect(() => {
    token.current += 1;
    const mine = token.current;
    const s = scene;
    setCaption("");
    setPhase("playing");
    sandbox.reset(starts[index] ?? def.initial);
    if (s.kind === "form" && s.set) sandbox.set({ ...s.set });

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        let left = ms / speedRef.current;
        let last = performance.now();
        const tick = () => {
          if (token.current !== mine) return resolve();
          const now = performance.now();
          if (!pausedRef.current) left -= now - last;
          last = now;
          if (left <= 0) return resolve();
          window.requestAnimationFrame(tick);
        };
        window.requestAnimationFrame(tick);
      });
    const stale = () => token.current !== mine;

    const run = async () => {
      if (s.kind === "finale") {
        setPhase("waiting");
        if (track === null && !completed.current) {
          completed.current = true;
          onComplete();
        }
        return;
      }
      if (s.kind === "form") {
        if (reduce) {
          for (const a of s.actions) applyInstant(a, sandbox);
          setCaption(s.actions.map((a) => ("say" in a ? a.say : undefined)).filter(Boolean).join(" ") ?? "");
          setPhase("waiting");
          return;
        }
        await sleep(ACTION_MS.lead);
        for (const a of s.actions) {
          if (stale()) return;
          await playAction(a, sandbox, { setCaption, sleep });
        }
        if (stale()) return;
        if (waitsForPerson(s)) {
          setPhase("waiting");
          return;
        }
        const hold = (s.hold ?? DEFAULT_HOLD_S) * 1000;
        setReadMs(hold / speedRef.current);
        setPhase("reading");
        await sleep(hold);
      } else if (reduce) {
        setPhase("waiting");
        return;
      } else if (s.kind === "visual") {
        await sleep(s.seconds * 1000);
        if (stale()) return;
        if (waitsForPerson(s)) {
          setPhase("waiting");
          return;
        }
        setReadMs(1200 / speedRef.current);
        setPhase("reading");
        await sleep(1200);
      } else {
        await sleep(revealArrivedMs(s.links.length));
        if (!stale()) setPhase("waiting");
        return;
      }
      if (stale()) return;
      if (index < steps.length - 1) go(index + 1);
      else setPhase("waiting");
    };
    void run();
    return () => {
      token.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, nonce, track, reduce]);

  // Camera: keep the touched control on the stage, in the middle for a focus step.
  useEffect(() => {
    if (scene.kind !== "form" || !sandbox.active) return;
    const target = `[data-lumen-scene="${sceneKey}"] [data-demo="${sandbox.active.replace(/["\\]/g, "\\$&")}"]`;
    const block = scene.camera === "focus" ? "center" : "nearest";
    let raf = 0;
    let frames = 0;
    const bring = () => {
      const el = stageRef.current?.querySelector<HTMLElement>(target);
      if (el) el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block });
      else if (frames++ < 60) raf = window.requestAnimationFrame(bring);
    };
    bring();
    return () => window.cancelAnimationFrame(raf);
  }, [sandbox.active, scene, reduce, sceneKey]);

  const next = useCallback(() => {
    if (atEnd) {
      if (track !== null) {
        // Back from a deeper chapter to the lesson's end.
        setTrack(null);
        setIndex(steps.length ? Math.max(0, def.chapters.flatMap((c) => c.scenes).length - 1) : 0);
        setNonce((n) => n + 1);
      }
      return;
    }
    setPlaying(true);
    go(index + 1);
  }, [atEnd, track, steps.length, def.chapters, go, index]);

  useLessonKeys({
    close: () => (menu ? setMenu(false) : close()),
    next,
    back: () => go(index - 1),
    toggle: () => setPlaying((p) => !p),
  });

  const openExtra = (i: number) => {
    setTrack(i);
    setIndex(0);
    setNonce((n) => n + 1);
    setMenu(false);
  };

  // Where we are, for the thin progress in the header: chapters of the essential path.
  const mainChapters = def.chapters.length;
  const chapterProgress = (ci: number) => {
    if (track !== null) return 1;
    if (ci < step.chapter) return 1;
    if (ci > step.chapter) return 0;
    const inChapter = steps.filter((s) => s.chapter === ci);
    const at = inChapter.indexOf(step);
    return (at + 1) / inChapter.length;
  };

  const Icon = meta.icon;
  const isFinale = scene.kind === "finale";

  return (
    <LessonFrame size="stage" label={`${meta.title} lesson`} describedBy={titleId} onDismiss={close} rootRef={root}>
      {/* The header: which feature, how far, and the way out. */}
      <header className="relative z-10 flex shrink-0 items-center gap-3 border-b border-line px-3 pb-2.5 pt-[max(env(safe-area-inset-top),0.7rem)] sm:px-5 sm:pt-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <Icon className="h-[1.1rem] w-[1.1rem]" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.9rem] font-semibold text-paper">
            {meta.title}
            <span className="ml-2 hidden rounded-full bg-paper/[0.06] px-2 py-0.5 text-[0.66rem] font-semibold text-paper/65 min-[380px]:inline">{track === null ? "Show me" : def.extras![track].label}</span>
          </p>
          <div className="lumen-progress mt-1.5 flex max-w-xs gap-1" role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={index + 1} aria-valuetext={`Step ${index + 1} of ${steps.length}`}>
            {(track === null ? Array.from({ length: mainChapters }) : [0]).map((_, ci) => (
              <span key={ci} className="relative h-1 flex-1 overflow-hidden rounded-full bg-paper/[0.1]">
                <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${chapterProgress(ci) * 100}%` }} />
              </span>
            ))}
          </div>
        </div>
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenu((m) => !m)}
            aria-expanded={menu}
            aria-haspopup="true"
            aria-label="Lesson options"
            className="grid h-11 w-11 place-items-center rounded-full border border-line bg-card/60 text-paper/70 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 sm:h-10 sm:w-10"
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </button>
          {menu && (
            <LessonMenu
              chapters={def.chapters}
              extras={def.extras ?? []}
              current={track === null ? step.chapter : null}
              speed={speed}
              reduce={reduce}
              canTry={canTry}
              onSpeed={(s) => setSpeed(s)}
              onChapter={(ci) => {
                setTrack(null);
                setIndex(Math.max(0, def.chapters.flatMap((c, i) => c.scenes.map(() => i)).indexOf(ci)));
                setNonce((n) => n + 1);
                setMenu(false);
              }}
              onExtra={openExtra}
              onRestart={() => {
                setTrack(null);
                setIndex(0);
                setNonce((n) => n + 1);
                setPlaying(!reduce);
                setMenu(false);
              }}
              onTry={onTry}
              onClose={() => setMenu(false)}
            />
          )}
        </div>
        <CloseButton onClick={close} />
      </header>

      {/* The stage and, beside it or below it, the explanation and the action. */}
      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row short:flex-row">
        <div ref={stageRef} className="lumen-stage no-scrollbar relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 sm:px-6 sm:py-6" data-testid="lumen-stage">
          <AnimatePresence mode="wait">
            <motion.div
              key={sceneKey}
              data-lumen-scene={sceneKey}
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: EASE_OUT }}
              className="mx-auto flex min-h-full w-full max-w-4xl flex-col justify-center"
            >
              {scene.kind !== "form" && <StageTop stage={stageRef} />}
              {scene.kind === "form" ? (
                <Replica schema={schema} spot={sandbox.active} />
              ) : scene.kind === "visual" ? (
                <Visualization visual={scene.visual} reduce={reduce} speed={speed} />
              ) : scene.kind === "ecosystem" ? (
                <Connected source={scene.source} links={scene.links} reduce={reduce} speed={speed} />
              ) : (
                <>
                  <Completion motif={intro.motif} signature={scene.signature} reduce={reduce} speed={speed} />
                  <FinaleMore recap={scene.recap} extras={track === null ? (def.extras ?? []) : []} onExtra={openExtra} className="mx-auto mt-2 w-full max-w-md px-1 lg:hidden short:hidden" />
                </>
              )}
            </motion.div>
          </AnimatePresence>
          {scene.kind === "form" && <GuidedPointer stageRef={stageRef} reduce={reduce} speed={speed} say={caption} />}
        </div>

        <aside className="lumen-rail relative flex shrink-0 flex-col border-t border-line px-4 pb-[max(env(safe-area-inset-bottom),0.9rem)] pt-3.5 sm:px-6 lg:w-[23rem] lg:border-l lg:border-t-0 lg:pb-5 lg:pt-6 short:w-[42%] short:border-l short:border-t-0 short:py-2">
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto lg:max-h-none max-h-[38vh] short:max-h-none">
            {/* At the end the header's progress is full; a phone gives the line's room to the picture. */}
            <p className={cn("text-[0.72rem] font-semibold text-paper/55", isFinale && "hidden lg:block short:block")}>
              {track === null ? `${step.chapter + 1} of ${mainChapters} · ${chapters[step.chapter].label}` : `More in this lesson · ${chapters[0].label}`}
            </p>
            <h2 id={titleId} className={cn("mt-1 text-balance font-display font-bold leading-tight tracking-tightest text-paper", isFinale ? "text-[1.3rem] sm:text-[1.7rem]" : "text-[1.25rem] sm:text-[1.45rem] short:text-[1.1rem]")}>
              {scene.title}
            </h2>
            <p className="mt-1.5 text-pretty text-[0.92rem] leading-relaxed text-paper/75 short:text-[0.82rem]">{scene.text}</p>
            {scene.kind === "form" && scene.tags && (
              <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="About this step">
                {scene.tags.map((t) => (
                  <li key={t} className="rounded-full border border-line bg-card px-2.5 py-0.5 text-[0.68rem] font-semibold text-paper/70">
                    {TAG_WORDS[t]}
                  </li>
                ))}
              </ul>
            )}
            {/* Beside the stage on a wide screen; under the picture on a phone, so the actions keep their room. */}
            {isFinale && scene.kind === "finale" && <FinaleMore recap={scene.recap} extras={track === null ? (def.extras ?? []) : []} onExtra={openExtra} className="hidden lg:block short:block" />}
          </div>

          {isFinale ? (
            <EndActions
              cta={meta.cta.label}
              onCta={() => {
                onCta();
                close();
              }}
              onGuide={canGuide ? onGuide : undefined}
              other={canTry ? { label: "Let me try", icon: Hand, run: onTry } : undefined}
              onDone={close}
            />
          ) : (
            <div className="mt-3 flex shrink-0 items-center gap-2">
              <Button variant="ghost" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Back" className="h-11 w-11 shrink-0 px-0">
                <ArrowLeft className="h-4 w-4" aria-hidden />
              </Button>
              {!reduce && (
                <Button variant="ghost" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause" : "Play"} className="h-11 w-11 shrink-0 px-0">
                  {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
                </Button>
              )}
              <Button onClick={next} className="relative ml-auto h-11 min-w-[9rem] flex-1 overflow-hidden px-5 sm:flex-none" data-testid="lumen-continue" data-phase={phase}>
                {phase === "reading" && playing && !reduce && (
                  <motion.span key={`${sceneKey}-fill`} className="lumen-fill" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: readMs / 1000, ease: "linear" }} aria-hidden />
                )}
                <span className="relative inline-flex items-center gap-2">
                  {track !== null && atEnd ? "Back to the summary" : index === steps.length - 2 && steps[steps.length - 1].s.kind === "finale" ? "Finish" : "Continue"}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </span>
              </Button>
            </div>
          )}
        </aside>
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announce}
        {caption ? ` ${caption}` : ""}
      </p>
    </LessonFrame>
  );
}

function LessonMenu({
  chapters,
  extras,
  current,
  speed,
  reduce,
  canTry,
  onSpeed,
  onChapter,
  onExtra,
  onRestart,
  onTry,
  onClose,
}: {
  chapters: Chapter[];
  extras: Chapter[];
  current: number | null;
  speed: number;
  reduce: boolean;
  canTry: boolean;
  onSpeed: (s: number) => void;
  onChapter: (i: number) => void;
  onExtra: (i: number) => void;
  onRestart: () => void;
  onTry: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest("[aria-label='Lesson options']")) onClose();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [onClose]);
  const item = "flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-left text-[0.84rem] font-medium text-paper/85 hover:bg-paper/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45";
  return (
    <div ref={ref} className="absolute right-0 top-12 z-30 w-64 rounded-2xl border border-line bg-card p-2 shadow-lift" role="group" aria-label="Lesson options">
      {!reduce && (
        <div className="px-1 pb-2">
          <p className="px-2 pb-1 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/55">Speed</p>
          <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="Speed">
            {PLAYBACK_SPEEDS.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={speed === s} onClick={() => onSpeed(s)} className={cn("min-h-9 rounded-lg text-[0.76rem] font-semibold", speed === s ? "bg-accent text-accent-fg" : "text-paper/75 hover:bg-paper/[0.06]")}>
                {speedLabel(s)}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="px-3 pb-1 pt-1 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/55">Chapters</p>
      {chapters.map((c, i) => (
        <button key={c.id} type="button" onClick={() => onChapter(i)} className={item} aria-current={current === i ? "step" : undefined}>
          <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.64rem] font-bold", current === i ? "bg-accent text-accent-fg" : "bg-paper/[0.08] text-paper/65")}>{i + 1}</span>
          {c.label}
        </button>
      ))}
      {extras.length > 0 && (
        <>
          <p className="px-3 pb-1 pt-2 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/55">More in this lesson</p>
          {extras.map((c, i) => (
            <button key={c.id} type="button" onClick={() => onExtra(i)} className={item}>
              {c.label}
            </button>
          ))}
        </>
      )}
      <div className="mt-1 border-t border-line pt-1">
        <button type="button" onClick={onRestart} className={item}>
          <RotateCcw className="h-4 w-4 text-paper/60" aria-hidden /> Start again
        </button>
        {canTry && (
          <button type="button" onClick={onTry} className={item}>
            <Hand className="h-4 w-4 text-paper/60" aria-hidden /> Let me try instead
          </button>
        )}
      </div>
    </div>
  );
}

/** The end's recap and its deeper chapters. Shown once: in the rail on a wide screen, under the picture on a phone. */
function FinaleMore({ recap, extras, onExtra, className }: { recap: string[]; extras: Chapter[]; onExtra: (i: number) => void; className?: string }) {
  return (
    <div className={className}>
      <ul className="mt-3 space-y-1.5">
        {recap.map((r) => (
          <li key={r} className="flex items-start gap-2 text-[0.86rem] text-paper/80">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden />
            {r}
          </li>
        ))}
      </ul>
      {extras.length > 0 && (
        <div className="mt-4">
          <p className="text-[0.72rem] font-semibold text-paper/55">Go deeper, if you like</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {extras.map((c, i) => (
              <button key={c.id} type="button" onClick={() => onExtra(i)} className="min-h-9 rounded-full border border-line bg-card px-3 text-[0.76rem] font-semibold text-paper/80 hover:border-accent/40 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45">
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** A picture or the outcomes start at the top of the stage, wherever the form left it scrolled. */
function StageTop({ stage }: { stage: React.RefObject<HTMLDivElement | null> }) {
  useLayoutEffect(() => {
    stage.current?.scrollTo({ top: 0 });
  }, [stage]);
  return null;
}

interface Driver {
  setCaption: (s: string) => void;
  sleep: (ms: number) => Promise<void>;
}

async function playAction(a: DemoAction, sandbox: ReturnType<typeof useSandbox>, d: Driver) {
  if ("say" in a && a.say) d.setCaption(a.say);
  switch (a.do) {
    case "point":
      sandbox.setActive(a.at);
      await d.sleep(ACTION_MS.point);
      return;
    case "set":
      sandbox.set({ ...a.patch });
      await d.sleep(ACTION_MS.set);
      return;
    case "wait":
      await d.sleep(a.ms);
      return;
    case "type": {
      sandbox.setActive(a.at);
      const field = a.field ?? a.at;
      await d.sleep(ACTION_MS.typeLead);
      for (let i = 1; i <= a.text.length; i++) {
        sandbox.set({ [field]: a.text.slice(0, i) });
        await d.sleep(a.text[i - 1] === " " ? ACTION_MS.typeSpace : ACTION_MS.typeChar);
      }
      await d.sleep(ACTION_MS.typeTail);
      return;
    }
    case "pick":
      sandbox.setActive(a.at);
      await d.sleep(ACTION_MS.pickLead);
      sandbox.set({ [a.field ?? a.at]: a.value });
      await d.sleep(ACTION_MS.pickTail);
      return;
    case "tap":
      sandbox.setActive(a.at);
      await d.sleep(ACTION_MS.tapLead);
      if (a.patch) sandbox.set({ ...a.patch });
      await d.sleep(ACTION_MS.tapTail);
      return;
    case "save":
      sandbox.setActive(a.at);
      await d.sleep(ACTION_MS.saveLead);
      sandbox.setSaved(true);
      if (a.result) sandbox.set({ ...a.result });
      await d.sleep(ACTION_MS.saveTail);
      return;
  }
}

/** Reduced motion: every change applied at once, no pointer travel or typing. */
function applyInstant(a: DemoAction, sandbox: ReturnType<typeof useSandbox>) {
  switch (a.do) {
    case "type":
      sandbox.set({ [a.field ?? a.at]: a.text });
      return;
    case "pick":
      sandbox.set({ [a.field ?? a.at]: a.value });
      return;
    case "tap":
      if (a.patch) sandbox.set({ ...a.patch });
      return;
    case "set":
      sandbox.set({ ...a.patch });
      return;
    case "save":
      sandbox.setSaved(true);
      if (a.result) sandbox.set({ ...a.result });
      return;
    default:
      return;
  }
}
