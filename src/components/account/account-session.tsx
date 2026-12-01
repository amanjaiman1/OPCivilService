"use client";

import { createContext, useContext, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth, type AccountUser } from "@/components/auth/auth-provider";
import { readCloudSnapshot } from "@/lib/store";
import type { Snapshot } from "@/lib/sync/engine";
import { isBlankSnapshot } from "@/lib/sync/integrity";
import { registerBeforeUpdate } from "@/lib/pwa";
import { releasePushSubscription } from "@/lib/push";
import type { StoredAccountMode } from "@/lib/account/session";
import {
  useAccountSessionController,
  type AccountContextValue,
  type SessionPlatform,
  type SyncStatusValue,
} from "@/lib/account/session-controller";
import { BootScreen } from "./boot-screen";
import { OutdatedScreen, RecoveryScreen, SyncGuard, UnverifiedScreen } from "./sync-safety";

/* ════════════════════════════════════════════════════════════════
   THE SIGNED-IN SESSION
   Mounted once per account (keyed by its id), so switching accounts
   unmounts every page, form and cache of the previous one. Loading the
   account, syncing it, the hydration gate and signing out are shared with
   the native app (lib/account/session-controller.ts); this gives them the
   browser's events and draws each state.
   ════════════════════════════════════════════════════════════════ */

export { IDLE, type SyncView } from "@/lib/account/sync-label";
export { SIGN_OUT_SYNC_WAIT_MS, type AccountContextValue, type SyncStatusValue } from "@/lib/account/session-controller";

const AccountContext = createContext<AccountContextValue | null>(null);
const SyncStatusContext = createContext<SyncStatusValue | null>(null);

const visible = () => document.visibilityState === "visible";

/** A browser's events, as the session listens to them. */
function browserPlatform(prefetch: (path: string) => void): SessionPlatform {
  return {
    isOnScreen: visible,
    onForeground(callback) {
      window.addEventListener("focus", callback);
      document.addEventListener("visibilitychange", callback);
      return () => {
        window.removeEventListener("focus", callback);
        document.removeEventListener("visibilitychange", callback);
      };
    },
    onOnline(callback) {
      window.addEventListener("online", callback);
      return () => window.removeEventListener("online", callback);
    },
    onStoredElsewhere(key, callback) {
      const onStorage = (e: StorageEvent) => {
        if (e.key === key && e.newValue) callback();
      };
      window.addEventListener("storage", onStorage);
      return () => window.removeEventListener("storage", onStorage);
    },
    beforeUpdate: (flush) => registerBeforeUpdate(flush),
    releasePush: (token) => releasePushSubscription(token),
    prefetch,
  };
}

export function AccountSession({
  accountId,
  mode,
  user,
  children,
}: {
  accountId: string;
  mode: StoredAccountMode;
  user: AccountUser | null;
  children: React.ReactNode;
}) {
  const auth = useAuth();
  const router = useRouter();
  const platform = useMemo(() => browserPlatform((path) => router.prefetch(path)), [router]);
  const { phase, value, status } = useAccountSessionController({ accountId, mode, user, auth, platform });
  const { act, signOut } = value;
  const { sync } = status;

  if (phase === "leaving") return <BootScreen label="Signing out…" />;
  if (phase === "loading") return <BootScreen label="Loading your chronicle…" />;
  if (phase === "unavailable") {
    return (
      <UnverifiedScreen
        error={sync.error}
        onRetry={() => act({ kind: "retry" })}
        onSignOut={mode === "cloud" ? () => void auth.signOut() : undefined}
      />
    );
  }
  if (phase === "outdated") return <OutdatedScreen />;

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
          <>
            {children}
            <SyncGuard />
          </>
        )}
      </SyncStatusContext.Provider>
    </AccountContext.Provider>
  );
}

export function useAccount(): AccountContextValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount must be used within an AccountSession");
  return ctx;
}

/** The sync status and recorded clashes. Re-renders on every save: read it only where it's shown. */
export function useSyncStatus(): SyncStatusValue {
  const ctx = useContext(SyncStatusContext);
  if (!ctx) throw new Error("useSyncStatus must be used within an AccountSession");
  return ctx;
}

/**
 * An account context with no account behind it, for the interactive demo
 * (components/demo/demo-session.tsx): the pages read it exactly as they read
 * a real one, and nothing in it can sync, save or sign anyone out.
 */
export function StaticAccountProvider({
  value,
  status,
  children,
}: {
  value: AccountContextValue;
  status: SyncStatusValue;
  children: React.ReactNode;
}) {
  return (
    <AccountContext.Provider value={value}>
      <SyncStatusContext.Provider value={status}>{children}</SyncStatusContext.Provider>
    </AccountContext.Provider>
  );
}
