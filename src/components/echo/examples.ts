import type { Book, Subject } from "@/lib/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — what Echo suggests saying
   A few sentences built from this account's own records, each one a
   kind Echo's interpreter reads (study time for a subject, a topic
   revised or completed, pages of a book in progress), so a suggestion
   never names a subject, topic or book the account doesn't have.
   Choosing one only fills the box: nothing is read or saved until the
   person asks for the review (tests/flow-echo.test.ts runs each one
   through the engine on the demo's records).

   With nothing of the account's to name, there are no suggestions.
   ════════════════════════════════════════════════════════════════ */

/** Short enough to read at a glance in a chip. */
const SHORT = 26;

const short = (s: string | undefined | null): s is string => typeof s === "string" && s.trim().length > 0 && s.trim().length <= SHORT;

export function echoExamples(data: { subjects: readonly Subject[]; books: readonly Book[] }, max = 4): string[] {
  const out: string[] = [];
  const subject = data.subjects.find((s) => short(s.name) && s.topics.length > 0) ?? data.subjects.find((s) => short(s.name));
  if (subject) out.push(`I studied ${subject.name.trim()} for two hours today`);
  const topics = data.subjects.flatMap((s) => s.topics.map((t) => ({ subject: s, topic: t }))).filter((x) => short(x.topic.name));
  // Revise what has been learned; complete what's still being learned.
  const revised = topics.find((x) => x.topic.status !== "untouched");
  if (revised) out.push(`I revised ${revised.topic.name.trim()}`);
  const completed = topics.find((x) => x.topic.status === "learning" && x.topic.id !== revised?.topic.id);
  if (completed) out.push(`I completed ${completed.topic.name.trim()}`);
  const book = data.books.find((b) => short(b.title) && b.totalPages > 0 && b.currentPage > 0 && b.currentPage + 30 <= b.totalPages);
  if (book) out.push(`I read thirty pages of ${book.title.trim()}`);
  return out.slice(0, max);
}
