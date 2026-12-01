"use client";

import { useMemo } from "react";
import type { WalkthroughId } from "@/lib/walkthroughs/types";
import { walkthroughMeta } from "@/lib/walkthroughs/registry";
import { REPLICAS } from "@/lib/walkthroughs/schema";
import { buildDefinition } from "@/lib/walkthroughs/definitions";
import { demoWorld } from "@/lib/walkthroughs/fixtures";
import { useChronicle } from "@/lib/store";
import { timeFormatOf } from "@/lib/sleep";
import { toISODate } from "@/lib/utils";
import Player from "./player";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the player's entry point
   Builds the example world and the chosen walkthrough's script from
   the person's own preferences (so dates and the clock read like their
   app), then hands it to the player. Loaded only when a walkthrough
   opens (walkthrough-provider.tsx), so no page carries any of it.
   ════════════════════════════════════════════════════════════════ */

export default function Walkthrough({
  id,
  origin,
  onClose,
  onFinish,
}: {
  id: WalkthroughId;
  origin: { x: number; y: number };
  onClose: (outcome: { completed: boolean; chapter: number }) => void;
  onFinish: () => void;
}) {
  const profile = useChronicle((s) => s.profile);
  const meta = walkthroughMeta(id);
  const schema = REPLICAS[id];

  const definition = useMemo(() => {
    const prefs = {
      today: toISODate(new Date()),
      timeFormat: timeFormatOf(profile),
      weekStart: profile.weekStart ?? 1,
    };
    const world = demoWorld(prefs.today, prefs.weekStart);
    return buildDefinition(id, world, prefs);
    // Rebuilt only if the person or the walkthrough changes, not every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, profile.weekStart, profile.timeFormat]);

  return <Player meta={meta} schema={schema} definition={definition} origin={origin} onClose={onClose} onFinish={onFinish} />;
}
