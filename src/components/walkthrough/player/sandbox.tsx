"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { DemoPatch, DemoValue, DemoValues } from "@/lib/walkthroughs/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the sandbox
   The isolated world a lesson runs in. Replicas of the real forms read
   their values from here; Show me's pointer and Let me try's controls
   write to here; nothing else. There is deliberately no path from this
   context to the store, the sync engine, Storage, the network or push,
   so a lesson cannot create, change or delete any real record, send a
   notification or upload anything, whatever the student types or
   presses. tests/walkthrough-isolation checks that the sandbox and
   everything that renders over it import none of those.

   It holds a flat map of values keyed by field id, which control the
   virtual pointer is touching (for the spotlight), and whether a
   simulated save has happened. Closing a lesson throws it away.
   ════════════════════════════════════════════════════════════════ */

interface SandboxValue {
  values: DemoValues;
  /** The `data-demo` id the pointer is on, for the spotlight. */
  active: string | null;
  /** True once a demonstration's save has run, so the replica can show it done. */
  saved: boolean;
}

interface SandboxApi extends SandboxValue {
  set: (patch: DemoPatch) => void;
  setActive: (id: string | null) => void;
  setSaved: (saved: boolean) => void;
  /** Reset to a fresh set of values (a step's start, a replay, starting a practice again). */
  reset: (values: DemoValues) => void;
  get: (id: string) => DemoValue | undefined;
  /** Every value as it stands now, for a practice step's check. */
  snapshot: () => DemoValues;
}

const SandboxContext = createContext<SandboxApi | null>(null);

export function SandboxProvider({ initial, children }: { initial: DemoValues; children: React.ReactNode }) {
  const [state, setState] = useState<SandboxValue>({ values: initial, active: null, saved: false });
  // A ref so a timeline or a check can read the latest values without re-subscribing.
  const ref = useRef(state);
  ref.current = state;

  const set = useCallback((patch: DemoPatch) => {
    setState((s) => {
      const next = { ...s, values: { ...s.values, ...patch } };
      ref.current = next;
      return next;
    });
  }, []);
  const setActive = useCallback((id: string | null) => setState((s) => (s.active === id ? s : { ...s, active: id })), []);
  const setSaved = useCallback((saved: boolean) => setState((s) => (s.saved === saved ? s : { ...s, saved })), []);
  const reset = useCallback((values: DemoValues) => {
    const next = { values, active: null, saved: false };
    ref.current = next;
    setState(next);
  }, []);
  const get = useCallback((id: string) => ref.current.values[id], []);
  const snapshot = useCallback(() => ref.current.values, []);

  const api = useMemo<SandboxApi>(() => ({ ...state, set, setActive, setSaved, reset, get, snapshot }), [state, set, setActive, setSaved, reset, get, snapshot]);
  return <SandboxContext.Provider value={api}>{children}</SandboxContext.Provider>;
}

export function useSandbox(): SandboxApi {
  const ctx = useContext(SandboxContext);
  if (!ctx) throw new Error("useSandbox must be used within a SandboxProvider");
  return ctx;
}
