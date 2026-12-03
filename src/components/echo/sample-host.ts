import { SYNTHETIC_ACCOUNT_PREFIX, isSyntheticAccount } from "@/lib/echo/config";
import { snapshotFromStore } from "@/lib/echo/context";
import { MemoryExecutionLock } from "@/lib/echo/orchestrator/lock";
import type { EchoHost } from "@/lib/echo/runtime";
import type { EchoPermissions } from "@/lib/echo/types";
import { buildSampleChronicle } from "@/lib/demo/sample-chronicle";
import { blankChronicleState, createScratchChronicle } from "@/lib/store";
import type { ChronicleData } from "@/lib/types";
import { toISODate } from "@/lib/utils";
import { echoAvailable } from "./availability";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the host for Discover's sample
   A third host beside the demo's (demo-host.ts) and a signed-in
   account's (account-host.ts). It serves Discover's "Experience it":
   the real Echo, on records that belong to nobody.

   Its records are a working copy of the demo's made-up sample account
   (lib/demo/sample-chronicle.ts), held in createScratchChronicle: the
   store's own actions over a copy in memory, which nothing persists,
   syncs or shares with the app's store. So the person's own records are
   never read, a confirmed change lands only in the copy, and closing
   the sample drops it.

   It has no flush, no cloud read, no account authority and no batched
   storage writes, because there is nothing to write to. Execution goes
   to a synthetic target (its id carries the synthetic prefix, which
   execution requires). The switches hold only while the build offers
   Echo to the demo and the sample is open; after that every step is
   refused (kill_switch_engaged).
   ════════════════════════════════════════════════════════════════ */

/** Discover's sample as Echo sees it: synthetic, never a real id. */
export const SAMPLE_ECHO_ACCOUNT = `${SYNTHETIC_ACCOUNT_PREFIX}discover-sample`;

export type SampleRecords = ReturnType<typeof createScratchChronicle>;

/** A fresh copy of the sample account, in memory only. */
export function createSampleRecords(now: Date = new Date()): SampleRecords {
  const source = { ...blankChronicleState(), ...buildSampleChronicle(now) } as Parameters<typeof createScratchChronicle>[0];
  return createScratchChronicle(source);
}

export interface SampleHostOptions {
  records: SampleRecords;
  /** What the person allowed for this request (health, diary), as in the real workspace. */
  permissions: () => EchoPermissions;
  generation: () => number;
  /** False once the sample has closed: everything after that is refused. */
  alive: () => boolean;
  clock?: { now(): Date };
}

/** Why the sample would refuse to let Echo act now, or null while it may. */
export function sampleBreach(alive: boolean): string | null {
  if (!echoAvailable("demo")) return "echo_off_in_this_build";
  if (!alive) return "sample_closed";
  return null;
}

function deviceZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

export function createSampleHost(options: SampleHostOptions): EchoHost {
  if (!isSyntheticAccount(SAMPLE_ECHO_ACCOUNT)) throw new Error("Discover's sample must have a synthetic id.");
  const clock = options.clock ?? { now: () => new Date() };
  const { records } = options;
  const open = () => sampleBreach(options.alive()) === null;
  return {
    session: { accountId: () => (open() ? SAMPLE_ECHO_ACCOUNT : null), generation: options.generation },
    store: records,
    snapshot: () => {
      const state = records.getState() as unknown as ChronicleData;
      // Health readings only when allowed for this request, as for any account. The diary's words never: snapshotFromStore has no place for them.
      const withHealth = options.permissions().health ? state : { ...state, lifeLog: [] };
      return snapshotFromStore(withHealth, SAMPLE_ECHO_ACCOUNT);
    },
    clock: {
      now: () => clock.now().toISOString(),
      deviceDay: () => toISODate(clock.now()),
    },
    preferences: () => {
      const p = records.getState().profile;
      return {
        timeZone: deviceZone() ?? p.timezone ?? "UTC",
        ...(typeof p.weekStart === "number" ? { weekStart: p.weekStart } : {}),
        ...(p.timeFormat ? { timeFormat: p.timeFormat } : {}),
      };
    },
    // An in-memory lock: the sample is one tab's, and never another device's.
    lock: new MemoryExecutionLock(),
    switches: { enabled: open, killed: () => !open() },
  };
}
