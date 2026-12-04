"use client";

import { useEffect, useState, type ReactNode } from "react";
import { GenesisWorld } from "./genesis-world";
import { GenesisToday } from "./genesis-today";
import { GenesisGrowth } from "./genesis-growth";
import { GenesisExplore } from "./genesis-explore";
import { useHomeModel } from "./use-home-model";
import type { NextStep } from "@/lib/genesis/next-step";
import styles from "./genesis.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — Home
   Arrive. Understand. Act. Grow.

   Three zones on one page, in reading order on every screen:
   01 Your World   the greeting, the ambition, the exam, one next step,
                   and the Living Horizon;
   02 Your Today   today's recorded study, revision, plan, goals, habits
                   and health, only where they mean something;
   03 Your Growth  the last fourteen days, Moments of Progress, and every
                   analysis the old Home had, one press away.

   A new account sees a beginning (one step, and the rest of DoOrDie to
   explore) and the full Home grows in as records do. Home owns nothing:
   it reads the other modules through their own engines, and the only
   things it changes are a habit check-in (My Habits' own row), a coach
   suggestion dismissed (the coach's own decision) and a step put off on
   this device. See docs/genesis/.
   ════════════════════════════════════════════════════════════════ */

/** The landscape rises in once per visit to the app, never on every return to Home. */
let arrivedThisVisit = false;

function useArrival(): boolean {
  const [arrive] = useState(() => {
    if (arrivedThisVisit) return false;
    arrivedThisVisit = true;
    try {
      if (sessionStorage.getItem("doordie:genesis:arrived") === "1") return false;
      sessionStorage.setItem("doordie:genesis:arrived", "1");
    } catch {
      /* storage off: rise in once per page load */
    }
    return true;
  });
  return arrive;
}

export function GenesisHome({ whatsNew }: { whatsNew?: ReactNode }) {
  const model = useHomeModel();
  const arrive = useArrival();
  const beginning = model.stage === "beginning";
  const onPutOff = (step: NextStep) => model.putOff(step.id, step.fingerprint, model.today);

  // The first time Home runs on this device, what the records already hold is acknowledged
  // quietly; from then on, each new Moment of Progress lights once (genesis-growth.tsx).
  const { memory, acknowledge, moments } = model;
  useEffect(() => {
    if (!memory.started) acknowledge(moments.map((m) => m.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memory.started]);

  return (
    <div className={styles.home} data-stage={model.stage} data-phase={model.phase} data-genesis="">
      <GenesisWorld model={model} arrive={arrive} onPutOff={onPutOff} />
      <GenesisToday model={model} compact={beginning} />
      {/* Release updates remain secondary to today's preparation and render nothing when unavailable. */}
      {whatsNew}
      {beginning ? <GenesisExplore model={model} /> : <GenesisGrowth model={model} arrive={arrive} />}
    </div>
  );
}
