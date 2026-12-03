import type { FocusState } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — a glance at this device's stored session
   What every page loads: enough to know whether the account has a
   session going here, without the engine. Only when one is going (or
   Focus is opened) does the rest of Focus load.
   ════════════════════════════════════════════════════════════════ */

/** The account's active session on this device: `upsc-chronicle-focus:<account>`. */
export const FOCUS_KEY = "upsc-chronicle-focus";
/** Sessions this device credited, so a restored backup that lost one can't take it again unasked. */
export const FOCUS_CREDITS_KEY = "upsc-chronicle-focus-credits";

const ACTIVE = new Set<FocusState>(["running", "paused", "break_running", "break_paused", "awaiting_break", "awaiting_next_cycle", "interrupted"]);

export type FocusStatus = "running" | "paused" | "break" | "waiting" | "interrupted";

/** A session's state as the dock shows it; null when nothing is going. */
export function statusOf(state: FocusState | null | undefined): FocusStatus | null {
  if (!state || !ACTIVE.has(state)) return null;
  if (state === "running") return "running";
  if (state === "break_running") return "break";
  if (state === "interrupted") return "interrupted";
  if (state === "paused" || state === "break_paused") return "paused";
  return "waiting";
}

/** The stored session's id and state, if it's this account's and not finished. Never throws. */
export function peekSession(raw: string | null, accountId: string): { id: string; state: FocusState; finished: boolean } | null {
  if (!raw) return null;
  try {
    const s = (JSON.parse(raw) as { session?: { v?: unknown; id?: unknown; accountId?: unknown; state?: unknown } } | null)?.session;
    if (!s || s.v !== 1 || s.accountId !== accountId || typeof s.id !== "string" || typeof s.state !== "string") return null;
    const state = s.state as FocusState;
    return { id: s.id, state, finished: !ACTIVE.has(state) };
  } catch {
    return null;
  }
}
