"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useChronicle, useHasHydrated } from "@/lib/store";
import type { ISODate, Reflection } from "@/lib/types";
import { NO_DIARY_FILTER, diaryExport } from "@/lib/diary";
import { revealEntry } from "@/lib/diary-session";
import { Loading } from "@/components/ui/loading";
import { useToast } from "@/components/ui/toast";
import { useConfirmedDownload } from "@/components/ui/confirm-download";
import { useToday } from "@/lib/hooks";
import { uid } from "@/lib/utils";
import { DiaryEditor, type DoneResult } from "./diary-editor";
import { DiaryLibrary, type LibraryState } from "./diary-library";
import { DiaryReader } from "./diary-reader";
import styles from "./diary.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT SOLACE — the Personal Diary: Open. Write. Finish. Revisit.
   Three views, one at a time: the library (every entry), reading one
   entry, and writing. Each has a place in the browser's history
   (/diary, /diary?entry=…, /diary?write=…), so a phone's back gesture
   goes back to the diary rather than out of it; the links still work
   as before (/diary?new=1 opens a blank page; /reflections redirects
   here). The library's search, filters and view are kept while an
   entry is open.

   Finish returns to the library with the entry in view, marked for a
   moment; if a filter or the calendar would hide it, they make way.
   Everything about saving is in the editor (use-diary-saver.ts).
   ════════════════════════════════════════════════════════════════ */

type Screen =
  | { kind: "library" }
  | { kind: "reading"; id: string; origin: { x: number; y: number } | null }
  | { kind: "writing"; entry: Reflection; isNew: boolean };

const HIGHLIGHT_MS = 2600;
const NOTICE_MS = 4000;

function blankEntry(date: ISODate, prompt?: string): Reflection {
  return { id: uid("diary"), date, content: "", ...(prompt ? { prompt } : {}) };
}

const stage = () => document.querySelector<HTMLElement>("main");

export function DiaryApp() {
  const hydrated = useHasHydrated();
  const entries = useChronicle((s) => s.reflections);
  const files = useChronicle((s) => s.files);
  const today = useToday();
  const toast = useToast();
  const download = useConfirmedDownload();

  const [screen, setScreen] = useState<Screen>({ kind: "library" });
  const [lib, setLib] = useState<LibraryState>({ filter: NO_DIARY_FILTER, view: "list", month: today.slice(0, 7) });
  const [highlight, setHighlight] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reveal, setReveal] = useState(true);
  // History entries this page added above the library, and pops it caused itself.
  const depth = useRef(0);
  const ownPops = useRef(0);
  const libraryScroll = useRef(0);

  const push = (state: { diary: "read" | "write"; id: string }, url: string) => {
    window.history.pushState(state, "", url);
    depth.current += 1;
  };

  const show = useCallback((next: Screen) => {
    if (next.kind !== "library") {
      libraryScroll.current = stage()?.scrollTop ?? 0;
      requestAnimationFrame(() => stage()?.scrollTo({ top: 0 }));
    }
    setScreen(next);
  }, []);

  const openEntry = useCallback(
    (id: string, origin: { x: number; y: number } | null) => {
      setReveal(false);
      push({ diary: "read", id }, `/diary?entry=${encodeURIComponent(id)}`);
      show({ kind: "reading", id, origin });
    },
    [show],
  );

  const write = useCallback(
    (opts: { prompt?: string; date?: ISODate; entry?: Reflection } = {}) => {
      setReveal(false);
      const entry = opts.entry ?? blankEntry(opts.date ?? today, opts.prompt);
      push({ diary: "write", id: opts.entry ? entry.id : "new" }, `/diary?write=${opts.entry ? encodeURIComponent(entry.id) : "new"}`);
      show({ kind: "writing", entry, isNew: !opts.entry });
    },
    [show, today],
  );

  /** Back to the library, taking this page's history entries with it. */
  const toLibrary = useCallback((restoreScroll: boolean) => {
    if (depth.current > 0 && typeof window.history.state?.diary === "string") {
      ownPops.current += 1;
      window.history.go(-depth.current);
    }
    depth.current = 0;
    setScreen({ kind: "library" });
    if (restoreScroll) requestAnimationFrame(() => stage()?.scrollTo({ top: libraryScroll.current }));
  }, []);

  // The address opens a view: /diary?new=1 (and ?write=new) a blank page, ?entry=… an entry, ?write=… an entry to edit.
  useEffect(() => {
    if (!hydrated) return;
    const q = new URLSearchParams(window.location.search);
    const entryId = q.get("entry");
    const writeId = q.get("write");
    window.history.replaceState({ diary: "library" }, "", "/diary");
    const all = useChronicle.getState().reflections;
    if (q.get("new") === "1" || writeId === "new") write();
    else if (writeId && all.some((r) => r.id === writeId)) write({ entry: all.find((r) => r.id === writeId) });
    else if (entryId && all.some((r) => r.id === entryId)) openEntry(entryId, null);
    // Only as the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  // The browser's back and forward: the view follows the history entry.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      if (ownPops.current > 0) {
        ownPops.current -= 1;
        return;
      }
      const st = e.state as { diary?: string; id?: string } | null;
      const all = useChronicle.getState().reflections;
      if (st?.diary === "read" && st.id && all.some((r) => r.id === st.id)) {
        depth.current = 1;
        setScreen({ kind: "reading", id: st.id, origin: null });
      } else if (st?.diary === "write" && st.id && st.id !== "new" && all.some((r) => r.id === st.id)) {
        depth.current = 1;
        setScreen({ kind: "writing", entry: all.find((r) => r.id === st.id)!, isNew: false });
      } else {
        depth.current = 0;
        setScreen({ kind: "library" });
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (!highlight) return;
    const t = window.setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    return () => window.clearTimeout(t);
  }, [highlight]);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(t);
  }, [notice]);

  const done = useCallback(
    (r: DoneResult) => {
      if (r.finished && r.id) {
        const saved = useChronicle.getState().reflections.find((x) => x.id === r.id);
        if (saved) {
          setLib((l) => revealEntry(saved, l));
          setHighlight(r.id);
        }
      } else if (r.finished && (r.outcome.kind === "empty-new" || r.outcome.kind === "let-go")) {
        setNotice("Nothing was written, so no entry was kept.");
      }
      toLibrary(!r.finished);
    },
    [toLibrary],
  );

  async function exportList(list: Reflection[], filtered: boolean) {
    const n = list.length;
    const fileName = `diary-${today}.md`;
    const ok = await download({
      title: filtered ? `Download ${n === 1 ? "this diary entry" : `these ${n} diary entries`}?` : "Download your whole diary?",
      description:
        n === 1
          ? `${filtered ? "The entry shown" : "Your only entry"}, with everything you wrote, its tags and the names of attached files, as a Markdown file.`
          : `${filtered ? `The ${n} entries shown` : `All ${n} entries`}, with everything you wrote, their tags and the names of attached files, as one Markdown file.`,
      fileName,
      content: () => diaryExport(list, new Map(files.map((f) => [f.id, f.name]))),
      type: "text/markdown;charset=utf-8",
    });
    if (ok) toast({ title: n === 1 ? "Entry downloaded" : `${n} entries downloaded`, description: fileName });
  }

  if (!hydrated) return <Loading />;

  return (
    <div className={styles.diary} data-screen={screen.kind}>
      {screen.kind === "writing" ? (
        <DiaryEditor key={screen.entry.id} entry={screen.entry} isNew={screen.isNew} onDone={done} />
      ) : screen.kind === "reading" ? (
        <DiaryReader
          key={screen.id}
          id={screen.id}
          origin={screen.origin}
          onBack={() => toLibrary(true)}
          onEdit={(entry) => {
            push({ diary: "write", id: entry.id }, `/diary?write=${encodeURIComponent(entry.id)}`);
            show({ kind: "writing", entry, isNew: false });
          }}
        />
      ) : (
        <DiaryLibrary
          entries={entries}
          state={lib}
          onState={setLib}
          today={today}
          reveal={reveal}
          highlight={highlight}
          notice={notice}
          onOpen={openEntry}
          onWrite={(o) => write(o)}
          onExport={(list, filtered) => void exportList(list, filtered)}
        />
      )}
    </div>
  );
}
