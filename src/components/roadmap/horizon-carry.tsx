"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Forward, Undo2 } from "lucide-react";
import type { RoadmapPlan } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import { batchAccountWrites, didAccountSnapshotWriteFail } from "@/lib/account/scope";
import { useAccount } from "@/components/account/account-session";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { STATUS_LABEL, formatDay, planName } from "@/lib/roadmap";
import { carryPlanFor, count, type CarryTarget } from "@/lib/horizon";
import { useHorizon } from "./horizon-bits";
import { useToday, useWeekStart } from "./shared";
import styles from "./horizon.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — taking unfinished work forward
   "Your plans can change as you do." You see what is still open, choose
   which of it to take, and where it goes: the period after this one,
   or, when that has gone by too, the one you're in now. Each chosen item
   is copied there; the original stays here, marked "Carried to …", so
   the record of what was planned when is never rewritten. Nothing moves
   until you press Carry, and Undo brings back whatever hasn't been
   worked on since (the store's undoCarryForward, item by item).
   ════════════════════════════════════════════════════════════════ */

export function CarrySheet({ plan, open, onClose }: { plan: RoadmapPlan; open: boolean; onClose: () => void }) {
  const plans = useChronicle((s) => s.plans);
  const today = useToday();
  const weekStart = useWeekStart();
  const { mode } = useAccount();
  const nav = useHorizon();
  const carry = useMemo(() => carryPlanFor(plans, plan, today, weekStart), [plans, plan, today, weekStart]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [targetKey, setTargetKey] = useState<CarryTarget["key"]>(carry.preferred);
  const [result, setResult] = useState<{ ids: string[]; to: RoadmapPlan; madeNew: boolean } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [undone, setUndone] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPicked(new Set(carryPlanFor(useChronicle.getState().plans, plan, today, weekStart).eligible.map((i) => i.id)));
    setTargetKey(carry.preferred);
    setResult(null);
    setProblem(null);
    setUndone(null);
    // As it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const target = carry.targets.find((t) => t.key === targetKey) ?? carry.targets[0];
  const noun = plan.level === "week" ? "week" : "month";
  const chosen = carry.eligible.filter((i) => picked.has(i.id));
  const staying = carry.eligible.filter((i) => !picked.has(i.id));

  function run() {
    if (!target || target.blocked || !chosen.length) return;
    setProblem(null);
    const store = useChronicle.getState();
    const before = store.plans;
    let to = target.plan;
    let moved = 0;
    batchAccountWrites(() => {
      if (!to && target.draft) {
        if (!store.savePlan(target.draft)) return;
        to = useChronicle.getState().plans.find((p) => p.id === target.draft!.id);
      }
      if (!to) return;
      moved = useChronicle.getState().carryForward(plan.id, chosen.map((i) => i.id), to.id);
    });
    if (!to || !moved) {
      // A plan made for the work, with none of it in, isn't left behind.
      if (useChronicle.getState().plans !== before) useChronicle.setState({ plans: before });
      setProblem("Nothing was carried. The work may have changed meanwhile; look again and try once more.");
      return;
    }
    if (mode !== "demo" && didAccountSnapshotWriteFail()) {
      // Not kept by this browser: put everything back as it was.
      useChronicle.setState({ plans: before });
      setProblem("This browser didn't keep the change, so nothing was carried. Try again.");
      return;
    }
    setResult({ ids: chosen.map((i) => i.id), to, madeNew: !target.plan });
  }

  function undo() {
    if (!result) return;
    let back = 0;
    const stayed: string[] = [];
    batchAccountWrites(() => {
      for (const id of result.ids) {
        const r = useChronicle.getState().undoCarryForward(plan.id, id);
        if (r.ok) back++;
        else if (r.reason) stayed.push(r.reason);
      }
    });
    setUndone(
      back === result.ids.length
        ? `${count(back, "item is", "items are")} back here, open again.${result.madeNew ? ` “${planName(result.to)}” stays, now empty; delete it from its page if you don't need it.` : ""}`
        : `${count(back, "item", "items")} brought back. ${stayed[0] ?? "The rest have been worked on since, so they stay."}`,
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Carry work forward"
      description="Your plans can change as you do."
      className="sm:max-w-2xl"
      footer={
        result ? (
          <>
            {!undone && (
              <Button variant="ghost" onClick={undo} data-testid="horizon-carry-undo">
                <Undo2 className="h-4 w-4" aria-hidden /> Undo
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
            {!undone && (
              <Button
                onClick={() => {
                  onClose();
                  nav.go({ kind: "plan", planId: result.to.id });
                }}
              >
                Open {planName(result.to)}
              </Button>
            )}
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={run} disabled={!chosen.length || !target || Boolean(target.blocked)} data-testid="horizon-carry-run">
              <Forward className="h-4 w-4" aria-hidden /> Carry {chosen.length || ""} forward
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className={styles.carryDone} role="status" data-testid="horizon-carry-result">
          {undone ? (
            <p>{undone}</p>
          ) : (
            <>
              <p className={styles.carryDoneTitle}>
                {count(result.ids.length, "item is", "items are")} now in {planName(result.to)}.
              </p>
              <p className={styles.softNote}>
                The originals stay in {planName(plan)}, marked “Carried to {planName(result.to)}”, so your record of this {noun} isn&apos;t rewritten. Undo works while the copies haven&apos;t been worked on.
              </p>
            </>
          )}
        </div>
      ) : carry.eligible.length === 0 ? (
        <p className={styles.softNote}>Everything here is done or already carried forward. Milestones stay with their own plan.</p>
      ) : (
        <div className={styles.carry}>
          <p className={styles.carryLede}>
            Choose what you would like to take into {target?.key === "current" ? "this" : "your next"} {noun}.
          </p>

          {carry.targets.length > 1 && (
            <fieldset className={styles.carryTargets}>
              <legend className={styles.groupLabel}>Where it goes</legend>
              {carry.targets.map((t) => (
                <label key={t.key} className={styles.carryTarget} data-on={t.key === targetKey ? "true" : undefined} data-blocked={t.blocked ? "true" : undefined}>
                  <input type="radio" name="carry-target" checked={t.key === targetKey} onChange={() => setTargetKey(t.key)} disabled={Boolean(t.blocked)} />
                  <span>
                    <span className={styles.carryTargetName}>
                      {t.label} · {t.period}
                    </span>
                    <span className={styles.checkHint}>{t.blocked ?? (t.plan ? `Into “${planName(t.plan)}”.` : `A blank plan is made for it${t.parent ? `, inside “${planName(t.parent)}”` : ""}.`)}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}

          <div className={styles.carryMap} aria-hidden>
            <span className={styles.carryEnd}>
              <span className={styles.carryEndLabel}>From</span>
              <span className={styles.carryEndName}>{planName(plan)}</span>
              <span className={styles.carryEndNote}>
                {staying.length ? `${count(staying.length, "item stays", "items stay")} open here` : "Nothing else stays open"}
              </span>
            </span>
            <ArrowRight className={styles.carryArrow} />
            <span className={styles.carryEnd} data-to="true">
              <span className={styles.carryEndLabel}>To</span>
              <span className={styles.carryEndName}>{target ? (target.plan ? planName(target.plan) : target.period) : "—"}</span>
              <span className={styles.carryEndNote}>{count(chosen.length, "fresh copy", "fresh copies")}</span>
            </span>
          </div>
          {target && carry.targets.length === 1 && (
            <p className={styles.softNote}>
              {target.blocked ??
                (target.plan
                  ? `Into “${planName(target.plan)}” (${target.period}).`
                  : `${target.period} isn't planned yet, so a blank ${noun}ly plan will be made for it${target.parent ? ` inside “${planName(target.parent)}”` : ""}.`)}
            </p>
          )}

          <fieldset className={styles.carryList}>
            <legend className={styles.groupLabel}>Still open in {planName(plan)}</legend>
            <ul>
              {carry.eligible.map((it) => (
                <li key={it.id}>
                  <label className={styles.carryItem}>
                    <input
                      type="checkbox"
                      checked={picked.has(it.id)}
                      onChange={(e) =>
                        setPicked((s) => {
                          const n = new Set(s);
                          if (e.target.checked) n.add(it.id);
                          else n.delete(it.id);
                          return n;
                        })
                      }
                    />
                    <span className="min-w-0">
                      <span className={styles.carryItemTitle}>{it.title}</span>
                      <span className={styles.checkHint}>
                        {it.kind === "objective" ? "Objective" : "Activity"} · {STATUS_LABEL[it.status]}
                        {it.targetDate ? ` · was planned for ${formatDay(it.targetDate)}` : ""}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <p className={styles.softNote}>Each one you tick is copied into the next {noun}, keeping its type. Here, the original stays, marked as carried forward. Nothing is deleted.</p>
          {problem && (
            <p className={styles.fieldError} role="alert">
              {problem}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
