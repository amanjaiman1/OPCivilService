"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import type { AccountMode } from "@/lib/account/session";
import { useAccountUpdates, usePlatformUpdates } from "@/lib/platform/live-updates";
import { createFeaturesSource, fetchMyFeatures, FEATURES_BY_BUILD, FEATURES_OFF, type FeaturesSource, type FeaturesState, type RuntimeFeatures } from "@/lib/runtime-features";
import { supabase } from "@/lib/supabase";

/* ════════════════════════════════════════════════════════════════
   RUNTIME CONTROLS — in the app
   One per account session (the app shell keys it by account). For a
   signed-in account it asks the server for the account's controls
   (lib/runtime-features.ts): once as the app opens, again when the app
   comes back on screen (at most once a minute), when the device comes
   back online, the moment a Platform setting or the account's role
   changes (live updates), and whenever Echo opens or is about to save
   (`refresh`, forced). Nothing asks on a timer.

   The demo and a local-only account have no server to ask: what the
   build offers is what they get (`server: false`).
   ════════════════════════════════════════════════════════════════ */

export interface RuntimeFeaturesValue {
  features: RuntimeFeatures;
  /** An answer has arrived. Until then a signed-in account gets nothing. */
  known: boolean;
  /** The server decides these (a signed-in account); false: the build does (the demo, a local-only account). */
  server: boolean;
  /** Asks the server again. `force`: whatever the last answer's age. */
  refresh: (options?: { force?: boolean }) => Promise<FeaturesState>;
}

const BUILD_STATE: FeaturesState = { features: FEATURES_BY_BUILD, known: true, checkedAt: null };
const OFF_STATE: FeaturesState = { features: FEATURES_OFF, known: false, checkedAt: null };
const noSubscribe = () => () => undefined;

const RuntimeFeaturesContext = createContext<RuntimeFeaturesValue>({
  features: FEATURES_OFF,
  known: false,
  server: true,
  refresh: async () => OFF_STATE,
});

/** The account's runtime controls. Outside a provider: everything off. */
export const useRuntimeFeatures = () => useContext(RuntimeFeaturesContext);

export function RuntimeFeaturesProvider({ accountId, mode, userId, children }: { accountId: string | null; mode: AccountMode; userId: string | null; children: React.ReactNode }) {
  const server = mode === "cloud";
  const source = useMemo<FeaturesSource | null>(() => {
    if (!server || !accountId || !supabase) return null;
    const client = supabase;
    return createFeaturesSource({ fetch: () => fetchMyFeatures(client) });
    // One source per account: the shell keys this provider by account too.
  }, [server, accountId]);

  const state = useSyncExternalStore(
    source ? source.subscribe : noSubscribe,
    () => (source ? source.get() : server ? OFF_STATE : BUILD_STATE),
    () => (server ? OFF_STATE : BUILD_STATE),
  );

  useEffect(() => {
    if (!source) return;
    void source.refresh({ force: true });
    const onVisible = () => {
      if (document.visibilityState === "visible") void source.refresh();
    };
    const onOnline = () => void source.refresh({ force: true });
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      source.stop();
    };
  }, [source]);

  // A setting changed, or this account's role did (the staff cohort): ask again now.
  usePlatformUpdates(["features"], () => void source?.refresh({ force: true }), Boolean(source));
  useAccountUpdates(source ? userId : null, ["role"], () => void source?.refresh({ force: true }), Boolean(source));

  const value = useMemo<RuntimeFeaturesValue>(
    () => ({
      features: state.features,
      known: state.known,
      server,
      refresh: (options) => (source ? source.refresh(options) : Promise.resolve(server ? OFF_STATE : BUILD_STATE)),
    }),
    [state, server, source],
  );
  return <RuntimeFeaturesContext.Provider value={value}>{children}</RuntimeFeaturesContext.Provider>;
}
