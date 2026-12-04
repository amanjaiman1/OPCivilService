"use client";

import { AudioLines, RotateCcw } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { Button } from "@/components/ui/button";
import styles from "../discover.module.css";
import type { DemoProps } from "../demo-stage";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "From a sentence to reviewed changes"
   The real Echo: its workspace (FLOW's Tell, Review and Done) and its
   engine, over Discover's sample host (components/echo/sample-host.ts),
   which holds a copy of the made-up sample account in memory. Typed
   only: no microphone, no model download. The person's own records
   are never read, and what they confirm lands only in the copy.

   This is the one way into Echo's sample (tests/echo-isolation.test.ts
   holds it to that): loaded with import() when the student presses
   "Try it", and gone, copy and all, when the sample ends.
   ════════════════════════════════════════════════════════════════ */

export const ECHO_SAMPLE_SENTENCE = "Today I studied two more hours of Polity, revised Parliament and drank another litre of water.";

const EchoSample = lazy(() => import("@/components/echo/echo-sample").then((m) => ({ default: m.EchoSample })));

export function EchoDemo(_props: DemoProps) {
  // Opened by "Try it" itself; closing keeps the copy, "Start over" makes a new one.
  const [open, setOpen] = useState(true);
  const [copy, setCopy] = useState(0);
  const [opener, setOpener] = useState<HTMLButtonElement | null>(null);
  return (
    <div className="grid gap-3" data-testid="discover-echo" data-open={open ? "true" : "false"}>
      <blockquote className={styles.quote}>“{ECHO_SAMPLE_SENTENCE}”</blockquote>
      <p className={styles.body}>Echo opens over this page with the sentence typed in. Change it if you like, review what Echo proposes, and confirm. Only the sample&apos;s copy of the records changes.</p>
      <div className="flex flex-wrap gap-2">
        {/* aria-disabled, not disabled: closing Echo returns focus here, and a disabled button can't take it. */}
        <Button ref={setOpener} onClick={() => setOpen(true)} aria-disabled={open} data-testid="discover-echo-open">
          <AudioLines className="h-4 w-4" aria-hidden /> {open ? "Echo is open" : "Open the sample again"}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setCopy((n) => n + 1);
            setOpen(true);
          }}
          data-testid="discover-echo-fresh"
        >
          <RotateCcw className="h-4 w-4" aria-hidden /> Start over with a fresh copy
        </Button>
      </div>
      <Suspense fallback={<p className="sr-only" role="status">Opening Echo</p>}>
        <EchoSample key={copy} open={open} opener={opener} onClose={() => setOpen(false)} draft={ECHO_SAMPLE_SENTENCE} />
      </Suspense>
    </div>
  );
}
