import { useEffect, useRef } from "react";

/* ════════════════════════════════════════════════════════════════
   WORK IN PROGRESS
   What a student is in the middle of, for anything that must never
   interrupt it: unsaved changes (a diary entry being written, a form
   with edits not saved yet), something running that has to finish (a
   recording, a save, an upload) and attachments still uploading. Each
   piece of the app that has such a moment says so here, by a key of
   its own; nothing is stored and nothing leaves the page.

   Read by the popup host before a release's announcement may appear
   (lib/discover/eligibility.ts discoverHold), and by REVEL, the app
   update (lib/pwa.ts, components/pwa/update-capsule.tsx): an update
   waits while anything here would be lost or interrupted by a reload.
   Popup Studio's other campaigns keep their own rules
   (lib/popups/delivery.ts).

   A hold says how much a reload would cost:

     active    the student is busy here, but nothing would be lost: what
               they did is saved, or kept on this device as a draft that
               comes back after a reload (Daily Capture's drafts). Don't
               interrupt; an update may go ahead once `keep` has run.
     unsaved   something would be lost unless it's saved first. `keep`,
               when there is one, saves it and says whether it worked.
     busy      something is running that a reload would cut short (a
               recording, a save, an upload, a confirmation). The update
               waits until it ends.
   ════════════════════════════════════════════════════════════════ */

export type WorkKind = "active" | "unsaved" | "busy";

export interface WorkHold {
  kind: WorkKind;
  /** What it is, in the student's words: "Your entry for Friday 4 December". */
  label: string;
  /**
   * Makes what can be kept safe before a reload (writes a draft, saves an
   * entry), and says whether it is. Called only when the student chose to
   * update.
   */
  keep?: () => boolean | Promise<boolean>;
}

export interface HeldWork extends WorkHold {
  key: string;
}

const holds = new Map<string, WorkHold>();
const listeners = new Set<() => void>();
let uploads = 0;
let snapshot: readonly HeldWork[] = [];

function changed() {
  snapshot = [...holds.entries()].map(([key, hold]) => ({ key, ...hold }));
  for (const listener of [...listeners]) listener();
}

/** Marks (or, with null, clears) work under `key`. */
export function holdWork(key: string, hold: WorkHold | null): void {
  const before = holds.get(key);
  if (!hold) {
    if (!before) return;
    holds.delete(key);
  } else {
    if (before && before.kind === hold.kind && before.label === hold.label && before.keep === hold.keep) return;
    holds.set(key, hold);
  }
  changed();
}

/** Marks (or, with false, clears) unsaved work under `key`. */
export function holdUnsaved(key: string, dirty: boolean, label = "Unsaved changes"): void {
  holdWork(key, dirty ? { kind: "unsaved", label } : null);
}

/** One upload starting; call what it returns once it has finished, failed or been cancelled. */
export function beginUpload(): () => void {
  uploads += 1;
  changed();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    uploads = Math.max(0, uploads - 1);
    changed();
  };
}

/** Whether anything is held, and whether files are uploading. `unsaved` counts every kind of hold. */
export function workInProgress(): { unsaved: boolean; uploading: boolean } {
  return { unsaved: holds.size > 0, uploading: uploads > 0 };
}

/** Every hold now, in the order they were made. The same array until something changes. */
export function heldWork(): readonly HeldWork[] {
  return snapshot;
}

/** Uploads running now. */
export function uploadsRunning(): number {
  return uploads;
}

/** Called whenever a hold or an upload starts or ends. Returns the unsubscribe. */
export function subscribeWork(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** While `dirty`, the page holds unsaved work; it lets go when it's saved, discarded or unmounted. */
export function useUnsavedWork(key: string, dirty: boolean, label?: string): void {
  useEffect(() => {
    holdUnsaved(key, dirty, label);
    return () => holdUnsaved(key, false);
  }, [key, dirty, label]);
}

/**
 * Holds `hold` under `key` while it isn't null, and lets go on unmount. The
 * latest `keep` is always the one called, without re-registering on every
 * render.
 */
export function useWorkHold(key: string, hold: WorkHold | null): void {
  const keepRef = useRef(hold?.keep);
  keepRef.current = hold?.keep;
  const kind = hold?.kind ?? null;
  const label = hold?.label ?? "";
  const keeps = Boolean(hold?.keep);
  useEffect(() => {
    if (!kind) {
      holdWork(key, null);
      return;
    }
    const keep = keeps ? () => keepRef.current?.() ?? false : undefined;
    holdWork(key, { kind, label, ...(keep ? { keep } : {}) });
  }, [key, kind, label, keeps]);
  useEffect(() => () => holdWork(key, null), [key]);
}

/* ── a reload the app itself is making ──────────────────────────
   An update reloads the page once every piece of open work has been
   kept (lib/app-update.ts). The "leave this page?" question a form asks
   on an ordinary reload would only get in the way then: the form keeps
   its draft as it always does on leaving, and doesn't ask. */

let planned = false;

/** Marks (or, with false, clears) that the next reload is the update's own. */
export function markPlannedReload(on = true): void {
  planned = on;
}

/** Whether the page is reloading for an update that has already kept the open work. */
export function plannedReload(): boolean {
  return planned;
}

/** Tests only: forget every hold and upload. */
export function resetWorkForTests(): void {
  holds.clear();
  uploads = 0;
  planned = false;
  changed();
}
