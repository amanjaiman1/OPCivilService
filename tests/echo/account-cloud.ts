import type { SupabaseClient } from "@supabase/supabase-js";
import { STORE_VERSION } from "@/lib/store";
import type { Snapshot } from "@/lib/sync/engine";
import { MemoryCloud } from "./cloud";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — an in-memory account server for the release tests
   The sync engine's row (MemoryCloud), with echo_commit and
   chronicle_records over the same row, by the rules the migration
   gives them (supabase/migrations/20261227120000_echo_focus_release.sql,
   proven in Postgres by supabase/tests/echo_release.sql): replay before
   the switches, the switches, the recovery count, the version check,
   receipts written with the save. And a client in front of it whose
   answers can be lost after the server acted, as a dropped connection
   loses them.
   ════════════════════════════════════════════════════════════════ */

export const REAL = "5f0c7a3e-9b1d-4c2e-8f6a-1d2b3c4d5e6f";

type Row = Record<string, unknown>;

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
  diary: "reflections",
};

export class EchoCloud extends MemoryCloud {
  receipts = new Map<string, { version: number; source: string }>();
  controls = { workspace: true, typed: true, voice: false, execution: true };
  recovery = 0;
  /** echo_commit calls that reached the server, and the ones that saved. */
  commits = 0;
  saved = 0;
  reads: string[][] = [];

  /** The account's controls as platform_my_features answers them. */
  features() {
    const c = this.controls;
    return { focus: true, echo: { workspace: c.workspace, typed: c.workspace && c.typed, voice: c.workspace && c.voice, execution: c.workspace && c.execution }, recovery: this.recovery };
  }

  /** Every echo_commit request as it arrived. */
  sentCommits: Row[] = [];

  echoCommit(args: Row): Row {
    this.commits++;
    this.sentCommits.push(JSON.parse(JSON.stringify(args)));
    if (!this.row) return { status: "missing", version: 0 };
    const ops = args.p_operations as { id: string }[];
    const done = ops.filter((o) => this.receipts.has(o.id));
    if (done.length) return { status: "replayed", version: this.row.version, detail: { operations: done.map((o) => ({ id: o.id, version: this.receipts.get(o.id)!.version })) } };
    const f = this.features();
    if (!f.echo.execution || !(args.p_source === "typed" ? f.echo.typed : f.echo.voice)) return { status: "disabled", version: this.row.version };
    if (this.recovery > Number(args.p_recovery ?? 0)) return { status: "recovered", version: this.row.version, detail: { recovery: this.recovery } };
    if (this.row.version !== args.p_base_version) return { status: "conflict", version: this.row.version };
    this.row = { data: structuredClone(args.p_data as Snapshot), version: this.row.version + 1, updatedAt: new Date(Date.parse(this.row.updatedAt) + 1000).toISOString() };
    for (const o of ops) this.receipts.set(o.id, { version: this.row.version, source: String(args.p_source) });
    this.saved++;
    return { status: "saved", version: this.row.version, updated_at: this.row.updatedAt, schema_version: STORE_VERSION };
  }

  /** chronicle_records: the records named, from the row, and nothing else. */
  records(keys: string[]): Row {
    this.reads.push([...keys]);
    const data = (this.row?.data ?? {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of keys) {
      const kind = k.slice(0, k.indexOf(":"));
      const id = k.slice(kind.length + 1);
      const list = (name: string) => (Array.isArray(data[name]) ? (data[name] as Row[]) : []);
      if (kind === "habits" && id === "*") out[k] = list("habits");
      else if (kind === "alias") out[k] = (((data.profile as Row)?.echo as Row)?.aliases as Row[] | undefined)?.find((a) => a.id === id) ?? null;
      else if (kind === "link") {
        const [a, b] = id.split("|");
        out[k] = list("topicLinks").find((l) => (l.source === a && l.target === b) || (l.source === b && l.target === a)) ?? null;
      } else {
        const field = kind === "journal" || kind === "life" ? "date" : "id";
        out[k] = list(COLLECTION[kind]).find((r) => r[field] === id) ?? null;
      }
    }
    return { version: this.row?.version ?? null, records: JSON.parse(JSON.stringify(out)) };
  }

  /** Another device's Echo save: the same server function, from its own copy. */
  commitFrom(device: string, data: Snapshot, baseVersion: number, operations: { id: string; batch: string; key: string; fingerprint: string }[], recovery = this.recovery): Row {
    return this.echoCommit({ p_data: data, p_base_version: baseVersion, p_operations: operations, p_source: "typed", p_device: device, p_recovery: recovery });
  }

  /** The account restored from a backup: the data back to `data`, the recovery count up. */
  restore(data: Snapshot): void {
    if (!this.row) return;
    this.row = { data: structuredClone(data), version: this.row.version + 1, updatedAt: new Date(Date.parse(this.row.updatedAt) + 1000).toISOString() };
    this.recovery++;
  }
}

/**
 * A Supabase client for the account, in front of the cloud. `lose`: the next
 * that many echo_commit answers never arrive, though the server acted.
 */
export function accountClient(cloud: EchoCloud, opts: { lose?: number; signedInAs?: string } = {}): SupabaseClient & { lose: number } {
  const client = {
    lose: opts.lose ?? 0,
    auth: { getSession: async () => ({ data: { session: { user: { id: opts.signedInAs ?? REAL } } } }) },
    rpc: async (name: string, args: Row) => {
      if (name === "echo_commit") {
        const row = cloud.echoCommit(args);
        if (client.lose > 0) {
          client.lose--;
          return { data: null, error: { message: "TypeError: fetch failed" }, status: 0 };
        }
        return { data: [JSON.parse(JSON.stringify(row))], error: null, status: 200 };
      }
      if (name === "chronicle_records") return { data: cloud.records(args.p_keys as string[]), error: null, status: 200 };
      if (name === "platform_my_features") return { data: cloud.features(), error: null, status: 200 };
      return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}` }, status: 404 };
    },
  };
  return client as unknown as SupabaseClient & { lose: number };
}
