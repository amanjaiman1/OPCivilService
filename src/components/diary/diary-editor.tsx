"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Bold,
  CalendarDays,
  Eye,
  Check,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Lock,
  Maximize2,
  Minimize2,
  Paperclip,
  Pin,
  Quote,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { useAccount } from "@/components/account/account-session";
import { AttachmentTray } from "@/components/attachments/attachment-tray";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { DIARY_CATEGORIES, MOOD_WORDS, PROMPT_GROUPS, applyFormat, charCount, cleanTag, entryTitle, wordCount, type FormatAction } from "@/lib/diary";
import { MAX_TAGS, hasWords, longDate, withPendingTag } from "@/lib/diary-session";
import { removeStoredPaths } from "@/lib/file-storage";
import { useChronicle } from "@/lib/store";
import type { ISODate, Reflection } from "@/lib/types";
import { useToday } from "@/lib/hooks";
import { cn, formatDate } from "@/lib/utils";
import { DiaryText } from "./diary-text";
import { SaveIndicator } from "./save-indicator";
import { isSettled, useDiarySaver, type CommitOutcome } from "./use-diary-saver";
import styles from "./diary.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT SOLACE — writing
   A page to write on: the date, an optional title, and the words.
   It saves by itself a moment after you pause (use-diary-saver.ts),
   and Finish, always in the header, saves what's left at once and
   takes you back to your entries. Formatting stays light Markdown
   in plain text. Tags, prompts, files and the entry's details are a
   press away, never in the way, and never needed to finish.

   Distraction-free writing keeps this same page (nothing remounts, so
   the words, the cursor, a pending save and an upload all carry on)
   and hides everything but the title, the words, Back and Finish.
   Escape leaves it. It has nothing to do with Focus Mode's timer.
   ════════════════════════════════════════════════════════════════ */

const TOOLS: { action: FormatAction; label: string; keys?: string; icon: React.ElementType }[] = [
  { action: "bold", label: "Bold", keys: "Ctrl+B", icon: Bold },
  { action: "italic", label: "Italic", keys: "Ctrl+I", icon: Italic },
  { action: "heading", label: "Heading", icon: Heading2 },
  { action: "bullet", label: "Bulleted list", icon: List },
  { action: "number", label: "Numbered list", icon: ListOrdered },
  { action: "quote", label: "Quote", icon: Quote },
];

type Panel = "files" | "tags" | "prompts" | "details";

export interface DoneResult {
  /** The entry's id when it's in the diary afterwards. */
  id: string | null;
  /** Finish (rather than Back). */
  finished: boolean;
  outcome: CommitOutcome | { kind: "deleted" } | { kind: "discarded" };
}

export function DiaryEditor({ entry, isNew, onDone }: { entry: Reflection; isNew: boolean; onDone: (r: DoneResult) => void }) {
  const { mode } = useAccount();
  const saver = useDiarySaver({ entry, isNew, mode });
  const { draft, setDraft, draftRef, sessionFiles, sessionRef, addSessionFile, uploading, setUploading, status, changes, commit, forget, keepAsNew, kept } = saver;
  const isKept = kept.current;
  const deleteEntry = useChronicle((s) => s.deleteReflection);
  const confirm = useConfirm();
  const toast = useToast();
  const today = useToday();
  const ids = useId();

  const [mode2, setMode2] = useState<"write" | "preview">("write");
  const [focus, setFocus] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(entry.fileIds?.length ? "files" : null);
  const [tagText, setTagText] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [notice, setNotice] = useState<{ tone: "wait" | "problem"; text: string } | null>(null);
  const [pending, setPending] = useState({ running: 0, failed: 0, failedName: null as string | null });
  const area = useRef<HTMLTextAreaElement>(null);
  const dateInput = useRef<HTMLInputElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const busy = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  const uploadWaiters = useRef<(() => void)[]>([]);

  const set = <K extends keyof Reflection>(key: K, value: Reflection[K]) => setDraft((d) => ({ ...d, [key]: value }));

  // A file's upload settling (done or failed) lets a waiting Finish carry on.
  useEffect(() => {
    if (uploading) return;
    const waiting = uploadWaiters.current;
    uploadWaiters.current = [];
    waiting.forEach((w) => w());
  }, [uploading]);
  // From the tray's latest report (a ref, so an awaiting Finish reads it as it is now).
  const uploadsRunning = () => pendingRef.current.running > 0;
  const uploadsSettled = () => new Promise<void>((resolve) => (uploadsRunning() ? uploadWaiters.current.push(resolve) : resolve()));

  // The demo's bar sticks to the top of the page as well: the writing bar sticks just under it.
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>('main [role="region"][aria-label="Demo"]');
    const root = sectionRef.current;
    if (!bar || !root) return;
    const place = () => root.style.setProperty("--diary-stick", `${bar.offsetHeight + 8}px`);
    place();
    const watch = new ResizeObserver(place);
    watch.observe(bar);
    return () => watch.disconnect();
  }, []);

  // A new entry opens ready to write in.
  useEffect(() => {
    if (!isNew) return;
    const id = window.setTimeout(() => area.current?.focus({ preventScroll: true }), 60);
    return () => window.clearTimeout(id);
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Finish, or Back: everything saved first, then back to the diary. */
  const leave = useCallback(
    async (finished: boolean) => {
      if (busy.current) return;
      busy.current = true;
      setFinishing(true);
      setNotice(null);
      try {
        // A tag typed but not added counts, as Enter would have added it.
        if (tagText.trim()) {
          setDraft((d) => withPendingTag(d, tagText));
          setTagText("");
        }
        if (uploadsRunning()) {
          setNotice({ tone: "wait", text: "A file is still uploading. This finishes by itself once it's attached, or you can cancel the upload under Attach a file." });
          setPanel("files");
          await uploadsSettled();
          setNotice(null);
        }
        if (pendingRef.current.failed > 0) {
          const name = pendingRef.current.failedName;
          setNotice({ tone: "problem", text: `${name ? `“${name}”` : "A file"} couldn't be attached. Try it again or dismiss it under Attach a file, then press ${finished ? "Finish" : "Back"} again.` });
          setPanel("files");
          return;
        }
        let outcome = commit("finish");
        // Uploads that began in the meantime: wait for them too.
        while (outcome.kind === "wait-for-uploads") {
          await uploadsSettled();
          outcome = commit("finish");
        }
        if (!isSettled(outcome)) return;
        // The page is done with: no selection left behind, and out of distraction-free writing.
        window.getSelection()?.removeAllRanges();
        (document.activeElement as HTMLElement | null)?.blur?.();
        setFocus(false);
        const id = outcome.kind === "saved" ? outcome.entry.id : outcome.kind === "nothing-new" ? (outcome.entry?.id ?? null) : null;
        doneRef.current({ id, finished, outcome });
      } finally {
        busy.current = false;
        setFinishing(false);
      }
    },
    // uploadsSettled and uploadsRunning read refs; tagText is read as it is at the press.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commit, setDraft, tagText],
  );

  // Escape leaves distraction-free writing (not while a dialog is open: there it closes the dialog).
  useEffect(() => {
    if (!focus) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[role="dialog"][aria-modal="true"]')) toggleFocus(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  /** In and out of distraction-free writing, keeping the cursor where it was. */
  function toggleFocus(on: boolean) {
    const el = area.current;
    const at = el && document.activeElement === el ? [el.selectionStart, el.selectionEnd] : null;
    setFocus(on);
    requestAnimationFrame(() => {
      if (!el || mode2 !== "write") return;
      el.focus({ preventScroll: false });
      if (at) el.setSelectionRange(at[0], at[1]);
    });
  }

  function format(action: FormatAction) {
    const el = area.current;
    if (!el) return;
    const next = applyFormat(draftRef.current.content, el.selectionStart, el.selectionEnd, action);
    set("content", next.value);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.start, next.end);
    });
  }

  function addTag(raw: string) {
    const t = cleanTag(raw);
    setTagText("");
    if (!t) return;
    setDraft((d) => withPendingTag(d, t));
  }

  function changeDate() {
    const el = dateInput.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
    }
  }

  async function remove() {
    if (!kept.current) {
      if (hasWords(draftRef.current)) {
        const ok = await confirm({ title: "Discard this entry?", description: "What you've written here isn't kept.", confirmLabel: "Discard", tone: "danger" });
        if (!ok) return;
      }
      // Never kept: let go of anything uploaded for it.
      const stored = new Set(useChronicle.getState().files.map((f) => f.path));
      const paths = sessionRef.current.filter((s) => s.created && !stored.has(s.record.path)).map((s) => s.record.path);
      if (paths.length) void removeStoredPaths(paths);
      forget();
      doneRef.current({ id: null, finished: false, outcome: { kind: "discarded" } });
      return;
    }
    const d = draftRef.current;
    const ok = await confirm({
      title: `Delete “${entryTitle(d)}”?`,
      description: d.fileIds?.length ? "The entry and its attachments are deleted, unless a file is also attached somewhere else." : "The entry is deleted from this account on every device.",
      confirmLabel: "Delete entry",
    });
    if (!ok) return;
    forget();
    deleteEntry(d.id);
    toast({ title: "Entry deleted" });
    doneRef.current({ id: null, finished: false, outcome: { kind: "deleted" } });
  }

  const words = wordCount(draft.content);
  const chars = charCount(draft.content);
  const older = Boolean((draft.mood && draft.mood > 0) || draft.gratitude?.length);
  const fileCount = (draft.fileIds?.length ?? 0) + pending.running;
  const tagCount = draft.tags?.length ?? 0;
  const failed = status.phase === "failed" ? status.reason : null;

  const toggle = (p: Panel) => setPanel((cur) => (cur === p ? null : p));
  const extras: { id: Panel; label: string; icon: React.ElementType; count?: number; on?: boolean }[] = [
    { id: "files", label: "Attach a file", icon: Paperclip, count: fileCount },
    { id: "tags", label: "Add tags", icon: Tag, count: tagCount },
    { id: "prompts", label: "Need inspiration?", icon: Sparkles, on: Boolean(draft.prompt) },
    { id: "details", label: "Entry details", icon: SlidersHorizontal, on: Boolean(draft.category || draft.pinned || draft.important) },
  ];

  return (
    <motion.section
      ref={sectionRef}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={styles.writing}
      data-focus={focus ? "true" : undefined}
      aria-label={isNew ? "New diary entry" : `Writing: ${entryTitle(draft)}`}
      data-testid="diary-writing"
    >
      <h1 className="sr-only">{isNew ? "A new diary entry" : `Editing “${entryTitle(entry)}”`}</h1>

      {/* The header: back, how the save stands, Finish. It stays at the top through a long entry. */}
      <div className={styles.writeBar}>
        <button type="button" className={styles.backButton} onClick={() => void leave(false)} disabled={finishing} aria-label="Back to diary" data-testid="diary-back">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          <span className={styles.backLong}>Back to diary</span>
          <span className={styles.backShort}>Diary</span>
        </button>
        <SaveIndicator status={status} changes={changes} uploads={pending.running > 0} mode={mode} onRetry={() => commit("autosave")} />
        <div className={styles.writeBarEnd}>
          <Tooltip content={focus ? "Leave distraction-free writing (Esc)" : "Distraction-free writing"} describe={false}>
            <button type="button" className={styles.roundButton} onClick={() => toggleFocus(!focus)} aria-pressed={focus} aria-label="Distraction-free writing" data-testid="diary-focus-toggle">
              {focus ? <Minimize2 className="h-4 w-4" aria-hidden /> : <Maximize2 className="h-4 w-4" aria-hidden />}
            </button>
          </Tooltip>
          <Button onClick={() => void leave(true)} busy={finishing} className={styles.finish} hint="Saves now and takes you back to your entries. You can open it again any time." data-testid="diary-finish">
            {!finishing && <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden />}
            Finish
          </Button>
        </div>
      </div>

      {notice && (
        <p className={styles.notice} data-tone={notice.tone} role={notice.tone === "problem" ? "alert" : "status"} data-testid="diary-notice">
          {notice.tone === "problem" ? <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden /> : <Paperclip className="h-4 w-4 shrink-0" aria-hidden />}
          <span>{notice.text}</span>
        </p>
      )}
      {failed === "deleted" && (
        <div className={styles.notice} data-tone="problem" role="alert" data-testid="diary-deleted-elsewhere">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
          <span>This entry was deleted in another tab or on another device. Your words are still here.</span>
          <span className={styles.noticeActions}>
            <Button size="sm" onClick={() => keepAsNew()}>
              Save as a new entry
            </Button>
          </span>
        </div>
      )}
      {(failed === "storage" || failed === "error") && (
        <div className={styles.notice} data-tone="problem" role="alert" data-testid="diary-save-failed">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
          <span>
            {failed === "storage" ? "This browser didn't keep your last change, so it's only in this tab for now. Your words are still here." : "Something went wrong while saving. Your words are still here."}
          </span>
          <span className={styles.noticeActions}>
            <Button size="sm" onClick={() => commit("autosave")} data-testid="diary-retry">
              Try again
            </Button>
          </span>
        </div>
      )}

      {/* The page. */}
      <div className={styles.sheet}>
        <div className={styles.sheetTop}>
          <div className={styles.dateRow}>
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden />
            <button type="button" className={styles.dateButton} onClick={changeDate} aria-label={`Date: ${longDate(draft.date)}. Change the date`} data-testid="diary-date">
              {longDate(draft.date)}
            </button>
            <label className="sr-only" htmlFor={`${ids}-date`}>
              Date of the entry
            </label>
            <input
              id={`${ids}-date`}
              ref={dateInput}
              type="date"
              value={draft.date}
              max={today}
              tabIndex={-1}
              onChange={(e) => e.target.value && e.target.value <= today && set("date", e.target.value as ISODate)}
              className={styles.dateInput}
              data-testid="diary-date-input"
            />
          </div>

          {draft.prompt && (
            <div className={styles.promptChip} data-testid="diary-prompt">
              <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <p className="min-w-0 flex-1">{draft.prompt}</p>
              <button type="button" onClick={() => set("prompt", undefined)} aria-label="Remove the prompt" className={styles.chipClose}>
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          )}

          <label className="sr-only" htmlFor={`${ids}-title`}>
            Title
          </label>
          <input
            id={`${ids}-title`}
            value={draft.title ?? ""}
            onChange={(e) => set("title", e.target.value)}
            maxLength={120}
            placeholder="Give this moment a title..."
            autoComplete="off"
            className={styles.titleInput}
            data-testid="diary-title"
          />
        </div>

        <div className={styles.toolRow}>
          <div role="toolbar" aria-label="Formatting" className={styles.tools}>
            {TOOLS.map((t) => (
              <Tooltip key={t.action} content={t.keys ? `${t.label} (${t.keys})` : t.label} describe={false}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => format(t.action)} disabled={mode2 === "preview"} aria-label={t.label} className={styles.tool}>
                  <t.icon className="h-4 w-4" aria-hidden />
                </button>
              </Tooltip>
            ))}
          </div>
          <button type="button" className={styles.previewToggle} aria-pressed={mode2 === "preview"} onClick={() => setMode2((m) => (m === "write" ? "preview" : "write"))} data-testid="diary-preview">
            <Eye className="h-4 w-4" aria-hidden /> Preview
          </button>
        </div>

        {mode2 === "write" ? (
          <>
            <label className="sr-only" htmlFor={`${ids}-body`}>
              Entry
            </label>
            <textarea
              id={`${ids}-body`}
              ref={area}
              value={draft.content}
              onChange={(e) => set("content", e.target.value)}
              onKeyDown={(e) => {
                if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
                const k = e.key.toLowerCase();
                if (k === "b" || k === "i") {
                  e.preventDefault();
                  format(k === "b" ? "bold" : "italic");
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  void leave(true);
                }
              }}
              placeholder="Whatever is on your mind, this space is yours."
              className={styles.canvas}
              style={{ fieldSizing: "content" } as React.CSSProperties}
              data-testid="diary-body"
            />
          </>
        ) : (
          <div className={styles.preview} onClick={() => setMode2("write")} title="Tap the words to keep writing">
            <DiaryText text={draft.content} className={cn(styles.readText, "mt-0 text-[1.05rem] leading-[1.9]")} />
          </div>
        )}

        {older && (
          <div className={styles.older}>
            <p className="mb-1 font-semibold text-paper/60">From the reflection journal</p>
            {draft.mood ? <p>Mood that day: {MOOD_WORDS[draft.mood] ?? draft.mood}</p> : null}
            {draft.gratitude?.length ? <p>Grateful for: {draft.gratitude.join(", ")}</p> : null}
          </div>
        )}
      </div>

      {/* What's optional: a press away, never needed to finish. Kept mounted, so an upload carries on with a panel closed. */}
      <div className={styles.extras}>
        <div className={styles.extraButtons} role="group" aria-label="Optional">
          {extras.map((x) => (
            <button
              key={x.id}
              type="button"
              className={styles.extraButton}
              aria-expanded={panel === x.id}
              aria-controls={`${ids}-${x.id}`}
              data-on={x.on || (x.count ?? 0) > 0 ? "true" : undefined}
              onClick={() => toggle(x.id)}
              data-testid={`diary-extra-${x.id}`}
            >
              <x.icon className="h-4 w-4" aria-hidden />
              {x.label}
              {(x.count ?? 0) > 0 && <span className={styles.extraCount}>{x.count}</span>}
            </button>
          ))}
        </div>

        <div id={`${ids}-files`} hidden={panel !== "files"} className={styles.extraPanel}>
          <AttachmentTray
            entryDate={draft.date}
            otherDates={NO_DATES}
            fileIds={draft.fileIds ?? []}
            onChange={(next) => set("fileIds", next)}
            sessionFiles={sessionFiles}
            onSessionFile={addSessionFile}
            onReplace={noop}
            onBusyChange={setUploading}
            onPendingChange={setPending}
          />
        </div>

        <div id={`${ids}-tags`} hidden={panel !== "tags"} className={styles.extraPanel}>
          <div className={styles.tagBox}>
            {(draft.tags ?? []).map((t) => (
              <span key={t} className={styles.tagChip}>
                #{t}
                <button type="button" onClick={() => set("tags", (draft.tags ?? []).filter((x) => x !== t))} aria-label={`Remove the tag ${t}`} className={styles.chipClose}>
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </span>
            ))}
            <label className="sr-only" htmlFor={`${ids}-tag`}>
              Add a tag
            </label>
            <input
              id={`${ids}-tag`}
              value={tagText}
              onChange={(e) => setTagText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addTag(tagText);
                } else if (e.key === "Backspace" && !tagText && draft.tags?.length) {
                  set("tags", draft.tags.slice(0, -1));
                }
              }}
              onBlur={() => tagText && addTag(tagText)}
              disabled={tagCount >= MAX_TAGS}
              placeholder={tagCount >= MAX_TAGS ? `${MAX_TAGS} tags is the most` : draft.tags?.length ? "Add another" : "Add tags, e.g. exam stress"}
              className={styles.tagInput}
              data-testid="diary-tag-input"
            />
          </div>
          <p className={styles.panelHint}>Press Enter or a comma to add one. Tags help you find entries again.</p>
        </div>

        <div id={`${ids}-prompts`} hidden={panel !== "prompts"} className={styles.extraPanel}>
          <p className={styles.panelHint}>A question to start from, if you&apos;d like one. You don&apos;t have to answer it.</p>
          {PROMPT_GROUPS.map((g) => (
            <div key={g.group} className="mt-3">
              <p className={styles.groupLabel}>{g.group}</p>
              <div className="flex flex-wrap gap-1.5">
                {g.prompts.map((p) => (
                  <button key={p} type="button" aria-pressed={draft.prompt === p} onClick={() => set("prompt", draft.prompt === p ? undefined : p)} className={styles.promptOption}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div id={`${ids}-details`} hidden={panel !== "details"} className={styles.extraPanel}>
          <div className={styles.details}>
            <label className={styles.detailRow}>
              <span>
                <span className={styles.detailName}>Category</span>
                <span className={styles.detailHint}>A word for what kind of entry this is.</span>
              </span>
              <Select value={draft.category ?? ""} onChange={(e) => set("category", e.target.value || undefined)} className="h-10 w-auto min-w-[10rem]" data-testid="diary-category">
                <option value="">No category</option>
                {DIARY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                {draft.category && !(DIARY_CATEGORIES as readonly string[]).includes(draft.category) && <option value={draft.category}>{draft.category}</option>}
              </Select>
            </label>
            <div className={styles.detailRow}>
              <span>
                <span className={styles.detailName}>
                  <Star className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> Important
                </span>
                <span className={styles.detailHint}>Easy to find again with the Important filter.</span>
              </span>
              <Switch checked={Boolean(draft.important)} onChange={(on) => set("important", on || undefined)} label="Important" />
            </div>
            <div className={styles.detailRow}>
              <span>
                <span className={styles.detailName}>
                  <Pin className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> Pin to the top
                </span>
                <span className={styles.detailHint}>Pinned entries come first in your diary.</span>
              </span>
              <Switch checked={Boolean(draft.pinned)} onChange={(on) => set("pinned", on || undefined)} label="Pin to the top" />
            </div>
          </div>
        </div>
      </div>

      <footer className={styles.writeFoot}>
        <span className="tabular" data-testid="diary-counts">
          {words} {words === 1 ? "word" : "words"} · {chars} {chars === 1 ? "character" : "characters"}
        </span>
        <span className={styles.footPrivate}>
          <Lock className="h-3 w-3" aria-hidden /> Private to you. Not read by reviews, the coach, habits or reminders.
        </span>
        {!isNew && entry.createdAt && <span>Written {formatDate(entry.createdAt.slice(0, 10))}</span>}
        <button type="button" onClick={() => void remove()} className={styles.quietDanger} data-testid="diary-delete">
          <Trash2 className="h-3.5 w-3.5" aria-hidden /> {isKept ? "Delete entry" : "Discard"}
        </button>
      </footer>
    </motion.section>
  );
}

const NO_DATES: ISODate[] = [];
const noop = () => undefined;
