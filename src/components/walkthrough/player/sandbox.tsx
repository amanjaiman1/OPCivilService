"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { DemoPatch, DemoValue, DemoValues } from "@/lib/walkthroughs/types";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the sandbox
   The isolated world a demonstration runs in. Replicas of the real
   forms read their values from here and the player's actions write to
   here; nothing else. There is deliberately no path from this context
   to the store, the sync engine, Storage, the network or push, so a
   demonstration cannot create, change or delete any real record, send a
   notification or upload anything. tests/walkthrough-isolation checks
   that the sandbox and the replicas import none of those.

   It holds a flat map of values keyed by field id, plus which control
   the virtual pointer is touching (for the focus ring) and whether a
   simulated save has happened.
   ════════════════════════════════════════════════════════════════ */

interface SandboxValue {
  values: DemoValues;
  /** The `data-demo` id the pointer is on, for the focus spotlight. */
  active: string | null;
  /** True once the demonstration's Save has run, so the replica can show it saved. */
  saved: boolean;
}

interface SandboxApi extends SandboxValue {
  set: (patch: DemoPatch) => void;
  setActive: (id: string | null) => void;
  setSaved: (saved: boolean) => void;
  /** Reset to a fresh set of values (replaying a scene or chapter). */
  reset: (values: DemoValues) => void;
  get: (id: string) => DemoValue | undefined;
}

const SandboxContext = createContext<SandboxApi | null>(null);

export function SandboxProvider({ initial, children }: { initial: DemoValues; children: React.ReactNode }) {
  const [state, setState] = useState<SandboxValue>({ values: initial, active: null, saved: false });
  // A ref so the player's timeline can read the latest values without re-subscribing.
  const ref = useRef(state);
  ref.current = state;

  const set = useCallback((patch: DemoPatch) => {
    setState((s) => ({ ...s, values: { ...s.values, ...patch } }));
  }, []);
  const setActive = useCallback((id: string | null) => setState((s) => (s.active === id ? s : { ...s, active: id })), []);
  const setSaved = useCallback((saved: boolean) => setState((s) => (s.saved === saved ? s : { ...s, saved })), []);
  const reset = useCallback((values: DemoValues) => setState({ values, active: null, saved: false }), []);
  const get = useCallback((id: string) => ref.current.values[id], []);

  const api = useMemo<SandboxApi>(
    () => ({ ...state, set, setActive, setSaved, reset, get }),
    [state, set, setActive, setSaved, reset, get],
  );
  return <SandboxContext.Provider value={api}>{children}</SandboxContext.Provider>;
}

export function useSandbox(): SandboxApi {
  const ctx = useContext(SandboxContext);
  if (!ctx) throw new Error("useSandbox must be used within a SandboxProvider");
  return ctx;
}

/** Read one field's value with a typed fallback. */
export function useDemoValue<T extends DemoValue>(id: string, fallback: T): T {
  const { values } = useSandbox();
  const v = values[id];
  return (v === undefined ? fallback : v) as T;
}

/** Whether the pointer is currently on a given control. */
export function useDemoActive(id: string): boolean {
  return useSandbox().active === id;
}
