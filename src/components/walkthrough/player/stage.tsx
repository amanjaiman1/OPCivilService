"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, Flag, Mic, Moon, Pause, Sparkles, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { CountUp, EASE_OUT, Typewriter } from "@/components/tour/kit";
import type { ChoiceCard, MarkDay, Visual } from "@/lib/walkthroughs/types";
import { demoIcon } from "./icons";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the pictures that explain
   Each lesson's key idea, drawn: a sentence becoming structured fields
   (Goals, Habits, Echo), an ambition becoming a path (Roadmap), time
   becoming progress (Focus Mode), knowledge becoming memory (Revision),
   a score becoming an insight (Mock Analytics), days becoming a rhythm
   (Habits). Every figure in them comes from the lesson, which works it
   out with the real rules; nothing here invents a number.

   Choreography is framer-motion's `motion` (the same the app loads) at
   the lesson's speed. With reduced motion every picture is drawn in its
   finished state at once, and each one says in words what it shows, so
   nothing depends on seeing it move.
   ════════════════════════════════════════════════════════════════ */

interface StageProps<V> {
  v: V;
  reduce: boolean;
  speed: number;
}

/** Appears after `delay` seconds (at the lesson's speed), rising a few pixels. */
function Appear({ delay, reduce, speed, children, className, y = 10, scale }: { delay: number; reduce: boolean; speed: number; children: ReactNode; className?: string; y?: number; scale?: number }) {
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y, ...(scale ? { scale } : {}) }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: delay / speed, duration: 0.55 / speed, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}

/** A soft card on the stage. */
function Tile({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-2xl border border-line bg-card shadow-soft", className)}>{children}</div>;
}

export function Visualization({ visual, reduce, speed }: { visual: Visual; reduce: boolean; speed: number }) {
  const s = speed > 0 ? speed : 1;
  switch (visual.type) {
    case "structure":
      return <Structure v={visual} reduce={reduce} speed={s} />;
    case "resolve":
      return <Resolve v={visual} reduce={reduce} speed={s} />;
    case "choose":
      return <Choose v={visual} reduce={reduce} speed={s} />;
    case "direction":
      return <Direction v={visual} reduce={reduce} speed={s} />;
    case "orbit":
      return <Orbit v={visual} reduce={reduce} speed={s} />;
    case "memory":
      return <Memory v={visual} reduce={reduce} speed={s} />;
    case "insight":
      return <Insight v={visual} reduce={reduce} speed={s} />;
    case "rhythm":
      return <Rhythm v={visual} reduce={reduce} speed={s} />;
    case "night":
      return <Night v={visual} reduce={reduce} speed={s} />;
    case "trend":
      return <Trend v={visual} reduce={reduce} speed={s} />;
    case "web":
      return <Web v={visual} reduce={reduce} speed={s} />;
    case "echo-tell":
      return <EchoTell v={visual} reduce={reduce} speed={s} />;
    case "echo-ask":
      return <EchoAsk v={visual} reduce={reduce} speed={s} />;
    case "echo-review":
      return <EchoReview v={visual} reduce={reduce} speed={s} />;
  }
}

/* ── A. Information becoming structure ───────────────────────── */

type StructureV = Extract<Visual, { type: "structure" }>;

/** The sentence, with the words each slot came from marked, in order. */
function segments(sentence: string, froms: (string | undefined)[]): { text: string; slot: number | null }[] {
  const marks: { start: number; end: number; slot: number }[] = [];
  const lower = sentence.toLowerCase();
  froms.forEach((f, slot) => {
    if (!f) return;
    const i = lower.indexOf(f.toLowerCase());
    if (i >= 0 && !marks.some((m) => i < m.end && i + f.length > m.start)) marks.push({ start: i, end: i + f.length, slot });
  });
  marks.sort((a, b) => a.start - b.start);
  const out: { text: string; slot: number | null }[] = [];
  let at = 0;
  for (const m of marks) {
    if (m.start > at) out.push({ text: sentence.slice(at, m.start), slot: null });
    out.push({ text: sentence.slice(m.start, m.end), slot: m.slot });
    at = m.end;
  }
  if (at < sentence.length) out.push({ text: sentence.slice(at), slot: null });
  return out;
}

function Structure({ v, reduce, speed }: StageProps<StructureV>) {
  const Icon = demoIcon(v.icon);
  const segs = useMemo(() => segments(v.sentence, v.slots.map((s) => s.from)), [v]);
  const [lit, setLit] = useState(reduce ? v.slots.length : -1);
  useEffect(() => {
    if (reduce) return setLit(v.slots.length);
    setLit(-1);
    const timers = v.slots.map((_, i) => window.setTimeout(() => setLit(i), ((0.9 + i * 0.55) * 1000) / speed));
    return () => timers.forEach(window.clearTimeout);
  }, [v, reduce, speed]);
  const last = 0.9 + v.slots.length * 0.55;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-stretch gap-4">
      <Appear delay={0} reduce={reduce} speed={speed}>
        <Tile className="px-4 py-3.5 sm:px-5">
          <p className="mb-1.5 flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-paper/55">
            <Icon className="h-3.5 w-3.5 text-accent" aria-hidden /> In your words
          </p>
          <p className="text-[1.15rem] font-semibold leading-snug tracking-snugg text-paper sm:text-[1.3rem]">
            {segs.map((s, i) => (
              <span key={i} className={cn("rounded-md px-0.5 transition-all duration-500", s.slot !== null && s.slot <= lit && "lm-word-on")}>
                {s.text}
              </span>
            ))}
          </p>
        </Tile>
      </Appear>
      <div aria-hidden className="flex justify-center">
        <motion.span
          className="block h-6 w-px bg-gradient-to-b from-accent/60 to-accent/0"
          initial={reduce ? false : { scaleY: 0, originY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{ delay: 0.5 / speed, duration: 0.4 / speed }}
        />
      </div>
      <ul className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2">
        {v.slots.map((slot, i) => (
          <motion.li
            key={slot.key + slot.value}
            initial={reduce ? false : { opacity: 0, y: -18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: (0.9 + i * 0.55) / speed, type: "spring", stiffness: 260, damping: 22 }}
            className={cn("rounded-2xl border bg-card px-4 py-3 shadow-soft", i <= lit ? "border-accent/35" : "border-line")}
          >
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/55">{slot.key}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[0.95rem] font-semibold text-paper">
              <Check className="h-4 w-4 shrink-0 text-positive" aria-hidden />
              {slot.value}
            </p>
          </motion.li>
        ))}
      </ul>
      {v.result && (
        <Appear delay={last} reduce={reduce} speed={speed}>
          <p className="mx-auto flex max-w-md items-start justify-center gap-2 rounded-full border border-positive/30 bg-positive/10 px-4 py-2 text-center text-[0.84rem] font-medium text-positive">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {v.result}
          </p>
        </Appear>
      )}
    </div>
  );
}

/* ── Many things resolving into one ───────────────────────────── */

type ResolveV = Extract<Visual, { type: "resolve" }>;

const SCATTER = [
  [-150, -70],
  [140, -80],
  [-170, 40],
  [160, 50],
  [-30, -110],
  [40, 100],
];

function Resolve({ v, reduce, speed }: StageProps<ResolveV>) {
  const attention = v.variant === "attention";
  const settle = (0.6 + v.items.length * 0.22 + 0.9) / speed;
  return (
    <div className="relative mx-auto flex min-h-[19rem] w-full max-w-xl flex-col items-center justify-center">
      <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {v.items.map((item, i) => {
          const [x, y] = SCATTER[i % SCATTER.length];
          const sx = x * 0.8;
          const sy = y * 0.9;
          return (
            <motion.span
              key={item}
              className={cn(
                "absolute whitespace-nowrap rounded-full border px-3 py-1.5 text-[0.76rem] font-semibold shadow-soft",
                attention ? "border-line bg-card text-paper/60" : "border-line bg-card text-paper/75",
              )}
              initial={reduce ? { opacity: 0 } : { opacity: 0, x: sx * 1.15, y: sy * 1.15, scale: 0.9 }}
              animate={
                reduce
                  ? { opacity: 0 }
                  : attention
                    ? { opacity: [0, 1, 1, 0], x: [sx * 1.15, sx, sx, sx * 1.9], y: [sy * 1.15, sy, sy, sy * 1.9], scale: [0.9, 1, 1, 0.8], filter: ["blur(0px)", "blur(0px)", "blur(0px)", "blur(4px)"] }
                    : { opacity: [0, 1, 1, 0], x: [sx * 1.15, sx, sx, 0], y: [sy * 1.15, sy, sy, 0], scale: [0.9, 1, 1, 0.5] }
              }
              transition={{ delay: (0.2 + i * 0.22) / speed, duration: 2.2 / speed, times: [0, 0.2, 0.6, 1], ease: "easeInOut" }}
            >
              {item}
            </motion.span>
          );
        })}
      </div>
      <motion.div
        className="relative z-10 max-w-sm"
        initial={reduce ? false : { opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: reduce ? 0 : settle, duration: 0.6 / speed, ease: EASE_OUT }}
      >
        <div className={cn("relative rounded-3xl border border-accent/35 bg-card px-5 py-4 text-center shadow-lift", attention && "rounded-full px-7 py-5")}>
          {attention && <span aria-hidden className="absolute inset-[-10px] rounded-full border-2 border-accent/25" />}
          <p className={cn("font-semibold text-paper", attention ? "text-[1.05rem]" : "text-[1rem] leading-snug")}>{v.center}</p>
        </div>
      </motion.div>
      <Appear delay={reduce ? 0 : settle + 0.3} reduce={reduce} speed={speed} className="relative z-10 mt-4">
        <p className="text-center text-[0.86rem] font-medium text-paper/70">{v.caption}</p>
      </Appear>
      <p className="sr-only">
        {v.items.join(", ")}: {v.caption} {v.center}
      </p>
    </div>
  );
}

/* ── Choices side by side ─────────────────────────────────────── */

type ChooseV = Extract<Visual, { type: "choose" }>;

function Choose({ v, reduce, speed }: StageProps<ChooseV>) {
  const [picked, setPicked] = useState(reduce ? v.chosen : -1);
  useEffect(() => {
    if (reduce) return setPicked(v.chosen);
    setPicked(-1);
    const t = window.setTimeout(() => setPicked(v.chosen), ((0.5 + v.cards.length * 0.15 + 0.8) * 1000) / speed);
    return () => window.clearTimeout(t);
  }, [v, reduce, speed]);
  return (
    <ul className={cn("mx-auto grid w-full max-w-2xl gap-3", v.cards.length > 2 ? "grid-cols-1 min-[440px]:grid-cols-2" : "grid-cols-1 sm:grid-cols-2")}>
      {v.cards.map((c, i) => (
        <motion.li key={c.title} initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: picked >= 0 && picked !== i ? 0.62 : 1, y: 0 }} transition={{ delay: picked >= 0 ? 0 : (0.3 + i * 0.15) / speed, duration: 0.45 / speed }}>
          <ChoiceTile card={c} chosen={picked === i} />
        </motion.li>
      ))}
    </ul>
  );
}

function ChoiceTile({ card, chosen }: { card: ChoiceCard; chosen: boolean }) {
  const Icon = demoIcon(card.icon);
  return (
    <div className={cn("relative h-full rounded-2xl border bg-card p-4 shadow-soft transition-all duration-500", chosen ? "border-accent/60 lumen-spot" : "border-line")}>
      <div className="flex items-start gap-3">
        <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", chosen ? "bg-accent text-accent-fg" : "bg-accent/10 text-accent")}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[0.95rem] font-semibold text-paper">
            {card.title}
            {card.tech && <span className="ml-1.5 text-[0.72rem] font-medium text-paper/55">{card.tech}</span>}
          </p>
          <p className="mt-0.5 text-[0.8rem] leading-relaxed text-paper/70">{card.line}</p>
          {card.meta && <p className="mt-1.5 text-[0.74rem] font-semibold text-accent">{card.meta}</p>}
        </div>
      </div>
      {chosen && (
        <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-accent text-accent-fg" aria-label="Chosen">
          <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
        </span>
      )}
    </div>
  );
}

/* ── B. Ambition becoming direction ──────────────────────────── */

type DirectionV = Extract<Visual, { type: "direction" }>;

function Direction({ v, reduce, speed }: StageProps<DirectionV>) {
  // Read from the bottom up: today, the work, the milestones, then the ambition at the top.
  const steps = [...v.steps].reverse();
  const n = steps.length;
  return (
    <div className="mx-auto w-full max-w-lg">
      <Appear delay={0} reduce={reduce} speed={speed}>
        <p className="mb-3 text-center text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-paper/55">{v.horizon}</p>
      </Appear>
      <div className="relative pl-10">
        <span aria-hidden className="absolute bottom-6 left-[1.05rem] top-4 w-1 rounded-full bg-paper/[0.08]" />
        <motion.span
          aria-hidden
          className="absolute bottom-6 left-[1.05rem] top-4 w-1 origin-bottom rounded-full bg-gradient-to-t from-accent to-accent/40"
          initial={reduce ? false : { scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{ delay: 0.3 / speed, duration: (0.5 + n * 0.45) / speed, ease: [0.65, 0, 0.35, 1] }}
        />
        <ol className="space-y-3">
          {steps.map((s, i) => {
            const order = n - 1 - i; // light from the bottom
            const top = s.kind === "objective";
            return (
              <motion.li
                key={`${s.label}-${i}`}
                className="relative"
                initial={reduce ? false : { opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: (0.4 + order * 0.45) / speed, duration: 0.5 / speed, ease: EASE_OUT }}
              >
                <span
                  aria-hidden
                  className={cn(
                    "absolute -left-[2.05rem] top-1/2 grid -translate-y-1/2 place-items-center rounded-full border-2",
                    top ? "h-7 w-7 border-accent bg-accent text-accent-fg" : s.kind === "milestone" ? "h-6 w-6 border-accent bg-card text-accent" : s.done ? "h-5 w-5 border-accent bg-accent text-accent-fg" : "h-5 w-5 border-accent/60 bg-card",
                  )}
                  style={{ marginLeft: top ? -4 : s.kind === "milestone" ? -2 : 0 }}
                >
                  {top ? <Flag className="h-3.5 w-3.5" aria-hidden /> : s.done ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> : null}
                </span>
                <div className={cn("rounded-2xl border bg-card px-4 py-2.5 shadow-soft", top ? "border-accent/40" : "border-line")}>
                  <p className="text-[0.66rem] font-semibold uppercase tracking-[0.08em] text-paper/55">{top ? "Your aim" : s.kind === "milestone" ? "Milestone" : s.done ? "Done" : "Activity"}</p>
                  <p className={cn("text-[0.9rem] font-semibold", top ? "text-paper" : "text-paper/85")}>{s.label}</p>
                </div>
              </motion.li>
            );
          })}
        </ol>
        <Appear delay={0.2} reduce={reduce} speed={speed}>
          <p className="mt-3 -ml-6 text-[0.74rem] font-semibold text-paper/55">Today</p>
        </Appear>
      </div>
    </div>
  );
}

/* ── C. Time becoming progress ───────────────────────────────── */

type OrbitV = Extract<Visual, { type: "orbit" }>;

const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function Orbit({ v, reduce, speed }: StageProps<OrbitV>) {
  const total = (v.phase === "break" ? (v.breakMinutes ?? 5) : v.minutes) * 60_000;
  const credit = v.credit;
  // A short, accelerated run of the clock: focusing, a pause that counts nothing, focusing again.
  const [left, setLeft] = useState(credit ? 0 : total);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (credit) return setLeft(0);
    if (reduce) {
      setLeft(Math.round(total * 0.62));
      setPaused(false);
      return;
    }
    setLeft(total);
    setPaused(false);
    let raf = 0;
    let last = performance.now();
    let elapsed = 0;
    const rate = (total * 0.55) / (4200 / speed); // most of the interval in about four seconds
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      elapsed += dt;
      const inPause = v.phase === "focus" && elapsed > 1500 / speed && elapsed < 2700 / speed;
      setPaused(inPause);
      if (!inPause) setLeft((l) => Math.max(total * 0.08, l - dt * rate));
      if (elapsed < 5200 / speed) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [v, total, reduce, speed, credit]);
  const progress = 1 - left / total;
  const R = 84;
  const C = 2 * Math.PI * R;
  const word = credit ? "Session complete" : v.phase === "break" ? (paused ? "Break paused" : "Break") : paused ? "Paused" : "Focusing";
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-center sm:gap-6">
      <div className="relative h-56 w-56 shrink-0" role="img" aria-label={`${word}, ${credit ? `${v.minutes} minutes focused` : `${mmss(left)} left`}`}>
        <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" aria-hidden>
          <circle cx="100" cy="100" r={R} fill="none" stroke="rgb(var(--paper) / 0.08)" strokeWidth="12" />
          <circle
            cx="100"
            cy="100"
            r={R}
            fill="none"
            stroke={v.phase === "break" ? "rgb(var(--accent) / 0.45)" : "rgb(var(--accent))"}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - (credit ? 1 : progress))}
            style={{ transition: reduce ? "none" : "stroke-dashoffset 0.2s linear", opacity: paused ? 0.45 : 1 }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className={cn("text-[0.72rem] font-semibold uppercase tracking-[0.1em]", paused ? "text-paper/55" : "text-accent")}>
            {paused && <Pause className="mr-1 inline h-3 w-3" aria-hidden />}
            {word}
          </span>
          <span className="tabular mt-1 font-display text-[2.6rem] font-bold leading-none tracking-tightest text-paper">{credit ? `${v.minutes}` : mmss(left)}</span>
          <span className="mt-1 max-w-[9rem] text-[0.74rem] text-paper/60">{credit ? "minutes focused" : v.phase === "break" ? "left of your break" : v.subject}</span>
        </div>
      </div>
      <div className="w-full max-w-xs space-y-2.5">
        {!credit && v.phase === "focus" && (
          <Appear delay={0.4} reduce={reduce} speed={speed}>
            <Tile className="px-4 py-3">
              <p className="text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-paper/55">Quick focus · Pomodoro</p>
              <p className="mt-0.5 text-[0.86rem] text-paper/80">{v.minutes} min of focus, then a short break.</p>
              <p className="mt-2 text-[0.78rem] font-medium text-paper/65">{paused ? "Paused: this time isn't counted." : "Paused time never counts."}</p>
            </Tile>
          </Appear>
        )}
        {!credit && v.phase === "break" && (
          <Appear delay={0.3} reduce={reduce} speed={speed}>
            <Tile className="px-4 py-3">
              <p className="text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-paper/55">Break · {v.breakMinutes} min</p>
              <p className="mt-0.5 text-[0.86rem] text-paper/80">It starts by itself. Break time is never added as study.</p>
              <p className="mt-2 text-[0.78rem] font-semibold text-accent">Then: Start next round, when you&apos;re ready.</p>
            </Tile>
          </Appear>
        )}
        {credit && (
          <Appear delay={0.4} reduce={reduce} speed={speed}>
            <Tile className="px-4 py-3.5">
              <p className="text-[0.84rem] font-semibold text-paper">Add this study time to your Daily Journal?</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.8rem]">
                <span className="rounded-lg bg-paper/[0.05] px-2 py-1 text-paper/60">{credit.before}</span>
                <ArrowRight className="h-3.5 w-3.5 text-paper/45" aria-hidden />
                <span className="rounded-lg bg-positive/10 px-2 py-1 font-semibold text-positive">{credit.after}</span>
              </div>
              <div className="mt-3 flex flex-col gap-1.5">
                <span className="inline-flex min-h-10 items-center justify-center rounded-full bg-accent px-4 text-[0.82rem] font-semibold text-accent-fg">{credit.added}</span>
                <span className="inline-flex min-h-10 items-center justify-center rounded-full border border-line px-4 text-[0.8rem] font-semibold text-paper/75">Keep in Focus history only</span>
              </div>
            </Tile>
          </Appear>
        )}
      </div>
    </div>
  );
}

/* ── D. Knowledge becoming memory ────────────────────────────── */

type MemoryV = Extract<Visual, { type: "memory" }>;

function Memory({ v, reduce, speed }: StageProps<MemoryV>) {
  const W = 600;
  const pad = 40;
  const max = Math.log(v.ladder[v.ladder.length - 1] + 1);
  const x = (days: number) => pad + ((W - pad * 2) * Math.log(days + 1)) / max;
  const hop = (a: number, b: number, h: number) => `M${x(a)} 110 C ${x(a)} ${110 - h}, ${x(b)} ${110 - h}, ${x(b)} 110`;
  const t = (d: number) => ({ delay: d / speed, duration: 0.8 / speed, ease: [0.65, 0, 0.35, 1] as const });
  return (
    <div className="mx-auto w-full max-w-2xl">
      <Tile className="px-3 pb-4 pt-3 sm:px-5">
        <p className="px-1 text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-paper/55">{v.topic}</p>
        <svg viewBox={`0 0 ${W} 150`} className="mt-1 h-auto w-full" role="img" aria-label={`${v.topic}: now every ${v.at} days. Recalled: ${v.recalled.label}. Forgot: ${v.forgot.label}.`}>
          <line x1={pad - 10} y1="110" x2={W - pad + 10} y2="110" stroke="rgb(var(--paper) / 0.15)" strokeWidth="2" strokeLinecap="round" />
          {v.ladder.map((d) => (
            <g key={d}>
              <line x1={x(d)} y1="104" x2={x(d)} y2="116" stroke="rgb(var(--paper) / 0.3)" strokeWidth="2" strokeLinecap="round" />
              <text x={x(d)} y="136" textAnchor="middle" fontSize="13" fontWeight={600} fill="rgb(var(--paper) / 0.6)">
                {d}d
              </text>
            </g>
          ))}
          <motion.path d={hop(v.at, v.recalled.days, 70)} fill="none" stroke="rgb(var(--accent))" strokeWidth="3.5" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={t(0.6)} />
          <motion.path d={hop(v.forgot.days, v.at, 38)} fill="none" stroke="rgb(var(--paper) / 0.45)" strokeWidth="2.5" strokeDasharray="6 6" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={t(1.7)} />
          <circle cx={x(v.at)} cy="110" r="9" fill="rgb(var(--card))" stroke="rgb(var(--accent))" strokeWidth="3" />
          <motion.circle cx={x(v.recalled.days)} cy="110" r="9" fill="rgb(var(--accent))" initial={reduce ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1.3 / speed, type: "spring", stiffness: 380, damping: 18 }} />
          <motion.circle cx={x(v.forgot.days)} cy="110" r="7" fill="rgb(var(--paper) / 0.5)" initial={reduce ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 2.4 / speed, type: "spring", stiffness: 380, damping: 18 }} />
        </svg>
        <div className="mt-1 grid gap-2 sm:grid-cols-2">
          <Appear delay={1.3} reduce={reduce} speed={speed}>
            <p className="flex items-center gap-2 rounded-xl bg-accent/10 px-3 py-2 text-[0.82rem] font-semibold text-paper">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" aria-hidden /> Recalled · {v.recalled.label}
            </p>
          </Appear>
          <Appear delay={2.4} reduce={reduce} speed={speed}>
            <p className="flex items-center gap-2 rounded-xl bg-paper/[0.05] px-3 py-2 text-[0.82rem] font-semibold text-paper/80">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-paper/50" aria-hidden /> Forgot · {v.forgot.label}
            </p>
          </Appear>
        </div>
        {v.note && <p className="mt-2 px-1 text-[0.76rem] text-paper/60">{v.note}</p>}
      </Tile>
    </div>
  );
}

/* ── E. Mistakes becoming understanding ──────────────────────── */

type InsightV = Extract<Visual, { type: "insight" }>;

function Insight({ v, reduce, speed }: StageProps<InsightV>) {
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, ""));
  const scorePct = v.max ? Math.max(0, (v.score / v.max) * 100) : 0;
  const lostPct = v.max ? (v.minus / v.max) * 100 : 0;
  return (
    <div className="mx-auto w-full max-w-xl space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Attempted", value: v.attempted, sub: "of 100" },
          { label: "Right", value: v.correct, sub: `+${fmt(v.plus)} marks` },
          { label: "Wrong", value: v.wrong, sub: `−${fmt(v.minus)} marks` },
        ].map((s, i) => (
          <Appear key={s.label} delay={0.1 + i * 0.15} reduce={reduce} speed={speed}>
            <Tile className="px-3 py-3 text-center">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/55">{s.label}</p>
              <p className="tabular mt-0.5 font-display text-[1.6rem] font-bold leading-none tracking-tightest text-paper">
                <CountUp to={s.value} delay={(0.2 + i * 0.15) / speed} duration={0.9 / speed} />
              </p>
              <p className={cn("mt-1 text-[0.72rem] font-semibold", i === 2 ? "text-warning" : i === 1 ? "text-positive" : "text-paper/55")}>{s.sub}</p>
            </Tile>
          </Appear>
        ))}
      </div>
      <Appear delay={0.8} reduce={reduce} speed={speed}>
        <Tile className="px-4 py-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[0.8rem] font-semibold text-paper/70">Your score</p>
            <p className="tabular font-display text-[1.35rem] font-bold tracking-tightest text-paper">
              {fmt(v.score)}
              <span className="text-[0.85rem] font-semibold text-paper/55"> / {v.max}</span>
            </p>
          </div>
          <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-paper/[0.08]" aria-hidden>
            <motion.span className="absolute inset-y-0 left-0 rounded-full bg-accent" initial={reduce ? false : { width: 0 }} animate={{ width: `${scorePct}%` }} transition={{ delay: 1 / speed, duration: 0.9 / speed, ease: EASE_OUT }} />
            <motion.span
              className="absolute inset-y-0 rounded-r-full bg-warning/50"
              style={{ left: `${scorePct}%` }}
              initial={reduce ? false : { width: 0 }}
              animate={{ width: `${lostPct}%` }}
              transition={{ delay: 1.8 / speed, duration: 0.6 / speed, ease: EASE_OUT }}
            />
          </div>
          <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-[0.72rem] text-paper/60">
            <span>{v.accuracy}% of your attempts were right</span>
            <span className="text-warning">{fmt(v.minus)} marks lost to wrong answers</span>
          </div>
        </Tile>
      </Appear>
      <Appear delay={2.3} reduce={reduce} speed={speed}>
        <p className="flex items-start gap-2 rounded-2xl border border-accent/30 bg-accent/[0.07] px-4 py-3 text-[0.86rem] font-medium text-paper">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden /> {v.lesson}
        </p>
      </Appear>
    </div>
  );
}

/* ── F. Days becoming discipline ─────────────────────────────── */

type RhythmV = Extract<Visual, { type: "rhythm" }>;

const MARK_WORD: Record<MarkDay["mark"], string> = { kept: "Kept", partly: "Partly", missed: "Not kept", rest: "Rest day", paused: "Paused", today: "Today", future: "Not recorded" };

function DayMark({ mark }: { mark: MarkDay["mark"] }) {
  return (
    <span
      className={cn(
        "relative grid aspect-square w-full place-items-center rounded-xl border-2",
        mark === "kept" && "border-accent bg-accent text-accent-fg",
        mark === "partly" && "border-accent/60 bg-accent/30",
        mark === "missed" && "border-paper/30 bg-transparent",
        mark === "rest" && "border-paper/15 bg-paper/[0.03]",
        mark === "paused" && "border-paper/15 bg-paper/[0.03]",
        mark === "today" && "border-accent border-dashed bg-transparent",
        mark === "future" && "border-paper/10 bg-transparent",
      )}
    >
      {mark === "kept" && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
      {mark === "rest" && <span className="h-0.5 w-3 rounded-full bg-paper/45" aria-hidden />}
      {mark === "paused" && <Pause className="h-3.5 w-3.5 text-paper/50" aria-hidden />}
      {mark === "missed" && <span className="h-1.5 w-1.5 rounded-full bg-paper/35" aria-hidden />}
    </span>
  );
}

function Rhythm({ v, reduce, speed }: StageProps<RhythmV>) {
  const kinds = Array.from(new Set(v.days.map((d) => d.mark)));
  const rows = v.days.length > 7 ? [v.days.slice(0, 7), v.days.slice(7, 14)] : [v.days];
  return (
    <div className="mx-auto w-full max-w-md">
      <Tile className="px-4 py-4">
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-paper/55">{v.habit}</p>
        <div className="mt-3 space-y-2" role="img" aria-label={v.days.map((d) => `${d.label}: ${MARK_WORD[d.mark]}`).join(", ")}>
          {rows.map((row, r) => (
            <div key={r} className="grid grid-cols-7 gap-1.5">
              {row.map((d, i) => (
                <motion.div key={`${r}-${i}`} className="flex flex-col items-center gap-1" initial={reduce ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: (0.15 + (r * 7 + i) * 0.08) / speed, type: "spring", stiffness: 380, damping: 20 }}>
                  <DayMark mark={d.mark} />
                  {r === rows.length - 1 && <span className="text-[0.62rem] font-semibold text-paper/55">{d.label.slice(0, 2)}</span>}
                </motion.div>
              ))}
            </div>
          ))}
        </div>
        <Appear delay={0.2 + v.days.length * 0.08} reduce={reduce} speed={speed}>
          <p className="mt-3 text-[0.86rem] font-semibold text-paper">{v.streak}</p>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5">
            {kinds.map((k) => (
              <li key={k} className="flex items-center gap-1.5 text-[0.72rem] text-paper/65">
                <span className="w-4">
                  <DayMark mark={k} />
                </span>
                {MARK_WORD[k]}
              </li>
            ))}
          </ul>
        </Appear>
      </Tile>
    </div>
  );
}

/* ── A night, from bedtime to waking ─────────────────────────── */

type NightV = Extract<Visual, { type: "night" }>;

function Night({ v, reduce, speed }: StageProps<NightV>) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Tile className="px-4 pb-4 pt-3 sm:px-6">
        <svg viewBox="0 0 400 170" className="h-auto w-full" role="img" aria-label={`Went to bed ${v.bedtime}, woke up ${v.wake}: ${v.inBed}${v.asleep ? `, ${v.asleep}` : ""}.`}>
          <defs>
            <linearGradient id="lumen-night" x1="0" x2="1">
              <stop offset="0" stopColor="rgb(var(--accent) / 0.25)" />
              <stop offset="1" stopColor="rgb(var(--accent))" />
            </linearGradient>
          </defs>
          <line x1="20" y1="140" x2="380" y2="140" stroke="rgb(var(--paper) / 0.15)" strokeWidth="2" />
          <motion.path d="M60 140 C 110 20, 290 20, 340 140" fill="none" stroke="url(#lumen-night)" strokeWidth="5" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.4 / speed, duration: 1.8 / speed, ease: [0.65, 0, 0.35, 1] }} />
          {[110, 150, 200, 250].map((sx, i) => (
            <motion.circle key={sx} cx={sx} cy={[40, 28, 22, 30][i]} r="2.5" fill="rgb(var(--paper) / 0.45)" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: [0, 1, 0.5] }} transition={{ delay: (0.3 + i * 0.25) / speed, duration: 1.4 / speed }} />
          ))}
        </svg>
        <div className="-mt-10 flex items-end justify-between px-2 sm:px-6">
          <div className="text-left">
            <Moon className="h-5 w-5 text-accent" aria-hidden />
            <p className="mt-1 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/55">Went to bed</p>
            <p className="font-display text-[1.25rem] font-bold tracking-tightest text-paper">{v.bedtime}</p>
          </div>
          <div className="text-right">
            <Sun className="ml-auto h-5 w-5 text-accent" aria-hidden />
            <p className="mt-1 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/55">Woke up</p>
            <p className="font-display text-[1.25rem] font-bold tracking-tightest text-paper">{v.wake}</p>
          </div>
        </div>
        <Appear delay={2.1} reduce={reduce} speed={speed} className="mt-3 flex flex-wrap justify-center gap-2">
          <span className="rounded-full bg-accent/10 px-3.5 py-1.5 text-[0.84rem] font-semibold text-paper">{v.inBed}</span>
          {v.asleep && <span className="rounded-full border border-line px-3.5 py-1.5 text-[0.84rem] font-semibold text-paper/75">Corrected: {v.asleep}</span>}
        </Appear>
      </Tile>
    </div>
  );
}

/* ── A week of readings, gaps kept ───────────────────────────── */

type TrendV = Extract<Visual, { type: "trend" }>;

function Trend({ v, reduce, speed }: StageProps<TrendV>) {
  const max = Math.max(1, ...v.values.map((x) => x ?? 0));
  return (
    <div className="mx-auto w-full max-w-md">
      <Tile className="px-4 py-4">
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-paper/55">
          {v.label} · last 7 days
        </p>
        <div className="mt-3 grid h-36 grid-cols-7 items-end gap-2" role="img" aria-label={v.values.map((x, i) => `${v.days[i]}: ${x === null ? "not recorded" : `${x} ${v.unit}`}`).join(", ")}>
          {v.values.map((x, i) => (
            <div key={i} className="flex h-full flex-col items-center justify-end gap-1">
              {x === null ? (
                <motion.span className="grid w-full flex-1 place-items-center rounded-lg border-2 border-dashed border-paper/20 text-center text-[0.56rem] font-semibold leading-tight text-paper/50" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: (0.2 + i * 0.1) / speed }}>
                  Not recorded
                </motion.span>
              ) : (
                <motion.span className={cn("w-full rounded-lg", i === v.values.length - 1 ? "bg-accent" : "bg-accent/45")} style={{ height: `${(x / max) * 100}%`, originY: 1 }} initial={reduce ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: (0.2 + i * 0.1) / speed, duration: 0.5 / speed, ease: EASE_OUT }} />
              )}
              <span className="text-[0.62rem] font-semibold text-paper/55">{v.days[i]?.slice(0, 2)}</span>
            </div>
          ))}
        </div>
        <Appear delay={1.2} reduce={reduce} speed={speed}>
          <p className="mt-3 text-[0.82rem] font-semibold text-paper">Average: {v.average}</p>
          <p className="mt-0.5 text-[0.76rem] text-paper/60">The blank day isn&apos;t counted as zero, so the average stays honest.</p>
        </Appear>
      </Tile>
    </div>
  );
}

/* ── Topics linked into a web ────────────────────────────────── */

type WebV = Extract<Visual, { type: "web" }>;

function Web({ v, reduce, speed }: StageProps<WebV>) {
  const n = v.links.length;
  const pos = v.links.map((_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(3, n) + (n === 2 ? Math.PI / 3 : 0);
    return [200 + Math.cos(a) * 140, 105 + Math.sin(a) * 78] as const;
  });
  return (
    <div className="mx-auto w-full max-w-xl">
      <Tile className="relative px-2 py-3">
        <svg viewBox="0 0 400 210" className="h-auto w-full" role="img" aria-label={`${v.center}, linked to ${v.links.map((l) => `${l.label} (${l.subject})`).join(", ")}.`}>
          {pos.map(([x, y], i) => (
            <motion.line key={i} x1="200" y1="105" x2={x} y2={y} stroke={v.links[i].fresh ? "rgb(var(--accent))" : "rgb(var(--accent) / 0.35)"} strokeWidth={v.links[i].fresh ? 3.5 : 2} strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: (0.4 + i * 0.4 + (v.links[i].fresh ? 0.6 : 0)) / speed, duration: 0.6 / speed }} />
          ))}
          <circle cx="200" cy="105" r="30" fill="rgb(var(--accent))" />
          {pos.map(([x, y], i) => (
            <motion.circle key={i} cx={x} cy={y} r={v.links[i].fresh ? 16 : 12} fill={v.links[i].fresh ? "rgb(var(--accent))" : "rgb(var(--card))"} stroke="rgb(var(--accent))" strokeWidth="3" initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: (0.7 + i * 0.4 + (v.links[i].fresh ? 0.6 : 0)) / speed, type: "spring", stiffness: 380, damping: 18 }} />
          ))}
        </svg>
        <p className="absolute left-1/2 top-[50%] w-24 -translate-x-1/2 -translate-y-1/2 text-center text-[0.62rem] font-bold leading-tight text-accent-fg">{v.center}</p>
        <ul className="mt-1 flex flex-wrap justify-center gap-1.5 px-2">
          {v.links.map((l) => (
            <li key={l.label} className={cn("rounded-full px-3 py-1 text-[0.74rem] font-semibold", l.fresh ? "bg-accent text-accent-fg" : "bg-paper/[0.06] text-paper/75")}>
              {l.label} <span className={cn("font-normal", l.fresh ? "opacity-85" : "text-paper/55")}>· {l.subject}</span>
            </li>
          ))}
        </ul>
      </Tile>
    </div>
  );
}

/* ── Echo ─────────────────────────────────────────────────────── */

type EchoTellV = Extract<Visual, { type: "echo-tell" }>;

function EchoTell({ v, reduce, speed }: StageProps<EchoTellV>) {
  return (
    <div className="mx-auto w-full max-w-xl space-y-3">
      <Tile className="px-4 py-4 sm:px-5">
        <p className="text-[0.95rem] font-semibold text-paper">Tell Echo, or ask it</p>
        <div className="mt-2 min-h-[4.5rem] rounded-2xl border border-accent/35 bg-paper/[0.02] px-3.5 py-3 text-[0.98rem] leading-relaxed text-paper">
          {reduce ? v.sentence : <Typewriter text={v.sentence} delay={0.5 / speed} speed={38 / speed} />}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[0.74rem] text-paper/60">Type in English, Hindi or Hinglish · Enter to review</p>
          <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-[0.8rem] font-semibold text-accent-fg">
            Review <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </span>
        </div>
      </Tile>
      {v.voice && (
        <Appear delay={0.2} reduce={reduce} speed={speed}>
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-soft">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
              <Mic className="h-5 w-5" aria-hidden />
            </span>
            <div className="flex h-8 flex-1 items-center gap-1" aria-hidden>
              {Array.from({ length: 24 }, (_, i) => (
                <motion.span
                  key={i}
                  className="w-1 rounded-full bg-accent/60"
                  initial={reduce ? false : { height: 4 }}
                  animate={reduce ? { height: 10 + ((i * 7) % 14) } : { height: [4, 8 + ((i * 7) % 20), 6, 10 + ((i * 5) % 16), 4] }}
                  transition={{ delay: (0.5 + i * 0.03) / speed, duration: 2.4 / speed, ease: "easeInOut" }}
                />
              ))}
            </div>
            <p className="shrink-0 text-[0.74rem] font-semibold text-paper/65">Or speak, in English</p>
          </div>
        </Appear>
      )}
      <p className="text-center text-[0.76rem] text-paper/60">Your words stay on this device until you confirm a change.</p>
    </div>
  );
}

type EchoAskV = Extract<Visual, { type: "echo-ask" }>;

function EchoAsk({ v, reduce, speed }: StageProps<EchoAskV>) {
  const [picked, setPicked] = useState(reduce ? v.chosen : -1);
  useEffect(() => {
    if (reduce) return setPicked(v.chosen);
    setPicked(-1);
    const t = window.setTimeout(() => setPicked(v.chosen), 2400 / speed);
    return () => window.clearTimeout(t);
  }, [v, reduce, speed]);
  return (
    <div className="mx-auto w-full max-w-xl">
      <Tile className="px-4 py-4 sm:px-5">
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-accent">1 thing to check before saving</p>
        <Appear delay={0.2} reduce={reduce} speed={speed}>
          <p className="mt-1 text-[1.15rem] font-semibold leading-snug tracking-snugg text-paper">{v.question}</p>
          <p className="mt-1 text-[0.82rem] text-paper/65">You said “{v.said}”.</p>
        </Appear>
        <div className="mt-3 space-y-2">
          {v.options.map((o, i) => (
            <Appear key={o} delay={0.7 + i * 0.25} reduce={reduce} speed={speed}>
              <div className={cn("flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[0.86rem] font-medium transition-all duration-500", picked === i ? "lumen-spot border-accent/60 bg-accent/10 text-paper" : picked >= 0 ? "border-line text-paper/55" : "border-line text-paper/85")}>
                <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border-2", picked === i ? "border-accent bg-accent text-accent-fg" : "border-paper/30")}>
                  {picked === i && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}
                </span>
                {o}
              </div>
            </Appear>
          ))}
        </div>
        <p className="mt-3 text-[0.76rem] text-paper/60">The choices come from your own records. Echo never guesses one for you.</p>
      </Tile>
    </div>
  );
}

type EchoReviewV = Extract<Visual, { type: "echo-review" }>;

function EchoReview({ v, reduce, speed }: StageProps<EchoReviewV>) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Tile className="px-4 py-4 sm:px-5">
        <p className="text-[1.05rem] font-semibold text-paper">Here&apos;s what I&apos;ll update</p>
        <p className="text-[0.78rem] text-paper/60">
          {v.changes.length} changes · Daily Journal
        </p>
        <ul className="mt-3 space-y-2">
          {v.changes.map((c, i) => (
            <Appear key={c.field} delay={0.3 + i * 0.3} reduce={reduce} speed={speed}>
              <li className="rounded-xl border border-line bg-paper/[0.02] px-3.5 py-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border border-accent bg-accent text-accent-fg" aria-label="Selected">
                    <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[0.9rem] font-semibold text-paper">{c.field}</p>
                      <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[0.64rem] font-semibold text-paper/80">{c.badge}</span>
                    </div>
                    <p className="text-[0.76rem] text-paper/60">{c.record}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[0.8rem]">
                      {c.before && (
                        <>
                          <span className="rounded-lg bg-paper/[0.05] px-2 py-1 text-paper/60">{c.before}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-paper/45" aria-hidden />
                        </>
                      )}
                      <span className="rounded-lg bg-positive/10 px-2 py-1 font-semibold text-positive">{c.after}</span>
                    </div>
                  </div>
                </div>
              </li>
            </Appear>
          ))}
        </ul>
        <Appear delay={0.4 + v.changes.length * 0.3} reduce={reduce} speed={speed}>
          <div className="mt-3 flex flex-col items-stretch gap-1.5 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[0.76rem] font-medium text-paper/65">Nothing is saved until you confirm.</p>
            <span className="inline-flex min-h-10 items-center justify-center rounded-full bg-accent px-4 text-[0.82rem] font-semibold text-accent-fg">{v.footer}</span>
          </div>
        </Appear>
      </Tile>
    </div>
  );
}
