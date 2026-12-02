"use client";

import { useState } from "react";
import { ScrollText, Undo2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { Field, Textarea } from "@/components/ui/form";
import { ErrorPanel, LoadingRows, Pager } from "@/components/admin/ui";
import { useAdminActor } from "@/components/admin/admin-context";
import { adminApi, toApiError, useAdmin } from "@/lib/platform/client";
import type { DgAccount, DgOverview, DgRecovery, Paged } from "@/lib/data-guardian/types";
import { Dual, Fact, Notice } from "@/components/admin/data-guardian/dg-ui";
import { FreshSignIn, STATUS_LABEL } from "@/components/admin/data-guardian/recovery-parts";

const LIMIT = 20;
const MODE = { account: "Account recovery", missing: "Missing snapshot", rollback: "Rollback" } as const;

export default function RecoveryAuditPage() {
  const [offset, setOffset] = useState(0);
  const list = useAdmin<Paged<DgRecovery>>(`data-guardian/recoveries?limit=${LIMIT}&offset=${offset}`);
  const overview = useAdmin<DgOverview>("data-guardian/overview");
  const [undo, setUndo] = useState<DgRecovery | null>(null);

  return (
    <div className="space-y-4">
      <p className="text-sm text-paper/65">Every preview, recovery, failure and rollback, with who, why, from which backup and the versions before and after. Content is never recorded. Each one also writes an entry in the Audit log.</p>
      {list.error && <ErrorPanel error={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && <LoadingRows rows={4} />}
      {list.data?.items.length === 0 && <EmptyState icon={<ScrollText className="h-5 w-5" />} title="No recovery operations yet" />}
      {list.data?.items.map((r) => (
        <Card key={r.id} className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_LABEL[r.status].tone}>{STATUS_LABEL[r.status].label}</Badge>
            <span className="text-sm font-semibold text-paper">{MODE[r.mode]}</span>
            <span className="text-xs text-paper/50"><Dual at={r.executedAt ?? r.createdAt} /></span>
            {r.rolledBack && <Badge tone="warning">Rolled back</Badge>}
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <Fact label="Account" mono>{r.targetUser}</Fact>
            <Fact label="By">{r.actorEmail ?? r.actorId}</Fact>
            <Fact label="Backup" mono>{r.backupId ?? "–"}</Fact>
            <Fact label="Versions">{r.previousVersion ?? (r.mode === "missing" ? "none" : r.expectedVersion)} → {r.resultingVersion ?? "–"}</Fact>
            <Fact label="Request id" mono>{r.id}</Fact>
            <Fact label="Incident">{r.incidentId ?? "–"}</Fact>
            <Fact label="Pre-restore copy">{r.safetyHistoryId ? `#${r.safetyHistoryId}${r.safetyCopyAvailable ? "" : " (pruned)"}` : "–"}</Fact>
            <Fact label="Read-back">{r.verified === true ? "Identical" : r.verified === false ? "Mismatch" : "–"}</Fact>
          </dl>
          <p className="text-xs text-paper/60">“{r.reason}”{r.failure ? ` · ${r.failure}` : ""}{r.rollbackOf ? ` · undoes ${r.rollbackOf}` : ""}</p>
          {r.status === "executed" && r.mode === "account" && !r.rolledBack && (
            r.safetyCopyAvailable
              ? <Button size="sm" variant="outline" onClick={() => setUndo(r)} disabled={!overview.data?.trust.recoveryEnabled}><Undo2 className="h-3.5 w-3.5" aria-hidden /> Roll back</Button>
              : <p className="text-xs text-warning">The pre-restore copy has been pruned by newer copies, so this can&apos;t be rolled back here. The student&apos;s own recovery copies may still help.</p>
          )}
        </Card>
      ))}
      {list.data && <Pager total={list.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />}
      {undo && <RollbackDialog recovery={undo} onClose={() => { setUndo(null); list.reload(); }} />}
    </div>
  );
}

function RollbackDialog({ recovery, onClose }: { recovery: DgRecovery; onClose: () => void }) {
  const { actor } = useAdminActor();
  const [reason, setReason] = useState("");
  const [fresh, setFresh] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "danger" | "positive"; text: string } | null>(null);
  async function go() {
    setBusy(true);
    setMsg(null);
    try {
      // The version the account has now: if it changed since, the rollback refuses rather than lose that work.
      const a = await adminApi.get<DgAccount>(`data-guardian/account?q=${recovery.targetUser}`);
      if (!a.snapshot) throw new Error("The account has no snapshot now.");
      const r = await adminApi.post<{ status: string; currentVersion?: number; resultingVersion?: number }>(`data-guardian/recovery/${recovery.id}/rollback`, { reason: reason.trim(), expectedVersion: a.snapshot.version });
      setMsg(r.status === "rolled_back"
        ? { tone: "positive", text: `Rolled back and read back (version ${r.resultingVersion}).` }
        : { tone: "danger", text: "The account changed since the recovery. Nothing was changed; review it first in Account recovery." });
    } catch (e) {
      setMsg({ tone: "danger", text: e instanceof Error && !("status" in e) ? e.message : toApiError(e).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open onClose={() => !busy && onClose()} title="Roll back this recovery?" description="The account goes back to its pre-restore copy, under the same checks as a recovery: the current data is kept as a copy first, and nothing changed since is overwritten." className="sm:max-w-lg"
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Close</Button><Button variant="danger" onClick={() => void go()} disabled={busy || !fresh || reason.trim().length < 10}>Roll back</Button></>}>
      <div className="space-y-3">
        <Field label="Reason" hint="At least 10 characters"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></Field>
        <FreshSignIn email={actor.email} onDone={() => setFresh(true)} />
        {msg && <Notice tone={msg.tone} title={msg.tone === "positive" ? "Done" : "Not rolled back"}>{msg.text}</Notice>}
      </div>
    </Modal>
  );
}
