"use client";

import { ArrowLeft } from "lucide-react";
import continuityStyles from "@/components/continuity/continuity.module.css";
import type { EchoPanel } from "./controller";

/* ECHO CONTINUITY · LUCID — Back, from any of Echo's views: to the view it was opened from
   ("See my progress", "More things Echo can do"), or to Echo's home. Said as where it goes. */

export function backLabel(panel: EchoPanel | null): string {
  const from = panel?.from;
  if (!from) return "Back to Echo";
  if (from.kind === "progress") return "Back to your progress";
  if (from.kind === "discover") return from.intention ? "Back" : "Back to more things";
  return "Back";
}

export function PanelBack({ panel, onBack, testId = "horizon-back" }: { panel: EchoPanel | null; onBack: () => void; testId?: string }) {
  return (
    <button type="button" className={continuityStyles.quiet} onClick={onBack} data-testid={testId} data-to={panel?.from?.kind ?? "home"}>
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
      {backLabel(panel)}
    </button>
  );
}
