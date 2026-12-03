"use client";

import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Select } from "@/components/ui/form";
import { Segmented } from "@/components/ui/misc";
import { filterHistory, type HistoryFilter } from "@/lib/focus/analytics";
import { readFocusData } from "@/lib/focus/records";
import type { FocusMode, FocusRecord } from "@/lib/focus/types";
import { useToday } from "@/lib/hooks";
import { useChronicle } from "@/lib/store";
import { cn, formatDate } from "@/lib/utils";
import { MODE_META } from "./focus-session";
import { msText, timeOfDay } from "./focus-time";
import styles from "./focus.module.css";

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

function chip(r: FocusRecord): { text: string; tone: string } {
  if (r.outcome === "cancelled") return { text: "Discarded", tone: "text-paper/55" };
  switch (r.credit.status) {
    case "verified":
      return { text: "In journal · confirmed", tone: "text-success" };
    case "synced":
    case "applied":
      return { text: "In journal", tone: "text-paper/80" };
    case "conflicted":
      return { text: "Needs a look", tone: "text-warning" };
    case "kept":
      return { text: "Kept out", tone: "text-paper/55" };
    default:
      return { text: r.focusMs >= 60_000 ? "Not in journal" : "Under a minute", tone: "text-accent" };
  }
}

export function FocusHistory({ onOpen }: { onOpen: (id: string) => void }) {
  const focusData = useChronicle((s) => s.profile.focus);
  const subjects = useChronicle((s) => s.subjects);
  const timeFormat = useChronicle((s) => s.profile.timeFormat) ?? "24h";
  const today = useToday();
  const records = useMemo(() => readFocusData(focusData).sessions, [focusData]);
  const [filter, setFilter] = useState<HistoryFilter>({ period: "week", subjectId: "all", mode: "all", status: "all" });
  const shown = useMemo(() => filterHistory(records, filter, today), [records, filter, today]);
  const names = new Map(subjects.map((s) => [s.id, s.name]));

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-3 pb-2" data-testid="focus-history">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Period" compact options={PERIODS} value={filter.period} onChange={(period) => setFilter((f) => ({ ...f, period }))} />
        <Select aria-label="Subject" className="h-10 w-auto min-w-[9rem]" value={filter.subjectId} onChange={(e) => setFilter((f) => ({ ...f, subjectId: e.target.value }))}>
          <option value="all">Every subject</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Mode" className="h-10 w-auto" value={filter.mode} onChange={(e) => setFilter((f) => ({ ...f, mode: e.target.value as FocusMode | "all" }))}>
          <option value="all">Every mode</option>
          {(Object.keys(MODE_META) as FocusMode[]).map((m) => (
            <option key={m} value={m}>
              {MODE_META[m].name}
            </option>
          ))}
        </Select>
        <Select aria-label="Status" className="h-10 w-auto" value={filter.status} onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value as HistoryFilter["status"] }))}>
          {STATUS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </div>
      {shown.length === 0 ? (
        <p className="py-12 text-center text-[0.88rem] text-paper/60">{records.length ? "No sessions match these filters." : "Finished sessions appear here, with whether they're in your journal."}</p>
      ) : (
        <ul className={styles.panel} aria-label="Focus sessions">
          {shown.map((r) => {
            const c = chip(r);
            const Icon = MODE_META[r.mode].icon;
            return (
              <li key={r.id} className={styles.row}>
                <button type="button" onClick={() => onOpen(r.id)} className="flex w-full min-w-0 items-center gap-3 text-left" data-testid="focus-history-item" data-id={r.id}>
                  <Icon aria-hidden className="h-4 w-4 shrink-0 text-accent" />
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate text-[0.88rem] font-semibold text-paper">
                      {r.subjectId ? (names.get(r.subjectId) ?? "A deleted subject") : "No subject"} · {msText(r.focusMs)}
                    </span>
                    <span className="truncate text-[0.74rem] text-paper/55">
                      {formatDate(r.startedAt.slice(0, 10))} · {timeOfDay(Date.parse(r.startedAt), timeFormat)} · {MODE_META[r.mode].name}
                      {r.breakMs >= 60_000 ? ` · ${msText(r.breakMs)} break` : ""}
                      {r.interrupted ? " · interrupted" : ""}
                    </span>
                  </span>
                  <span className={cn("shrink-0 text-[0.72rem] font-semibold", c.tone)}>{c.text}</span>
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-paper/40" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[0.72rem] text-paper/45">Deleting a session from here removes only its Focus details. Time it added to the journal stays there.</p>
    </div>
  );
}
