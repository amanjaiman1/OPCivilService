import { SYNTHETIC_ACCOUNT_PREFIX, isSyntheticAccount } from "@/lib/echo/config";
import { snapshotFromStore } from "@/lib/echo/context";
import type { EchoHost } from "@/lib/echo/runtime";
import { webLockExecutionLock, webLocksAvailable } from "@/lib/echo/browser/locks";
import type { EchoPermissions } from "@/lib/echo/types";
import { batchAccountWrites, getActiveAccountId } from "@/lib/account/scope";
import { isDemo } from "@/lib/demo/mode";
import { useChronicle } from "@/lib/store";
import type { ChronicleData } from "@/lib/types";
import { toISODate } from "@/lib/utils";
import { echoAvailable, echoRollout } from "./availability";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the host for the interactive demo
   The app hands Echo its pieces through a host (EchoHost, src/lib/echo/
   runtime): this one for the demo, account-host.ts for a signed-in
   account. This one is the sample account in memory, with no account
   active, so the store drops every write it would persist
   (lib/account/scope.ts) and nothing syncs.

   A synthetic id alone isn't isolation, so the host checks the whole of
   it, before every step Echo takes (the runtime asks `switches` each
   time), not once:
     - the build offers Echo to the demo (NEXT_PUBLIC_ECHO_MODE=demo or on)
     - this tab is in the demo, and the demo session is the one mounted
     - no account is active in this tab's storage scope
   If any stops holding, `killed()` is true and every proposal, approval
   and execution after that is refused (kill_switch_engaged).

   The host has no flush and no cloud read: the demo has no cloud, so
   Echo's own verification reports a change as read back on this device
   and never as confirmed by the cloud. Echo's id for the demo account
   carries the synthetic prefix, which execution requires; real account
   ids are Supabase UUIDs or "local" and can never take it.
   ════════════════════════════════════════════════════════════════ */

/** The demo account as Echo sees it: synthetic, so execution accepts it, and never a real id. */
export const DEMO_ECHO_ACCOUNT = `${SYNTHETIC_ACCOUNT_PREFIX}demo`;

export interface DemoHostOptions {
  /** The account mode the app shell is in (components/account). */
  mode: () => string;
  /** What the person allowed for this request (health, diary): only then do those records reach Echo. */
  permissions: () => EchoPermissions;
  /** Bumped when the demo session it serves goes away. */
  generation: () => number;
  /** For tests: the clock. */
  clock?: { now(): Date };
}

function deviceZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** Why the host would refuse to let Echo act now, or null when the demo is isolated as it should be. */
export function isolationBreach(mode: string): string | null {
  if (echoRollout() === "off") return "echo_off_in_this_build";
  // The demo's host serves the demo only, whichever rollout offers it (demo, or on).
  if (mode !== "demo" || !echoAvailable("demo")) return "not_the_demo";
  if (!isDemo()) return "demo_flag_gone";
  if (getActiveAccountId() !== null) return "an_account_is_active";
  return null;
}

export function createDemoHost(options: DemoHostOptions): EchoHost {
  const clock = options.clock ?? { now: () => new Date() };
  const accountId = () => (isolationBreach(options.mode()) === null ? DEMO_ECHO_ACCOUNT : null);
  if (!isSyntheticAccount(DEMO_ECHO_ACCOUNT)) throw new Error("The demo's Echo id must be synthetic.");
  return {
    session: { accountId, generation: options.generation },
    store: useChronicle,
    snapshot: () => {
      const state = useChronicle.getState() as unknown as ChronicleData;
      // Health readings only when allowed for this request. The diary's contents never: snapshotFromStore has no place for them.
      const withHealth = options.permissions().health ? state : { ...state, lifeLog: [] };
      return snapshotFromStore(withHealth, DEMO_ECHO_ACCOUNT);
    },
    batchWrites: batchAccountWrites,
    clock: {
      now: () => clock.now().toISOString(),
      // The device's calendar day: what the store's writers stamp, so Echo checks against the same day.
      deviceDay: () => toISODate(clock.now()),
    },
    preferences: () => {
      const p = useChronicle.getState().profile;
      return {
        // The device's zone, not the profile's: the app counts days by the device clock (the
        // sample is built in device days, and the store's writers stamp device days), so
        // "today" and "yesterday" mean the days the pages show.
        timeZone: deviceZone() ?? p.timezone ?? "UTC",
        ...(typeof p.weekStart === "number" ? { weekStart: p.weekStart } : {}),
        ...(p.timeFormat ? { timeFormat: p.timeFormat } : {}),
      };
    },
    ...(webLocksAvailable() ? { lock: webLockExecutionLock() } : {}),
    switches: {
      enabled: () => isolationBreach(options.mode()) === null,
      killed: () => isolationBreach(options.mode()) !== null,
    },
  };
}
