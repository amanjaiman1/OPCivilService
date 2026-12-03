"use client";

import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AccountMode } from "@/lib/account/session";
import type { AccountHostOptions } from "./account-host";
import { EchoController, type EchoViewState } from "./controller";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the account's runtime in the page
   Loaded the first time Echo is opened. It holds the controller (the
   account runtime over the demo host, and the voice session) for as
   long as the account is signed in here, so closing the workspace and
   opening it again finds a draft where it was. It keeps the rules that
   outlive the workspace: the page hiding pauses a recording and the
   page going cancels it, so nothing ever listens in the background;
   unmounting (an account change, signing out) disposes everything.
   ════════════════════════════════════════════════════════════════ */

const loadWorkspace = () => import("./echo-workspace");
const Workspace = lazy(() => loadWorkspace().then((m) => ({ default: m.EchoWorkspace })));

interface EchoInternals {
  controller: EchoController;
  mode: AccountMode;
  focusActive: boolean;
  close: () => void;
  /** A signed-in account's runtime controls have Echo off just now: the draft stays, nothing can be saved. */
  paused: boolean;
  /** Echo is on but saving isn't (a signed-in account): it shows what it would change, and Save waits. */
  savePaused: boolean;
  /** The inputs offered now: the build's voice, and for a signed-in account the runtime controls. */
  inputs: { typed: boolean; voice: boolean };
}

const InternalContext = createContext<EchoInternals | null>(null);

export function useEchoInternals(): EchoInternals {
  const ctx = useContext(InternalContext);
  if (!ctx) throw new Error("The Echo workspace needs the Echo runtime");
  return ctx;
}

export function useEchoState(controller: EchoController): EchoViewState {
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
}

export function EchoRuntime({
  mode,
  opened,
  onClose,
  focusActive,
  account,
  paused = false,
  savePaused = false,
  inputs = { typed: true, voice: true },
}: {
  mode: AccountMode;
  opened: { opener: HTMLElement | null } | null;
  onClose: () => void;
  focusActive: boolean;
  account?: Omit<AccountHostOptions, "mode" | "permissions" | "generation" | "clock">;
  paused?: boolean;
  savePaused?: boolean;
  inputs?: { typed: boolean; voice: boolean };
}) {
  const modeRef = useRef(mode);
  modeRef.current = mode;
  // One controller for the account session: a signed-in account's host, or the demo's.
  const [controller] = useState(() => new EchoController({ mode: () => modeRef.current, ...(account ? { account } : {}) }));
  useEffect(() => () => controller.dispose(), [controller]);

  // No listening in the background: a hidden page pauses, a page going away cancels.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") controller.hidden(false);
    };
    const onHide = () => controller.hidden(true);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onHide);
    };
  }, [controller]);

  // Closing the workspace turns the microphone off, whatever it was doing.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (opened) wasOpen.current = true;
    else if (wasOpen.current) {
      wasOpen.current = false;
      controller.closed();
    }
  }, [opened, controller]);

  return (
    <InternalContext.Provider value={{ controller, mode, focusActive, close: onClose, paused, savePaused, inputs }}>
      {opened && (
        <Suspense fallback={<p className="sr-only" role="status">Opening Echo</p>}>
          <Workspace returnFocus={opened.opener} />
        </Suspense>
      )}
    </InternalContext.Provider>
  );
}
