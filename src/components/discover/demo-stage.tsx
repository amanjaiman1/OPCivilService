"use client";

import { FlaskConical, Play, X } from "lucide-react";
import { Component, lazy, Suspense, useRef, type ComponentType, type ReactNode } from "react";
import { useAccount } from "@/components/account/account-session";
import { useEchoOffer } from "@/components/layout/use-radial-actions";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/loaders";
import { demonstration, demonstrationRunnable, type DemonstrationDefinition } from "@/lib/discover/demonstrations";
import { cn } from "@/lib/utils";
import styles from "./discover.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "Experience it"
   Each registered demonstration, as a card: what it lets you try, and
   "Try it". Its code loads only then, with import(), from the one
   table below (a demonstration id to a component); an id that isn't
   registered, or isn't in the table, has nothing to load. One sample
   runs at a time: opening another ends the first, and ending one
   (its button, or Escape inside it) drops everything it held.

   Every sample is marked as one ("Sample · nothing is kept"), and the
   real feature's buttons stay outside it, under "Use it yourself".
   Where this build can't run a sample (Echo's, without Echo for the
   demo), the card explains it still, in words, instead.
   ════════════════════════════════════════════════════════════════ */

export interface DemoProps {
  id: string;
  /** The account the sample was opened under; a sample for another account ends itself. */
  owner: string | null;
  onEnd: () => void;
}

type Loader = () => Promise<{ default: ComponentType<DemoProps> }>;

const LOADERS: Record<string, Loader> = {
  "echo-instruction-to-proposal": () => import("./demos/echo-demo").then((m) => ({ default: m.EchoDemo })),
  "focus-session-preview": () => import("./demos/focus-demo").then((m) => ({ default: m.FocusDemo })),
  "intent-goal": () => import("./demos/intent-demo").then((m) => ({ default: m.IntentGoalDemo })),
  "intent-habit": () => import("./demos/intent-demo").then((m) => ({ default: m.IntentHabitDemo })),
  "solace-diary-writing": () => import("./demos/diary-demo").then((m) => ({ default: m.DiaryDemo })),
  "personal-note-navigation": () => import("./demos/dock-demo").then((m) => ({ default: m.PersonalNoteDemo })),
  "dock-interaction": () => import("./demos/dock-demo").then((m) => ({ default: m.DockDemo })),
  "appearance-preview": () => import("./demos/appearance-demo").then((m) => ({ default: m.AppearanceDemo })),
  "daily-capture-connected": () => import("./demos/connected-demo").then((m) => ({ default: m.ConnectedDemo })),
  "fluid-loaders": () => import("./demos/fluid-demo").then((m) => ({ default: m.FluidDemo })),
  "responsive-walkthrough": () => import("./demos/phone-evidence").then((m) => ({ default: m.PhoneEvidence })),
};

const LAZY = new Map<string, ComponentType<DemoProps>>();
function lazyDemo(id: string): ComponentType<DemoProps> | null {
  const load = LOADERS[id];
  if (!load || !demonstration(id)) return null;
  let c = LAZY.get(id);
  if (!c) {
    c = lazy(load);
    LAZY.set(id, c);
  }
  return c;
}

/** The ids this table can run: a test holds it to the registry. */
export const STAGED_DEMONSTRATIONS = Object.keys(LOADERS);

/** What a card says where the sample can't run here: how it works, in words, with nothing to run. */
const STILL: Record<string, string[]> = {
  "echo-instruction-to-proposal": [
    "Tell: you type how your day went, in a sentence.",
    "Review: Echo shows every change it would make, record by record, for you to check.",
    "Done: only what you confirm is saved, and the page says exactly what was.",
  ],
};

class DemoBoundary extends Component<{ children: ReactNode; onRetry: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className={styles.notice} role="alert">
        This sample couldn&apos;t open. Check your connection, then try again.
        <div className="mt-3">
          <Button size="sm" variant="outline" onClick={() => this.setState({ failed: false }, this.props.onRetry)}>
            Try again
          </Button>
        </div>
      </div>
    );
  }
}

function DemoCard({ def, open, onOpen, onClose }: { def: DemonstrationDefinition; open: boolean; onOpen: () => void; onClose: () => void }) {
  const { accountId } = useAccount();
  const offer = useEchoOffer();
  const opener = useRef<HTMLButtonElement>(null);
  const runnable = demonstrationRunnable(def, { echoDemoHost: offer.demo });
  const Demo = runnable ? lazyDemo(def.id) : null;
  const titleId = `demo-${def.id}-title`;
  const end = () => {
    onClose();
    // Back to where the sample was started.
    window.requestAnimationFrame(() => opener.current?.focus());
  };
  return (
    <article
      className={cn(styles.demo, open && styles.demoOpen)}
      aria-labelledby={titleId}
      data-sample={def.id}
      data-sample-stage=""
      data-open={open ? "true" : "false"}
      data-testid={`discover-demo-${def.id}`}
      onKeyDown={(e) => {
        // Only keys pressed in the card itself: a dialog a sample opens (Echo's) reaches here through its portal, and closes itself.
        if (e.key !== "Escape" || !open || !e.currentTarget.contains(e.target as Node)) return;
        e.stopPropagation();
        end();
      }}
    >
      <div className={styles.demoHead}>
        <div className="grid min-w-0 gap-1.5">
          <span className={styles.sample}>
            <FlaskConical className="h-3.5 w-3.5" aria-hidden /> Sample · nothing is kept
          </span>
          <h3 id={titleId} className={styles.demoTitle}>
            {def.title}
          </h3>
          <p className={styles.body}>{def.purpose}</p>
        </div>
        {Demo &&
          (open ? (
            <Button variant="outline" size="sm" onClick={end} data-testid={`discover-demo-end-${def.id}`}>
              <X className="h-4 w-4" aria-hidden /> End sample
            </Button>
          ) : (
            <Button ref={opener} onClick={onOpen} aria-describedby={titleId} data-testid={`discover-demo-start-${def.id}`}>
              <Play className="h-4 w-4" aria-hidden /> Try it
            </Button>
          ))}
      </div>
      {Demo && open && (
        <div className={styles.demoBody}>
          <DemoBoundary onRetry={onOpen}>
            <Suspense fallback={<LoadingState scope="section" label="Opening the sample" />}>
              <Demo id={def.id} owner={accountId} onEnd={end} />
            </Suspense>
          </DemoBoundary>
        </div>
      )}
      {!Demo && (
        <div className={styles.notice} data-testid={`discover-demo-still-${def.id}`}>
          <p className="font-semibold text-paper">Not in this version of DoOrDie yet. Here&apos;s how it works:</p>
          <ol className={styles.stillSteps}>
            {(STILL[def.id] ?? [def.purpose]).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
      )}
    </article>
  );
}

/** The chapter's samples. `open` is the one running, if any; the chapter holds it, so its actions can open one too. */
export function DemoShelf({ ids, open, onOpen }: { ids: readonly string[]; open: string | null; onOpen: (id: string | null) => void }) {
  const defs = ids.map((id) => demonstration(id)).filter((d): d is DemonstrationDefinition => Boolean(d));
  return (
    <div className={styles.demoShelf}>
      {defs.map((def) => (
        <DemoCard key={def.id} def={def} open={open === def.id} onOpen={() => onOpen(def.id)} onClose={() => onOpen(null)} />
      ))}
    </div>
  );
}
