"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { echoAvailable } from "./availability";
import { EchoRuntime } from "./echo-runtime";
import { createSampleRecords } from "./sample-host";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the sample for Discover's "Experience it"
   The real Echo workspace (FLOW's Tell → Review → Done), with the real
   engine, over Discover's sample host: a copy of the made-up sample
   account in memory (sample-host.ts). Typed only: the microphone and
   the speech model are never offered here. The person's own records
   are never read, and a confirmed change lands only in the copy.

   Discover loads this file with import(), and only when a student
   opens the sample, so nothing of Echo's engine reaches any other page
   (tests/echo-isolation.test.ts). Unmounting ends the sample: the
   controller is disposed and the copy is dropped.
   ════════════════════════════════════════════════════════════════ */

/** Whether this build may run the sample: only where it offers Echo to the demo (NEXT_PUBLIC_ECHO_MODE=demo or on). */
export function echoSampleRunnable(): boolean {
  return echoAvailable("demo");
}

export function EchoSample({ open, opener, onClose, draft }: { open: boolean; opener: HTMLElement | null; onClose: () => void; draft?: string }) {
  // One copy per sample: Discover remounts this (with a new key) to start over.
  const [records] = useState(() => createSampleRecords());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const sample = useMemo(() => ({ records, alive: () => alive.current, ...(draft ? { draft } : {}) }), [records, draft]);
  if (!echoSampleRunnable()) return null;
  return <EchoRuntime mode="demo" opened={open ? { opener } : null} onClose={onClose} focusActive={false} sample={sample} inputs={{ typed: true, voice: false }} />;
}

/** The records in the copy, for Discover to show what the sample now holds after a save. */
export type { SampleRecords } from "./sample-host";
