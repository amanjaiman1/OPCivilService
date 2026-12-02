"use client";

/* One campaign in the editor: the server's copy, the copy being edited,
   and saving between them.

   A draft saves itself a few seconds after typing stops (at most one
   save every ten seconds, well inside the Admin API's limit of 120
   changes per ten minutes). A campaign that has been published saves
   only when asked, because students may be seeing it.

   Every save names the revision it started from. If someone else saved
   in between, the server refuses (a conflict) and nothing is
   overwritten: the editor offers their version, or saving this one over
   it. A newer version arriving while nothing is being changed here is
   simply taken. */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, adminApi, useAdmin } from "@/lib/platform/client";
import type { AdminCampaign, AdminCampaignDetail } from "@/lib/popups/types";
import { clearRecovery, draftOf, readRecovery, sameDraft, writeRecovery, type Draft, type Recovery } from "./editor-state";

const QUIET_MS = 4_000;
const MIN_GAP_MS = 10_000;
const LIMITED_RETRY_MS = 60_000;

export type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "error"; message: string }
  | { kind: "limited" }
  | { kind: "conflict"; message: string };

type Base = { revision: number; draft: Draft };

export function useCampaignEditor(id: string, options: { canEdit: boolean; canEditLive: boolean }) {
  const detail = useAdmin<AdminCampaignDetail>(`popups/${id}`);
  const { data, set: setDetail, refresh: refreshDetail } = detail;
  const [draft, setDraftState] = useState<Draft | null>(null);
  /** The server's revision this draft builds on, and the draft as it was then (or as last sent). */
  const [base, setBaseState] = useState<Base | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  /** A newer version someone else saved while this one has changes of its own. */
  const [incoming, setIncoming] = useState<AdminCampaignDetail | null>(null);
  const [recovery, setRecovery] = useState<Recovery | null>(null);

  // Read after an await, where the render's values may be out of date.
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const baseRef = useRef(base);
  const dataRef = useRef(data);
  dataRef.current = data;
  const setBase = (b: Base) => {
    baseRef.current = b;
    setBaseState(b);
  };
  const lastChange = useRef(0);
  const lastSaveStart = useRef(0);
  const inFlight = useRef<Promise<AdminCampaign | null> | null>(null);
  const lastError = useRef<string | null>(null);

  const status = data?.status ?? null;
  const editable = Boolean(data) && status !== "archived" && options.canEdit && (status === "draft" || options.canEditLive);
  const autosaves = editable && status === "draft";
  const dirty = Boolean(draft && base && !sameDraft(draft, base.draft));

  // The server's copy arrives, or changes.
  useEffect(() => {
    if (!data) return;
    const b = baseRef.current;
    if (!b || !draftRef.current) {
      const d = draftOf(data);
      setDraftState(d);
      setBase({ revision: data.revision, draft: d });
      const r = readRecovery(id);
      if (r && !sameDraft(r.draft, d)) setRecovery(r);
      else if (r) clearRecovery(id);
      return;
    }
    if (data.revision === b.revision) {
      setIncoming(null);
      return;
    }
    if (!dirty && save.kind !== "saving") {
      const d = draftOf(data);
      setDraftState(d);
      setBase({ revision: data.revision, draft: d });
      setIncoming(null);
      if (save.kind === "conflict") setSave({ kind: "idle" });
    } else {
      setIncoming(data);
    }
    // Only a new answer from the server is news here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const setDraft = useCallback((update: (d: Draft) => Draft) => {
    lastChange.current = Date.now();
    setDraftState((d) => (d ? update(d) : d));
  }, []);

  /** Sends the draft. `over` saves over a newer revision, after a conflict. */
  const saveNow = useCallback(
    async (over?: number): Promise<AdminCampaign | null> => {
      if (inFlight.current) await inFlight.current.catch(() => null);
      const sent = draftRef.current;
      const b = baseRef.current;
      if (!sent || !b || !dataRef.current) return null;
      if (over === undefined && sameDraft(sent, b.draft)) return null;
      lastSaveStart.current = Date.now();
      setSave({ kind: "saving" });
      const run = (async () => {
        try {
          const saved = await adminApi.patch<AdminCampaign>(`popups/${id}`, { ...sent, expectedRevision: over ?? b.revision });
          lastError.current = null;
          setBase({ revision: saved.revision, draft: sent });
          setSave({ kind: "saved", at: new Date().toISOString() });
          setIncoming(null);
          const current = dataRef.current;
          if (current) setDetail({ ...current, ...saved, estimate: saved.estimate ?? current.estimate });
          return saved;
        } catch (e) {
          const err = e instanceof ApiError ? e : null;
          lastError.current = e instanceof Error ? e.message : "Not saved.";
          if (err?.status === 409) {
            setSave({ kind: "conflict", message: err.message });
            refreshDetail();
          } else if (err?.status === 429) {
            setSave({ kind: "limited" });
          } else {
            setSave({ kind: "error", message: e instanceof Error ? e.message : "Not saved." });
          }
          return null;
        }
      })();
      inFlight.current = run;
      const out = await run;
      if (inFlight.current === run) inFlight.current = null;
      return out;
    },
    [id, setDetail, refreshDetail],
  );

  // Drafts save themselves once typing stops.
  useEffect(() => {
    if (!autosaves || !dirty || save.kind === "saving" || save.kind === "conflict") return;
    // After a failure, the next change tries again (or the Try again button).
    if (save.kind === "error" && lastSaveStart.current > lastChange.current) return;
    const now = Date.now();
    const wait =
      save.kind === "limited" ? LIMITED_RETRY_MS : Math.max(QUIET_MS - (now - lastChange.current), MIN_GAP_MS - (now - lastSaveStart.current), 0);
    const t = window.setTimeout(() => void saveNow(), wait);
    return () => window.clearTimeout(t);
  }, [autosaves, dirty, draft, save.kind, saveNow]);

  // A copy on this device until the server has it.
  useEffect(() => {
    if (!draft || !base) return;
    if (!dirty) {
      if (!recovery) clearRecovery(id);
      return;
    }
    const t = window.setTimeout(() => writeRecovery(id, base.revision, draft), 600);
    return () => window.clearTimeout(t);
  }, [draft, base, dirty, id, recovery]);

  // Closing the tab or reloading with changes the server doesn't have yet asks first.
  useEffect(() => {
    if (!dirty && save.kind !== "saving") return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty, save.kind]);

  // Moving to another page of the Admin Center sends a draft's last changes.
  const flushOnLeave = useRef<() => void>(() => undefined);
  flushOnLeave.current = () => {
    if (autosaves && dirty && save.kind !== "conflict") void saveNow();
  };
  useEffect(() => () => flushOnLeave.current(), []);

  /** Saves anything unsaved; resolves to the revision the server then holds, or null if it couldn't save. */
  const flush = useCallback(async (): Promise<number | null> => {
    if (inFlight.current) await inFlight.current.catch(() => null);
    const b = baseRef.current;
    const d = draftRef.current;
    if (!b || !d) return null;
    if (sameDraft(d, b.draft)) return b.revision;
    const saved = await saveNow();
    return saved ? saved.revision : null;
  }, [saveNow]);

  const takeIncoming = useCallback(() => {
    const src = incoming ?? dataRef.current;
    if (!src) return;
    const d = draftOf(src);
    setDraftState(d);
    setBase({ revision: src.revision, draft: d });
    setIncoming(null);
    setSave({ kind: "idle" });
    clearRecovery(id);
  }, [incoming, id]);

  const saveOver = useCallback(() => {
    const latest = incoming?.revision ?? dataRef.current?.revision;
    if (latest) void saveNow(latest);
  }, [incoming, saveNow]);

  const restoreRecovery = useCallback(() => {
    if (!recovery) return;
    lastChange.current = Date.now();
    setDraftState(recovery.draft);
    setRecovery(null);
  }, [recovery]);

  const discardRecovery = useCallback(() => {
    setRecovery(null);
    clearRecovery(id);
  }, [id]);

  /** Back to the server's copy, dropping the changes made here. */
  const revert = useCallback(() => {
    const src = dataRef.current;
    if (!src) return;
    const d = draftOf(src);
    setDraftState(d);
    setBase({ revision: src.revision, draft: d });
    setSave({ kind: "idle" });
    setIncoming(null);
    clearRecovery(id);
  }, [id]);

  /**
   * After an action (publish, pause, restore…): the server's answer now, the
   * rest of the page with the next load. Actions can move the dates without a
   * new revision, so with nothing unsaved here the editor takes them too.
   */
  const applyServer = useCallback(
    (c: AdminCampaign) => {
      const current = dataRef.current;
      if (!current) return;
      const merged = { ...current, ...c, estimate: c.estimate ?? current.estimate };
      setDetail(merged);
      const b = baseRef.current;
      if (b && draftRef.current && sameDraft(draftRef.current, b.draft)) {
        const d = draftOf(merged);
        setDraftState(d);
        setBase({ revision: merged.revision, draft: d });
      }
      refreshDetail();
    },
    [setDetail, refreshDetail],
  );

  /** Why the last save failed, read after awaiting `saveNow`. */
  const lastSaveError = useCallback(() => lastError.current, []);

  return useMemo(
    () => ({
      detail,
      lastSaveError,
      draft,
      setDraft,
      base,
      dirty,
      save,
      editable,
      autosaves,
      incoming,
      recovery,
      saveNow,
      flush,
      takeIncoming,
      saveOver,
      restoreRecovery,
      discardRecovery,
      revert,
      applyServer,
    }),
    [detail, lastSaveError, draft, setDraft, base, dirty, save, editable, autosaves, incoming, recovery, saveNow, flush, takeIncoming, saveOver, restoreRecovery, discardRecovery, revert, applyServer],
  );
}

export type CampaignEditor = ReturnType<typeof useCampaignEditor>;
