import type { Goal } from "../types";
import { matchSubject, subjectKey, type SubjectRef } from "./subjects";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — which goal a Roadmap item may belong to
   A suggestion needs real evidence: the same subject, or a name that
   shares the words that matter ("Modern History" in both). Weak
   likeness ("Complete", "Chapter") is never enough, a tie is never
   resolved by guessing, and nothing is linked until the student says so.
   ════════════════════════════════════════════════════════════════ */

const COMMON = new Set([
  "complete",
  "completed",
  "finish",
  "finished",
  "read",
  "study",
  "revise",
  "revision",
  "chapter",
  "chapters",
  "part",
  "unit",
  "units",
  "topic",
  "topics",
  "hours",
  "hour",
  "week",
  "weekly",
  "month",
  "this",
  "that",
  "with",
  "from",
  "into",
  "notes",
  "goal",
  "plan",
  "practice",
  "first",
  "second",
  "third",
  "last",
]);

function words(text: string): Set<string> {
  return new Set(subjectKey(text).split(" ").filter((w) => w.length >= 4 && !COMMON.has(w) && !/^\d+$/.test(w)));
}

export interface RelatedGoal {
  goal: Goal;
  /** Why it was suggested, in a few words. */
  reason: string;
}

/**
 * The active goal a plan item most plausibly serves, or null when the
 * evidence is weak or two goals are equally likely.
 */
export function relatedGoalFor(
  item: { title: string; subjectId?: string; goalId?: string },
  goals: Goal[],
  subjects: SubjectRef[],
): RelatedGoal | null {
  if (item.goalId || item.title.trim().length < 4) return null;
  const itemWords = words(item.title);
  const named = matchSubject(item.title.toLowerCase(), subjects);
  const itemSubject = item.subjectId ?? (named?.kind === "one" ? named.subject.id : undefined);
  const scored = goals
    .filter((g) => g.status === "Active")
    .map((goal) => {
      let score = 0;
      let reason = "";
      const goalNamed = matchSubject(goal.title.toLowerCase(), subjects);
      const goalSubject = goal.linkedSubjectId ?? (goalNamed?.kind === "one" ? goalNamed.subject.id : undefined);
      if (itemSubject && goalSubject === itemSubject) {
        score += 3;
        reason = `Same subject: ${subjects.find((s) => s.id === itemSubject)?.name ?? "this subject"}`;
      }
      let shared = 0;
      for (const w of words(goal.title)) if (itemWords.has(w)) shared++;
      score += shared;
      if (!reason && shared >= 2) reason = "Similar name";
      return { goal, score, reason };
    })
    .filter((x) => x.score >= 3 && x.reason)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return null;
  if (scored.length > 1 && scored[1].score === scored[0].score) return null;
  return { goal: scored[0].goal, reason: scored[0].reason };
}
