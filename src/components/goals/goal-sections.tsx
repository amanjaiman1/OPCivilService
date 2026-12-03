"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Check, ChevronRight, Flag, Link2, Paperclip, Plus, Route, Trash2, Unlink, X } from "lucide-react";
import type { FileRecord, Goal, ISODate } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import { contributionSeries, milestoneCounts, type GoalData, type GoalProgress } from "@/lib/goals";
import { filesByIds } from "@/lib/files";
import { STATUS_LABEL, goalLinks, planContext, planName } from "@/lib/roadmap";
import { roadmapHref } from "@/components/roadmap/shared";
import { CaptureSectionButton } from "@/components/capture/capture-trigger";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { BarChart } from "@/components/charts/bar-chart";
import { LineChart } from "@/components/charts/line-chart";
import { FileLinker } from "@/components/attachments/file-linker";
import { FileTile } from "@/components/attachments/file-tile";
import { FilePreview } from "@/components/attachments/file-preview";
import { useToday } from "@/lib/hooks";
import { cn, formatDate, formatDayShort, formatHours, round, uid } from "@/lib/utils";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — the parts of a goal's workspace
   Everything the old goal dialog held, each in its own section of the
   workspace now: the steps (ticked here, in order, as a sequence), the
   history of how progress moved, where the goal appears in the Roadmap
   (read-only: planning never moves a goal), the journal days and files
   linked to it, and dated notes. Each keeps the store actions and the
   rules it always had: one reading a day, files linked by reference
   and never deleted by unlinking, notes deleted only after a yes.
   ════════════════════════════════════════════════════════════════ */

/* ── steps ────────────────────────────────────────────────────── */

export function StepsSection({ goal, editable }: { goal: Goal; editable: boolean }) {
  const toggle = useChronicle((s) => s.toggleGoalMilestone);
  const upsertGoal = useChronicle((s) => s.upsertGoal);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const today = useToday();
  const list = goal.milestones ?? [];
  const { done, total } = milestoneCounts(goal);

  function add() {
    const t = title.trim();
    if (!t) return;
    upsertGoal({ ...goal, milestones: [...list, { id: uid("gm"), title: t.slice(0, 120), ...(due ? { dueOn: due } : {}) }] });
    setTitle("");
    setDue("");
  }
  function remove(id: string) {
    const next = list.filter((m) => m.id !== id);
    const g: Goal = { ...goal, milestones: next };
    if (!next.length) delete g.milestones;
    upsertGoal(g);
  }

  return (
    <div className={styles.stepsSection}>
      {total > 0 && (
        <ol className={styles.sequence} aria-label={`Steps: ${done} of ${total} done`}>
          {list.map((m, i) => {
            const late = !m.doneOn && m.dueOn && m.dueOn < today;
            return (
              <li key={m.id} className={styles.sequenceItem} data-done={m.doneOn ? "true" : undefined}>
                <button
                  type="button"
                  onClick={() => toggle(goal.id, m.id)}
                  disabled={!editable}
                  aria-pressed={Boolean(m.doneOn)}
                  aria-label={m.doneOn ? `Mark “${m.title}” not done` : `Mark “${m.title}” done`}
                  className={styles.sequenceTick}
                  data-testid="goal-step-toggle"
                >
                  {m.doneOn ? (
                    <svg viewBox="0 0 24 24" aria-hidden className={styles.sequenceCheck}>
                      <path d="M6 12.5l4 4L18 8.5" pathLength={1} />
                    </svg>
                  ) : (
                    <span className={styles.sequenceNumber} aria-hidden>
                      {i + 1}
                    </span>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={styles.sequenceTitle}>{m.title}</p>
                  {(m.dueOn || m.doneOn) && (
                    <p className={cn(styles.sequenceMeta, late && styles.sequenceLate)}>
                      {m.doneOn ? `Done ${formatDate(m.doneOn)}` : late ? `Was due ${formatDate(m.dueOn as ISODate)}` : `Due ${formatDate(m.dueOn as ISODate)}`}
                    </p>
                  )}
                </div>
                {editable && (
                  <button type="button" onClick={() => remove(m.id)} aria-label={`Remove step “${m.title}”`} className={styles.quietIcon}>
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {editable && (
        <form
          className={styles.addRow}
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a step…" aria-label="New step" maxLength={120} className="flex-1" />
          <div className="flex gap-2">
            <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="New step due date (optional)" className="w-full sm:w-40" />
            <Button type="submit" variant="ghost" disabled={!title.trim()} aria-label="Add step">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

/* ── progress history ─────────────────────────────────────────── */

export function HistorySection({ p, data }: { p: GoalProgress; data: GoalData }) {
  const g = p.goal;
  const unit = g.unit || p.metric.unit;
  const today = useToday();
  const series = useMemo(() => contributionSeries(g, data, today, 31), [g, data, today]);
  const log = g.progressLog ?? [];
  const doneSteps = (g.milestones ?? []).filter((m) => m.doneOn).sort((a, b) => (a.doneOn as string).localeCompare(b.doneOn as string));

  return (
    <div className={styles.history}>
      {p.tracked && p.metric.id !== "milestones" && (
        <div>
          <p className={styles.subhead}>Day by day</p>
          <p className={styles.subheadHint}>
            {series.length >= 3
              ? `What each day added, read from ${p.metric.source}. Nothing to type in.`
              : p.metric.kind === "sum"
                ? "The chart appears once the period is a few days old."
                : `This goal reads where things stand right now (${p.metric.label.toLowerCase()}), so it has no day-by-day history.`}
          </p>
          {series.length >= 3 && (
            <BarChart
              data={series.map((s) => ({ label: formatDayShort(s.date).split(" ")[0], value: s.value, sublabel: formatDate(s.date) }))}
              height={140}
              formatValue={(v) => `${round(v, 1)} ${unit}`}
            />
          )}
        </div>
      )}

      {p.metric.id === "milestones" && (
        <div>
          <p className={styles.subhead}>Steps completed</p>
          {doneSteps.length ? (
            <ol className={styles.historyList}>
              {doneSteps.map((m) => (
                <li key={m.id}>
                  <span className="min-w-0 truncate text-paper">{m.title}</span>
                  <span className="shrink-0 text-paper/55">{formatDate(m.doneOn as ISODate)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className={styles.subheadHint}>Nothing ticked off yet.</p>
          )}
        </div>
      )}

      {(log.length > 0 || !p.tracked) && (
        <div>
          <p className={styles.subhead}>Progress updates</p>
          <p className={styles.subheadHint}>
            {log.length === 0 ? "Each update is kept here with its date, so you can see how it moved." : p.tracked ? "Kept from when you updated this goal yourself." : "Your new total each time, one a day."}
          </p>
          {log.length >= 2 && (
            <LineChart data={log.map((r) => ({ label: formatDayShort(r.date), value: r.value, meta: formatDate(r.date) }))} height={150} target={p.target ?? undefined} formatValue={(v) => `${round(v, 1)}`} />
          )}
          {log.length > 0 && (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">Change</th>
                    <th className="hidden sm:table-cell">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {[...log].reverse().map((r, i, arr) => {
                    const prev = arr[i + 1];
                    const change = prev ? round(r.value - prev.value, 2) : null;
                    return (
                      <tr key={r.id}>
                        <td className="whitespace-nowrap">{formatDate(r.date)}</td>
                        <td className="tabular text-right font-semibold text-paper">
                          {r.value} {unit}
                        </td>
                        <td className={cn("tabular text-right", change == null ? "text-paper/45" : change > 0 ? "text-positive" : change < 0 ? "text-paper/70" : "text-paper/50")}>
                          {change == null ? "first" : change > 0 ? `+${change}` : `${change}`}
                        </td>
                        <td className="hidden sm:table-cell">{r.note ?? ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── roadmap ──────────────────────────────────────────────────── */

/**
 * Where this goal appears in the Roadmap, read-only. Plans and activities
 * are edited there; nothing done in them changes this goal's progress.
 */
export function RoadmapSection({ goal }: { goal: Goal }) {
  const plans = useChronicle((s) => s.plans);
  const links = useMemo(() => goalLinks(plans, goal.id), [plans, goal.id]);
  const activities = links.items.filter((x) => x.item.kind === "activity");
  const done = activities.filter((x) => x.item.status === "completed").length;
  if (!links.plans.length && !links.items.length) {
    return (
      <div>
        <p className={styles.subheadHint}>Link this goal to a yearly, monthly or weekly plan to see when you mean to work on it.</p>
        <Link href="/roadmap" className={styles.linkButton}>
          Open the Roadmap <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
    );
  }
  return (
    <div>
      <p className={styles.subheadHint}>
        Planning only.{activities.length ? ` ${done} of ${activities.length} planned activities done.` : ""} Ticking them off doesn&apos;t change this goal&apos;s progress.
      </p>
      <ul className={styles.linkList}>
        {links.plans.map((pl) => (
          <li key={pl.id}>
            <Link href={roadmapHref({ plan: pl.id })} className={styles.linkRow}>
              <Route className="h-4 w-4 shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-paper">{planName(pl)}</span>
                <span className="block truncate text-[0.7rem] text-paper/55">{planContext(pl)}</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-paper/45" aria-hidden />
            </Link>
          </li>
        ))}
        {links.items.slice(0, 8).map(({ plan, item }) => (
          <li key={`${plan.id}:${item.id}`}>
            <Link href={roadmapHref({ plan: plan.id, item: item.id })} className={styles.linkRowQuiet}>
              <span className={cn("min-w-0 flex-1 truncate text-paper/85", item.status === "completed" && "line-through decoration-paper/40")}>
                {item.kind === "milestone" && <Flag className="mr-1 inline h-3 w-3 align-[-1px] text-accent" aria-label="Roadmap milestone:" />}
                {item.title}
              </span>
              <span className="shrink-0 text-[0.7rem] text-paper/55">
                {STATUS_LABEL[item.status]} · {planName(plan)}
              </span>
            </Link>
          </li>
        ))}
        {links.items.length > 8 && <li className="px-3 text-[0.72rem] text-paper/55">and {links.items.length - 8} more in the Roadmap</li>}
      </ul>
    </div>
  );
}

/* ── journal days and files ───────────────────────────────────── */

export function LinksSection({ goal }: { goal: Goal }) {
  const journal = useChronicle((s) => s.journal);
  const files = useChronicle((s) => s.files);
  const setGoalJournalDates = useChronicle((s) => s.setGoalJournalDates);
  const [pick, setPick] = useState("");
  const [preview, setPreview] = useState<FileRecord | null>(null);
  const dates = useMemo(() => [...(goal.journalDates ?? [])].sort().reverse(), [goal.journalDates]);
  const byDate = useMemo(() => new Map(journal.map((e) => [e.date, e] as const)), [journal]);
  const available = useMemo(
    () =>
      [...journal]
        .filter((e) => !goal.journalDates?.includes(e.date))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 120),
    [journal, goal.journalDates],
  );
  /** Files that come with the linked days, beyond those linked to the goal directly. */
  const dayFiles = useMemo(() => {
    const direct = new Set(goal.fileIds ?? []);
    const ids: string[] = [];
    for (const d of dates) for (const id of byDate.get(d)?.fileIds ?? []) if (!direct.has(id) && !ids.includes(id)) ids.push(id);
    return filesByIds(files, ids);
  }, [dates, byDate, files, goal.fileIds]);

  return (
    <div className={styles.links}>
      <div>
        <p className={styles.subhead}>Days you worked on this</p>
        <p className={styles.subheadHint}>Journal days linked to this goal. You can also tick the goal while writing a journal entry.</p>
        {dates.length > 0 ? (
          <ul className={styles.linkList}>
            {dates.map((d) => {
              const e = byDate.get(d);
              const n = e?.fileIds?.length ?? 0;
              return (
                <li key={d} className={styles.linkRowStatic}>
                  <span className={styles.linkIcon}>
                    <BookOpen className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    {e ? (
                      <Link href={`/journal/${d}`} className="text-sm font-medium text-paper hover:text-accent hover:underline">
                        {formatDate(d)}
                      </Link>
                    ) : (
                      <p className="text-sm font-medium text-paper/60">{formatDate(d)}</p>
                    )}
                    <p className="truncate text-[0.7rem] text-paper/55">
                      {e
                        ? [e.totalHours > 0 ? `${formatHours(e.totalHours)} studied` : "No study hours", n ? `${n} file${n === 1 ? "" : "s"}` : null, e.highlights?.trim() || e.reflection?.trim() || null]
                            .filter(Boolean)
                            .join(" · ")
                        : "This journal day no longer exists."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGoalJournalDates(goal.id, (goal.journalDates ?? []).filter((x) => x !== d))}
                    aria-label={`Unlink ${formatDate(d)}`}
                    title="Unlink this day"
                    className={styles.quietIcon}
                  >
                    <Unlink className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.quietLine}>No journal days linked yet.</p>
        )}
        {available.length > 0 ? (
          <div className="mt-2 flex gap-2">
            <Select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Journal day to link" className="flex-1">
              <option value="">Link a journal day…</option>
              {available.map((e) => (
                <option key={e.date} value={e.date}>
                  {formatDate(e.date)}
                  {e.totalHours > 0 ? ` · ${formatHours(e.totalHours)}` : ""}
                  {e.fileIds?.length ? ` · ${e.fileIds.length} file${e.fileIds.length === 1 ? "" : "s"}` : ""}
                </option>
              ))}
            </Select>
            <Button
              variant="ghost"
              disabled={!pick}
              onClick={() => {
                setGoalJournalDates(goal.id, [...(goal.journalDates ?? []), pick]);
                setPick("");
              }}
            >
              <Link2 className="h-4 w-4" /> Link
            </Button>
          </div>
        ) : (
          journal.length === 0 && (
            <CaptureSectionButton target={{ section: "goals" }} nested className={styles.linkButton}>
              Write today&rsquo;s journal entry <ChevronRight className="h-3.5 w-3.5" />
            </CaptureSectionButton>
          )
        )}
      </div>

      <div>
        <p className={styles.subhead}>Files</p>
        <p className={styles.subheadHint}>Linked from your journal. The file stays with its journal day; unlinking never deletes it.</p>
        <FileLinker target={{ kind: "goal", id: goal.id }} fileIds={goal.fileIds} emptyHint="No files linked to this goal." />
      </div>

      {dayFiles.length > 0 && (
        <div>
          <p className={styles.subhead}>On the linked days</p>
          <p className={styles.subheadHint}>Files attached to the journal days above.</p>
          <ul className="space-y-1.5">
            {dayFiles.map((f) => (
              <li key={f.id}>
                <FileTile record={f} onOpen={() => setPreview(f)} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <FilePreview record={preview} open={Boolean(preview)} onClose={() => setPreview(null)} />
      {dates.length === 0 && !goal.fileIds?.length && files.length === 0 && (
        <p className={styles.quietLine}>
          <Paperclip className="h-3.5 w-3.5" aria-hidden /> Attach notes or photos to a journal day, then link them here.
        </p>
      )}
    </div>
  );
}

/* ── notes ────────────────────────────────────────────────────── */

export function NotesSection({ goal }: { goal: Goal }) {
  const addGoalNote = useChronicle((s) => s.addGoalNote);
  const deleteGoalNote = useChronicle((s) => s.deleteGoalNote);
  const confirm = useConfirm();
  const [text, setText] = useState("");
  const notes = [...(goal.notes ?? [])].reverse();

  return (
    <div className={styles.notes}>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          addGoalNote(goal.id, text);
          setText("");
        }}
      >
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What's working, what isn't, what to change. e.g. Mornings work better for this."
          maxLength={2000}
          aria-label="New note"
          className="min-h-[72px]"
        />
        <Button type="submit" size="sm" disabled={!text.trim()}>
          <Check className="h-3.5 w-3.5" aria-hidden /> Add note
        </Button>
      </form>
      {notes.length === 0 ? (
        <p className={styles.quietLine}>No notes yet. Each note is dated.</p>
      ) : (
        <ul className={styles.noteList}>
          {notes.map((n) => (
            <li key={n.id} className={styles.note}>
              <div className={styles.noteHead}>
                <span className={styles.noteDate}>{formatDate(n.date)}</span>
                <button
                  type="button"
                  onClick={async () => {
                    if (await confirm({ title: "Delete this note?", description: "The note will be removed from the goal.", confirmLabel: "Delete note" })) deleteGoalNote(goal.id, n.id);
                  }}
                  aria-label={`Delete note from ${formatDate(n.date)}`}
                  className={styles.quietIcon}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
              <p className={styles.noteText}>{n.text}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
