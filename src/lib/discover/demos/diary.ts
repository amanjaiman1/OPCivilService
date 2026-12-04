import { AUTOSAVE_MS, dateTile, hasWords, librarySections, longDate } from "../../diary-session";
import { filterEntries, NO_DIARY_FILTER, type DiaryFilter } from "../../diary";
import type { Reflection } from "../../types";
import { DemoActionError, type DemoEngine } from "../demo-runtime";
import { DEMO_TODAY, DIARY_ENTRIES } from "./fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "Write and finish an entry"
   A miniature Personal Diary over made-up entries (fixtures.ts), with
   SOLACE's own rules from lib/diary-session.ts and lib/diary.ts: the
   library's sections (pinned first, then by month), the date tiles,
   "Find a memory" search and filters, the 1.2 s autosave pause, and
   whether an entry has words. The writing lives only in this state:
   it never reaches the diary, the store, storage or an upload, and the
   person's own entries are never read.
   ════════════════════════════════════════════════════════════════ */

export type DiaryView = "library" | "reading" | "writing";

export interface DiaryDemoState {
  view: DiaryView;
  entries: Reflection[];
  /** The library as SOLACE groups it, after search and filters. */
  sections: { key: string; label: string; ids: string[] }[];
  query: string;
  flag: DiaryFilter["flag"];
  openId: string | null;
  draft: { id: string; title: string; content: string; date: string } | null;
  /** Distraction-free writing: the diary's own controls step back. */
  quiet: boolean;
  /** The save state the sample shows, with SOLACE's words. */
  save: "idle" | "saving" | "saved";
  changedAt: number | null;
  /** The entry Finish just returned to, marked in the library. */
  finished: string | null;
  tiles: Record<string, { day: string; month: string; weekday: string }>;
  longDates: Record<string, string>;
  simulated: true;
}

export type DiaryDemoAction =
  | { type: "open"; id: string }
  | { type: "edit" }
  | { type: "new" }
  | { type: "title"; text: string }
  | { type: "write"; text: string }
  | { type: "quiet"; on: boolean }
  | { type: "search"; query: string }
  | { type: "filter"; flag: DiaryFilter["flag"] }
  | { type: "finish" }
  | { type: "back" };

/** SOLACE's words for each save state, as the real diary shows them. */
export const SAVE_WORDS: Record<DiaryDemoState["save"], string> = { idle: "", saving: "Saving...", saved: "Saved on this device" };

const MAX = 2000;

function decorate(entries: Reflection[], query: string, flag: DiaryFilter["flag"]) {
  const shown = filterEntries(entries, { ...NO_DIARY_FILTER, query, flag });
  const sections = librarySections(shown).map((s) => ({ key: s.key, label: s.label, ids: s.entries.map((e) => e.id) }));
  const tiles: DiaryDemoState["tiles"] = {};
  const longDates: DiaryDemoState["longDates"] = {};
  for (const e of entries) {
    const t = dateTile(e.date);
    tiles[e.id] = { day: t.day, month: t.month, weekday: t.weekday };
    longDates[e.id] = longDate(e.date);
  }
  return { sections, tiles, longDates };
}

function make(entries: Reflection[], over: Partial<DiaryDemoState> & Pick<DiaryDemoState, "view">): DiaryDemoState {
  const query = over.query ?? "";
  const flag = over.flag ?? "all";
  return {
    entries,
    query,
    flag,
    openId: null,
    draft: null,
    quiet: false,
    save: "idle",
    changedAt: null,
    finished: null,
    ...over,
    ...decorate(entries, query, flag),
    simulated: true,
  };
}

const seed = (): Reflection[] => DIARY_ENTRIES.map((e) => ({ ...e, tags: [...e.tags], createdAt: `${e.date}T20:00:00.000Z`, updatedAt: `${e.date}T20:00:00.000Z` }) as Reflection);

export const diaryEngine: DemoEngine<DiaryDemoState, DiaryDemoAction> = {
  init: () => make(seed(), { view: "library" }),
  reduce(state, action, clock) {
    const now = clock.now();
    const base = { query: state.query, flag: state.flag };
    switch (action.type) {
      case "open": {
        if (!state.entries.some((e) => e.id === action.id)) throw new DemoActionError("No such entry in the sample.");
        // Opening an entry changes nothing: it's a page to read.
        return make(state.entries, { ...base, view: "reading", openId: action.id });
      }
      case "edit": {
        const e = state.entries.find((x) => x.id === state.openId);
        if (!e) throw new DemoActionError("Open an entry first.");
        return make(state.entries, { ...base, view: "writing", openId: e.id, draft: { id: e.id, title: e.title ?? "", content: e.content, date: e.date } });
      }
      case "new":
        return make(state.entries, { ...base, view: "writing", draft: { id: `sample-new-${state.entries.length + 1}`, title: "", content: "", date: DEMO_TODAY } });
      case "title":
      case "write": {
        if (!state.draft) throw new DemoActionError("Start writing first.");
        const draft = action.type === "title" ? { ...state.draft, title: String(action.text).slice(0, 120) } : { ...state.draft, content: String(action.text).slice(0, MAX) };
        return { ...state, draft, save: "saving", changedAt: now, finished: null };
      }
      case "quiet":
        if (state.view !== "writing") throw new DemoActionError("Distraction-free writing is for the writing page.");
        return { ...state, quiet: Boolean(action.on) };
      case "search":
        return make(state.entries, { ...state, query: String(action.query).slice(0, 80), view: "library" });
      case "filter":
        if (!["all", "pinned", "important", "files"].includes(action.flag)) throw new DemoActionError("Unknown filter.");
        return make(state.entries, { ...state, flag: action.flag, view: "library" });
      case "finish": {
        if (!state.draft) throw new DemoActionError("There's nothing to finish.");
        const d = state.draft;
        const words = { content: d.content, title: d.title, fileIds: [] as string[] };
        const exists = state.entries.some((e) => e.id === d.id);
        // A new page with nothing written keeps nothing, as in the real diary.
        if (!exists && !hasWords(words)) return make(state.entries, { ...base, view: "library" });
        const at = new Date(now).toISOString();
        const entry: Reflection = { ...(state.entries.find((e) => e.id === d.id) ?? { id: d.id, createdAt: at }), date: d.date, title: d.title, content: d.content, updatedAt: at } as Reflection;
        const entries = exists ? state.entries.map((e) => (e.id === d.id ? entry : e)) : [entry, ...state.entries];
        return make(entries, { ...base, view: "library", finished: d.id });
      }
      case "back":
        return make(state.entries, { ...base, view: "library" });
      default:
        throw new DemoActionError("Unknown action.");
    }
  },
  tick(state, clock) {
    // The real diary saves 1.2 s after the last change; the sample shows the same, on its own clock.
    if (state.save === "saving" && state.changedAt !== null && clock.now() - state.changedAt >= AUTOSAVE_MS) return { ...state, save: "saved" };
    return state;
  },
};
