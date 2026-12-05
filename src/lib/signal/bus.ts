/* ════════════════════════════════════════════════════════════════
   SIGNAL BUS — how another part of the app tells the student something
   One narrow door into SIGNAL's banners for things that happen inside
   the app itself: a Focus interval finishing, an Echo save, a future
   module's event (Project NEXUS, once it exists, publishes here). The
   caller says what happened; SIGNAL decides when, and whether, to show
   it: never during quiet hours, never over a dialog or something being
   typed, one banner at a time, and never counted against the day's
   reminders, since the student caused it.

   Nothing here is sent anywhere. A published signal that isn't shown
   within its `ttlMs` (the app was busy) is dropped, not kept.
   ════════════════════════════════════════════════════════════════ */

import type { Priority } from "../notifications";
import { isEventKey, safeHref } from "./model";

export interface InAppSignal {
  /** Stable identity, in SIGNAL's key format ("focus:done:<id>"): the same key is shown once. */
  key: string;
  kind: "timer" | "acknowledgement" | "account";
  source: "focus" | "echo" | "system";
  title: string;
  body: string;
  /** Inside the app only (`safeHref`). */
  href?: string;
  actionLabel?: string;
  priority?: Priority;
  /** How long it may wait for a calm moment. Default two minutes, at most ten. */
  ttlMs?: number;
}

export interface QueuedSignal extends Required<Omit<InAppSignal, "href" | "actionLabel">> {
  href: string | null;
  actionLabel: string | null;
  /** Epoch ms after which it is no longer worth showing. */
  until: number;
}

type Listener = (s: QueuedSignal) => void;
const listeners = new Set<Listener>();

/** Hands a signal to SIGNAL's banners. False when it was malformed (and so ignored). */
export function publishSignal(s: InAppSignal, now = Date.now()): boolean {
  if (!s || !isEventKey(s.key) || typeof s.title !== "string" || !s.title.trim()) return false;
  const queued: QueuedSignal = {
    key: s.key,
    kind: s.kind === "acknowledgement" || s.kind === "account" ? s.kind : "timer",
    source: s.source === "echo" || s.source === "system" ? s.source : "focus",
    title: s.title.slice(0, 120),
    body: typeof s.body === "string" ? s.body.slice(0, 240) : "",
    href: s.href ? safeHref(s.href) : null,
    actionLabel: s.actionLabel ? s.actionLabel.slice(0, 32) : null,
    priority: s.priority ?? "normal",
    ttlMs: Math.max(5_000, Math.min(s.ttlMs ?? 120_000, 600_000)),
    until: now + Math.max(5_000, Math.min(s.ttlMs ?? 120_000, 600_000)),
  };
  for (const l of [...listeners]) l(queued);
  return true;
}

/** SIGNAL's banner host listens here. */
export function subscribeSignals(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
