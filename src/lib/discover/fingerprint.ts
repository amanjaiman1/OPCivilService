/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — a release's content fingerprint
   A published revision is frozen. Its fingerprint is taken over the
   release as students read it: the manifest plus the inventory words
   and release notes it shows (catalog.ts `resolveRelease`). If any of
   that changes without a new revision, validation fails.

   Canonical JSON (keys sorted, no whitespace) hashed with two 32-bit
   FNV-1a passes into 16 hex digits. This detects change; it isn't a
   security measure, and nothing relies on it being unforgeable.
   ════════════════════════════════════════════════════════════════ */

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) throw new TypeError("Not a finite number.");
    if (value === undefined || typeof value === "function" || typeof value === "symbol" || typeof value === "bigint") throw new TypeError(`Can't fingerprint a ${typeof value}.`);
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

function fnv1a(text: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function fingerprint(value: unknown): string {
  const text = canonicalJson(value);
  const a = fnv1a(text, 0x811c9dc5);
  const b = fnv1a(text, 0x9e3779b9);
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

export const FINGERPRINT_PATTERN = /^[0-9a-f]{16}$/;
