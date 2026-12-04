import type { HeldWork } from "./work-in-progress";

/* ════════════════════════════════════════════════════════════════
   REVEL — when an app update may go ahead
   A newer build waits as a service worker (public/sw.js). Taking it
   means reloading the page, which ends whatever is in memory. These
   rules decide, from what the student is doing (lib/work-in-progress.ts),
   how loudly the update may say it's ready and whether "Update now" can
   go ahead. Pure, so they're tested on their own
   (tests/project-one-revel.test.ts).
   ════════════════════════════════════════════════════════════════ */

export type UpdatePlan =
  /** Nothing would be lost: update now. */
  | { kind: "go" }
  /**
   * Work is open, but it's kept on this device (a draft that comes back
   * after the reload) or can be saved first: say so, and keep it before
   * updating.
   */
  | { kind: "keep"; work: HeldWork[] }
  /** Something would be lost or cut short: the update waits until it's finished. */
  | { kind: "wait"; work: HeldWork[]; uploads: number };

/** Whether "Update now" can go ahead, and what has to be kept or finished first. */
export function planUpdate(work: readonly HeldWork[], uploads = 0): UpdatePlan {
  const blocking = work.filter((w) => w.kind === "busy" || (w.kind === "unsaved" && !w.keep));
  if (blocking.length || uploads > 0) return { kind: "wait", work: blocking, uploads };
  const kept = work.filter((w) => w.kind === "active" || w.kind === "unsaved");
  return kept.length ? { kind: "keep", work: kept } : { kind: "go" };
}

/**
 * How the waiting update shows itself. "full": the capsule with its words
 * and buttons, when the student isn't in the middle of anything. "quiet":
 * a small reminder in the header that doesn't interrupt, while work is
 * open, a dialog is up, or after "Later".
 */
export function updateProminence(input: { work: readonly HeldWork[]; uploads: number; overlay: boolean; deferred: boolean }): "full" | "quiet" {
  if (input.deferred || input.overlay || input.uploads > 0 || input.work.length > 0) return "quiet";
  return "full";
}

/** The words for what the update is waiting on, one line per piece of work. */
export function waitingOn(plan: Extract<UpdatePlan, { kind: "wait" }>): string[] {
  const lines = plan.work.map((w) => w.label);
  if (plan.uploads > 0) lines.push(plan.uploads === 1 ? "A file is still uploading" : `${plan.uploads} files are still uploading`);
  return [...new Set(lines)];
}

/** How long "Update now" waits for the new version to take over before saying it didn't. */
export const ACTIVATION_TIMEOUT_MS = 10_000;
/**
 * Where a newer version takes over: a standalone page that loads nothing
 * else, so the current worker is idle when the waiting one is asked
 * (public/updating.html, lib/app-update.ts).
 */
export const HANDOVER_PATH = "/updating.html";
/** Offline, the waiting worker is asked from the page itself, after this quiet moment. */
export const QUIET_MS = 400;
/** A reload the update made within this long counts as the update's own, for "You're up to date". */
export const UPDATED_WINDOW_MS = 120_000;

export interface ReloadMark {
  /** When the update reloaded the page. */
  at: number;
  /** How many times in a row it has, so a worker that never takes over can't cause a loop. */
  attempts: number;
}

/** Read back after the reload: the update finished ("updated"), failed to ("stuck"), or the mark is stale. */
export function afterReload(mark: ReloadMark | null, now: number, waiting: boolean): "updated" | "stuck" | null {
  if (!mark || now - mark.at > UPDATED_WINDOW_MS || now < mark.at) return null;
  return waiting ? "stuck" : "updated";
}

/** After this many reloads that didn't take, "Update now" stops reloading and says so. */
export const MAX_RELOAD_ATTEMPTS = 2;
