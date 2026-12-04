"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, RotateCcw, Sparkles, TriangleAlert } from "lucide-react";
import type { Habit, HabitCategory, HabitMetric, HabitSource } from "@/lib/types";
import { SOURCE_LABEL, describeSchedule, metricsFor, progressText, type HabitPreset } from "@/lib/habit-engine";
import { habitCapability, habitCompletesText } from "@/lib/intent/capabilities";
import { HABIT_CATEGORIES, type AutoSource, type HabitMode } from "@/lib/intent/habit-adapter";
import { saveLabel } from "@/lib/save-state";
import { useAccount } from "@/components/account/account-session";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { hasOpenOverlay } from "@/components/ui/modal";
import { TimeField } from "@/components/sleep/time-field";
import { ChoiceList, IntentInput, MoreOptions, TemplateGrid, TrackingNote } from "@/components/intent/intent-ui";
import { cn, formatDate } from "@/lib/utils";
import { dayWords } from "@/lib/rhythm";
import { HABIT_ICONS } from "./habit-ui";
import { useHabitDraft, type HabitDraft } from "./use-habit-draft";
import { useHabitSaver, type HabitFinish } from "./use-habit-saver";
import styles from "./rhythm.module.css";
import { useUnsavedWork } from "@/lib/work-in-progress";

/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — the Habit Studio
   A page of its own for deciding a habit, in place of the old dialog:
   one question (What would you like to do consistently?), the INTENT
   Engine's reading of it in plain words (your habit, when, where its
   progress comes from), the few values that matter, each editable, a
   preview against your real records, everything else under More
   options, and Finish in reach above the dock:

     Finish & build habit   a new habit
     Finish editing         an existing one, under the same id

   Building a habit never checks it off: today's check-in is on Today's
   Rhythm. Leaving with something unsaved asks first, however it's left:
   Back, Cancel, Escape, the browser's back button (rhythm-app.tsx), a
   link elsewhere in the app, or closing the tab. An account switched
   while the Studio is open is never written to.
   ════════════════════════════════════════════════════════════════ */

const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const AUTO_SOURCES: { id: AutoSource; reads: string }[] = [
  { id: "journal", reads: "Study hours, subjects and finished topics" },
  { id: "life", reads: "Sleep, wake-up, exercise, walks, water, screen time" },
  { id: "revision", reads: "Topics you revise" },
  { id: "roadmap", reads: "Planned activities you finish" },
];

export type StudioResult = { kind: "saved"; outcome: Extract<HabitFinish, { kind: "saved" }> } | { kind: "unchanged"; habit: Habit } | { kind: "left" };

export function RhythmStudio({
  initial,
  preset,
  connect,
  intent,
  backLabel,
  onDone,
  dirtyRef,
}: {
  initial: Habit | null;
  preset?: HabitPreset | null;
  connect?: { source: HabitSource; metric: HabitMetric } | null;
  intent?: string;
  /** Where Back goes: "Back to My Habits", "Back to the habit". */
  backLabel: string;
  onDone: (r: StudioResult) => void;
  /** Read by the page's back-button guard. */
  dirtyRef: React.MutableRefObject<boolean>;
}) {
  const { mode, accountId } = useAccount();
  const router = useRouter();
  const saver = useHabitSaver({ initial, mode });
  const ignore = useRef<string[]>([]);
  ignore.current = saver.createdId ? [saver.createdId] : [];
  const d = useHabitDraft({ habit: initial, preset, connect, intent }, { ignoreIds: ignore.current });
  const confirm = useConfirm();
  const isNew = !initial;
  const label = saveLabel(saver.status, { mode }, "habit");
  const [accountGone, setAccountGone] = useState(false);
  const opened = useRef(accountId);
  const leaving = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  dirtyRef.current = d.dirty && !leaving.current;
  // Unsaved changes: nothing that waits for a calm moment (a release's announcement) interrupts them.
  useUnsavedWork("rhythm-studio", d.dirty, "The habit you're building");

  useEffect(() => {
    if (opened.current !== accountId) setAccountGone(true);
  }, [accountId]);

  const leave = useCallback(async () => {
    if (d.dirty && !leaving.current) {
      const ok = await confirm({
        title: isNew ? "Leave without building this habit?" : "Leave without saving your changes?",
        description: isNew ? "What you've set up here isn't saved." : "The habit stays exactly as it was.",
        confirmLabel: isNew ? "Discard habit" : "Discard changes",
        cancelLabel: "Keep editing",
        tone: "danger",
      });
      if (!ok) return;
    }
    leaving.current = true;
    dirtyRef.current = false;
    doneRef.current({ kind: "left" });
  }, [d.dirty, confirm, isNew, dirtyRef]);

  function settle(out: HabitFinish) {
    if (out.kind === "saved") {
      leaving.current = true;
      dirtyRef.current = false;
      doneRef.current({ kind: "saved", outcome: out });
    } else if (out.kind === "nothing-new") {
      leaving.current = true;
      dirtyRef.current = false;
      doneRef.current({ kind: "unchanged", habit: out.habit });
    }
  }
  function finish() {
    if (accountGone) return;
    settle(saver.finish(d));
  }

  // Escape is Back (unless a dialog is open: there it closes the dialog).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || hasOpenOverlay()) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      e.preventDefault();
      void leave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leave]);

  // Closing or reloading the tab with something unsaved: the browser asks.
  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [dirtyRef]);

  // A link elsewhere in the app with something unsaved: asked first, then followed.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!dirtyRef.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      void (async () => {
        const ok = await confirm({
          title: isNew ? "Leave without building this habit?" : "Leave without saving your changes?",
          description: isNew ? "What you've set up here isn't saved." : "The habit stays exactly as it was.",
          confirmLabel: "Leave",
          cancelLabel: "Keep editing",
          tone: "danger",
        });
        if (!ok) return;
        leaving.current = true;
        dirtyRef.current = false;
        router.push(`${url.pathname}${url.search}${url.hash}`);
      })();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [dirtyRef, confirm, isNew, router]);

  const failed = saver.status.phase === "failed";
  const deleted = failed && saver.status.phase === "failed" && saver.status.reason === "deleted";
  const problem = d.submitted && (!d.hasSuggestion || Object.keys(d.errors).length > 0) ? (d.hasSuggestion ? "Fix the highlighted fields to finish." : "Say what you'd like to do, or pick a suggestion.") : null;

  return (
    <section
      className={styles.studio}
      aria-label={isNew ? "New habit" : undefined}
      aria-labelledby={isNew ? undefined : "rhythm-studio-title"}
      data-testid="habit-studio"
      data-mode={isNew ? "new" : "edit"}
    >
      <div className={styles.topBar}>
        <button type="button" className={styles.backButton} onClick={() => void leave()} data-testid="habit-studio-back">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {backLabel}
        </button>
        <p className={styles.crumb}>{isNew ? "New habit" : "Editing a habit"}</p>
      </div>

      {!isNew && (
        <div className={styles.studioIntro}>
          <h1 id="rhythm-studio-title" className={styles.studioTitle}>
            Edit habit
          </h1>
          <p className={styles.studioLede}>Changes apply to its whole history, worked out again from your records. Your check-offs and corrections stay.</p>
        </div>
      )}

      {accountGone && (
        <p className={styles.alert} role="alert" data-testid="habit-studio-account">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden /> Another account is open now, so nothing here will be saved to it.
        </p>
      )}
      {deleted && (
        <div className={styles.alert} role="alert" data-testid="habit-deleted-elsewhere">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
          <p className="min-w-0 flex-1">This habit was deleted in another tab or on another device, so these changes weren&apos;t written back. You can keep them as a new habit.</p>
          <Button size="sm" variant="outline" onClick={() => settle(saver.keepAsNew(d))}>
            Keep it as a new habit
          </Button>
        </div>
      )}

      <form
        id={d.formId}
        noValidate
        className={styles.studioSheet}
        onSubmit={(e) => {
          e.preventDefault();
          finish();
        }}
      >
        <StudioFields d={d} />
      </form>

      <div className={styles.finishBar} data-testid="habit-finish-bar">
        <div className={styles.finishState} aria-live="polite">
          {problem ? (
            <span className={styles.finishProblem} role="alert">
              {problem}
            </span>
          ) : failed && !deleted ? (
            <span className={styles.finishProblem} role="alert" data-testid="habit-save-failed">
              {label.text}
            </span>
          ) : saver.saving ? (
            <span>Saving…</span>
          ) : (
            <span className={styles.finishHint}>{isNew ? "Nothing is saved until you finish." : "Nothing changes until you finish."}</span>
          )}
        </div>
        <Button variant="ghost" onClick={() => void leave()} className={styles.finishCancel}>
          Cancel
        </Button>
        <Button onClick={finish} busy={saver.saving} disabled={accountGone || deleted} className={styles.finishButton} data-testid="habit-finish">
          {failed && label.retry ? <RotateCcw className="h-4 w-4" aria-hidden /> : null}
          {failed && label.retry ? "Try again" : isNew ? "Finish & build habit" : "Finish editing"}
        </Button>
      </div>
    </section>
  );
}

/** The plan in words: what the habit is, when it's due, and where its progress comes from. */
function Understanding({ d }: { d: HabitDraft }) {
  const habit = d.preview?.habit;
  const what = d.records && d.m.compare !== "check" ? `${d.cap.verb} ${d.target}` : d.plan.name.trim() || "Your habit";
  const when = d.plan.scheduleKind && habit ? `${describeSchedule(habit)}.` : "Not chosen yet: choose how often below.";
  const progress = d.records ? `Updates from ${d.cap.module ?? SOURCE_LABEL[d.plan.source]}${d.plan.alsoManual && !d.weeklyTotal ? " · or mark it done yourself" : ""}` : "You check it off";
  return (
    <dl className={styles.understood} data-testid="habit-understanding">
      <div>
        <dt>Your habit</dt>
        <dd>{what}.</dd>
      </div>
      <div>
        <dt>When</dt>
        <dd data-missing={d.plan.scheduleKind ? undefined : "true"}>{when}</dd>
      </div>
      <div>
        <dt>Progress</dt>
        <dd>{progress}.</dd>
      </div>
    </dl>
  );
}

function StudioFields({ d }: { d: HabitDraft }) {
  const { plan, set, m, cap, records, shown, formId } = d;
  return (
    <div className={styles.fields}>
      {!d.editing && (
        <section className={styles.ask}>
          <IntentInput
            id={`${formId}-intent`}
            label="What would you like to do consistently?"
            placeholder="e.g. Study for 6 hours every day"
            value={d.text}
            onChange={d.applyText}
            result={d.result}
            onAnswer={(id, a) => d.answer(id, a)}
            helper="Say it in your own words, or start from a suggestion."
            autoFocus
            heading
            labelClassName={styles.question}
            inputClassName={styles.questionInput}
          />
          {d.templates.length > 1 && !d.text.trim() && (
            <div className={styles.starts}>
              <p className={styles.startsLabel}>Or start from one of these</p>
              <TemplateGrid items={d.templates} selected={d.templateId} onSelect={d.pickTemplate} label="Suggested habits" />
            </div>
          )}
        </section>
      )}

      {d.editing && d.suggestion && (
        <div className={styles.suggestBox}>
          <Sparkles className="h-4 w-4 shrink-0 text-accent" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className={styles.suggestTitle}>Let DoOrDie track this for you</p>
            <p className={styles.suggestText}>{d.suggestion.reason} Your check-offs so far keep counting.</p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={d.connectRecords}>
            Use my records
          </Button>
        </div>
      )}

      {d.hasSuggestion && (
        <section aria-labelledby={`${formId}-yours`} className={styles.yours}>
          <h2 id={`${formId}-yours`} className={styles.yoursTitle}>
            {d.editing ? "This habit" : "Here's your habit"}
          </h2>
          <Understanding d={d} />

          <Field label="Habit name" hint="A short name you'll recognise at a glance." error={shown.name}>
            <Input id={`${formId}-name`} value={plan.name} maxLength={80} onChange={(e) => set("name", e.target.value)} placeholder="Name the habit" autoComplete="off" />
          </Field>

          {records && m.compare !== "check" && (
            <div className={styles.pair}>
              {m.unit === "time" ? (
                <div className="max-w-xs">
                  <TimeField
                    label={cap.verb}
                    value={plan.clock}
                    onChange={(v) => set("clock", v)}
                    format={d.timeFormat}
                    context={m.id === "bedtimeBy" ? "bed" : "wake"}
                    size="md"
                    sheetDescription={habitCompletesText(cap, d.target)}
                  />
                </div>
              ) : (
                <Field label={d.weeklyTotal ? `${cap.verb.replace(/ at least$/, "")} in total each week` : cap.verb} error={shown.amount} hint={m.compare === "atMost" ? "A day at or under this counts." : undefined}>
                  <UnitInput
                    id={`${formId}-amount`}
                    unit={Number(plan.amount) === 1 ? cap.unit.one : cap.unit.many}
                    type="number"
                    inputMode="decimal"
                    min={d.range.min}
                    max={d.range.max}
                    step={d.range.step}
                    value={plan.amount}
                    onChange={(e) => set("amount", e.target.value)}
                  />
                </Field>
              )}
              {m.needsSubject && (
                <Field label="Subject" hint="Only hours on this subject count." error={shown.subject}>
                  <Select id={`${formId}-subject`} value={plan.subjectId} onChange={(e) => set("subjectId", e.target.value)}>
                    <option value="">Choose a subject</option>
                    {d.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </div>
          )}

          <div id={`${formId}-schedule`} tabIndex={-1} className="focus:outline-none">
            <ChoiceList
              name={`${formId}-how-often`}
              legend="How often?"
              hint={plan.scheduleKind ? undefined : "Choose how often you'd like to do it."}
              value={plan.scheduleKind}
              onChange={(v) => set("scheduleKind", v)}
              choices={d.scheduleChoices}
              columns
              error={shown.schedule}
            />
            {plan.scheduleKind === "weekdays" && (
              <div className="mt-3">
                <div id={`${formId}-days`} tabIndex={-1} role="group" aria-label="Days it's due" className={styles.dayPicks}>
                  {d.order.map((day) => {
                    const on = plan.days.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={on}
                        aria-label={WEEKDAY[day]}
                        onClick={() => set("days", on ? plan.days.filter((x) => x !== day) : [...plan.days, day])}
                        className={styles.dayPick}
                      >
                        {WEEKDAY[day].slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
                {shown.days && (
                  <p role="alert" className={styles.fieldError}>
                    {shown.days}
                  </p>
                )}
              </div>
            )}
            {plan.scheduleKind === "weekly" && (
              <div className={styles.timesRow}>
                <Select aria-label="Days each week" value={String(plan.timesPerWeek)} onChange={(e) => set("timesPerWeek", Number(e.target.value))} className="w-40">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "day" : "days"}
                    </option>
                  ))}
                </Select>
                <span className={styles.timesWord}>each week, on any days</span>
              </div>
            )}
            {plan.scheduleKind === "weeklyTotal" && (
              <p className={styles.scheduleNote}>A total each week adds up what you record on any days. It isn&apos;t the same as a number of days each week.</p>
            )}
          </div>

          <TrackingNote
            tone={records ? "auto" : "done"}
            heading={records ? "We'll check this automatically" : "Simply check it off when you're done"}
            text={
              records
                ? d.weeklyTotal
                  ? `${cap.record ? `${cap.record.label.replace(/^\w/, (c) => c.toUpperCase())} in ${cap.module}.` : ""} When the week adds up to ${d.target}, the week is complete.`
                  : habitCompletesText(cap, d.target, d.subjectName, Number(plan.amount))
                : "Tick it on Today's Rhythm, on Home or in Daily Capture on the days it's due."
            }
          >
            {records && !d.weeklyTotal && (
              <label className={styles.hybrid}>
                <input type="checkbox" checked={plan.alsoManual} onChange={(e) => set("alsoManual", e.target.checked)} />
                <span className="min-w-0">
                  <span className={styles.hybridTitle}>Let me also mark it done myself</span>
                  <span className={styles.hybridText}>
                    If you did it but didn&apos;t record it in DoOrDie, you can still confirm it. A check-off never adds {cap.unit.many || "anything"} to your records.
                  </span>
                </span>
              </label>
            )}
            {records && d.weeklyTotal && <p className={styles.scheduleNote}>A weekly total adds up what you record, so there&apos;s nothing to check off by hand.</p>}
          </TrackingNote>

          <Preview d={d} />
        </section>
      )}

      {d.hasSuggestion && (
        <MoreOptions open={d.moreOpen} onToggle={d.setMoreOpen} summary={records ? "tracking, source, category, icon, start date, reminder, pause" : "tracking, category, icon, description, reminder, pause"}>
          <ChoiceList<HabitMode>
            name={`${formId}-mode`}
            legend="How should it be tracked?"
            value={plan.mode}
            onChange={d.chooseMode}
            choices={[
              { value: "records", label: "From what I already record", hint: "Nothing extra to tick." },
              { value: "self", label: "I'll check it off myself", hint: "For anything DoOrDie doesn't record." },
            ]}
          />
          {records && (
            <div className={styles.pair}>
              <Field label="Updates from">
                <Select value={plan.source} onChange={(e) => d.chooseSource(e.target.value as AutoSource)}>
                  {AUTO_SOURCES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {SOURCE_LABEL[s.id]}: {s.reads}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="What counts">
                <Select value={plan.metric} onChange={(e) => d.chooseMetric(e.target.value as HabitMetric)}>
                  {metricsFor(plan.source).map((x) => (
                    <option key={x.id} value={x.id}>
                      {habitCapability(x.id).name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}
          {records && m.subjectFilter && !m.needsSubject && (
            <Field label="Subject" optional hint="Leave it on any subject, or count one only." error={shown.subject}>
              <Select id={`${formId}-subject`} value={plan.subjectId} onChange={(e) => set("subjectId", e.target.value)} className="max-w-sm">
                <option value="">Any subject</option>
                {d.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Description" optional hint="Why it matters, or what counts. Only you see it.">
            <Textarea value={plan.description} maxLength={280} onChange={(e) => set("description", e.target.value)} placeholder="What it's for" className="min-h-[64px]" />
          </Field>
          <div className={styles.pair}>
            <Field label="Category" hint="Groups it with similar habits.">
              <Select value={plan.category} onChange={(e) => d.chooseCategory(e.target.value as HabitCategory)}>
                {HABIT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <div>
              <p id={`${formId}-icon`} className={styles.iconsLabel}>
                Icon <span>Optional</span>
              </p>
              <div role="group" aria-labelledby={`${formId}-icon`} className={styles.icons}>
                {HABIT_ICONS.map(({ id, icon: Icon, label }) => {
                  const on = plan.icon === id;
                  return (
                    <button key={id} type="button" aria-label={label} title={label} aria-pressed={on} onClick={() => set("icon", on ? "" : id)} className={styles.iconPick}>
                      <Icon className="h-4 w-4" aria-hidden />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          {records && (
            <Field
              label="Start counting from"
              hint="Records from this day on count. Pick an earlier day to fill in history from what you've already recorded; move it any time and the days are worked out again."
              error={shown.countFrom}
            >
              <Input id={`${formId}-countFrom`} type="date" max={d.today} value={plan.countFrom} onChange={(e) => set("countFrom", e.target.value)} className="max-w-[12rem]" />
            </Field>
          )}
          <div className={styles.switchRow}>
            <div className="min-w-0">
              <p id={`${formId}-remind`} className={styles.switchTitle}>
                Remind me if it&apos;s still open
              </p>
              <p className={styles.switchText}>A note in your notifications at this time, on days it&apos;s due and not done yet. Without one, the general habit reminder in Settings applies.</p>
            </div>
            <Switch checked={plan.remind} onChange={(v) => set("remind", v)} label="Remind me if it's still open" describedBy={`${formId}-remind`} />
          </div>
          {plan.remind && (
            <div className="max-w-xs">
              <TimeField label="Reminder time" value={plan.remindAt} onChange={(v) => set("remindAt", v)} format={d.timeFormat} size="md" />
            </div>
          )}
          <div className={styles.switchRow}>
            <div className="min-w-0">
              <p id={`${formId}-pause`} className={styles.switchTitle}>
                Paused
              </p>
              <p className={styles.switchText}>For a break, an illness or a mock week. Paused days are neither kept nor missed, so streaks wait for you.</p>
            </div>
            <Switch checked={plan.paused} onChange={(v) => set("paused", v)} label="Paused" describedBy={`${formId}-pause`} />
          </div>
        </MoreOptions>
      )}
    </div>
  );
}

/** The Habit Engine on the plan as it stands, against this account's records. */
function Preview({ d }: { d: HabitDraft }) {
  const p = d.preview;
  if (!p) return null;
  if (!d.plan.scheduleKind) return <p className={styles.previewEmpty}>Choose how often, and you&apos;ll see how it would look today.</p>;
  const before = d.streakBefore;
  return (
    <section aria-label="How it would look today" className={styles.preview} data-testid="habit-preview">
      <div className={styles.previewHead}>
        <p className={styles.eyebrow}>How it would look today</p>
        <p className={styles.previewSaved}>Nothing is saved until you {d.editing ? "finish" : "finish building it"}.</p>
      </div>
      <p className={styles.previewLine}>
        <span className="text-paper/60">Today: </span>
        <span className="font-semibold text-paper">
          {p.item
            ? `${progressText(p.item, d.timeFormat)}${p.item.done ? "" : ` (${Math.round(p.item.progress * 100)}%)`}`
            : p.days[p.days.length - 1]?.status === "before"
              ? `Starts ${formatDate(d.plan.countFrom)}`
              : "Not due today"}
        </span>
        {(p.streak.current > 0 || (before && before.current !== p.streak.current)) && (
          <>
            <span className="text-paper/60"> · Streak: </span>
            <span className="font-semibold text-paper">
              {before && before.current !== p.streak.current ? `${before.current} → ` : ""}
              {p.streak.current} {p.streak.unit === "week" ? (p.streak.current === 1 ? "week" : "weeks") : p.streak.current === 1 ? "day" : "days"}
            </span>
          </>
        )}
      </p>
      <div>
        <p className={styles.previewLabel}>The last two weeks</p>
        <ol className={styles.previewDays}>
          {p.days.map((day) => (
            <li key={day.date} className={cn(styles.mark)} data-status={day.status} data-size="md" aria-label={`${formatDate(day.date)}: ${dayWords(d.preview!.habit, day)}`} />
          ))}
        </ol>
      </div>
    </section>
  );
}

/** A number field with its unit inside, on the right. */
function UnitInput({ unit, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { unit?: string }) {
  return (
    <div className="relative max-w-[16rem]">
      <Input {...props} className={cn("tabular", unit && "pr-28", className)} />
      {unit && (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-[0.8rem] text-paper/50">
          {unit}
        </span>
      )}
    </div>
  );
}
