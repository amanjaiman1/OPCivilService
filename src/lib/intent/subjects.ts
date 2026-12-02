/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — which of your subjects an intention names
   Matched against the student's own subjects only, by stable id. An
   unfamiliar name never creates a subject, and a name that fits more
   than one ("History" with Ancient and Modern History) is asked about
   rather than guessed.
   ════════════════════════════════════════════════════════════════ */

export interface SubjectRef {
  id: string;
  name: string;
}

export type SubjectMatch =
  | { kind: "one"; subject: SubjectRef; text: string }
  | { kind: "many"; candidates: SubjectRef[]; text: string }
  /** A subject word the student has no subject for, such as "Polity" with no Polity subject. */
  | { kind: "unknown"; text: string };

/** Words that say nothing about which subject is meant. */
const FILLER = new Set(["and", "the", "of", "indian", "general", "studies", "paper", "gs", "optional", "i", "ii", "iii", "iv", "part"]);

/** Too broad to stand for a subject on their own. */
const TOO_BROAD = new Set(["social", "modern", "international", "internal", "current", "art", "science", "affairs", "public", "political"]);

/**
 * Short forms students use, each naming a stem the subject's name must
 * contain. "geo" finds Geography; "ir" finds International Relations.
 */
const ALIASES: [string, string][] = [
  ["geo", "geograph"],
  ["econ", "econom"],
  ["economics", "econom"],
  ["ir", "international relations"],
  ["s and t", "science"],
  ["sci tech", "science"],
  ["scitech", "science"],
  ["science and tech", "science"],
  ["env", "environment"],
  ["enviro", "environment"],
  ["ecology", "ecology"],
  ["aptitude", "csat"],
  ["gs4", "ethics"],
  ["gs 4", "ethics"],
  ["socio", "sociolog"],
  ["anthro", "anthropolog"],
  ["pub ad", "public admin"],
  ["pubad", "public admin"],
  ["psir", "political science"],
  ["maths", "mathemat"],
  ["math", "mathemat"],
  ["ca", "current affairs"],
  ["a and c", "art and culture"],
  ["culture", "culture"],
];

/** Subject words a student might use with no matching subject, to ask rather than ignore. */
const KNOWN_SUBJECT_WORDS =
  /\b(polity|history|geography|economy|economics|sociology|anthropology|ethics|csat|environment|ecology|essay|governance|constitution|international relations|science and technology|internal security|art and culture|public administration|philosophy|psychology|mathematics|maths|physics|chemistry|botany|zoology|law|literature|agriculture|geology|statistics|management|commerce|accountancy)\b/;

export function subjectKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function has(text: string, phrase: string): boolean {
  return new RegExp(`\\b${escape(phrase)}\\b`).test(text);
}

/**
 * Which subject the text names. Longer, more specific matches win: "modern
 * history" picks Modern History over a plain "history" key. A tie between
 * subjects is returned as `many`, for the student to choose.
 */
export function matchSubject(normalized: string, subjects: SubjectRef[]): SubjectMatch | null {
  const text = subjectKey(normalized);
  if (!text) return null;
  const keyed = subjects.map((s) => ({ s, base: subjectKey(s.name) })).filter((x) => x.base);
  const words = keyed.map((x) => x.base.split(" ").filter((w) => !FILLER.has(w)));
  const count = new Map<string, number>();
  for (const ws of words) for (const w of new Set(ws)) count.set(w, (count.get(w) ?? 0) + 1);

  const scored: { s: SubjectRef; score: number; text: string }[] = [];
  keyed.forEach(({ s, base }, i) => {
    const keys = new Set<string>([base, words[i].join(" ")]);
    for (const w of words[i]) if (w.length >= 3 && count.get(w) === 1 && !TOO_BROAD.has(w)) keys.add(w);
    for (const [alias, stem] of ALIASES) if (base.includes(stem)) keys.add(alias);
    let best = { score: 0, text: "" };
    for (const k of keys) if (k && has(text, k) && k.length > best.score) best = { score: k.length, text: k };
    if (best.score) scored.push({ s, ...best });
  });

  if (scored.length) {
    const top = Math.max(...scored.map((x) => x.score));
    const leaders = scored.filter((x) => x.score === top);
    if (leaders.length === 1) return { kind: "one", subject: leaders[0].s, text: leaders[0].text };
    return { kind: "many", candidates: leaders.map((x) => x.s), text: leaders[0].text };
  }

  // A word shared by several subjects ("history"), and nothing more specific.
  for (const [w, n] of count) {
    if (n > 1 && w.length >= 4 && !TOO_BROAD.has(w) && has(text, w)) {
      const candidates = keyed.filter((x, i) => words[i].includes(w)).map((x) => x.s);
      return { kind: "many", candidates, text: w };
    }
  }

  const known = text.match(KNOWN_SUBJECT_WORDS);
  if (known) return { kind: "unknown", text: known[0] };
  return null;
}
