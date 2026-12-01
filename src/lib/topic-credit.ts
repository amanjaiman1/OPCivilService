import type { ISODate, Subject, TopicStatus } from "./types";
import { toISODate } from "./utils";

/* ════════════════════════════════════════════════════════════════
   TOPIC CREDIT
   How a syllabus topic moves when it's studied or revised. Pure, so the
   store (lib/store.ts) and the walkthroughs' worked examples
   (lib/walkthroughs/outcomes.ts) apply exactly the same rules.
   ════════════════════════════════════════════════════════════════ */

/** The confidence each status stands for when it is set directly. */
export const STATUS_CONF: Record<TopicStatus, number> = {
  untouched: 10,
  learning: 40,
  revised: 68,
  mastered: 92,
};

const STATUS_RANK: Record<TopicStatus, number> = {
  untouched: 0,
  learning: 1,
  revised: 2,
  mastered: 3,
};

export function statusFromConfidence(c: number): TopicStatus {
  if (c >= 80) return "mastered";
  if (c >= 55) return "revised";
  if (c >= 25) return "learning";
  return "untouched";
}

export function maxStatus(a: TopicStatus, b: TopicStatus): TopicStatus {
  return STATUS_RANK[a] >= STATUS_RANK[b] ? a : b;
}

/**
 * Credits a set of syllabus topics with one revision each — the same +6
 * confidence, `revisionCount` bump and upward-only status ratchet that
 * `reviseTopic` applies to a single topic. Shared so that reviewing from the
 * Revision page and reviewing via a journal entry treat the syllabus identically.
 */
export function creditTopics(subjects: Subject[], topicIds: string[], date: ISODate = toISODate(new Date())): Subject[] {
  if (!topicIds.length) return subjects;
  const wanted = new Set(topicIds);
  return subjects.map((sub) =>
    !sub.topics.some((t) => wanted.has(t.id))
      ? sub
      : {
          ...sub,
          topics: sub.topics.map((t) => {
            if (!wanted.has(t.id)) return t;
            const confidence = Math.min(100, t.confidence + 6);
            return {
              ...t,
              revisionCount: t.revisionCount + 1,
              lastTouched: !t.lastTouched || t.lastTouched < date ? date : t.lastTouched,
              confidence,
              status: maxStatus(t.status, statusFromConfidence(confidence)),
            };
          }),
        },
  );
}
