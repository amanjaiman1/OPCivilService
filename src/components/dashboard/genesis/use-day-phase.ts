"use client";

import { useSyncExternalStore } from "react";
import { nextPhaseChange, phaseOf, type DayPhase } from "@/lib/genesis/day-atmosphere";

/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — the phase of the day, kept current
   One shared clock, like useToday's (lib/hooks.ts): a single timer set
   for the next boundary (05:00, 07:00, 12:00, 17:00, 21:00), never a
   tick every second. Timers drift while a device sleeps, so it also
   looks again whenever the page comes back on screen: a tab left open
   overnight, or a phone's app brought back hours later, shows the right
   light at once. Only Home listens, so nothing runs elsewhere.
   ════════════════════════════════════════════════════════════════ */

let current: DayPhase | null = null;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

function check(): void {
  const phase = phaseOf(new Date());
  if (phase === current) return;
  current = phase;
  listeners.forEach((l) => l());
}

function schedule(): void {
  clearTimeout(timer);
  const now = new Date();
  // A second past the boundary, and at most an hour at a time, as the day clock does.
  const wait = nextPhaseChange(now).getTime() + 1000 - now.getTime();
  timer = setTimeout(() => {
    check();
    schedule();
  }, Math.min(Math.max(wait, 1000), 3_600_000));
}

function wake(): void {
  if (document.visibilityState === "hidden") return;
  check();
  schedule();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    current = phaseOf(new Date());
    schedule();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("pageshow", wake);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", wake);
    window.removeEventListener("focus", wake);
    window.removeEventListener("pageshow", wake);
  };
}

/** The local phase of the day, changing only at its boundaries. */
export function useDayPhase(): DayPhase {
  return useSyncExternalStore(
    subscribe,
    () => (listeners.size && current ? current : (current = phaseOf(new Date()))),
    // Home draws only after the store has loaded on the device, so the server never shows a phase.
    () => "morning",
  );
}
