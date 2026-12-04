"use client";

import { RotateCcw } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { dockEngine, type DockDemoAction, type DockDemoState } from "@/lib/discover/demos/dock";
import { NEXT_CHAPTER_WHEEL } from "@/lib/radial-actions";
import type { WheelPosition } from "@/lib/radial-wheel";
import { cn } from "@/lib/utils";
import { DockReplica } from "../art";
import styles from "../discover.module.css";
import type { DemoProps } from "../demo-stage";
import { useDemoSession } from "./use-session";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "The dock and its wheel", "Personal note"
   The dock as The Next Chapter (#86 to #111) shipped it, which is what
   this release demonstrates: since Project ONE the real Crown opens
   Daily Capture itself and the wheel has its own button, so the copy
   keeps that release's words and wheel (lib/dock-today.ts
   `todayLabel`, lib/radial-actions.ts `NEXT_CHAPTER_WHEEL`) and says
   what changed since. A copy of the dock, drawn with the dock's own faces and capsule:
   Home, the Crown (Log today, and Logged once the sample's day is
   recorded) and Personal note, each playing its own arrival. The Crown
   opens a copy of the command wheel, laid out as the real one is (the
   centre logs an entry, Focus to the right, Help below, Echo to the
   left, the top kept for later). Choosing in the copy opens nothing:
   it says what the real one opens, and the sample's "Log entry" marks
   only the sample's day. The real wheel can't be used here: it stands
   over the whole page, beside the real dock.
   ════════════════════════════════════════════════════════════════ */

const PLACE: Record<DockDemoState["at"], string> = { home: "Home", diary: "Personal Diary", elsewhere: "another page" };
const SPOTS: Exclude<WheelPosition, "top">[] = ["center", "right", "bottom", "left"];

function Wheel({ id, onChoose, onClose }: { id: string; onChoose: (a: "capture" | "focus" | "echo" | "help") => void; onClose: () => void }) {
  return (
    <div
      id={id}
      role="group"
      aria-label="Command wheel, in the sample"
      className={cn(styles.wheel, styles.wheelOpen)}
      data-testid="discover-wheel"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        // The wheel closes first; a second Escape ends the sample.
        e.stopPropagation();
        onClose();
      }}
    >
      <svg viewBox="-120 -120 240 240" className={styles.wheelSvg} aria-hidden focusable="false">
        <circle r="118" className={styles.wheelDisc} />
        {[45, 135, 225, 315].map((deg) => (
          <line key={deg} x1={Math.cos((deg * Math.PI) / 180) * 46} y1={Math.sin((deg * Math.PI) / 180) * 46} x2={Math.cos((deg * Math.PI) / 180) * 117} y2={Math.sin((deg * Math.PI) / 180) * 117} className={styles.wheelCut} />
        ))}
        <circle r="44" className={styles.wheelHub} />
        {/* The top: kept for later, part of the wheel's shape, never a control. */}
        <circle cy="-82" r="3" className={styles.wheelReserved} />
      </svg>
      {SPOTS.map((spot) => {
        const def = NEXT_CHAPTER_WHEEL[spot];
        if (!def) return null;
        const Icon = def.icon;
        return (
          <button key={spot} type="button" className={styles.wheelButton} data-spot={spot} onClick={() => onChoose(def.id)} aria-label={`${def.ariaLabel}, in the sample`} data-testid={`discover-wheel-${def.id}`}>
            <Icon className="h-5 w-5" aria-hidden />
            {spot !== "center" && <span className={styles.wheelLabel}>{def.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

function DockSample({ id, owner, focus }: DemoProps & { focus: "wheel" | "note" }) {
  const { state, dispatch } = useDemoSession<DockDemoState, DockDemoAction>(id, "dock", dockEngine, owner);
  const wheelId = useId();
  if (!state) return null;
  const s = state;
  return (
    <div className={styles.dockDemo} data-testid="discover-dock" data-at={s.at} data-today={s.today} data-wheel={s.wheel ? "open" : "closed"}>
      <p className={styles.place} aria-live="polite" data-testid="discover-dock-place">
        You&apos;re on {PLACE[s.at]}
      </p>
      <p className={styles.small}>
        {focus === "note"
          ? "Tap Personal note to open the diary from any page, and Home to come back. Each plays its own arrival."
          : "Tap the Crown to open the wheel, then the pen in its centre to log the sample's day."}
      </p>
      <div className={styles.dockStage}>
        {s.wheel && <Wheel id={wheelId} onChoose={(a) => dispatch({ type: "choose", action: a })} onClose={() => dispatch({ type: "wheel", open: false })} />}
        <DockReplica
          at={s.at}
          today={s.today}
          wheelOpen={s.wheel}
          celebrating={s.celebrating}
          arrival={s.arrival}
          controls={{
            home: () => dispatch({ type: "go", to: "home" }),
            note: () => dispatch({ type: "go", to: "diary" }),
            crown: () => dispatch({ type: "wheel", open: !s.wheel }),
            crownLabel: `${s.label}, in the sample`,
            crownExpanded: s.wheel,
            wheelId: s.wheel ? wheelId : undefined,
          }}
        />
      </div>
      <p className={styles.notice} role="status" data-testid="discover-dock-message">
        {s.message ?? (s.today === "done" ? "The sample's day is logged: the Crown reads Logged." : "The Crown reads Log today until the day's entry is saved.")}
      </p>
      <p className={styles.small} data-testid="discover-dock-since">
        Since this release, the Crown opens Daily Capture in one press (Add entry), and the wheel opens from its own button beside the dock.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => dispatch({ type: "go", to: "elsewhere" })} data-testid="discover-dock-elsewhere">
          Go to another page
        </Button>
        <Button variant="subtle" size="sm" onClick={() => dispatch({ type: "reset" })}>
          <RotateCcw className="h-4 w-4" aria-hidden /> Start over
        </Button>
      </div>
    </div>
  );
}

export function DockDemo(props: DemoProps) {
  return <DockSample {...props} focus="wheel" />;
}

export function PersonalNoteDemo(props: DemoProps) {
  return <DockSample {...props} focus="note" />;
}
