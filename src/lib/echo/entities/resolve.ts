import { ECHO_LIMITS, fuzzyBudget } from "../config";
import type { EchoContext, IndexedEntity } from "../context";
import {
  BOOK_ALIASES,
  FUTURE_WORDS,
  INCREMENTAL_WORDS,
  NEGATION_WORDS,
  PAST_WORDS,
  PRESENT_WORDS,
  STOP_WORDS,
  SUBJECT_ALIASES,
  TOPIC_ALIASES,
  TOTAL_WORDS,
  type BuiltInAlias,
} from "../language/lexicon";
import type { Clause, EntityCandidate, EntityKind, EntityResolution, MatchTier, Span, Token } from "../types";
import { boundedDistance, ComparisonBudget } from "./match";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — finding the records a clause names
   Every run of words in a clause is compared with the names of the
   account's records, in tiers of evidence, best first:

     exact           the record's full name ("Polity & Governance")
     personal_alias  a word this account confirmed for it ("Laxmi")
     alias           a common name the record's words support ("eco",
                     "FR", "rajvyavastha")
     context         named earlier in the request, or the only one that
                     day holds (set by the Entity Agent, not here)
     token           some of its name's words ("history" in "Modern
                     History")
     fuzzy           a near spelling ("polty"); always needs a yes

   The score ranks candidates inside the evidence above and is not a
   probability. Ids are only ever ones found in the account's records:
   nothing here can invent one. Two candidates in the same tier with
   scores closer than AMBIGUITY_MARGIN are ambiguous, and Echo asks.
   ════════════════════════════════════════════════════════════════ */

export const TIER_RANK: Record<MatchTier, number> = { exact: 0, personal_alias: 1, alias: 2, context: 3, token: 4, fuzzy: 5 };
export const AMBIGUITY_MARGIN = 0.05;
/** A word matched as another form of a name's word scores this much below the word itself. */
export const STEM_PENALTY = 0.04;

/**
 * Two forms of one word: the shorter whole at the start of the longer
 * ("walk"/"walking", "read"/"reading"), or at least five first letters
 * shared and all but the last two of the shorter ("meditation"/"meditate",
 * "economics"/"economy"). Words under four letters never match this way;
 * "media"/"meditation" don't (four shared, and "media" isn't a start of
 * "meditation"), nor "governance"/"government" (six shared of ten).
 */
export function sameStem(a: string, b: string): boolean {
  if (a === b) return true;
  const short = Math.min(a.length, b.length);
  if (short < 4 || /\d/.test(a) || /\d/.test(b)) return false;
  let k = 0;
  while (k < short && a[k] === b[k]) k++;
  return k === short || k >= Math.max(5, short - 2);
}

/** The documented evidence weights the ranking score is built from. */
export const SCORE_WEIGHTS = {
  exact: 1,
  personal_alias: 0.97,
  alias: 0.92,
  context: 0.85,
  /** token: base + span × the share of the record's name words said. */
  tokenBase: 0.5,
  tokenSpan: 0.4,
  /** fuzzy: base + span × share × similarity. */
  fuzzyBase: 0.4,
  fuzzySpan: 0.4,
} as const;

/** Units inside a record's name ("Meditate 10 min", "Run 5 km"). */
const AMOUNT_WORDS = new Set(["min", "mins", "minute", "minutes", "hr", "hrs", "hour", "hours", "km", "kms", "litre", "litres", "liter", "liters", "pages", "page", "times", "x"]);

/** Words that never identify a record by themselves. */
const GENERIC = new Set([
  "time", "entry", "entries", "day", "total", "session", "sessions", "chapter", "chapters", "page", "pages", "book", "books",
  "subject", "subjects", "topic", "topics", "objective", "objectives", "target", "targets", "task", "tasks", "activity",
  "weekly", "goal", "goals", "habit", "habits", "milestone", "milestones", "study", "studied", "revision", "done", "complete",
  "completed", "my", "the", "and", "of", "part", "basics", "introduction", "intro", "notes", "class", "lecture", "lectures",
]);

const ALIASES: Partial<Record<EntityKind, BuiltInAlias[]>> = { subject: SUBJECT_ALIASES, topic: TOPIC_ALIASES, book: BOOK_ALIASES };

interface KindIndex {
  entities: IndexedEntity[];
  byName: Map<string, IndexedEntity[]>;
  byWord: Map<string, IndexedEntity[]>;
  words: string[];
}

const KIND_INDEXES = new WeakMap<IndexedEntity[], KindIndex>();

function kindIndex(entities: IndexedEntity[]): KindIndex {
  let idx = KIND_INDEXES.get(entities);
  if (idx) return idx;
  const byName = new Map<string, IndexedEntity[]>();
  const byWord = new Map<string, IndexedEntity[]>();
  const push = <K>(m: Map<K, IndexedEntity[]>, k: K, e: IndexedEntity) => {
    const list = m.get(k);
    if (!list) m.set(k, [e]);
    else if (!list.includes(e)) list.push(e);
  };
  for (const e of entities) {
    for (const n of e.names) {
      push(byName, n.join(" "), e);
      push(byName, contentOf(n).join(" "), e);
    }
    for (const w of e.content) push(byWord, w, e);
  }
  idx = { entities, byName, byWord, words: [...byWord.keys()] };
  KIND_INDEXES.set(entities, idx);
  return idx;
}

function contentOf(words: string[]): string[] {
  return words.filter((w) => !STOP_WORDS.has(w) && w !== "and");
}

/**
 * Particles and adverbs that occur inside names ("Wake up early", "Daily
 * study") but never identify a record by themselves: "up" in "bump my
 * History up by 30 minutes" is not the habit. A record named only by such
 * words is still found by its full name (the exact tier).
 */
export const PARTICLES = new Set([
  "up", "down", "off", "out", "over", "away", "back", "early", "late", "later", "soon", "daily", "every", "each", "more", "less",
  "much", "many", "very", "really", "just", "only", "even", "still", "yet", "ago", "now", "then", "here", "there", "well", "also",
  "too", "already", "any", "all", "both", "few", "lot", "lots", "bit", "little", "quite", "maybe", "perhaps", "around", "per",
  "via", "plus", "minus", "full", "whole", "new", "good", "bad", "best", "next", "last", "own", "same", "other", "into", "onto",
  "upon", "within", "without", "through", "across", "since", "until", "till", "while", "during", "against", "between", "under",
]);

/** Words of a phrase that can identify a record: content words of three letters or more, or numbers ("1857"). */
function identifying(words: string[]): string[] {
  return contentOf(words).filter((w) => !GENERIC.has(w) && !PARTICLES.has(w) && (w.length >= 3 || /^\d+$/.test(w)));
}

export interface MentionOptions {
  kinds: EntityKind[];
  /** Global token indexes not to read as names: amounts, dates, anchors. */
  skip: Set<number>;
  budget: ComparisonBudget;
  /** Keep only some records (topics of one subject, items of one week...). */
  filter?: (e: IndexedEntity) => boolean;
}

export interface MentionMatch {
  span: Span;
  /** Global token indexes [start, end). */
  tokens: [number, number];
  text: string;
  candidates: EntityCandidate[];
  status: EntityResolution["status"];
}

interface Hit {
  entity: IndexedEntity;
  tier: MatchTier;
  score: number;
  evidence: string[];
}

function better(a: Hit, b: Hit): boolean {
  return TIER_RANK[a.tier] < TIER_RANK[b.tier] || (a.tier === b.tier && a.score > b.score);
}

function candidateOf(h: Hit): EntityCandidate {
  return {
    kind: h.entity.kind,
    id: h.entity.id,
    label: h.entity.label,
    ...(h.entity.parentId ? { parentId: h.entity.parentId } : {}),
    tier: h.tier,
    score: Math.round(h.score * 1000) / 1000,
    evidence: h.evidence,
  };
}

/** Matches of one run of words against one kind of record. */
function matchWords(words: string[], kind: EntityKind, ctx: EchoContext, idx: KindIndex, budget: ComparisonBudget, filter?: (e: IndexedEntity) => boolean): Hit[] {
  const out = new Map<string, Hit>();
  const add = (h: Hit) => {
    if (filter && !filter(h.entity)) return;
    const was = out.get(h.entity.id);
    if (!was || better(h, was)) out.set(h.entity.id, h);
  };
  const key = words.join(" ");
  const content = contentOf(words);

  for (const e of idx.byName.get(key) ?? []) add({ entity: e, tier: "exact", score: SCORE_WEIGHTS.exact, evidence: ["exact_name"] });
  if (content.length) for (const e of idx.byName.get(content.join(" ")) ?? []) add({ entity: e, tier: "exact", score: SCORE_WEIGHTS.exact, evidence: ["exact_name"] });

  for (const a of ctx.personal) {
    if (a.kind !== kind || a.phrase.join(" ") !== key) continue;
    const e = idx.entities.find((x) => x.id === a.recordId);
    if (e) add({ entity: e, tier: "personal_alias", score: SCORE_WEIGHTS.personal_alias, evidence: ["personal_alias"] });
  }

  for (const alias of ALIASES[kind] ?? []) {
    if (!alias.phrases.some((p) => p.join(" ") === key)) continue;
    for (const e of idx.entities) {
      if (alias.match.some((group) => group.every((w) => e.content.includes(w)))) add({ entity: e, tier: "alias", score: SCORE_WEIGHTS.alias, evidence: [`alias:${key}`] });
    }
  }

  const ident = identifying(words);
  if (!ident.length) return [...out.values()];

  // Token: every identifying word said is in the record's name, as is or as a form of it
  // ("meditation" for "Meditate 10 min", "walking" for "Walk"), the latter a little weaker.
  let pool: IndexedEntity[] | null = null;
  let stemmed = false;
  for (const w of ident) {
    let posting = idx.byWord.get(w) ?? [];
    // Only habits and goals are named this way ("my meditation habit", "my reading goal"); a
    // topic or a book is named by its words, so "judicial" never finds "Judiciary".
    if (!posting.length && (kind === "habit" || kind === "goal")) {
      const forms = idx.words.filter((v) => sameStem(w, v));
      if (forms.length) {
        posting = [...new Set(forms.flatMap((v) => idx.byWord.get(v) ?? []))];
        stemmed = true;
      }
    }
    pool = pool ? pool.filter((e) => posting.includes(e)) : [...posting];
    if (!pool.length) break;
  }
  for (const e of pool ?? []) {
    // A name's amounts ("Meditate 10 min") don't name it: the share is of its other words.
    const named = identifying(e.content).filter((w) => !/^\d+$/.test(w) && !AMOUNT_WORDS.has(w));
    const share = Math.min(1, ident.length / Math.max(1, named.length || identifying(e.content).length || e.content.length));
    add({ entity: e, tier: "token", score: SCORE_WEIGHTS.tokenBase + SCORE_WEIGHTS.tokenSpan * share - (stemmed ? STEM_PENALTY : 0), evidence: [`words:${ident.join("+")}`, ...(stemmed ? ["word_form"] : [])] });
  }
  if (out.size || ident.length > 3) return [...out.values()];

  // Fuzzy: each word close to a distinct word of the name, at least one not exact.
  const near = new Map<string, { word: string; distance: number }[]>();
  for (const w of ident) {
    const list: { word: string; distance: number }[] = [];
    if (idx.byWord.has(w)) list.push({ word: w, distance: 0 });
    const allowance = fuzzyBudget(w.length);
    if (allowance > 0) {
      for (const v of idx.words) {
        if (v === w || Math.abs(v.length - w.length) > allowance || v[0] !== w[0]) continue;
        if (!budget.take()) break;
        const d = boundedDistance(w, v, allowance);
        if (d <= allowance) list.push({ word: v, distance: d });
      }
    }
    if (!list.length) return [...out.values()];
    near.set(w, list);
  }
  const candidates = new Map<IndexedEntity, { distance: number; length: number; fuzzy: boolean }>();
  for (const e of idx.entities) {
    let distance = 0;
    let length = 0;
    let fuzzy = false;
    const used = new Set<string>();
    let ok = true;
    for (const w of ident) {
      const options = (near.get(w) ?? []).filter((o) => e.content.includes(o.word) && !used.has(o.word)).sort((a, b) => a.distance - b.distance);
      if (!options.length) {
        ok = false;
        break;
      }
      used.add(options[0].word);
      distance += options[0].distance;
      length += w.length;
      if (options[0].distance > 0) fuzzy = true;
    }
    if (ok && fuzzy) candidates.set(e, { distance, length, fuzzy });
  }
  for (const [e, c] of candidates) {
    const share = Math.min(1, ident.length / Math.max(1, identifying(e.content).length || 1));
    const similarity = 1 - c.distance / Math.max(1, c.length);
    add({ entity: e, tier: "fuzzy", score: SCORE_WEIGHTS.fuzzyBase + SCORE_WEIGHTS.fuzzySpan * share * similarity, evidence: [`near_spelling:${c.distance}`] });
  }
  return [...out.values()];
}

/** Words that carry the sentence, not a name: what's left after them names something. */
const FUNCTION_WORDS = new Set([
  ...STOP_WORDS,
  ...GENERIC,
  ...INCREMENTAL_WORDS,
  ...TOTAL_WORDS,
  ...PAST_WORDS,
  ...FUTURE_WORDS,
  ...PRESENT_WORDS,
  ...NEGATION_WORDS,
  "another", "more", "did", "do", "does", "doing", "have", "has", "been", "will", "would", "should", "could", "can", "also", "then",
  "there", "here", "very", "really", "tonight", "morning", "evening", "night", "afternoon", "minute", "hour", "entry", "some",
  "still", "finally", "each", "both", "dono", "hai", "hain", "ho", "par", "ab", "abhi", "mujhe", "apna", "apni", "apne", "with",
  "into", "or", "but", "so", "these", "those", "its", "full", "whole", "half", "quarter", "kuch", "thoda", "zyada", "liye", "wala",
  "wali", "waale", "make", "made", "put", "log", "logged", "add", "added", "set", "change", "changed", "update", "updated", "record",
  "recorded", "please", "now", "okay", "ok", "yes", "no", "hmm", "um", "uh", "like", "actually", "instead", "wait", "sorry",
  "hard", "well", "good", "properly", "quickly", "again", "today", "yesterday", "tomorrow", "kal", "aaj", "parso", "week", "weekly",
  "it", "that", "this", "them", "ise", "use", "wahi", "same",
]);

/**
 * Words of a clause that look like a name but matched no record: "quantum
 * physics" in "studied quantum physics for two hours". Their presence means
 * the person named something Echo doesn't know, so it asks rather than
 * guessing from context.
 */
export function unmatchedNames(clause: Clause, skip: Set<number>, mentions: { tokens: [number, number] }[]): string {
  const words = clause.tokens.filter(
    (t) => t.kind === "word" && t.norm.length >= 3 && !skip.has(t.i) && !FUNCTION_WORDS.has(t.norm) && !mentions.some((m) => t.i >= m.tokens[0] && t.i < m.tokens[1]),
  );
  return words.map((t) => t.raw).join(" ");
}

/** Tokens of a clause that can't be part of a name: its amounts, dates and anchor words. */
export function skipSet(clause: Clause): Set<number> {
  const skip = new Set<number>();
  // A bare number can be part of a name ("Revolt of 1857"); an amount with a unit can't.
  for (const q of clause.quantities) if (!(q.kind === "count" && !q.sourceUnit)) for (let k = q.tokens[0]; k < q.tokens[1]; k++) skip.add(k);
  for (const a of clause.anchors) if (!a.named) for (let k = a.token; k < a.token + a.length; k++) skip.add(k);
  for (const d of clause.dates) for (const t of clause.tokens) if (t.start >= d.span[0] && t.end <= d.span[1]) skip.add(t.i);
  return skip;
}

/** The status of a ranked list of candidates. */
export function statusOf(candidates: EntityCandidate[]): EntityResolution["status"] {
  if (!candidates.length) return "unknown";
  const [a, b] = candidates;
  if (b && a.tier === b.tier && Math.abs(a.score - b.score) < AMBIGUITY_MARGIN) return "ambiguous";
  if (a.tier === "fuzzy") return "needs_confirmation";
  return "resolved";
}

export function rank(hits: EntityCandidate[]): EntityCandidate[] {
  return [...hits]
    .sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.score - a.score || a.label.localeCompare(b.label) || a.id.localeCompare(b.id))
    .slice(0, ECHO_LIMITS.maxCandidates);
}

/**
 * Candidates for a phrase among records that aren't in the account
 * context's indexes (every goal, whatever its status), by the same tiers
 * as `findMentions` but without fuzzy spelling.
 */
export function matchAmong(words: string[], kind: EntityKind, entities: IndexedEntity[], ctx: EchoContext): EntityCandidate[] {
  return rank(matchWords(words, kind, ctx, kindIndex(entities), new ComparisonBudget(0)).map(candidateOf));
}

/**
 * The records a clause names, among `kinds`, as non-overlapping mentions
 * left to right. A longer phrase beats the words inside it ("Modern
 * History" over "History"), and better evidence beats a longer phrase.
 */
export function findMentions(clause: Clause, ctx: EchoContext, opts: MentionOptions): MentionMatch[] {
  const tokens = clause.tokens;
  const runs: Token[][] = [];
  let run: Token[] = [];
  for (const t of tokens) {
    const usable = (t.kind === "word" || t.kind === "number") && !opts.skip.has(t.i);
    if (usable) run.push(t);
    else if (run.length) {
      runs.push(run);
      run = [];
    }
  }
  if (run.length) runs.push(run);

  type Run = { from: number; to: number; text: string; hits: Hit[]; best: Hit };
  const spans: Run[] = [];
  const indexes = opts.kinds.map((k) => ({ kind: k, idx: kindIndex(ctx.entities(k)) }));
  for (const r of runs) {
    for (let i = 0; i < r.length; i++) {
      for (let len = 1; len <= ECHO_LIMITS.maxMentionTokens && i + len <= r.length; len++) {
        let words = r.slice(i, i + len).map((t) => t.norm);
        // Stop words at the edges belong to the sentence, not the name.
        if (STOP_WORDS.has(words[0]) || STOP_WORDS.has(words[words.length - 1])) continue;
        words = words.filter((w) => w.length > 0);
        const hits: Hit[] = [];
        for (const { kind, idx } of indexes) hits.push(...matchWords(words, kind, ctx, idx, opts.budget, opts.filter));
        if (!hits.length) continue;
        const best = hits.reduce((a, b) => (better(b, a) ? b : a));
        spans.push({ from: r[i].i, to: r[i + len - 1].i + 1, text: r.slice(i, i + len).map((t) => t.raw).join(" "), hits, best });
      }
    }
  }

  spans.sort((a, b) => TIER_RANK[a.best.tier] - TIER_RANK[b.best.tier] || b.to - b.from - (a.to - a.from) || b.best.score - a.best.score || a.from - b.from);
  const taken: Run[] = [];
  for (const s of spans) if (!taken.some((t) => s.from < t.to && t.from < s.to)) taken.push(s);
  taken.sort((a, b) => a.from - b.from);

  const byIndex = new Map(clause.tokens.map((t) => [t.i, t] as const));
  return taken.map((s) => {
    const candidates = rank(s.hits.map(candidateOf));
    const first = byIndex.get(s.from) as Token;
    const last = byIndex.get(s.to - 1) as Token;
    return { span: [first.start, last.end] as Span, tokens: [s.from, s.to] as [number, number], text: s.text, candidates, status: statusOf(candidates) };
  });
}
