/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — stable identities
   Proposal ids, batch ids, idempotency keys, approval digests and
   record fingerprints are hashes of canonical JSON, so the same input
   over the same records always yields the same ids. The hash is
   cyrb53 (53 bits, twice, with different seeds): fast, synchronous and
   the same in every runtime. It is an identity, not a security
   boundary: approval is enforced by the account scope and the
   allowlist, never by the secrecy of a digest.
   ════════════════════════════════════════════════════════════════ */

/** JSON with object keys sorted and `undefined` dropped, so equal values serialise equally. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(canonical(value));
}

function canonical(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return null;
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => (v === undefined ? null : canonical(v)));
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    const v = (value as Record<string, unknown>)[key];
    if (v !== undefined) out[key] = canonical(v);
  }
  return out;
}

function cyrb53(str: string, seed: number): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** A 22-character hex identity of a string. */
export function hashText(text: string): string {
  return cyrb53(text, 1).toString(16).padStart(14, "0").slice(-14) + cyrb53(text, 7).toString(16).padStart(14, "0").slice(-8);
}

/** The identity of any JSON-like value. */
export function hashValue(value: unknown): string {
  return hashText(stableStringify(value));
}

/** An id with a readable prefix: `prefix_<hash>`. */
export function stableId(prefix: string, value: unknown): string {
  return `${prefix}_${hashValue(value)}`;
}
