"use client";

import { createContext, forwardRef, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import styles from "./echo.module.css";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · LUCID FLOW — one workspace, in motion
   Echo's home and its views (recording, planning, progress, a goal,
   corrections, History) are one surface. When a starting action is
   pressed, the view it opens grows out of that action; going back, the
   home settles in again. Each change of view is one entrance of
   transform and opacity (no layout animation, no delay before the
   content is there): 300 ms from an action, 240 ms otherwise. The view
   it replaces goes at once, so two views are never on screen (or in
   the page) together. With reduced motion every change is immediate.

   The entrance is a CSS animation of transform and opacity
   (echo.module.css, .flowEnter): the browser runs it on the compositor
   from the first frame the view is painted, so rendering work in the
   view can neither delay it nor keep the view invisible.

   Stages inside the flow (the words, the review, the outcome) keep
   their own entrance (components/flow/stage.tsx); the surface moves
   only when the view itself changes.
   ════════════════════════════════════════════════════════════════ */

type Origin = { x: number; y: number; at: number };
interface FlowOrigin {
  /** The control a view is opened from: the next view grows out of it. */
  mark: (el: Element | null) => void;
  /** The origin, once, for the view mounting now (stale after 1.5 s: a view opened later didn't come from it). */
  take: () => Origin | null;
}

const OriginContext = createContext<FlowOrigin | null>(null);

export function FlowOriginProvider({ children }: { children: ReactNode }) {
  const origin = useRef<Origin | null>(null);
  const value = useMemo<FlowOrigin>(
    () => ({
      mark: (el) => {
        const surface = el?.closest("[data-flow-surface]");
        if (!el || !surface) {
          origin.current = null;
          return;
        }
        const r = el.getBoundingClientRect();
        const s = surface.getBoundingClientRect();
        // Where the action is on screen, within the view's box: the next view takes the same box.
        origin.current = { x: r.left + r.width / 2 - s.left, y: r.top + r.height / 2 - s.top, at: performance.now() };
      },
      take: () => {
        const o = origin.current;
        origin.current = null;
        return o && performance.now() - o.at < 1500 ? o : null;
      },
    }),
    [],
  );
  return <OriginContext.Provider value={value}>{children}</OriginContext.Provider>;
}

/** Marks where a view is being opened from. A no-op outside Echo's workspace. */
export function useFlowOrigin(): (el: Element | null) => void {
  const ctx = useContext(OriginContext);
  return ctx?.mark ?? (() => undefined);
}

type PaneKind = "home" | "view" | "settings";

const Pane = forwardRef<HTMLDivElement, { kind: PaneKind; enter: boolean; className?: string; children: ReactNode }>(function Pane({ kind, enter, className, children }, ref) {
  const ctx = useContext(OriginContext);
  // Read once, as the view mounts: the action it was opened from, if it was opened by one just now.
  const [origin] = useState(() => (kind === "view" && enter ? (ctx?.take() ?? null) : null));
  const motion = !enter ? undefined : origin ? "origin" : kind === "home" ? "home" : "view";
  const style = origin ? ({ "--flow-ox": `${origin.x}px`, "--flow-oy": `${origin.y}px` } as CSSProperties) : undefined;
  return (
    <div ref={ref} data-flow-surface="" data-flow-kind={kind} data-flow-enter={motion} className={`${styles.flowEnter} ${className ?? ""}`} style={style}>
      {children}
    </div>
  );
});

/**
 * The workspace's content, one view at a time. `surfaceKey` names the view: a new key is a new view (the
 * home, a panel, settings), and only then does the surface move. The first view, as Echo opens, doesn't:
 * the dialog's own opening is the motion then.
 */
export function FlowSurface({ surfaceKey, kind, className, children }: { surfaceKey: string; kind: PaneKind; className?: string; children: ReactNode }) {
  const mounted = useRef(false);
  const enter = mounted.current;
  useEffect(() => {
    mounted.current = true;
  }, []);
  return (
    <Pane key={surfaceKey} kind={kind} enter={enter} className={className}>
      {children}
    </Pane>
  );
}
