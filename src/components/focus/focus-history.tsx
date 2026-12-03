"use client";

import { useMemo, useState } from "react";
import { ChevronRight, SlidersHorizontal } from "lucide-react";
import { Reveal, Stage, StageHeading } from "@/components/flow/stage";
import { Select } from "@/components/ui/form";
import { Segmented } from "@/components/ui/misc";
import { filterHistory, type HistoryFilter } from "@/lib/focus/analytics";
import { readFocusData, recordDay } from "@/lib/focus/records";
import type { FocusMode, FocusRecord } from "@/lib/focus/types";
import { FOCUS_MODES } from "@/lib/focus/types";
import { useToday } from "@/lib/hooks";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import { MODE_ICON } from "./focus-meta";
import { useFocusInternals } from "./focus-runtime";
import { msText, timeOfDay } from "./focus-time";
import { dayHeading, historyStatus, MODE_CARDS } from "./presentation";
import styles from "./focus.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Focus history, by day
   Every finished session, newest first, grouped under its day with
   that day's focused total: subject, minutes, time, mode and where
   its minutes stand in the journal. The filters are the analytics'
   own (filterHistory). Deleting happens in a session's details, with
   a confirmation that says the journal keeps any minutes it added.
   ════════════════════════════════════════════════════════════════ */

const PERIODS: { label: string; value: HistoryFilter["period"] }[] = [
  { label: "Today", value: "today" },
  { label: "7 days", value: "week" },
  { label: "30 days", value: "month" },
  { label: "All", value: "all" },
];

const STATUS: { label: string; value: HistoryFilter["status"] }[] = [
  { label: "Every session", value: "all" },
  { label: "In the journal", value: "credited" },
  { label: "Not in the journal", value: "uncredited" },
  { label: "Waiting to sync", value: "pending" },
  { label: "Needs a look", value: "conflicted" },
  { label: "Interrupted", value: "interrupted" },
  { label: "Discarded", value: "cancelled" },
];

export function FocusHistory({ onOpen }: { onOpen: (id: string) => void }) {
  const { mode } = useFocusInternals();
  const focusData = useChronicle((s) => s.profile.focus);
  const subjects = useChronicle((s) => s.subjects);
  const timeFormat = useChronicle((s) => s.profile.timeFormat) ?? "24h";
  const today = useToday();
  const records = useMemo(() => readFocusData(focusData).sessions, [focusData]);
  const [filter, setFilter] = useState<HistoryFilter>({ period: "week", subjectId: "all", mode: "all", status: "all" });
  const [filters, setFilters] = useState(false);
  const shown = useMemo(() => filterHistory(records, filter, today), [records, filter, today]);
  const names = new Map(subjects.map((s) => [s.id, s.name]));
  const days = useMemo(() => {
    const by = new Map<string, FocusRecord[]>();
    for (const r of shown) {
      const d = recordDay(r);
      by.set(d, [...(by.get(d) ?? []), r]);
    }
    return [...by.entries()].map(([date, list]) => ({ date, list, focusMs: list.filter((r) => r.outcome === "completed").reduce((a, r) => a + r.focusMs, 0) }));
  }, [shown]);
  const narrowed = filter.subjectId !== "all" || filter.mode !== "all" || filter.status !== "all";

  return (
    <Stage stageKey="focus-history" width="regular" testId="focus-history">
      <StageHeading align="start" title="Your focus history" lede="Every finished session, and whether its time is in your Daily Journal." />
      <div className={styles.filterBar}>
        <Segmented label="Period" compact options={PERIODS} value={filter.period} onChange={(period) => setFilter((f) => ({ ...f, period }))} />
        <button type="button" className={cn(styles.chip, narrowed && styles.chipOn)} aria-expanded={filters} aria-controls="focus-history-filters" onClick={() => setFilters((v) => !v)} data-testid="focus-history-filters">
          <SlidersHorizontal aria-hidden className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
          Filter{narrowed ? " · on" : ""}
        </button>
      </div>
      <Reveal open={filters} id="focus-history-filters">
        <div className={styles.filterGrid}>
          <Select aria-label="Subject" value={filter.subjectId} onChange={(e) => setFilter((f) => ({ ...f, subjectId: e.target.value }))}>
            <option value="all">Every subject</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select aria-label="Mode" value={filter.mode} onChange={(e) => setFilter((f) => ({ ...f, mode: e.target.value as FocusMode | "all" }))}>
            <option value="all">Every way of studying</option>
            {FOCUS_MODES.map((m) => (
              <option key={m} value={m}>
                {MODE_CARDS[m].title} ({MODE_CARDS[m].technical})
              </option>
            ))}
          </Select>
          <Select aria-label="Status" value={filter.status} onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value as HistoryFilter["status"] }))}>
            {STATUS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </div>
      </Reveal>

      {days.length === 0 ? (
        <p className={styles.empty}>{records.length ? "No sessions match these filters." : "Finished sessions appear here, with whether they're in your journal."}</p>
      ) : (
        <div className={styles.historyDays}>
          {days.map((day) => (
            <section key={day.date} aria-labelledby={`focus-day-${day.date}`}>
              <h4 id={`focus-day-${day.date}`} className={styles.dayHead}>
                <span>{dayHeading(day.date, today)}</span>
                <span className={styles.dayTotal}>{msText(day.focusMs)} focused</span>
              </h4>
              <ul className={styles.historyList} aria-label={`Sessions on ${dayHeading(day.date, today)}`}>
                {day.list.map((r) => {
                  const c = historyStatus(r, mode);
                  const Icon = MODE_ICON[r.mode];
                  return (
                    <li key={r.id}>
                      <button type="button" onClick={() => onOpen(r.id)} className={styles.historyItem} data-testid="focus-history-item" data-id={r.id}>
                        <span className={styles.historyIcon} aria-hidden>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="grid min-w-0 flex-1">
                          <span className={styles.historyTitle}>
                            <span className="truncate">{r.subjectId ? (names.get(r.subjectId) ?? "A deleted subject") : "No subject"}</span>
                            <span className={styles.historyMinutes}>{msText(r.focusMs)}</span>
                          </span>
                          <span className={styles.historyMeta}>
                            {timeOfDay(Date.parse(r.startedAt), timeFormat)} · {MODE_CARDS[r.mode].title}
                            {r.breakMs >= 60_000 ? ` · ${msText(r.breakMs)} break` : ""}
                            {r.interrupted ? " · interrupted" : ""}
                          </span>
                        </span>
                        <span className={styles.statusChip} data-tone={c.tone}>
                          {c.label}
                        </span>
                        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-paper/40" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      <p className={styles.historyNote}>Deleting a session from your Focus history removes only its Focus details. Time it added to the journal stays there.</p>
    </Stage>
  );
}
