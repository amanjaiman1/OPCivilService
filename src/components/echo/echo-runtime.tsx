"use client";

import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useStore, type StoreApi } from "zustand";
import type { AccountMode } from "@/lib/account/session";
import { useChronicle } from "@/lib/store";
import type { AccountHostOptions } from "./account-host";
import { EchoController, type EchoViewState } from "./controller";
import type { SampleRecords } from "./sample-host";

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
  /** Where the workspace reads records from: the app's store, or Discover's sample copy. */
  records: StoreApi<RecordsState>;
  /** Discover's sample: the workspace offers nothing that reaches beyond the copy (no walkthrough, which records the account's progress). */
  sample: boolean;
}

type RecordsState = ReturnType<SampleRecords["getState"]>;

const InternalContext = createContext<EchoInternals | null>(null);

export function useEchoInternals(): EchoInternals {
  const ctx = useContext(InternalContext);
  if (!ctx) throw new Error("The Echo workspace needs the Echo runtime");
  return ctx;
}

/**
 * The workspace's records: the app's store for the demo and a signed-in
 * account, Discover's sample copy for the sample. Every record the
 * workspace shows comes through here, so the sample never shows the
 * person's own subjects, books or journal.
 */
export function useEchoRecords<T>(selector: (s: RecordsState) => T): T {
  const ctx = useContext(InternalContext);
  return useStore(ctx?.records ?? (useChronicle as unknown as StoreApi<RecordsState>), selector);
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
  sample,
}: {
  mode: AccountMode;
  opened: { opener: HTMLElement | null } | null;
  onClose: () => void;
  focusActive: boolean;
  account?: Omit<AccountHostOptions, "mode" | "permissions" | "generation" | "clock">;
  paused?: boolean;
  savePaused?: boolean;
  inputs?: { typed: boolean; voice: boolean };
  /** Discover's sample (echo-sample.tsx): its own records, never the account's. */
  sample?: { records: SampleRecords; alive: () => boolean; draft?: string };
}) {
  const modeRef = useRef(mode);
  modeRef.current = mode;
  // One controller for the account session: a signed-in account's host, the demo's, or Discover's sample.
  const [controller] = useState(() => new EchoController({ mode: () => modeRef.current, ...(sample ? { sample } : account ? { account } : {}) }));
  const records = (sample?.records ?? useChronicle) as unknown as StoreApi<RecordsState>;
  useEffect(() => () => controller.dispose(), [controller]);
  // Discover's sample starts with its suggested words typed in, ready to review.
  const sampleDraft = sample?.draft;
  useEffect(() => {
    if (!sampleDraft) return;
    controller.choose("typed");
    controller.edit(sampleDraft);
  }, [controller, sampleDraft]);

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
    <InternalContext.Provider value={{ controller, mode, focusActive, close: onClose, paused, savePaused, inputs, records, sample: Boolean(sample) }}>
      {opened && (
        <Suspense fallback={<p className="sr-only" role="status">Opening Echo</p>}>
          <Workspace returnFocus={opened.opener} />
        </Suspense>
      )}
    </InternalContext.Provider>
  );
}
