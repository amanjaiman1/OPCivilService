"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  BarChart3,
  BookLock,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronDown,
  Circle,
  HeartPulse,
  Layers,
  Link2,
  ListChecks,
  Network,
  Newspaper,
  NotebookPen,
  PenLine,
  Repeat,
  RotateCcw,
  Route,
  SkipForward,
  Sparkles,
  Target,
  Timer,
  TriangleAlert,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { cardEnter } from "@/components/flow/motion";
import { Panel, Stage, StageHeading } from "@/components/flow/stage";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/misc";
import { ThreeBody } from "@/components/ui/loaders/three-body";
import type { ConfirmationContract, ConfirmationItem } from "@/lib/echo/confirmation";
import type { ActionProposal, EchoPermissions, ModuleId } from "@/lib/echo/types";
import type { JournalEntry } from "@/lib/types";
import { cn, formatDate, weekday } from "@/lib/utils";
import { focusOverlap, withPrerequisites, type EchoController, type EchoViewState, type PlanReview } from "./controller";
import { useEchoInternals, useEchoRecords } from "./echo-runtime";
import { RepeatNotice } from "./echo-tell";
import { refusalText } from "./labels";
import { changeCard, choicesKey, excludedCount, placesOf, reviewStep, type FlowChoices, type PermissionAsk, type Question } from "./presentation";
import styles from "./echo.module.css";
import { ConnectedPreview } from "./connected-progress";

/** ECHO CONTINUITY · HORIZON: a plan's review has no words of the student's to edit; its way back is the plan. */
/**
 * Where the review's way back goes. Words go back to the words; a plan's changes to the plan; (ONE ECHO) an
 * undo or a correction to Echo's history; a goal's change, asked for in words, to Echo's home. Changes that
 * came as data are never turned into words to edit.
 */
export type ReviewBack = "words" | "plan" | "history" | "home";
export const ReviewBackTo = createContext<ReviewBack>("words");
const BACK_TEXT: Record<Exclude<ReviewBack, "words">, string> = { plan: "Back to the plan", history: "Back to History", home: "Back to Echo" };
function EditWordsText() {
  const back = useContext(ReviewBackTo);
  return back !== "words" ? (
    <>
      <ArrowLeft className="h-4 w-4" aria-hidden /> {BACK_TEXT[back]}
    </>
  ) : (
    <>
      <PenLine className="h-4 w-4" aria-hidden /> Edit my words
    </>
  );
}

/** ONE ECHO: "changed since" said for what was prepared (an undo, a correction, a goal's change), not only for a plan. */
const CHANGED_SINCE: Partial<Record<PlanReview["origin"], string>> = {
  undo: "This changed after the undo was prepared, so it's left out: nothing is set back over the newer change.",
  correction: "This changed after the correction was prepared, so it's left out: nothing is saved over the newer change.",
  goal: "The goal changed after this was prepared, so it's left out: nothing is saved over the newer change.",
};

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Review: here's what I'll update
   One thing at a time, and only what's true now: a permission a
   change waits on (asked when it's needed, never up front), then each
   question the engine couldn't settle (with the choices it offered,
   never a guess), then the changes themselves, grouped by where
   they'd be written, each with its record, its day, what's there now
   and what it would be. Nothing is saved until the one Confirm press,
   and only what's ticked.

   Every count, card and choice comes from the confirmation contract
   (lib/echo/confirmation). Skipping a question or declining a
   permission only leaves that change out; it can be brought back.

   For a signed-in account, a review can come back after Confirm: the
   records moved on (another device saved first), or were restored
   from a backup, and the same words were worked out again on them
   (controller.ts). It says why, and the person confirms again. While
   the account's controls have saving paused, Confirm waits.
   ════════════════════════════════════════════════════════════════ */

/** Why the review on screen is a new one after Confirm was pressed (a signed-in account). */
const NOTICE_TEXT: Record<NonNullable<EchoViewState["notice"]>, string> = {
  changed_elsewhere: "Your records changed on another device while this was prepared, so nothing was saved. Here is what it would change now: check it, then save.",
  restored: "Your records were restored from a backup since this was prepared, so nothing was saved. Here is what it would change now: check it, then save.",
  already_saved: "This was already saved, by an earlier try. Nothing more needed saving.",
};
/** ONE ECHO: the same notice when nothing is left that could be saved (an undo the other device's change overtook). */
const NOTICE_NOTHING_LEFT: Partial<Record<NonNullable<EchoViewState["notice"]>, string>> = {
  changed_elsewhere: "Your records changed on another device while this was prepared, so nothing was saved, and nothing here can be saved over the newer change.",
  restored: "Your records were restored from a backup since this was prepared, so nothing was saved, and nothing here can be saved over them.",
};

/** PROJECT NEXUS: a follow-up, read with what was said before. Shown with the whole sentence it was read as, so nothing is assumed silently. */
function FollowUpNotice({ state }: { state: EchoViewState }) {
  const f = state.followUp;
  const read = state.voice.utterance?.transcript;
  if (f?.kind !== "rewrite" || !read) return null;
  return (
    <Panel tone="accent" className="mb-3 p-3 text-[0.84rem] leading-relaxed text-paper" role="status" data-testid="echo-followup-read">
      <p>
        <Link2 className="mr-1.5 inline h-3.5 w-3.5 align-[-2px] text-accent" aria-hidden />
        <strong className="font-semibold">Read with what you said before.</strong> “{f.from}” was read as “{read}”.
      </p>
      <p className="mt-1 text-paper/70">{f.explain} If that isn&apos;t what you meant, edit your words.</p>
    </Panel>
  );
}

function SaveNotice({ notice, nothingLeft = false }: { notice: EchoViewState["notice"]; nothingLeft?: boolean }) {
  if (!notice) return null;
  return (
    <Panel tone="accent" className="mb-3 p-3 text-[0.84rem] leading-relaxed text-paper" role="status" data-testid="echo-save-notice" data-notice={notice}>
      {(nothingLeft && NOTICE_NOTHING_LEFT[notice]) || NOTICE_TEXT[notice]}
    </Panel>
  );
}

export const MODULE_ICON: Partial<Record<ModuleId, LucideIcon>> = {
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

const PERMISSION_COPY: Record<keyof EchoPermissions, { icon: LucideIcon; title: string; what: string; why: string; decline: string; allow: string }> = {
  health: {
    icon: HeartPulse,
    title: "Allow Echo to prepare this health entry?",
    what: "Echo reads and writes your health readings (water, sleep, exercise and the rest), only for what you said here.",
    why: "Health readings are private, so Echo asks before it looks at them.",
    decline: "That change is left out. Everything else can still be saved.",
    allow: "Allow health readings",
  },
  diary: {
    icon: BookLock,
    title: "Allow Echo to write this diary entry?",
    what: "Echo prepares one new diary entry and shows you its exact words before anything is saved.",
    why: "Your diary is private. Echo never reads what's already in it.",
    decline: "The diary entry is left out. Everything else can still be saved.",
    allow: "Allow the diary",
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

const things = (n: number) => `${n} ${n === 1 ? "thing" : "things"} to check before saving`;
/** "90-minute", "2-hour": a session's length, as the question about Focus says it. */
const sessionLength = (minutes: number) => (minutes % 60 === 0 ? `${minutes / 60}-hour` : `${Math.round(minutes)}-minute`);

/* ── the stage ────────────────────────────────────────────────── */

export function ReviewStage({
  state,
  controller,
  demo,
  choices,
  onChoices,
  onEditWords,
}: {
  state: EchoViewState;
  controller: EchoController;
  demo: boolean;
  choices: FlowChoices;
  onChoices: (patch: Partial<FlowChoices>) => void;
  onEditWords: () => void;
}) {
  const step = reviewStep(state, choices);
  if (step.kind === "refreshing") {
    // Confirm was pressed and the records had moved on: the same words, on the records as they are now.
    const rebasing = state.save?.phase === "saving";
    return (
      <Stage stageKey="review-refreshing" width="narrow" testId="echo-interpreting">
        <div className={styles.centerWait} role="status">
          <ThreeBody size="large" />
          <p className={styles.statusLead}>{rebasing ? "Your records changed meanwhile…" : "Working it out against your records…"}</p>
          <p className={styles.statusLine}>{rebasing ? "Reading it against them as they are now. Nothing is saved twice." : "Nothing changes until you confirm."}</p>
        </div>
      </Stage>
    );
  }
  if (step.kind === "refused") {
    return (
      <Stage stageKey="review-refused" width="narrow" testId="echo-refused">
        <StageHeading title="Echo can't record this" lede="Nothing was changed. Change the words and try again." />
        <Panel tone="attention" className="mt-5 p-4" role="alert">
          <ul className="space-y-1 text-[0.86rem] text-paper/80">
            {step.reasons.map((x) => (
              <li key={x.code}>{x.text}</li>
            ))}
          </ul>
        </Panel>
        <div className={styles.primaryRow}>
          <Button size="lg" onClick={onEditWords} className={styles.primaryWide} data-testid="echo-edit-words-review">
            <EditWordsText />
          </Button>
        </div>
        <div className={styles.secondaryActions}>
          <Button size="sm" variant="subtle" onClick={() => controller.clear()} data-testid="echo-clear">
            Start over
          </Button>
        </div>
      </Stage>
    );
  }
  if (step.kind === "permission") {
    return <PermissionStep ask={step.ask} pending={step.pending} notice={state.notice} controller={controller} onDecline={() => onChoices({ declined: [...choices.declined, step.ask.kind] })} onEditWords={onEditWords} />;
  }
  if (step.kind === "question") {
    return (
      <QuestionStep
        state={state}
        question={step.question}
        pending={step.pending}
        canGoBack={Boolean(step.skippedBefore)}
        controller={controller}
        demo={demo}
        onSkip={() => onChoices({ skipped: [...choices.skipped, step.question.item.changeKey] })}
        onSkipAll={() => onChoices({ skipped: [...choices.skipped, ...questionKeys(state.contract!)] })}
        onBack={() => onChoices({ skipped: choices.skipped.filter((k) => k !== step.skippedBefore) })}
        onEditWords={onEditWords}
      />
    );
  }
  return <ChangesReview state={state} controller={controller} demo={demo} onEditWords={onEditWords} onAnswer={(key) => onChoices({ skipped: choices.skipped.filter((k) => k !== key) })} />;
}

function questionKeys(c: ConfirmationContract): string[] {
  return c.items.filter((i) => !i.approvable).map((i) => i.changeKey);
}

/* ── a permission, when a change needs one ───────────────────── */

function PermissionStep({
  ask,
  pending,
  notice,
  controller,
  onDecline,
  onEditWords,
}: {
  ask: PermissionAsk;
  pending: number;
  notice: EchoViewState["notice"];
  controller: EchoController;
  onDecline: () => void;
  onEditWords: () => void;
}) {
  const copy = PERMISSION_COPY[ask.kind];
  const Icon = copy.icon;
  return (
    <Stage stageKey={`permission-${ask.kind}`} width="narrow" testId={`echo-permission-${ask.kind}`}>
      <div className={styles.askScreen}>
        <SaveNotice notice={notice} />
        <span className={styles.askIcon} aria-hidden>
          <Icon className="h-6 w-6" />
        </span>
        <StageHeading eyebrow={things(pending)} title={copy.title} lede={ask.said ? <>You mentioned “{ask.said}”.</> : undefined} />
        <Panel className={styles.askFacts}>
          <dl>
            <dt>What Echo would do</dt>
            <dd>{copy.what}</dd>
            <dt>Why it asks</dt>
            <dd>{copy.why}</dd>
            <dt>How long it lasts</dt>
            <dd>For this sitting only. It turns off when you close Echo.</dd>
            <dt>If you say not now</dt>
            <dd>{copy.decline}</dd>
          </dl>
        </Panel>
        <div className={styles.primaryRow}>
          <Button size="lg" onClick={() => void controller.setPermission(ask.kind, true)} className={styles.primaryWide} data-testid={`echo-allow-${ask.kind}`}>
            <Check className="h-4 w-4" aria-hidden /> {copy.allow}
          </Button>
        </div>
        <div className={styles.secondaryActions}>
          <Button size="sm" variant="outline" onClick={onDecline} data-testid={`echo-decline-${ask.kind}`}>
            Not now
          </Button>
          <Button size="sm" variant="subtle" onClick={onEditWords} data-testid="echo-edit-words-review">
            <EditWordsText />
          </Button>
        </div>
      </div>
    </Stage>
  );
}

/* ── one question at a time ───────────────────────────────────── */

function QuestionStep({
  state,
  question,
  pending,
  canGoBack,
  controller,
  demo,
  onSkip,
  onSkipAll,
  onBack,
  onEditWords,
}: {
  state: EchoViewState;
  question: Question;
  pending: number;
  canGoBack: boolean;
  controller: EchoController;
  demo: boolean;
  onSkip: () => void;
  onSkipAll: () => void;
  onBack: () => void;
  onEditWords: () => void;
}) {
  const item = question.item;
  const card = changeCard(item, state.result?.reference.today ?? "");
  const Icon = MODULE_ICON[item.module] ?? Circle;
  const ready = state.contract?.approvable.length ?? 0;
  return (
    <Stage stageKey={`question-${item.changeKey}`} width="narrow" testId="echo-question" data-state={item.state}>
      <div className={styles.askScreen}>
        <SaveNotice notice={state.notice} />
        <FollowUpNotice state={state} />
        <AliasOffer state={state} controller={controller} demo={demo} />
        <StageHeading eyebrow={things(pending)} title={question.heading} lede={question.why ?? undefined} />
        <Panel tone="quiet" className={styles.askContext}>
          <span className={styles.cardIcon} aria-hidden>
            <Icon className="h-4 w-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-[0.72rem] font-semibold uppercase tracking-[0.06em] text-paper/50">This would update</span>
            <span className="block truncate text-[0.88rem] font-semibold text-paper">
              {card.title}
              {card.record ? ` · ${card.record}` : ""}
            </span>
            <span className="block text-[0.78rem] text-paper/60">
              {item.moduleLabel}
              {card.when ? ` · ${card.when}` : ""}
            </span>
          </span>
        </Panel>
        {question.options.length > 0 ? (
          <div className={styles.choiceGrid} role="group" aria-label={`Choices for ${item.field.label}`} data-testid="echo-options">
            {question.options.map((o) => (
              <button key={o.id} type="button" className={styles.choiceButton} onClick={() => void controller.answer(item.changeKey, o.choice)}>
                {o.label}
              </button>
            ))}
          </div>
        ) : (
          <div className={styles.primaryRow}>
            <p className={styles.statusLine}>Only your own words can settle this one: add the detail and review again.</p>
            <Button size="lg" onClick={onEditWords} className={styles.primaryWide} data-testid="echo-edit-words-review">
              <EditWordsText />
            </Button>
          </div>
        )}
        <div className={styles.secondaryActions}>
          {canGoBack && (
            <Button size="sm" variant="subtle" onClick={onBack} data-testid="echo-question-back">
              <ArrowLeft className="h-4 w-4" aria-hidden /> Back
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={onSkip} data-testid="echo-skip-question">
            <SkipForward className="h-4 w-4" aria-hidden /> Leave this change out
          </Button>
          {question.options.length > 0 && (
            <Button size="sm" variant="subtle" onClick={onEditWords} data-testid="echo-edit-words-review">
              <EditWordsText />
            </Button>
          )}
        </div>
        {ready > 0 && pending > 1 && (
          <p className={styles.statusLine}>
            {ready} change{ready === 1 ? " is" : "s are"} ready already.{" "}
            <button type="button" className={styles.linkButton} onClick={onSkipAll} data-testid="echo-skip-all">
              Review {ready === 1 ? "it" : "them"} without the rest
            </button>
          </p>
        )}
      </div>
    </Stage>
  );
}

/* ── the changes ──────────────────────────────────────────────── */

function ChangesReview({ state, controller, demo, onEditWords, onAnswer }: { state: EchoViewState; controller: EchoController; demo: boolean; onEditWords: () => void; onAnswer: (changeKey: string) => void }) {
  const journal = useEchoRecords((s) => s.journal);
  const { sample } = useEchoInternals();
  const c = state.contract!;
  const r = state.result!;
  const saving = state.save?.phase === "saving";
  const byId = new Map(r.proposals.map((p) => [p.proposalId, p] as const));
  const shown = new Set(withPrerequisites(state.selected, c));
  const places = placesOf(c);
  const u = state.voice.utterance;
  const repeat = Boolean(u?.repeatOf && !u.repeatConfirmed && !u.applied);
  const excluded = c.items.filter((i) => !i.approvable);
  const nothing = c.items.length === 0;
  const lede = nothing
    ? "Echo didn't find anything it can record in these words."
    : c.approvable.length
      ? `${c.approvable.length} change${c.approvable.length === 1 ? "" : "s"} · ${places.join(", ")}`
      : "Nothing here can be saved yet.";
  // ONE ECHO: study Focus may already have counted, answered change by change, for these words only.
  const key = choicesKey(state);
  const [kept, setKept] = useState<{ key: string; ids: string[] }>({ key: "", ids: [] });
  const additional = kept.key === key ? kept.ids : [];
  const overlapping = c.approvable.filter((pid) => {
    const p = byId.get(pid);
    return p ? focusOverlap(p, journal) > 0 : false;
  });
  const unanswered = overlapping.filter((pid) => shown.has(pid) && !additional.includes(pid)).length;
  const answerOverlap = (pid: string, answer: "additional" | "same") => {
    setKept({ key, ids: answer === "additional" ? [...additional.filter((x) => x !== pid), pid] : additional.filter((x) => x !== pid) });
    if ((answer === "additional") !== shown.has(pid)) controller.toggle(pid);
  };
  return (
    <Stage stageKey="review-changes" width="regular" testId="echo-review" footer={c.approvable.length > 0 ? <ConfirmFooter state={state} controller={controller} contract={c} demo={demo} unanswered={unanswered} /> : undefined}>
      <div className={styles.reviewHead}>
        <StageHeading align="start" title={nothing ? "Nothing to change" : "Here's what I'll update"} lede={<span data-testid="echo-counts">{lede}</span>} id="echo-review-title" />
        <Button size="sm" variant="subtle" onClick={onEditWords} data-testid="echo-edit-words-review" className="shrink-0">
          <EditWordsText />
        </Button>
      </div>
      {/* ONE ECHO: what Echo understood, in a sentence, before what will change. Words said are shown as said; a plan, an undo or a correction in its own words. */}
      {!nothing && (
        <p className={styles.reviewUnderstood} data-testid="echo-review-understood">
          <span className={styles.reviewLabel}>What Echo understood</span>
          <span>{state.planReview && u?.planned?.length ? (state.planReview.understood ?? `${state.planReview.title}: ${c.approvable.length} change${c.approvable.length === 1 ? "" : "s"} from the plan you chose.`) : `“${(u?.transcript ?? "").trim()}”`}</span>
        </p>
      )}
      {/* LUCID: what Confirm will do, said plainly before the changes. */}
      {!nothing && c.approvable.length > 0 && (
        <p className={styles.reviewStatement} data-testid="echo-review-statement" data-origin={(u?.planned?.length && state.planReview?.origin) || "words"}>
          {u?.planned?.length && state.planReview?.origin === "correction"
            ? "This will update your existing entry. Nothing has been saved yet."
            : u?.planned?.length && state.planReview?.origin === "undo"
              ? "This sets back what Echo saved. Nothing else changes, and nothing has been saved yet."
              : "Nothing has been saved yet. Check each change, then confirm."}
        </p>
      )}
      <SaveNotice notice={state.notice} nothingLeft={!nothing && c.approvable.length === 0} />
      <FollowUpNotice state={state} />
      <AliasOffer state={state} controller={controller} demo={demo} />
      {repeat && <RepeatNotice controller={controller} />}

      {c.approvable.length > 0 && (
        <p className={cn(styles.reviewLabel, styles.reviewWillChange)} data-testid="echo-review-will-change">
          What will change
        </p>
      )}
      {c.groups.map((g) => {
        const ids = g.items.filter((id) => c.items.find((i) => i.proposalId === id)?.approvable);
        if (!ids.length) return null;
        return (
          <Group key={g.module} module={g.module} label={g.label} count={ids.length} selected={ids.filter((id) => shown.has(id)).length}>
            {ids.map((pid, i) => {
              const item = c.items.find((x) => x.proposalId === pid)!;
              return <ProposalCard key={pid} index={i} item={item} proposal={byId.get(pid)} selected={shown.has(pid)} disabled={saving} today={r.reference.today} journal={journal} controller={controller} contract={c} additional={additional.includes(pid)} onOverlap={(answer) => answerOverlap(pid, answer)} />;
            })}
          </Group>
        );
      })}

      {/* PROJECT NEXUS: what saving the ticked changes would move, by each goal's and habit's own engine. A preview, said as one. */}
      {!sample && c.approvable.length > 0 && <ConnectedPreview proposals={r.proposals} selected={state.selected} today={r.reference.today} timeZone={r.reference.timeZone} />}

      {/* ONE ECHO: what stays exactly as it is (a correction's other entries, what an undo can't take back), when that matters. */}
      {u?.planned?.length && state.planReview?.unchanged?.length ? (
        <section className={styles.reviewUnchanged} aria-labelledby="echo-unchanged-title" data-testid="echo-review-unchanged">
          <h4 id="echo-unchanged-title" className={styles.groupTitle}>
            What remains unchanged
          </h4>
          <ul>
            {state.planReview.unchanged.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {(excluded.length > 0 || c.unresolved.length > 0) && (
        <section className={styles.excluded} aria-labelledby="echo-excluded-title" data-testid="echo-excluded">
          <h4 id="echo-excluded-title" className={styles.groupTitle}>
            Not included
          </h4>
          <p className={styles.excludedHint}>These stay out of this save. Nothing about them is changed.</p>
          <ul className="mt-2 space-y-2">
            {excluded.map((item) => (
              <ExcludedCard key={item.proposalId} item={item} today={r.reference.today} controller={controller} onAnswer={onAnswer} origin={u?.planned?.length ? state.planReview?.origin : undefined} />
            ))}
          </ul>
          {c.unresolved.length > 0 && (
            <div className={cn(styles.unresolved)} data-testid="echo-unresolved">
              <p className="text-[0.8rem] font-semibold text-paper">Not understood</p>
              <ul className="mt-1 space-y-1 text-[0.8rem]">
                {c.unresolved.map((x, i) => (
                  <li key={i}>
                    <span className="text-paper">“{x.text}”</span> <span className="text-paper/60">{x.reasonText}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-[0.74rem] text-paper/55">Change the words, or record them on their own page.</p>
            </div>
          )}
        </section>
      )}

      {c.notices.length > 0 && (
        <div className={styles.notices} data-testid="echo-notices">
          {c.notices.map((n, i) => (
            <p key={i}>
              <Sparkles className="mr-1.5 inline h-3.5 w-3.5 align-[-2px] text-accent" aria-hidden />
              {n.label ? <strong className="font-semibold text-paper/85">{n.label}: </strong> : null}
              {n.text}
            </p>
          ))}
        </div>
      )}

      {nothing && (
        <div className={styles.primaryRow}>
          <Button size="lg" onClick={onEditWords} className={styles.primaryWide}>
            <EditWordsText />
          </Button>
        </div>
      )}
    </Stage>
  );
}

function Group({ module, label, count, selected, children }: { module: ModuleId; label: string; count: number; selected: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  const Icon = MODULE_ICON[module] ?? Circle;
  const id = `echo-group-${module}`;
  return (
    <section className={styles.group} aria-labelledby={`${id}-title`}>
      <button type="button" className={styles.groupHead} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <span className={styles.groupIcon} aria-hidden>
          <Icon className="h-4 w-4" />
        </span>
        <span id={`${id}-title`} className={styles.groupTitle}>
          {label}
        </span>
        <span className={styles.groupCount}>
          {selected === count ? `${count} change${count === 1 ? "" : "s"}` : `${selected} of ${count} selected`}
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-paper/50 transition-transform duration-200", open && "rotate-180")} aria-hidden />
      </button>
      <ul id={id} hidden={!open} className={styles.cards}>
        {children}
      </ul>
    </section>
  );
}

/* ── one change ───────────────────────────────────────────────── */

function ProposalCard({
  index,
  item,
  proposal,
  selected,
  disabled,
  today,
  journal,
  controller,
  contract,
  additional,
  onOverlap,
}: {
  index: number;
  item: ConfirmationItem;
  proposal: ActionProposal | undefined;
  selected: boolean;
  disabled: boolean;
  today: string;
  journal: readonly JournalEntry[];
  controller: EchoController;
  contract: ConfirmationContract;
  /** ONE ECHO: the student said this study is in addition to the Focus session on the same day and subject. */
  additional: boolean;
  onOverlap: (answer: "additional" | "same") => void;
}) {
  const card = changeCard(item, today);
  const Icon = MODULE_ICON[item.module] ?? Circle;
  const id = `echo-p-${item.proposalId}`;
  const overlap = proposal ? focusOverlap(proposal, journal) : 0;
  const params = proposal?.params;
  const studyMinutes = params?.action === "journal.day.apply" ? (params.studyMinutes?.minutes ?? 0) : 0;
  const overlapAnswer = !selected ? "same" : additional ? "additional" : null;
  const diary = params?.action === "diary.entry.create" ? params : null;
  const needs = item.dependsOn.map((d) => contract.items.find((x) => x.proposalId === d)).filter((x): x is ConfirmationItem => Boolean(x));
  const dependents = contract.items.filter((x) => x.dependsOn.includes(item.proposalId));
  const when = card.when ? (card.when === "Today" || card.when === "Yesterday" ? card.when.toLowerCase() : `on ${card.when}`) : "on this day";
  return (
    <motion.li {...cardEnter(index)} className={styles.card} data-kind={card.kind} data-selected={selected ? "true" : "false"} data-testid="echo-proposal" data-state={item.state} data-module={item.module}>
      <div className={styles.cardHead}>
        <span className={styles.cardIcon} aria-hidden>
          <Icon className="h-4 w-4" />
        </span>
        <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
          <span className={styles.cardTitleRow}>
            <span className={styles.cardTitle} data-testid="echo-proposal-title">
              {card.title}
            </span>
            <span className={styles.badge} data-kind={card.kind}>
              {card.badge}
            </span>
          </span>
          <span className={styles.cardRecord} data-testid="echo-proposal-record">
            {[card.record, card.when].filter(Boolean).join(" · ") || item.moduleLabel}
          </span>
        </label>
        <input type="checkbox" id={id} className={styles.check} checked={selected} disabled={disabled} onChange={() => controller.toggle(item.proposalId)} aria-describedby={`${id}-values`} data-testid="echo-proposal-check" />
      </div>

      <div id={`${id}-values`} className={styles.cardBody}>
        {card.values.length > 0 && (
          <dl className={styles.values}>
            {card.values.map((v) => (
              <div key={v.label} className={styles.value} data-emphasis={v.emphasis ? "true" : "false"}>
                <dt>{v.label}</dt>
                <dd className="tabular" data-testid={v.emphasis ? "echo-proposal-after" : undefined}>
                  {v.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {item.fields.length > 0 && (
          <dl className={styles.fields}>
            {item.fields.map((f) => (
              <div key={`${f.fieldId}:${f.label}`} className="contents">
                <dt>{f.label}</dt>
                <dd>
                  {/^\d{4}-\d{2}-\d{2}$/.test(f.value) ? `${weekday(f.value)} ${formatDate(f.value)}` : f.value}
                  {f.origin === "default" && <span className={styles.origin}> · the form&apos;s default</span>}
                  {f.origin === "derived" && <span className={styles.origin}> · worked out by the app</span>}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {diary && (
          <div className="mt-3">
            <p className="text-[0.76rem] font-semibold text-paper/70">These exact words go into your diary{diary.title ? `, titled “${diary.title}”` : ""}:</p>
            <p className={styles.quote} data-testid="echo-diary-text">
              {diary.content}
            </p>
          </div>
        )}

        {item.warnings.length > 0 && (
          <ul className={styles.warnings}>
            {item.warnings.map((w) => (
              <li key={w.code}>
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
                <span>{w.text}</span>
              </li>
            ))}
          </ul>
        )}

        {/* ONE ECHO: study Focus may already have counted is a question, never a guess: kept as additional, or left out. */}
        {overlap > 0 && (
          <div className={styles.overlap} role="group" aria-labelledby={`${id}-overlap`} data-testid="echo-focus-overlap" data-answer={overlapAnswer ?? ""}>
            <Timer className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
            <div className="min-w-0">
              <p id={`${id}-overlap`} className="font-semibold text-paper">
                Was this {studyMinutes > 0 ? `${sessionLength(studyMinutes)} session` : "study"} additional to your Focus session {when}, or the same session?
              </p>
              <p className="mt-0.5">
                Focus already recorded {overlap} min of this subject {when}.{" "}
                {overlapAnswer === "additional" ? "Kept: it is saved as more study." : overlapAnswer === "same" ? "Left out: Focus's time stays as it is, counted once." : "Echo saves it only once you say."}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" className="h-11" variant={overlapAnswer === "additional" ? "primary" : "outline"} aria-pressed={overlapAnswer === "additional"} disabled={disabled} onClick={() => onOverlap("additional")} data-testid="echo-overlap-additional">
                  Additional study
                </Button>
                <Button size="sm" className="h-11" variant={overlapAnswer === "same" ? "primary" : "outline"} aria-pressed={overlapAnswer === "same"} disabled={disabled} onClick={() => onOverlap("same")} data-testid="echo-overlap-same">
                  Already recorded
                </Button>
              </div>
            </div>
          </div>
        )}

        {(needs.length > 0 || dependents.length > 0) && (
          <ul className={styles.links}>
            {needs.map((n) => (
              <li key={n.proposalId}>
                <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                Builds on “{n.field.label}”, so it&apos;s saved with it.
              </li>
            ))}
            {dependents.map((d) => (
              <li key={d.proposalId}>
                <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                “{d.field.label}” builds on this: leaving this out leaves it out too.
              </li>
            ))}
          </ul>
        )}

        {(item.said || item.downstream.length > 0) && (
          <Disclosure summary={<span className={styles.moreSummary}>Details</span>} className={styles.more}>
            {item.said && <p className={styles.said}>From your words: “{item.said}”</p>}
            {item.downstream.length > 0 && (
              <ul className="mt-1.5 space-y-0.5 text-[0.76rem] text-paper/60">
                {item.downstream.map((d) => (
                  <li key={d.code} className="flex items-start gap-1.5">
                    <Sparkles className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                    {d.text}
                  </li>
                ))}
              </ul>
            )}
          </Disclosure>
        )}
      </div>
    </motion.li>
  );
}

/** A change that stays out of this save, with what would bring it in. */
function ExcludedCard({ item, today, controller, onAnswer, origin }: { item: ConfirmationItem; today: string; controller: EchoController; onAnswer: (changeKey: string) => void; origin?: PlanReview["origin"] }) {
  const card = changeCard(item, today);
  const Icon = MODULE_ICON[item.module] ?? Circle;
  const permission = item.reasons.find((r) => r.code === "health_permission_required" || r.code === "diary_permission_required");
  const kind: keyof EchoPermissions | null = permission ? (permission.code === "health_permission_required" ? "health" : "diary") : null;
  return (
    <li className={styles.excludedCard} data-kind={card.kind} data-testid="echo-proposal" data-state={item.state} data-module={item.module}>
      <span className={styles.cardIcon} data-quiet="" aria-hidden>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="min-w-0 text-[0.86rem] font-semibold text-paper" data-testid="echo-proposal-title">
            {card.title}
            {card.record ? ` · ${card.record}` : ""}
          </p>
          <span className={styles.badge} data-kind={card.kind}>
            {card.badge}
          </span>
        </div>
        {card.values.length > 0 && <p className="mt-0.5 text-[0.8rem] text-paper/65">{card.values.map((v) => `${v.label}: ${v.value}`).join(" · ")}</p>}
        {item.state !== "valid" && item.reasons.length > 0 && (
          <ul className="mt-1 space-y-0.5 text-[0.8rem] text-paper/75">
            {item.reasons.map((r) => (
              <li key={r.code}>{(r.code === "changed_since_plan" && origin && CHANGED_SINCE[origin]) || r.text}</li>
            ))}
          </ul>
        )}
        {card.when && <p className="mt-0.5 text-[0.74rem] text-paper/50">{card.when}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {kind && (
            <Button size="sm" variant="outline" onClick={() => void controller.setPermission(kind, true)} data-testid={`echo-allow-${kind}`}>
              {kind === "health" ? "Allow health readings" : "Allow the diary"}
            </Button>
          )}
          {card.kind === "unresolved" && (
            <Button size="sm" variant="outline" onClick={() => onAnswer(item.changeKey)} data-testid="echo-answer">
              Answer
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

/* ── the one yes ─────────────────────────────────────────────── */

function ConfirmFooter({ state, controller, contract: c, demo, unanswered = 0 }: { state: EchoViewState; controller: EchoController; contract: ConfirmationContract; demo: boolean; unanswered?: number }) {
  // A signed-in account's controls: Echo, or only its saving, paused just now.
  const { paused: echoPaused, savePaused, gate } = useEchoInternals();
  const paused = echoPaused || savePaused;
  const ids = withPrerequisites(state.selected, c);
  const n = ids.length;
  const expired = useExpired(c.expiresAt);
  const saving = state.save?.phase === "saving";
  const u = state.voice.utterance;
  const repeat = Boolean(u?.repeatOf && !u.repeatConfirmed);
  const sensitive = ids.filter((id) => c.items.find((i) => i.proposalId === id)?.sensitive).length;
  // Your day (Project ONE) can hold the one yes back, saying why: a change for another day than the one open.
  // ONE ECHO: and so does a question about Focus not answered yet.
  const disabled = !n || saving || expired || repeat || unanswered > 0 || paused || Boolean(gate) || state.voice.state !== "proposed";
  // ONE ECHO: Cancel, beside Confirm: nothing saved, the words gone, back to the start.
  const cancel = () => controller.cancelReview();
  const failed = state.save?.phase === "failed" ? state.save : null;
  const out = excludedCount(c, n);
  return (
    <div className={styles.confirm} data-testid="echo-confirm">
      <div className={styles.confirmFacts}>
        <p className={styles.confirmCount} data-testid="echo-selected-count">
          {n} of {c.approvable.length} selected{sensitive ? ` · ${sensitive} private` : ""}
        </p>
        <p className={styles.confirmMeta} data-testid="echo-expiry">
          {expired ? (
            <span className="font-semibold text-warning">Your review needs refreshing before it can be saved.</span>
          ) : (
            <>
              {out > 0 ? `${out} not included · ` : ""}
              {c.expiresAt ? `Good until ${clock(c.expiresAt)}` : ""}
              {demo ? <span className="max-sm:hidden"> · Only this tab&apos;s sample records change</span> : null}
            </>
          )}
        </p>
      </div>
      {c.approvable.length > 1 && !expired && (
        <Button variant="subtle" size="sm" onClick={() => controller.setAll(n < c.approvable.length)} disabled={saving} className={styles.confirmToggle}>
          {n < c.approvable.length ? "Select all" : "Select none"}
        </Button>
      )}
      <Button variant="outline" size="lg" onClick={cancel} disabled={saving} className={styles.confirmCancel} data-testid="echo-review-cancel">
        Cancel
      </Button>
      {expired ? (
        <Button size="lg" onClick={() => void controller.interpret()} data-testid="echo-prepare-again" className={styles.confirmPrimary}>
          <RotateCcw className="h-4 w-4" aria-hidden /> Refresh review
        </Button>
      ) : (
        <Button
          size="lg"
          disabled={disabled}
          busy={saving}
          // From a press only: a pointer gives a click count, the keyboard gives 0. Nothing said can reach here.
          onClick={(e) => void controller.save(e.detail === 0 ? "keyboard" : "pointer")}
          data-testid="echo-save"
          className={cn(styles.saveButton, styles.confirmPrimary)}
        >
          {!saving && <Check className="h-4 w-4" aria-hidden />}
          {saving ? "Saving…" : n ? `Confirm and save ${n} change${n === 1 ? "" : "s"}` : "Select a change to save"}
        </Button>
      )}
      {repeat && !expired && <p className={styles.confirmWarn}>Say whether it&apos;s a separate change (above) before saving.</p>}
      {unanswered > 0 && !repeat && !expired && (
        <p className={styles.confirmWarn} data-testid="echo-overlap-unanswered">
          Say whether the study is additional to your Focus session (above) before saving.
        </p>
      )}
      {gate && !saving && !expired && (
        <p className={styles.confirmWarn} data-testid="echo-save-gated">
          {gate.reason}
        </p>
      )}
      {paused && !saving && (
        <p className={styles.confirmWarn} data-testid="echo-save-paused">
          Saving with Echo is paused for your account just now. Nothing has been saved.
        </p>
      )}
      {failed && (
        <p className={styles.confirmError} role="alert" data-testid="echo-save-refused">
          Nothing was saved. {failed.refusal?.length ? failed.refusal.map(refusalText).join(" ") : (failed.message ?? "")}
        </p>
      )}
    </div>
  );
}

/* ── personal words, offered after a record was picked ───────── */

export function AliasOffer({ state, controller, demo }: { state: EchoViewState; controller: EchoController; demo: boolean }) {
  const a = state.alias;
  if (!a) return null;
  return (
    <Panel tone="accent" className={styles.alias} data-testid="echo-alias" data-phase={a.phase}>
      {a.phase === "saved" ? (
        <p className="text-[0.84rem] text-paper">
          Echo will read “{a.phrase}” as {a.label} for this account. You can remove it in Echo&apos;s settings.
        </p>
      ) : a.phase === "failed" ? (
        <p className="text-[0.84rem] text-paper">{a.message ?? "The personal word wasn't saved."}</p>
      ) : (
        <>
          <p className="text-[0.86rem] font-semibold text-paper">
            {a.phase === "confirm" || a.phase === "saving" ? `Save “${a.phrase}” as a personal word for ${a.label}?` : `You picked ${a.label} for “${a.phrase}”.`}
          </p>
          <p className="mt-0.5 text-[0.78rem] text-paper/65">
            {a.phase === "confirm" || a.phase === "saving"
              ? `Only this account uses it, and only to recognise the name. You can remove it at any time.${demo ? " In the demo it lasts as long as this tab." : ""}`
              : "Echo can remember the name, so next time it knows what you mean."}
          </p>
        </>
      )}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {a.phase === "offer" && (
          <Button size="sm" onClick={() => void controller.rememberAlias()} data-testid="echo-alias-remember">
            Remember this name
          </Button>
        )}
        {(a.phase === "confirm" || a.phase === "saving") && (
          <Button size="sm" onClick={() => void controller.confirmAlias()} busy={a.phase === "saving"} data-testid="echo-alias-confirm">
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
    </Panel>
  );
}
