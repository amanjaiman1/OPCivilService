/* ════════════════════════════════════════════════════════════════
   THE SIGNED-IN SESSION
   One account's session on this device, from loading to signing out: the
   web's AccountSession (components/account/account-session.tsx) and the
   native app's both run this hook, so an account loads, syncs, waits for
   the cloud and ends by one set of rules. Only the events differ, and the
   platform passes them in: a browser's focus, visibility, `online` and
   `storage` events, the phone's foreground.

   The hydration gate: nothing renders, and nothing can be edited, until
   it is settled which copy is the account's.
     - A copy this device can prove came from the cloud (its sync stamp)
       opens at once, and keeps working offline.
     - Anything else (a fresh, wiped or unreadable copy) waits for the
       cloud. If the cloud can't be reached, the app says so and offers to
       try again: a failed request is never taken for an empty account.
     - If the cloud can't say which copy is the account's (recovery) or the
       account was saved by a newer app (outdated), a screen says so and
       nothing is written until the student chooses.
   ════════════════════════════════════════════════════════════════ */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AccountUser, AuthController } from "../auth/controller";
import { supabase } from "../supabase";
import { STORE_VERSION } from "../store";
import { SyncEngine } from "../sync/engine";
import { createSupabaseTransport, reportSyncEvent } from "../sync/supabase-transport";
import { createBaseStore } from "../sync/base-store";
import { chronicleStoreAdapter } from "../sync/store-adapter";
import { deviceLabel } from "../sync/device";
import { startCoordinator, type Coordinator, type SyncAction } from "../sync/coordinator";
import { forgetRole } from "../platform/my-role";
import { accountTopic } from "../platform/live";
import { subscribeLive } from "../platform/live-updates";
import { settleLegacyClaim } from "./legacy";
import { IDLE, type SyncView } from "./sync-label";
import {
  activateAccount,
  clearConflicts,
  deactivateAccount,
  discardSafetyCopies,
  eraseAccountFromDevice,
  keepSafetyCopy,
  markDeviceReady,
  readConflicts,
  recordConflicts,
  reloadFromStorage,
  storeKeyFor,
  type AccountMode,
  type ConflictRecord,
  type StoredAccountMode,
} from "./session";

/**
 * Who is signed in and what can be done with the session. Stable for the
 * whole session: nothing in it changes when a change is saved, so the app
 * shell and every page that reads it don't re-render on each save.
 */
export interface AccountContextValue {
  accountId: string;
  mode: AccountMode;
  user: AccountUser | null;
  syncNow: () => void;
  /** Carries out a decision about sync (try again, a held save, recovery) in the tab that syncs. */
  act: (action: SyncAction) => void;
  /** Pushes pending changes; true when everything is in the cloud. */
  flush: (timeoutMs?: number) => Promise<boolean>;
  /**
   * Signs out of this device at once: a last save for a moment, then the
   * session ends and the welcome screen opens. Anything the cloud hasn't
   * confirmed stays on this device, for this account only, and syncs at the
   * next sign-in here.
   */
  signOut: () => Promise<void>;
  /** For account deletion: stop everything and wipe this device's copy. */
  endAfterDeletion: () => Promise<void>;
  dismissConflicts: () => void;
}

/**
 * The sync status and the edits that clashed between devices. Changes on
 * every save (pending, syncing, synced), so it has a context of its own,
 * read only by what shows it.
 */
export interface SyncStatusValue {
  sync: SyncView;
  conflicts: ConflictRecord[];
}

/** What the screen shows: the account, or one of the states before or after it. */
export type SessionPhase = "loading" | "ready" | "unavailable" | "recovery" | "outdated" | "leaving";

/** The platform's events and services the session listens to or calls. */
export interface SessionPlatform {
  /** Whether the app is on screen now (a visible tab, an app in the foreground). */
  isOnScreen(): boolean;
  /** Calls back when the app comes back on screen. Returns the unsubscribe. */
  onForeground(callback: () => void): () => void;
  /** Calls back when the device comes back online. */
  onOnline?(callback: () => void): () => void;
  /** Calls back when another tab of this browser saved the account under `key` (browsers only). */
  onStoredElsewhere?(key: string, callback: () => void): () => void;
  /** Lets an app update give pending changes a moment to reach the cloud first. */
  beforeUpdate?(flush: () => Promise<boolean>): () => void;
  /** Stops this device's push notifications; the request carries the session's token. */
  releasePush?(token: string | null): { told: Promise<unknown> };
  /** Starts loading a screen shown next, so it opens the moment it's needed. */
  prefetch?(path: string): void;
}

/**
 * How long signing out waits for a last save before going anyway. On an
 * ordinary connection a save is well inside it; on a slow or broken one the
 * changes stay on this device (they're already saved here) and sync at the
 * next sign-in, rather than holding the student on a waiting screen.
 */
export const SIGN_OUT_SYNC_WAIT_MS = 1_000;
/** How long signing out waits for the device to forget the last-synced copy. */
const SIGN_OUT_ERASE_WAIT_MS = 400;
const REMOTE_CHECK_MS = 3 * 60_000;

/** `promise`'s value, or `fallback` once `ms` have passed. Never rejects. */
function within<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

export interface AccountSessionController {
  phase: SessionPhase;
  value: AccountContextValue;
  status: SyncStatusValue;
}

export function useAccountSessionController({
  accountId,
  mode,
  user,
  auth,
  platform,
}: {
  accountId: string;
  mode: StoredAccountMode;
  user: AccountUser | null;
  auth: Pick<AuthController, "signOut" | "accessToken">;
  platform: SessionPlatform;
}): AccountSessionController {
  const [phase, setPhase] = useState<SessionPhase>("loading");
  const [sync, setSync] = useState<SyncView>(IDLE);
  const [conflicts, setConflicts] = useState<ConflictRecord[]>([]);
  const coordinator = useRef<Coordinator | null>(null);
  // The platform's hooks are read when used, so a new object never restarts the session.
  const platformRef = useRef(platform);
  platformRef.current = platform;

  useEffect(() => {
    let cancelled = false;
    let coord: Coordinator | null = null;
    const cleanups: (() => void)[] = [];
    const p = platformRef.current;
    setPhase("loading");

    void (async () => {
      const activation = await activateAccount(accountId, mode);
      if (cancelled) return;
      setConflicts(readConflicts(accountId));

      // Another tab of this account saved: pick it up, so tabs never diverge.
      if (p.onStoredElsewhere) cleanups.push(p.onStoredElsewhere(storeKeyFor(accountId), () => reloadFromStorage()));

      if (mode === "local" || !supabase) {
        setSync(IDLE);
        setPhase("ready");
        return;
      }
      const client = supabase;

      // Usable without waiting for the network only when this device's copy
      // is verified as the account's. Anything else waits for the cloud.
      const canOpenNow = activation.verified;
      if (activation.quarantined) reportSyncEvent(client, "local_quarantined", deviceLabel(), null);

      coord = startCoordinator({
        accountId,
        createEngine: (onState) =>
          new SyncEngine({
            transport: createSupabaseTransport(client, accountId, { schema: STORE_VERSION, device: deviceLabel }),
            store: chronicleStoreAdapter(accountId),
            baseStore: createBaseStore(accountId),
            pristine: activation.pristine,
            trustUnstampedBase: activation.trustUnstampedBase,
            schema: STORE_VERSION,
            legacy: activation.legacy,
            onState,
            onConflicts: (found) => setConflicts(recordConflicts(accountId, found)),
            onRemoteRemoval: (summary, before) =>
              keepSafetyCopy(accountId, { reason: "before_cloud_removal", data: before, summary }),
            onLegacySettled: () => settleLegacyClaim(accountId),
          }),
        onState: (state) => {
          if (cancelled) return;
          setSync((prev) => ({ ...state, role: prev.role }));
          if (state.status === "recovery") {
            setPhase((ph) => (ph === "leaving" ? ph : "recovery"));
          } else if (state.status === "outdated") {
            setPhase((ph) => (ph === "loading" || ph === "unavailable" ? "outdated" : ph));
          } else if (state.lastSyncedAt) {
            markDeviceReady(accountId);
            // Out of recovery only once the cloud copy is agreed, not while a
            // choice made on the recovery screen is still being carried out.
            setPhase((ph) =>
              ph === "loading" || ph === "unavailable" || (ph === "recovery" && state.status === "synced") ? "ready" : ph,
            );
          } else if (state.status === "offline" || state.status === "error") {
            setPhase((ph) => {
              if (ph !== "loading") return ph;
              if (canOpenNow) return "ready";
              reportSyncEvent(client, "hydrate_failed", deviceLabel(), null, { kind: state.errorKind });
              return "unavailable";
            });
          }
        },
        onRole: (role) => {
          if (cancelled) return;
          setSync((prev) => ({ ...prev, role }));
        },
      });
      coordinator.current = coord;
      if (canOpenNow) setPhase("ready");
      // An app update first gives pending changes a moment to reach the cloud.
      if (p.beforeUpdate) cleanups.push(p.beforeUpdate(() => coord?.flush(2_000) ?? Promise.resolve(false)));

      // The moment another device saves this account, look (a live update; the
      // version says when it's this device's own save). A suspension or deletion
      // made elsewhere ends the session here too, at once rather than within the
      // hour its token has left: the refresh is refused and the app signs out.
      const topic = accountTopic(accountId);
      cleanups.push(subscribeLive(topic, ["chronicle"], (payload) => coord?.checkRemote({ version: payload.version ?? null })));
      cleanups.push(
        subscribeLive(topic, ["session"], (payload) => {
          if (!payload.catchUp) void client.auth.refreshSession().catch(() => undefined);
        }),
      );

      // And as before: when the student comes back to the app, comes back
      // online, and every few minutes while it's on screen.
      let focusTimer: ReturnType<typeof setTimeout> | null = null;
      const onForeground = () => {
        if (!p.isOnScreen()) return;
        if (focusTimer) clearTimeout(focusTimer);
        focusTimer = setTimeout(() => coord?.checkRemote(), 600);
      };
      cleanups.push(p.onForeground(onForeground));
      if (p.onOnline) cleanups.push(p.onOnline(() => coord?.syncNow()));
      const interval = setInterval(() => {
        if (p.isOnScreen()) coord?.checkRemote();
      }, REMOTE_CHECK_MS);
      cleanups.push(() => {
        if (focusTimer) clearTimeout(focusTimer);
        clearInterval(interval);
      });
    })();

    return () => {
      cancelled = true;
      coord?.stop();
      coordinator.current = null;
      cleanups.forEach((fn) => fn());
      deactivateAccount();
    };
  }, [accountId, mode]);

  const flush = useCallback(
    (timeoutMs = 8_000) =>
      mode === "local"
        ? Promise.resolve(true)
        : (coordinator.current?.flush(timeoutMs) ?? Promise.resolve(false)),
    [mode],
  );

  /**
   * Signing out, in the order that keeps accounts apart and the student
   * moving:
   *
   *   1. At once: the app gives way to "Signing out…", so nothing more can be
   *      edited, and a second press does nothing. The welcome screen is
   *      fetched meanwhile, so it opens the moment the session ends.
   *   2. Everything already edited is on this device, under this account's
   *      own key (the store writes on every change), whatever the network does.
   *   3. One last save, given SIGN_OUT_SYNC_WAIT_MS. Alongside it, this
   *      device's background notifications are stopped: the request carries
   *      this session's token, so it has to go before the session ends.
   *   4. Sync stops and the account is unloaded: writes off and storage
   *      detached first, then memory cleared (lib/account/session.ts).
   *   5. The session ends on this device (the auth controller's signOut,
   *      bounded too), and the welcome screen opens.
   *   6. The rest happens in the background: the device forgets its push
   *      subscription, and this device's copy of the account goes once the
   *      cloud confirmed it has everything. If it didn't, the copy stays,
   *      for this account only, and syncs at the next sign-in here; the
   *      welcome screen says so.
   */
  const leaving = useRef(false);
  const signOut = useCallback(async () => {
    if (leaving.current) return;
    leaving.current = true;
    setPhase("leaving");
    const p = platformRef.current;
    p.prefetch?.("/welcome");
    const startedAt = Date.now();
    const push = p.releasePush?.(auth.accessToken()) ?? { told: Promise.resolve() };
    const saving = within(flush(SIGN_OUT_SYNC_WAIT_MS), SIGN_OUT_SYNC_WAIT_MS + 100, false);
    // The save and the push request share one wait. The push request is short;
    // if the connection is too slow for it, the device's own unsubscribe
    // (already under way) still ends this device's notifications.
    const pushed = await saving;
    await within(push.told, Math.max(0, SIGN_OUT_SYNC_WAIT_MS - (Date.now() - startedAt)), undefined);
    // Nothing left to send counts as synced, but only when this tab's own
    // engine can say so: a tab that follows another can't, and keeps its copy.
    const synced = pushed || coordinator.current?.hasUnsyncedChanges() === false;
    // A save that couldn't finish in time says the connection is slow: then the
    // auth server isn't waited on for long either (it finishes in the background).
    const slow = Date.now() - startedAt >= SIGN_OUT_SYNC_WAIT_MS;
    coordinator.current?.stop();
    coordinator.current = null;
    deactivateAccount();
    // The remembered Admin Center role goes either way; unsynced data stays.
    forgetRole(accountId);
    if (synced) await within(eraseAccountFromDevice(accountId), SIGN_OUT_ERASE_WAIT_MS, undefined);
    await auth.signOut({ landing: synced ? "/welcome" : "/welcome?unsynced=1", waitMs: slow ? 300 : undefined });
  }, [accountId, auth, flush]);

  const endAfterDeletion = useCallback(async () => {
    leaving.current = true;
    setPhase("leaving");
    coordinator.current?.stop();
    coordinator.current = null;
    deactivateAccount();
    await eraseAccountFromDevice(accountId);
    discardSafetyCopies(accountId);
    await auth.signOut();
  }, [accountId, auth]);

  const dismissConflicts = useCallback(() => {
    clearConflicts(accountId);
    setConflicts([]);
  }, [accountId]);
  const syncNow = useCallback(() => coordinator.current?.syncNow(), []);
  const act = useCallback((action: SyncAction) => coordinator.current?.act(action), []);

  const value = useMemo<AccountContextValue>(
    () => ({ accountId, mode, user, syncNow, act, flush, signOut, endAfterDeletion, dismissConflicts }),
    [accountId, mode, user, syncNow, act, flush, signOut, endAfterDeletion, dismissConflicts],
  );
  const status = useMemo<SyncStatusValue>(() => ({ sync, conflicts }), [sync, conflicts]);
  return { phase, value, status };
}
