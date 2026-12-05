import type { Chapter, DemoPrefs, DemoValues, Practice } from "../types";
import { formatClock } from "../../sleep";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — what every lesson is made of
   A lesson is pure data built from the example world: the chapters of
   Show me (ending on the completion), any optional deeper chapters, the
   replica's starting values, and its Let me try. The player carries no
   content of its own, so a lesson reads the same in a test as on screen.

   Writing a lesson, in short (docs/lumen/README.md has the full guide):
   purpose before instructions; one headline and one sentence per step;
   required before optional; every figure from outcomes.ts, never typed
   in; every visible form label held by a contract (contracts.ts).
   ════════════════════════════════════════════════════════════════ */

export interface Definition {
  /** Show me: the essential lesson, ending on its completion. */
  chapters: Chapter[];
  /** Optional deeper chapters, offered at the end and in the lesson's menu. */
  extras?: Chapter[];
  /** The replica's starting values. */
  initial: DemoValues;
  /** Let me try. */
  practice: Practice;
}

export const clock = (prefs: DemoPrefs, hhmm: string) => formatClock(hhmm, prefs.timeFormat);
