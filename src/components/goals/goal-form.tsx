"use client";

import type { Goal } from "@/lib/types";
import { emptyGoal as emptyGoalRecord, type GoalData } from "@/lib/goals";
import { goalUpdatesText } from "@/lib/intent/capabilities";
import { goalSaveLabel } from "@/lib/ascend";
import { useAccount } from "@/components/account/account-session";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { useChronicle } from "@/lib/store";
import { GoalReview, GoalStudioFields } from "./goal-studio-fields";
import { useGoalDraft } from "./use-goal-draft";
import { useGoalSaver } from "./use-goal-saver";

/* ════════════════════════════════════════════════════════════════
   THE GOAL DIALOG (Daily Capture, and anywhere a goal is made without
   leaving the page)
   The Goal Studio's form (Project INTENT's engine, ASCEND's layout) in
   a dialog, so a goal created from Daily Capture keeps the student
   where they were. Finish goes through the same save as the Studio
   (use-goal-saver.ts): checked, written once under one id, read back,
   and kept open with everything typed if the browser refuses it.

   The dialog is unmounted by its caller when it closes; nothing in it
   animates its layout (PR #100: a layout animation inside a dialog
   once kept it over the page after a save, taking every click).
   ════════════════════════════════════════════════════════════════ */

/** A new goal as the form starts it (lib/goals.ts, shared with Project Echo). */
export const emptyGoal = (): Goal => emptyGoalRecord();

export function GoalForm({
  open,
  initial,
  isNew,
  onClose,
  data,
  intent,
}: {
  open: boolean;
  initial: Goal;
  isNew: boolean;
  onClose: () => void;
  data: GoalData;
  /** Start a new goal from this sentence. */
  intent?: string;
}) {
  const { mode } = useAccount();
  const draft = useGoalDraft({ open, initial, isNew, intent, data });
  const saver = useGoalSaver({ initial, isNew, mode });
  const subjects = useChronicle((s) => s.subjects);
  const toast = useToast();
  const confirm = useConfirm();
  const label = goalSaveLabel(saver.status, { mode });
  const problem = label.tone === "problem";

  async function close() {
    if (draft.dirty && !(await confirm({ title: isNew ? "Discard this goal?" : "Discard your changes?", description: isNew ? "Nothing has been saved yet." : "The goal stays as it was.", confirmLabel: "Discard", cancelLabel: "Keep editing", tone: "danger" }))) return;
    onClose();
  }

  function finish() {
    const out = saver.finish(draft);
    if (out.kind === "saved") {
      if (isNew) toast({ title: `“${out.goal.title}” created`, description: goalUpdatesText(draft.cap, subjects.find((s) => s.id === out.goal.linkedSubjectId)?.name) });
      onClose();
    } else if (out.kind === "nothing-new") onClose();
  }

  return (
    <Modal
      open={open}
      onClose={() => void close()}
      title={isNew ? "Create a goal" : "Edit goal"}
      description={isNew ? "Say what you want to achieve. DoOrDie handles the tracking." : "Changes keep the goal's history, steps and links."}
      className="sm:max-w-xl"
      footer={
        <>
          {draft.touched && (!draft.hasSuggestion || !draft.valid || (draft.measuring && !draft.confirmChange) || (draft.periodChange && !draft.confirmPeriod)) ? (
            <p className="mr-auto text-xs text-danger" role="alert">
              {!draft.hasSuggestion
                ? "Say what you want to achieve, or pick a suggestion."
                : !draft.valid
                  ? "Fix the highlighted fields to save."
                  : draft.measuring && !draft.confirmChange
                    ? "Confirm the change to how it's measured."
                    : "Confirm the change to the time period."}
            </p>
          ) : problem ? (
            <p className="mr-auto text-xs text-danger" role="alert" data-testid="goal-dialog-save-failed">
              {label.text}
            </p>
          ) : null}
          <Button variant="ghost" onClick={() => void close()}>
            Cancel
          </Button>
          <Button onClick={finish} busy={saver.saving} data-testid="goal-finish">
            {isNew ? "Finish & create goal" : "Finish editing"}
          </Button>
        </>
      }
    >
      <form
        id={draft.formId}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          finish();
        }}
        className="space-y-5"
      >
        <GoalStudioFields draft={draft} variant="dialog" />
        <GoalReview draft={draft} />
      </form>
    </Modal>
  );
}
