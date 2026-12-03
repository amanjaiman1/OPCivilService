"use client";

import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "@/components/account/account-session";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useRuntimeFeatures } from "@/components/features/runtime-features";
import { hasOpenOverlay } from "@/components/ui/modal";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { canAccessFeature } from "@/lib/features";
import { useHasHydrated } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { deviceLabel } from "@/lib/sync/device";
import type { AccountHostOptions } from "./account-host";
import { echoAvailable, echoRuntimeBase, echoVoiceOffered } from "./availability";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the provider
   One per account (the app shell keys it by account), above every page.
   This part is all that every page loads: whether Echo is offered here,
   and the way the dock's left sector opens it. Echo's engine, the
   workspace and anything to do with speech load only when it's opened,
   and the speech runtime only when the person chooses voice; the
   microphone and the model download only on their own buttons.

   Echo and Focus are independent: nothing here reads, starts or
   changes a Focus session. The shell tells Echo whether one is going
   (`focusActive`), only so its workspace can mention it.

   For a signed-in account the build offering Echo isn't enough: the
   account's runtime controls (Admin Center) must say yes too, and are
   asked again each time the workspace opens. Turned off while the
   workspace is open, it stays open with its draft and says that
   saving is paused; the dock no longer offers it once it closes.
   ════════════════════════════════════════════════════════════════ */

const loadRuntime = () => import("./echo-runtime");
const Runtime = lazy(() => loadRuntime().then((m) => ({ default: m.EchoRuntime })));

/** What this build offers, from Echo's own switches (availability.ts), for pages that explain Echo without opening it. */
export interface EchoOffer {
  /** echoAvailable(mode): the build offers the workspace to this kind of account. */
  workspace: boolean;
  /** echoAvailable("cloud"): the build offers Echo to signed-in accounts at all. */
  forAccounts: boolean;
  /** echoAvailable("demo"): the build offers Echo on made-up sample records (the demo, Discover's sample). */
  demo: boolean;
  /** echoVoiceOffered(), with a speech runtime built. */
  voice: boolean;
}

interface EchoContextValue {
  available: boolean;
  /** The workspace is open: in-app campaigns wait. */
  busy: boolean;
  open: () => void;
  prepare: () => void;
  offer: EchoOffer;
}

const NO_OFFER: EchoOffer = { workspace: false, forAccounts: false, demo: false, voice: false };

const EchoContext = createContext<EchoContextValue>({ available: false, busy: false, open: () => {}, prepare: () => {}, offer: NO_OFFER });

export const useEcho = () => useContext(EchoContext);

export function EchoProvider({ focusActive = false, children }: { focusActive?: boolean; children: React.ReactNode }) {
  const { accountId, mode, syncAndWait, exclusive } = useAccount();
  const access = useFeatureAccess();
  const hydrated = useHasHydrated();
  const { isOpen: walkthroughOpen } = useWalkthrough();
  const runtime = useRuntimeFeatures();
  // What this build offers this kind of account, and what this account may open.
  const built = hydrated && Boolean(accountId) && echoAvailable(mode) && canAccessFeature(access, "echo");
  // The inputs offered now: the build's voice, and for a signed-in account its runtime controls.
  const inputs = useMemo(
    () => ({
      typed: mode !== "cloud" || runtime.features.echo.typed,
      voice: echoVoiceOffered() && (mode !== "cloud" || runtime.features.echo.voice),
    }),
    [mode, runtime.features.echo.typed, runtime.features.echo.voice],
  );
  // A signed-in account also needs its runtime controls' yes, with at least one input this build can offer; the demo follows the build.
  const allowed = mode !== "cloud" || (runtime.known && runtime.features.echo.workspace && (inputs.typed || inputs.voice));
  const available = built && allowed;
  // What the account host reads at each step: the newest answer, through a ref.
  const featuresRef = useRef(runtime);
  featuresRef.current = runtime;
  const account = useMemo<Omit<AccountHostOptions, "mode" | "permissions" | "generation" | "clock"> | undefined>(
    () =>
      mode === "cloud" && supabase && accountId
        ? {
            accountId,
            features: () => ({ features: featuresRef.current.features, known: featuresRef.current.known, checkedAt: null }),
            refreshFeatures: () => featuresRef.current.refresh({ force: true }),
            sync: { syncAndWait, exclusive },
            client: supabase,
            device: deviceLabel,
          }
        : undefined,
    [mode, accountId, syncAndWait, exclusive],
  );
  const pathname = usePathname();

  const [opened, setOpened] = useState<{ opener: HTMLElement | null } | null>(null);
  // Mounted from the first opening on, so a draft survives closing and opening again.
  const [wanted, setWanted] = useState(false);
  const openedRef = useRef(opened);
  openedRef.current = opened;

  const prepare = useCallback(() => void loadRuntime().catch(() => undefined), []);
  const open = useCallback(() => {
    if (!available || openedRef.current || walkthroughOpen || hasOpenOverlay()) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setWanted(true);
    setOpened({ opener });
    // The controls as they are now, each time it opens (the review then shows what's paused).
    if (mode === "cloud") void featuresRef.current.refresh({ force: true });
  }, [available, walkthroughOpen, mode]);
  const close = useCallback(() => setOpened(null), []);
  // Another page closes it (and with it any recording); so does the build or the account no longer offering it.
  useEffect(() => setOpened(null), [pathname]);
  useEffect(() => {
    if (!built) setOpened(null);
  }, [built]);

  const offer = useMemo<EchoOffer>(() => ({ workspace: echoAvailable(mode), forAccounts: echoAvailable("cloud"), demo: echoAvailable("demo"), voice: echoVoiceOffered() && echoRuntimeBase() !== "" }), [mode]);
  const value = useMemo<EchoContextValue>(() => ({ available, busy: available && opened !== null, open, prepare, offer }), [available, opened, open, prepare, offer]);

  return (
    <EchoContext.Provider value={value}>
      {children}
      {built && wanted && (
        <Suspense fallback={opened ? <p className="sr-only" role="status">Opening Echo</p> : null}>
          <Runtime
            mode={mode}
            opened={opened}
            onClose={close}
            focusActive={focusActive}
            account={account}
            paused={!allowed}
            savePaused={mode === "cloud" && !runtime.features.echo.execution}
            inputs={inputs}
          />
        </Suspense>
      )}
    </EchoContext.Provider>
  );
}

/** For what gives way to Echo's workspace (in-app campaigns): whether it's open. */
export function EchoBusy({ children }: { children: (busy: boolean) => React.ReactNode }) {
  return <>{children(useEcho().busy)}</>;
}
