"use client";

import Link from "next/link";
import { Activity } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ErrorPanel, LoadingRows } from "@/components/admin/ui";
import { useAdmin } from "@/lib/platform/client";
import type { DgOverview } from "@/lib/data-guardian/types";
import { Dual, HEALTH, HealthBadge, ISSUE_LABEL, Notice } from "@/components/admin/data-guardian/dg-ui";
import { cn } from "@/lib/utils";

const CHECKS: { code: string; what: string }[] = [
  { code: "snapshots_missing", what: "An account's ledger says it had a cloud snapshot, and the row is gone." },
  { code: "backup_failed", what: "A signed failure report is newer than the last successful backup." },
  { code: "backup_overdue", what: "No successful backup within the expected interval plus grace (monitoring on)." },
  { code: "account_count_drop", what: "The latest backup has 10% (and at least 2) fewer accounts than the one before. Investigate: it may be deleted accounts." },
  { code: "size_drop", what: "The encrypted backup is less than half the size of the one before." },
  { code: "verification_pending", what: "Neither Drive's checksum (worker report) nor an import has verified the latest encrypted file." },
  { code: "decryption_check_due", what: "The owner hasn't reported a local decryption within the configured days." },
];

export default function BackupHealthPage() {
  const { data, error, loading, reload } = useAdmin<DgOverview>("data-guardian/overview");
  if (loading && !data) return <LoadingRows rows={3} />;
  if (error && !data) return <ErrorPanel error={error} onRetry={reload} />;
  if (!data) return null;
  const h = data.health;
  const active = new Map(h.issues.map((i) => [i.code === "backup_old" ? "backup_overdue" : i.code, i]));
  return (
    <div className="space-y-4">
      <Card className="space-y-2 p-5">
        <div className="flex flex-wrap items-center gap-2"><Activity className="h-4 w-4 text-accent" aria-hidden /><h2 className="font-semibold text-paper">Health</h2><HealthBadge state={h.state} /></div>
        <p className="text-sm text-paper/65">{HEALTH[h.state].summary}</p>
        <p className="text-xs text-paper/50">Monitoring {h.monitoringEnabled ? `on: every ${h.expectedIntervalHours} h, ${h.graceHours} h grace` : "off"} · next expected {h.nextExpectedAt ? <Dual at={h.nextExpectedAt} compact /> : "unknown"} · last owner decryption <Dual at={h.lastDecryptionVerifiedAt} compact /></p>
      </Card>
      <Card className="divide-y divide-line p-0">
        {CHECKS.map((c) => {
          const i = active.get(c.code);
          return (
            <div key={c.code} className="flex items-start gap-3 px-5 py-3">
              <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", !i ? "bg-positive" : i.severity === "critical" ? "bg-danger" : "bg-warning")} aria-hidden />
              <div className="min-w-0">
                <p className="text-sm font-medium text-paper">{ISSUE_LABEL[c.code]}{i ? <span className={cn("ml-2 text-xs", i.severity === "critical" ? "text-danger" : "text-warning")}>{i.severity === "critical" ? "Critical: confirmed problem" : "Warning: investigate"}</span> : <span className="ml-2 text-xs text-positive">Clear</span>}</p>
                <p className="text-xs text-paper/55">{c.what}</p>
                {i?.previous !== undefined && <p className="text-xs text-paper/60">Before {i.previous} → now {i.current}</p>}
              </div>
            </div>
          );
        })}
      </Card>
      <Notice title="Watching for a backup that never runs">
        These checks run whenever this Admin Center is opened; they don&apos;t depend on the backup workflow. For an alert when nobody is looking, add a free external monitor that the worker pings after each run (docs/DATA_GUARDIAN_ADMIN_SETUP.md, “Missed-backup alerts”). A smaller backup never deletes or replaces older ones. Settings: <Link className="font-semibold text-accent hover:underline" href="/admin/data-guardian/settings">Recovery settings</Link>.
      </Notice>
    </div>
  );
}
