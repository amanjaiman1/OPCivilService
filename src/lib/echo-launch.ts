import { useSyncExternalStore } from "react";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — opening Echo from a page, with where it was opened
   A page (Goals, My Health, Subject Progress, Revision, the Roadmap,
   Focus) asks for Echo through this small bridge rather than importing
   Echo itself: Echo's provider registers here when it can open, so a
   page loads none of Echo's engine and shows its button only while
   Echo is offered. The same one runtime and workspace opens every time;
   the page only says where it is, so Echo can lead with what fits.
   ════════════════════════════════════════════════════════════════ */

export type EchoArea = "goals" | "health" | "subjects" | "revision" | "focus" | "roadmap" | "general";

export interface EchoLaunchRequest {
  area: EchoArea;
  subjectId?: string;
  topicId?: string;
  /** Words to start the composer with. Never sent by themselves. */
  text?: string;
}

type Opener = (request: EchoLaunchRequest) => boolean;

let opener: Opener | null = null;
let available = false;
const listeners = new Set<() => void>();

/** Echo's provider says whether it can open, and how. Null when it goes. */
export function registerEchoOpener(open: Opener | null, isAvailable: boolean): void {
  opener = open;
  const next = Boolean(open) && isAvailable;
  if (next !== available) {
    available = next;
    for (const l of [...listeners]) l();
  }
}

/** Opens Echo with where it was opened from. False when Echo isn't offered just now. */
export function launchEcho(request: EchoLaunchRequest): boolean {
  return available && opener ? opener(request) : false;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Whether Echo can be opened from this page, kept current. */
export function useEchoAvailable(): boolean {
  return useSyncExternalStore(subscribe, () => available, () => false);
}
