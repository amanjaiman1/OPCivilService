"use client";

import { useCallback, useRef, useState } from "react";
import { useChronicle, type HabitInput } from "@/lib/store";
import { batchAccountWrites, didAccountSnapshotWriteFail, getActiveAccountId } from "@/lib/account/scope";
import type { AccountMode } from "@/lib/account/session";
import type { Habit } from "@/lib/types";
import type { SaveStatus } from "@/lib/save-state";
import { isPausedNow } from "@/lib/habit-engine";
import { planToInput } from "@/lib/intent/habit-adapter";
import { decideHabitSave, habitPatch, savedAsIntended } from "@/lib/rhythm";
import { toISODate } from "@/lib/utils";
import type { HabitDraft } from "./use-habit-draft";

/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — Finish: the one way a habit is saved
   Finish & build habit, or Finish editing, calls `finish`. Each press:

     1. checks the draft (the Studio takes the student to what needs
        fixing)
     2. writes nothing to an account other than the one the Studio
        opened in, and doesn't bring back a habit deleted elsewhere
     3. for an edit, writes only the fields this edit changed, on top
        of the habit as it is stored now (lib/rhythm.ts habitPatch), so
        a check-in, a correction or a change made in another tab
        meanwhile is kept, and an older habit's settings aren't
        rewritten in a newer form unless they were changed
     4. saves through the store's own actions (addHabit or updateHabit,
        and setHabitPaused) in one write to this browser's storage
        (batchAccountWrites): all or nothing
     5. reads the habit back and confirms it holds what was written
     6. says where the save is: Saved on this device (or in the demo),
        or Couldn't save when the browser refused the write, in which
        case nothing is marked saved and everything typed stays. Try
        again writes the same habit again: a habit already added in
        memory is updated, never added a second time.

   Presses while a save is under way, or after it has succeeded, do
   nothing. The sync takes the habit to the cloud by itself; "Synced"
   is only ever said once a sync has finished after the save.
   ════════════════════════════════════════════════════════════════ */

export type HabitFinish =
  | { kind: "saved"; habit: Habit; durability: "device" | "demo"; at: string; isNew: boolean }
  | { kind: "nothing-new"; habit: Habit }
  | { kind: "invalid" }
  | { kind: "busy" }
  | { kind: "deleted-elsewhere" }
  | { kind: "account-changed" }
  | { kind: "failed"; reason: "storage" | "error" };

export function useHabitSaver({ initial, mode }: { initial: Habit | null; mode: AccountMode }) {
  const addHabit = useChronicle((s) => s.addHabit);
  const updateHabit = useChronicle((s) => s.updateHabit);
  const setHabitPaused = useChronicle((s) => s.setHabitPaused);
  const owner = useRef<string | null>(getActiveAccountId());
  const busy = useRef(false);
  const done = useRef(false);
  // A new habit already added in memory by a press whose write the browser refused.
  const created = useRef<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [status, setStatus] = useState<SaveStatus>({ phase: "idle" });
  const [saving, setSaving] = useState(false);

  const confirmWrite = useCallback(
    (id: string, written: Partial<HabitInput>, paused: boolean | null, isNew: boolean): HabitFinish => {
      const back = useChronicle.getState().habits.find((h) => h.id === id);
      const today = toISODate(new Date());
      if (!savedAsIntended(back, written) || (paused !== null && back && isPausedNow(back, today) !== paused)) {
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
      return { kind: "saved", habit: back as Habit, durability, at, isNew };
    },
    [mode],
  );

  /** A new habit (or one kept after it was deleted elsewhere): added once, then only ever updated. */
  const writeNew = useCallback(
    (input: HabitInput, paused: boolean): HabitFinish => {
      setStatus({ phase: "saving" });
      try {
        let id = created.current;
        batchAccountWrites(() => {
          if (id && useChronicle.getState().habits.some((h) => h.id === id)) updateHabit(id, input);
          else {
            id = addHabit(input);
            created.current = id;
          }
          if (paused) setHabitPaused(id, true);
        });
        setCreatedId(created.current);
        return confirmWrite(id as string, input, paused ? true : null, true);
      } catch {
        setStatus({ phase: "failed", reason: "error" });
        return { kind: "failed", reason: "error" };
      }
    },
    [addHabit, updateHabit, setHabitPaused, confirmWrite],
  );

  const finish = useCallback(
    (draft: HabitDraft): HabitFinish => {
      if (busy.current || done.current) return { kind: "busy" };
      busy.current = true;
      setSaving(true);
      try {
        if (!draft.check()) return { kind: "invalid" };
        const input = planToInput(draft.plan);
        const stored = initial ? useChronicle.getState().habits.find((h) => h.id === initial.id) : undefined;
        const patch = initial ? habitPatch(planToInput(draft.initialPlan), input) : input;
        const pauseChanged = Boolean(initial) && draft.plan.paused !== draft.initialPlan.paused;
        const decision = decideHabitSave({
          isNew: !initial,
          valid: draft.valid,
          sameAccount: getActiveAccountId() === owner.current,
          existsInStore: Boolean(stored),
          changed: Object.keys(patch).length > 0 || pauseChanged,
        });
        if (decision === "invalid") return { kind: "invalid" };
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
          done.current = true;
          return { kind: "nothing-new", habit: stored as Habit };
        }
        if (!initial) return writeNew(input, draft.plan.paused);
        setStatus({ phase: "saving" });
        try {
          batchAccountWrites(() => {
            if (Object.keys(patch).length) updateHabit(initial.id, patch);
            if (pauseChanged) setHabitPaused(initial.id, draft.plan.paused);
          });
          return confirmWrite(initial.id, patch, pauseChanged ? draft.plan.paused : null, false);
        } catch {
          setStatus({ phase: "failed", reason: "error" });
          return { kind: "failed", reason: "error" };
        }
      } finally {
        busy.current = false;
        setSaving(false);
      }
    },
    [initial, writeNew, updateHabit, setHabitPaused, confirmWrite],
  );

  /** Deleted elsewhere while being edited: these settings kept as a new habit, under a new id. */
  const keepAsNew = useCallback(
    (draft: HabitDraft): HabitFinish => {
      if (busy.current || done.current) return { kind: "busy" };
      if (getActiveAccountId() !== owner.current) {
        setStatus({ phase: "failed", reason: "account" });
        return { kind: "account-changed" };
      }
      busy.current = true;
      try {
        return writeNew(planToInput(draft.plan), draft.plan.paused);
      } finally {
        busy.current = false;
      }
    },
    [writeNew],
  );

  return { status, saving, finish, keepAsNew, createdId, owner };
}
