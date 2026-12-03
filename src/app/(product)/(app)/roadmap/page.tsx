"use client";

import { Suspense } from "react";
import { Loading } from "@/components/ui/loading";
import { HorizonApp } from "@/components/roadmap/horizon-app";

/* ════════════════════════════════════════════════════════════════
   ROADMAP (Project HORIZON)
   Envision. Plan. Execute. Review. Evolve. The Journey, My plans, the
   Planning Studio, a plan to work through, and its review, one at a
   time: components/roadmap/horizon-app.tsx. The rules for plans are in
   lib/roadmap.ts and the views' own decisions in lib/horizon.ts.
   Every plan is the person's own; nothing is planned for them.
   ════════════════════════════════════════════════════════════════ */

export default function RoadmapPage() {
  // The address says which view is open, which Next only reads inside a boundary.
  return (
    <Suspense fallback={<Loading />}>
      <HorizonApp />
    </Suspense>
  );
}
