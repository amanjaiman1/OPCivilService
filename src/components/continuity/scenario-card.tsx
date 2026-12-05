"use client";

import type { ScenarioResult } from "@/lib/continuity/types";
import { EvidenceList, ProvenanceTag } from "./primitives";
import styles from "./continuity.module.css";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — a simulation card (Phase 04's contract)
   What-if, as Phase 04 will show it: every assumption listed with what
   it is (an assumption, or the student's own estimate), the outcomes
   worked out from them, and the records behind them. Never a
   prediction of an exam result. Not shown anywhere in Phase 01: it's
   here so the shapes Phase 04 needs already belong to one language.
   ════════════════════════════════════════════════════════════════ */

export function ScenarioCard({ scenario, title }: { scenario: ScenarioResult; title: string }) {
  return (
    <article className={styles.scenario} data-testid="continuity-scenario" aria-label={title}>
      <h4 className={styles.recTitle}>{title}</h4>
      <ul className={styles.scenarioAssumptions} aria-label="Assumptions">
        {scenario.assumptions.map((a) => (
          <li key={a.text}>
            <ProvenanceTag provenance={a.provenance} /> {a.text}
          </li>
        ))}
      </ul>
      <ul className={styles.scenarioAssumptions} aria-label="Outcomes">
        {scenario.outcomes.map((o) => (
          <li key={o.label}>
            {o.label}
            {o.measure ? `: ${o.measure.value} ${o.measure.unit}` : ""}
          </li>
        ))}
      </ul>
      <p className={styles.fine}>{scenario.basis} Worked out from your records and the assumptions above; it isn&apos;t a prediction of your exam.</p>
      <EvidenceList evidence={scenario.evidence} />
    </article>
  );
}
