import type { SupabaseClient } from "@supabase/supabase-js";
import { hashText } from "@/lib/echo/hash";
import { STORE_VERSION } from "@/lib/store";
import type { Snapshot } from "@/lib/sync/engine";
import { MemoryCloud } from "./cloud";
import { malformed, outsideScope, type Operation } from "./commit-scope";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — an in-memory account server for the release tests
   The sync engine's row (MemoryCloud), with echo_commit and
   chronicle_records over the same row, by the rules the migration
   gives them (supabase/migrations/20261227120000_echo_focus_release.sql,
   proven in Postgres by supabase/tests/echo_release.sql): operations in
   Echo's own forms, replay before the switches (a batch only partly
   saved before is a conflict), the switches, the account's own
   recovery count, an approval within a day of the server's clock, what
   the snapshot may change (commit-scope.ts), the version check, and
   receipts written with the save. And a client in front of it whose
   answers can be lost after the server acted, as a dropped connection
   loses them.
   ════════════════════════════════════════════════════════════════ */

export const REAL = "5f0c7a3e-9b1d-4c2e-8f6a-1d2b3c4d5e6f";

/** An operation as another device's Echo would send it, from a label. */
export function operationFrom(label: string, key: string, fingerprint = "absent"): Operation {
  return { id: hashText(`op:${label}`), batch: `eb_${hashText(`batch:${label}`)}`, key, fingerprint };
}

const DAY_MS = 86_400_000;

/** What PostgREST answers when the function raises invalid_parameter_value. */
export class InvalidParameter extends Error {
  readonly code = "22023";
}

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

  /** The server's clock, for the approval's time: the tests' devices set it to their own. */
  serverNow: () => number = () => Date.now();

  echoCommit(args: Row): Row {
    this.commits++;
    this.sentCommits.push(JSON.parse(JSON.stringify(args)));
    if (args.p_source !== "typed" && args.p_source !== "voice") throw new InvalidParameter("unknown Echo source");
    const problem = malformed(args.p_operations);
    if (problem) throw new InvalidParameter(problem);
    if (!this.row) return { status: "missing", version: 0 };
    const ops = args.p_operations as Operation[];
    const done = ops.filter((o) => this.receipts.has(o.id)).map((o) => ({ id: o.id, version: this.receipts.get(o.id)!.version }));
    if (done.length === ops.length) return { status: "replayed", version: this.row.version, detail: { operations: done } };
    if (done.length) return { status: "conflict", version: this.row.version, detail: { replayed: done } };
    const f = this.features();
    if (!f.echo.execution || !(args.p_source === "typed" ? f.echo.typed : f.echo.voice)) return { status: "disabled", version: this.row.version };
    if (args.p_recovery == null || Number(args.p_recovery) !== this.recovery) return { status: "recovered", version: this.row.version, detail: { recovery: this.recovery } };
    const approvedAt = typeof args.p_approved_at === "string" ? Date.parse(args.p_approved_at) : NaN;
    if (!Number.isFinite(approvedAt) || Math.abs(approvedAt - this.serverNow()) > DAY_MS) return { status: "expired", version: this.row.version };
    if (this.row.version !== args.p_base_version) return { status: "conflict", version: this.row.version };
    const outside = outsideScope(this.row.data as unknown as Row, args.p_data as Row, ops);
    if (outside.length) return { status: "out_of_scope", version: this.row.version, detail: { keys: outside } };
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

  /** Another device's Echo save: the same server function, from its own copy, approved just now. */
  commitFrom(device: string, data: Snapshot, baseVersion: number, operations: Operation[], recovery = this.recovery): Row {
    return this.echoCommit({ p_data: data, p_base_version: baseVersion, p_operations: operations, p_source: "typed", p_device: device, p_recovery: recovery, p_approved_at: new Date(this.serverNow()).toISOString() });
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
        let row: Row;
        try {
          row = cloud.echoCommit(args);
        } catch (e) {
          if (e instanceof InvalidParameter) return { data: null, error: { code: e.code, message: e.message }, status: 400 };
          throw e;
        }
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
