"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronLeft, ChevronRight, Download, Feather, Lock, MoreHorizontal, Paperclip, Pin, Search, SlidersHorizontal, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Segmented } from "@/components/ui/misc";
import { ShowMeHowButton } from "@/components/walkthrough/walkthrough-button";
import { DIARY_CATEGORIES, NO_DIARY_FILTER, PROMPT_GROUPS, allTags, byMonth, entryTitle, excerpt, filterEntries, promptOfTheDay, sortEntries, type DiaryFilter } from "@/lib/diary";
import { activeFilters, dateTile, isFiltering, librarySections, type LibraryView } from "@/lib/diary-session";
import { useChronicle } from "@/lib/store";
import type { ISODate, Reflection } from "@/lib/types";
import { cn, formatDate, fromISODate } from "@/lib/utils";
import { DiaryNotebook } from "./diary-notebook";
import styles from "./diary.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT SOLACE — the diary's first page
   A welcome and one action (Write a new entry), a prompt for the day
   if it helps, then every entry: pinned first, then by month. Search
   is always there; the rest of the filters wait behind Filters, and
   what's in use shows as chips that clear one by one or together.
   The timeline and the calendar are other ways to look, not the
   default. Exporting is in More, and says whether it's everything or
   only what's shown.

   Nothing here reads an entry beyond what it shows: the title and a
   line of it (lib/diary.ts entryTitle and excerpt), its date, its
   category and its marks.
   ════════════════════════════════════════════════════════════════ */

export interface LibraryState {
  filter: DiaryFilter;
  view: LibraryView;
  month: string;
}

export function DiaryLibrary({
  entries,
  state,
  onState,
  today,
  reveal,
  highlight,
  notice,
  onOpen,
  onWrite,
  onExport,
}: {
  entries: Reflection[];
  state: LibraryState;
  onState: (s: LibraryState) => void;
  today: ISODate;
  /** The notebook opens, as the diary does (first time this visit). */
  reveal: boolean;
  /** The entry just finished: marked a moment, and brought into view. */
  highlight: string | null;
  notice: string | null;
  onOpen: (id: string, origin: { x: number; y: number }) => void;
  onWrite: (opts?: { prompt?: string; date?: ISODate }) => void;
  onExport: (list: Reflection[], filtered: boolean) => void;
}) {
  const { filter, view, month } = state;
  const sorted = useMemo(() => sortEntries(entries), [entries]);
  const shown = useMemo(() => filterEntries(sorted, filter), [sorted, filter]);
  const filtering = isFiltering(filter);
  const setFilter = (f: DiaryFilter) => onState({ ...state, filter: f });
  const empty = entries.length === 0;

  return (
    <div className={styles.library} data-testid="diary-library">
      <section className={styles.hero} aria-labelledby="diary-title" data-reveal={reveal ? "true" : undefined}>
        <div className={styles.heroText}>
          <div className={styles.heroTitleRow}>
            <h1 id="diary-title" className={styles.heroTitle}>
              Personal Diary
            </h1>
            <ShowMeHowButton />
          </div>
          <p className={styles.heroStatement}>A little space for yourself.</p>
          <p className={styles.heroLede}>A thought, a memory, or simply something you want to remember.</p>
          {!empty && (
            <div className={styles.heroActions}>
              <Button size="lg" onClick={() => onWrite()} className={styles.writeButton} data-testid="diary-write-new" data-walkthrough-target="diary.new">
                <Feather className="h-[1.1rem] w-[1.1rem]" aria-hidden /> Write a new entry
              </Button>
            </div>
          )}
          <p className={styles.heroPrivate}>
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden /> Private writing. It isn&apos;t read by your reviews, the coach, your habits or reminders.
          </p>
        </div>
        <DiaryNotebook reveal={reveal} blank={empty} className={styles.heroNotebook} />
      </section>

      {empty ? (
        <section className={styles.empty} aria-labelledby="diary-empty-title" data-testid="diary-empty">
          <h2 id="diary-empty-title" className={styles.emptyTitle}>
            Every story starts somewhere.
          </h2>
          <p className={styles.emptyText}>Write a few words about today, or anything that is on your mind.</p>
          <Button size="lg" onClick={() => onWrite()} className={styles.writeButton} data-testid="diary-write-first">
            <Feather className="h-[1.1rem] w-[1.1rem]" aria-hidden /> Write your first entry
          </Button>
          <Inspiration today={today} onWrite={onWrite} quiet />
        </section>
      ) : (
        <>
          <Inspiration today={today} onWrite={onWrite} />

          <section className={styles.entries} aria-labelledby="diary-entries-title">
            <div className={styles.entriesHead}>
              <div>
                <h2 id="diary-entries-title" className={styles.sectionTitle}>
                  Your entries
                </h2>
                <p className={styles.sectionCount} data-testid="diary-count">
                  {filtering ? `${shown.length} of ${entries.length} shown` : `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`}
                </p>
              </div>
              <div className={styles.entriesTools}>
                <Segmented<LibraryView>
                  label="How to show entries"
                  compact
                  value={view}
                  onChange={(v) => onState({ ...state, view: v })}
                  options={[
                    { value: "list", label: "List" },
                    { value: "timeline", label: "Timeline" },
                    { value: "calendar", label: "Calendar" },
                  ]}
                />
                <ExportMenu count={entries.length} shown={shown.length} filtering={filtering} onExport={(all) => onExport(all ? sorted : shown, !all && filtering)} />
              </div>
            </div>

            <Finder filter={filter} onFilter={setFilter} entries={entries} today={today} />

            {notice && (
              <p className={styles.libraryNotice} role="status" data-testid="diary-library-notice">
                {notice}
              </p>
            )}

            {view === "calendar" && (
              <DiaryCalendar
                month={month}
                onMonth={(m) => onState({ ...state, month: m })}
                entries={entries}
                today={today}
                selectedDate={filter.date}
                onPickDate={(d) => setFilter({ ...filter, date: filter.date === d ? null : d })}
                onWrite={(d) => onWrite({ date: d })}
              />
            )}

            {shown.length === 0 ? (
              <div className={styles.noMatch}>
                <p>{filtering ? "No entries match." : "No entries yet."}</p>
                {filtering && (
                  <button type="button" className={styles.linkButton} onClick={() => setFilter(NO_DIARY_FILTER)}>
                    Clear filters
                  </button>
                )}
              </div>
            ) : view === "timeline" ? (
              <Timeline entries={shown} highlight={highlight} onOpen={onOpen} />
            ) : view === "calendar" ? (
              <EntryGrid entries={filter.date ? shown : shown.filter((r) => r.date.startsWith(month))} highlight={highlight} onOpen={onOpen} emptyText={`No entries in ${monthLabel(month)}.`} />
            ) : (
              <Sections entries={shown} highlight={highlight} onOpen={onOpen} />
            )}
          </section>
        </>
      )}
    </div>
  );
}

const monthLabel = (m: string) => fromISODate(`${m}-01`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

/* ── a prompt for the day ─────────────────────────────────────── */

function Inspiration({ today, onWrite, quiet = false }: { today: ISODate; onWrite: (o?: { prompt?: string }) => void; quiet?: boolean }) {
  const prompt = promptOfTheDay(today);
  const [open, setOpen] = useState(false);
  return (
    <section className={styles.inspire} data-quiet={quiet ? "true" : undefined} aria-labelledby="diary-inspire-title" data-testid="diary-inspiration">
      <p id="diary-inspire-title" className={styles.inspireLabel}>
        If you&apos;d like a place to start
      </p>
      <p className={styles.inspirePrompt}>
        <span aria-hidden className={styles.inspireMark}>
          “
        </span>
        {prompt}
      </p>
      <div className={styles.inspireActions}>
        <Button variant="outline" onClick={() => onWrite({ prompt })} data-testid="diary-write-prompt">
          Write with this prompt
        </Button>
        <button type="button" className={styles.linkButton} aria-expanded={open} aria-controls="diary-prompt-library" onClick={() => setOpen((o) => !o)}>
          More prompts <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-200", open && "rotate-180")} aria-hidden />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id="diary-prompt-library"
            key="prompts"
            initial={{ height: 0, opacity: 0, overflow: "hidden" }}
            animate={{ height: "auto", opacity: 1, transitionEnd: { overflow: "visible" } }}
            exit={{ height: 0, opacity: 0, overflow: "hidden" }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className={styles.promptLibrary}>
              {PROMPT_GROUPS.map((g) => (
                <div key={g.group}>
                  <p className={styles.groupLabel}>{g.group}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {g.prompts.map((p) => (
                      <button key={p} type="button" className={styles.promptOption} onClick={() => onWrite({ prompt: p })}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/* ── search and filters ──────────────────────────────────────── */

function Finder({ filter, onFilter, entries, today }: { filter: DiaryFilter; onFilter: (f: DiaryFilter) => void; entries: Reflection[]; today: ISODate }) {
  const [open, setOpen] = useState(false);
  const tags = useMemo(() => allTags(entries), [entries]);
  const chips = activeFilters(filter, (d) => formatDate(d));
  const extra = chips.filter((c) => c.key !== "query").length;
  return (
    <div className={styles.finder}>
      <div className={styles.finderRow}>
        <label className={styles.search}>
          <span className="sr-only">Search the diary</span>
          <Search className={styles.searchIcon} aria-hidden />
          <Input value={filter.query} onChange={(e) => onFilter({ ...filter, query: e.target.value })} placeholder="Find a memory..." className={styles.searchInput} data-testid="diary-search" />
        </label>
        <button type="button" className={styles.filterButton} aria-expanded={open} aria-controls="diary-filters" onClick={() => setOpen((o) => !o)} data-testid="diary-filters-toggle">
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          Filters
          {extra > 0 && <span className={styles.extraCount}>{extra}</span>}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id="diary-filters"
            key="filters"
            initial={{ height: 0, opacity: 0, overflow: "hidden" }}
            animate={{ height: "auto", opacity: 1, transitionEnd: { overflow: "visible" } }}
            exit={{ height: 0, opacity: 0, overflow: "hidden" }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className={styles.filters} data-testid="diary-filters">
              <div className={styles.filterGroup} role="group" aria-label="Show">
                <p className={styles.groupLabel}>Show</p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["all", "All entries"],
                      ["pinned", "Pinned"],
                      ["important", "Important"],
                      ["files", "With attachments"],
                    ] as const
                  ).map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={filter.flag === id} onClick={() => onFilter({ ...filter, flag: id })} className={styles.filterChip}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.filterFields}>
                <label className={styles.filterField}>
                  <span className={styles.groupLabel}>Category</span>
                  <Select value={filter.category} onChange={(e) => onFilter({ ...filter, category: e.target.value })} className="h-10" data-testid="diary-filter-category">
                    <option value="">Any category</option>
                    {DIARY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className={styles.filterField}>
                  <span className={styles.groupLabel}>Date</span>
                  <Input type="date" value={filter.date ?? ""} max={today} onChange={(e) => onFilter({ ...filter, date: (e.target.value || null) as ISODate | null })} className="h-10" data-testid="diary-filter-date" />
                </label>
              </div>
              {tags.length > 0 && (
                <div className={styles.filterGroup} role="group" aria-label="Tags">
                  <p className={styles.groupLabel}>Tags</p>
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((t) => (
                      <button key={t} type="button" aria-pressed={filter.tag === t} onClick={() => onFilter({ ...filter, tag: filter.tag === t ? "" : t })} className={styles.filterChip}>
                        #{t}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {chips.length > 0 && (
        <div className={styles.activeFilters} aria-label="Filters in use">
          {chips.map((c) => (
            <span key={c.key} className={styles.activeChip}>
              {c.label}
              <button type="button" onClick={() => onFilter(c.without)} aria-label={`Remove the filter ${c.label}`} className={styles.chipClose}>
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          ))}
          <button type="button" className={styles.linkButton} onClick={() => onFilter(NO_DIARY_FILTER)} data-testid="diary-clear-filters">
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

/* ── export ──────────────────────────────────────────────────── */

function ExportMenu({ count, shown, filtering, onExport }: { count: number; shown: number; filtering: boolean; onExport: (all: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" className={styles.roundButton} aria-label="More: export" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)} data-testid="diary-library-more">
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </button>
      {open && (
        <div className={cn(styles.menu, styles.menuRight)}>
          <button
            type="button"
            className={styles.menuItem}
            onClick={() => {
              setOpen(false);
              onExport(true);
            }}
            data-testid="diary-export-all"
          >
            <Download className="h-4 w-4" aria-hidden /> Export all entries ({count})
          </button>
          {filtering && (
            <button
              type="button"
              className={styles.menuItem}
              disabled={!shown}
              onClick={() => {
                setOpen(false);
                onExport(false);
              }}
              data-testid="diary-export-shown"
            >
              <Download className="h-4 w-4" aria-hidden /> Export the {shown} shown
            </button>
          )}
          <p className={styles.menuNote}>As a Markdown file. It asks first.</p>
        </div>
      )}
    </div>
  );
}

/* ── the entries ─────────────────────────────────────────────── */

function Sections({ entries, highlight, onOpen }: { entries: Reflection[]; highlight: string | null; onOpen: (id: string, o: { x: number; y: number }) => void }) {
  const sections = useMemo(() => librarySections(entries), [entries]);
  return (
    <div className={styles.sections}>
      {sections.map((s) => (
        <section key={s.key} aria-labelledby={`diary-sec-${s.key}`} className={styles.section}>
          <h3 id={`diary-sec-${s.key}`} className={styles.monthLabel}>
            {s.key === "pinned" && <Pin className="h-3.5 w-3.5" aria-hidden />}
            {s.label}
          </h3>
          <ul className={styles.cardList}>
            {s.entries.map((r, i) => (
              <li key={r.id}>
                <EntryCard entry={r} index={i} highlight={highlight === r.id} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function EntryGrid({ entries, highlight, onOpen, emptyText }: { entries: Reflection[]; highlight: string | null; onOpen: (id: string, o: { x: number; y: number }) => void; emptyText: string }) {
  if (!entries.length) return <p className={styles.noMatch}>{emptyText}</p>;
  return (
    <ul className={cn(styles.cardList, "mt-4")}>
      {sortEntries(entries).map((r, i) => (
        <li key={r.id}>
          <EntryCard entry={r} index={i} highlight={highlight === r.id} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

function Timeline({ entries, highlight, onOpen }: { entries: Reflection[]; highlight: string | null; onOpen: (id: string, o: { x: number; y: number }) => void }) {
  return (
    <div className={styles.sections}>
      {byMonth(entries).map((g) => (
        <section key={g.key} aria-labelledby={`diary-tl-${g.key}`} className={styles.section}>
          <h3 id={`diary-tl-${g.key}`} className={styles.monthLabel}>
            {g.label}
          </h3>
          <ol className={styles.timeline}>
            {g.entries.map((r, i) => (
              <li key={r.id} className={styles.timelineItem} data-important={r.important ? "true" : undefined}>
                <EntryCard entry={r} index={i} highlight={highlight === r.id} onOpen={onOpen} compact />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function EntryCard({ entry: r, index, highlight, onOpen, compact = false }: { entry: Reflection; index: number; highlight: boolean; onOpen: (id: string, o: { x: number; y: number }) => void; compact?: boolean }) {
  const tile = dateTile(r.date);
  const text = excerpt(r, compact ? 90 : 150);
  const files = r.fileIds?.length ?? 0;
  const ref = useRef<HTMLButtonElement>(null);
  // Just finished: brought into view, gently.
  useEffect(() => {
    if (!highlight) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }, [highlight]);
  return (
    <motion.button
      ref={ref}
      type="button"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.21, ease: [0.22, 1, 0.36, 1], delay: Math.min(index, 6) * 0.035 }}
      onClick={(e) => {
        const b = e.currentTarget.getBoundingClientRect();
        onOpen(r.id, { x: b.left + b.width / 2, y: b.top + b.height / 2 });
      }}
      className={styles.card}
      data-compact={compact ? "true" : undefined}
      data-highlight={highlight ? "true" : undefined}
      data-testid="diary-entry"
      data-entry-id={r.id}
    >
      <span className={styles.tile} aria-hidden>
        <span className={styles.tileWeekday}>{tile.weekday}</span>
        <span className={styles.tileDay}>{tile.day}</span>
        <span className={styles.tileMonth}>{tile.month}</span>
      </span>
      <span className={styles.cardBody}>
        <span className={styles.cardTitleRow}>
          <span className={styles.cardTitle} data-testid="diary-entry-title">
            {entryTitle(r)}
          </span>
          <span className={styles.cardMarks}>
            {r.pinned && <Pin className="h-3.5 w-3.5" aria-label="Pinned" />}
            {r.important && <Star className={cn("h-3.5 w-3.5 fill-current", styles.starMark)} aria-label="Important" />}
            {files > 0 && (
              <span className={styles.fileMark} aria-label={`${files} ${files === 1 ? "attachment" : "attachments"}`}>
                <Paperclip className="h-3.5 w-3.5" aria-hidden />
                {files > 1 ? files : null}
              </span>
            )}
          </span>
        </span>
        {text && <span className={styles.cardExcerpt}>{text}</span>}
        <span className={styles.cardMeta}>
          <span className="sr-only">{formatDate(r.date)}</span>
          {r.category && <span className={styles.categoryChip}>{r.category}</span>}
        </span>
      </span>
      {highlight && (
        <span className={styles.savedMark} aria-hidden data-testid="diary-saved-mark">
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10" />
            <path d="M7.5 12.5l3 3 6-6.5" />
          </svg>
        </span>
      )}
      {highlight && <span className="sr-only">Just saved</span>}
    </motion.button>
  );
}

/* ── the calendar ────────────────────────────────────────────── */

function DiaryCalendar({
  month,
  onMonth,
  entries,
  today,
  selectedDate,
  onPickDate,
  onWrite,
}: {
  month: string;
  onMonth: (m: string) => void;
  entries: Reflection[];
  today: ISODate;
  selectedDate: ISODate | null;
  onPickDate: (d: ISODate) => void;
  onWrite: (d: ISODate) => void;
}) {
  const weekStart = useChronicle((s) => s.profile.weekStart) ?? 1;
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) if (e.date.startsWith(month)) m.set(e.date, (m.get(e.date) ?? 0) + 1);
    return m;
  }, [entries, month]);
  const first = fromISODate(`${month}-01`);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() - (weekStart % 7) + 7) % 7;
  const shift = (by: number) => {
    const d = new Date(first.getFullYear(), first.getMonth() + by, 1);
    onMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (
    <div className={styles.calendar} data-testid="diary-calendar">
      <div className={styles.calendarHead}>
        <p className={styles.calendarMonth}>{first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
        <div className="flex gap-1">
          <button type="button" aria-label="Previous month" onClick={() => shift(-1)} className={styles.roundButton}>
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" aria-label="Next month" disabled={month >= today.slice(0, 7)} onClick={() => shift(1)} className={styles.roundButton}>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
      <div className={styles.calendarNames} aria-hidden>
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i}>{names[(weekStart + i) % 7]}</span>
        ))}
      </div>
      <div className={styles.calendarGrid}>
        {Array.from({ length: lead }, (_, i) => (
          <span key={`l${i}`} aria-hidden />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, "0")}`;
          const n = counts.get(date) ?? 0;
          const future = date > today;
          return (
            <button
              key={date}
              type="button"
              disabled={future}
              aria-pressed={selectedDate === date}
              aria-label={`${formatDate(date)}: ${n ? `${n} ${n === 1 ? "entry" : "entries"}` : "no entry"}`}
              onClick={() => onPickDate(date)}
              className={styles.calendarDay}
              data-has={n ? "true" : undefined}
              data-today={date === today ? "true" : undefined}
            >
              {i + 1}
              {n > 0 && <span aria-hidden className={styles.calendarDot} />}
            </button>
          );
        })}
      </div>
      {selectedDate && (
        <div className={styles.calendarPicked}>
          <p>{formatDate(selectedDate)}</p>
          <Button size="sm" variant="outline" onClick={() => onWrite(selectedDate)}>
            <Feather className="h-3.5 w-3.5" aria-hidden /> Write for this day
          </Button>
        </div>
      )}
    </div>
  );
}
