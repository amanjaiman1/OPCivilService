"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, ArrowLeft, ChevronDown, Pause, PencilLine, Play, Trash2 } from "lucide-react";
import { useChronicle } from "@/lib/store";
import type { Habit, HabitOverride, ISODate } from "@/lib/types";
import {
  SOURCE_HREF,
  SOURCE_LABEL,
  describeSchedule,
  describeSource,
  describeTarget,
  evaluateDay,
  formatAmount,
  habitConsistency,
  habitMetric,
  habitSource,
  habitStart,
  isAutomatic,
  isPausedNow,
  progressText,
  sourceStart,
  type HabitDay,
} from "@/lib/habit-engine";
import { checkInOf, dayWords, isWeeklySchedule, rowState, statsOf, ROW_LABEL } from "@/lib/rhythm";
import { addDays, weekStartOf } from "@/lib/roadmap";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { cn, daysBetween, formatDate, relativeDay } from "@/lib/utils";
import { useHabitContext, useTimeFormat } from "./habit-ui";
import { MonthCalendar, monthEnd } from "./rhythm-calendar";
import { CheckButton, HabitGlyph, SourceLink, Streak } from "./rhythm-parts";
import styles from "./rhythm.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — a habit's journey
   One habit: its name, what counts as a kept day, how today stands and
   the one thing to do about it, and its current streak. Below, its
   history: the month calendar (any day opens the records behind it and
   the corrections), the last eight weeks, the best streak, how it's
   counted, and its settings (edit, pause, archive, delete).

   A correction is stored on the habit for that day and always wins, so
   a later record never undoes it; clearing it hands the day back to the
   records. It never changes the journal day, the night in My Health,
   the revision or the Roadmap activity it reads.
   ════════════════════════════════════════════════════════════════ */

const pct = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);

function dayWord(date: ISODate, today: ISODate): string {
  const d = daysBetween(date, today);
  return d === 0 ? "today" : d === 1 ? "yesterday" : formatDate(date);
}

export function RhythmJourney({
  habit: h,
  highlight,
  onBack,
  onEdit,
  onLeave,
}: {
  habit: Habit;
  highlight: boolean;
  onBack: () => void;
  onEdit: () => void;
  /** Archived or deleted: back to the habits, saying what happened. */
  onLeave: (notice: string) => void;
}) {
  const ctx = useHabitContext();
  const timeFormat = useTimeFormat();
  const toggle = useChronicle((s) => s.toggleHabit);
  const setOverride = useChronicle((s) => s.setHabitOverride);
  const setArchived = useChronicle((s) => s.setHabitArchived);
  const setPaused = useChronicle((s) => s.setHabitPaused);
  const deleteHabit = useChronicle((s) => s.deleteHabit);
  const confirm = useConfirm();
  const toast = useToast();
  const today = ctx.today;
  const stats = statsOf(h, ctx);
  const auto = isAutomatic(h);
  const source = habitSource(h);
  const m = habitMetric(h);
  const weekly = isWeeklySchedule(h);
  const paused = isPausedNow(h, today);
  const started = habitStart(h);

  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState<ISODate>(today);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    setMonth(today.slice(0, 7));
    setSelected(today);
  }, [h.id, today]);

  const monthC = useMemo(() => habitConsistency(h, ctx, `${month}-01`, monthEnd(month)), [h, ctx, month]);
  const trend = useMemo(() => {
    const weekFrom = weekStartOf(today, ctx.weekStart);
    return Array.from({ length: 8 }, (_, i) => {
      const from = addDays(weekFrom, -7 * (7 - i));
      return { from, c: habitConsistency(h, ctx, from, addDays(from, 6)) };
    });
  }, [h, ctx, today]);
  const day = useMemo(() => evaluateDay(h, ctx, selected), [h, ctx, selected]);
  const yesterday = useMemo(() => evaluateDay(h, ctx, addDays(today, -1)), [h, ctx, today]);

  const t = stats.today;
  const state = t ? rowState(t) : null;
  const check = t ? checkInOf(t) : null;
  const unitWord = (n: number) => (stats.streaks.unit === "week" ? (n === 1 ? "week" : "weeks") : n === 1 ? "day" : "days");

  function toggleDay(date: ISODate) {
    const was = h.log?.[date] === true;
    toggle(h.id, date);
    toast({
      title: was ? `Unticked for ${dayWord(date, today)}` : `Done for ${dayWord(date, today)}`,
      action: { label: "Undo", onClick: () => toggle(h.id, date) },
    });
  }

  function correct(date: ISODate, next: Omit<HabitOverride, "at"> | null) {
    const before = h.overrides?.[date];
    setOverride(h.id, date, next);
    toast({
      title: next ? (next.kind === "done" ? "Marked done" : next.kind === "missed" ? "Marked missed" : "Amount corrected") : "Correction cleared",
      description: next ? "Later records won't change this day. Your records stay exactly as they are." : "The day is worked out from your records again.",
      action: { label: "Undo", onClick: () => setOverride(h.id, date, before ? { kind: before.kind, value: before.value } : null) },
    });
  }

  async function remove() {
    const ok = await confirm({
      title: `Delete “${h.name}”?`,
      description:
        "Its check-offs, corrections and settings are deleted. Your journal, My Health, revision and roadmap records stay exactly as they are. To keep its history instead, archive it.",
      confirmLabel: "Delete habit",
      tone: "danger",
    });
    if (!ok) return;
    deleteHabit(h.id);
    onLeave(`“${h.name}” deleted. Your records elsewhere are unchanged.`);
  }

  function archive() {
    const on = !h.archived;
    setArchived(h.id, on);
    toast({
      title: on ? `“${h.name}” archived` : `“${h.name}” restored`,
      description: on ? "It's hidden from today's list, and its history is kept." : "It's back in today's list.",
      action: { label: "Undo", onClick: () => setArchived(h.id, !on) },
    });
    if (on) onLeave(`“${h.name}” archived. It's under Archived habits, with its history.`);
  }

  function pause() {
    setPaused(h.id, !paused);
    toast({
      title: paused ? `“${h.name}” resumed` : `“${h.name}” paused`,
      description: paused ? "It's due again from today." : "Paused days are neither kept nor missed, so your streak waits.",
      action: { label: "Undo", onClick: () => setPaused(h.id, paused) },
    });
  }

  return (
    <article className={styles.journey} aria-labelledby="rhythm-journey-title" data-testid="habit-journey" data-habit-id={h.id} data-highlight={highlight ? "true" : undefined}>
      <div className={styles.topBar}>
        <button type="button" className={styles.backButton} onClick={onBack} data-testid="habit-journey-back">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to My Habits
        </button>
        <Button size="sm" variant="ghost" onClick={onEdit} data-testid="habit-edit">
          <PencilLine className="h-3.5 w-3.5" aria-hidden /> Edit habit
        </Button>
      </div>

      <header className={styles.journeyHead}>
        <HabitGlyph habit={h} done={Boolean(t?.done)} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 id="rhythm-journey-title" className={styles.journeyTitle}>
            {h.name}
          </h1>
          <p className={styles.journeyWhat}>
            <span className="sr-only">What counts: </span>
            {describeTarget(h, timeFormat)} · {describeSchedule(h)}
          </p>
          <p className={styles.journeyTags}>
            <span className={styles.tag} data-tone={auto ? "auto" : "self"}>
              {describeSource(h)}
            </span>
            {h.category && <span className={styles.tag}>{h.category}</span>}
            {paused && <span className={styles.tag} data-tone="paused">Paused</span>}
            {h.archived && <span className={styles.tag}>Archived</span>}
          </p>
          {h.description && <p className={styles.journeyNote}>{h.description}</p>}
        </div>
      </header>

      {/* Today, and the one thing to do. */}
      <section className={styles.journeyToday} aria-labelledby="rhythm-journey-today" data-testid="habit-journey-today">
        <div className="min-w-0 flex-1">
          <h2 id="rhythm-journey-today" className={styles.eyebrow}>
            Today
          </h2>
          <p className={styles.journeyState} data-testid="habit-journey-state">
            {h.archived
              ? "Archived: restore it to keep it again."
              : paused
                ? "Paused. Paused days are neither kept nor missed."
                : started > today
                  ? `Starts ${formatDate(started)}.`
                  : t
                    ? `${ROW_LABEL[state!]} · ${progressText(t, timeFormat)}`
                    : "A rest day. It isn't due today."}
          </p>
          {t && !t.done && yesterday.status === "missed" && !weekly && (
            <p className={styles.fresh}>
              <span className="font-semibold text-paper">A new day is another opportunity.</span> Continue at your own pace.
            </p>
          )}
          <Streak current={stats.streaks.current} unit={stats.streaks.unit} />
        </div>
        <div className={styles.journeyAction}>
          {t && check && check.can && !check.settled && (!t.day.done || check.checked) ? (
            <CheckButton name={h.name} checked={check.checked} hybrid={auto} onToggle={() => toggleDay(today)} testId="habit-journey-check" />
          ) : t && auto && !t.done ? (
            <SourceLink habit={h} primary />
          ) : paused && !h.archived ? (
            <Button size="sm" onClick={pause}>
              <Play className="h-3.5 w-3.5" aria-hidden /> Resume
            </Button>
          ) : h.archived ? (
            <Button size="sm" onClick={archive}>
              <ArchiveRestore className="h-3.5 w-3.5" aria-hidden /> Restore
            </Button>
          ) : null}
        </div>
      </section>

      <dl className={styles.journeyFigures}>
        <div>
          <dt>Current streak</dt>
          <dd>
            {stats.streaks.current} <span>{unitWord(stats.streaks.current)}</span>
          </dd>
        </div>
        <div>
          <dt>Best streak</dt>
          <dd>
            {stats.streaks.longest} <span>{unitWord(stats.streaks.longest)}</span>
          </dd>
        </div>
        <div>
          <dt>This week</dt>
          <dd>
            {stats.week.due ? `${stats.week.kept}/${stats.week.due}` : "–"} <span>{stats.week.due ? (weekly ? "weeks kept" : "days kept") : "nothing due yet"}</span>
          </dd>
        </div>
        <div>
          <dt>Last 30 days</dt>
          <dd>
            {pct(stats.last30.rate)} <span>{stats.last30.due ? `${stats.last30.kept} of ${stats.last30.due} ${weekly ? "weeks" : "days"}` : "nothing due yet"}</span>
          </dd>
        </div>
      </dl>

      <MonthCalendar
        habit={h}
        ctx={ctx}
        month={month}
        onMonth={setMonth}
        selected={selected}
        onSelect={setSelected}
        keptLine={monthC.due ? `${pct(monthC.rate)} kept` : ""}
      />

      <DayPanel habit={h} day={day} today={today} started={started} onToggle={() => toggleDay(day.date)} onOverride={(o) => correct(day.date, o)} />

      <section className={styles.trend} aria-labelledby="rhythm-trend-title" data-testid="habit-trend">
        <h2 id="rhythm-trend-title" className={styles.subTitle}>
          The last eight weeks
        </h2>
        <ol className={styles.trendBars}>
          {trend.map(({ from, c }) => (
            <li key={from} aria-label={`Week of ${formatDate(from)}: ${c.rate === null ? "nothing due" : `${Math.round(c.rate * 100)}% kept`}`}>
              <span className={styles.trendBar} data-full={c.rate !== null && c.rate >= 0.999 ? "true" : undefined} data-none={c.rate === null ? "true" : undefined} style={{ height: c.rate === null ? 4 : `${Math.max(8, Math.round(c.rate * 100))}%` }} />
            </li>
          ))}
        </ol>
        <p className={styles.trendAxis}>
          <span>{formatDate(trend[0].from)}</span>
          <span>This week</span>
        </p>
      </section>

      <p className={styles.howCounted} data-testid="habit-how-counted">
        {auto ? (
          <>
            {m.explain} Records count from {formatDate(sourceStart(h))}.{" "}
            <Link href={SOURCE_HREF[source]} className={styles.inlineLink}>
              Open {SOURCE_LABEL[source]}
            </Link>
          </>
        ) : (
          <>You tick this off yourself. It counts from {formatDate(started)}.</>
        )}
      </p>

      <section className={styles.settings} data-testid="habit-settings">
        <h2 className={styles.panelHeading}>
          <button type="button" className={styles.panelButton} aria-expanded={settingsOpen} onClick={() => setSettingsOpen((o) => !o)}>
            <span>Settings</span>
            <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", settingsOpen && "rotate-180")} aria-hidden />
          </button>
        </h2>
        {settingsOpen && (
          <div className={styles.settingsBody}>
            <Button size="sm" onClick={onEdit} hint="Change what it tracks, its target or its days. Its history is worked out again.">
              <PencilLine className="h-3.5 w-3.5" aria-hidden /> Edit habit
            </Button>
            {!h.archived && (
              <Button size="sm" variant="ghost" onClick={pause} hint={paused ? "Due again from today." : "For a break: paused days are neither kept nor missed."}>
                {paused ? <Play className="h-3.5 w-3.5" aria-hidden /> : <Pause className="h-3.5 w-3.5" aria-hidden />}
                {paused ? "Resume" : "Pause"}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={archive} hint={h.archived ? "Back in today's list." : "Hide it and keep its history. You can restore it."}>
              {h.archived ? <ArchiveRestore className="h-3.5 w-3.5" aria-hidden /> : <Archive className="h-3.5 w-3.5" aria-hidden />}
              {h.archived ? "Restore" : "Archive"}
            </Button>
            <Button size="sm" variant="danger" className="ml-auto" onClick={() => void remove()}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
            </Button>
          </div>
        )}
      </section>
    </article>
  );
}

/** A day opened from the calendar: what it was, the records behind it, and the corrections. */
function DayPanel({
  habit: h,
  day,
  today,
  started,
  onToggle,
  onOverride,
}: {
  habit: Habit;
  day: HabitDay;
  today: ISODate;
  started: ISODate;
  onToggle: () => void;
  onOverride: (o: Omit<HabitOverride, "at"> | null) => void;
}) {
  const timeFormat = useTimeFormat();
  const auto = isAutomatic(h);
  const m = habitMetric(h);
  const source = habitSource(h);
  const [amount, setAmount] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    setEditing(false);
    setAmount(day.value !== null && m.unit !== "time" ? String(day.value) : "");
  }, [day.date, day.value, m.unit]);

  const when = relativeDay(day.date, today);
  const title = `${when === formatDate(day.date) ? "" : `${when}, `}${formatDate(day.date)}`;
  const checked = h.log?.[day.date] === true;
  const correctable = day.status !== "future" && day.status !== "before" && day.status !== "paused";
  const recordHref = source === "journal" ? `/journal/${day.date}` : SOURCE_HREF[source];
  const value = Number(amount);
  const amountOk = amount.trim() !== "" && Number.isFinite(value) && value >= 0 && value <= m.max * 7;
  const reading =
    auto && day.value !== null
      ? m.compare === "atLeast"
        ? `${formatAmount(m, day.value, timeFormat)} of ${formatAmount(m, day.target, timeFormat)}`
        : `${formatAmount(m, day.value, timeFormat)} (target ${formatAmount(m, day.target, timeFormat)})`
      : null;

  return (
    <section className={styles.dayPanel} aria-label={`The day: ${title}`} data-testid="habit-day">
      <div className={styles.dayHead}>
        <h3 className={styles.dayTitle}>{title}</h3>
        <p className={styles.dayState} data-status={day.status}>
          <span className={styles.mark} data-status={day.status} aria-hidden />
          {dayWords(h, day)}
          {reading && <span className={styles.dayReading}>· {reading}</span>}
        </p>
      </div>

      {day.status === "before" && (
        <p className={styles.dayText}>
          Before this habit started counting ({formatDate(started)}). {auto ? "To count records from earlier, edit it and move “Start counting from” under More options." : null}
        </p>
      )}
      {day.status === "paused" && <p className={styles.dayText}>The habit was paused on this day, so it neither counts nor breaks a streak.</p>}

      {auto && correctable && (
        <div>
          <p className={styles.dayLabel}>From your records</p>
          {day.events.length ? (
            <ul className={styles.events}>
              {day.events.map((e) => (
                <li key={e.id}>
                  <span className="min-w-0 truncate">{e.label}</span>
                  <Link href={e.href} className={styles.inlineLink}>
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.dayText}>
              Nothing in {SOURCE_LABEL[source]} for this day.{" "}
              <Link href={recordHref} className={styles.inlineLink}>
                Record it there
              </Link>
            </p>
          )}
        </div>
      )}

      {day.override && (
        <p className={styles.override} data-testid="habit-override">
          You {day.override.kind === "value" ? `set the amount to ${formatAmount(m, day.override.value ?? 0, timeFormat)}` : `marked this day ${day.override.kind}`} on {formatDate(day.override.at.slice(0, 10))}. It
          stays that way whatever is recorded later.
        </p>
      )}

      {correctable && (
        <>
          <div className={styles.dayActions}>
            {!auto ? (
              !day.override && (
                <Button size="sm" variant={checked ? "ghost" : "primary"} onClick={onToggle}>
                  {checked ? "Untick this day" : "Mark done"}
                </Button>
              )
            ) : (
              <>
                {!day.done && (
                  <Button size="sm" onClick={() => onOverride({ kind: "done" })} hint="Counts the day as kept, whatever the records say.">
                    Mark done
                  </Button>
                )}
                {(day.done || day.progress > 0) && day.override?.kind !== "missed" && (
                  <Button size="sm" variant="ghost" onClick={() => onOverride({ kind: "missed" })} hint="Counts the day as missed, whatever the records say.">
                    Mark missed
                  </Button>
                )}
                {m.unit !== "time" && m.compare !== "check" && !editing && (
                  <Button size="sm" variant="ghost" onClick={() => setEditing(true)} hint="Use a different amount for this day, without changing the record.">
                    Correct the amount
                  </Button>
                )}
                {h.allowManual && !day.override && (
                  <Button size="sm" variant="ghost" onClick={onToggle} hint="You let this habit be marked done yourself. It never adds to your records.">
                    {checked ? "Undo mark done" : "Mark done myself"}
                  </Button>
                )}
              </>
            )}
            {day.override && (
              <Button size="sm" variant="subtle" onClick={() => onOverride(null)} hint="Hand the day back to the records.">
                Clear correction
              </Button>
            )}
          </div>
          {auto && (
            <p className={styles.dayNote} data-testid="habit-correction-note">
              A correction changes only this habit&apos;s day. Your {SOURCE_LABEL[source]} record stays exactly as it is.
            </p>
          )}
        </>
      )}

      {editing && (
        <form
          className={styles.amountForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (!amountOk) return;
            onOverride({ kind: "value", value });
            setEditing(false);
          }}
        >
          <label className="min-w-0">
            <span className={styles.dayLabel}>Amount for this day ({m.unit === "count" ? m.noun.split(" ")[0] : m.unit})</span>
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step={m.step}
              value={amount}
              autoFocus
              onChange={(e) => setAmount(e.target.value)}
              className="w-36"
              aria-invalid={amount.trim() !== "" && !amountOk}
            />
          </label>
          <Button size="sm" type="submit" disabled={!amountOk}>
            Save amount
          </Button>
          <Button size="sm" variant="subtle" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </form>
      )}
    </section>
  );
}
