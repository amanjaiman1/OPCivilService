import type { ISODate, JournalEntry, RevisionItem, Subject, TopicCompletion } from "./types";
import { applyRevision, newRevisionItem, resolveTopicId, withPass, withPassOrigin } from "./revision";
import { STATUS_CONF, creditTopics, maxStatus } from "./topic-credit";
import { fromISODate, toISODate } from "./utils";

/* ════════════════════════════════════════════════════════════════
   WHAT A JOURNAL SAVE DOES TO THE SYLLABUS AND THE REVISION QUEUE
   Pure steps of `saveJournalEntry` (lib/store.ts), kept here so the
   walkthroughs' worked examples (lib/walkthroughs/outcomes.ts) run the
   very same rules on their example records.
   ════════════════════════════════════════════════════════════════ */

/** Newly finished syllabus topics become at least "learning". Returns how many moved up. */
export function creditFinishedTopics(subjects: Subject[], fresh: TopicCompletion[], date: ISODate): { subjects: Subject[]; credited: number } {
  if (!fresh.length) return { subjects, credited: 0 };
  let credited = 0;
  const ids = new Set(fresh.map((c) => c.topicId!));
  const next = subjects.map((sub) =>
    !sub.topics.some((t) => ids.has(t.id))
      ? sub
      : {
          ...sub,
          topics: sub.topics.map((t) => {
            if (!ids.has(t.id)) return t;
            const status = maxStatus(t.status, "learning");
            if (status !== t.status) credited++;
            return {
              ...t,
              status,
              confidence: status !== t.status ? Math.max(t.confidence, STATUS_CONF.learning) : t.confidence,
              lastTouched: !t.lastTouched || t.lastTouched < date ? date : t.lastTouched,
            };
          }),
        },
  );
  return { subjects: next, credited };
}

/**
 * Puts newly finished topics on the revision queue, first due the day after
 * the entry (today, if that's already past). A topic already queued isn't
 * added twice; an older item found by name is linked to its topic.
 */
export function queueFinishedTopics(
  revisions: RevisionItem[],
  subjects: Subject[],
  fresh: TopicCompletion[],
  date: ISODate,
  today: ISODate = toISODate(new Date()),
): { revisions: RevisionItem[]; scheduled: number } {
  if (!fresh.length) return { revisions, scheduled: 0 };
  const queued = new Set(revisions.map((item) => resolveTopicId(item, subjects)).filter(Boolean));
  const added: RevisionItem[] = [];
  const linked = revisions.map((item) => {
    const topicId = item.topicId ?? resolveTopicId(item, subjects);
    return topicId && !item.topicId && fresh.some((completion) => completion.topicId === topicId) ? { ...item, topicId } : item;
  });
  for (const completion of fresh) {
    const subject = subjects.find((candidate) => candidate.id === completion.subjectId);
    const topic = subject?.topics.find((candidate) => candidate.id === completion.topicId);
    if (!subject || !topic || queued.has(topic.id)) continue;
    queued.add(topic.id);
    const first = fromISODate(date);
    first.setDate(first.getDate() + 1);
    added.push({
      ...newRevisionItem(subject.id, topic.name, fromISODate(date)),
      id: `rev_topic_${topic.id}`,
      topicId: topic.id,
      nextDue: toISODate(first) < today ? today : toISODate(first),
    });
  }
  return { revisions: [...linked, ...added].sort((a, b) => a.nextDue.localeCompare(b.nextDue)), scheduled: added.length };
}

/** Journal passes advance the queue once per day. Backfills keep the latest schedule. */
export function journalRevisionChanges(entry: JournalEntry, revisions: RevisionItem[], subjects: Subject[]) {
  const linked = new Map((entry.revisionSessions ?? []).flatMap((session) =>
    session.revisionItemId ? [[session.revisionItemId, session] as const] : [],
  ));
  if (!linked.size) return { advanced: 0, revisions, subjects };
  const credited: string[] = [];
  let advanced = 0;
  const next = revisions.map((item) => {
    const session = linked.get(item.id);
    if (!session || item.lastRevised === entry.date || item.passes?.includes(entry.date)) return item;
    const remembered = session.recalled !== false;
    const topicId = remembered ? resolveTopicId(item, subjects) : null;
    if (topicId) credited.push(topicId);
    advanced++;
    const reviewed = item.lastRevised && item.lastRevised > entry.date
      ? { ...item, passes: withPass(item, entry.date) }
      : applyRevision(item, remembered, fromISODate(entry.date));
    return withPassOrigin(reviewed, entry.date, "journal");
  });
  return {
    advanced,
    revisions: advanced ? next : revisions,
    subjects: creditTopics(subjects, credited, entry.date),
  };
}
