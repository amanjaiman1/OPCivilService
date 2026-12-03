"use client";

import { Suspense } from "react";
import { AscendApp } from "@/components/goals/ascend-app";
import { Loading } from "@/components/ui/loading";

/* ════════════════════════════════════════════════════════════════
   SHORT TERM GOALS (Project ASCEND)
   Decide. Begin. Progress. Achieve. The Achievement Space, a goal's
   workspace and the Goal Studio, one at a time:
   components/goals/ascend-app.tsx. Every number is the Goals Engine's
   (lib/goals.ts); every goal is understood by the INTENT Engine
   (lib/intent/); what the page decides is in lib/ascend.ts.
   ════════════════════════════════════════════════════════════════ */

export default function GoalsPage() {
  // The address is read as the page opens and as other pages link to it.
  return (
    <Suspense fallback={<Loading />}>
      <AscendApp />
    </Suspense>
  );
}
