"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, FileUp, Loader2, LifeBuoy, Search, ShieldAlert, UserRound, XCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { ErrorPanel, LoadingRows } from "@/components/admin/ui";
import { useAdminActor } from "@/components/admin/admin-context";
import { adminApi, toApiError, useAdmin } from "@/lib/platform/client";
import { ownerCommands, splitRecoveryFile } from "@/lib/data-guardian/formats";
import type { DgAccount, DgBackup, DgOverview, DgRecovery, Paged } from "@/lib/data-guardian/types";
import { CommandBlock, Dual, Fact, Notice, bytes } from "@/components/admin/data-guardian/dg-ui";
import { CountsTable, FreshSignIn, STATUS_LABEL, changeSummary } from "@/components/admin/data-guardian/recovery-parts";
import { cn } from "@/lib/utils";

const STAGES = ["Identify the account", "Choose the recovery point", "Validate the recovery file", "Preview the changes", "Approve", "Execute and verify"] as const;

export default function AccountRecoveryPage() {
  const { actor } = useAdminActor();
  const overview = useAdmin<DgOverview>("data-guardian/overview");
  const enabled = overview.data?.trust.recoveryEnabled ?? false;
  const [stage, setStage] = useState(0);
  const [query, setQuery] = useState("");
  const [account, setAccount] = useState<DgAccount | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [backupId, setBackupId] = useState<string | null>(null);
  const [fileText, setFileText] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [incident, setIncident] = useState("");
  const [preview, setPreview] = useState<(DgRecovery & { recoveryEnabled: boolean }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);
  const [typed, setTyped] = useState("");
  const [ack, setAck] = useState(false);
  const [result, setResult] = useState<(Omit<Partial<DgRecovery>, "status"> & { status: string; currentVersion?: number }) | null>(null);
  const backups = useAdmin<Paged<DgBackup>>(stage >= 1 ? "data-guardian/backups?limit=50&sort=newest" : null);

  // The approval window: past it, the preview is useless.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!preview) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [preview]);
  const secondsLeft = preview ? Math.max(0, Math.round((Date.parse(preview.expiresAt) - now) / 1000)) : 0;

  async function lookup() {
    setLooking(true);
    setLookupError(null);
    setAccount(null);
    try {
      const a = await adminApi.get<DgAccount>(`data-guardian/account?q=${encodeURIComponent(query.trim())}`);
      if (!a.found || !a.identityExists) setLookupError("No account has that exact UUID or email. Recovery needs the account's own identity: records are never moved to another account.");
      else setAccount(a);
    } catch (e) {
      setLookupError(toApiError(e).message);
    } finally {
      setLooking(false);
    }
  }

  async function chooseFile(f: File) {
    setFileProblem(null);
    setFileText(null);
    setFileName(f.name);
    if (f.size > 4_400_000) return setFileProblem("This file is larger than the Admin Center can send (4.4 MB). Use the local utility (Emergency recovery).");
    const text = await f.text();
    const parsed = splitRecoveryFile(text);
    if (!parsed.ok) return setFileProblem(parsed.error);
    if (parsed.value.plan.accountId !== account?.userId) return setFileProblem("This recovery file is for a different account than the one selected. Nothing was sent.");
    if (backupId && parsed.value.plan.backupId !== backupId) return setFileProblem(`This file was made from backup ${parsed.value.plan.backupId}, not the one you chose (${backupId}).`);
    setBackupId(parsed.value.plan.backupId);
    setFileText(text);
  }

  async function prepare() {
    if (!fileText || !account?.userId) return;
    setBusy(true);
    setError(null);
    try {
      const p = await adminApi.post<DgRecovery & { recoveryEnabled: boolean }>("data-guardian/recovery/prepare", {
        file: fileText, reason: reason.trim(), incidentId: incident.trim() || undefined, expectedAccount: account.userId,
      });
      setPreview(p);
      setStage(3);
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  }

  async function execute() {
    if (!preview || !fileText) return;
    setBusy(true);
    setError(null);
    try {
      const r = await adminApi.post<DgRecovery & { status: string }>(`data-guardian/recovery/${preview.id}/execute`, {
        file: fileText, confirmAccount: typed.trim().toLowerCase(), acknowledgeDestructive: ack,
      });
      setResult(r);
      setStage(5);
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  }

  const summary = useMemo(() => (preview ? changeSummary(preview) : null), [preview]);
  const destructive = Boolean(preview?.counts.destructive);
  const canApprove = enabled && fresh && typed.trim().toLowerCase() === account?.userId && (!destructive || ack) && secondsLeft > 0;
  const commands = account?.userId && backupId ? ownerCommands(backupId, account.userId) : {};

  return (
    <div className="space-y-4">
      <ol className="flex flex-wrap gap-1.5" aria-label="Recovery steps">
        {STAGES.map((s, i) => (
          <li key={s} className={cn("flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.7rem] font-medium", i === stage ? "border-accent/40 bg-accent/10 text-accent" : i < stage ? "border-positive/30 text-positive" : "border-line text-paper/45")}>
            {i < stage ? <CheckCircle2 className="h-3 w-3" aria-hidden /> : <span className="tabular">{i + 1}</span>} {s}
          </li>
        ))}
      </ol>

      {!enabled && (
        <Notice tone="warning" title="Recovery execution is off on this server">
          You can identify the account, validate its recovery file and preview the changes. Executing needs DATA_GUARDIAN_RECOVERY_ENABLED=true (docs/DATA_GUARDIAN_ADMIN_SETUP.md). Until then, recover through the student&apos;s own Restore from file, or the local utility.
        </Notice>
      )}

      {/* 1 — identify */}
      <Card className="space-y-3 p-5">
        <h2 className="flex items-center gap-2 font-semibold text-paper"><UserRound className="h-4 w-4 text-accent" aria-hidden /> 1. Identify the account</h2>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void lookup(); }}>
          <Field label="Exact account UUID or email" hint="The UUID is what recovery is bound to. Names are never used.">
            <Input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={254} className="min-w-[320px]" placeholder="0e000000-0000-4000-8000-… or student@example.com" />
          </Field>
          <Button type="submit" variant="outline" disabled={!query.trim() || looking}>{looking ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <Search className="h-4 w-4" aria-hidden />} Find</Button>
        </form>
        {lookupError && <Notice tone="danger" title="Not found">{lookupError}</Notice>}
        {account && (
          <div className="space-y-3 rounded-2xl border border-line p-4">
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Fact label="Account UUID (authoritative)" mono>{account.userId}</Fact>
              <Fact label="Email">{account.email ?? "–"}</Fact>
              <Fact label="Status">{account.suspended ? <Badge tone="warning">Suspended</Badge> : <Badge tone="positive">Active</Badge>}</Fact>
              <Fact label="Signed up"><Dual at={account.createdAt} compact /></Fact>
              <Fact label="Snapshot">{account.snapshot ? `version ${account.snapshot.version} · ${bytes(account.snapshot.bytes)}` : account.snapshotMissing ? <span className="text-danger">Missing (it existed before)</span> : "None ever synced"}</Fact>
              <Fact label="Last saved">{account.snapshot ? <Dual at={account.snapshot.updatedAt} compact /> : "–"}</Fact>
              <Fact label="Schema">{account.snapshot ? `v${account.snapshot.schemaVersion}` : "–"}</Fact>
              <Fact label="Server-side recovery copies">{account.historyCopies ?? 0}</Fact>
            </dl>
            {account.snapshot?.blank && <Notice tone="warning" title="The current snapshot is blank">It holds no records: a typical sign of a wiped device overwriting the cloud.</Notice>}
            {account.historyCopies ? <p className="text-xs text-paper/55">The student can also restore one of their own {account.historyCopies} recovery copies in Settings → Data → Recovery, without Data Guardian.</p> : null}
            <Button size="sm" onClick={() => setStage(Math.max(stage, 1))}>This is the account <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Button>
          </div>
        )}
      </Card>

      {/* 2 — recovery point */}
      {stage >= 1 && account && (
        <Card className="space-y-3 p-5">
          <h2 className="flex items-center gap-2 font-semibold text-paper"><LifeBuoy className="h-4 w-4 text-accent" aria-hidden /> 2. Choose the recovery point</h2>
          <p className="text-sm text-paper/65">Pick the last backup from <em>before</em> the problem started. The newest backup may already contain the damage.</p>
          {backups.loading && !backups.data && <LoadingRows rows={2} />}
          {backups.error && <ErrorPanel error={backups.error} onRetry={backups.reload} />}
          {backups.data && backups.data.items.length === 0 && <Notice title="No verified backups">Import a backup first (Import backup).</Notice>}
          <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {backups.data?.items.map((b) => (
              <label key={b.backupId} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm", backupId === b.backupId ? "border-accent/40 bg-accent/[0.06]" : "border-line hover:border-paper/25")}>
                <input type="radio" name="backup" checked={backupId === b.backupId} onChange={() => setBackupId(b.backupId)} className="accent-[rgb(var(--accent))]" />
                <span className="font-mono text-[0.72rem] text-paper/80">{b.backupId}</span>
                <span className="text-xs text-paper/55"><Dual at={b.createdAt} compact /></span>
                <span className="ml-auto text-xs text-paper/55">{b.accountCount} accounts</span>
              </label>
            ))}
          </div>
          {backupId && (
            <div className="space-y-3">
              <p className="text-sm text-paper/70">On the Mac with the recovery identity, in the Data Guardian folder, make this account&apos;s recovery file:</p>
              {commands.recoverAccount && <CommandBlock label="Recover this account's file (decrypts locally)" command={commands.recoverAccount} />}
              <Notice title="Signed plans for the Admin Center">
                The Admin Center only accepts a file carrying a plan signed by the owner&apos;s offline recovery key. That is <code>dg recover --plan</code>, added in Data Guardian 0.3 (docs/DATA_GUARDIAN_ARCHITECTURE.md, integration contract). With today&apos;s utility, give the student the plain file to restore in Settings → Data → Restore from file instead (docs/DATA_GUARDIAN_RECOVERY.md).
              </Notice>
              <Button size="sm" onClick={() => setStage(Math.max(stage, 2))}>I have the recovery file <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Button>
            </div>
          )}
        </Card>
      )}

      {/* 3 — validate */}
      {stage >= 2 && account && (
        <Card className="space-y-3 p-5">
          <h2 className="flex items-center gap-2 font-semibold text-paper"><FileUp className="h-4 w-4 text-accent" aria-hidden /> 3. Validate the recovery file</h2>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line px-4 py-3 text-sm text-paper/70 hover:border-paper/30">
            <FileUp className="h-4 w-4" aria-hidden />
            <span>{fileName || "Choose the account's recovery file (.json)"}</span>
            <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && void chooseFile(e.target.files[0])} />
          </label>
          {fileProblem && <Notice tone="danger" title="This file can't be used"><span className="flex gap-1.5"><XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{fileProblem}</span></Notice>}
          {fileText && <p className="flex items-center gap-1.5 text-sm text-positive"><CheckCircle2 className="h-4 w-4" aria-hidden /> Layout, account and backup match. The server checks the signature next.</p>}
          <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
            <Field label="Recovery reason" hint="At least 10 characters. Kept in the audit log; don't include the student's private details.">
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Journal entries lost after the 2 Dec sync incident" />
            </Field>
            <Field label="Incident id" optional hint="Letters, digits, . _ -">
              <Input value={incident} onChange={(e) => setIncident(e.target.value)} maxLength={40} placeholder="INC-2026-001" />
            </Field>
          </div>
          {error && stage === 2 && <Notice tone="danger" title="Validation refused">{error}</Notice>}
          <Button onClick={() => void prepare()} disabled={!fileText || reason.trim().length < 10 || busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> : null} Validate and preview (dry run)
          </Button>
        </Card>
      )}

      {/* 4 — preview */}
      {stage >= 3 && preview && (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-paper">4. Preview the changes</h2>
            <Badge tone={secondsLeft > 60 ? "default" : "warning"}>{secondsLeft > 0 ? `Approval window ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}` : "Expired: preview again"}</Badge>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Fact label="Operation">{preview.mode === "missing" ? "Restore a missing snapshot" : "Replace the current snapshot"}</Fact>
            <Fact label="Version now">{preview.expectedVersion || "no snapshot"}</Fact>
            <Fact label="Backup's snapshot version">{preview.backupSnapshotVersion ?? "–"} (schema v{preview.backupSchemaVersion})</Fact>
            <Fact label="From backup" mono>{preview.backupId}</Fact>
            <Fact label="Current last saved"><Dual at={preview.counts.currentUpdatedAt} compact /></Fact>
            <Fact label="Backup's last saved"><Dual at={preview.counts.backupUpdatedAt} compact /></Fact>
            <Fact label="Size now → recovered">{bytes(preview.counts.currentBytes)} → {bytes(preview.counts.recoveredBytes)}</Fact>
            <Fact label="Snapshot digest" mono>{preview.snapshotSha256.slice(0, 16)}…</Fact>
          </dl>
          <CountsTable current={preview.counts.current} recovered={preview.counts.recovered} files={{ current: preview.counts.currentFiles, recovered: preview.counts.recoveredFiles, missing: preview.counts.missingFiles }} />
          {summary && (
            <p className="text-sm text-paper/70">
              {summary.added} records come back{summary.removed ? `; ${summary.removed} records present now would be removed (${summary.lists.join(", ")})` : "; nothing present now is removed"}.
              {preview.mode === "account" && " The current snapshot is kept as a recovery copy first; if that copy can't be made, nothing changes."}
            </p>
          )}
          {destructive && <Notice tone="danger" title="This removes records the student has now">Make sure this backup is from before the incident, and that the student hasn&apos;t done newer work since. Newer work would be lost from the active copy (it stays in the pre-restore copy).</Notice>}
          {(preview.counts.missingFiles ?? 0) > 0 && <Notice tone="warning" title="Some attachment files are gone">The snapshot mentions files that aren&apos;t in Storage. Their entries come back; the files themselves can&apos;t, because no backup holds Storage files.</Notice>}
          <Button size="sm" onClick={() => setStage(4)} disabled={secondsLeft === 0}>Continue to approval <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Button>
        </Card>
      )}

      {/* 5 — approve */}
      {stage >= 4 && preview && stage < 5 && (
        <Card className="space-y-4 border-danger/25 p-5">
          <h2 className="flex items-center gap-2 font-semibold text-paper"><ShieldAlert className="h-4 w-4 text-danger" aria-hidden /> 5. Approve</h2>
          <p className="text-sm text-paper/70">Reason on record: “{preview.reason}”{preview.incidentId ? ` · ${preview.incidentId}` : ""}</p>
          <FreshSignIn email={actor.email} onDone={() => setFresh(true)} />
          <Field label="Type the account's UUID to confirm the target">
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} className="font-mono" placeholder={account?.userId} autoComplete="off" spellCheck={false} />
          </Field>
          {destructive && (
            <label className="flex items-start gap-2 text-sm text-paper/80">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-1 accent-[rgb(var(--danger))]" />
              I understand this removes records present now, and that the current snapshot is kept as a pre-restore copy.
            </label>
          )}
          {error && <Notice tone="danger" title="Not executed">{error}</Notice>}
          <Button variant="danger" onClick={() => void execute()} disabled={!canApprove || busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> : null} Recover this account
          </Button>
          {!enabled && <p className="text-xs text-paper/55">Disabled: recovery execution is off on this server.</p>}
        </Card>
      )}

      {/* 6 — result */}
      {stage === 5 && result && (
        <Card className={cn("space-y-3 p-5", result.status === "restored" ? "border-positive/30" : "border-warning/30")}>
          {result.status === "restored" || result.status === "already_executed" ? (
            <>
              <h2 className="flex items-center gap-2 font-semibold text-paper"><CheckCircle2 className="h-5 w-5 text-positive" aria-hidden /> Recovered and read back</h2>
              {result.resultingVersion != null && (
                <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Fact label="Account" mono>{result.targetUser}</Fact>
                  <Fact label="Version">{result.previousVersion ?? "none"} → {result.resultingVersion}</Fact>
                  <Fact label="Read-back">{result.verified ? "Identical" : "Not confirmed"}</Fact>
                  <Fact label="Pre-restore copy">{result.safetyHistoryId ? `#${result.safetyHistoryId}` : "Not needed (no snapshot before)"}</Fact>
                </dl>
              )}
              <p className="text-sm text-paper/65">The student&apos;s devices pick it up on their next sync. A device that was offline merges its own unsynced work on top; it can&apos;t overwrite the recovery. Rollback is in Recovery audit.</p>
            </>
          ) : (
            <>
              <h2 className="font-semibold text-paper">Nothing was changed</h2>
              <p className="text-sm text-paper/70">
                {result.status === "changed" ? "The account changed after the preview (the student saved, or another recovery ran). Preview again to see the new state." : result.status === "expired" ? "The approval window passed. Preview again." : `Status: ${result.status}`}
              </p>
              <Button size="sm" variant="outline" onClick={() => { setPreview(null); setResult(null); setStage(2); setFresh(false); setTyped(""); setAck(false); }}>Preview again</Button>
            </>
          )}
        </Card>
      )}

      {account?.recoveries && account.recoveries.length > 0 && (
        <Card className="space-y-2 p-5">
          <h2 className="font-semibold text-paper">Earlier recoveries for this account</h2>
          {account.recoveries.map((r) => (
            <p key={r.id} className="flex flex-wrap items-center gap-2 text-xs text-paper/65">
              <Badge tone={STATUS_LABEL[r.status].tone}>{STATUS_LABEL[r.status].label}</Badge>
              <Dual at={r.createdAt} compact /> · {r.mode} · {r.backupId ?? "–"} · {r.actorEmail ?? r.actorId}
            </p>
          ))}
        </Card>
      )}
    </div>
  );
}
