import { buildDefinition } from "../../walkthroughs/definitions";
import { demoWorld } from "../../walkthroughs/fixtures";
import type { Connection } from "../../walkthroughs/types";
import { DemoActionError, type DemoEngine } from "../demo-runtime";
import { DEMO_TODAY } from "./fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "One entry, connected"
   The Daily Capture walkthrough's own outcome: the scene where one
   saved entry flows into every module it changes, each link worked out
   by the walkthrough engine from the rules that really run on save
   (lib/walkthroughs/definitions.ts, held to the real forms by
   tests/walkthroughs-contract.test.ts). Nothing is reimplemented here.
   The sample records the entry, and each module's before turns into
   its after, on the walkthrough's made-up world.
   ════════════════════════════════════════════════════════════════ */

export interface ConnectedDemoState {
  recorded: boolean;
  title: string;
  text: string;
  source: { title: string; lines: string[] };
  links: Connection[];
  simulated: true;
}

export type ConnectedDemoAction = { type: "record" } | { type: "reset" };

function outcome(): Omit<ConnectedDemoState, "recorded" | "simulated"> {
  const def = buildDefinition("daily-capture", demoWorld(DEMO_TODAY, 1), { today: DEMO_TODAY, timeFormat: "12h", weekStart: 1 });
  for (const chapter of def.chapters) {
    for (const scene of chapter.scenes) {
      if (scene.kind === "ecosystem") return { title: scene.title, text: scene.text, source: { title: scene.source.title, lines: [...scene.source.lines] }, links: scene.links.map((l) => ({ ...l })) };
    }
  }
  throw new Error("The Daily Capture walkthrough has no connected outcome.");
}

export const connectedEngine: DemoEngine<ConnectedDemoState, ConnectedDemoAction> = {
  init: () => ({ recorded: false, ...outcome(), simulated: true }),
  reduce(state, action) {
    if (action.type === "record") return { ...state, recorded: true };
    if (action.type === "reset") return { ...state, recorded: false };
    throw new DemoActionError("Unknown action.");
  },
};
