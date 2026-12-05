"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Check, Clock, Pause, Play, Target, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { advance, allowedActions, beginBreak, continueFocus, finish, measure, pause, resume, skipBreak, startSession } from "@/lib/focus/engine";
import type { FocusMode, FocusPlan, FocusSession } from "@/lib/focus/types";
import type { WalkthroughMeta } from "@/lib/walkthroughs/registry";
import type { LessonIntro } from "@/lib/walkthroughs/lumen";
import type { Connection, PracticeResult } from "@/lib/walkthroughs/types";
import { FOCUS_MODE_CARDS, lengthText } from "@/lib/walkthroughs/lessons/intelligence";
import { PracticeDone, PracticeLayout } from "./practice";
import { useLessonKeys } from "./shell";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — Let me try, Focus Mode
   A short practice session on Focus Mode's own engine (lib/focus/engine,
   the same one that measures real sessions), driven by a practice clock
   where every second counts as two minutes, and labelled so. Start,
   pause, resume, take the break, finish: each is the engine's own rule.
   Nothing here touches Focus Mode itself: no session starts, nothing is
   kept on the device, the journal is never written. The journal choice
   at the end shows what adding the minutes would do, and only that.
   ════════════════════════════════════════════════════════════════ */

/** Practice clock: one real second is two minutes of practice time. */
const RATE = 120;
/** A fixed moment the practice clock starts from: the session never reads the real clock. */
const T0 = Date.UTC(2026, 0, 5, 9, 0, 0);

const SUBJECTS = [
  { value: "demo-ancient", label: "Ancient Indian History" },
  { value: "demo-polity", label: "Polity & Governance" },
  { value: "demo-economy", label: "Economy" },
  { value: "demo-geography", label: "Geography" },
];

/** The practice's plans: the setup's own preset lengths, short enough to try. */
function planFor(mode: FocusMode): FocusPlan {
  const base = { shortBreakMin: 5, longBreakMin: 15, longEvery: 4, autoBreak: true };
  if (mode === "pomodoro") return { ...base, focusMin: 25, cycles: 2 };
  if (mode === "deep") return { ...base, focusMin: 45, cycles: null };
  if (mode === "countdown") return { ...base, focusMin: 15, cycles: null };
  return { ...base, focusMin: null, cycles: null };
}

const clockText = (ms: number) => {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
};

const WORD: Record<string, string> = {
  running: "Focusing",
  paused: "Paused",
  break_running: "Break",
  break_paused: "Break paused",
  awaiting_break: "Time's up",
  awaiting_next_cycle: "Next round",
  completed: "Session complete",
};

export function FocusPractice({
  meta,
  intro,
  reduce,
  onComplete,
  onClose,
  onShow,
  onCta,
}: {
  meta: WalkthroughMeta;
  intro: LessonIntro;
  reduce: boolean;
  onComplete: () => void;
  onClose: (outcome: { completed: boolean }) => void;
  onShow: () => void;
  onCta: () => void;
}) {
  const titleId = useId();
  const [stage, setStage] = useState<"choose" | "live" | "summary">("choose");
  const [mode, setMode] = useState<FocusMode>("pomodoro");
  const [subject, setSubject] = useState("");
  const [session, setSession] = useState<FocusSession | null>(null);
  const [now, setNow] = useState(T0);
  const [result, setResult] = useState<PracticeResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const done = useRef(false);
  const nowRef = useRef(T0);
  const sessionRef = useRef<FocusSession | null>(null);
  sessionRef.current = session;

  // The practice clock: advances only while the live step is showing, and stops when it's left.
  useEffect(() => {
    if (stage !== "live") return;
    let raf = 0;
    let last = performance.now();
    let shown = 0;
    const tick = (t: number) => {
      const dt = t - last;
      last = t;
      nowRef.current += dt * RATE;
      const s = sessionRef.current;
      if (s) {
        const next = advance(s, nowRef.current);
        if (next !== s) setSession(next);
      }
      // Re-render about ten times a second: enough for the clock, light on the page.
      if (t - shown > 100) {
        shown = t;
        setNow(nowRef.current);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stage]);

  const start = () => {
    const s = startSession({ id: "lumen-practice", accountId: "lumen-practice", mode, plan: planFor(mode), subjectId: subject || null, topicId: null, roadmap: null, objective: "", zone: "UTC" }, nowRef.current);
    setSession(s);
    setStage("live");
  };

  const act = (fn: (s: FocusSession, t: number) => FocusSession) => {
    const s = sessionRef.current;
    if (!s) return;
    const next = fn(s, nowRef.current);
    setSession(next);
    setNow(nowRef.current);
    if (next.state === "completed") setStage("summary");
  };

  const restart = useCallback(() => {
    nowRef.current = T0;
    setNow(T0);
    setSession(null);
    setResult(null);
    setProblem(null);
    setStage("choose");
  }, []);

  const close = useCallback(() => onClose({ completed: done.current }), [onClose]);
  useLessonKeys({ close });

  const m = session ? measure(session, now) : null;
  const minutes = m ? Math.round(m.focusMs / 60_000) : 0;
  const subjectName = SUBJECTS.find((s) => s.value === subject)?.label;

  const finishWith = (added: boolean) => {
    if (added && !subject) {
      setProblem("Choose the subject you studied, so the journal knows where the time goes.");
      return;
    }
    if (added && minutes < 1) {
      setProblem("There's less than a minute to add. Keep it in Focus history instead.");
      return;
    }
    const links: Connection[] = added
      ? [
          { module: "Daily Journal", icon: "NotebookPen", kind: "explicit", before: `${subjectName} · nothing yet today`, after: `${subjectName} · ${lengthText(minutes)}`, detail: "Added once, because you chose to. The session carries a marker so it's never added twice." },
          { module: "Short Term Goals", icon: "Target", kind: "derived", after: "Goals counted in study hours recount", detail: "They read the journal, so the minutes count there and nowhere else." },
          { module: "My Habits", icon: "ListChecks", kind: "derived", after: "A study habit reads the day's total", detail: "Connected habits read the journal. Nothing is ticked twice." },
        ]
      : [{ module: "Focus history", icon: "Timer", kind: "manual", after: `${lengthText(minutes)} kept in your Focus history`, detail: "You can still add it to your journal later, from your history." }];
    setResult({ title: "Now you know how a focused session works.", text: added ? `${lengthText(minutes)} of ${subjectName}, added to the journal once.` : `${lengthText(minutes)} kept in Focus history only.`, links });
    if (!done.current) {
      done.current = true;
      onComplete();
    }
  };

  if (result) {
    const view = PracticeDone({ meta, intro, result, titleId, reduce, canShow: true, canGuide: false, onAgain: restart, onShow, onGuide: () => {}, onCta, onClose: close });
    return <PracticeLayout meta={meta} titleId={titleId} onClose={close} onRestart={restart} stage={view.stage} rail={view.rail} view="done" />;
  }

  const allowed = session ? allowedActions(session) : new Set<string>();
  const state = session?.state ?? "running";
  const word = WORD[state] ?? "Focusing";
  const progress = m?.progress ?? (m && m.intervalMs === null ? Math.min(1, m.focusMs / (60 * 60_000)) : 0);
  const R = 84;
  const C = 2 * Math.PI * R;

  let stageView: React.ReactNode;
  let rail: React.ReactNode;

  if (stage === "choose") {
    stageView = (
      <div className="mx-auto w-full max-w-2xl">
        <p className="mb-3 text-center text-[1.05rem] font-semibold text-paper">How would you like to study?</p>
        <div role="radiogroup" aria-label="Session mode" className="grid grid-cols-1 gap-2.5 min-[440px]:grid-cols-2">
          {FOCUS_MODE_CARDS.map((c) => {
            const on = c.mode === mode;
            const Icon = c.mode === "pomodoro" ? Timer : c.mode === "deep" ? Target : c.mode === "countdown" ? Clock : Play;
            const plan = planFor(c.mode);
            return (
              <button key={c.mode} type="button" role="radio" aria-checked={on} onClick={() => setMode(c.mode)} className={cn("relative rounded-2xl border bg-card p-4 text-left shadow-soft transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45", on ? "lumen-spot border-accent/60" : "border-line hover:border-paper/25")}>
                <span className="flex items-start gap-3">
                  <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", on ? "bg-accent text-accent-fg" : "bg-accent/10 text-accent")}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[0.95rem] font-semibold text-paper">
                      {c.title} <span className="text-[0.72rem] font-medium text-paper/55">{c.tech}</span>
                    </span>
                    <span className="mt-0.5 block text-[0.8rem] leading-relaxed text-paper/70">{c.line}</span>
                    <span className="mt-1.5 block text-[0.74rem] font-semibold text-accent">Practice: {plan.focusMin ? lengthText(plan.focusMin) : "until you finish"}{c.mode === "pomodoro" ? " focus · 5 min breaks" : ""}</span>
                  </span>
                </span>
                {on && (
                  <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-accent text-accent-fg">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="mx-auto mt-4 max-w-sm">
          <label className="mb-1.5 block text-[0.78rem] font-semibold text-paper/65" htmlFor={`${titleId}-subject`}>
            What are you studying? <span className="font-normal text-paper/50">Optional</span>
          </label>
          <Select id={`${titleId}-subject`} value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">No subject yet</option>
            {SUBJECTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
          <p className="mt-1 text-[0.72rem] text-paper/60">You&apos;ll need a subject to add the time to your Daily Journal; you can choose it at the end.</p>
        </div>
      </div>
    );
    rail = (
      <>
        <div className="min-h-0 flex-1">
          <p className="text-[0.72rem] font-semibold text-paper/55">Step 1 of 3 · Choose</p>
          <h2 id={titleId} className="mt-1 font-display text-[1.3rem] font-bold leading-tight tracking-tightest text-paper sm:text-[1.45rem]">
            Make this moment count.
          </h2>
          <p className="mt-1.5 text-[0.92rem] leading-relaxed text-paper/75">Pick a way to study. The practice clock runs fast: every second here counts as two minutes.</p>
        </div>
        <Button onClick={start} className="mt-3 h-11 w-full" data-testid="lumen-focus-start">
          Start focusing <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </>
    );
  } else if (stage === "live" && session && m) {
    const timed = m.intervalMs !== null;
    const shownTime = timed ? clockText(m.remainingMs ?? 0) : clockText(m.focusMs);
    const primary =
      state === "running" ? { label: "Pause", run: () => act(pause), icon: Pause }
      : state === "paused" ? { label: "Resume", run: () => act(resume), icon: Play }
      : state === "break_running" ? { label: "Skip the break", run: () => act(skipBreak), icon: ArrowRight }
      : state === "break_paused" ? { label: "Resume break", run: () => act(resume), icon: Play }
      : state === "awaiting_next_cycle" ? { label: "Start next round", run: () => act(continueFocus), icon: Play }
      : state === "awaiting_break" && session.mode === "pomodoro" && allowed.has("break") ? { label: "Take a break", run: () => act((s, t) => beginBreak(s, t)), icon: Play }
      : { label: "Finish session", run: () => act(finish), icon: Check };
    stageView = (
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
        <div className="relative h-64 w-64" role="timer" aria-label={`${word}. ${timed ? `${shownTime} left` : `${shownTime} focused`}`}>
          <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" aria-hidden>
            <circle cx="100" cy="100" r={R} fill="none" stroke="rgb(var(--paper) / 0.08)" strokeWidth="12" />
            <circle cx="100" cy="100" r={R} fill="none" stroke={m.phase === "break" ? "rgb(var(--accent) / 0.45)" : "rgb(var(--accent))"} strokeWidth="12" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - (progress ?? 0))} style={{ opacity: state.includes("paused") ? 0.45 : 1 }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className={cn("text-[0.74rem] font-semibold uppercase tracking-[0.1em]", state.includes("paused") ? "text-paper/55" : "text-accent")}>{word}</span>
            <span className="tabular mt-1 font-display text-[2.8rem] font-bold leading-none tracking-tightest text-paper">{shownTime}</span>
            <span className="mt-1 max-w-[10rem] text-[0.76rem] text-paper/60">{m.phase === "break" ? "left of your break" : timed ? (session.mode === "pomodoro" ? `Round ${m.cycle} of ${session.plan.cycles}` : "left") : "focused so far"}</span>
          </div>
        </div>
        <p className="text-[0.8rem] text-paper/65">{subjectName ?? "No subject yet"} · {lengthText(Math.round(m.focusMs / 60_000))} focused</p>
        <p className="rounded-full bg-paper/[0.06] px-3 py-1 text-[0.72rem] font-semibold text-paper/65">Practice clock · 1 second = 2 minutes</p>
      </div>
    );
    rail = (
      <>
        <div className="min-h-0 flex-1">
          <p className="text-[0.72rem] font-semibold text-paper/55">Step 2 of 3 · Focus</p>
          <h2 id={titleId} className="mt-1 font-display text-[1.3rem] font-bold leading-tight tracking-tightest text-paper sm:text-[1.45rem]">
            {state === "paused" ? "Paused. Nothing counts now." : m.phase === "break" ? "A break, by itself." : state === "awaiting_next_cycle" ? "Ready for the next round?" : state === "awaiting_break" ? "Your time is up." : "One clock, one task."}
          </h2>
          <p className="mt-1.5 text-[0.92rem] leading-relaxed text-paper/75">
            {state === "paused" ? "Paused time never counts as study. Resume when you're ready." : m.phase === "break" ? "Break time is never added as study. You start the next round." : state === "awaiting_next_cycle" ? "Start it, or finish here with what you've focused." : "Try Pause and Resume. Finish whenever you like."}
          </p>
        </div>
        <div className="mt-3 flex flex-col gap-2">
          <Button onClick={primary.run} className="h-11 w-full" data-testid="lumen-focus-primary">
            <primary.icon className="h-4 w-4" aria-hidden /> {primary.label}
          </Button>
          {primary.label !== "Finish session" && (
            <Button variant="ghost" onClick={() => act(finish)} className="h-11 w-full">
              Finish
            </Button>
          )}
        </div>
      </>
    );
  } else {
    stageView = (
      <div className="mx-auto w-full max-w-md space-y-3">
        <div className="text-center">
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.1em] text-accent">Session complete</p>
          <p className="mt-1 font-display text-[1.6rem] font-bold tracking-tightest text-paper">Another step forward.</p>
          <p className="tabular mt-1 text-[0.95rem] text-paper/75">{lengthText(minutes)} focused</p>
        </div>
        <div className="rounded-2xl border border-line bg-card px-4 py-4 shadow-soft">
          <p className="text-[0.92rem] font-semibold text-paper">Add this study time to your Daily Journal?</p>
          {!subject ? (
            <div className="mt-2.5">
              <label className="mb-1.5 block text-[0.78rem] font-semibold text-paper/65" htmlFor={`${titleId}-which`}>
                Which subject did you study?
              </label>
              <Select id={`${titleId}-which`} value={subject} onChange={(e) => (setSubject(e.target.value), setProblem(null))}>
                <option value="">Choose a subject</option>
                {SUBJECTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
              <p className="mt-1 text-[0.72rem] text-paper/60">The journal records study time by subject.</p>
            </div>
          ) : (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.82rem]">
              <span className="rounded-lg bg-paper/[0.05] px-2 py-1 text-paper/60">{subjectName}: nothing yet today</span>
              <ArrowRight className="h-3.5 w-3.5 text-paper/45" aria-hidden />
              <span className="rounded-lg bg-positive/10 px-2 py-1 font-semibold text-positive">{lengthText(minutes)}</span>
            </div>
          )}
          <p className="mt-2.5 text-[0.74rem] leading-relaxed text-paper/60">Only what the timer measured is added, only if you choose, and only once.</p>
          {problem && <p role="alert" className="mt-2 text-[0.8rem] font-medium text-warning">{problem}</p>}
        </div>
      </div>
    );
    rail = (
      <>
        <div className="min-h-0 flex-1">
          <p className="text-[0.72rem] font-semibold text-paper/55">Step 3 of 3 · Accomplish</p>
          <h2 id={titleId} className="mt-1 font-display text-[1.3rem] font-bold leading-tight tracking-tightest text-paper sm:text-[1.45rem]">
            You decide where the time goes.
          </h2>
          <p className="mt-1.5 text-[0.92rem] leading-relaxed text-paper/75">Add it to your journal once, or keep it in Focus history. Here, nothing is saved either way.</p>
        </div>
        <div className="mt-3 flex flex-col gap-2">
          <Button onClick={() => finishWith(true)} className="h-11 w-full" data-testid="lumen-focus-add">
            Add {lengthText(minutes)} to Journal
          </Button>
          <Button variant="ghost" onClick={() => finishWith(false)} className="h-11 w-full">
            Keep in Focus history only
          </Button>
        </div>
      </>
    );
  }

  return <PracticeLayout meta={meta} titleId={titleId} onClose={close} onRestart={restart} stage={stageView} rail={rail} view={stage} />;
}
