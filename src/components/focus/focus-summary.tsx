"use client";

import { useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, BookOpenCheck, CheckCircle2, ChevronDown, CloudOff, History, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Panel, Reveal, Stage, StageHeading } from "@/components/flow/stage";
import { useAccount } from "@/components/account/account-session";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Field, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { ThreeBody } from "@/components/ui/loaders/three-body";
import { reloadFromStorage } from "@/lib/account/session";
import { creditFocusSession, deleteFocusRecords, editFocusRecord, setFocusCredit } from "@/lib/focus/actions";
import { checkCredit, CREDIT_REFUSAL_TEXT, planCredit } from "@/lib/focus/credit";
import { readFocusData } from "@/lib/focus/records";
import type { FocusRecord } from "@/lib/focus/types";
import { useToday } from "@/lib/hooks";
import { STORE_VERSION, useChronicle } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { deviceLabel } from "@/lib/sync/device";
import { chronicleRecords } from "@/lib/sync/records";
import { createSupabaseTransport } from "@/lib/sync/supabase-transport";
import type { JournalEntry } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { DISTRACTION_WORDS } from "./focus-meta";
import { useFocusInternals } from "./focus-runtime";
import { minutesText, msText, timeOfDay } from "./focus-time";
import { creditStatus, dayHeading, MODE_CARDS } from "./presentation";
import styles from "./focus.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Accomplish: another step forward
   What the session measured, and one decision: add the minutes to
   the Daily Journal, or keep them in Focus history only. The journal
   change is shown day by day (the subject's minutes before and
   after) and nothing is written until the person confirms; the store
   re-checks everything at that moment and refuses if the journal
   changed meanwhile. The save is then reported as it really stands:
   on this device, synced, and "verified" only once a fresh read of
   the cloud copy holds it. A discarded session is never celebrated.
   ════════════════════════════════════════════════════════════════ */

const credited = (r: FocusRecord) => ["applied", "synced", "verified", "conflicted"].includes(r.credit.status);

/**
 * The cloud's copy of the journal days a credit touched: just those days
 * (chronicle_records), or, on a project whose database hasn't had the
 * release's migration, the whole copy as before.
 */
async function readCloudJournal(accountId: string, dates: readonly string[]): Promise<JournalEntry[] | null> {
  if (!supabase) return null;
  const answer = await chronicleRecords(supabase, accountId, dates.map((d) => `journal:${d}`));
  if (answer.ok) return Object.values(answer.records).filter((e): e is JournalEntry => Boolean(e) && typeof e === "object");
  if (answer.reason !== "missing") return null;
  const doc = await createSupabaseTransport(supabase, accountId, { schema: STORE_VERSION, device: deviceLabel }).fetch();
  const journal = (doc?.data as { journal?: unknown } | undefined)?.journal;
  return Array.isArray(journal) ? (journal as JournalEntry[]) : null;
}

/** "25 minutes focused", the main figure. */
function focusedWords(ms: number): { value: string; unit: string } {
  const m = Math.floor(ms / 60_000);
  if (m < 60) return { value: String(m), unit: m === 1 ? "minute focused" : "minutes focused" };
  const h = Math.floor(m / 60);
  const r = m % 60;
  return { value: r ? `${h} h ${r}` : String(h), unit: r ? "min focused" : h === 1 ? "hour focused" : "hours focused" };
}

function CompletionMark({ animate }: { animate: boolean }) {
  return (
    <span className={styles.completion} data-animate={animate ? "true" : "false"} aria-hidden data-testid="focus-completion-mark">
      <svg viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="28" className={styles.completionTrack} />
        <circle cx="32" cy="32" r="28" className={styles.completionArc} />
        <path d="M21 33l7.5 7.5L44 25" className={styles.completionTick} />
      </svg>
    </span>
  );
}

export function FocusSummary({ recordId, fromHistory, onDone, onHistory }: { recordId: string; fromHistory?: boolean; onDone: () => void; onHistory: () => void }) {
  const { accountId, mode, readLocalCredits, rememberCredit } = useFocusInternals();
  const { flush } = useAccount();
  const confirm = useConfirm();
  const toast = useToast();
  const today = useToday();
  const focusData = useChronicle((s) => s.profile.focus);
  const journal = useChronicle((s) => s.journal);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const subjects = useChronicle((s) => s.subjects);
  const plans = useChronicle((s) => s.plans);
  const timeFormat = useChronicle((s) => s.profile.timeFormat) ?? "24h";
  const sessions = useMemo(() => readFocusData(focusData).sessions, [focusData]);
  const record = sessions.find((r) => r.id === recordId);
  const [subjectChoice, setSubjectChoice] = useState<string>(record?.subjectId ?? "");
  const [note, setNote] = useState(record?.note ?? "");
  const [allowOverlap, setAllowOverlap] = useState(false);
  const [againConfirmed, setAgainConfirmed] = useState(false);
  const [link, setLink] = useState(true);
  const [markDone, setMarkDone] = useState(false);
  const [busy, setBusy] = useState<null | "saving" | "checking">(null);
  const [message, setMessage] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [details, setDetails] = useState(false);
  // Celebrated once, as the summary first appears for a session just finished.
  const [celebrate] = useState(() => !fromHistory && record?.outcome === "completed");
  const saving = useRef(false);

  const plan = useMemo(() => (record ? planCredit(record, { journal, lifeLog, subjects, sessions, today }, subjectChoice || null) : null), [record, journal, lifeLog, subjects, sessions, today, subjectChoice]);
  if (!record) {
    return (
      <Stage stageKey="focus-missing" width="narrow" testId="focus-summary-missing">
        <div className="grid place-items-center gap-3 py-16 text-center">
          <p className="text-paper/70">This session isn&rsquo;t in your history any more.</p>
          <button type="button" className={styles.chip} onClick={onDone}>
            Back
          </button>
        </div>
      </Stage>
    );
  }
  const subject = subjects.find((s) => s.id === record.subjectId);
  const topic = subject?.topics.find((t) => t.id === record.topicId);
  const activity = record.roadmap ? plans.find((p) => p.id === record.roadmap!.planId)?.items?.find((i) => i.id === record.roadmap!.itemId) : undefined;
  const isCredited = credited(record);
  const creditable = record.outcome === "completed" && !isCredited;
  const earlier = !isCredited ? readLocalCredits().find((x) => x.id === record.id) : undefined;
  const refusal = plan && "refused" in plan ? plan.refused : null;
  const okPlan = plan && !("refused" in plan) ? plan : null;
  const needsOverlapOk = Boolean(okPlan?.overlaps.length) && !allowOverlap;
  const needsAgainOk = Boolean(earlier) && !againConfirmed;
  const startMs = Date.parse(record.startedAt);
  const endMs = Date.parse(record.endedAt);
  const status = creditStatus(record, mode);
  const figure = focusedWords(record.focusMs);
  const done = record.outcome === "completed";

  const verify = async (r: FocusRecord) => {
    setBusy("checking");
    try {
      const latest = readFocusData(useChronicle.getState().profile.focus).sessions.find((x) => x.id === r.id) ?? r;
      const remote = await readCloudJournal(accountId, (latest.credit.entries ?? []).map((e) => e.date));
      if (!remote) {
        setMessage({ tone: "info", text: "Synced, but the cloud copy couldn't be read just now. Check again later." });
        return;
      }
      const check = checkCredit(latest, remote);
      setFocusCredit(r.id, { ...latest.credit, status: check.status, checkedAt: new Date().toISOString(), ...(check.status === "conflicted" ? { problem: check.problem } : {}) });
      setMessage(check.status === "verified" ? { tone: "info", text: "Verified: the cloud copy of your journal holds this session's minutes." } : { tone: "error", text: `${check.problem} Nothing was added again. Open the Daily Journal for that day to check it.` });
    } catch {
      setMessage({ tone: "info", text: "Synced, but the cloud copy couldn't be read just now. Check again later." });
    } finally {
      setBusy(null);
    }
  };

  const syncAndVerify = async (id: string) => {
    if (mode !== "cloud") return;
    setBusy("checking");
    const synced = await flush(10_000).catch(() => false);
    if (!synced) {
      setBusy(null);
      setMessage({ tone: "info", text: "Saved on this device. It goes to the cloud when the connection allows." });
      return;
    }
    const r = readFocusData(useChronicle.getState().profile.focus).sessions.find((x) => x.id === id);
    if (!r) return setBusy(null);
    if (r.credit.status === "applied") setFocusCredit(id, { ...r.credit, status: "synced" });
    await verify({ ...r, credit: { ...r.credit, status: "synced" } });
  };

  const credit = async () => {
    if (saving.current || !okPlan) return;
    saving.current = true;
    setBusy("saving");
    setMessage(null);
    const work = async () => {
      // Another tab may have credited it a moment ago: read what's stored first.
      if (mode !== "demo") reloadFromStorage();
      await Promise.resolve();
      const at = new Date().toISOString();
      const result = creditFocusSession({ id: record.id, subjectId: subjectChoice || null, expected: okPlan.days.map((d) => ({ date: d.date, before: d.before })), allowOverlap, today, at });
      if (!result.ok) {
        setMessage({ tone: "error", text: result.refused === "journal_changed" ? "Your journal changed since this opened. Check the new totals below and confirm again." : CREDIT_REFUSAL_TEXT[result.refused] });
        return false;
      }
      rememberCredit(record.id, at);
      // The Roadmap: what the person ticked, through the Roadmap's own actions, said apart.
      if (activity && record.roadmap) {
        const s = useChronicle.getState();
        if (link) {
          const dates = [...new Set([...(activity.journalDates ?? []), ...result.plan.days.map((d) => d.date)])].sort();
          s.savePlanItem(record.roadmap.planId, { ...activity, journalDates: dates });
        }
        if (markDone && activity.status !== "completed") s.setPlanItemStatus(record.roadmap.planId, record.roadmap.itemId, "completed");
      }
      toast({ title: `Added ${minutesText(result.plan.minutes)} to ${mode === "demo" ? "the demo's journal" : "your journal"}`, tone: "success" });
      return true;
    };
    try {
      const ok = typeof navigator !== "undefined" && navigator.locks ? await navigator.locks.request(`doordie-focus-credit:${accountId}`, work) : await work();
      if (ok) await syncAndVerify(record.id);
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error ? e.message : "Couldn't add it to the journal." });
    } finally {
      saving.current = false;
      setBusy(null);
    }
  };

  const keep = () => {
    setFocusCredit(record.id, { status: "kept", at: new Date().toISOString() });
    setMessage({ tone: "info", text: "Kept in Focus history only. You can still add it to your journal from your history." });
  };
  const remove = async () => {
    const ok = await confirm({
      title: "Delete this session from your Focus history?",
      description: isCredited ? "Its details go. The minutes it added stay in your Daily Journal: change them there if you need to." : "Its details go. Nothing in your journal changes.",
      confirmLabel: "Delete from history",
      tone: "danger",
    });
    if (!ok) return;
    deleteFocusRecords([record.id]);
    onHistory();
  };
  const saveNote = () => {
    if ((record.note ?? "") !== note.trim()) editFocusRecord(record.id, { note });
  };

  const rows: [string, string][] = [
    ["Mode", `${MODE_CARDS[record.mode].title} (${MODE_CARDS[record.mode].technical})`],
    ["Started", `${formatDate(record.startedAt.slice(0, 10))} · ${timeOfDay(startMs, timeFormat)}`],
    ["Ended", timeOfDay(endMs, timeFormat)],
    ["Planned", record.plannedMin ? minutesText(record.plannedMin) : "Open-ended"],
    ["Focused", msText(record.focusMs)],
    ["Breaks", msText(record.breakMs)],
    ["Paused", msText(record.pausedMs)],
    ...(record.mode === "pomodoro" ? ([["Rounds", String(record.cycles)]] as [string, string][]) : []),
    ["Distractions", record.distractions.length ? `${record.distractions.length} (${[...new Set(record.distractions.map((d) => (d.category ? DISTRACTION_WORDS[d.category] : "unspecified")))].join(", ")})` : "None noted"],
    ...(record.unmeasuredMs ? ([["Not measured", `${msText(record.unmeasuredMs)} (the page couldn't see it)`]] as [string, string][]) : []),
    ...(record.confirmedMs ? ([["Kept by you", `${msText(record.confirmedMs)} while the page was asleep`]] as [string, string][]) : []),
  ];

  const blockedBy = needsOverlapOk ? "Tick the overlap above to add it anyway." : needsAgainOk ? "Tick the box above to add it again." : null;
  // One obvious next step in reach: the journal decision while it's open, then what comes next.
  const footer = creditable ? (
    <div className={styles.summaryFoot}>
      {blockedBy && <p className={styles.footHint}>{blockedBy}</p>}
      <button type="button" className={cn(styles.primary, "disabled:opacity-50")} disabled={!okPlan || busy !== null || needsOverlapOk || needsAgainOk} onClick={() => void credit()} data-testid="focus-credit-confirm">
        {busy === "saving" ? "Adding…" : okPlan ? `Add ${minutesText(okPlan.minutes)} to Journal` : "Add to Journal"}
      </button>
      <button type="button" className={styles.secondary} onClick={keep} disabled={busy !== null || record.credit.status === "kept"} data-testid="focus-credit-keep">
        {record.credit.status === "kept" ? "Kept in Focus history" : "Keep in Focus history only"}
      </button>
    </div>
  ) : (
    <div className={styles.summaryFoot}>
      {!fromHistory && (
        <button type="button" className={styles.primary} onClick={onDone} data-testid="focus-another">
          <Plus aria-hidden className="h-4 w-4" /> Start another session
        </button>
      )}
      <button type="button" className={styles.secondary} onClick={onHistory} data-testid="focus-see-history">
        <History aria-hidden className="h-4 w-4" /> {fromHistory ? "Back to history" : "See history"}
      </button>
    </div>
  );

  return (
    <Stage stageKey={`focus-summary-${record.id}`} width="regular" testId="focus-summary" data-credit={record.credit.status} footer={footer}>
      <div className={styles.summaryHead}>
        {done && !fromHistory ? <CompletionMark animate={celebrate} /> : null}
        <StageHeading
          eyebrow={done ? (fromHistory ? dayHeading(record.startedAt.slice(0, 10), today) : "Session complete") : "Discarded session"}
          title={done ? (fromHistory ? "A step you took" : "Another step forward.") : "This session was discarded"}
        />
        <p className={styles.figure} data-testid="focus-summary-focused" aria-label={`${msText(record.focusMs)} focused`}>
          <span className={styles.figureValue}>{figure.value}</span> <span className={styles.figureUnit}>{figure.unit}</span>
        </p>
        <p className={styles.figureSub}>
          {subject?.name ?? "No subject"}
          {topic ? ` · ${topic.name}` : ""}
          {record.objective ? ` · ${record.objective}` : ""}
        </p>
        <p className={styles.creditChip} data-tone={status.tone} data-testid="focus-credit-status">
          {status.tone === "done" && record.credit.status === "verified" ? <CheckCircle2 aria-hidden className="h-3.5 w-3.5" /> : record.credit.status === "applied" && mode === "cloud" ? <CloudOff aria-hidden className="h-3.5 w-3.5" /> : null}
          {status.label}
        </p>
      </div>

      {creditable && (
        <Panel tone="accent" className={styles.creditCard} aria-labelledby="focus-credit-title" data-testid="focus-credit">
          <h4 id="focus-credit-title" className={styles.creditTitle}>
            <BookOpenCheck aria-hidden className="h-5 w-5" /> Add this study time to your Daily Journal?
          </h4>
          {(!record.subjectId || subjectChoice !== record.subjectId) || !subject ? (
            <Field label="Which subject did you study?" hint={record.subjectId ? undefined : "The journal records study time by subject."}>
              <Select value={subjectChoice} onChange={(e) => setSubjectChoice(e.target.value)} data-testid="focus-credit-subject">
                <option value="">Choose a subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <p className={styles.creditSubject}>
              Subject: <b>{subject.name}</b>
              <button type="button" className={styles.linkish} onClick={() => setSubjectChoice("")}>
                Change
              </button>
            </p>
          )}
          {okPlan && (
            <ul className={styles.creditDays} data-testid="focus-credit-days">
              {okPlan.days.map((d) => (
                <li key={d.date}>
                  <span className={styles.creditDay}>
                    {subjects.find((s) => s.id === okPlan.subjectId)?.name} · {dayHeading(d.date, today)}
                    {d.newDay && <span className={styles.newDay}>New journal day</span>}
                  </span>
                  <span className={styles.creditMath}>
                    <span className={styles.creditFigure}>
                      <span className={styles.creditLabel}>Previous</span>
                      <span className={styles.creditBefore}>{minutesText(d.before)}</span>
                    </span>
                    <ArrowRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-paper/40" />
                    <span className={styles.creditFigure}>
                      <span className={styles.creditLabel}>After adding</span>
                      <b className={styles.creditAfter}>{minutesText(d.after)}</b>
                    </span>
                    <span className={styles.creditPlus}>+{minutesText(d.minutes)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {refusal && refusal !== "already_credited" && <p className={styles.creditWarn}>{CREDIT_REFUSAL_TEXT[refusal]}</p>}
          {okPlan && okPlan.days.length > 1 && <p className={styles.creditNote}>It crossed midnight, so each day gets the minutes focused on it.</p>}
          {okPlan && okPlan.overlaps.length > 0 && (
            <label className={styles.confirmBox} data-testid="focus-credit-overlap">
              <input type="checkbox" checked={allowOverlap} onChange={(e) => setAllowOverlap(e.target.checked)} />
              <span>
                <AlertTriangle aria-hidden className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-warning" />
                This overlaps a session already in your journal ({okPlan.overlaps.map((o) => `${timeOfDay(Date.parse(o.startedAt), timeFormat)}–${timeOfDay(Date.parse(o.endedAt), timeFormat)}`).join(", ")}). Add it anyway only if it&rsquo;s separate time.
              </span>
            </label>
          )}
          {earlier && (
            <label className={styles.confirmBox} data-testid="focus-credit-again">
              <input type="checkbox" checked={againConfirmed} onChange={(e) => setAgainConfirmed(e.target.checked)} />
              <span>This device added this session to your journal on {formatDate(earlier.at.slice(0, 10))}, but the journal no longer holds it (a backup may have been restored). Tick to add it again.</span>
            </label>
          )}
          {activity && (
            <div className={styles.roadmapBox}>
              <label>
                <input type="checkbox" checked={link} onChange={(e) => setLink(e.target.checked)} data-testid="focus-credit-link" /> Link this study day to &ldquo;{activity.title}&rdquo; on your Roadmap
              </label>
              {activity.status !== "completed" && (
                <label>
                  <input type="checkbox" checked={markDone} onChange={(e) => setMarkDone(e.target.checked)} data-testid="focus-credit-mark-done" /> Also mark &ldquo;{activity.title}&rdquo; complete
                </label>
              )}
            </div>
          )}
          <p className={styles.creditNote}>Goals, habits, Subject Progress and your reviews read the journal, so they update from it. Topics aren&rsquo;t marked finished by the timer.</p>
        </Panel>
      )}

      {isCredited && (
        <Panel className={styles.creditedCard} data-testid="focus-credited">
          {(record.credit.entries ?? []).map((e) => (
            <p key={e.date} className="text-paper">
              {dayHeading(e.date, today)}: +{minutesText(e.minutes)} to {subjects.find((s) => s.id === record.credit.subjectId)?.name ?? "the subject"}
              {e.before || e.after ? (
                <span className="text-paper/60">
                  {" "}({minutesText(e.before)}
                  <ArrowRight aria-label="to" className="mx-1 inline h-3 w-3 align-[-1px]" />
                  {minutesText(e.after)})
                </span>
              ) : null}
            </p>
          ))}
          {record.credit.problem && <p className="text-warning">{record.credit.problem}</p>}
          {mode === "cloud" && record.credit.status !== "verified" && (
            <button type="button" className={cn(styles.secondary, "w-fit")} onClick={() => void syncAndVerify(record.id)} disabled={busy !== null} aria-busy={busy === "checking" || undefined} data-testid="focus-credit-check">
              {busy === "checking" ? <ThreeBody size="inline" /> : <RefreshCw aria-hidden className="h-3.5 w-3.5" />} {busy === "checking" ? "Checking…" : "Check the cloud copy"}
            </button>
          )}
        </Panel>
      )}

      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} className={cn(styles.creditMessage, message.tone === "error" && styles.creditMessageError)} data-testid="focus-credit-message">
          {message.text}
        </p>
      )}

      <div className={styles.detailsBlock}>
        <button type="button" className={styles.customiseToggle} aria-expanded={details} aria-controls="focus-session-details" onClick={() => setDetails((d) => !d)} data-testid="focus-details">
          <span>Session details</span>
          <ChevronDown className={cn("ml-auto h-4 w-4 transition-transform duration-200", details && "rotate-180")} aria-hidden />
        </button>
        <Reveal open={details} id="focus-session-details">
          <dl className={styles.detailGrid}>
            {rows.map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {creditable ? (
            <Field label="Notes" optional hint="These stay with this Focus session. They aren't added to your journal." className="mt-3">
              <Textarea rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} onBlur={saveNote} placeholder="What went well, what to revisit" data-testid="focus-note" />
            </Field>
          ) : record.note ? (
            <p className="mt-3 text-[0.84rem] text-paper/75">
              <span className="font-semibold text-paper">Notes: </span>
              {record.note}
            </p>
          ) : null}
        </Reveal>
      </div>

      <div className={styles.summaryLinks}>
        {creditable && !fromHistory && (
          <button type="button" className={styles.quiet} onClick={onDone} data-testid="focus-another">
            <Plus aria-hidden className="h-3.5 w-3.5" /> Start another session
          </button>
        )}
        {creditable && (
          <button type="button" className={styles.quiet} onClick={onHistory} data-testid="focus-see-history">
            <History aria-hidden className="h-3.5 w-3.5" /> {fromHistory ? "Back to history" : "See history"}
          </button>
        )}
        <button type="button" className={cn(styles.quiet, styles.quietDanger)} onClick={() => void remove()} data-testid="focus-delete">
          <Trash2 aria-hidden className="h-3.5 w-3.5" /> Delete from history
        </button>
      </div>
    </Stage>
  );
}
