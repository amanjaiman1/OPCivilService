"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Download, MoreHorizontal, PenLine, Pin, PinOff, Quote, Star, StarOff, Tag, Trash2 } from "lucide-react";
import { FilePreview } from "@/components/attachments/file-preview";
import { FileTile } from "@/components/attachments/file-tile";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useConfirmedDownload } from "@/components/ui/confirm-download";
import { useToast } from "@/components/ui/toast";
import { MOOD_WORDS, entryMarkdown, entryTitle } from "@/lib/diary";
import { longDate } from "@/lib/diary-session";
import { useChronicle } from "@/lib/store";
import type { FileRecord, Reflection } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { DiaryText } from "./diary-text";
import styles from "./diary.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT SOLACE — reading an entry
   A page of the notebook, opened again: the date, the title, the
   words as written, and what came with them. Reading changes nothing:
   no timestamp moves and nothing is saved by opening it. Edit entry is
   the one loud action; pinning, marking important, exporting and
   deleting are in More, deleting last and asking first.
   ════════════════════════════════════════════════════════════════ */

export function DiaryReader({
  id,
  origin,
  onBack,
  onEdit,
}: {
  id: string;
  /** Where on screen the entry was opened from: the page grows from there. */
  origin: { x: number; y: number } | null;
  onBack: () => void;
  onEdit: (entry: Reflection) => void;
}) {
  const entry = useChronicle((s) => s.reflections.find((r) => r.id === id) ?? null);
  const files = useChronicle((s) => s.files);
  const setFlag = useChronicle((s) => s.setDiaryFlag);
  const deleteEntry = useChronicle((s) => s.deleteReflection);
  const confirm = useConfirm();
  const toast = useToast();
  const download = useConfirmedDownload();
  const [menu, setMenu] = useState(false);
  const [preview, setPreview] = useState<FileRecord | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);

  // Opened: focus on its primary action, so the keyboard starts from there.
  useEffect(() => {
    editRef.current?.focus({ preventScroll: true });
  }, []);

  // The menu closes on Escape and on a press outside it.
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [menu]);

  if (!entry) {
    return (
      <section className={styles.reading} aria-label="Diary entry">
        <div className={styles.readBar}>
          <button type="button" className={styles.backButton} onClick={onBack}>
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back to diary
          </button>
        </div>
        <div className={cn(styles.readPage, "text-center")}>
          <h1 className={styles.readTitle}>This entry isn&apos;t in your diary any more</h1>
          <p className="mt-2 text-paper/60">It may have been deleted in another tab or on another device.</p>
        </div>
      </section>
    );
  }

  const r = entry;
  // Untitled, the first line would be said twice (as the heading and as the words): the date heads it instead.
  const titled = Boolean(r.title?.trim());
  const attached = (r.fileIds ?? []).map((fid) => files.find((f) => f.id === fid)).filter((f): f is FileRecord => Boolean(f));
  const older = Boolean((r.mood && r.mood > 0) || r.gratitude?.length);

  async function exportEntry() {
    setMenu(false);
    const fileName = `diary-${r.date}-${r.id.slice(-6)}.md`;
    const done = await download({
      title: `Download “${entryTitle(r)}”?`,
      description: "This diary entry, with everything you wrote, its tags and the names of attached files, as a Markdown file.",
      fileName,
      content: () => entryMarkdown(r, new Map(files.map((f) => [f.id, f.name]))),
      type: "text/markdown;charset=utf-8",
    });
    if (done) toast({ title: "Entry downloaded", description: fileName });
  }

  async function remove() {
    setMenu(false);
    const ok = await confirm({
      title: `Delete “${entryTitle(r)}”?`,
      description: r.fileIds?.length ? "The entry and its attachments are deleted, unless a file is also attached somewhere else." : "The entry is deleted from this account on every device.",
      confirmLabel: "Delete entry",
    });
    if (!ok) return;
    deleteEntry(r.id);
    toast({ title: "Entry deleted" });
    onBack();
  }

  const flag = (which: "pinned" | "important") => {
    setMenu(false);
    setFlag(r.id, which, !r[which]);
  };

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.975, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      style={origin ? { transformOrigin: `${origin.x}px ${origin.y}px` } : undefined}
      className={styles.reading}
      aria-labelledby={`read-${r.id}`}
      data-testid="diary-reading"
    >
      <div className={styles.readBar}>
        <button type="button" className={styles.backButton} onClick={onBack} data-testid="diary-reading-back">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to diary
        </button>
        <div className={styles.readActions}>
          <Button ref={editRef} onClick={() => onEdit(r)} data-testid="diary-edit">
            <PenLine className="h-4 w-4" aria-hidden /> Edit entry
          </Button>
          <div ref={menuRef} className="relative">
            <button type="button" className={styles.roundButton} aria-label="More actions" aria-expanded={menu} aria-haspopup="true" onClick={() => setMenu((m) => !m)} data-testid="diary-more">
              <MoreHorizontal className="h-4 w-4" aria-hidden />
            </button>
            {menu && (
              <div className={styles.menu} data-testid="diary-more-menu">
                <button type="button" className={styles.menuItem} onClick={() => flag("pinned")}>
                  {r.pinned ? <PinOff className="h-4 w-4" aria-hidden /> : <Pin className="h-4 w-4" aria-hidden />} {r.pinned ? "Unpin" : "Pin to the top"}
                </button>
                <button type="button" className={styles.menuItem} onClick={() => flag("important")}>
                  {r.important ? <StarOff className="h-4 w-4" aria-hidden /> : <Star className="h-4 w-4" aria-hidden />} {r.important ? "Not important" : "Mark as important"}
                </button>
                <button type="button" className={styles.menuItem} onClick={() => void exportEntry()}>
                  <Download className="h-4 w-4" aria-hidden /> Export this entry
                </button>
                <span className={styles.menuRule} aria-hidden />
                <button type="button" className={cn(styles.menuItem, styles.menuDanger)} onClick={() => void remove()}>
                  <Trash2 className="h-4 w-4" aria-hidden /> Delete entry
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <article className={styles.readPage}>
        <p className={styles.readDate}>
          {titled && <time dateTime={r.date}>{longDate(r.date)}</time>}
          {r.pinned && (
            <span className={styles.flag} data-kind="pinned">
              <Pin className="h-3 w-3" aria-hidden /> Pinned
            </span>
          )}
          {r.important && (
            <span className={styles.flag} data-kind="important">
              <Star className="h-3 w-3 fill-current" aria-hidden /> Important
            </span>
          )}
        </p>
        <h1 id={`read-${r.id}`} className={styles.readTitle} data-testid="diary-reading-title">
          {titled ? entryTitle(r) : <time dateTime={r.date}>{longDate(r.date)}</time>}
        </h1>
        {r.prompt && (
          <blockquote className={styles.readPrompt}>
            <Quote className="h-4 w-4 shrink-0" aria-hidden />
            <span>{r.prompt}</span>
          </blockquote>
        )}
        <DiaryText text={r.content} className={cn(styles.readText, "text-[1.04rem] leading-[1.85]")} />

        {older && (
          <div className={styles.older}>
            <p className="mb-1 font-semibold text-paper/60">From the reflection journal</p>
            {r.mood ? <p>Mood that day: {MOOD_WORDS[r.mood] ?? r.mood}</p> : null}
            {r.gratitude?.length ? <p>Grateful for: {r.gratitude.join(", ")}</p> : null}
          </div>
        )}

        {attached.length > 0 && (
          <section className={styles.readFiles} aria-label="Attachments">
            <p className={styles.groupLabel}>Attachments</p>
            <ul className="space-y-1.5">
              {attached.map((f) => (
                <li key={f.id}>
                  <FileTile record={f} onOpen={() => setPreview(f)} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {(r.category || r.tags?.length) && (
          <p className={styles.readMeta}>
            {r.category && <span className={styles.categoryChip}>{r.category}</span>}
            {(r.tags ?? []).map((t) => (
              <span key={t} className={styles.tagChip}>
                <Tag className="h-3 w-3" aria-hidden />
                {t}
              </span>
            ))}
          </p>
        )}

        <p className={styles.readFoot}>
          {r.createdAt && <span>Written {formatDate(r.createdAt.slice(0, 10))}</span>}
          {r.updatedAt && r.updatedAt !== r.createdAt && <span>Last edited {formatDate(r.updatedAt.slice(0, 10))}</span>}
        </p>
      </article>
      <FilePreview record={preview} open={Boolean(preview)} onClose={() => setPreview(null)} />
    </motion.section>
  );
}
