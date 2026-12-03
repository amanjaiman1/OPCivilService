"use client";

import { Suspense } from "react";
import { RhythmApp } from "@/components/habits/rhythm-app";
import { Loading } from "@/components/ui/loading";

/* ════════════════════════════════════════════════════════════════
   MY HABITS (Project RHYTHM)
   Begin. Repeat. Recover. Continue. Today's Rhythm, a habit's journey
   and the Habit Studio, one at a time: components/habits/rhythm-app.tsx.
   Every day, streak and rate is the Habit Engine's
   (lib/habit-engine.ts); every new habit is read by the INTENT Engine
   (lib/intent/); what the page decides is in lib/rhythm.ts.
   ════════════════════════════════════════════════════════════════ */

export default function HabitsPage() {
  // The address is read as the page opens and as other pages link to it.
  return (
    <Suspense fallback={<Loading />}>
      <RhythmApp />
    </Suspense>
  );
}
