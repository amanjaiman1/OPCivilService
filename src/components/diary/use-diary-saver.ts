"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useChronicle } from "@/lib/store";
import { didAccountSnapshotWriteFail, getActiveAccountId } from "@/lib/account/scope";
import type { AccountMode } from "@/lib/account/session";
import type { Reflection } from "@/lib/types";
import { AUTOSAVE_MS, decideSave, draftSignature, hasWords, letGoOfEmpty, tidyEntry, type Durability, type SaveStatus } from "@/lib/diary-session";
import { uid } from "@/lib/utils";
import type { SessionFile } from "@/components/attachments/attachment-tray";
import { useWorkHold } from "@/lib/work-in-progress";

/* ════════════════════════════════════════════════════════════════
   PROJECT SOLACE — the one way an entry is saved
   Autosave (1.2 s after the last change), Finish, Back, and leaving
   (another entry, another page, a hidden tab, the page going away)
   all call `commit`. It reads the draft as it is now, never as it was
   when a timer was set, so a late autosave can't put older words back.
   What it does each time is decided by lib/diary-session.ts.

   A save is the store's saveDiaryEntry, which writes this browser's
   copy at once. If the browser refuses the write (storage full or
   off), the save is only in memory: the status says "Couldn't save —
   try again", nothing is marked saved, and the next attempt writes it
   again. The account's sync takes a save to the cloud on its own.

   Guards: an entry deleted in this sitting is never saved again; one
   deleted elsewhere isn't written back (the words stay to keep as a
   new entry); and nothing is saved once another account is open.
   ════════════════════════════════════════════════════════════════ */

export type CommitReason = "autosave" | "finish" | "leave" | "hide";

export type CommitOutcome =
  | { kind: "nothing-new"; entry: Reflection | null }
  | { kind: "empty-new" }
  | { kind: "let-go" }
  | { kind: "saved"; entry: Reflection; durability: Exclude<Durability, "memory"> }
  | { kind: "wait-for-uploads" }
  | { kind: "deleted-elsewhere" }
  | { kind: "account-changed" }
  | { kind: "failed"; reason: "storage" | "error" };

/** The outcomes after which the writing is done and the library can show it. */
export function isSettled(o: CommitOutcome): o is Extract<CommitOutcome, { kind: "nothing-new" | "empty-new" | "let-go" | "saved" }> {
  return o.kind === "nothing-new" || o.kind === "empty-new" || o.kind === "let-go" || o.kind === "saved";
}

export function useDiarySaver({ entry, isNew, mode }: { entry: Reflection; isNew: boolean; mode: AccountMode }) {
  const save = useChronicle((s) => s.saveDiaryEntry);
  const deleteEntry = useChronicle((s) => s.deleteReflection);

  const [draft, setDraftState] = useState<Reflection>(entry);
  const draftRef = useRef<Reflection>(entry);
  const [sessionFiles, setSessionFilesState] = useState<SessionFile[]>([]);
  const sessionRef = useRef<SessionFile[]>([]);
  const [uploading, setUploadingState] = useState(false);
  const uploadingRef = useRef(false);

  // What was last saved (or the entry as it was opened); null until a new entry is first kept.
  const lastSaved = useRef<string | null>(isNew ? null : draftSignature(entry));
  // In the diary: it was when opened, or this sitting has saved it.
  const kept = useRef(!isNew);
  const createdHere = useRef(isNew);
  // Deleted in this sitting: nothing more is saved for it.
  const gone = useRef(false);
  // The account this sitting writes to.
  const owner = useRef<string | null>(getActiveAccountId());
  const durabilityOf = (): Durability => (mode === "demo" ? "demo" : didAccountSnapshotWriteFail() ? "memory" : "device");

  const [status, setStatus] = useState<SaveStatus>(
    isNew ? { phase: "blank" } : { phase: "saved", at: entry.updatedAt ?? entry.createdAt ?? entry.date, durability: mode === "demo" ? "demo" : "device" },
  );

  const setDraft = useCallback((next: Reflection | ((d: Reflection) => Reflection)) => {
    const value = typeof next === "function" ? next(draftRef.current) : next;
    draftRef.current = value;
    setDraftState(value);
  }, []);

  const addSessionFile = useCallback((f: SessionFile) => {
    sessionRef.current = [...sessionRef.current, f];
    setSessionFilesState(sessionRef.current);
  }, []);

  const setUploading = useCallback((busy: boolean) => {
    uploadingRef.current = busy;
    setUploadingState(busy);
  }, []);

  const commit = useCallback(
    (reason: CommitReason): CommitOutcome => {
      if (gone.current) return { kind: "nothing-new", entry: null };
      if (getActiveAccountId() !== owner.current) {
        setStatus({ phase: "failed", reason: "account" });
        return { kind: "account-changed" };
      }
      const d = draftRef.current;
      const stored = useChronicle.getState().reflections.find((r) => r.id === d.id) ?? null;
      const decision = decideSave({
        draft: d,
        lastSaved: lastSaved.current,
        unsavedFiles: sessionRef.current.length,
        // Leaving can't wait: what has uploaded is saved, and an upload still running is cancelled with the page.
        uploading: reason === "leave" || reason === "hide" ? false : uploadingRef.current,
        existsInStore: Boolean(stored),
        kept: kept.current,
      });
      if (decision === "wait-for-uploads") return { kind: "wait-for-uploads" };
      if (decision === "deleted-elsewhere") {
        setStatus({ phase: "failed", reason: "deleted" });
        return { kind: "deleted-elsewhere" };
      }
      if (decision === "empty-new") return { kind: "empty-new" };
      if (decision === "nothing-new") {
        // A new entry this sitting kept and then emptied isn't left behind as an empty record.
        if ((reason === "finish" || reason === "leave") && letGoOfEmpty({ createdHere: createdHere.current, kept: kept.current, draft: d })) {
          deleteEntry(d.id);
          kept.current = false;
          lastSaved.current = null;
          setStatus({ phase: "blank" });
          return { kind: "let-go" };
        }
        return { kind: "nothing-new", entry: stored };
      }
      if ((reason === "finish" || reason === "leave") && letGoOfEmpty({ createdHere: createdHere.current, kept: kept.current, draft: d }) && !sessionRef.current.length) {
        deleteEntry(d.id);
        kept.current = false;
        lastSaved.current = null;
        setStatus({ phase: "blank" });
        return { kind: "let-go" };
      }
      try {
        const intended = tidyEntry(d);
        const saved = save({ entry: intended, newFiles: sessionRef.current.map((s) => s.record) });
        // The store has it (in memory, at least), and the sitting's uploads are its files now.
        kept.current = true;
        sessionRef.current = [];
        setSessionFilesState([]);
        if ((saved.fileIds ?? []).join() !== (d.fileIds ?? []).join()) setDraft((x) => ({ ...x, fileIds: saved.fileIds }));
        // The store accepted this entry, with these words: read back, not assumed.
        const back = useChronicle.getState().reflections.find((r) => r.id === d.id);
        if (!back || draftSignature(back) !== draftSignature({ ...intended, fileIds: saved.fileIds })) {
          setStatus({ phase: "failed", reason: "error" });
          return { kind: "failed", reason: "error" };
        }
        const durability = durabilityOf();
        if (durability === "memory") {
          // Not marked saved, so the next attempt writes it again.
          setStatus({ phase: "failed", reason: "storage" });
          return { kind: "failed", reason: "storage" };
        }
        lastSaved.current = draftSignature({ ...d, fileIds: saved.fileIds });
        setStatus({ phase: "saved", at: saved.updatedAt ?? new Date().toISOString(), durability });
        return { kind: "saved", entry: saved, durability };
      } catch {
        setStatus({ phase: "failed", reason: "error" });
        return { kind: "failed", reason: "error" };
      }
    },
    // durabilityOf reads `mode`, which is fixed for the account's session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [save, deleteEntry, setDraft, mode],
  );

  // Writing: nothing that waits for a calm moment (a release's announcement, an app update) appears
  // over the diary. An update may go ahead once the entry is saved to this device and read back.
  useWorkHold("diary-writing", {
    kind: uploading ? "busy" : "active",
    label: uploading ? "A file is uploading to your diary entry" : "Your diary entry",
    keep: () => {
      const outcome = commit("autosave");
      return outcome.kind === "saved" || outcome.kind === "nothing-new" || outcome.kind === "empty-new" || outcome.kind === "let-go";
    },
  });

  // Changes not saved yet: the 1.2 s pause, or a file still uploading.
  const sig = draftSignature(draft);
  const changes = (kept.current || hasWords(draft)) && (lastSaved.current === null ? hasWords(draft) || sessionFiles.length > 0 : sig !== lastSaved.current || sessionFiles.length > 0);

  // Saves a moment after the last change (not while a file uploads: it's saved with the file).
  useEffect(() => {
    if (uploading || gone.current) return;
    if (!kept.current && !hasWords(draft)) return;
    if (lastSaved.current !== null && draftSignature(draft) === lastSaved.current && !sessionFiles.length) return;
    const t = window.setTimeout(() => commit("autosave"), AUTOSAVE_MS);
    return () => window.clearTimeout(t);
  }, [draft, sessionFiles, uploading, commit]);

  // And when you leave: a hidden tab, the page going away, or the editor closing.
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === "hidden") commit("hide");
    };
    const leave = () => commit("leave");
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", leave);
      commit("leave");
    };
  }, [commit]);

  /** Deleted (or discarded) here: nothing more is saved for it. */
  const forget = useCallback(() => {
    gone.current = true;
  }, []);

  /** Deleted elsewhere: keep these words as a new entry instead. */
  const keepAsNew = useCallback((): CommitOutcome => {
    setDraft((d) => ({ ...d, id: uid("diary"), createdAt: undefined, updatedAt: undefined }));
    kept.current = false;
    createdHere.current = true;
    lastSaved.current = null;
    return commit("autosave");
  }, [commit, setDraft]);

  return {
    draft,
    setDraft,
    draftRef,
    sessionFiles,
    sessionRef,
    addSessionFile,
    uploading,
    setUploading,
    status,
    changes,
    commit,
    forget,
    keepAsNew,
    kept,
  };
}
