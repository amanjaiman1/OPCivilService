import type { Clause, ClauseIntent, MappedChange, ModuleData, ReasonCode } from "../types";
import { asSaid, listOf, textIn } from "./kit";
import { caCategoryOf, mockFigures, sectionFrom } from "./map";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — words about a record made earlier in the request
   "Add a current affairs note titled India-France Strategic
   Partnership. Put it under international relations and tag it
   defence cooperation." The second sentence has no record of its own:
   "it" is the note the first one makes. Its words go into that note's
   fields, the proposal lists where each came from, and the clause's
   trace points at the change it went into, so nothing said is lost
   and nothing is recorded twice. With no such record earlier in the
   request, the clause is left unrecorded with the reason.
   ════════════════════════════════════════════════════════════════ */

const CREATES = new Set(["mock.create", "mistake.create", "currentAffair.create"]);

/** Whether a change creates a record later clauses can describe. */
export function isOpenRecord(change: MappedChange): boolean {
  return change.target.kind === "module" && CREATES.has(change.target.action);
}

const MISTAKE_CATEGORY_WORDS: [RegExp, string][] = [
  [/\bconceptual\b/i, "Conceptual"],
  [/\bfactual\b/i, "Factual"],
  [/\bguess/i, "Guessing"],
  [/\brevision failure\b/i, "Revision Failure"],
  [/\btime pressure\b/i, "Time Pressure"],
  [/\bcareless|silly\b/i, "Careless"],
];

/** Folds a clause into `open`. Returns null when it did, or why it couldn't. */
export function foldIntoOpenRecord(open: MappedChange | null, clause: Clause, intent: ClauseIntent, original: string): ReasonCode | null {
  if (!open || open.target.kind !== "module") return "no_record_to_attach_to";
  const t = open.target;
  const said = (attribute: NonNullable<ClauseIntent["attribute"]>, text: string) => {
    open.merged = [...(open.merged ?? []), { clauseIndex: clause.index, span: clause.span, text, attribute }];
  };
  const value = textIn(clause, intent.slots?.value, original);
  const body = clause.capture?.text ?? "";

  // A second mock clause: "My mock had sixty-five correct answers and thirty incorrect answers."
  if (intent.kind === "mock.record") {
    if (t.action !== "mock.create") return "no_record_to_attach_to";
    const d = t.data as ModuleData["mock.create"];
    const figures = mockFigures(clause, clause.quantities, original);
    const keys = ["score", "max", "correct", "wrong", "attempted", "unattempted", "questions", "negative", "timeTakenMin"] as const;
    for (const k of keys) {
      const v = figures[k];
      if (v === undefined || v === null) continue;
      if (d[k] !== null && d[k] !== v && !open.issues.includes("conflicting_values")) open.issues.push("conflicting_values");
      d[k] = v;
    }
    said("mockCounts", clause.text);
    return null;
  }

  switch (intent.attribute) {
    case "mockSection":
    case "mockSectionTime": {
      if (t.action !== "mock.create") return "no_record_to_attach_to";
      const d = t.data as ModuleData["mock.create"];
      const name = textIn(clause, intent.slots?.section, original);
      const section = sectionFrom(clause, name, original, intent.attribute === "mockSectionTime");
      const same = d.sections.find((s) => s.name.toLowerCase() === section.name.toLowerCase());
      if (same) {
        // "I spent forty minutes on the Economy section" after "In Economy, I attempted …".
        for (const k of ["questions", "attempted", "correct", "wrong", "timeSpent"] as const) if (section[k] !== null) same[k] = section[k];
      } else d.sections.push(section);
      said(intent.attribute, clause.text);
      return null;
    }
    case "category": {
      // "Put it under international relations and tag it defence cooperation": two things in one clause.
      const [cat, tags] = value.split(/\s+(?:and\s+)?(?:tag|label)\s+it\s+(?:as\s+|with\s+)?/i);
      if (t.action === "currentAffair.create") {
        const d = t.data as ModuleData["currentAffair.create"];
        const category = caCategoryOf(cat);
        if (!category) return "unsupported_value";
        d.category = category;
        if (tags) d.tags = [...d.tags, ...listOf(tags)];
        said("category", cat);
        if (tags) said("tags", tags);
        return null;
      }
      if (t.action === "mistake.create") {
        const d = t.data as ModuleData["mistake.create"];
        const category = MISTAKE_CATEGORY_WORDS.find(([re]) => re.test(cat))?.[1];
        if (!category) return "unsupported_value";
        d.category = category;
        said("category", cat);
        return null;
      }
      return "no_record_to_attach_to";
    }
    case "tags": {
      if (t.action !== "currentAffair.create") return "no_record_to_attach_to";
      const d = t.data as ModuleData["currentAffair.create"];
      d.tags = [...d.tags, ...listOf(value)];
      said("tags", value);
      return null;
    }
    case "bookmark": {
      if (t.action !== "currentAffair.create") return "no_record_to_attach_to";
      (t.data as ModuleData["currentAffair.create"]).bookmarked = true;
      said("bookmark", clause.text);
      return null;
    }
    case "summary": {
      if (t.action !== "currentAffair.create") return "no_record_to_attach_to";
      const d = t.data as ModuleData["currentAffair.create"];
      d.summary = d.summary ? `${d.summary} ${asSaid(body)}` : asSaid(body);
      said("summary", body);
      return null;
    }
    case "source": {
      const text = asSaid(body);
      if (clause.capture?.kind === "mistake.source" && t.action === "mistake.create") (t.data as ModuleData["mistake.create"]).source = text;
      else if (clause.capture?.kind === "currentAffair.source" && t.action === "currentAffair.create") (t.data as ModuleData["currentAffair.create"]).source = text;
      else return "no_record_to_attach_to";
      said("source", body);
      return null;
    }
    case "question":
    case "userAnswer":
    case "correctAnswer":
    case "explanation": {
      if (t.action !== "mistake.create") return "no_record_to_attach_to";
      const d = t.data as ModuleData["mistake.create"];
      const text = asSaid(body);
      const was = d[intent.attribute];
      d[intent.attribute] = was ? `${was} ${text}` : text;
      said(intent.attribute, body);
      return null;
    }
    default:
      return "no_record_to_attach_to";
  }
}
