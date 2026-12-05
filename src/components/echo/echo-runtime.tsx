"use client";

import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useStore, type StoreApi } from "zustand";
import type { AccountMode } from "@/lib/account/session";
import { useChronicle } from "@/lib/store";
import { useWorkHold, type WorkHold } from "@/lib/work-in-progress";
import type { AccountHostOptions } from "./account-host";
import { EchoController, draftOf, type EchoViewState } from "./controller";
import type { SampleRecords } from "./sample-host";
import type { EchoLaunchRequest } from "@/lib/echo-launch";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the account's runtime in the page
   Loaded the first time Echo is opened. It holds the controller (the
   account runtime over the demo host, and the voice session) for as
   long as the account is signed in here, so closing the workspace and
   opening it again finds a draft where it was. It keeps the rules that
   outlive the workspace: the page hiding pauses a recording and the
   page going cancels it, so nothing ever listens in the background;
   unmounting (an account change, signing out) disposes everything.

   Project ONE: Echo is also shown inside Your day (Daily Capture),
   which renders the same stages with this runtime's controller (the
   handle below), not a second Echo. Shown there or in its own dialog,
   never both; stopping either turns the microphone off. While Echo
   holds words that aren't saved, or is listening or saving, an app
   update waits (lib/work-in-progress.ts): none of that survives a
   reload, by design.
   ════════════════════════════════════════════════════════════════ */

const loadWorkspace = () => import("./echo-workspace");
const Workspace = lazy(() => loadWorkspace().then((m) => ({ default: m.EchoWorkspace })));

/** Saving held back by whoever shows Echo, with the reason: Your day's check of which day Echo writes to. */
export interface SaveGate {
  reason: string;
}

export interface EchoInternals {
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
  /** Shown inside Your day rather than in Echo's own dialog. */
  embedded?: boolean;
  /** Saving waits on this until it's null (Your day: a change for another day than the one open). */
  gate?: SaveGate | null;
}

/** What the runtime hands the app for showing Echo inside Your day: everything but the place it's shown in. */
export type EchoRuntimeHandle = Omit<EchoInternals, "close" | "embedded" | "gate">;

type RecordsState = ReturnType<SampleRecords["getState"]>;

const InternalContext = createContext<EchoInternals | null>(null);

export function useEchoInternals(): EchoInternals {
  const ctx = useContext(InternalContext);
  if (!ctx) throw new Error("The Echo workspace needs the Echo runtime");
  return ctx;
}

/** Echo's stages, shown somewhere other than its own dialog (Your day), on the account's one runtime. */
export function EchoInternalsProvider({ value, children }: { value: EchoInternals; children: React.ReactNode }) {
  return <InternalContext.Provider value={value}>{children}</InternalContext.Provider>;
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

/** What a reload would cut short in Echo, for an app update to wait on. Null when there's nothing. */
export function echoWork(state: EchoViewState): WorkHold | null {
  const v = state.voice.state;
  if (v === "recording" || v === "paused") return { kind: "busy", label: "Echo is listening" };
  if (v === "transcribing") return { kind: "busy", label: "Echo is writing out what you said" };
  if (v === "proposing") return { kind: "busy", label: "Echo is reading your words" };
  if (state.save?.phase === "saving" || v === "executing") return { kind: "busy", label: "Echo is saving" };
  if (state.engine.phase === "installing") return { kind: "busy", label: "Echo's voice is downloading" };
  const draft = draftOf(state);
  // Words and a review live in this tab's memory only: a reload would lose them.
  if (draft && !draft.applied && draft.transcript.trim()) return { kind: "busy", label: state.contract ? "Echo's changes are waiting for you to confirm or clear them" : "Your words for Echo aren't saved yet" };
  return null;
}

export function EchoRuntime({
  mode,
  opened,
  embedded = false,
  onHandle,
  onClose,
  focusActive,
  account,
  paused = false,
  savePaused = false,
  inputs = { typed: true, voice: true },
  sample,
  launch = null,
}: {
  mode: AccountMode;
  opened: { opener: HTMLElement | null } | null;
  /** Shown inside Your day (Project ONE). */
  embedded?: boolean;
  /** Told the runtime's handle once it exists (and null as it goes), for Your day to show Echo with. */
  onHandle?: (handle: EchoRuntimeHandle | null) => void;
  onClose: () => void;
  focusActive: boolean;
  account?: Omit<AccountHostOptions, "mode" | "permissions" | "generation" | "clock">;
  paused?: boolean;
  savePaused?: boolean;
  inputs?: { typed: boolean; voice: boolean };
  /** Discover's sample (echo-sample.tsx): its own records, never the account's. */
  sample?: { records: SampleRecords; alive: () => boolean; draft?: string };
  /** PROJECT NEXUS: where it was opened from. */
  launch?: EchoLaunchRequest | null;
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

  // PROJECT NEXUS: each opening says where it came from (a page, or the dock, which says nothing).
  useEffect(() => {
    if (opened) controller.setLaunch(launch);
  }, [opened, launch, controller]);

  // Closing the workspace (its dialog, or Echo inside Your day) turns the microphone off, whatever it was doing.
  const showing = Boolean(opened) || embedded;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (showing) wasOpen.current = true;
    else if (wasOpen.current) {
      wasOpen.current = false;
      controller.closed();
    }
  }, [showing, controller]);

  // An app update waits while Echo holds what a reload would lose (not for Discover's sample, which is a throwaway copy).
  const state = useEchoState(controller);
  useWorkHold("echo", sample ? null : echoWork(state));

  const handle = useMemo<EchoRuntimeHandle>(
    () => ({ controller, mode, focusActive, paused, savePaused, inputs, records, sample: Boolean(sample) }),
    [controller, mode, focusActive, paused, savePaused, inputs, records, sample],
  );
  useEffect(() => {
    onHandle?.(handle);
  }, [handle, onHandle]);
  useEffect(() => () => onHandle?.(null), [onHandle]);

  return (
    <InternalContext.Provider value={{ ...handle, close: onClose }}>
      {opened && (
        <Suspense fallback={<p className="sr-only" role="status">Opening Echo</p>}>
          <Workspace returnFocus={opened.opener} />
        </Suspense>
      )}
    </InternalContext.Provider>
  );
}
