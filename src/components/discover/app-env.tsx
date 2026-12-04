"use client";

import { useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAccount } from "@/components/account/account-session";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useRuntimeFeatures } from "@/components/features/runtime-features";
import { useEchoOffer, useRadialActions } from "@/components/layout/use-radial-actions";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import type { AccountMode } from "@/lib/account/session";
import { getActiveAccountId } from "@/lib/account/scope";
import type { AvailabilityContext } from "@/lib/discover/availability";
import { createProgressStore, type ProgressStore } from "@/lib/discover/progress";
import { focusAvailable } from "@/lib/focus/availability";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { DiscoverEnvProvider, type DiscoverEnv } from "./env";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the workspace inside the app
   Everything the workspace reads, from what the app already decides:

   - what this viewer can use: the account, its product features, Echo's
     and Focus's own switches and the runtime controls, collected into
     availability.ts's context. Admin Center permissions are never asked
     for: nothing in a student's Discover needs one, so `permissions`
     stays null and any staff-only feature reads as "for the DoOrDie team".
   - what the student has explored: one small record per release in the
     account's profile (`profile.discover`), through progress.ts's store,
     which writes only when the record changes and only for the account
     it belongs to. The demo keeps it in memory: it never reaches an
     account.
   - what a "Use it yourself" button does: the real opener, only on the
     student's click, and only when this account really has it.

   Stores live beside the page, not in it: the app remounts a page on
   every navigation (PageTransition), and the demo's memory has to
   outlast moving from one chapter to the next.
   ════════════════════════════════════════════════════════════════ */

const stores = new Map<string, ProgressStore>();

function storeFor(mode: AccountMode, accountId: string | null): ProgressStore {
  const key = `${mode}:${accountId ?? ""}`;
  let store = stores.get(key);
  if (!store) {
    store = createProgressStore({
      mode,
      accountId,
      activeAccount: getActiveAccountId,
      port: {
        read: () => useChronicle.getState().profile.discover,
        write: (records) => useChronicle.getState().updateProfile({ discover: records }),
      },
    });
    stores.set(key, store);
  }
  return store;
}

export function AppDiscoverEnv({ children }: { children: React.ReactNode }) {
  const { accountId, mode } = useAccount();
  const access = useFeatureAccess();
  const runtime = useRuntimeFeatures();
  const echo = useEchoOffer();
  const placed = useRadialActions();
  const walkthrough = useWalkthrough();
  const router = useRouter();
  const pathname = usePathname() ?? "/discover";
  const hydrated = useHasHydrated();
  // Another device's progress arrives with sync: the records changing is what makes the pages read them again.
  const records = useChronicle((s) => s.profile.discover);

  const availability = useMemo<AvailabilityContext>(
    () => ({
      viewer: mode === "demo" ? "demo" : "student",
      mode,
      accountId,
      access,
      runtime: { features: runtime.features, known: runtime.known, server: runtime.server },
      build: { echoWorkspace: echo.workspace, echoForAccounts: echo.forAccounts, echoVoice: echo.voice, focus: focusAvailable(mode), focusForAccounts: focusAvailable("cloud") },
      // Discover never probes a device: Echo's voice reads "depends on your device" until Echo itself has looked.
      device: { echoVoice: "unknown" },
      permissions: null,
    }),
    [mode, accountId, access, runtime.features, runtime.known, runtime.server, echo],
  );

  const store = storeFor(mode, accountId);
  const env = useMemo<DiscoverEnv>(
    () => ({
      mode,
      accountId,
      preview: false,
      availability,
      progress: { store, hydrated, version: records },
      openers: placed,
      openWalkthrough: walkthrough.open,
      echoDemoHost: echo.demo,
      navigate: (href) => router.push(href),
      pathname,
    }),
    [mode, accountId, availability, store, hydrated, records, placed, walkthrough.open, echo.demo, router, pathname],
  );
  return <DiscoverEnvProvider value={env}>{children}</DiscoverEnvProvider>;
}
