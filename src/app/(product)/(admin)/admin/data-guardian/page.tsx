"use client";

import Link from "next/link";
import { CheckCircle2, CircleSlash, DatabaseBackup, KeyRound, ShieldCheck, TriangleAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Stat } from "@/components/ui/misc";
import { ErrorPanel, LoadingRows } from "@/components/admin/ui";
import { useAdmin } from "@/lib/platform/client";
import type { DgOverview } from "@/lib/data-guardian/types";
import { Dual, HEALTH, HealthBadge, ISSUE_LABEL, Notice, VerificationLadder, bytes, sinceText } from "@/components/admin/data-guardian/dg-ui";
import { cn } from "@/lib/utils";

const COVERED = ["Every account's synced preparation snapshot (public.chronicle_state)", "Account UUID, snapshot version, schema version and update time"];
const NOT_COVERED = [
  "Sign-in identities (auth.users): emails and passwords",
  "Attachment files in Storage (their names are in snapshots; the files aren't)",
  "Admin tables: roles, reviews, feedback, announcements, changelog, settings, audit log",
  "Anything a device hadn't synced yet",
];

export default function DataGuardianOverview() {
  const { data, loading, error, reload } = useAdmin<DgOverview>("data-guardian/overview");
  if (loading && !data) return <LoadingRows rows={4} />;
  if (error && !data) return <ErrorPanel error={error} onRetry={reload} />;
  if (!data) return null;
  const { health, latestBackup: b, trust } = data;
  const h = HEALTH[health.state] ?? HEALTH.unknown;

  return (
    <div className="space-y-5">
      <Card className={cn("relative overflow-hidden p-5 sm:p-6", h.tone === "danger" && "border-danger/30", h.tone === "positive" && "border-positive/25")}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", h.tone === "positive" ? "bg-positive/15 text-positive" : h.tone === "danger" ? "bg-danger/15 text-danger" : "bg-warning/15 text-warning")}>
              {h.tone === "positive" ? <ShieldCheck className="h-5 w-5" aria-hidden /> : <TriangleAlert className="h-5 w-5" aria-hidden />}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-paper">Backup status</h2>
                <HealthBadge state={health.state} />
              </div>
              <p className="mt-1 max-w-xl text-sm text-paper/65">{h.summary}</p>
            </div>
          </div>
          <Link href="/admin/data-guardian/health" className="text-xs font-semibold text-accent hover:underline">Backup health →</Link>
        </div>
        {health.issues.length > 0 && (
          <ul className="mt-4 space-y-1.5">
            {health.issues.map((i, n) => (
              <li key={n} className="flex items-center gap-2 text-sm">
                <span className={cn("h-2 w-2 shrink-0 rounded-full", i.severity === "critical" ? "bg-danger" : "bg-warning")} aria-hidden />
                <span className="text-paper/80">{ISSUE_LABEL[i.code] ?? i.code}{i.count ? ` (${i.count})` : ""}</span>
                <span className="text-xs text-paper/45">{i.severity === "critical" ? "Critical" : "Investigate"}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {health.state === "recovery_required" && (
        <Notice tone="danger" title={`${health.missingSnapshots} student snapshot${health.missingSnapshots === 1 ? " is" : "s are"} missing`}>
          These accounts had a cloud snapshot and the row is gone now. Their students see the recovery screen. Start from{" "}
          <Link className="font-semibold text-accent hover:underline" href="/admin/data-guardian/mass">Mass recovery</Link> to see who is affected.
        </Notice>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4"><Stat label="Latest successful backup" value={b ? sinceText(b.createdAt) : "None yet"} hint={b ? <Dual at={b.createdAt} /> : "No signed backup has been verified here."} /></Card>
        <Card className="p-4"><Stat label="Latest backup attempt" value={sinceText(data.latestAttempt)} hint={data.lastFailure ? <>Last failure <Dual at={data.lastFailure.at} compact /> ({data.lastFailure.error ?? "unknown"})</> : "No failures reported"} /></Card>
        <Card className="p-4"><Stat label="Next expected backup" value={health.monitoringEnabled && health.nextExpectedAt ? <Dual at={health.nextExpectedAt} compact /> : "Not monitored"} hint={health.monitoringEnabled ? `Every ${health.expectedIntervalHours} h, ${health.graceHours} h grace` : "Turn on in Recovery settings once the schedule runs."} /></Card>
        <Card className="p-4"><Stat label="Recovery points" value={data.recoveryPoints.toLocaleString("en-IN")} hint="Verified backups in the history. None is ever deleted here." /></Card>
        <Card className="p-4"><Stat label="Protected snapshots (latest backup)" value={b ? b.accountCount.toLocaleString("en-IN") : "–"} hint={b ? `Encrypted file ${bytes(b.encryptedBytes)}` : undefined} /></Card>
        <Card className="p-4"><Stat label="Snapshots in the database now" value={data.current.snapshots.toLocaleString("en-IN")} hint={`${data.current.accounts.toLocaleString("en-IN")} accounts · ${data.current.missingSnapshots} missing`} /></Card>
        <Card className="p-4"><Stat label="Backup failures (30 days)" value={data.failures30d} hint="From signed worker reports" /></Card>
        <Card className="p-4"><Stat label="Recovery operations" value={data.recoveries.executed} hint={`${data.recoveries.rollbacks} rolled back · ${data.recoveries.failed} failed · ${data.recoveries.planned} open previews`} /></Card>
      </div>

      {b ? (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-paper">Latest backup, step by step</h2>
              <p className="font-mono text-xs text-paper/55">{b.backupId}</p>
            </div>
            <Link className="text-xs font-semibold text-accent hover:underline" href={`/admin/data-guardian/history?id=${b.backupId}`}>Details →</Link>
          </div>
          <VerificationLadder backup={b} restoredAt={data.recoveries.lastVerifiedExecutedAt} />
          <p className="text-xs text-paper/50">
            Each step is recorded separately. An encrypted file that passes its checksum has not been opened; only the owner&apos;s Mac decrypts.
          </p>
        </Card>
      ) : (
        <Notice title="No backup in the history yet">
          Import the three files of a backup from Google Drive (<Link className="font-semibold text-accent hover:underline" href="/admin/data-guardian/import">Import backup</Link>), or let the Data Guardian worker report here once it&apos;s updated (docs/DATA_GUARDIAN_ADMIN_SETUP.md).
        </Notice>
      )}

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="space-y-2 p-5">
          <h2 className="flex items-center gap-2 font-semibold text-paper"><KeyRound className="h-4 w-4 text-accent" aria-hidden /> Trust</h2>
          <TrustRow ok={trust.manifestKeyConfigured} label="Manifest signing key" detail={trust.manifestKeyFingerprint ?? "DATA_GUARDIAN_MANIFEST_PUBLIC_KEY not set"} />
          <TrustRow ok={trust.recoveryKeyConfigured} label="Offline recovery key" detail={trust.recoveryKeyFingerprint ?? "DATA_GUARDIAN_RECOVERY_PUBLIC_KEY not set"} />
          <TrustRow ok={Boolean(b?.postQuantum)} label="Encryption" detail={b ? `age ${b.encryption.ageVersion ?? ""}, ${b.postQuantum ? "post-quantum" : "not post-quantum"}` : "Unknown until a backup is verified"} />
          <TrustRow ok={trust.recoveryEnabled} label="Recovery execution" detail={trust.recoveryEnabled ? "Enabled on this server" : "Off (previews only)"} neutral={!trust.recoveryEnabled} />
          {trust.problems.map((p) => <p key={p} className="text-xs text-danger">{p}</p>)}
        </Card>
        <Card className="space-y-2 p-5 lg:col-span-2">
          <h2 className="flex items-center gap-2 font-semibold text-paper"><DatabaseBackup className="h-4 w-4 text-accent" aria-hidden /> What these backups cover</h2>
          <ul className="space-y-1 text-sm">
            {COVERED.map((c) => <li key={c} className="flex gap-2 text-paper/80"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden />{c}</li>)}
            {NOT_COVERED.map((c) => <li key={c} className="flex gap-2 text-paper/60"><CircleSlash className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />Not covered: {c}</li>)}
          </ul>
          <p className="text-xs text-paper/50">This is not complete disaster recovery. On the Supabase Free plan there are no automatic database backups, and no database backup includes Storage files. See docs/BACKUP_COVERAGE_MATRIX.md.</p>
        </Card>
      </div>
    </div>
  );
}

function TrustRow({ ok, label, detail, neutral }: { ok: boolean; label: string; detail: string; neutral?: boolean }) {
  return (
    <div className="flex items-start gap-2 text-sm">
      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden /> : <CircleSlash className={cn("mt-0.5 h-4 w-4 shrink-0", neutral ? "text-paper/40" : "text-warning")} aria-hidden />}
      <div className="min-w-0"><p className="text-paper/85">{label}</p><p className="truncate font-mono text-[0.7rem] text-paper/50">{detail}</p></div>
    </div>
  );
}
