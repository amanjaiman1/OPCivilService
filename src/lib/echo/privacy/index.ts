import type { Privacy } from "../registry";
import type { DiagnosticEvent, EchoResult, StageName } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — privacy
   What Echo may read, what it may keep, and what may leave it. The
   classes come from the field registry. Diagnostics are the only thing
   Echo produces for anyone but the person, and they carry counts and
   codes only: never what was said, never a value, a name or an id.
   ════════════════════════════════════════════════════════════════ */

export interface PrivacyRule {
  /** Read into the account context to interpret a request. */
  readIntoContext: "always" | "with_permission" | "never";
  /** May be written, and on what condition. */
  write: "yes" | "with_permission" | "with_permission_and_explicit_request";
  /** May appear in diagnostics. Nothing may: they are codes and counts. */
  inDiagnostics: false;
}

export const PRIVACY_POLICY: Readonly<Record<Privacy, PrivacyRule>> = {
  standard: { readIntoContext: "always", write: "yes", inDiagnostics: false },
  health: { readIntoContext: "with_permission", write: "with_permission", inDiagnostics: false },
  sensitive: { readIntoContext: "always", write: "yes", inDiagnostics: false },
  private: { readIntoContext: "never", write: "with_permission_and_explicit_request", inDiagnostics: false },
};

const STAGES = new Set<StageName>(["input", "language", "context", "intent", "entity", "mapping", "reconciliation", "validation", "confirmation", "distribution", "verification"]);
const CODE = /^[a-z][a-z0-9_.:]{0,63}$/;

/** Diagnostics with anything that isn't a known stage, a code or a count removed. */
export function sanitizeDiagnostics(events: readonly DiagnosticEvent[]): DiagnosticEvent[] {
  const out: DiagnosticEvent[] = [];
  for (const e of events) {
    if (!e || !STAGES.has(e.stage) || typeof e.code !== "string" || !CODE.test(e.code)) continue;
    const clean: DiagnosticEvent = { stage: e.stage, code: e.code };
    if (typeof e.count === "number" && Number.isInteger(e.count) && e.count >= 0) clean.count = e.count;
    out.push(clean);
  }
  return out;
}

/** Strings from `secrets` found anywhere in `value` (for tests: diagnostics must never contain input). */
export function leaks(value: unknown, secrets: string[]): string[] {
  const text = JSON.stringify(value).toLowerCase();
  return secrets.filter((s) => s.trim().length >= 3 && text.includes(s.toLowerCase()));
}

export const DIARY_PLACEHOLDER = "[diary entry]";

/**
 * The result with diary writing taken out of everything but the
 * execution parameters of the proposal that saves it.
 */
export function redactDiary(result: EchoResult): EchoResult {
  const diaryClauses = result.clauses.filter((c) => c.intent === "diary.write");
  if (!diaryClauses.length) return result;
  const cut = (text: string, base: number) => {
    let out = text;
    for (const c of [...diaryClauses].sort((a, b) => b.span[0] - a.span[0])) {
      const from = c.span[0] - base;
      const to = c.span[1] - base;
      if (from >= 0 && to <= out.length) out = out.slice(0, from) + DIARY_PLACEHOLDER + out.slice(to);
    }
    return out;
  };
  return {
    ...result,
    input: { original: cut(result.input.original, 0), normalized: DIARY_PLACEHOLDER },
    clauses: result.clauses.map((c) => (c.intent === "diary.write" ? { ...c, text: DIARY_PLACEHOLDER, quantities: [], entities: [] } : c)),
    proposals: result.proposals.map((p) => (p.module === "diary" ? { ...p, source: { ...p.source, text: DIARY_PLACEHOLDER } } : p)),
  };
}
