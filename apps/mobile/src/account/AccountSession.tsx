/*
 * One account's session on this phone (the web's AccountSession,
 * components/account/account-session.tsx): the shared controller
 * (lib/account/session-controller.ts) with the phone's events, and the
 * screen for each state. Mounted once per account, keyed by its id, so
 * switching accounts unmounts every page and form of the previous one.
 *
 * The phone's events: coming back to the foreground looks for another
 * device's changes, as a browser tab's focus does. There are no other tabs
 * to hear from, and the sync engine retries by itself when the network
 * returns.
 */
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { AppState } from "react-native";
import type { StoredAccountMode } from "@/lib/account/session";
import {
  useAccountSessionController,
  type AccountContextValue,
  type SessionPlatform,
  type SyncStatusValue,
} from "@/lib/account/session-controller";
import { readCloudSnapshot } from "@/lib/store";
import type { Snapshot } from "@/lib/sync/engine";
import { isBlankSnapshot } from "@/lib/sync/integrity";
import { useAuth, type AccountUser } from "./AuthProvider";
import { BootScreen, OutdatedScreen, RecoveryScreen, UnverifiedScreen } from "./screens";

const AccountContext = createContext<AccountContextValue | null>(null);
const SyncStatusContext = createContext<SyncStatusValue | null>(null);

const PHONE: SessionPlatform = {
  isOnScreen: () => AppState.currentState === "active",
  onForeground(callback) {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") callback();
    });
    return () => sub.remove();
  },
};

export function AccountSession({ accountId, mode, user, children }: { accountId: string; mode: StoredAccountMode; user: AccountUser | null; children: ReactNode }) {
  const auth = useAuth();
  const { phase, value, status } = useAccountSessionController({ accountId, mode, user, auth, platform: PHONE });
  const { act, signOut } = value;
  const { sync } = status;

  if (phase === "leaving") return <BootScreen label="Signing out…" />;
  if (phase === "loading") return <BootScreen label="Loading your chronicle…" />;
  if (phase === "unavailable") {
    return <UnverifiedScreen error={sync.error} onRetry={() => act({ kind: "retry" })} onSignOut={mode === "cloud" ? () => void auth.signOut() : undefined} />;
  }
  if (phase === "outdated") return <OutdatedScreen onRetry={() => act({ kind: "retry" })} />;

  return (
    <AccountContext.Provider value={value}>
      <SyncStatusContext.Provider value={status}>
        {phase === "recovery" ? (
          <RecoveryScreen
            reason={sync.recovery ?? "unrecognised"}
            error={sync.error}
            deviceHasData={!isBlankSnapshot(readCloudSnapshot() as unknown as Snapshot)}
            onRetry={() => act({ kind: "retry" })}
            onInitialise={(intent) => act({ kind: "initialise", intent })}
            onSignOut={() => void signOut()}
          />
        ) : (
          children
        )}
      </SyncStatusContext.Provider>
    </AccountContext.Provider>
  );
}

/**
 * An account context with no account behind it: the demo's sample account
 * in development and preview builds. Pages read it as they read a real one;
 * nothing in it can sync, save or sign anyone out.
 */
export function StaticAccountProvider({ value, status, children }: { value: AccountContextValue; status: SyncStatusValue; children: ReactNode }) {
  return (
    <AccountContext.Provider value={value}>
      <SyncStatusContext.Provider value={status}>{children}</SyncStatusContext.Provider>
    </AccountContext.Provider>
  );
}

export function useAccount(): AccountContextValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount must be used inside an <AccountSession>");
  return ctx;
}

/** The sync status and recorded clashes. Re-renders on every save: read it only where it's shown. */
export function useSyncStatus(): SyncStatusValue {
  const ctx = useContext(SyncStatusContext);
  if (!ctx) throw new Error("useSyncStatus must be used inside an <AccountSession>");
  return ctx;
}

/** The demo's session: no account, nothing synced, and leaving it does nothing here. */
export function useDemoSession(): { value: AccountContextValue; status: SyncStatusValue } {
  return useMemo(
    () => ({
      value: {
        accountId: "demo",
        mode: "demo" as const,
        user: null,
        syncNow: () => {},
        act: () => {},
        flush: async () => false,
        signOut: async () => {},
        endAfterDeletion: async () => {},
        dismissConflicts: () => {},
      },
      status: {
        sync: { status: "idle", pending: false, lastSyncedAt: null, error: null, errorKind: null, hold: null, recovery: null, baseVersion: null, role: "local" },
        conflicts: [],
      },
    }),
    [],
  );
}
