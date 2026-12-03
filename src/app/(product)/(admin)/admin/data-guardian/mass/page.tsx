"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, FileUp, Pause, PlayCircle, ScanSearch, XCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { ErrorPanel, LoadingRows } from "@/components/admin/ui";
import { useAdminActor } from "@/components/admin/admin-context";
import { adminApi, toApiError, useAdmin } from "@/lib/platform/client";
import { splitRecoveryFile } from "@/lib/data-guardian/formats";
import type { DgOverview, DgRecovery } from "@/lib/data-guardian/types";
import { Dual, Notice } from "@/components/admin/data-guardian/dg-ui";
import { FreshSignIn } from "@/components/admin/data-guardian/recovery-parts";
import { cn } from "@/lib/utils";
import { ThreeBody } from "@/components/ui/loaders";

type Klass = "healthy" | "snapshot_missing" | "suspected_corrupt" | "newer_data" | "identity_missing" | "never_synced" | "invalid";
type Inventory = {
  database: { accounts: number; snapshots: number; missing: { userId: string; email: string | null; initializedAt: string }[]; blank: { userId: string; version: number; updatedAt: string }[] };
  accounts: { userId: string; email: string | null; class: Klass; backupVersion: number | null; currentVersion: number | null; backupUpdatedAt: string | null; currentUpdatedAt: string | null }[] | null;
};
const CLASS: Record<Klass, { label: string; tone: "positive" | "warning" | "danger" | "default"; action: string }> = {
  healthy: { label: "Healthy", tone: "positive", action: "Leave alone" },
  snapshot_missing: { label: "Snapshot missing", tone: "danger", action: "Restore (missing-snapshot mode)" },
  suspected_corrupt: { label: "Suspected corrupt", tone: "warning", action: "Investigate, then Account recovery one by one" },
  newer_data: { label: "Newer data now", tone: "default", action: "Leave alone: the student worked since" },
  identity_missing: { label: "Identity missing", tone: "danger", action: "Stop: deleted or lost account. Never reassigned" },
  never_synced: { label: "Never synced", tone: "default", action: "Nothing to restore over: investigate" },
  invalid: { label: "Unreadable entry", tone: "warning", action: "Check the index file" },
};

type Item = { name: string; text: string; accountId: string; planId: string; state: "waiting" | "previewed" | "restored" | "skipped" | "failed"; detail?: string; recoveryId?: string };

export default function MassRecoveryPage() {
  const { actor } = useAdminActor();
  const overview = useAdmin<DgOverview>("data-guardian/overview");
  const enabled = overview.data?.trust.massRecoveryEnabled ?? false;
  const [inv, setInv] = useState<Inventory | null>(null);
  const [invError, setInvError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [incident, setIncident] = useState("");
  const [reason, setReason] = useState("");
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [typed, setTyped] = useState("");

  async function scan(accounts?: unknown[]) {
    setScanning(true);
    setInvError(null);
    try {
      setInv(await adminApi.post<Inventory>("data-guardian/inventory", accounts ? { accounts } : {}));
    } catch (e) {
      setInvError(toApiError(e).message);
    } finally {
      setScanning(false);
    }
  }

  async function loadIndex(f: File) {
    try {
      const j = JSON.parse(await f.text()) as { accounts?: unknown[] };
      if (!Array.isArray(j.accounts)) throw new Error();
      await scan(j.accounts);
    } catch {
      setInvError("That isn't the index.json the local utility writes next to the recovered files.");
    }
  }

  const missing = useMemo(() => new Set([...(inv?.database.missing ?? []).map((m) => m.userId), ...(inv?.accounts ?? []).filter((a) => a.class === "snapshot_missing").map((a) => a.userId)]), [inv]);
  const tally = useMemo(() => {
    const t: Partial<Record<Klass, number>> = {};
    for (const a of inv?.accounts ?? []) t[a.class] = (t[a.class] ?? 0) + 1;
    return t;
  }, [inv]);

  async function addFiles(files: FileList) {
    const next: Item[] = [...items];
    for (const f of Array.from(files)) {
      const text = await f.text();
      const r = splitRecoveryFile(text);
      if (!r.ok) {
        next.push({ name: f.name, text: "", accountId: "?", planId: "?", state: "skipped", detail: r.error });
        continue;
      }
      if (next.some((i) => i.planId === r.value.plan.planId)) continue;
      const out: Item = { name: f.name, text, accountId: r.value.plan.accountId, planId: r.value.plan.planId, state: "waiting" };
      if (r.value.plan.operation !== "restore_missing") Object.assign(out, { state: "skipped", detail: "Replaces existing data: mass recovery only restores missing snapshots. Use Account recovery." });
      else if (inv && !missing.has(r.value.plan.accountId)) Object.assign(out, { state: "skipped", detail: "This account isn't missing its snapshot in the latest inventory. Existing data is never touched here." });
      next.push(out);
    }
    setItems(next);
  }

  /** One account: preview (or resume an earlier one by plan id), then execute. Each is isolated. */
  async function runOne(item: Item, execute: boolean): Promise<Item> {
    try {
      let rec = await adminApi.get<DgRecovery | null>(`data-guardian/recovery/by-plan?plan=${item.planId}`);
      if (rec?.status === "executed") return { ...item, state: "restored", detail: `Already restored (version ${rec.resultingVersion})`, recoveryId: rec.id };
      if (rec && rec.status !== "planned") return { ...item, state: "failed", detail: `This plan was used before and is ${rec.status}. Make a new plan for this account.` };
      if (!rec) rec = await adminApi.post<DgRecovery>("data-guardian/recovery/prepare", { file: item.text, reason, incidentId: incident });
      if (!execute) return { ...item, state: "previewed", recoveryId: rec.id, detail: `${rec.counts.recovered?.journal ?? 0} journal entries would return` };
      const done = await adminApi.post<{ status: string; resultingVersion?: number }>(`data-guardian/recovery/${rec.id}/execute`, { file: item.text, confirmAccount: item.accountId, batch: true });
      if (done.status === "restored" || done.status === "already_executed") return { ...item, state: "restored", recoveryId: rec.id, detail: `Restored as version ${done.resultingVersion}` };
      return { ...item, state: "skipped", recoveryId: rec.id, detail: done.status === "changed" ? "A snapshot appeared meanwhile: left untouched" : `Not applied: ${done.status}` };
    } catch (e) {
      const err = toApiError(e);
      if (err.code === "reauthenticate") throw err;
      return { ...item, state: "failed", detail: err.message };
    }
  }

  async function run(execute: boolean) {
    setRunning(true);
    setPaused(false);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.state === "restored" || it.state === "skipped" || (!execute && it.state === "previewed")) continue;
      try {
        const out = await runOne(it, execute);
        setItems((list) => list.map((x, n) => (n === i ? out : x)));
      } catch {
        setPaused(true);
        setFresh(false);
        break;
      }
    }
    setRunning(false);
    if (execute) void scan();
  }

  const todo = items.filter((i) => i.state === "waiting" || i.state === "previewed").length;
  const ready = reason.trim().length >= 10 && /^[A-Za-z0-9._-]{3,40}$/.test(incident.trim());
  const confirmWord = `RESTORE ${todo}`;

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-5">
        <h2 className="flex items-center gap-2 font-semibold text-paper"><ScanSearch className="h-4 w-4 text-accent" aria-hidden /> 1. Recovery inventory</h2>
        <p className="text-sm text-paper/65">What the database can tell on its own: accounts whose snapshot existed and is gone, and blank snapshots where a fuller copy was kept. Add the <code>index.json</code> the local utility wrote to compare every account in a backup.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void scan()} disabled={scanning} aria-busy={scanning || undefined}>{scanning ? <ThreeBody size="inline" /> : null} Scan the database</Button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line px-3.5 text-xs font-medium text-paper/75 hover:border-paper/30">
            <FileUp className="h-3.5 w-3.5" aria-hidden /> Compare with index.json
            <input type="file" accept=".json,application/json" className="hidden" onChange={(e) => e.target.files?.[0] && void loadIndex(e.target.files[0])} />
          </label>
        </div>
        {invError && <Notice tone="danger" title="Inventory failed">{invError}</Notice>}
        {scanning && !inv && <LoadingRows rows={2} />}
        {inv && (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-xl border border-line p-3"><p className="text-xs text-paper/55">Accounts</p><p className="tabular text-lg font-semibold text-paper">{inv.database.accounts}</p></div>
              <div className="rounded-xl border border-line p-3"><p className="text-xs text-paper/55">Snapshots</p><p className="tabular text-lg font-semibold text-paper">{inv.database.snapshots}</p></div>
              <div className={cn("rounded-xl border p-3", inv.database.missing.length ? "border-danger/30" : "border-line")}><p className="text-xs text-paper/55">Missing snapshots</p><p className="tabular text-lg font-semibold text-paper">{inv.database.missing.length}</p></div>
            </div>
            {inv.database.missing.length > 0 && (
              <div className="max-h-48 space-y-1 overflow-y-auto text-xs">
                {inv.database.missing.map((m) => <p key={m.userId} className="font-mono text-paper/70">{m.userId} <span className="font-sans text-paper/45">{m.email} · had a snapshot since <Dual at={m.initializedAt} compact /></span></p>)}
              </div>
            )}
            {inv.database.blank.length > 0 && <Notice tone="warning" title={`${inv.database.blank.length} blank snapshot(s) with fuller recovery copies`}>Recover these one at a time in Account recovery, after checking with the student.</Notice>}
            {inv.accounts && (
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(CLASS) as Klass[]).filter((k) => tally[k]).map((k) => <Badge key={k} tone={CLASS[k].tone}>{CLASS[k].label}: {tally[k]}</Badge>)}
              </div>
            )}
            {inv.accounts && (
              <div className="max-h-72 overflow-auto">
                <table className="w-full min-w-[640px] text-xs">
                  <thead className="text-paper/50"><tr className="border-b border-line"><th className="py-1.5 text-left font-medium">Account</th><th className="text-left font-medium">State</th><th className="text-left font-medium">What to do</th></tr></thead>
                  <tbody>{inv.accounts.map((a, n) => (
                    <tr key={`${a.userId}-${n}`} className="border-b border-line/40"><td className="py-1.5 font-mono text-paper/70">{a.userId}</td><td><Badge tone={CLASS[a.class].tone}>{CLASS[a.class].label}</Badge></td><td className="text-paper/60">{CLASS[a.class].action}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Card>

      <Card className="space-y-3 p-5">
        <h2 className="font-semibold text-paper">2. Restore missing snapshots</h2>
        <Notice title="Scope: missing snapshots only">
          Accounts that have a snapshot now are never touched here; replacing data goes through Account recovery, one account at a time. Accounts whose identity is gone are stopped, never reassigned. Each account needs its own signed recovery file (<code>dg recover --plan --missing-only</code>, Data Guardian 0.3).
        </Notice>
        {!enabled && <Notice tone="warning" title="Mass recovery execution is off on this server">Dry runs work. Executing needs DATA_GUARDIAN_RECOVERY_ENABLED and DATA_GUARDIAN_MASS_RECOVERY_ENABLED, after the owner has rehearsed on a disposable database (docs/DISASTER_RECOVERY_RUNBOOK.md).</Notice>}
        <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
          <Field label="Incident id" hint="Required. Letters, digits, . _ -"><Input value={incident} onChange={(e) => setIncident(e.target.value)} maxLength={40} placeholder="INC-2026-002" /></Field>
          <Field label="Reason" hint="At least 10 characters, for every account's audit entry"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></Field>
        </div>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line px-4 py-3 text-sm text-paper/70 hover:border-paper/30">
          <FileUp className="h-4 w-4" aria-hidden /> Add signed recovery files (several at once)
          <input type="file" multiple accept=".json,application/json" className="hidden" onChange={(e) => e.target.files && void addFiles(e.target.files)} />
        </label>
        {items.length > 0 && (
          <ul className="max-h-80 space-y-1 overflow-y-auto">
            {items.map((i) => (
              <li key={`${i.planId}-${i.name}`} className="flex items-start gap-2 rounded-xl border border-line px-3 py-2 text-xs">
                {i.state === "restored" ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-positive" aria-hidden /> : i.state === "failed" ? <XCircle className="mt-0.5 h-3.5 w-3.5 text-danger" aria-hidden /> : <span className="mt-1 h-2 w-2 rounded-full bg-paper/30" aria-hidden />}
                <div className="min-w-0"><p className="font-mono text-paper/75">{i.accountId}</p><p className="text-paper/50">{i.state}{i.detail ? ` · ${i.detail}` : ""}</p></div>
              </li>
            ))}
          </ul>
        )}
        {paused && <Notice tone="warning" title="Paused: confirm it's you again">The sign-in is older than ten minutes. Confirm below and run again; finished accounts are skipped (each plan is used once).</Notice>}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => void run(false)} disabled={!ready || running || !todo}><PlayCircle className="h-4 w-4" aria-hidden /> Dry run (preview each)</Button>
        </div>
        {enabled && todo > 0 && (
          <div className="space-y-3 rounded-2xl border border-danger/25 p-4">
            <FreshSignIn email={actor.email} onDone={() => setFresh(true)} />
            <Field label={`Type ${confirmWord} to restore ${todo} missing snapshot(s)`}><Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></Field>
            <Button variant="danger" onClick={() => void run(true)} disabled={!ready || running || !fresh || typed.trim() !== confirmWord}>
              {running ? <Pause className="h-4 w-4" aria-hidden /> : null} Restore missing snapshots
            </Button>
          </div>
        )}
        {overview.error && <ErrorPanel error={overview.error} onRetry={overview.reload} />}
      </Card>
    </div>
  );
}
