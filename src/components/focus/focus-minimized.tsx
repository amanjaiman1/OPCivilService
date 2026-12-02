"use client";

import { measure } from "@/lib/focus/engine";
import type { FocusSession } from "@/lib/focus/types";
import { cn } from "@/lib/utils";
import { clockText, useNow } from "./focus-time";
import styles from "./focus.module.css";

const WORDS: Partial<Record<FocusSession["state"], string>> = {
  running: "Focus",
  paused: "Paused",
  break_running: "Break",
  break_paused: "Break paused",
  awaiting_break: "Time's up",
  awaiting_next_cycle: "Ready",
  interrupted: "Needs you",
};

/**
 * The session while its workspace is closed: a small pill beside the dock
 * with the time and what it's doing, and a press to reopen it. It sits in
 * the dock's row, clear of the dock and of the page's content (which already
 * keeps the dock's height free), and above the phone's home indicator.
 */
export function FocusMinimized({ session, onOpen, onPrepare }: { session: FocusSession; onOpen: () => void; onPrepare: () => void }) {
  const counting = session.state === "running" || session.state === "break_running";
  const now = useNow(counting);
  const m = measure(session, now);
  const stopwatch = session.mode === "stopwatch" && m.phase !== "break";
  const time = stopwatch ? clockText(m.focusMs) : clockText(m.remainingMs);
  const word = WORDS[session.state] ?? "Focus";
  const progress = stopwatch ? null : m.progress;
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <button
      type="button"
      onClick={onOpen}
      onPointerEnter={onPrepare}
      onFocus={onPrepare}
      data-testid="focus-minimized"
      data-state={session.state}
      aria-label={`Focus Mode: ${word}, ${time}${stopwatch ? " focused" : " left"}. Open the session.`}
      className={cn(styles.pill, !counting && styles.pillIdle, session.state === "interrupted" && styles.pillAlert)}
    >
      <svg aria-hidden viewBox="0 0 36 36" className={styles.pillRing}>
        <circle cx="18" cy="18" r={r} className={styles.pillTrack} />
        {progress !== null && <circle cx="18" cy="18" r={r} className={styles.pillArc} strokeDasharray={c} strokeDashoffset={c * (1 - progress)} />}
        {progress === null && counting && <circle cx="18" cy="18" r="3.2" className={styles.pillDot} />}
      </svg>
      <span aria-hidden className={styles.pillMini}>
        {/* Minutes: focused so far on a stopwatch, left otherwise (rounded up, as a countdown reads). */}
        {stopwatch ? Math.floor(m.focusMs / 60_000) : Math.ceil((m.remainingMs ?? 0) / 60_000)}
      </span>
      <span className={styles.pillText}>
        <span className={cn(styles.pillTime, "tabular")}>{time}</span>
        <span className={styles.pillWord}>{word}</span>
      </span>
    </button>
  );
}
