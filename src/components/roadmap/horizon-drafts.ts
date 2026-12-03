"use client";

import { useSyncExternalStore } from "react";
import type { StudioRequest } from "@/lib/horizon";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — what was being written, kept for a moment
   The Planning Studio saves nothing until Finish planning. If it's left
   another way (the phone's back gesture, another page) with something in
   it, what it held is kept here, in memory, so the Journey can offer it
   back ("Continue planning") and Forward can restore it. A review's
   answers are kept the same way until Finish review. Only for the
   account that wrote them; gone when the tab closes, on Discard, or once
   finished. Never written to the plans, the device or the cloud.
   ════════════════════════════════════════════════════════════════ */

export interface KeptStudio<T = unknown> {
  accountId: string;
  /** Which Studio it came from (new, or the plan being changed), to restore on Forward. */
  requestKey: string;
  /** The Studio to open again for it. */
  request: StudioRequest;
  /** A few words for the offer: "Week of 7 Dec 2026". */
  label: string;
  state: T;
}

let studio: KeptStudio | null = null;
const reviews = new Map<string, { accountId: string; text: Record<string, string> }>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function keepStudio<T>(d: KeptStudio<T>): void {
  studio = d as KeptStudio;
  notify();
}

export function dropStudio(): void {
  if (!studio) return;
  studio = null;
  notify();
}

export function keptStudio<T>(accountId: string | null): KeptStudio<T> | null {
  return studio && accountId && studio.accountId === accountId ? (studio as KeptStudio<T>) : null;
}

export function useKeptStudio<T>(accountId: string | null): KeptStudio<T> | null {
  return useSyncExternalStore(
    subscribe,
    () => keptStudio<T>(accountId),
    () => null,
  );
}

export function keepReview(accountId: string, planId: string, text: Record<string, string>): void {
  reviews.set(planId, { accountId, text });
}

export function keptReview(accountId: string | null, planId: string): Record<string, string> | null {
  const r = reviews.get(planId);
  return r && accountId && r.accountId === accountId ? r.text : null;
}

export function dropReview(planId: string): void {
  reviews.delete(planId);
}
