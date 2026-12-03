/* ════════════════════════════════════════════════════════════════
   WHEN A DEVICE MAY SHOW A POPUP
   The database decides what an account may see; this decides when a
   device may show it. Pure functions of what the device knows, so the
   rules can be tested without a browser and reused by the native app.

   An opening
     A new opening is the first time a tab shows the signed-in app for
     this account (a fresh tab, a new sign-in, another account), or the
     app coming back on screen after at least REOPEN_AFTER_MS away. The
     same opening: a reload of the tab, moving between pages, changing
     the theme, a short switch to another tab or app. A native app maps
     foregrounding to "came back on screen".

   Per opening
     At most one popup. A critical campaign published while the app is
     open may follow once, at the next safe moment.

   A safe moment
     The app is on screen and settled, nothing else is open over it (a
     dialog, a sheet, the menu, search, Appearance, Daily Capture, a
     walkthrough), no text field has focus, nobody has typed for
     TYPING_QUIET_MS, and no other interruption (the review invitation)
     happened in the last INTERRUPTION_GAP_MS. Never over a form.
   ════════════════════════════════════════════════════════════════ */

import { FEATURES, type FeatureKey } from "@/lib/features";
import type { PopupCandidate, PopupPriority } from "./types";

/** Away this long, the next time on screen is a new opening. */
export const REOPEN_AFTER_MS = 15 * 60_000;
/** After an opening starts, the app settles this long before a popup may appear. */
export const ENTRY_SETTLE_MS = 3_500;
/** Typing anywhere holds a popup back this long. */
export const TYPING_QUIET_MS = 8_000;
/** How long an opening keeps waiting for a safe moment before it leaves the popup for the next one. */
export const SAFE_WAIT_MAX_MS = 3 * 60_000;
/** Another interruption (the review invitation) this recently, and an ordinary popup waits for the next opening. */
export const INTERRUPTION_GAP_MS = 10 * 60_000;

export interface OpeningState {
  id: string;
  startedAt: number;
  /** When the app last went off screen, or null while it's on screen. */
  hiddenAt: number | null;
  /** Popups shown in this opening, tests included. */
  presented: number;
  presentedCritical: boolean;
}

/**
 * The opening a device is in, given what it remembered (sessionStorage,
 * which survives a reload but not a closed tab) and whether it's on screen.
 */
export function resolveOpening(
  stored: OpeningState | null,
  now: number,
  visible: boolean,
  makeId: () => string,
): { state: OpeningState; isNew: boolean } {
  const fresh = (): OpeningState => ({ id: makeId(), startedAt: now, hiddenAt: visible ? null : now, presented: 0, presentedCritical: false });
  if (!stored || typeof stored.id !== "string") return { state: fresh(), isNew: true };
  if (visible && stored.hiddenAt !== null && now - stored.hiddenAt >= REOPEN_AFTER_MS) return { state: fresh(), isNew: true };
  return { state: { ...stored, hiddenAt: visible ? null : (stored.hiddenAt ?? now) }, isNew: false };
}

/** Reads what sessionStorage held, accepting only the shape written. */
export function readOpening(raw: string | null): OpeningState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<OpeningState>;
    if (typeof v.id !== "string" || typeof v.startedAt !== "number" || typeof v.presented !== "number") return null;
    return {
      id: v.id,
      startedAt: v.startedAt,
      hiddenAt: typeof v.hiddenAt === "number" ? v.hiddenAt : null,
      presented: Math.max(0, Math.floor(v.presented)),
      presentedCritical: v.presentedCritical === true,
    };
  } catch {
    return null;
  }
}

export interface SafetySignals {
  visible: boolean;
  /** A modal or a layer on the shared overlay stack. */
  overlayOpen: boolean;
  /** The shell's own menus: the drawer, the flyout, search, Appearance. */
  shellBlocked: boolean;
  walkthroughOpen: boolean;
  captureOpen: boolean;
  /** A text field, select or editable area has focus. */
  editing: boolean;
  lastInputAt: number;
  openingStartedAt: number;
  lastInterruptionAt: number;
}

export type Hold = "hidden" | "overlay" | "shell" | "walkthrough" | "capture" | "editing" | "typing" | "settling" | "interrupted" | null;

/** Why a popup must wait, or null when now is a safe moment. */
export function holdReason(s: SafetySignals, now: number, opts: { critical?: boolean; test?: boolean } = {}): Hold {
  if (!s.visible) return "hidden";
  if (s.overlayOpen) return "overlay";
  if (s.shellBlocked) return "shell";
  if (s.walkthroughOpen) return "walkthrough";
  if (s.captureOpen) return "capture";
  if (s.editing) return "editing";
  if (now - s.lastInputAt < TYPING_QUIET_MS) return "typing";
  if (now - s.openingStartedAt < ENTRY_SETTLE_MS) return "settling";
  if (!opts.critical && !opts.test && now - s.lastInterruptionAt < INTERRUPTION_GAP_MS) return "interrupted";
  return null;
}

/** The pages a contextual campaign opens on. */
export function sectionMatches(sections: readonly string[] | null | undefined, pathname: string): boolean {
  if (!sections?.length) return false;
  return sections.some((s) => {
    // Discover isn't a product feature of its own (lib/popups/actions.ts NAV_TARGETS).
    const routes = s === "discover" ? ["/discover"] : ((FEATURES as Record<string, { routes: readonly string[] }>)[s]?.routes ?? []);
    return routes.some((r) => pathname === r || pathname.startsWith(`${r}/`));
  });
}

export type Occasion =
  /** The start of an opening. */
  | "opening"
  /** Something changed while the app was open (a live update, a scheduled start). */
  | "live"
  /** The student moved to another page (contextual campaigns). */
  | "navigation";

/**
 * Which of the database's candidates this device should try now, keeping
 * the database's order (priority, then the one that started first). Null:
 * nothing now.
 */
export function pickCandidate(
  items: readonly PopupCandidate[],
  ctx: { opening: Pick<OpeningState, "presented" | "presentedCritical">; occasion: Occasion; pathname: string; skip?: ReadonlySet<string> },
): PopupCandidate | null {
  for (const c of items) {
    if (ctx.skip?.has(c.id)) continue;
    const critical = c.priority === "critical";
    // One popup per opening; a critical one may follow once.
    if (ctx.opening.presented > 0 && !(critical && !ctx.opening.presentedCritical)) continue;
    // Published while the app was open: only what may interrupt at a safe moment.
    if (ctx.occasion === "live" && c.interrupt !== "safe_moment") continue;
    if (c.mode === "contextual") {
      if (!sectionMatches(c.sections, ctx.pathname)) continue;
    } else if (ctx.occasion === "navigation") {
      continue;
    }
    return c;
  }
  return null;
}

/** The database's order, written out: what platform_my_popups sorts by. */
export function effectiveRank(priority: PopupPriority, startsAt: string, now: number): number {
  const base = { low: 0, normal: 1, high: 2, critical: 3 }[priority];
  return base + (priority === "low" && now - Date.parse(startsAt) >= 3 * 86_400_000 ? 1 : 0);
}

/** "web" or "pwa" for a browser: the platform an app reports when it asks. */
export function webPlatform(standalone: boolean): "web" | "pwa" {
  return standalone ? "pwa" : "web";
}

/** The exam year in a profile's target exam, "UPSC CSE 2027" → "2027". The database reads the same from the profile. */
export function examYearOf(targetExam: string | null | undefined): string | null {
  return /(20\d{2})/.exec(targetExam ?? "")?.[1] ?? null;
}

/** For the countdown and the schedule: the server's clock as this device should read it. */
export function clockOffset(serverNow: string | null | undefined, deviceNow: number): number {
  const t = serverNow ? Date.parse(serverNow) : NaN;
  return Number.isFinite(t) ? t - deviceNow : 0;
}

export type { FeatureKey };
