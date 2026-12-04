"use client";

import type { CSSProperties } from "react";
import { LiquidRipple, ThreeBody } from "@/components/ui/loaders";
import { loadersEngine, type LoadersDemoAction, type LoadersDemoState } from "@/lib/discover/demos/loaders";
import { cn } from "@/lib/utils";
import styles from "../discover.module.css";
import type { DemoProps } from "../demo-stage";
import { useDemoSession } from "./use-session";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "Waiting, done well"
   The real FLUID loaders (components/ui/loaders), as the app draws
   them: Liquid Ripple for the wait before any workspace exists,
   Three-Body for every other wait. Reduced motion and Reduce
   transparency are previewed on this element only, with the same
   rules the app uses, so the device's and the account's settings are
   untouched. "Still" stops the movement: the loaders keep their whole
   shape, as they do for anyone who asks for less motion.
   ════════════════════════════════════════════════════════════════ */

export function FluidDemo({ id, owner }: DemoProps) {
  const { state, dispatch } = useDemoSession<LoadersDemoState, LoadersDemoAction>(id, "loaders", loadersEngine, owner);
  if (!state) return null;
  const s = state;
  return (
    <div className="grid gap-4" data-testid="discover-fluid" data-variant={s.variant}>
      <div className={styles.examples} role="group" aria-label="Loader">
        {(
          [
            ["liquid-ripple", "Liquid Ripple"],
            ["three-body", "Three-Body"],
          ] as const
        ).map(([v, label]) => (
          <button key={v} type="button" className={styles.exampleChip} aria-pressed={s.variant === v} onClick={() => dispatch({ type: "show", variant: v })} data-testid={`discover-fluid-${v}`}>
            {label}
          </button>
        ))}
      </div>
      <div
        className={cn(styles.fluidStage, s.reducedMotion && styles.motionStill)}
        data-transparency={s.lite ? "reduced" : undefined}
        data-graphics={s.lite ? "lite" : undefined}
        role="img"
        aria-label={`${s.variant === "liquid-ripple" ? "Liquid Ripple" : "Three-Body"}${s.reducedMotion ? ", still" : ", moving"}`}
        data-testid="discover-fluid-stage"
      >
        {s.variant === "liquid-ripple" ? (
          <div style={{ "--fluid-ripple-size": "170px" } as CSSProperties}>
            <LiquidRipple />
          </div>
        ) : (
          <div className={styles.threeBodyBox}>
            <ThreeBody size="large" />
          </div>
        )}
      </div>
      <p className={styles.body}>{s.caption}</p>
      <div className="flex flex-wrap gap-4">
        <label className={styles.toggleRow}>
          <input type="checkbox" checked={s.reducedMotion} onChange={(e) => dispatch({ type: "reduced-motion", on: e.target.checked })} data-testid="discover-fluid-still" />
          Still, as with reduced motion
        </label>
        <label className={styles.toggleRow}>
          <input type="checkbox" checked={s.lite} onChange={(e) => dispatch({ type: "lite", on: e.target.checked })} />
          As with Reduce transparency
        </label>
      </div>
    </div>
  );
}
