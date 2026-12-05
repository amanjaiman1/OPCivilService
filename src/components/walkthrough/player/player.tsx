"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Clock3, GraduationCap, Pause, Play, RotateCcw } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";
import { Confetti } from "@/components/celebrate/confetti";
import { cn } from "@/lib/utils";
import { Aurora, EASE_OUT, WordReveal, rise, useFocusTrap, useReducedMotion, type GlowSpot } from "@/components/tour/kit";
import type { DemoAction, FinaleScene, Scene } from "@/lib/walkthroughs/types";
import type { WalkthroughMeta } from "@/lib/walkthroughs/registry";
import type { ReplicaSchema } from "@/lib/walkthroughs/schema";
import type { Definition } from "@/lib/walkthroughs/definitions";
import { DEFAULT_SPEED, FINALE_HOLD_MS, atSpeed, nextSpeed, revealDwellMs } from "@/lib/walkthroughs/playback";
import { Replica } from "./replica";
import { Ecosystem } from "./ecosystem";
import { GuidedPointer } from "./pointer";
import { SandboxProvider, useSandbox } from "./sandbox";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the player
   A full-screen layer that plays a walkthrough: a reveal of the real
   form, the pointer filling it in, a simulated save, the connected
   ecosystem, and a closing step that hands the real form back. It runs
   entirely over the sandbox (sandbox.tsx); it cannot reach any record.

   The app behind it is inert while it's open, focus is trapped and
   restored, each step is announced, and playback can be paused, stepped
   and replayed. It plays at half speed by default; every step moves on
   by itself and the closing step counts down, then closes the
   walkthrough, unless it's paused (lib/walkthroughs/playback.ts). With
   reduced motion every value is placed at once and the walkthrough
   waits for Next rather than moving on or closing by itself.
   ════════════════════════════════════════════════════════════════ */

const GLOW: GlowSpot[] = [
  { x: 16, y: 18, scale: 1.05 },
  { x: 86, y: 26, scale: 0.9 },
  { x: 52, y: 100, scale: 1.1 },
];

export interface PlayerProps {
  meta: WalkthroughMeta;
  schema: ReplicaSchema;
  definition: Definition;
  /** Where it opened from, for the opening circle. */
  origin: { x: number; y: number };
  /** Close. `completed` when the finale was reached; `chapter` to resume a postponement. */
  onClose: (outcome: { completed: boolean; chapter: number }) => void;
  /** The last step's main action. */
  onFinish: () => void;
}

interface Step {
  chapter: number;
  scene: number;
  s: Scene;
}

export default function WalkthroughPlayer({ meta, schema, definition, origin, onClose, onFinish }: PlayerProps) {
  return (
    <SandboxProvider initial={definition.initial}>
      <PlayerInner meta={meta} schema={schema} definition={definition} origin={origin} onClose={onClose} onFinish={onFinish} />
    </SandboxProvider>
  );
}

function PlayerInner({ meta, schema, definition, origin, onClose, onFinish }: PlayerProps) {
  const reduce = useReducedMotion();
  const sandbox = useSandbox();
  const steps = useMemo<Step[]>(
    () => definition.chapters.flatMap((c, ci) => c.scenes.map((s, si) => ({ chapter: ci, scene: si, s }))),
    [definition],
  );
  const [index, setIndex] = useState(0);
  const [replayNonce, setReplayNonce] = useState(0);
  const [playing, setPlaying] = useState(!reduce);
  const [speed, setSpeed] = useState<number>(DEFAULT_SPEED);
  // Real seconds until the closing step closes the walkthrough by itself.
  const [closingIn, setClosingIn] = useState<number | null>(null);
  const [caption, setCaption] = useState("");
  const [announce, setAnnounce] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);

  const step = steps[index];
  const chapter = definition.chapters[step.chapter];
  const atLast = index === steps.length - 1;
  // Names the step's own stage content, apart from the one still leaving.
  const sceneKey = `${index}:${replayNonce}`;

  const pausedRef = useRef(!playing);
  pausedRef.current = !playing || reduce;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const token = useRef(0);

  useLockApp(rootRef);
  useFocusTrap(rootRef, true);

  const finish = useCallback(
    (outcome: { completed: boolean }) => {
      if (closing.current) return;
      closing.current = true;
      onClose({ completed: outcome.completed, chapter: step.chapter });
    },
    [onClose, step.chapter],
  );

  const go = useCallback(
    (to: number) => {
      const target = Math.max(0, Math.min(steps.length - 1, to));
      setIndex(target);
      // The closing step closes the walkthrough by itself, so say so.
      const closes =
        !reduce && steps[target].s.kind === "finale"
          ? ` It closes by itself in ${Math.round(atSpeed(FINALE_HOLD_MS, speedRef.current) / 1000)} seconds. Press Pause to keep it open.`
          : "";
      setAnnounce(`Step ${target + 1} of ${steps.length}: ${steps[target].s.title}.${closes}`);
    },
    [steps, reduce],
  );

  // Run the active scene's timeline, then move on by itself. A form re-applies
  // its `set` and plays its actions; the reveal waits for its connections to
  // arrive and be read; the closing step counts down, then closes the
  // walkthrough as watched. All of it runs at the chosen speed and stops while
  // paused. With reduced motion a form places everything at once, and nothing
  // moves on or closes by itself: the person steps with Next.
  useEffect(() => {
    token.current += 1;
    const myToken = token.current;
    const scene = step.s;
    setCaption("");
    setClosingIn(null);

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        let left = ms / speedRef.current;
        let last = performance.now();
        const tick = () => {
          if (token.current !== myToken) return resolve();
          const now = performance.now();
          if (!pausedRef.current) left -= now - last;
          last = now;
          if (left <= 0) return resolve();
          window.requestAnimationFrame(tick);
        };
        window.requestAnimationFrame(tick);
      });

    const run = async () => {
      if (scene.kind === "form") {
        sandbox.setActive(null);
        sandbox.setSaved(false);
        if (scene.set) sandbox.set({ ...scene.set });
        // Reduced motion: apply every change at once, show a summary caption, wait for Next.
        if (reduce) {
          for (const a of scene.actions) applyInstant(a, sandbox);
          const said = scene.actions.map((a) => ("say" in a ? a.say : undefined)).find(Boolean);
          setCaption(said ?? "");
          return;
        }
        await sleep(300);
        for (const a of scene.actions) {
          if (token.current !== myToken) return;
          await playAction(a, sandbox, { setCaption, sleep });
        }
        sandbox.setActive(null);
        if (scene.hold === "manual") return;
        await sleep((scene.hold ?? 1.6) * 1000);
      } else if (reduce) {
        return;
      } else if (scene.kind === "ecosystem") {
        await sleep(revealDwellMs(scene.links.length));
      } else {
        // The closing step: a countdown in real seconds, which follows a speed
        // change at the next second and freezes while paused.
        let left = FINALE_HOLD_MS;
        while (left > 0) {
          if (token.current !== myToken) return;
          setClosingIn(Math.max(1, Math.ceil(atSpeed(left, speedRef.current) / 1000)));
          const slice = Math.min(left, 1000 * speedRef.current);
          await sleep(slice);
          left -= slice;
        }
      }
      if (token.current !== myToken || pausedRef.current) return;
      // Reaching the end of the last step is finishing it.
      if (atLast) finish({ completed: true });
      else go(index + 1);
    };
    void run();
    return () => {
      token.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, replayNonce, reduce]);

  // Camera: keep the touched control on the stage. A scene that asks for focus
  // brings it into the middle; any other scrolls only when it's out of view,
  // as a Save button below a long form is once the form has changed. The step
  // before may still be leaving (AnimatePresence lets it finish first), so it
  // waits for this step's own control rather than move to the old one's.
  useEffect(() => {
    if (step.s.kind !== "form" || !sandbox.active) return;
    const target = `[data-walk-scene="${sceneKey}"] [data-demo="${sandbox.active.replace(/["\\]/g, "\\$&")}"]`;
    const block = step.s.camera === "focus" ? "center" : "nearest";
    let raf = 0;
    let frames = 0;
    const bring = () => {
      const el = stageRef.current?.querySelector<HTMLElement>(target);
      if (el) el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block });
      else if (frames++ < 60) raf = window.requestAnimationFrame(bring);
    };
    bring();
    return () => window.cancelAnimationFrame(raf);
  }, [sandbox.active, step.s, reduce, sceneKey]);

  useKeys({
    next: () => go(index + 1),
    back: () => go(index - 1),
    togglePlay: () => setPlaying((p) => !p),
    close: () => finish({ completed: atLast }),
  });

  const radius = Math.hypot(Math.max(origin.x, window.innerWidth - origin.x), Math.max(origin.y, window.innerHeight - origin.y)) + 40;
  const circle = (r: number) => `circle(${r}px at ${origin.x}px ${origin.y}px)`;

  return createPortal(
    <motion.div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${meta.title} walkthrough`}
      className="walk-root fixed inset-0 z-[95] flex flex-col overflow-hidden"
      initial={reduce ? { opacity: 0 } : { clipPath: circle(0) }}
      animate={reduce ? { opacity: 1, transition: { duration: 0.2 } } : { clipPath: circle(radius), transitionEnd: { clipPath: "none" }, transition: { duration: 0.8, ease: [0.65, 0, 0.35, 1] } }}
      exit={reduce ? { opacity: 0, transition: { duration: 0.2 } } : { clipPath: [circle(radius), circle(0)], transition: { duration: 0.55, ease: [0.65, 0, 0.35, 1] } }}
    >
      <Aurora spots={GLOW} />

      {/* Phones: the progress track takes the room left by the two controls,
          which keep a 44px touch size; the brand shows from 400px. Wider: the
          brand, the chapter dots in the middle, the controls on the right. */}
      <header className="relative z-10 flex shrink-0 items-center gap-2 px-3 pb-1 pt-[max(env(safe-area-inset-top),0.75rem)] min-[400px]:gap-3 min-[400px]:px-4 sm:px-7 sm:pt-5 short:pb-0 short:pt-2">
        <div className="hidden min-w-0 items-center gap-2.5 min-[400px]:flex sm:flex-1">
          <BrandMark className="h-7 w-7 shrink-0" size={28} />
          <span className="hidden truncate font-brand text-[0.95rem] font-bold tracking-[-0.03em] text-paper sm:inline">DoOrDie</span>
          <span aria-hidden className="hidden h-4 w-px bg-paper/15 md:block" />
          <span className="hidden truncate text-[0.8rem] font-medium text-paper/60 md:inline">{meta.title}</span>
        </div>
        <ChapterBar chapters={definition.chapters} current={step.chapter} onPick={(ci) => go(steps.findIndex((s) => s.chapter === ci))} />
        <div className="flex shrink-0 items-center gap-1.5 sm:flex-1 sm:justify-end">
          {/* On a phone the speed sits in the footer, by the playback buttons. */}
          <SpeedControl speed={speed} onChange={setSpeed} reduce={reduce} className="hidden sm:inline-flex" />
          <button
            type="button"
            onClick={() => finish({ completed: atLast })}
            className="lg-clear h-11 shrink-0 whitespace-nowrap rounded-full px-3 text-[0.78rem] sm:px-3.5 font-semibold text-paper/75 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 sm:h-9 short:h-11"
          >
            {atLast ? "Close" : "Learn later"}
          </button>
        </div>
      </header>

      {/* Side by side when the screen is short (a phone on its side), so the
          form keeps most of the height; stacked otherwise. */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col short:flex-row">
        {/* The instructional caption stays pinned at the top while the form
            scrolls under the focus camera, so it's always readable. The finale
            draws its own heading, so it isn't repeated here. */}
        {step.s.kind !== "finale" && (
          <div className="shrink-0 px-3 pb-1 pt-2 min-[400px]:px-4 sm:px-7 short:no-scrollbar short:flex short:w-[38%] short:items-center short:overflow-y-auto short:py-2 short:pr-2">
            <SceneCaption scene={step.s} caption={caption} />
          </div>
        )}
        <div ref={stageRef} className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4 min-[400px]:px-4 sm:px-7 short:pb-2">
          <AnimatePresence mode="wait">
            <motion.div
              key={sceneKey}
              data-walk-scene={sceneKey}
              initial={reduce ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
              transition={{ duration: 0.3, ease: EASE_OUT }}
              className="mx-auto flex min-h-full w-full max-w-5xl flex-col justify-center py-2"
            >
              {step.s.kind !== "form" && <StageTop stage={stageRef} />}
              {step.s.kind === "form" ? (
                <Replica schema={schema} />
              ) : step.s.kind === "ecosystem" ? (
                <Ecosystem scene={step.s} speed={speed} />
              ) : (
                <Finale scene={step.s} cta={meta.cta.label} onFinish={() => { onFinish(); finish({ completed: true }); }} />
              )}
            </motion.div>
          </AnimatePresence>
          {step.s.kind === "form" && <GuidedPointer stageRef={stageRef} reduce={reduce} speed={speed} />}
        </div>
      </div>

      {/* Phones: where you are gets a line of its own above the buttons, so
          it never squeezes into two or three lines between them. */}
      <footer className="relative z-10 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-2 min-[400px]:px-4 sm:flex-nowrap sm:gap-3 sm:px-7 sm:pb-5 short:pb-2 short:pt-1">
        <Button variant="ghost" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Back" className="h-11 w-11 shrink-0 px-0 sm:w-auto sm:px-4">
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Back</span>
        </Button>
        {/* Every step moves on by itself, and the last closes the walkthrough,
            so Pause is offered on every step, not only while a form fills in. */}
        {!reduce && (
          <Button variant="ghost" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause" : "Play"} className="h-11 w-11 shrink-0 px-0 sm:w-auto sm:px-4">
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span className="hidden sm:inline">{playing ? "Pause" : "Play"}</span>
          </Button>
        )}
        <SpeedControl speed={speed} onChange={setSpeed} reduce={reduce} className="sm:hidden" />
        {!reduce && step.s.kind === "form" && (
          <Button variant="ghost" onClick={() => { setPlaying(true); setReplayNonce((n) => n + 1); }} aria-label="Replay this step" className="hidden h-11 shrink-0 px-4 lg:inline-flex">
            <RotateCcw className="h-4 w-4" /> Replay
          </Button>
        )}
        <p className="order-first w-full text-center text-[0.74rem] font-medium text-paper/55 sm:order-none sm:w-auto sm:flex-1 short:order-none short:w-auto short:flex-1">
          {chapter.label} · {step.chapter + 1} of {definition.chapters.length}
          {closingIn !== null && (
            <span data-walkthrough-closing="" className="font-semibold text-paper/75">
              <span aria-hidden> · </span>
              {playing ? `Closes in ${closingIn}s` : "Paused"}
            </span>
          )}
        </p>
        <Button onClick={() => (atLast ? (onFinish(), finish({ completed: true })) : go(index + 1))} className="ml-auto h-11 shrink-0 px-5 sm:ml-0 short:ml-0">
          {atLast ? "Done" : "Next"}
          {atLast ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
        </Button>
      </footer>

      <p className="sr-only" aria-live="polite" aria-atomic="true">{announce}</p>
    </motion.div>,
    document.body,
  );
}

function SceneCaption({ scene, caption }: { scene: Scene; caption: string }) {
  const compact = scene.kind === "form";
  return (
    <div className="mx-auto w-full max-w-3xl text-center">
      <motion.h2
        {...rise(0.05, 8)}
        className={cn(
          "text-balance font-display font-bold leading-tight tracking-tightest text-paper",
          compact ? "text-[1.15rem] sm:text-[1.4rem] short:text-[1.05rem]" : "text-[1.5rem] sm:text-[2.1rem] short:text-[1.3rem]",
        )}
      >
        <WordReveal text={scene.title} delay={0.1} />
      </motion.h2>
      <motion.p {...rise(0.22, 6)} className={cn("mx-auto max-w-2xl text-pretty leading-relaxed text-paper/70", compact ? "mt-1 text-[0.82rem] sm:text-[0.88rem] short:text-[0.78rem]" : "mt-2 text-[0.9rem] sm:text-[0.98rem] short:text-[0.82rem]")}>
        {scene.text}
      </motion.p>
      {compact && scene.tags && (
        <motion.div {...rise(0.3, 6)} className="mt-2 flex flex-wrap justify-center gap-1.5">
          {scene.tags.map((t) => (
            <span key={t} className="rounded-full border border-line bg-card px-2.5 py-0.5 text-[0.66rem] font-semibold text-paper/65 shadow-soft">{t === "Automatic" ? "Updates automatically" : t}</span>
          ))}
        </motion.div>
      )}
      {compact && (
        <p className="mt-1.5 flex min-h-[1.3rem] items-center justify-center gap-1.5 text-[0.82rem] font-medium text-accent" aria-live="polite">
          {caption}
        </p>
      )}
    </div>
  );
}

/**
 * One dot per chapter. On a phone the dots share the width the header
 * leaves (eight still get 24px each at 320px) and stand 44px tall; from
 * 640px they keep their own sizes, centred.
 */
function ChapterBar({ chapters, current, onPick }: { chapters: Definition["chapters"]; current: number; onPick: (i: number) => void }) {
  return (
    <nav aria-label="Chapters" className="flex min-w-0 flex-1 items-center sm:mx-auto sm:flex-none sm:shrink-0">
      {chapters.map((c, i) => (
        <button
          key={c.id}
          type="button"
          onClick={() => onPick(i)}
          aria-label={`Chapter ${i + 1} of ${chapters.length}: ${c.label}`}
          aria-current={i === current ? "step" : undefined}
          className="flex h-11 min-w-6 max-w-12 flex-1 items-center justify-center px-[3px] focus-visible:outline-none sm:h-8 sm:max-w-none sm:flex-none short:h-11 [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-accent/45"
        >
          <span className={cn("block h-1.5 overflow-hidden rounded-full transition-[width] duration-500 ease-out", i === current ? "w-full bg-accent sm:w-10" : i < current ? "w-3 bg-accent/60 sm:w-5" : "w-3 bg-paper/15 sm:w-5")} />
        </button>
      ))}
    </nav>
  );
}

function SpeedControl({ speed, onChange, reduce, className }: { speed: number; onChange: (n: number) => void; reduce: boolean; className?: string }) {
  if (reduce) return null;
  // 0.5× (the default), 1×, 1.5×, 2×, then round again.
  const next = nextSpeed(speed);
  return (
    <button
      type="button"
      onClick={() => onChange(next)}
      aria-label={`Playback speed ${speed}×. Change.`}
      className={cn("lg-clear inline-flex h-11 shrink-0 items-center gap-1 rounded-full px-3 text-[0.74rem] font-semibold text-paper/70 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 sm:h-9 short:h-11", className)}
    >
      <Clock3 className="h-3.5 w-3.5" aria-hidden />
      {speed}×
    </button>
  );
}

function Finale({ scene, cta, onFinish }: { scene: FinaleScene; cta: string; onFinish: () => void }) {
  return (
    <div className="relative mx-auto flex w-full max-w-2xl flex-col items-center text-center">
      <Confetti fire />
      <motion.span {...rise(0.1, 10)} className="grid h-16 w-16 place-items-center rounded-full bg-accent text-accent-fg shadow-accent short:h-11 short:w-11">
        <GraduationCap className="h-8 w-8 short:h-6 short:w-6" aria-hidden />
      </motion.span>
      <h2 className="mt-5 text-balance font-display text-[1.8rem] font-bold leading-tight tracking-tightest text-paper sm:text-[2.4rem] short:mt-3 short:text-[1.5rem]">
        <WordReveal text={scene.title} delay={0.2} />
      </h2>
      <motion.p {...rise(0.5, 8)} className="mt-2 text-[0.95rem] text-paper/70">{scene.text}</motion.p>
      <ul className="mt-6 w-full space-y-2 text-left">
        {scene.recap.map((r, i) => (
          <motion.li key={r} {...rise(0.6 + i * 0.1, 10)} className="flex items-start gap-2.5 rounded-2xl border border-line bg-card px-4 py-3 text-[0.86rem] text-paper/80 shadow-soft">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden />
            {r}
          </motion.li>
        ))}
      </ul>
      <motion.div {...rise(0.9 + scene.recap.length * 0.1, 10)} className="mt-7">
        <Button size="lg" data-walkthrough-focus onClick={onFinish} className="tour-shine relative overflow-hidden px-7">
          {cta}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </motion.div>
    </div>
  );
}

/* ── the timeline's actions ──────────────────────────────────── */

interface Driver {
  setCaption: (s: string) => void;
  sleep: (ms: number) => Promise<void>;
}

/**
 * Starts a reveal or closing scene at the top of the stage. The stage is one
 * scroll container for the whole walkthrough and the focus camera scrolls it
 * down a form, so without this the reveal would open part-way down its list,
 * past the first connections. Form scenes keep the scroll, so the camera moves
 * on from where the last scene left the form. Mounted per scene (the scene's
 * element is keyed), it runs before paint, so nothing visibly jumps.
 */
function StageTop({ stage }: { stage: RefObject<HTMLDivElement | null> }) {
  useLayoutEffect(() => {
    stage.current?.scrollTo({ top: 0 });
  }, [stage]);
  return null;
}

async function playAction(a: DemoAction, sandbox: ReturnType<typeof useSandbox>, d: Driver) {
  if ("say" in a && a.say) d.setCaption(a.say);
  switch (a.do) {
    case "point":
      sandbox.setActive(a.at);
      await d.sleep(900);
      return;
    case "set":
      sandbox.set({ ...a.patch });
      await d.sleep(250);
      return;
    case "wait":
      await d.sleep(a.ms);
      return;
    case "type": {
      sandbox.setActive(a.at);
      const field = a.field ?? a.at;
      await d.sleep(350);
      for (let i = 1; i <= a.text.length; i++) {
        sandbox.set({ [field]: a.text.slice(0, i) });
        await d.sleep(a.text[i - 1] === " " ? 55 : 34);
      }
      await d.sleep(350);
      return;
    }
    case "pick":
      sandbox.setActive(a.at);
      await d.sleep(450);
      sandbox.set({ [a.field ?? a.at]: a.value });
      await d.sleep(450);
      return;
    case "tap":
      sandbox.setActive(a.at);
      await d.sleep(450);
      if (a.patch) sandbox.set({ ...a.patch });
      await d.sleep(350);
      return;
    case "save":
      sandbox.setActive(a.at);
      await d.sleep(600);
      sandbox.setSaved(true);
      if (a.result) sandbox.set({ ...a.result });
      await d.sleep(400);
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

/* ── shell behaviour ─────────────────────────────────────────── */

/**
 * While the player is open, everything behind it is made inert: the app shell
 * and every other layer portalled to the body — a dialog, and the Daily
 * Capture popup the player may open over. So the keyboard and screen readers
 * stay inside the player, the form underneath keeps its state untouched, and
 * focus returns where it was afterwards.
 */
function useLockApp(rootRef: React.RefObject<HTMLElement>) {
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const mine = rootRef.current;
    const locked: HTMLElement[] = [];
    for (const el of Array.from(document.body.children)) {
      if (!(el instanceof HTMLElement) || (mine && el.contains(mine)) || el.hasAttribute("inert")) continue;
      el.setAttribute("inert", "");
      el.setAttribute("aria-hidden", "true");
      locked.push(el);
    }
    return () => {
      document.body.style.overflow = overflow;
      for (const el of locked) {
        el.removeAttribute("inert");
        el.removeAttribute("aria-hidden");
      }
      if (before && before !== document.body && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [rootRef]);
}

function useKeys({ next, back, togglePlay, close }: { next: () => void; back: () => void; togglePlay: () => void; close: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      // Stop the key reaching a form the player opened over (its own Escape,
      // Tab or shortcuts): the player listens on `document`, which bubbles
      // before the `window` listeners the Modal and the shell use.
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); back(); }
      else if (e.key === " ") { e.preventDefault(); e.stopPropagation(); togglePlay(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [next, back, togglePlay, close]);
}
