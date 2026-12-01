/*
 * The design gate's screens on demand, in development and preview builds
 * with the demo's sample account (app/gate.tsx). A link names a theme and a
 * screen as the web references do:
 *   doordie-dev://gate?theme=dark&reduced=1&open=capture&section=life&scroll=527
 * The gate route sets the theme, leaves a request here, and opens a fresh
 * Home; the shell opens what's asked and the scroller named scrolls to the
 * offset, as the web reference's script scrolled the page or the sheet.
 * scripts/mobile-parity/capture-device.mjs walks a simulator or emulator
 * through every gate reference this way.
 */
import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import type { CaptureSection } from "@/lib/daily-capture";
import { PREVIEW_BUILD } from "./preview-data";

export type GateOpen = "home" | "drawer" | "drawer-end" | "appearance" | "search" | "notifications" | "account-menu" | "capture";

export interface GateRequest {
  open: GateOpen;
  section?: CaptureSection;
  /** How far down the page or Capture's body, in points, as the web reference was scrolled. */
  scroll?: number;
}

/** A request, numbered so each part of the app acts on it once. */
export type PendingGate = GateRequest & { id: number };

let pending: PendingGate | null = null;
let count = 0;
const listeners = new Set<() => void>();

export function requestGate(request: GateRequest | null): void {
  pending = request ? { ...request, id: ++count } : null;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The screen a gate link asked for; null in store builds and once it's been shown. */
export function useGateRequest(): PendingGate | null {
  const request = useSyncExternalStore(subscribe, () => pending, () => null);
  return PREVIEW_BUILD ? request : null;
}

/** What scrolls for each request: the page, the drawer's list, or Capture's body. */
function scrollerFor(request: GateRequest): "page" | "drawer" | "capture" | null {
  if (request.open === "drawer-end") return "drawer";
  if (request.open === "capture") return request.scroll ? "capture" : null;
  if (request.open === "home") return request.scroll ? "page" : null;
  return null;
}

/**
 * Scrolls this scroller where a gate link asks, once its content has laid
 * out. `to: "end"` for the drawer's list, which the reference shows scrolled
 * to its end.
 */
export function useGateScroll(
  target: "page" | "drawer" | "capture",
  ref: RefObject<{ scrollTo: (o: { y: number; animated: boolean }) => void; scrollToEnd?: (o: { animated: boolean }) => void } | null>,
): void {
  const request = useGateRequest();
  const done = useRef(0);
  useEffect(() => {
    if (!request || done.current === request.id || scrollerFor(request) !== target) return;
    // After the screen's own entrance (Home's board, Capture's rise), as the reference script waited.
    const id = setTimeout(() => {
      done.current = request.id;
      if (target === "drawer") ref.current?.scrollToEnd?.({ animated: false });
      else ref.current?.scrollTo({ y: request.scroll ?? 0, animated: false });
    }, 700);
    return () => clearTimeout(id);
  }, [request, target, ref]);
}
