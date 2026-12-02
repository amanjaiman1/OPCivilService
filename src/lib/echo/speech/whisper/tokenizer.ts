/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — Whisper's tokenizer (byte-level BPE)
   Decodes the token ids Whisper produces into text, and encodes a short
   vocabulary prompt. It reads the model's own tokenizer.json, which is
   one of the model's verified artifacts, so ids always match the
   weights. GPT-2's byte-to-character table and BPE merge ranking, as
   in the reference tokenizer; nothing else.
   ════════════════════════════════════════════════════════════════ */

export interface TokenizerJson {
  model: { type: string; vocab: Record<string, number>; merges: (string | [string, string])[] };
  added_tokens: { id: number; content: string; special: boolean }[];
}

function bytesToUnicode(): Map<number, string> {
  const bs: number[] = [];
  for (let b = 33; b <= 126; b++) bs.push(b);
  for (let b = 161; b <= 172; b++) bs.push(b);
  for (let b = 174; b <= 255; b++) bs.push(b);
  const cs = [...bs];
  let n = 0;
  for (let b = 0; b < 256; b++) {
    if (!bs.includes(b)) {
      bs.push(b);
      cs.push(256 + n);
      n++;
    }
  }
  return new Map(bs.map((b, i) => [b, String.fromCodePoint(cs[i])] as const));
}

const BYTE_TO_CHAR = bytesToUnicode();
const CHAR_TO_BYTE = new Map([...BYTE_TO_CHAR].map(([b, c]) => [c, b] as const));
/** GPT-2's pre-tokenisation pattern. */
const PIECES = /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;

export class WhisperTokenizer {
  private readonly idToToken: string[] = [];
  private readonly tokenToId = new Map<string, number>();
  private readonly ranks = new Map<string, number>();
  private readonly special = new Map<number, string>();
  private readonly specialIds = new Map<string, number>();
  private readonly cache = new Map<string, number[]>();

  constructor(json: TokenizerJson) {
    if (json?.model?.type !== "BPE" || !json.model.vocab) throw new Error("Not a byte-level BPE tokenizer.");
    for (const [token, id] of Object.entries(json.model.vocab)) {
      this.idToToken[id] = token;
      this.tokenToId.set(token, id);
    }
    json.model.merges.forEach((m, rank) => {
      const pair = Array.isArray(m) ? m.join(" ") : m;
      this.ranks.set(pair, rank);
    });
    for (const t of json.added_tokens ?? []) {
      this.special.set(t.id, t.content);
      this.specialIds.set(t.content, t.id);
      this.idToToken[t.id] = t.content;
    }
  }

  /** The id of a special token such as "<|hi|>", or throws. */
  id(content: string): number {
    const id = this.specialIds.get(content) ?? this.tokenToId.get(content);
    if (id === undefined) throw new Error(`Unknown token ${content}`);
    return id;
  }

  isSpecial(id: number): boolean {
    return this.special.has(id) && /^<\|.*\|>$/.test(this.special.get(id) ?? "");
  }

  /** How many ids the vocabulary has, special tokens included. */
  get size(): number {
    return this.idToToken.length;
  }

  /** The UTF-8 bytes one id stands for; none for a special token. A token can hold part of a character. */
  bytes(id: number): number[] {
    if (this.isSpecial(id)) return [];
    const token = this.idToToken[id];
    if (token === undefined) return [];
    const out: number[] = [];
    for (const ch of token) {
      const b = CHAR_TO_BYTE.get(ch);
      if (b !== undefined) out.push(b);
    }
    return out;
  }

  /** Text for ids, special tokens left out. Invalid UTF-8 (a split character) is replaced, never guessed. */
  decode(ids: readonly number[]): string {
    const bytes: number[] = [];
    for (const id of ids) bytes.push(...this.bytes(id));
    return new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(bytes));
  }

  private bpe(word: string): number[] {
    const hit = this.cache.get(word);
    if (hit) return hit;
    let parts = [...word];
    while (parts.length > 1) {
      let best = -1;
      let bestRank = Infinity;
      for (let i = 0; i < parts.length - 1; i++) {
        const r = this.ranks.get(`${parts[i]} ${parts[i + 1]}`);
        if (r !== undefined && r < bestRank) {
          bestRank = r;
          best = i;
        }
      }
      if (best < 0) break;
      parts = [...parts.slice(0, best), parts[best] + parts[best + 1], ...parts.slice(best + 2)];
    }
    const ids = parts.map((p) => this.tokenToId.get(p)).filter((x): x is number => x !== undefined);
    if (this.cache.size < 5000) this.cache.set(word, ids);
    return ids;
  }

  /** Ids for plain text (no special tokens). */
  encode(text: string): number[] {
    const out: number[] = [];
    for (const m of text.matchAll(PIECES)) {
      const bytes = new TextEncoder().encode(m[0]);
      const word = [...bytes].map((b) => BYTE_TO_CHAR.get(b) as string).join("");
      out.push(...this.bpe(word));
    }
    return out;
  }
}
