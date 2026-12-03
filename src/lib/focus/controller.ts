import {
  addDistraction,
  advance,
  beginBreak,
  cancel,
  continueFocus,
  extend,
  finish,
  FocusError,
  pause,
  reconcile,
  resolveInterruption,
  resume,
  seen,
  skipBreak,
  startSession,
  type StartInput,
} from "./engine";
import type { DistractionCategory, FocusSession, FocusState } from "./types";
import { ACTIVE_STATES } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — the session on this device
   Holds one account's active session outside React, so it survives any
   component, page or route change, and keeps it in that account's own
   device storage, so it survives a refresh. Only changes and a
   heartbeat every half minute are written: nothing per tick, and
   nothing to the cloud until the session ends and becomes a record.

   Tabs of the same account share the stored session: a change made in
   one reaches the others through the storage event, and a change based
   on an older copy than the stored one is refused (every change bumps
   the session's revision), so two tabs can't run two sessions or
   undo each other. Devices don't share active sessions: that needs a
   server-side owner this app doesn't have (docs/focus/CONCURRENCY_AND_IDEMPOTENCY.md).
   ════════════════════════════════════════════════════════════════ */

export interface FocusClock {
  /** Wall-clock milliseconds (Date.now). */
  now(): number;
}

/** Where the active session is kept: the account's own key, or nowhere (the demo). */
export interface FocusStorage {
  read(): string | null;
  write(value: string): boolean;
  remove(): void;
}

export type FocusEvent =
  | { kind: "focus_done"; session: FocusSession }
  | { kind: "break_done"; session: FocusSession }
  | { kind: "limit_reached"; session: FocusSession }
  | { kind: "interrupted"; session: FocusSession }
  | { kind: "ended"; session: FocusSession };

interface Stored {
  v: 1;
  session: FocusSession | null;
}

const HEARTBEAT_MS = 30_000;

export const isActiveState = (state: FocusState) => ACTIVE_STATES.includes(state);

function parse(raw: string | null, accountId: string): FocusSession | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Stored>;
    const s = v?.session;
    // Another account's session, or one from a newer version, is never picked up.
    if (!s || s.v !== 1 || s.accountId !== accountId || typeof s.id !== "string" || !Array.isArray(s.segments) || typeof s.rev !== "number") return null;
    return s;
  } catch {
    return null;
  }
}

export type FocusCommand =
  | { do: "pause" }
  | { do: "resume" }
  | { do: "extend"; minutes: number }
  | { do: "break"; minutes?: number }
  | { do: "skip_break" }
  | { do: "continue" }
  | { do: "finish" }
  | { do: "cancel" }
  | { do: "distraction"; category: DistractionCategory | null; note?: string }
  | { do: "resolve"; choice: "resume" | "finish" | "keep" };

export class FocusController {
  private session: FocusSession | null = null;
  private listeners = new Set<() => void>();
  private eventListeners = new Set<(e: FocusEvent) => void>();
  private lastBeat = 0;
  private disposed = false;

  constructor(
    readonly accountId: string,
    private readonly storage: FocusStorage,
    private readonly clock: FocusClock,
  ) {
    this.session = this.load();
  }

  /* ── reading ───────────────────────────────────────────────── */

  get current(): FocusSession | null {
    return this.session;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onEvent(listener: (e: FocusEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  private emit(e: FocusEvent) {
    for (const l of [...this.eventListeners]) l(e);
  }

  private notify() {
    for (const l of [...this.listeners]) l();
  }

  /** The stored session, checked against the clock: a refresh, a wake-up, a clock change. */
  private load(): FocusSession | null {
    const stored = parse(this.storage.read(), this.accountId);
    if (!stored) return null;
    const now = this.clock.now();
    const next = reconcile(stored, now);
    if (next !== stored) this.write(next);
    return next;
  }

  /* ── changing ──────────────────────────────────────────────── */

  private write(s: FocusSession | null): boolean {
    const ok = this.storage.write(JSON.stringify({ v: 1, session: s } satisfies Stored));
    this.lastBeat = this.clock.now();
    return ok;
  }

  /**
   * Stores `next` unless the stored copy moved on since `base` was read
   * (another tab changed it): then that copy is taken up instead, and the
   * change is refused.
   */
  private commit(next: FocusSession, base: FocusSession | null): boolean {
    const stored = parse(this.storage.read(), this.accountId);
    if (stored && base && stored.id === base.id && stored.rev > base.rev) {
      this.session = reconcile(stored, this.clock.now());
      this.notify();
      return false;
    }
    if (stored && !base && isActiveState(stored.state)) {
      // Another tab started one first.
      this.session = reconcile(stored, this.clock.now());
      this.notify();
      return false;
    }
    const prev = this.session;
    this.session = next;
    this.write(next);
    this.after(prev, next);
    this.notify();
    return true;
  }

  private after(prev: FocusSession | null, next: FocusSession) {
    if (!prev || prev.id !== next.id) return;
    if (prev.state === next.state) return;
    if (next.state === "completed" || next.state === "cancelled") {
      if (next.endReason === "max_duration") this.emit({ kind: "limit_reached", session: next });
      this.emit({ kind: "ended", session: next });
      return;
    }
    if (next.state === "interrupted") this.emit({ kind: "interrupted", session: next });
    else if (prev.state === "running" && (next.state === "awaiting_break" || next.state === "break_running")) this.emit({ kind: "focus_done", session: next });
    else if (prev.state === "break_running" && next.state === "awaiting_next_cycle") this.emit({ kind: "break_done", session: next });
  }

  /** Starts a session, unless one is already active here or in another tab. */
  start(input: Omit<StartInput, "accountId">): FocusSession {
    this.assertLive();
    const stored = parse(this.storage.read(), this.accountId);
    const active = stored && isActiveState(stored.state) ? stored : this.session && isActiveState(this.session.state) ? this.session : null;
    if (active) throw new FocusError("invalid_transition", "A Focus session is already running for this account.");
    const next = startSession({ ...input, accountId: this.accountId }, this.clock.now());
    this.session = next;
    this.write(next);
    this.notify();
    return next;
  }

  /** Carries out the person's command on the session now; false when another tab got there first or it no longer applies. */
  run(cmd: FocusCommand): boolean {
    this.assertLive();
    const base = this.session;
    if (!base) return false;
    const now = this.clock.now();
    let next: FocusSession;
    try {
      const cur = reconcile(base, now);
      switch (cmd.do) {
        case "pause": next = pause(cur, now); break;
        case "resume": next = resume(cur, now); break;
        case "extend": next = extend(cur, cmd.minutes, now); break;
        case "break": next = beginBreak(cur, now, cmd.minutes); break;
        case "skip_break": next = skipBreak(cur, now); break;
        case "continue": next = continueFocus(cur, now); break;
        case "finish": next = finish(cur, now); break;
        case "cancel": next = cancel(cur, now); break;
        case "distraction": next = addDistraction(cur, now, cmd.category, cmd.note); break;
        case "resolve": next = resolveInterruption(cur, cmd.choice, now); break;
      }
    } catch (e) {
      // A double press, or a command the session has moved past: nothing happens, nothing is measured twice.
      if (e instanceof FocusError && e.code === "invalid_transition") {
        this.notify();
        return false;
      }
      throw e;
    }
    return this.commit(next, base);
  }

  /**
   * Called about once a second while a session is active (and whenever the
   * page comes back): deadlines that passed are handled at the moment they
   * passed, and a heartbeat is stored every half minute.
   */
  tick(): void {
    if (this.disposed || !this.session || !isActiveState(this.session.state)) return;
    const now = this.clock.now();
    const prev = this.session;
    const next = reconcile(prev, now);
    if (next.rev !== prev.rev) {
      this.commit(next, prev);
      return;
    }
    this.session = next;
    if (now - this.lastBeat >= HEARTBEAT_MS) this.write(seen(next, now));
  }

  /** The page is going away or out of sight: note the moment it was last seen. */
  checkpoint(): void {
    if (this.disposed || !this.session || !isActiveState(this.session.state)) return;
    const s = seen(advance(this.session, this.clock.now()), this.clock.now());
    if (s.rev !== this.session.rev) this.commit(s, this.session);
    else {
      this.session = s;
      this.write(s);
    }
  }

  /** Another tab of this account changed the stored session. */
  external(raw: string | null): void {
    if (this.disposed) return;
    const stored = parse(raw, this.accountId);
    const mine = this.session;
    if (!stored) {
      if (mine && raw === null) {
        this.session = null;
        this.notify();
      } else if (raw) {
        try {
          if ((JSON.parse(raw) as Stored).session === null) {
            this.session = null;
            this.notify();
          }
        } catch {
          // Not ours to read.
        }
      }
      return;
    }
    if (mine && stored.id === mine.id && stored.rev < mine.rev) return;
    const prev = this.session;
    this.session = reconcile(stored, this.clock.now());
    if (prev && prev.id === this.session.id) this.after(prev, this.session);
    this.notify();
  }

  /** The finished session is now a record in the account: forget it here. */
  clear(id: string): void {
    if (this.session?.id !== id || isActiveState(this.session.state)) return;
    this.session = null;
    this.write(null);
    this.notify();
  }

  dispose(): void {
    this.disposed = true;
    this.listeners.clear();
    this.eventListeners.clear();
  }

  private assertLive() {
    if (this.disposed) throw new FocusError("invalid_transition", "This account's Focus has closed.");
  }
}
