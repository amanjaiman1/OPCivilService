"use client";

import { useEffect, useState } from "react";
import { History, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { Input, Select } from "@/components/ui/form";
import { ErrorPanel, LoadingRows, Pager, SearchBox } from "@/components/admin/ui";
import { useAdmin } from "@/lib/platform/client";
import type { DgBackup, DgRecovery, Paged } from "@/lib/data-guardian/types";
import { CommandBlock, Dual, Fact, VerificationLadder, bytes } from "@/components/admin/data-guardian/dg-ui";

const LIMIT = 20;
type Detail = DgBackup & { reports: { kind: string; sentAt: string; receivedAt: string; errorCode: string | null }[]; recoveries: DgRecovery[]; commands: Record<string, string> };

function stateOf(b: DgBackup): { label: string; tone: "positive" | "warning" | "default" } {
  if (b.decryptionVerifiedAt) return { label: "Decrypted by owner", tone: "positive" };
  if (b.packageVerifiedAt || b.uploadVerifiedAt) return { label: "Encrypted file verified", tone: "positive" };
  return { label: "Signature only", tone: "warning" };
}

export default function BackupHistoryPage() {
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("newest");
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    if (id) setOpen(id);
  }, []);
  const params = new URLSearchParams({ q, status, sort, limit: String(LIMIT), offset: String(offset), ...(from ? { from } : {}), ...(to ? { to } : {}) });
  const list = useAdmin<Paged<DgBackup>>(`data-guardian/backups?${params}`);
  const detail = useAdmin<Detail>(open ? `data-guardian/backup?id=${encodeURIComponent(open)}` : null);
  const reset = (fn: () => void) => { fn(); setOffset(0); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <SearchBox value={q} onChange={(v) => reset(() => setQ(v))} placeholder="Search backup id" label="Search backup id" />
        <label className="space-y-1 text-xs text-paper/65">From<Input type="date" value={from} onChange={(e) => reset(() => setFrom(e.target.value))} /></label>
        <label className="space-y-1 text-xs text-paper/65">To<Input type="date" value={to} onChange={(e) => reset(() => setTo(e.target.value))} /></label>
        <label className="space-y-1 text-xs text-paper/65">Status
          <Select value={status} onChange={(e) => reset(() => setStatus(e.target.value))}>
            <option value="all">All</option><option value="decrypted">Decrypted by owner</option>
            <option value="package_verified">Encrypted file verified</option><option value="unverified">Signature only</option>
          </Select>
        </label>
        <label className="space-y-1 text-xs text-paper/65">Sort
          <Select value={sort} onChange={(e) => reset(() => setSort(e.target.value))}>
            <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
            <option value="accounts">Most accounts</option><option value="size">Largest</option>
          </Select>
        </label>
      </div>

      {open && (
        <Card className="space-y-4 border-accent/25 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-paper">Backup details</h2>
              <p className="font-mono text-xs text-paper/60">{open}</p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setOpen(null)} aria-label="Close details"><X className="h-3.5 w-3.5" aria-hidden /></Button>
          </div>
          {detail.error && <ErrorPanel error={detail.error} onRetry={detail.reload} />}
          {detail.loading && !detail.data && <LoadingRows rows={2} />}
          {detail.data && (
            <>
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Fact label="Created"><Dual at={detail.data.createdAt} /></Fact>
                <Fact label="Accounts">{detail.data.accountCount.toLocaleString("en-IN")}</Fact>
                <Fact label="Encrypted size">{bytes(detail.data.encryptedBytes)}</Fact>
                <Fact label="Source">{detail.data.sourceLabel} · tool {detail.data.toolVersion ?? "?"}</Fact>
                <Fact label="Format">manifest v{detail.data.manifestVersion} · content v{detail.data.formatVersion}</Fact>
                <Fact label="Encryption">age {detail.data.encryption.ageVersion} · {(detail.data.encryption.stanzaTypes ?? []).join(", ")}</Fact>
                <Fact label="Manifest digest" mono>{detail.data.manifestSha256}</Fact>
                <Fact label="Encrypted file SHA-256" mono>{detail.data.encryptedSha256}</Fact>
              </dl>
              <VerificationLadder backup={detail.data} restoredAt={detail.data.recoveries.find((r) => r.status === "executed" && r.verified)?.executedAt} />
              <div className="grid gap-3 lg:grid-cols-2">
                {detail.data.commands.download && <CommandBlock label="Download its three files (Mac, Data Guardian folder)" command={detail.data.commands.download} />}
                {detail.data.commands.verify && <CommandBlock label="Verify and decrypt in memory" command={detail.data.commands.verify} />}
              </div>
              {detail.data.reports.length > 0 && (
                <div className="space-y-1 text-xs text-paper/60">
                  <p className="font-semibold text-paper/75">Signed reports</p>
                  {detail.data.reports.map((r, i) => <p key={i}>{r.kind.replace(/_/g, " ")} · <Dual at={r.sentAt} compact />{r.errorCode ? ` · ${r.errorCode}` : ""}</p>)}
                </div>
              )}
            </>
          )}
        </Card>
      )}

      {list.error && <ErrorPanel error={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && <LoadingRows rows={5} />}
      {list.data && list.data.items.length === 0 && (
        <EmptyState icon={<History className="h-5 w-5" />} title="No backups match" description="Backups appear here once their signed manifest is verified: by import, or by the worker's signed report." />
      )}
      {list.data && list.data.items.length > 0 && (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-line text-[0.7rem] uppercase tracking-wide text-paper/50">
                <tr><th className="px-4 py-2.5 font-medium">Backup</th><th className="px-4 py-2.5 font-medium">Created</th><th className="px-4 py-2.5 text-right font-medium">Accounts</th><th className="px-4 py-2.5 text-right font-medium">Size</th><th className="px-4 py-2.5 font-medium">Verification</th><th className="px-4 py-2.5" /></tr>
              </thead>
              <tbody>
                {list.data.items.map((b) => {
                  const s = stateOf(b);
                  return (
                    <tr key={b.backupId} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-3 font-mono text-[0.72rem] text-paper/80">{b.backupId}</td>
                      <td className="px-4 py-3 text-xs text-paper/70"><Dual at={b.createdAt} /></td>
                      <td className="tabular px-4 py-3 text-right">{b.accountCount.toLocaleString("en-IN")}</td>
                      <td className="tabular px-4 py-3 text-right text-paper/70">{bytes(b.encryptedBytes)}</td>
                      <td className="px-4 py-3"><div className="flex flex-wrap gap-1"><Badge tone={s.tone}>{s.label}</Badge>{b.postQuantum && <Badge>Post-quantum</Badge>}</div></td>
                      <td className="px-4 py-3 text-right"><Button size="sm" variant="ghost" onClick={() => setOpen(b.backupId)}>Details</Button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {list.data && <Pager total={list.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />}
    </div>
  );
}
