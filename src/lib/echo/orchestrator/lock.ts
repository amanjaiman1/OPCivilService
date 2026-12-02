/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — one execution per account at a time
   Two executions for the same account must never interleave: each
   reads the records, checks its receipts and preconditions, writes and
   reads back, and a second one in between could see half of the
   first. The lock is per account and never waits: a second execution
   is refused at once (`execution_locked`) and the person retries.
   In the browser the host passes the Web Locks one
   (browser/locks.ts), which also holds across tabs; this in-memory
   one holds within one page, and is what the tests use.
   ════════════════════════════════════════════════════════════════ */

export type LockOutcome<T> = { ran: true; value: T } | { ran: false };

export interface ExecutionLock {
  /** Runs `fn` holding the account's lock, or returns `{ ran: false }` at once if another execution holds it. */
  run<T>(accountId: string, fn: () => Promise<T>): Promise<LockOutcome<T>>;
}

export class MemoryExecutionLock implements ExecutionLock {
  private readonly held = new Set<string>();

  async run<T>(accountId: string, fn: () => Promise<T>): Promise<LockOutcome<T>> {
    if (this.held.has(accountId)) return { ran: false };
    this.held.add(accountId);
    try {
      return { ran: true, value: await fn() };
    } finally {
      this.held.delete(accountId);
    }
  }

  isHeld(accountId: string): boolean {
    return this.held.has(accountId);
  }
}
