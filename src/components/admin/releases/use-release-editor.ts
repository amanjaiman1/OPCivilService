"use client";

/* One release in Release Studio: the server's copy, the working copy being
   edited, saving between them, and the checks.

   A draft saves itself a few seconds after typing stops (at most one save
   every ten seconds, well inside the Admin API's limit of 120 changes per
   ten minutes). Every save names the version it started from: if someone
   else saved in between, the server refuses (a conflict) and nothing is
   overwritten; the editor offers their version, or saving this one over it.

   While the working copy has changes the server hasn't seen, the checks
   come from /check (a read that writes nothing) a moment after each
   change, so every stage says what's wrong before anything is saved. */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, adminApi, useAdmin } from "@/lib/platform/client";
import type { DiscoverRelease } from "@/lib/discover/schema";
import type { CheckResponse, ReleaseDetail } from "@/lib/discover/studio-api";

const QUIET_MS = 4_000;
const MIN_GAP_MS = 10_000;
const CHECK_QUIET_MS = 900;
const LIMITED_RETRY_MS = 60_000;

export type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "error"; message: string }
  | { kind: "limited" }
  | { kind: "conflict"; message: string };

/** The same release, whatever order its keys came in. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}
export const sameRelease = (a: unknown, b: unknown) => canonical(a) === canonical(b);

type Base = { version: number; draft: DiscoverRelease };

export function useReleaseEditor(id: string, options: { canEdit: boolean }) {
  const detail = useAdmin<ReleaseDetail>(`releases/${id}`);
  const { data, set: setDetail, refresh: refreshDetail } = detail;
  const [draft, setDraftState] = useState<DiscoverRelease | null>(null);
  const [base, setBaseState] = useState<Base | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [incoming, setIncoming] = useState<ReleaseDetail | null>(null);
  const [live, setLive] = useState<CheckResponse | null>(null);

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
  const inFlight = useRef<Promise<ReleaseDetail | null> | null>(null);

  const editable = Boolean(data) && options.canEdit && data!.status !== "archived" && data!.workingState === "draft";
  const dirty = Boolean(draft && base && !sameRelease(draft, base.draft));

  // The server's copy arrives, or changes.
  useEffect(() => {
    if (!data) return;
    const b = baseRef.current;
    if (!b || !draftRef.current) {
      setDraftState(data.working);
      setBase({ version: data.version, draft: data.working });
      return;
    }
    if (data.version === b.version) {
      setIncoming(null);
      return;
    }
    if (!dirty && save.kind !== "saving") {
      setDraftState(data.working);
      setBase({ version: data.version, draft: data.working });
      setIncoming(null);
      if (save.kind === "conflict") setSave({ kind: "idle" });
    } else {
      setIncoming(data);
    }
    // Only a new answer from the server is news here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const setDraft = useCallback((update: (d: DiscoverRelease) => DiscoverRelease) => {
    lastChange.current = Date.now();
    setDraftState((d) => (d ? update(d) : d));
  }, []);

  /** Sends the working copy. `over` saves over a newer version, after a conflict. */
  const saveNow = useCallback(
    async (over?: number): Promise<ReleaseDetail | null> => {
      if (inFlight.current) await inFlight.current.catch(() => null);
      const sent = draftRef.current;
      const b = baseRef.current;
      if (!sent || !b || !dataRef.current) return null;
      if (over === undefined && sameRelease(sent, b.draft)) return null;
      lastSaveStart.current = Date.now();
      setSave({ kind: "saving" });
      const run = (async () => {
        try {
          const saved = await adminApi.patch<ReleaseDetail>(`releases/${id}`, { manifest: sent, expectedVersion: over ?? b.version });
          setBase({ version: saved.version, draft: saved.working });
          // The server keeps the working copy in its own form; take it, unless it was edited meanwhile.
          if (sameRelease(draftRef.current, sent)) setDraftState(saved.working);
          setSave({ kind: "saved", at: new Date().toISOString() });
          setIncoming(null);
          setDetail(saved);
          return saved;
        } catch (e) {
          const err = e instanceof ApiError ? e : null;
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
    if (!editable || !dirty || save.kind === "saving" || save.kind === "conflict") return;
    if (save.kind === "error" && lastSaveStart.current > lastChange.current) return;
    const now = Date.now();
    const wait = save.kind === "limited" ? LIMITED_RETRY_MS : Math.max(QUIET_MS - (now - lastChange.current), MIN_GAP_MS - (now - lastSaveStart.current), 0);
    const t = window.setTimeout(() => void saveNow(), wait);
    return () => window.clearTimeout(t);
  }, [editable, dirty, draft, save.kind, saveNow]);

  // The checks of what's on screen: the server's while nothing is unsaved, /check's otherwise.
  useEffect(() => {
    if (!dirty || !draft) {
      setLive(null);
      return;
    }
    const sent = draft;
    const t = window.setTimeout(() => {
      adminApi
        .post<CheckResponse>(`releases/${id}/check`, { manifest: sent })
        .then((r) => {
          if (sameRelease(draftRef.current, sent)) setLive(r);
        })
        .catch(() => undefined);
    }, CHECK_QUIET_MS);
    return () => window.clearTimeout(t);
  }, [dirty, draft, id]);

  // Closing or reloading the tab with changes the server doesn't have yet asks first.
  useEffect(() => {
    if (!dirty && save.kind !== "saving") return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty, save.kind]);

  // Moving to another page of the Admin Center sends the last changes.
  const flushOnLeave = useRef<() => void>(() => undefined);
  flushOnLeave.current = () => {
    if (editable && dirty && save.kind !== "conflict") void saveNow();
  };
  useEffect(() => () => flushOnLeave.current(), []);

  /** Saves anything unsaved; resolves to the version the server then holds, or null if it couldn't save. */
  const flush = useCallback(async (): Promise<number | null> => {
    if (inFlight.current) await inFlight.current.catch(() => null);
    const b = baseRef.current;
    const d = draftRef.current;
    if (!b || !d) return null;
    if (sameRelease(d, b.draft)) return b.version;
    const saved = await saveNow();
    return saved ? saved.version : null;
  }, [saveNow]);

  const takeIncoming = useCallback(() => {
    const src = incoming ?? dataRef.current;
    if (!src) return;
    setDraftState(src.working);
    setBase({ version: src.version, draft: src.working });
    setIncoming(null);
    setSave({ kind: "idle" });
  }, [incoming]);

  const saveOver = useCallback(() => {
    const latest = incoming?.version ?? dataRef.current?.version;
    if (latest) void saveNow(latest);
  }, [incoming, saveNow]);

  /** Back to the server's copy, dropping the changes made here. */
  const revert = useCallback(() => {
    const src = dataRef.current;
    if (!src) return;
    setDraftState(src.working);
    setBase({ version: src.version, draft: src.working });
    setSave({ kind: "idle" });
    setIncoming(null);
  }, []);

  /** After an action (submit, publish, roll back…): the server's answer now, the rest with the next load. */
  const applyServer = useCallback(() => {
    refreshDetail();
  }, [refreshDetail]);

  const check = live?.check ?? data?.check ?? null;
  const kinds = useMemo(() => live?.kinds ?? data?.kinds ?? [], [live, data]);

  return useMemo(
    () => ({ detail, draft, setDraft, base, dirty, save, editable, incoming, check, kinds, saveNow, flush, takeIncoming, saveOver, revert, applyServer }),
    [detail, draft, setDraft, base, dirty, save, editable, incoming, check, kinds, saveNow, flush, takeIncoming, saveOver, revert, applyServer],
  );
}

export type ReleaseEditor = ReturnType<typeof useReleaseEditor>;
