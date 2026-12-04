/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — running a demonstration
   A demonstration session is a small state machine over synthetic
   state. Its engine is pure: a fresh state from a fixture, then one
   new state per action. Time is a virtual clock that moves only when
   the host says so (`advance`), so a demonstration never starts a real
   timer, and the same actions always give the same states.

   A session belongs to the account it was opened under. When the
   active account changes, the host calls `accountChanged`, and a
   session opened for another account disposes itself: nothing of one
   account's demonstration survives into the next. After `dispose`,
   the state is gone and every call throws, so a component that
   outlived its session can't keep using it.

   State is deep-frozen on the way out. An engine that tried to change
   a state in place, or a fixture, would throw in development and
   tests rather than leak a change into the next run.
   ════════════════════════════════════════════════════════════════ */

export interface VirtualClock {
  now(): number;
  /** Moves time forward. Negative or non-finite amounts are refused. */
  advance(ms: number): number;
}

export function virtualClock(start: number): VirtualClock {
  if (!Number.isFinite(start)) throw new RangeError("A virtual clock needs a finite start.");
  let t = start;
  return {
    now: () => t,
    advance(ms) {
      if (!Number.isFinite(ms) || ms < 0) throw new RangeError("Virtual time only moves forward.");
      t += ms;
      return t;
    },
  };
}

/** An action the current state doesn't allow. The session's state is unchanged. */
export class DemoActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DemoActionError";
  }
}

export class DemonstrationDisposedError extends Error {
  constructor(id: string) {
    super(`The demonstration "${id}" has ended.`);
    this.name = "DemonstrationDisposedError";
  }
}

export interface DemoEngine<S, A> {
  /** A fresh state. Deterministic: the same clock start always gives the same state. */
  init(clock: VirtualClock): S;
  /** The state after one action; throws DemoActionError to refuse it. */
  reduce(state: S, action: A, clock: VirtualClock): S;
  /** The state after virtual time passed, for engines with a clock (Focus). */
  tick?(state: S, clock: VirtualClock): S;
}

export interface DemonstrationSession<S, A> {
  readonly id: string;
  /** The account it was opened under; null for the public page. */
  readonly owner: string | null;
  readonly disposed: boolean;
  get(): Readonly<S>;
  dispatch(action: A): Readonly<S>;
  advance(ms: number): Readonly<S>;
  reset(): Readonly<S>;
  subscribe(listener: () => void): () => void;
  /** The active account is now `accountId`: a session for another account ends itself. Returns whether it ended. */
  accountChanged(accountId: string | null): boolean;
  dispose(): void;
}

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
}

/** A fixed start for every demonstration clock: 9:00 in India on a Monday, so dates and periods read the same every run. */
export const DEMO_EPOCH = Date.parse("2026-12-07T03:30:00.000Z");

export function createSession<S, A>(id: string, engine: DemoEngine<S, A>, options: { owner?: string | null; start?: number } = {}): DemonstrationSession<S, A> {
  const owner = options.owner ?? null;
  const start = options.start ?? DEMO_EPOCH;
  let clock = virtualClock(start);
  let state: S | null = deepFreeze(engine.init(clock));
  let ended = false;
  const listeners = new Set<() => void>();
  const live = (): S => {
    if (ended || state === null) throw new DemonstrationDisposedError(id);
    return state;
  };
  const set = (next: S): S => {
    state = deepFreeze(next);
    for (const l of [...listeners]) l();
    return state;
  };
  const session: DemonstrationSession<S, A> = {
    id,
    owner,
    get disposed() {
      return ended;
    },
    get: () => live(),
    dispatch(action) {
      return set(engine.reduce(live(), action, clock));
    },
    advance(ms) {
      const current = live();
      clock.advance(ms);
      return engine.tick ? set(engine.tick(current, clock)) : current;
    },
    reset() {
      live();
      clock = virtualClock(start);
      return set(engine.init(clock));
    },
    subscribe(listener) {
      live();
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    accountChanged(accountId) {
      if (ended) return true;
      if (accountId === owner) return false;
      session.dispose();
      return true;
    },
    dispose() {
      ended = true;
      state = null;
      listeners.clear();
    },
  };
  return session;
}
