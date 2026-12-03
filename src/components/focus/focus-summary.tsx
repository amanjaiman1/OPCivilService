"use client";

import { useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, BookOpenCheck, CheckCircle2, CloudOff, RefreshCw } from "lucide-react";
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
import { useFocusInternals } from "./focus-runtime";
import { DISTRACTION_WORDS, MODE_META } from "./focus-session";
import { minutesText, msText, timeOfDay } from "./focus-time";
import styles from "./focus.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — a finished session, and crediting it
   What the session measured, then what adding it to the Daily Journal
   would do, day by day: the subject's minutes before and after. Nothing
   is written until the person confirms; the store re-checks everything
   at that moment and refuses if the journal changed meanwhile. Then the
   save is reported as it really stands: on this device, synced, and
   only "confirmed" once a fresh read of the cloud copy holds it.
   ════════════════════════════════════════════════════════════════ */

const credited = (r: FocusRecord) => ["applied", "synced", "verified", "conflicted"].includes(r.credit.status);

function creditWords(r: FocusRecord, mode: string): string {
  switch (r.credit.status) {
    case "none":
      return r.outcome === "cancelled" ? "Discarded: not added to your journal" : "Not in your journal yet";
    case "kept":
      return "Kept out of your journal";
    case "applied":
      return mode === "cloud" ? "In your journal on this device · waiting to sync" : mode === "demo" ? "In the demo's journal (nothing is kept)" : "In your journal on this device";
    case "synced":
      return "Synced · not yet checked against the cloud copy";
    case "verified":
      return "In your journal · confirmed in the cloud";
    case "conflicted":
      return "Needs a look: the cloud copy of the day differs";
  }
}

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
  const saving = useRef(false);

  const plan = useMemo(() => (record ? planCredit(record, { journal, lifeLog, subjects, sessions, today }, subjectChoice || null) : null), [record, journal, lifeLog, subjects, sessions, today, subjectChoice]);
  if (!record) {
    return (
      <div className="grid place-items-center gap-3 py-16 text-center">
        <p className="text-paper/70">This session isn&rsquo;t in your history any more.</p>
        <button type="button" className={styles.chip} onClick={onDone}>
          Back
        </button>
      </div>
    );
  }
  const meta = MODE_META[record.mode];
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
      setMessage(check.status === "verified" ? { tone: "info", text: "Confirmed: the cloud copy of your journal holds this session's minutes." } : { tone: "error", text: `${check.problem} Nothing was added again. Open the Daily Journal for that day to check it.` });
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
      setMessage({ tone: "info", text: "Saved on this device. It goes to the cloud when the connection allows; it won't be added twice." });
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
      const done = typeof navigator !== "undefined" && navigator.locks ? await navigator.locks.request(`doordie-focus-credit:${accountId}`, work) : await work();
      if (done) await syncAndVerify(record.id);
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error ? e.message : "Couldn't add it to the journal." });
    } finally {
      saving.current = false;
      setBusy(null);
    }
  };

  const keep = () => {
    setFocusCredit(record.id, { status: "kept", at: new Date().toISOString() });
    setMessage({ tone: "info", text: "Kept out of your journal. You can still add it from your history." });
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
    ["Mode", meta.name],
    ["Started", `${formatDate(record.startedAt.slice(0, 10))} · ${timeOfDay(startMs, timeFormat)}`],
    ["Ended", timeOfDay(endMs, timeFormat)],
    ["Planned", record.plannedMin ? minutesText(record.plannedMin) : "Open-ended"],
    ["Focused", msText(record.focusMs)],
    ["Breaks", msText(record.breakMs)],
    ["Paused", msText(record.pausedMs)],
    ...(record.mode === "pomodoro" ? ([["Cycles", String(record.cycles)]] as [string, string][]) : []),
    ["Distractions", record.distractions.length ? `${record.distractions.length} (${[...new Set(record.distractions.map((d) => (d.category ? DISTRACTION_WORDS[d.category] : "unspecified")))].join(", ")})` : "None noted"],
    ...(record.unmeasuredMs ? ([["Not measured", `${msText(record.unmeasuredMs)} (the page couldn't see it)`]] as [string, string][]) : []),
    ...(record.confirmedMs ? ([["Kept by you", `${msText(record.confirmedMs)} while the page was asleep`]] as [string, string][]) : []),
  ];

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-4 pb-2" data-testid="focus-summary" data-credit={record.credit.status}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[0.74rem] font-semibold uppercase tracking-[0.08em] text-accent">{record.outcome === "cancelled" ? "Discarded session" : fromHistory ? "Session" : "Session complete"}</p>
          <h3 className="text-[1.35rem] font-semibold tracking-[-0.02em] text-paper" data-testid="focus-summary-focused">
            {msText(record.focusMs)} focused
          </h3>
          <p className="text-[0.84rem] text-paper/65">
            {subject?.name ?? "No subject"}
            {topic ? ` · ${topic.name}` : ""}
            {record.objective ? ` · ${record.objective}` : ""}
          </p>
        </div>
        <p className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-[0.76rem] font-semibold", record.credit.status === "verified" ? "border-success/40 text-success" : record.credit.status === "conflicted" ? "border-warning/50 text-warning" : "border-line text-paper/70")} data-testid="focus-credit-status">
          {record.credit.status === "verified" ? <CheckCircle2 aria-hidden className="h-3.5 w-3.5" /> : record.credit.status === "applied" && mode === "cloud" ? <CloudOff aria-hidden className="h-3.5 w-3.5" /> : null}
          {creditWords(record, mode)}
        </p>
      </div>

      <dl className={cn(styles.panel, "grid grid-cols-2 gap-x-4 gap-y-2 p-4 text-[0.84rem] sm:grid-cols-3")}>
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-[0.7rem] font-semibold uppercase tracking-[0.05em] text-paper/50">{k}</dt>
            <dd className="truncate text-paper">{v}</dd>
          </div>
        ))}
      </dl>

      {creditable && (
        <section className={cn(styles.panel, "grid gap-3 p-4")} aria-labelledby="focus-credit-title" data-testid="focus-credit">
          <h4 id="focus-credit-title" className="flex items-center gap-2 text-[0.95rem] font-semibold text-paper">
            <BookOpenCheck aria-hidden className="h-4 w-4 text-accent" /> Add it to your Daily Journal
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Subject studied" hint={record.subjectId ? undefined : "The journal records study time by subject."}>
              <Select value={subjectChoice} onChange={(e) => setSubjectChoice(e.target.value)} data-testid="focus-credit-subject">
                <option value="">Choose a subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Notes" optional>
              <Textarea rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} onBlur={saveNote} placeholder="What went well, what to revisit" />
            </Field>
          </div>
          {okPlan && (
            <ul className="grid gap-1.5" data-testid="focus-credit-days">
              {okPlan.days.map((d) => (
                <li key={d.date} className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-paper/[0.03] px-3 py-2 text-[0.84rem]">
                  <span className="text-paper">
                    {subjects.find((s) => s.id === okPlan.subjectId)?.name} · {formatDate(d.date)}
                    {d.newDay && <span className="ml-2 rounded-full bg-accent/10 px-2 py-0.5 text-[0.68rem] font-semibold text-accent">New journal day</span>}
                  </span>
                  <span className="tabular text-paper/75">
                    {minutesText(d.before)}
                    <ArrowRight aria-label="to" className="mx-1 inline h-3.5 w-3.5 align-[-2px]" />
                    <b className="text-paper">{minutesText(d.after)}</b> <span className="text-paper/55">(+{minutesText(d.minutes)})</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {refusal && refusal !== "already_credited" && <p className="text-[0.82rem] text-warning">{CREDIT_REFUSAL_TEXT[refusal]}</p>}
          {okPlan && okPlan.days.length > 1 && <p className="text-[0.76rem] text-paper/55">It crossed midnight, so each day gets the minutes focused on it.</p>}
          {okPlan && okPlan.overlaps.length > 0 && (
            <label className="flex items-start gap-2 rounded-xl border border-warning/40 px-3 py-2 text-[0.8rem] text-paper">
              <input type="checkbox" checked={allowOverlap} onChange={(e) => setAllowOverlap(e.target.checked)} className="mt-0.5" />
              <span>
                <AlertTriangle aria-hidden className="mr-1 inline h-3.5 w-3.5 text-warning" />
                This overlaps a session already in your journal ({okPlan.overlaps.map((o) => `${timeOfDay(Date.parse(o.startedAt), timeFormat)}–${timeOfDay(Date.parse(o.endedAt), timeFormat)}`).join(", ")}). Add it anyway only if it&rsquo;s separate time.
              </span>
            </label>
          )}
          {earlier && (
            <label className="flex items-start gap-2 rounded-xl border border-warning/40 px-3 py-2 text-[0.8rem] text-paper" data-testid="focus-credit-again">
              <input type="checkbox" checked={againConfirmed} onChange={(e) => setAgainConfirmed(e.target.checked)} className="mt-0.5" />
              <span>This device added this session to your journal on {formatDate(earlier.at.slice(0, 10))}, but the journal no longer holds it (a backup may have been restored). Tick to add it again.</span>
            </label>
          )}
          {activity && (
            <div className="grid gap-1.5 text-[0.8rem] text-paper/80">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={link} onChange={(e) => setLink(e.target.checked)} /> Link the day to &ldquo;{activity.title}&rdquo; on your Roadmap
              </label>
              {activity.status !== "completed" && (
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={markDone} onChange={(e) => setMarkDone(e.target.checked)} /> Also mark &ldquo;{activity.title}&rdquo; done
                </label>
              )}
            </div>
          )}
          <p className="text-[0.74rem] text-paper/50">Goals, habits, Subject Progress and your reviews read the journal, so they update from this. Topics aren&rsquo;t marked finished by the timer.</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={cn(styles.primary, "disabled:opacity-50")} disabled={!okPlan || busy !== null || needsOverlapOk || needsAgainOk} onClick={() => void credit()} data-testid="focus-credit-confirm">
              {busy === "saving" ? "Adding…" : okPlan ? `Add ${minutesText(okPlan.minutes)} to the journal` : "Add to the journal"}
            </button>
            <button type="button" className="inline-flex h-11 items-center rounded-full border border-line px-4 text-[0.85rem] font-semibold text-paper hover:bg-paper/[0.05]" onClick={keep} disabled={busy !== null || record.credit.status === "kept"} data-testid="focus-credit-keep">
              {record.credit.status === "kept" ? "Kept out" : "Already logged? Keep it out"}
            </button>
          </div>
        </section>
      )}

      {isCredited && (
        <section className={cn(styles.panel, "grid gap-2 p-4 text-[0.84rem]")} data-testid="focus-credited">
          {(record.credit.entries ?? []).map((e) => (
            <p key={e.date} className="text-paper">
              {formatDate(e.date)}: +{minutesText(e.minutes)} to {subjects.find((s) => s.id === record.credit.subjectId)?.name ?? "the subject"}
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
            <button type="button" className="inline-flex h-10 w-fit items-center gap-1.5 rounded-full border border-line px-3 text-[0.8rem] font-semibold text-paper hover:bg-paper/[0.05]" onClick={() => void syncAndVerify(record.id)} disabled={busy !== null} aria-busy={busy === "checking" || undefined} data-testid="focus-credit-check">
              {busy === "checking" ? <ThreeBody size="inline" /> : <RefreshCw aria-hidden className="h-3.5 w-3.5" />} {busy === "checking" ? "Checking…" : "Check the cloud copy"}
            </button>
          )}
        </section>
      )}

      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} className={cn("text-[0.84rem]", message.tone === "error" ? "text-danger" : "text-paper/75")} data-testid="focus-credit-message">
          {message.text}
        </p>
      )}

      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        {!fromHistory && (
          <button type="button" className={styles.chip} onClick={onDone} data-testid="focus-another">
            Start another session
          </button>
        )}
        <button type="button" className={styles.chip} onClick={onHistory}>
          {fromHistory ? "Back to history" : "See history"}
        </button>
        <button type="button" className={cn(styles.chip, "text-danger/90")} onClick={() => void remove()}>
          Delete from history
        </button>
      </div>
    </div>
  );
}
