"use client";

import { ArrowLeft, Check, Feather, PenLine, Pin, Star } from "lucide-react";
import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { diaryEngine, type DiaryDemoAction, type DiaryDemoState } from "@/lib/discover/demos/diary";
import { cn } from "@/lib/utils";
import styles from "../discover.module.css";
import type { DemoProps } from "../demo-stage";
import { useDemoSession, useVirtualTime } from "./use-session";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "Write and finish an entry"
   A miniature Personal Diary over made-up entries, with SOLACE's own
   rules (lib/discover/demos/diary.ts): the library grouped as the
   diary groups it, "Find a memory", reading an entry, a page made for
   writing that saves 1.2 seconds after you stop typing, and Finish.
   What's written stays in this sample and is gone when it ends: it
   never reaches the diary, the device or the account, and nobody's
   real entries are read.
   ════════════════════════════════════════════════════════════════ */

const FILTERS: { id: DiaryDemoState["flag"]; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pinned", label: "Pinned" },
  { id: "important", label: "Important" },
];

export function DiaryDemo({ id, owner }: DemoProps) {
  const { session, state, dispatch } = useDemoSession<DiaryDemoState, DiaryDemoAction>(id, "diary", diaryEngine, owner);
  const frame = useRef<HTMLDivElement>(null);
  // Real time moves the sample's clock only while it's saving, so "Saved" comes 1.2 s after the last key, as in the diary.
  useVirtualTime(session, frame, state?.save === "saving", 1);
  return (
    <div ref={frame} className={cn(styles.diary, state?.quiet && styles.quiet)} data-testid="discover-diary" data-view={state?.view ?? "loading"}>
      {state && <DiaryBody state={state} dispatch={dispatch} />}
    </div>
  );
}

function DiaryBody({ state: s, dispatch }: { state: Readonly<DiaryDemoState>; dispatch: (a: DiaryDemoAction) => void }) {
  const searchId = useId();
  const titleId = useId();
  const bodyId = useId();
  const byId = new Map(s.entries.map((e) => [e.id, e]));

  if (s.view === "reading" && s.openId) {
    const e = byId.get(s.openId)!;
    return (
      <article className={styles.sheet} aria-labelledby="discover-diary-reading" data-testid="discover-diary-reading">
        <div className={styles.diaryBar}>
          <Button variant="subtle" size="sm" onClick={() => dispatch({ type: "back" })}>
            <ArrowLeft className="h-4 w-4" aria-hidden /> Your entries
          </Button>
          <Button size="sm" variant="outline" onClick={() => dispatch({ type: "edit" })} data-testid="discover-diary-edit">
            <PenLine className="h-4 w-4" aria-hidden /> Edit
          </Button>
        </div>
        <p className={styles.paperDate}>{s.longDates[e.id]}</p>
        <h4 id="discover-diary-reading" className={styles.diaryTitleField}>
          {e.title || "Untitled"}
        </h4>
        <p className={styles.diaryReadingText}>{e.content}</p>
      </article>
    );
  }

  if (s.view === "writing" && s.draft) {
    const d = s.draft;
    return (
      <div className={styles.sheet} data-testid="discover-diary-writing">
        <div className={cn(styles.diaryBar, styles.diaryChrome)}>
          <span className={styles.saveState} role="status" aria-live="polite" data-testid="discover-diary-save" data-save={s.save}>
            {s.save === "saving" ? "Saving..." : s.save === "saved" ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden /> Saved in the sample
              </>
            ) : (
              "Nothing written yet"
            )}
          </span>
          <Button variant="subtle" size="sm" aria-pressed={s.quiet} onClick={() => dispatch({ type: "quiet", on: !s.quiet })} data-testid="discover-diary-quiet">
            <Feather className="h-4 w-4" aria-hidden /> {s.quiet ? "Show the controls" : "Distraction-free"}
          </Button>
        </div>
        <label htmlFor={titleId} className="sr-only">
          Title
        </label>
        <input id={titleId} className={cn(styles.diaryField, styles.diaryTitleField)} placeholder="Give it a title, if you like" value={d.title} maxLength={120} onChange={(e) => dispatch({ type: "title", text: e.target.value })} data-testid="discover-diary-title" />
        <label htmlFor={bodyId} className="sr-only">
          Your entry
        </label>
        <textarea id={bodyId} className={cn(styles.diaryField, styles.diaryBodyField)} placeholder="Write whatever is on your mind." value={d.content} maxLength={2000} onChange={(e) => dispatch({ type: "write", text: e.target.value })} data-testid="discover-diary-body" />
        <div className={cn(styles.diaryBar, styles.diaryChrome)}>
          <p className={styles.small}>Your own diary says “Saved on this device” here, and saves to your account when it syncs.</p>
          <Button onClick={() => dispatch({ type: "finish" })} data-testid="discover-diary-finish">
            Finish
          </Button>
        </div>
      </div>
    );
  }

  const finished = s.finished;
  return (
    <div className="grid gap-4" data-testid="discover-diary-library">
      <div className={styles.diaryBar}>
        <label htmlFor={searchId} className="sr-only">
          Find a memory
        </label>
        <input id={searchId} type="search" className={styles.diarySearch} placeholder="Find a memory" value={s.query} onChange={(e) => dispatch({ type: "search", query: e.target.value })} data-testid="discover-diary-search" />
        <Button onClick={() => dispatch({ type: "new" })} data-testid="discover-diary-new">
          <PenLine className="h-4 w-4" aria-hidden /> Write a new entry
        </Button>
      </div>
      <div className={styles.examples} role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className={styles.exampleChip} aria-pressed={s.flag === f.id} onClick={() => dispatch({ type: "filter", flag: f.id })}>
            {f.label}
          </button>
        ))}
      </div>
      {finished && (
        <p className={styles.notice} role="status" data-testid="discover-diary-finished">
          Finished. The entry is back in the library, marked below. In your own diary it would be kept; here it&apos;s gone when the sample ends.
        </p>
      )}
      {s.sections.length === 0 && <p className={styles.notice}>No entry matches “{s.query}”.</p>}
      {s.sections.map((sec) => (
        <section key={sec.key} className={styles.diarySection} aria-label={sec.label}>
          <h4 className={styles.featureLabel}>{sec.label}</h4>
          <ul className="grid gap-2">
            {sec.ids.map((eid) => {
              const e = byId.get(eid)!;
              const t = s.tiles[eid];
              return (
                <li key={eid}>
                  <button type="button" className={cn(styles.diaryEntry, finished === eid && styles.diaryFinished)} onClick={() => dispatch({ type: "open", id: eid })} data-testid={`discover-diary-entry-${eid}`}>
                    <span className={styles.tile} aria-hidden>
                      <b>{t.day}</b>
                      <small>{t.month}</small>
                    </span>
                    <span className="grid min-w-0 gap-0.5">
                      <span className="flex items-center gap-1.5 font-semibold text-paper">
                        {e.pinned && <Pin className="h-3.5 w-3.5 text-accent" aria-label="Pinned" />}
                        {e.important && <Star className="h-3.5 w-3.5 text-accent" aria-label="Important" />}
                        <span className="truncate">{e.title || "Untitled"}</span>
                      </span>
                      <span className={cn(styles.small, "line-clamp-1")}>{e.content || "Nothing written"}</span>
                      <span className="sr-only">{s.longDates[eid]}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
