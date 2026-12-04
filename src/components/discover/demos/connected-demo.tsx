"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { connectedEngine, type ConnectedDemoAction, type ConnectedDemoState } from "@/lib/discover/demos/connected";
import { cn } from "@/lib/utils";
import styles from "../discover.module.css";
import type { DemoProps } from "../demo-stage";
import { useDemoSession } from "./use-session";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "One entry, connected"
   The Daily Capture walkthrough's own outcome: one saved entry, and
   every module it changes, each link worked out by the walkthrough's
   engine from the rules that really run on save. "Record" here records
   in the sample only; each module's before turns into its after.
   ════════════════════════════════════════════════════════════════ */

const KIND: Record<string, string> = { automatic: "Automatic", conditional: "When you choose", derived: "Worked out", explicit: "When you tick it" };

export function ConnectedDemo({ id, owner }: DemoProps) {
  const { state, dispatch } = useDemoSession<ConnectedDemoState, ConnectedDemoAction>(id, "walkthrough-outcomes", connectedEngine, owner);
  if (!state) return null;
  const s = state;
  return (
    <div className="grid gap-4" data-testid="discover-connected" data-recorded={s.recorded ? "true" : "false"}>
      <div className={styles.panel}>
        <p className={styles.featureLabel}>{s.source.title}</p>
        <ul className="grid gap-1">
          {s.source.lines.map((l) => (
            <li key={l} className="font-semibold text-paper">
              {l}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          {s.recorded ? (
            <Button variant="outline" onClick={() => dispatch({ type: "reset" })}>
              <RotateCcw className="h-4 w-4" aria-hidden /> Back to before
            </Button>
          ) : (
            <Button onClick={() => dispatch({ type: "record" })} data-testid="discover-connected-record">
              Record the sample entry
            </Button>
          )}
        </div>
      </div>
      <div>
        <p className={styles.body} aria-live="polite">
          {s.recorded ? s.text : "Before the entry is recorded, each module shows what it holds now."}</p>
        <ul className={cn(styles.links, s.recorded && styles.recorded)}>
          {s.links.map((l, i) => (
            <li key={`${l.module}-${i}`} className={styles.linkCard} data-kind={l.kind}>
              <span className={styles.linkKind}>{KIND[l.kind] ?? l.kind}</span>
              <b>{l.module}</b>
              <span className={styles.linkValue}>
                {s.recorded ? (
                  <>
                    {l.before && (
                      <span className={styles.linkBefore}>
                        <span className="sr-only">was </span>
                        {l.before}
                      </span>
                    )}
                    <span className={styles.linkAfter}>
                      <span className="sr-only">now </span>
                      {l.after}
                    </span>
                  </>
                ) : (
                  <span>{l.before ?? "Not yet"}</span>
                )}
              </span>
              {s.recorded && <span className={styles.small}>{l.condition ? `${l.detail} Only ${l.condition}.` : l.detail}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
