"use client";

import { useRef, useState } from "react";
import { AlertTriangle, Coffee, Pause, Play, Plus, SkipForward, Square, X } from "lucide-react";
import { motion } from "framer-motion";
import { FLOW_EASE } from "@/components/flow/motion";
import { Panel, Stage } from "@/components/flow/stage";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/form";
import { primeFocusAudio } from "@/lib/focus/alerts";
import { allowedActions, FOCUS_LIMITS, measure } from "@/lib/focus/engine";
import type { FocusCommand } from "@/lib/focus/controller";
import type { DistractionCategory, FocusSession } from "@/lib/focus/types";
import { DISTRACTION_CATEGORIES } from "@/lib/focus/types";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import { DISTRACTION_WORDS } from "./focus-meta";
import { useFocusInternals } from "./focus-runtime";
import { clockText, msText, timeOfDay, useNow } from "./focus-time";
import { livePhase, PHASE_WORDS, phaseMessage, primaryAction, roundText, secondaryActions, type LiveAction, type LivePhase } from "./presentation";
import styles from "./focus.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Focus: the session itself
   A quieter room: what you're studying, the clock, the one action
   that matters now, and everything else the engine allows a press
   away. Every control comes from allowedActions(), so nothing here
   offers what the session can't do; every figure comes from
   measure(), so the drawing is never the clock.

   Only the readout (the dial and the line under it) redraws each
   second; the controls redraw when the session changes.
   ════════════════════════════════════════════════════════════════ */

const ICON: Record<LiveAction["cmd"]["do"], typeof Pause> = { pause: Pause, resume: Play, break: Coffee, skip_break: SkipForward, continue: Play, finish: Square };

export function FocusLive({ session }: { session: FocusSession }) {
  const { controller } = useFocusInternals();
  const confirm = useConfirm();
  const subjects = useChronicle((s) => s.subjects);
  const timeFormat = useChronicle((s) => s.profile.timeFormat) ?? "24h";
  const can = allowedActions(session);
  const phase = livePhase(session.state) ?? "focusing";
  const primary = primaryAction(session, can);
  const secondary = secondaryActions(session, can, primary);
  const [distracting, setDistracting] = useState(false);
  const [note, setNote] = useState("");
  const [noted, setNoted] = useState<string | null>(null);
  const distractButton = useRef<HTMLButtonElement>(null);
  const subject = subjects.find((s) => s.id === session.subjectId);
  const topic = subject?.topics.find((t) => t.id === session.topicId);
  const message = phaseMessage(session);
  const interrupted = session.state === "interrupted" && session.interruption;
  const run = (cmd: FocusCommand) => {
    primeFocusAudio();
    controller.run(cmd);
  };

  const discard = async () => {
    const m = measure(session, Date.now());
    const ok = await confirm({
      title: "Discard this session?",
      description: m.focusMs >= 60_000 ? `${msText(m.focusMs)} focused won't be added to your journal. The session stays in your history as discarded.` : "Nothing was measured yet. It stays in your history as discarded.",
      confirmLabel: "Discard session",
      cancelLabel: "Keep going",
      tone: "danger",
    });
    if (ok) controller.run({ do: "cancel" });
  };

  const record = (cat: DistractionCategory) => {
    controller.run({ do: "distraction", category: cat, note });
    setNote("");
    setDistracting(false);
    setNoted(`Noted: ${DISTRACTION_WORDS[cat]}. Back to it.`);
    window.setTimeout(() => distractButton.current?.focus(), 0);
  };

  return (
    <Stage stageKey="focus-live" width="regular" testId="focus-live" data-state={session.state} data-phase={phase}>
      <div className={styles.live} data-phase={phase}>
        <div className={styles.liveTop}>
          <p className={styles.liveSubject} data-testid="focus-subject-line">
            {subject?.name ?? "No subject yet"}
            {topic ? <span className={styles.liveTopic}> · {topic.name}</span> : null}
          </p>
          {session.objective && <p className={styles.liveObjective}>{session.objective}</p>}
        </div>

        {interrupted ? <Interrupted session={session} timeFormat={timeFormat} /> : <LiveReadout session={session} phase={phase} />}

        {!interrupted && message && (
          <motion.p key={session.state} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.21, ease: FLOW_EASE }} className={styles.phaseMessage} data-testid="focus-phase-message">
            {message}
          </motion.p>
        )}

        {!interrupted && (
          <div className={styles.liveControls}>
            {primary && (
              <button type="button" className={cn(styles.primary, styles.livePrimary)} onClick={() => run(primary.cmd as FocusCommand)} data-testid={primary.testId}>
                {(() => {
                  const Icon = ICON[primary.cmd.do];
                  return <Icon aria-hidden className="h-5 w-5" />;
                })()}
                {primary.label}
              </button>
            )}
            {secondary.map((a) => {
              const Icon = ICON[a.cmd.do];
              return (
                <button key={a.testId} type="button" className={styles.secondary} onClick={() => (a.cmd.do === "finish" ? controller.run({ do: "finish" }) : run(a.cmd as FocusCommand))} data-testid={a.testId}>
                  <Icon aria-hidden className="h-4 w-4" /> {a.label}
                </button>
              );
            })}
          </div>
        )}

        {can.has("extend") && !interrupted && (
          <div className={styles.extendRow} role="group" aria-label="Add time">
            <span className={styles.extendLabel}>Add time</span>
            {[5, 10, 15].map((n) => (
              <button key={n} type="button" className={styles.chip} onClick={() => run({ do: "extend", minutes: n })} data-testid={`focus-extend-${n}`}>
                <Plus aria-hidden className="mr-0.5 inline h-3 w-3" />
                {n} min
              </button>
            ))}
          </div>
        )}

        {!interrupted && (
          <div className={styles.quietRow}>
            {can.has("distraction") && (
              <button ref={distractButton} type="button" className={styles.quiet} aria-expanded={distracting} aria-controls="focus-distraction-panel" onClick={() => setDistracting((v) => !v)} data-testid="focus-distraction">
                Something distracted me
              </button>
            )}
            {can.has("cancel") && (
              <button type="button" className={cn(styles.quiet, styles.quietDanger)} onClick={() => void discard()} data-testid="focus-cancel">
                <X aria-hidden className="h-3.5 w-3.5" /> Discard
              </button>
            )}
          </div>
        )}

        {distracting && (
          <Panel className={styles.distract} id="focus-distraction-panel" role="group" aria-label="What pulled you away?" data-testid="focus-distraction-panel">
            <p className="text-[0.84rem] font-semibold text-paper">What pulled you away?</p>
            <p className="text-[0.76rem] text-paper/60">Only what you note here is kept. Nothing on your device is watched.</p>
            <Input value={note} maxLength={FOCUS_LIMITS.distractionNote} onChange={(e) => setNote(e.target.value)} placeholder="A note, if you want one" aria-label="Distraction note" className="mt-1" />
            <div className={styles.chips}>
              {DISTRACTION_CATEGORIES.map((cat) => (
                <button key={cat} type="button" className={styles.chip} onClick={() => record(cat)}>
                  {DISTRACTION_WORDS[cat]}
                </button>
              ))}
            </div>
            <button type="button" className={cn(styles.quiet, "justify-self-start")} onClick={() => setDistracting(false)}>
              Cancel
            </button>
          </Panel>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {noted}
        </p>

        <p className={styles.liveFoot}>
          Started {timeOfDay(session.createdAt, timeFormat)}
          {session.state === "running" && session.open && session.mode !== "stopwatch" ? ` · ends ${timeOfDay(session.open.deadline, timeFormat)}` : ""}
          {session.state === "running" && session.mode === "stopwatch" ? ` · stops by itself after ${FOCUS_LIMITS.stopwatchMax / 60} h of focus` : ""}
        </p>
      </div>
    </Stage>
  );
}

/** The dial and the figures under it: the only part that redraws every second. */
function LiveReadout({ session, phase }: { session: FocusSession; phase: LivePhase }) {
  const counting = session.state === "running" || session.state === "break_running";
  const now = useNow(counting);
  const m = measure(session, now);
  const onBreak = m.phase === "break" || session.state === "break_paused";
  const stopwatch = session.mode === "stopwatch" && !onBreak;
  // A break over and the interval done: the clock shows the round to come, at its full length.
  const upcoming = session.state === "awaiting_next_cycle" && (m.remainingMs ?? 0) === 0 && session.plan.focusMin !== null;
  const digits = stopwatch ? clockText(m.focusMs) : upcoming ? clockText(session.plan.focusMin! * 60_000) : clockText(m.remainingMs);
  const progress = stopwatch ? null : upcoming ? 0 : (m.progress ?? 0);
  const long = Boolean(session.open?.long || session.held?.long);
  const label = onBreak ? (long ? "Long break" : "Break") : PHASE_WORDS[phase];
  const sub = onBreak
    ? "left of your break"
    : stopwatch
      ? "focused so far"
      : upcoming
        ? session.mode === "pomodoro"
          ? `Round ${session.cycle + 1}${session.plan.cycles !== null ? ` of ${session.plan.cycles}` : ""} · when you're ready`
          : "when you're ready"
        : roundText(session);
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <>
      <div className={styles.dial} role="timer" aria-label={`${label}: ${digits} ${stopwatch ? "focused" : "left"}`} data-phase={phase} data-open={stopwatch ? "true" : "false"}>
        <span className={styles.dialGlow} aria-hidden />
        <svg aria-hidden viewBox="0 0 100 100" className={styles.dialSvg}>
          <circle cx="50" cy="50" r={r} className={styles.dialTrack} />
          {progress !== null ? (
            <circle cx="50" cy="50" r={r} className={styles.dialArc} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, progress)))} />
          ) : (
            // A stopwatch has no end to measure against: a quiet open ring, no percentage.
            <circle cx="50" cy="50" r={r} className={styles.dialOpen} />
          )}
        </svg>
        <div className={styles.dialFace} aria-hidden>
          <span className={styles.dialPhase}>{label}</span>
          <span className={styles.dialDigits} data-testid="focus-digits">
            {digits}
          </span>
          <span className={styles.dialSub}>{sub}</span>
        </div>
      </div>
      {session.mode === "pomodoro" && session.plan.cycles !== null && session.plan.cycles <= 12 && (
        <ol className={styles.rounds} aria-label={`${session.completedCycles} of ${session.plan.cycles} rounds done`}>
          {Array.from({ length: session.plan.cycles }, (_, i) => (
            <li key={i} data-state={i < session.completedCycles ? "done" : i === session.completedCycles && !upcoming ? "now" : "next"} />
          ))}
        </ol>
      )}
      <p className={styles.stats} data-testid="focus-stats">
        <span>
          <b data-testid="focus-focused">{msText(m.focusMs)}</b> focused
        </span>
        <span aria-hidden>·</span>
        <span>
          <b>{msText(m.breakMs)}</b> break
        </span>
        <span aria-hidden>·</span>
        <span>
          <b>{session.distractions.length}</b> distraction{session.distractions.length === 1 ? "" : "s"} noted
        </span>
      </p>
    </>
  );
}

function Interrupted({ session, timeFormat }: { session: FocusSession; timeFormat: "12h" | "24h" }) {
  const { controller } = useFocusInternals();
  const i = session.interruption!;
  const at = timeOfDay(i.at, timeFormat);
  const gap = Math.max(0, i.detectedAt - i.at);
  const m = measure(session, i.detectedAt);
  const title = i.reason === "clock_changed" ? "This device's clock changed" : i.reason === "unattended" ? "This stopwatch wasn't seen for a while" : "This session was left for a long time";
  const text =
    i.reason === "clock_changed"
      ? `The clock moved, so the time after ${at} can't be measured. Nothing after it counts.`
      : i.reason === "unattended"
        ? `The screen slept or the page was closed for ${msText(gap)}. The stopwatch stopped at ${at}, the last moment it was seen.`
        : `It was last seen ${msText(gap)} ago, at ${at}. Nothing after that counts.`;
  const keep = i.reason === "unattended" && i.was === "focus" && session.mode === "stopwatch";
  return (
    <Panel tone="attention" className={styles.recover} role="alert" data-testid="focus-interrupted">
      <span className={styles.recoverIcon} aria-hidden>
        <AlertTriangle className="h-5 w-5" />
      </span>
      <h4 className={styles.recoverTitle}>{title}</h4>
      <p className={styles.recoverText}>{text}</p>
      <dl className={styles.recoverFacts}>
        <div>
          <dt>Measured</dt>
          <dd>{msText(m.focusMs)} of focus</dd>
        </div>
        <div>
          <dt>Not measured</dt>
          <dd>{msText(gap)}</dd>
        </div>
      </dl>
      <div className={styles.recoverActions}>
        <button type="button" className={styles.primary} onClick={() => controller.run({ do: "resolve", choice: "resume" })} data-testid="focus-interrupted-resume">
          <Play aria-hidden className="h-5 w-5" /> Carry on from now
        </button>
        <button type="button" className={styles.secondary} onClick={() => controller.run({ do: "resolve", choice: "finish" })} data-testid="focus-interrupted-finish">
          Finish with what was measured
        </button>
        {keep && (
          <button type="button" className={cn(styles.secondary, styles.secondaryAccent)} onClick={() => controller.run({ do: "resolve", choice: "keep" })} data-testid="focus-interrupted-keep">
            I was studying: keep the {msText(gap)}
          </button>
        )}
      </div>
      {keep && <p className={styles.recoverNote}>Keep it only if you were studying the whole time. It&apos;s marked as time you confirmed.</p>}
    </Panel>
  );
}
