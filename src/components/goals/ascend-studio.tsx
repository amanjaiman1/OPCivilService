"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, RotateCcw, TriangleAlert } from "lucide-react";
import type { Goal } from "@/lib/types";
import type { GoalData } from "@/lib/goals";
import { goalSaveLabel } from "@/lib/ascend";
import { useAccount } from "@/components/account/account-session";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { hasOpenOverlay } from "@/components/ui/modal";
import { GoalReview, GoalStudioFields } from "./goal-studio-fields";
import { useGoalDraft } from "./use-goal-draft";
import { useGoalSaver, type FinishOutcome } from "./use-goal-saver";
import styles from "./ascend.module.css";
import { useUnsavedWork } from "@/lib/work-in-progress";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — the Goal Studio
   A page of its own for deciding a goal, in place of the old dialog:
   one question, what DoOrDie understood, how it will be tracked, a
   short review, and Finish, which stays in reach at the bottom of the
   screen above the dock.

     Finish & create goal   a new goal
     Finish editing         an existing one, under the same id

   Finish saves through use-goal-saver.ts (checked, written once, read
   back) and returns to where the Studio was opened from, with the goal
   in view and marked. It never says Synced before a sync has.

   Leaving with something unsaved asks first, however it's left: Back,
   Cancel, Escape, the browser's back button (ascend-app.tsx), a link
   elsewhere in the app, or closing the tab. An account switched while
   the Studio is open is never written to.
   ════════════════════════════════════════════════════════════════ */

export type StudioResult = { kind: "saved"; outcome: Extract<FinishOutcome, { kind: "saved" }> } | { kind: "unchanged"; goal: Goal } | { kind: "left" };

export function AscendStudio({
  initial,
  isNew,
  intent,
  data,
  backLabel,
  focusDeadline,
  onDone,
  dirtyRef,
}: {
  initial: Goal;
  isNew: boolean;
  intent?: string;
  data: GoalData;
  /** Where Back goes: "Back to goals", "Back to the goal", "Back to My Habits". */
  backLabel: string;
  /** Opened to adjust the date (Needs attention): More options open, the date field focused. */
  focusDeadline?: boolean;
  onDone: (r: StudioResult) => void;
  /** Read by the page's back-button guard. */
  dirtyRef: React.MutableRefObject<boolean>;
}) {
  const { mode, accountId } = useAccount();
  const router = useRouter();
  const draft = useGoalDraft({ open: true, initial, isNew, intent, data });
  const saver = useGoalSaver({ initial, isNew, mode });
  const confirm = useConfirm();
  const label = goalSaveLabel(saver.status, { mode });
  const [accountGone, setAccountGone] = useState(false);
  const opened = useRef(accountId);
  const leaving = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  dirtyRef.current = draft.dirty && !leaving.current;
  // Unsaved changes: nothing that waits for a calm moment (a release's announcement) interrupts them.
  useUnsavedWork("ascend-studio", draft.dirty, "The goal you're setting up");

  // The account changed under the Studio: nothing more is saved here.
  useEffect(() => {
    if (opened.current !== accountId) setAccountGone(true);
  }, [accountId]);

  // Adjusting the date: straight to it.
  useEffect(() => {
    if (!focusDeadline) return;
    draft.setMoreOpen(true);
    const id = window.setTimeout(() => {
      const el = document.getElementById(`${draft.formId}-deadline`);
      el?.scrollIntoView({ block: "center" });
      el?.focus({ preventScroll: true });
    }, 120);
    return () => window.clearTimeout(id);
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Leaving without Finish: asks first when there is something to lose. */
  const leave = useCallback(async () => {
    if (draft.dirty && !leaving.current) {
      const ok = await confirm({
        title: isNew ? "Leave without creating this goal?" : "Leave without saving your changes?",
        description: isNew ? "What you've set up here isn't saved." : "The goal stays exactly as it was.",
        confirmLabel: isNew ? "Discard goal" : "Discard changes",
        cancelLabel: "Keep editing",
        tone: "danger",
      });
      if (!ok) return;
    }
    leaving.current = true;
    dirtyRef.current = false;
    doneRef.current({ kind: "left" });
  }, [draft.dirty, confirm, isNew, dirtyRef]);

  function finish() {
    if (accountGone) return;
    const out = saver.finish(draft);
    if (out.kind === "saved") {
      leaving.current = true;
      dirtyRef.current = false;
      doneRef.current({ kind: "saved", outcome: out });
    } else if (out.kind === "nothing-new") {
      leaving.current = true;
      dirtyRef.current = false;
      doneRef.current({ kind: "unchanged", goal: out.goal });
    }
  }

  function keepAsNew() {
    const out = saver.keepAsNew(draft);
    if (out.kind === "saved") {
      leaving.current = true;
      dirtyRef.current = false;
      doneRef.current({ kind: "saved", outcome: out });
    }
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

  // A link to elsewhere in the app with something unsaved: asked first, then followed.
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
          title: isNew ? "Leave without creating this goal?" : "Leave without saving your changes?",
          description: isNew ? "What you've set up here isn't saved." : "The goal stays exactly as it was.",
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
  const problem =
    draft.touched && (!draft.hasSuggestion || !draft.valid || (draft.measuring && !draft.confirmChange) || (draft.periodChange && !draft.confirmPeriod))
      ? !draft.hasSuggestion
        ? "Say what you want to achieve, or pick a suggestion."
        : !draft.valid
          ? "Fix the highlighted fields to finish."
          : draft.measuring && !draft.confirmChange
            ? "Confirm the change to how it's measured."
            : "Confirm the change to the time period."
      : null;

  return (
    <section
      className={styles.studio}
      aria-label={isNew ? "New goal" : undefined}
      aria-labelledby={isNew ? undefined : "ascend-studio-title"}
      data-testid="goal-studio"
      data-mode={isNew ? "new" : "edit"}
    >
      <div className={styles.studioTop}>
        <button type="button" className={styles.backButton} onClick={() => void leave()} data-testid="goal-studio-back">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {backLabel}
        </button>
        <p className={styles.studioCrumb}>{isNew ? "New goal" : "Editing a goal"}</p>
      </div>

      {!isNew && (
        <div className={styles.studioIntro}>
          <h1 id="ascend-studio-title" className={styles.studioTitle}>
            Edit goal
          </h1>
          <p className={styles.studioLede}>Changes keep the goal&apos;s history, steps, notes and links.</p>
        </div>
      )}

      {accountGone && (
        <p className={styles.studioAlert} role="alert" data-testid="goal-studio-account">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden /> Another account is open now, so nothing here will be saved to it.
        </p>
      )}

      {deleted && (
        <div className={styles.studioAlert} role="alert" data-testid="goal-deleted-elsewhere">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
          <p className="min-w-0 flex-1">This goal was deleted in another tab or on another device, so these changes weren&apos;t written back. You can keep them as a new goal.</p>
          <Button size="sm" variant="outline" onClick={keepAsNew}>
            Keep it as a new goal
          </Button>
        </div>
      )}

      <form
        id={draft.formId}
        noValidate
        className={styles.studioSheet}
        onSubmit={(e) => {
          e.preventDefault();
          finish();
        }}
      >
        <GoalStudioFields draft={draft} variant="studio" />
        <GoalReview draft={draft} />
      </form>

      <div className={styles.finishBar} data-testid="goal-finish-bar">
        <div className={styles.finishState} aria-live="polite">
          {problem ? (
            <span className={styles.finishProblem} role="alert">
              {problem}
            </span>
          ) : failed && !deleted ? (
            <span className={styles.finishProblem} role="alert" data-testid="goal-save-failed">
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
        <Button onClick={finish} busy={saver.saving} disabled={accountGone || deleted} className={styles.finishButton} data-testid="goal-finish">
          {failed && label.retry ? <RotateCcw className="h-4 w-4" aria-hidden /> : null}
          {failed && label.retry ? "Try again" : isNew ? "Finish & create goal" : "Finish editing"}
        </Button>
      </div>
    </section>
  );
}
