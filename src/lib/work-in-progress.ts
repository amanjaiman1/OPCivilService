import { useEffect } from "react";

/* ════════════════════════════════════════════════════════════════
   WORK IN PROGRESS
   What a student is in the middle of, for anything that must never
   interrupt it: unsaved changes (a diary entry being written, a form
   with edits not saved yet) and attachments still uploading. Each
   piece of the app that has such a moment says so here, by a key of
   its own; nothing is stored and nothing leaves the page.

   Read by the popup host before a release's announcement may appear
   (lib/discover/eligibility.ts discoverHold). Popup Studio's other
   campaigns keep their own rules (lib/popups/delivery.ts).
   ════════════════════════════════════════════════════════════════ */

const unsaved = new Set<string>();
let uploads = 0;

/** Marks (or, with false, clears) unsaved work under `key`. */
export function holdUnsaved(key: string, dirty: boolean): void {
  if (dirty) unsaved.add(key);
  else unsaved.delete(key);
}

/** One upload starting; call what it returns once it has finished, failed or been cancelled. */
export function beginUpload(): () => void {
  uploads += 1;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    uploads = Math.max(0, uploads - 1);
  };
}

export function workInProgress(): { unsaved: boolean; uploading: boolean } {
  return { unsaved: unsaved.size > 0, uploading: uploads > 0 };
}

/** While `dirty`, the page holds unsaved work; it lets go when it's saved, discarded or unmounted. */
export function useUnsavedWork(key: string, dirty: boolean): void {
  useEffect(() => {
    holdUnsaved(key, dirty);
    return () => holdUnsaved(key, false);
  }, [key, dirty]);
}
