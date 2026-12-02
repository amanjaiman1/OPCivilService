"use client";

import { useEffect, useState } from "react";

/* Shared by the timer, the minimized pill and the summary: the clock a
   component reads, and how Focus writes durations. Only a component that
   shows a running time subscribes to the second; nothing else re-renders. */

/** Now, refreshed every `ms` while `live`. The engine measures from timestamps; this is only when to redraw. */
export function useNow(live: boolean, ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!live) return;
    const id = window.setInterval(() => setNow(Date.now()), ms);
    const onVisible = () => document.visibilityState === "visible" && setNow(Date.now());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [live, ms]);
  return now;
}

/** 24:59, or 1:04:59 past an hour. */
export function clockText(ms: number | null): string {
  if (ms === null) return "--:--";
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0");
  return h ? `${h}:${mm}:${String(s).padStart(2, "0")}` : `${mm}:${String(s).padStart(2, "0")}`;
}

/** "45 min", "1 h 05 min", "0 min". */
export function minutesText(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, "0")} min` : `${h} h`;
}

export const msText = (ms: number) => minutesText(Math.floor(ms / 60_000));

/** The time of day, in the person's format. */
export function timeOfDay(ms: number, format: "12h" | "24h" = "24h"): string {
  return new Date(ms).toLocaleTimeString(format === "12h" ? "en-US" : "en-GB", { hour: "numeric", minute: "2-digit", hour12: format === "12h" });
}
