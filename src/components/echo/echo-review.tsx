"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BookLock,
  BookOpen,
  CalendarCheck,
  Check,
  Circle,
  HeartPulse,
  Layers,
  Link2,
  ListChecks,
  Network,
  Newspaper,
  NotebookPen,
  Repeat,
  RotateCcw,
  Route,
  Sparkles,
  Target,
  Timer,
  TriangleAlert,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThreeBody } from "@/components/ui/loaders/three-body";
import type { ConfirmationContract, ConfirmationItem } from "@/lib/echo/confirmation";
import type { ActionProposal, EchoPermissions, ModuleId } from "@/lib/echo/types";
import { useChronicle } from "@/lib/store";
import type { JournalEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import { focusOverlap, withPrerequisites, type EchoController, type EchoViewState } from "./controller";
import { useEchoInternals } from "./echo-runtime";
import { dayLabel, MODULE_ROUTE, outcomeOf, refusalText, saveHeadline, STATE_WORDS } from "./labels";
import styles from "./echo.module.css";

/** Why the review on screen is a new one after Save was pressed (a signed-in account's records moved on). */
const NOTICE_TEXT: Record<NonNullable<EchoViewState["notice"]>, string> = {
  changed_elsewhere: "Your records changed on another device while this was prepared, so nothing was saved. Here is what it would change now: check it, then save.",
  restored: "Your records were restored from a backup since this was prepared, so nothing was saved. Here is what it would change now: check it, then save.",
  already_saved: "This was already saved, by an earlier try. Nothing more needed saving.",
};

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — what it would change, and the one yes
   The right of the workspace: Echo's proposals exactly as the
   confirmation contract describes them, grouped by where they'd be
   written, each with the record, the field, what's there now and what
   it would be, the words it came from and anything to know. What Echo
   needs from the person (a detail, which record, a permission) is
   asked on the proposal it's about, with the choices that would settle
   it. Nothing is saved until the one Save button is pressed, and the
   outcome afterwards says exactly as much as Echo verified.
   ════════════════════════════════════════════════════════════════ */

const MODULE_ICON: Partial<Record<ModuleId, LucideIcon>> = {
  journal: NotebookPen,
  subjects: Layers,
  revision: Repeat,
  roadmap: Route,
  goals: Target,
  habits: ListChecks,
  life: HeartPulse,
  mocks: BarChart3,
  mistakes: TriangleAlert,
  currentAffairs: Newspaper,
  library: BookOpen,
  diary: BookLock,
  reviews: CalendarCheck,
  knowledgeGraph: Network,
  profile: UserRound,
};

const PERMISSION_TEXT: Record<keyof EchoPermissions, { title: string; body: string; button: string }> = {
  health: {
    title: "Allow health readings for this entry?",
    body: "Water, sleep, exercise and your other readings are private. With your yes, Echo reads and writes them for what you said here, and forgets the permission when you close Echo.",
    button: "Allow health readings",
  },
  diary: {
    title: "Allow writing to your diary?",
    body: "Your diary is private. With your yes, Echo prepares the entry and shows its exact words before anything is saved. It never reads what's already in your diary.",
    button: "Allow the diary",
  },
};

/** True once the review's approval time is up (approvals last ECHO_LIMITS.approvalTtlMs from the request). */
function useExpired(at: string | null): boolean {
  const [expired, setExpired] = useState(() => at !== null && Date.now() >= Date.parse(at));
  useEffect(() => {
    if (!at) {
      setExpired(false);
      return;
    }
    const end = Date.parse(at);
    const check = () => setExpired(Date.now() >= end);
    check();
    const left = end - Date.now();
    const timer = left > 0 ? window.setTimeout(check, Math.min(left + 50, 2_000_000_000)) : undefined;
    // A sleeping tab's timers run late: look again when it's shown.
    document.addEventListener("visibilitychange", check);
    return () => {
      if (timer) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [at]);
  return expired;
}

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function needsPermission(c: ConfirmationContract, kind: keyof EchoPermissions): boolean {
  const code = kind === "health" ? "health_permission_required" : "diary_permission_required";
  return c.items.some((i) => i.reasons.some((r) => r.code === code)) || c.unresolved.some((u) => u.reason === code);
}

function itemTitle(i: ConfirmationItem): string {
  const records = i.records.filter((r) => r.label && r.label !== i.field.label).map((r) => r.label);
  return records.length ? `${i.field.label} · ${records.join(" · ")}` : i.field.label;
}

/* ── one proposed change ─────────────────────────────────────── */

function ProposalCard({
  item,
  proposal,
  selected,
  disabled,
  today,
  journal,
  controller,
  contract,
}: {
  item: ConfirmationItem;
  proposal: ActionProposal | undefined;
  selected: boolean;
  disabled: boolean;
  today: string;
  journal: readonly JournalEntry[];
  controller: EchoController;
  contract: ConfirmationContract;
}) {
  const words = STATE_WORDS[item.state];
  const Icon = MODULE_ICON[item.module] ?? Circle;
  const id = `echo-p-${item.proposalId}`;
  const overlap = proposal ? focusOverlap(proposal, journal) : 0;
  const params = proposal?.params;
  const diary = params?.action === "diary.entry.create" ? params : null;
  const day = dayLabel(item.date, today);
  const delta = item.delta && item.operation === "increment" && !item.delta.startsWith("-") ? `+${item.delta}` : item.delta;
  const needs = item.dependsOn.map((d) => contract.items.find((x) => x.proposalId === d)).filter((x): x is ConfirmationItem => Boolean(x));
  const permission = item.reasons.find((r) => r.code === "health_permission_required" || r.code === "diary_permission_required");
  return (
    <li className={styles.card} data-tone={words.tone} data-selected={selected ? "true" : "false"} data-testid="echo-proposal" data-state={item.state} data-module={item.module}>
      <div className="flex items-start gap-3">
        {item.approvable ? (
          <input type="checkbox" id={id} className={styles.check} checked={selected} disabled={disabled} onChange={() => controller.toggle(item.proposalId)} aria-describedby={`${id}-values`} data-testid="echo-proposal-check" />
        ) : (
          <Icon className="mt-0.5 h-5 w-5 shrink-0 text-paper/45" aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {item.approvable && <Icon className="h-4 w-4 shrink-0 text-paper/55" aria-hidden />}
            {item.approvable ? (
              <label htmlFor={id} className="min-w-0 text-[0.9rem] font-semibold leading-snug text-paper">
                {itemTitle(item)}
              </label>
            ) : (
              <p className="min-w-0 text-[0.9rem] font-semibold leading-snug text-paper">{itemTitle(item)}</p>
            )}
            <span className={styles.chip} data-tone={words.tone}>
              {words.label}
            </span>
          </div>

          <div id={`${id}-values`} className={cn(styles.values, "text-[0.85rem]")}>
            <span className={styles.chip}>{item.operationText}</span>
            {(item.before !== null || item.after !== null) && (
              <>
                <span className={styles.before}>{item.before ?? "nothing yet"}</span>
                <ArrowRight className={cn(styles.arrow, "h-3.5 w-3.5 self-center")} aria-hidden />
                <span className="sr-only">becomes</span>
                <span className={styles.after} data-testid="echo-proposal-after">
                  {item.after ?? "—"}
                </span>
              </>
            )}
            {delta && item.after !== delta && <span className="text-[0.75rem] font-semibold text-accent">{delta}</span>}
            {day && <span className="text-[0.75rem] text-paper/55">· {day}</span>}
          </div>

          {item.said && <p className="mt-1 text-[0.78rem] italic text-paper/55">“{item.said}”</p>}

          {diary && (
            <div className="mt-2">
              <p className="text-[0.75rem] font-semibold text-paper/70">These exact words go into your diary{diary.title ? `, titled “${diary.title}”` : ""}:</p>
              <p className={styles.quote} data-testid="echo-diary-text">
                {diary.content}
              </p>
            </div>
          )}

          {item.fields.length > 0 && (
            <dl className="mt-2 grid grid-cols-[auto,1fr] gap-x-3 gap-y-0.5 text-[0.78rem]">
              {item.fields.map((f) => (
                <div key={f.fieldId} className="contents">
                  <dt className="text-paper/55">{f.label}</dt>
                  <dd className="text-paper">
                    {f.value}
                    {f.origin === "default" && <span className="text-paper/45"> (the form&apos;s default)</span>}
                    {f.origin === "derived" && <span className="text-paper/45"> (worked out by the app)</span>}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {item.warnings.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-[0.78rem] text-paper/70">
              {item.warnings.map((w) => (
                <li key={w.code} className="flex items-start gap-1.5">
                  <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
                  <span>{w.text}</span>
                </li>
              ))}
            </ul>
          )}

          {overlap > 0 && (
            <p className="mt-2 flex items-start gap-1.5 text-[0.78rem] text-paper/75" data-testid="echo-focus-overlap">
              <Timer className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
              <span>
                Focus Mode already added {overlap} min of this subject to this day. If you&apos;re describing the same study, untick this so it isn&apos;t counted twice.
              </span>
            </p>
          )}

          {item.state !== "valid" && item.reasons.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-[0.8rem] text-paper/80">
              {item.reasons.map((r) => (
                <li key={r.code}>{r.text}</li>
              ))}
            </ul>
          )}

          {permission && <p className="mt-1 text-[0.75rem] text-paper/55">Allow it above to see this change.</p>}

          {item.options.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`Choices for ${item.field.label}`} data-testid="echo-options">
              {item.options.map((o) => (
                <button key={o.id} type="button" className={styles.option} onClick={() => void controller.answer(item.changeKey, o.choice)} disabled={disabled}>
                  {o.label}
                </button>
              ))}
            </div>
          )}

          {(item.downstream.length > 0 || needs.length > 0) && (
            <details className="mt-2 text-[0.75rem] text-paper/60">
              <summary className="cursor-pointer select-none font-semibold text-paper/65 hover:text-paper">What else follows</summary>
              <ul className="mt-1 space-y-0.5">
                {needs.map((n) => (
                  <li key={n.proposalId} className="flex items-start gap-1.5">
                    <Link2 className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                    Builds on “{itemTitle(n)}”, so it&apos;s saved with it.
                  </li>
                ))}
                {item.downstream.map((d) => (
                  <li key={d.code} className="flex items-start gap-1.5">
                    <Sparkles className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                    {d.text}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
    </li>
  );
}

/* ── the review ──────────────────────────────────────────────── */

export function Review({ state, controller, demo }: { state: EchoViewState; controller: EchoController; demo: boolean }) {
  const journal = useChronicle((s) => s.journal);
  const c = state.contract;
  const r = state.result;
  const v = state.voice;
  if (v.state === "proposing") {
    return (
      <section className={cn(styles.surface, "flex items-center gap-2.5 p-4 text-sm text-paper/70")} role="status" data-testid="echo-interpreting">
        <ThreeBody size="inline" /> {state.save?.phase === "saving" ? "Your records changed meanwhile: reading it against them as they are now…" : "Reading it against your records…"}
      </section>
    );
  }
  if (!c || !r) return null;
  if (state.save && state.save.phase !== "saving" && v.state === "done") return <Outcome state={state} controller={controller} demo={demo} />;

  const saving = state.save?.phase === "saving";
  const attention = c.counts.needs_info + c.counts.ambiguous + c.counts.conflicting + c.counts.invalid;
  const byId = new Map(r.proposals.map((p) => [p.proposalId, p] as const));
  const shown = new Set(withPrerequisites(state.selected, c));
  const ask = (["health", "diary"] as const).filter((k) => !state.permissions[k] && needsPermission(c, k));

  if (c.refused) {
    return (
      <section className={cn(styles.surface, "p-4")} role="alert" data-testid="echo-refused">
        <p className="text-sm font-semibold text-paper">Echo can&apos;t record this</p>
        <ul className="mt-1 space-y-0.5 text-[0.82rem] text-paper/70">
          {c.refused.reasons.map((x) => (
            <li key={x.code}>{x.text}</li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <section className="space-y-3" aria-labelledby="echo-review-title" data-testid="echo-review">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="echo-review-title" className="text-[0.98rem] font-semibold text-paper">
          {c.items.length ? `What Echo would change` : "Nothing to change"}
        </h3>
        <p className="text-[0.75rem] text-paper/55" data-testid="echo-counts">
          {c.counts.valid} ready{attention ? ` · ${attention} need${attention === 1 ? "s" : ""} you` : ""}
          {c.counts.noop + c.counts.duplicate ? ` · ${c.counts.noop + c.counts.duplicate} already recorded` : ""}
        </p>
      </div>

      {state.notice && (
        <p className="rounded-2xl border border-accent/35 bg-accent/[0.05] p-3 text-[0.8rem] leading-relaxed text-paper" role="status" data-testid="echo-notice" data-notice={state.notice}>
          {NOTICE_TEXT[state.notice]}
        </p>
      )}

      {ask.map((k) => (
        <div key={k} className="rounded-2xl border border-accent/35 bg-accent/[0.05] p-3" data-testid={`echo-permission-${k}`}>
          <p className="text-[0.85rem] font-semibold text-paper">{PERMISSION_TEXT[k].title}</p>
          <p className="mt-0.5 text-[0.78rem] leading-relaxed text-paper/65">{PERMISSION_TEXT[k].body}</p>
          <Button size="sm" className="mt-2" onClick={() => void controller.setPermission(k, true)} data-testid={`echo-allow-${k}`}>
            {PERMISSION_TEXT[k].button}
          </Button>
        </div>
      ))}

      {c.groups.map((g) => (
        <div key={g.module} className={styles.group}>
          <h4 className={cn(styles.label, "mb-1.5")}>{g.label}</h4>
          <ul>
            {g.items.map((pid) => {
              const item = c.items.find((i) => i.proposalId === pid)!;
              return (
                <ProposalCard
                  key={pid}
                  item={item}
                  proposal={byId.get(pid)}
                  selected={shown.has(pid)}
                  disabled={saving}
                  today={r.reference.today}
                  journal={journal}
                  controller={controller}
                  contract={c}
                />
              );
            })}
          </ul>
        </div>
      ))}

      {c.unresolved.length > 0 && (
        <div className={cn(styles.surface, "p-3")} data-testid="echo-unresolved">
          <h4 className={styles.label}>Not understood</h4>
          <ul className="mt-1 space-y-1 text-[0.8rem]">
            {c.unresolved.map((u, i) => (
              <li key={i}>
                <span className="text-paper">“{u.text}”</span> <span className="text-paper/60">{u.reasonText}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[0.72rem] text-paper/50">Change the words above, or record them in their own page.</p>
        </div>
      )}

      {c.notices.length > 0 && (
        <div className="space-y-1 text-[0.78rem] text-paper/65" data-testid="echo-notices">
          {c.notices.map((n, i) => (
            <p key={i}>
              {n.label ? <strong className="font-semibold text-paper/80">{n.label}: </strong> : null}
              {n.text}
            </p>
          ))}
        </div>
      )}

      {c.approvable.length > 0 && <ConfirmBar state={state} controller={controller} contract={c} demo={demo} />}
    </section>
  );
}

/* ── the one yes ─────────────────────────────────────────────── */

function ConfirmBar({ state, controller, contract: c, demo }: { state: EchoViewState; controller: EchoController; contract: ConfirmationContract; demo: boolean }) {
  const { paused: echoPaused, savePaused } = useEchoInternals();
  const paused = echoPaused || savePaused;
  const ids = withPrerequisites(state.selected, c);
  const n = ids.length;
  const expired = useExpired(c.expiresAt);
  const saving = state.save?.phase === "saving";
  const u = state.voice.utterance;
  const repeat = Boolean(u?.repeatOf && !u.repeatConfirmed);
  const sensitive = ids.filter((id) => c.items.find((i) => i.proposalId === id)?.sensitive).length;
  const disabled = !n || saving || expired || repeat || paused || state.voice.state !== "proposed";
  const failed = state.save?.phase === "failed" ? state.save : null;
  return (
    <div className={styles.confirm} data-testid="echo-confirm">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 text-[0.78rem]">
          <p className="font-semibold text-paper" data-testid="echo-selected-count">
            {n} of {c.approvable.length} selected{sensitive ? ` · ${sensitive} private` : ""}
          </p>
          <p className="text-paper/55" data-testid="echo-expiry">
            {expired ? "This review has expired: prepare it again to see what it would change now." : c.expiresAt ? `Good until ${clock(c.expiresAt)}.` : ""}
            {/* On a phone the header already says it's the demo's sample records; the bar stays short. */}
            {demo ? <span className="max-sm:hidden"> Saving changes only this tab&apos;s sample records.</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {c.approvable.length > 1 && !expired && (
            <Button variant="subtle" size="sm" onClick={() => controller.setAll(n < c.approvable.length)} disabled={saving}>
              {n < c.approvable.length ? "Select all" : "Select none"}
            </Button>
          )}
          {expired ? (
            <Button size="md" onClick={() => void controller.interpret()} data-testid="echo-prepare-again">
              <RotateCcw className="h-4 w-4" aria-hidden /> Prepare again
            </Button>
          ) : (
            <Button
              size="md"
              disabled={disabled}
              busy={saving}
              // From a press only: a pointer gives a click count, the keyboard gives 0. Nothing said can reach here.
              onClick={(e) => void controller.save(e.detail === 0 ? "keyboard" : "pointer")}
              data-testid="echo-save"
            >
              {!saving && <Check className="h-4 w-4" aria-hidden />}
              {saving ? "Saving…" : `Save ${n} change${n === 1 ? "" : "s"}`}
            </Button>
          )}
        </div>
      </div>
      {repeat && !expired && <p className="mt-1.5 text-[0.75rem] text-warning">Say whether it&apos;s a separate change (above the review) before saving.</p>}
      {paused && !saving && (
        <p className="mt-1.5 text-[0.75rem] text-warning" data-testid="echo-save-paused">
          Saving with Echo is paused for your account just now. Nothing has been saved.
        </p>
      )}
      {failed && (
        <p className="mt-1.5 text-[0.78rem] text-danger" role="alert" data-testid="echo-save-refused">
          Nothing was saved. {failed.refusal?.length ? failed.refusal.map(refusalText).join(" ") : (failed.message ?? "")}
        </p>
      )}
    </div>
  );
}

/* ── what became of it ───────────────────────────────────────── */

function Outcome({ state, controller, demo }: { state: EchoViewState; controller: EchoController; demo: boolean }) {
  const s = state.save!;
  const c = state.contract;
  if (s.phase === "failed" || !s.report) {
    return (
      <section className={cn(styles.surface, "space-y-2 p-4")} role="alert" data-testid="echo-outcome" data-status="failed">
        <p className="text-sm font-semibold text-paper">Nothing was saved</p>
        <p className="text-[0.82rem] text-paper/70">{s.refusal?.length ? s.refusal.map(refusalText).join(" ") : (s.message ?? "Saving failed before anything changed.")}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void controller.retryRemaining()}>
            <RotateCcw className="h-4 w-4" aria-hidden /> Try again
          </Button>
          <Button size="sm" variant="subtle" onClick={() => controller.startOver()}>
            Start a new entry
          </Button>
        </div>
      </section>
    );
  }
  const report = s.report;
  const head = saveHeadline(report, demo);
  const rows = report.actions.map((a) => ({ a, item: c?.items.find((i) => i.proposalId === a.proposalId) ?? null, outcome: outcomeOf(a, demo) }));
  const unfinished = rows.some((x) => x.outcome.tone === "problem");
  const places = [...new Set(rows.filter((x) => x.outcome.tone !== "problem" && x.item).map((x) => x.item!.module))].filter((m) => MODULE_ROUTE[m]);
  // Said once when every change ended the same way, rather than under each.
  const common = rows.length > 1 && rows.every((x) => x.outcome.label === rows[0].outcome.label && x.outcome.detail === rows[0].outcome.detail) ? rows[0].outcome.detail : null;
  return (
    <section className={cn(styles.surface, styles.enter, "space-y-3 p-4")} data-testid="echo-outcome" data-status={report.status}>
      <div className="flex items-start gap-2.5">
        <span className={styles.chip} data-tone={head.tone}>
          {head.tone === "done" ? <Check className="h-3 w-3" aria-hidden /> : head.tone === "problem" ? <TriangleAlert className="h-3 w-3" aria-hidden /> : null}
          {head.tone === "done" ? "Done" : head.tone === "pending" ? "Waiting" : head.tone === "problem" ? "Look" : "No change"}
        </span>
        <div className="min-w-0">
          <p className="text-[0.95rem] font-semibold text-paper" data-testid="echo-outcome-title">
            {head.title}
          </p>
          {s.notice === "changed_elsewhere" && (
            <p className="mt-0.5 text-[0.75rem] text-paper/60" data-testid="echo-outcome-moved">
              Your records had changed on another device, so Echo added this to them as they are now.
            </p>
          )}
          {common && <p className="mt-0.5 text-[0.75rem] text-paper/60">{common}</p>}
        </div>
      </div>
      <ul className="space-y-1.5">
        {rows.map(({ a, item, outcome }) => (
          <li key={a.proposalId} className="rounded-xl border border-line px-3 py-2 text-[0.82rem]" data-testid="echo-outcome-row" data-state={a.state}>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span className="min-w-0 font-semibold text-paper">{item ? itemTitle(item) : "A change"}</span>
              {item?.after ? (
                <span className="inline-flex items-center gap-1 text-paper/60">
                  <ArrowRight className="h-3 w-3" aria-hidden />
                  <span className="sr-only">now</span>
                  {item.after}
                </span>
              ) : null}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className={styles.chip} data-tone={outcome.tone} data-testid="echo-outcome-label">
                {outcome.label}
              </span>
              {outcome.detail && !common && <span className="text-[0.72rem] text-paper/55">{outcome.detail}</span>}
            </div>
          </li>
        ))}
      </ul>
      {places.length > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[0.8rem]">
          <span className="text-paper/55">See it in</span>
          {places.map((m) => (
            <Link key={m} href={MODULE_ROUTE[m]!} className="font-semibold text-accent underline-offset-2 hover:underline">
              {c?.groups.find((g) => g.module === m)?.label ?? m}
            </Link>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => controller.startOver()} data-testid="echo-start-over">
          Start a new entry
        </Button>
        {unfinished && (
          <Button size="sm" variant="outline" onClick={() => void controller.retryRemaining()} data-testid="echo-retry-rest">
            <RotateCcw className="h-4 w-4" aria-hidden /> Try the rest again
          </Button>
        )}
      </div>
    </section>
  );
}

/* ── personal words ──────────────────────────────────────────── */

export function AliasOffer({ state, controller, demo }: { state: EchoViewState; controller: EchoController; demo: boolean }) {
  const a = state.alias;
  if (!a) return null;
  return (
    <div className="rounded-2xl border border-accent/35 bg-accent/[0.05] p-3" data-testid="echo-alias" data-phase={a.phase}>
      {a.phase === "saved" ? (
        <p className="text-[0.82rem] text-paper">
          Echo will read “{a.phrase}” as {a.label} for this account. You can remove it in Echo&apos;s settings.
        </p>
      ) : a.phase === "failed" ? (
        <p className="text-[0.82rem] text-paper">{a.message ?? "The personal word wasn't saved."}</p>
      ) : (
        <>
          <p className="text-[0.85rem] font-semibold text-paper">
            {a.phase === "confirm" || a.phase === "saving" ? `Save “${a.phrase}” as a personal word for ${a.label}?` : `You picked ${a.label} for “${a.phrase}”.`}
          </p>
          <p className="mt-0.5 text-[0.78rem] text-paper/65">
            {a.phase === "confirm" || a.phase === "saving"
              ? `Only this account uses it, and only to recognise the name. You can remove it at any time.${demo ? " In the demo it lasts as long as this tab." : ""}`
              : "Echo can remember the name, so next time it knows what you mean."}
          </p>
        </>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {a.phase === "offer" && (
          <Button size="sm" onClick={() => void controller.rememberAlias()} data-testid="echo-alias-remember">
            Remember this name for this account
          </Button>
        )}
        {(a.phase === "confirm" || a.phase === "saving") && (
          <Button size="sm" onClick={() => void controller.confirmAlias()} disabled={a.phase === "saving"} data-testid="echo-alias-confirm">
            {a.phase === "saving" ? "Saving…" : "Save personal word"}
          </Button>
        )}
        {a.phase === "proposing" && (
          <span className="flex items-center gap-1.5 text-[0.78rem] text-paper/60" role="status">
            <ThreeBody size="inline" /> Preparing…
          </span>
        )}
        <Button size="sm" variant="subtle" onClick={() => controller.dismissAlias()} data-testid="echo-alias-dismiss">
          {a.phase === "saved" || a.phase === "failed" ? "OK" : "Not now"}
        </Button>
      </div>
    </div>
  );
}
