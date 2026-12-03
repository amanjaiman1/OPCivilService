"use client";

import { useCallback, useRef, useState } from "react";
import { useChronicle } from "@/lib/store";
import { batchAccountWrites, didAccountSnapshotWriteFail, getActiveAccountId } from "@/lib/account/scope";
import type { AccountMode } from "@/lib/account/session";
import type { Goal } from "@/lib/types";
import { decideGoalSave, editChanges, rebaseGoal, startingReading, verifySaved, type GoalSaveStatus } from "@/lib/ascend";
import { toISODate, uid } from "@/lib/utils";
import type { GoalDraftState } from "./use-goal-draft";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — Finish: the one way a goal is saved
   Finish (in the Goal Studio, and in the goal dialog Daily Capture
   opens) calls `finish`. Each press:

     1. checks the draft (the INTENT form shows what to fix, and asks
        for a yes before an existing goal's measure or period changes)
     2. writes nothing to an account other than the one it opened in,
        and doesn't bring back a goal deleted elsewhere
     3. writes an edit on top of the goal as it is stored now, so
        changes made elsewhere meanwhile are kept (lib/ascend.ts
        rebaseGoal); a new goal keeps the id it was given when the
        Studio opened, so pressing again can only update that goal
     4. saves through the store's own actions, upsertGoal and, for a
        starting figure, logGoalProgress, in one write to this
        browser's storage (batchAccountWrites): both or neither
     5. reads the goal back and confirms it was accepted as intended,
        starting reading included
     6. reports where the save is: Saved on this device (or in the
        demo), or Couldn't save when the browser refused the write, in
        which case nothing is marked saved and everything typed stays,
        so Try again writes it again. A retry can't add a second
        reading: the store keeps one per day.

   Presses while a save is under way are ignored. The sync takes the
   goal to the cloud on its own; "Synced" is only ever said once a sync
   has finished after the save (lib/ascend.ts goalSaveLabel).
   ════════════════════════════════════════════════════════════════ */

export type FinishOutcome =
  | { kind: "saved"; goal: Goal; durability: "device" | "demo"; at: string; isNew: boolean }
  | { kind: "nothing-new"; goal: Goal }
  | { kind: "invalid" }
  | { kind: "busy" }
  | { kind: "deleted-elsewhere" }
  | { kind: "account-changed" }
  | { kind: "failed"; reason: "storage" | "error" };

export function useGoalSaver({ initial, isNew, mode }: { initial: Goal; isNew: boolean; mode: AccountMode }) {
  const upsertGoal = useChronicle((s) => s.upsertGoal);
  const logGoalProgress = useChronicle((s) => s.logGoalProgress);
  // The account this sitting writes to, fixed when it opened.
  const owner = useRef<string | null>(getActiveAccountId());
  const busy = useRef(false);
  // Saved and on its way out: another press does nothing.
  const done = useRef(false);
  const [status, setStatus] = useState<GoalSaveStatus>({ phase: "idle" });
  const [saving, setSaving] = useState(false);

  /** Writes `intended` (and a starting reading), confirms it, and says where it is. */
  const write = useCallback(
    (intended: Goal, reading: number | null, wasNew: boolean): FinishOutcome => {
      const today = toISODate(new Date());
      setStatus({ phase: "saving" });
      try {
        batchAccountWrites(() => {
          upsertGoal(intended);
          if (reading != null) logGoalProgress(intended.id, reading);
        });
        const back = useChronicle.getState().goals.find((g) => g.id === intended.id);
        if (!verifySaved(back, intended, reading, today)) {
          setStatus({ phase: "failed", reason: "error" });
          return { kind: "failed", reason: "error" };
        }
        if (mode !== "demo" && didAccountSnapshotWriteFail()) {
          // Only in memory: not marked saved, so the next press writes it again.
          setStatus({ phase: "failed", reason: "storage" });
          return { kind: "failed", reason: "storage" };
        }
        const at = new Date().toISOString();
        const durability = mode === "demo" ? "demo" : "device";
        done.current = true;
        setStatus({ phase: "saved", at, durability });
        return { kind: "saved", goal: back as Goal, durability, at, isNew: wasNew };
      } catch {
        setStatus({ phase: "failed", reason: "error" });
        return { kind: "failed", reason: "error" };
      }
    },
    [upsertGoal, logGoalProgress, mode],
  );

  const finish = useCallback(
    (draft: GoalDraftState): FinishOutcome => {
      if (busy.current || done.current) return { kind: "busy" };
      busy.current = true;
      setSaving(true);
      try {
        if (!draft.check()) return { kind: "invalid" };
        const stored = useChronicle.getState().goals.find((g) => g.id === draft.goal.id);
        const decision = decideGoalSave({
          isNew,
          valid: draft.valid,
          measureNeedsYes: draft.measuring && !draft.confirmChange,
          periodNeedsYes: Boolean(draft.periodChange) && !draft.confirmPeriod,
          sameAccount: getActiveAccountId() === owner.current,
          existsInStore: Boolean(stored),
          changed: editChanges(initial, draft.goal),
        });
        if (decision === "invalid" || decision === "confirm-measure" || decision === "confirm-period") return { kind: "invalid" };
        if (decision === "account-changed") {
          setStatus({ phase: "failed", reason: "account" });
          return { kind: "account-changed" };
        }
        if (decision === "deleted-elsewhere") {
          setStatus({ phase: "failed", reason: "deleted" });
          return { kind: "deleted-elsewhere" };
        }
        if (decision === "nothing-new") {
          setStatus({ phase: "idle" });
          return { kind: "nothing-new", goal: stored as Goal };
        }
        const intended = isNew ? draft.goal : rebaseGoal(draft.goal, initial, stored);
        return write(intended, startingReading(draft.goal, initial), isNew);
      } finally {
        busy.current = false;
        setSaving(false);
      }
    },
    [initial, isNew, write],
  );

  /** Deleted elsewhere while being edited: these settings kept as a new goal, under a new id. */
  const keepAsNew = useCallback(
    (draft: GoalDraftState): FinishOutcome => {
      if (busy.current || done.current) return { kind: "busy" };
      if (getActiveAccountId() !== owner.current) {
        setStatus({ phase: "failed", reason: "account" });
        return { kind: "account-changed" };
      }
      busy.current = true;
      try {
        // Its history, notes and links come with it; its figure is the one it had.
        const fresh: Goal = { ...draft.goal, id: uid("g") };
        return write(fresh, null, true);
      } finally {
        busy.current = false;
      }
    },
    [write],
  );

  return { status, setStatus, saving, finish, keepAsNew, owner };
}
