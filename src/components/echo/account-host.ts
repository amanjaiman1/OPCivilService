import type { SupabaseClient } from "@supabase/supabase-js";
import { isSyntheticAccount } from "@/lib/echo/config";
import { snapshotFromStore } from "@/lib/echo/context";
import type { AccountCopy, EchoHost, InputKind } from "@/lib/echo/runtime";
import type { ReasonCode, EchoPermissions } from "@/lib/echo/types";
import { webLockExecutionLock, webLocksAvailable } from "@/lib/echo/browser/locks";
import { commitEcho, readRecords } from "@/lib/echo-cloud";
import { getActiveAccountId } from "@/lib/account/scope";
import { isDemo } from "@/lib/demo/mode";
import type { FeaturesState } from "@/lib/runtime-features";
import { cloudSnapshotOf, createScratchChronicle, STORE_VERSION, useChronicle } from "@/lib/store";
import type { ExclusiveResult, ExclusiveSave, ExclusiveWork } from "@/lib/sync/engine";
import type { ChronicleData } from "@/lib/types";
import { toISODate } from "@/lib/utils";
import { echoAvailable, echoRollout } from "./availability";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the host for a signed-in account
   What the app hands Echo for a real account (EchoHost, src/lib/echo/
   runtime). Echo reads the account's store as the demo's host lets it
   read the sample; what differs is the way a save happens:

     1. Just before saving, the account's runtime controls are asked
        again (Admin Center): saving and this input must be on, and the
        account's recovery count must still be the one the proposal was
        made under (not restored since).
     2. A sync first: anything this device still has goes to the cloud,
        and anything another device saved comes here, so the device and
        the cloud agree on the account and the save isn't sent against
        an old version.
     3. In the tab that syncs the account, with sync held still (the
        engine's `exclusive`), Echo applies the approved proposals to a
        working copy of the account (createScratchChronicle: the store's
        own actions, in memory) and reads them back there.
     4. The copy and one receipt per proposal go to the server
        (echo_commit) with the recovery count and the approval's time,
        and the server checks the controls, the count, the time, the
        version and what the copy changes, then saves both or neither
        (supabase/migrations/20261227120000_…). A save it took is folded into the
        account's store, as a change from another device would be, so an
        edit made meanwhile on this device is kept.
     5. The records written are read back from the cloud
        (chronicle_records), and only those.

   Until step 4 succeeds, nothing in the account has changed: not its
   store, not this browser's storage, not the cloud. A tab that doesn't
   sync the account, a device offline or still sending, and an account
   whose sync is waiting on a decision are refused with what to do.

   The account is always the signed-in one under its own id (a Supabase
   UUID): never the demo's synthetic id, and never while the demo, or
   another account, is active in this tab.
   ════════════════════════════════════════════════════════════════ */

/** The parts of the signed-in session a save needs (components/account/account-session.tsx). */
export interface AccountSyncPort {
  /** A full sync, waited for: what this device has goes, what another device saved comes. */
  syncAndWait: (timeoutMs?: number) => Promise<boolean>;
  exclusive: <T>(work: ExclusiveWork<T>) => Promise<ExclusiveResult<T> | { ok: false; reason: "follower" | "local" }>;
}

export interface AccountHostOptions {
  accountId: string;
  /** The account mode the app shell is in (components/account). */
  mode: () => string;
  /** What the person allowed for this request (health, diary): only then do those records reach Echo. */
  permissions: () => EchoPermissions;
  /** Bumped when the session it serves goes away. */
  generation: () => number;
  /** The account's runtime controls as last read, and a fresh read. */
  features: () => FeaturesState;
  refreshFeatures: () => Promise<FeaturesState>;
  sync: AccountSyncPort;
  client: SupabaseClient;
  device: () => string;
  /** For tests: the clock, whether the browser says it's online, and the waits between commit tries. */
  clock?: { now(): Date };
  online?: () => boolean;
  commitRetryDelaysMs?: readonly number[];
}

function deviceZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** Why the host would refuse to let Echo act for this account now, or null when it may. */
export function accountBreach(mode: string, accountId: string): string | null {
  if (echoRollout() !== "on") return "echo_not_on_in_this_build";
  if (mode !== "cloud" || !echoAvailable("cloud")) return "not_a_signed_in_account";
  if (isDemo()) return "demo_is_active";
  if (isSyntheticAccount(accountId) || accountId === "local") return "not_a_real_account";
  if (getActiveAccountId() !== accountId) return "another_account_is_active";
  return null;
}

/** The input's own control, by name. */
const allowsInput = (f: FeaturesState, source: InputKind) => f.known && f.features.echo.workspace && (source === "typed" ? f.features.echo.typed : f.features.echo.voice);

/** How many times a save looks again when this device turned out to still be sending. */
const SETTLE_TRIES = 3;

export function createAccountHost(options: AccountHostOptions): EchoHost {
  const { accountId } = options;
  const clock = options.clock ?? { now: () => new Date() };
  const online = options.online ?? (() => typeof navigator === "undefined" || navigator.onLine !== false);
  const breach = () => accountBreach(options.mode(), accountId);
  const usable = () => {
    const f = options.features();
    return breach() === null && f.known && f.features.echo.workspace;
  };

  const run = async <T>(input: { source: InputKind; recovery: number; approvedAt: string }, work: (copy: AccountCopy) => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; reason: ReasonCode }> => {
    if (breach() !== null) return { ok: false, reason: "kill_switch_engaged" };
    if (!online()) return { ok: false, reason: "offline" };
    // 1. The controls as they are now: switched off a moment ago means nothing is sent.
    const fresh = await options.refreshFeatures();
    if (!fresh.known || !fresh.features.echo.workspace || !fresh.features.echo.execution) return { ok: false, reason: "echo_paused" };
    if (!allowsInput(fresh, input.source)) return { ok: false, reason: input.source === "typed" ? "typed_paused" : "voice_paused" };
    // Any other count than the one the proposal was made under: the records it saw were put back since (or,
    // lower, the database itself was). The server refuses it the same way; asking first saves the round trip.
    if (fresh.features.recovery !== input.recovery) return { ok: false, reason: "account_recovered" };

    for (let attempt = 0; attempt < SETTLE_TRIES; attempt++) {
      // 2. In step with the cloud first: what this device has goes, what another device saved comes.
      await options.sync.syncAndWait(8_000).catch(() => false);
      if (breach() !== null) return { ok: false, reason: "kill_switch_engaged" };
      // 3–5. In the syncing tab, with sync held still.
      const ran = await options.sync.exclusive<T>(async (base) => {
        // The engine checked this tab's store is the copy both sides agree on (base).
        const scratch = createScratchChronicle(useChronicle.getState());
        let saved: ExclusiveSave | null = null;
        const copy: AccountCopy = {
          store: scratch,
          commit: async (operations) => {
            const snapshot = cloudSnapshotOf(scratch.getState()) as unknown as Record<string, unknown>;
            const answer = await commitEcho(
              options.client,
              {
                accountId,
                snapshot,
                baseVersion: base.version,
                operations,
                source: input.source,
                recovery: input.recovery,
                approvedAt: input.approvedAt,
                schema: STORE_VERSION,
                device: options.device(),
              },
              options.commitRetryDelaysMs ? { delays: options.commitRetryDelaysMs } : {},
            );
            if (answer.status === "saved") saved = { head: { version: answer.version, updatedAt: answer.updatedAt ?? null, ...(answer.schema !== undefined ? { schema: answer.schema } : {}) }, data: snapshot };
            return answer;
          },
          readRemote: (keys) => readRecords(options.client, accountId, keys),
        };
        const value = await work(copy);
        return { saved, value };
      });
      if (ran.ok) return { ok: true, value: ran.value };
      if (ran.reason === "follower") return { ok: false, reason: "another_tab_syncs" };
      if (ran.reason === "local") return { ok: false, reason: "server_authority_missing" };
      if (ran.reason !== "unsynced") return { ok: false, reason: "sync_pending" };
      // An edit arrived between the push and now: push it, then look again.
    }
    return { ok: false, reason: "sync_pending" };
  };

  return {
    session: { accountId: () => (breach() === null ? accountId : null), generation: options.generation },
    store: useChronicle,
    snapshot: () => {
      const state = useChronicle.getState() as unknown as ChronicleData;
      // Health readings only when allowed for this request. The diary's contents never: snapshotFromStore has no place for them.
      const withHealth = options.permissions().health ? state : { ...state, lifeLog: [] };
      return snapshotFromStore(withHealth, accountId);
    },
    clock: {
      now: () => clock.now().toISOString(),
      // The device's calendar day: what the store's writers stamp, so Echo checks against the same day.
      deviceDay: () => toISODate(clock.now()),
    },
    preferences: () => {
      const p = useChronicle.getState().profile;
      return {
        // As the app counts days: by the device's clock (the store's writers stamp device days).
        timeZone: deviceZone() ?? p.timezone ?? "UTC",
        ...(typeof p.weekStart === "number" ? { weekStart: p.weekStart } : {}),
        ...(p.timeFormat ? { timeFormat: p.timeFormat } : {}),
      };
    },
    account: {
      run,
      recovery: () => {
        const f = options.features();
        return f.known ? f.features.recovery : null;
      },
      allows: (source) => allowsInput(options.features(), source),
      catchUp: () => options.sync.syncAndWait(8_000).catch(() => false),
    },
    ...(webLocksAvailable() ? { lock: webLockExecutionLock() } : {}),
    switches: {
      enabled: usable,
      killed: () => breach() !== null,
    },
  };
}
