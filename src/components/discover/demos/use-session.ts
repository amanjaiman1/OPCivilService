"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { demonstration, type DemonstrationEngine } from "@/lib/discover/demonstrations";
import { createSession, DemoActionError, type DemoEngine, type DemonstrationSession } from "@/lib/discover/demo-runtime";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — a sample, running
   The bridge from a demonstration session (lib/discover/demo-runtime)
   to a component. Each sample component imports its own engine, so a
   chunk carries only the engine it runs; this checks the id is a
   registered, engine-ready demonstration of that engine before
   anything starts, as startDemonstration does for the registry.

   The session is made when the sample mounts and disposed when it
   unmounts or the account changes, so nothing of one sample survives
   into the next. Its clock is virtual: `useVirtualTime` moves it with
   requestAnimationFrame, only while the sample is on screen, the page
   is visible and the state asks for time to pass, at the speed the
   sample chooses. Nothing else ever advances it.
   ════════════════════════════════════════════════════════════════ */

export function useDemoSession<S, A>(id: string, kind: DemonstrationEngine, engine: DemoEngine<S, A>, owner: string | null) {
  const [session, setSession] = useState<DemonstrationSession<S, A> | null>(null);
  useEffect(() => {
    const def = demonstration(id);
    if (!def || def.readiness !== "engine-ready" || def.engine !== kind) throw new Error(`"${id}" isn't a registered ${kind} demonstration.`);
    const s = createSession<S, A>(def.id, engine, { owner });
    setSession(s);
    return () => s.dispose();
  }, [id, kind, engine, owner]);
  const subscribe = useCallback((l: () => void) => (session && !session.disposed ? session.subscribe(l) : () => undefined), [session]);
  const snapshot = useCallback(() => (session && !session.disposed ? session.get() : null), [session]);
  const state = useSyncExternalStore(subscribe, snapshot, () => null);
  /** Dispatches an action; one the state doesn't allow is refused quietly (the controls offer only what's allowed). */
  const dispatch = useCallback(
    (action: A) => {
      if (!session || session.disposed) return;
      try {
        session.dispatch(action);
      } catch (e) {
        if (!(e instanceof DemoActionError)) throw e;
      }
    },
    [session],
  );
  return { session, state: state as Readonly<S> | null, dispatch };
}

/**
 * Moves a session's virtual clock while `running`: real elapsed time ×
 * `speed`, one step per animation frame, only while `ref`'s element is
 * on screen and the page is visible. Stops the moment any of that ends.
 */
export function useVirtualTime(session: Pick<DemonstrationSession<unknown, unknown>, "disposed" | "advance"> | null, ref: React.RefObject<HTMLElement | null>, running: boolean, speed: number) {
  const [visible, setVisible] = useState(true);
  const pageVisible = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  const [, setPage] = useState(0);
  useEffect(() => {
    const on = () => {
      pageVisible.current = document.visibilityState === "visible";
      setPage((n) => n + 1);
    };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  const go = Boolean(session && !session.disposed && running && visible && pageVisible.current);
  useEffect(() => {
    if (!go || !session) return;
    let last = performance.now();
    let frame = window.requestAnimationFrame(function step(now) {
      // A long pause (a background tab coming back) moves at most a second at a time.
      const dt = Math.min(1000, Math.max(0, now - last));
      last = now;
      if (!session.disposed) session.advance(dt * speed);
      frame = window.requestAnimationFrame(step);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [go, session, speed]);
}
