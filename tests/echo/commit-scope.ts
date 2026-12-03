import { stableStringify } from "@/lib/echo/hash";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — echo_commit's rules, for the in-memory server
   What supabase/migrations/20261227120000_echo_focus_release.sql
   checks before an Echo save, written again in TypeScript so the
   account tests' server (account-cloud.ts) and the corpus check of
   every Echo action (echo-commit-scope.test.ts) hold Echo's real
   writers to the same rules. supabase/tests/echo_release.sql proves
   the SQL itself.
   ════════════════════════════════════════════════════════════════ */

export interface Operation {
  id: string;
  batch: string;
  key: string;
  fingerprint: string;
}

/** Parts of the account no Echo operation ever changes. */
export const NEVER = ["selection", "sleep", "exercise", "milestones", "coach", "themeMode", "reduceTransparency", "lastSleepPrompt", "notify", "notifyState"] as const;

/** Every part the scope looks at, as the SQL lists them. */
const GUARDED = ["profile", "reflections", "files", "lifeLog", ...NEVER] as const;

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/** Why the server would turn these operations away as malformed (it raises 22023), or null. */
export function malformed(operations: unknown): string | null {
  if (!Array.isArray(operations) || operations.length < 1 || operations.length > 48) return "an Echo save names between 1 and 48 operations";
  for (const op of operations) {
    const o = op as Record<string, unknown>;
    const ok =
      o !== null &&
      typeof o === "object" &&
      !Array.isArray(o) &&
      Object.keys(o).length === 4 &&
      typeof o.id === "string" &&
      /^[0-9a-f]{22}$/.test(o.id) &&
      typeof o.batch === "string" &&
      /^eb_[0-9a-f]{22}$/.test(o.batch) &&
      typeof o.key === "string" &&
      o.key.length <= 300 &&
      ((/^[a-z][a-z-]{0,23}:.+$/s.test(o.key) && !CONTROL.test(o.key)) || /^ep_[0-9a-f]{22}$/.test(o.key)) &&
      typeof o.fingerprint === "string" &&
      /^([0-9a-f]{22}|absent|unread)$/.test(o.fingerprint) &&
      !(o.key.startsWith("diary:") && o.fingerprint !== "unread");
    if (!ok) return "an Echo operation is an id, a batch, a record key and a fingerprint, in Echo's own forms";
  }
  const ops = operations as Operation[];
  if (new Set(ops.map((o) => o.id)).size !== ops.length) return "an Echo operation is named twice";
  if (new Set(ops.map((o) => o.batch)).size !== 1) return "an Echo save is one batch";
  return null;
}

const json = (v: unknown) => stableStringify(JSON.parse(JSON.stringify(v ?? null)));
const withoutEcho = (v: unknown) => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return v;
  const { echo: _echo, ...rest } = v as Record<string, unknown>;
  void _echo;
  return rest;
};

/** A list's records without their file links (the SQL's echo_without_file_links). */
const withoutFileLinks = (v: unknown) =>
  Array.isArray(v)
    ? v.map((e) => {
        if (!e || typeof e !== "object" || Array.isArray(e)) return e;
        const { fileIds: _f, ...rest } = e as Record<string, unknown>;
        void _f;
        return rest;
      })
    : v;

/** Whether every file record in `incoming` is one of `stored`'s, unchanged: only ever fewer. */
const onlyFewer = (incoming: unknown, stored: unknown) => {
  if (!Array.isArray(incoming)) return false;
  const kept = new Set((Array.isArray(stored) ? stored : []).map(json));
  return incoming.every((f) => kept.has(json(f)));
};

/**
 * The parts of the account a snapshot would change that none of its
 * operations can, sorted (the SQL's `detail.keys`); empty when the save
 * stays in scope. `stored` is the snapshot it would replace.
 */
export function outsideScope(stored: Record<string, unknown>, incoming: Record<string, unknown>, operations: readonly Pick<Operation, "key">[]): string[] {
  const diary = operations.some((o) => o.key.startsWith("diary:"));
  const life = operations.some((o) => o.key.startsWith("life:"));
  const out: string[] = [];
  for (const k of GUARDED) {
    if (!(k in stored) || stored[k] === undefined) continue;
    if (k === "reflections" && diary) continue;
    if (k === "lifeLog" && life) continue;
    const has = k in incoming && incoming[k] !== undefined;
    // Left out: chronicle_save keeps a stored coach and removes the rest.
    if (!has) {
      if (k !== "coach") out.push(k);
      continue;
    }
    const changed =
      k === "profile"
        ? json(withoutEcho(incoming[k])) !== json(withoutEcho(stored[k]))
        : k === "lifeLog"
          ? json(withoutFileLinks(incoming[k])) !== json(withoutFileLinks(stored[k]))
          : k === "files"
            ? !onlyFewer(incoming[k], stored[k])
            : json(incoming[k]) !== json(stored[k]);
    if (changed) out.push(k);
  }
  return out.sort();
}
