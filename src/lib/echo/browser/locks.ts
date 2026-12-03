import type { ExecutionLock, LockOutcome } from "../orchestrator/lock";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the execution lock, across tabs
   The Web Locks API holds a lock for every tab of this origin, so an
   approval executed in one tab can't run beside another's. `ifAvailable`
   means it never waits: a second execution is refused at once. Where the
   API is missing, the host falls back to the in-memory lock and says so.
   ════════════════════════════════════════════════════════════════ */

interface LockManagerLike {
  request<T>(name: string, options: { ifAvailable: boolean; mode?: "exclusive" }, callback: (lock: unknown) => Promise<T>): Promise<T>;
}

export function webLocksAvailable(nav: { locks?: unknown } | undefined = typeof navigator !== "undefined" ? (navigator as { locks?: unknown }) : undefined): boolean {
  return Boolean(nav?.locks && typeof (nav.locks as LockManagerLike).request === "function");
}

export function webLockExecutionLock(locks: LockManagerLike = (navigator as unknown as { locks: LockManagerLike }).locks): ExecutionLock {
  return {
    async run<T>(accountId: string, fn: () => Promise<T>): Promise<LockOutcome<T>> {
      let out: LockOutcome<T> = { ran: false };
      await locks.request(`echo-execution:${accountId}`, { ifAvailable: true, mode: "exclusive" }, async (lock) => {
        if (!lock) return;
        out = { ran: true, value: await fn() };
      });
      return out;
    },
  };
}
