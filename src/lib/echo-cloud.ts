import type { SupabaseClient } from "@supabase/supabase-js";
import type { CommitOperation, CommitOutcome } from "./echo/agents/distribution-agent";
import type { RecordSource } from "./echo/context";
import { chronicleRecords } from "./sync/records";
import type { Reflection } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the account's server
   The two calls Echo makes for a signed-in account, both acting only
   on the signed-in user (auth.uid()) inside the database:

     echo_commit        the working copy as a snapshot, with one receipt
                        per operation, saved together or not at all
                        (supabase/migrations/20261227120000_…)
     chronicle_records  the cloud's copy of the records just written,
                        and nothing else, for the read-back

   A commit whose answer doesn't arrive is sent again, exactly as it
   was: the server saves an operation at most once (its receipts), so a
   repeat either saves what the first didn't or says it already did
   ("replayed"). After the tries run out the outcome is "unconfirmed",
   never "saved".
   ════════════════════════════════════════════════════════════════ */

export interface CommitInput {
  /** The account the save is for: refused unless it is the one signed in. */
  accountId: string;
  snapshot: Record<string, unknown>;
  baseVersion: number;
  operations: CommitOperation[];
  source: "typed" | "voice";
  /** The account's recovery count when the change was proposed: the server takes only its own. */
  recovery: number;
  /** When the person approved it, by this device's clock (ISO): the server takes none more than a day off its own. */
  approvedAt: string;
  schema: number;
  device: string;
}

export type CommitAnswer = CommitOutcome & { updatedAt?: string | null; schema?: number };

type Row = Record<string, unknown>;

/** Waits between tries: the answer that didn't come may yet be on its way. */
export const COMMIT_RETRY_DELAYS_MS = [700, 2_000];

const STATUSES = new Set(["saved", "replayed", "disabled", "recovered", "conflict", "outdated", "refused", "limited", "missing", "expired", "out_of_scope"]);

function isNetwork(error: { message?: string; code?: string } | null, status: number): boolean {
  if (status === 0) return true;
  if (status === 429 || status >= 500) return true;
  return /fetch|network|load failed|timed? ?out|aborted/i.test(error?.message ?? "");
}

/** Whether the client is still signed in as `accountId`: after a sign-out or a switch, nothing is sent. */
async function signedInAs(client: SupabaseClient, accountId: string): Promise<boolean> {
  try {
    const { data } = await client.auth.getSession();
    return data.session?.user.id === accountId;
  } catch {
    return false;
  }
}

/** The server's answer to one try, or null when none came. */
async function commitOnce(client: SupabaseClient, input: CommitInput): Promise<CommitAnswer | null> {
  if (!(await signedInAs(client, input.accountId))) return { status: "invalid" };
  let data: unknown;
  let error: { message?: string; code?: string } | null;
  let status: number;
  try {
    ({ data, error, status } = await client.rpc("echo_commit", {
      p_data: input.snapshot,
      p_base_version: input.baseVersion,
      p_operations: input.operations,
      p_source: input.source,
      p_recovery: input.recovery,
      p_approved_at: input.approvedAt,
      p_schema: input.schema,
      p_device: input.device,
    }));
  } catch {
    return null;
  }
  if (error) {
    if (isNetwork(error, status)) return null;
    // The function isn't there: the migration hasn't been run on this project.
    if (["42883", "PGRST202"].includes(error.code ?? "")) return { status: "unavailable" };
    return { status: "invalid" };
  }
  const row = (Array.isArray(data) ? data[0] : data) as Row | undefined;
  const s = typeof row?.status === "string" ? row.status : "";
  if (!row || !STATUSES.has(s)) return { status: "invalid" };
  if (s === "saved") {
    const version = Number(row.version);
    if (!Number.isSafeInteger(version) || version <= input.baseVersion) return { status: "invalid" };
    return { status: "saved", version, updatedAt: typeof row.updated_at === "string" ? row.updated_at : null, schema: row.schema_version == null ? undefined : Number(row.schema_version) };
  }
  if (s === "replayed") {
    const ops = (row.detail as { operations?: { version?: unknown }[] } | null)?.operations;
    const v = Number(ops?.[0]?.version);
    return { status: "replayed", version: Number.isSafeInteger(v) ? v : null };
  }
  return { status: s as Exclude<CommitOutcome["status"], "saved" | "replayed" | "invalid" | "unavailable" | "unconfirmed"> };
}

/** Sends one Echo save, again when no answer came, and says how it ended. Never throws. */
export async function commitEcho(client: SupabaseClient, input: CommitInput, options: { delays?: readonly number[]; sleep?: (ms: number) => Promise<void> } = {}): Promise<CommitAnswer> {
  const delays = options.delays ?? COMMIT_RETRY_DELAYS_MS;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  for (let attempt = 0; ; attempt++) {
    const answer = await commitOnce(client, input);
    if (answer) return answer;
    if (attempt >= delays.length) return { status: "unconfirmed" };
    await sleep(delays[attempt]);
  }
}

/** Where each kind of record key lives in a snapshot. */
const COLLECTION: Record<string, string> = {
  journal: "journal",
  life: "lifeLog",
  plan: "plans",
  goal: "goals",
  habit: "habits",
  book: "books",
  revision: "revisions",
  subject: "subjects",
  mock: "mocks",
  mistake: "mistakes",
  ca: "currentAffairs",
  review: "reviews",
  link: "topicLinks",
  diary: "reflections",
};

/** chronicle_records' answer as a state the read-back reads: each record in its own collection. */
export function recordsAsState(records: Record<string, unknown>): RecordSource & { reflections?: Reflection[] } {
  const out: Record<string, unknown[]> = {};
  const aliases: { id: string }[] = [];
  const put = (collection: string, value: unknown) => {
    if (!value || typeof value !== "object") return;
    const list = (out[collection] ??= []);
    const id = (value as { id?: unknown }).id;
    if (typeof id === "string" && list.some((x) => (x as { id?: unknown }).id === id)) return;
    list.push(value);
  };
  for (const [key, value] of Object.entries(records)) {
    if (value === null || value === undefined) continue;
    if (key === "habits:*") {
      if (Array.isArray(value)) for (const h of value) put("habits", h);
      continue;
    }
    const kind = key.slice(0, key.indexOf(":"));
    if (kind === "alias") {
      if (typeof value === "object") aliases.push(value as { id: string });
      continue;
    }
    const collection = COLLECTION[kind];
    if (collection) put(collection, value);
  }
  return { ...(out as RecordSource), ...(aliases.length ? { profile: { echo: { aliases } } } : {}) } as RecordSource & { reflections?: Reflection[] };
}

/** The cloud's copy of the records named, or null when it couldn't be read. */
export async function readRecords(client: SupabaseClient, accountId: string, keys: readonly string[]): Promise<(RecordSource & { reflections?: Reflection[] }) | null> {
  const answer = await chronicleRecords(client, accountId, keys);
  return answer.ok ? recordsAsState(answer.records) : null;
}
