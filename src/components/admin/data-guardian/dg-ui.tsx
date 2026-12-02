"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArchiveRestore,
  Check,
  CircleDashed,
  ClipboardCheck,
  Copy,
  FileCheck2,
  History,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  ScrollText,
  Siren,
  SlidersHorizontal,
  Upload,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { DgBackup, DgHealthState } from "@/lib/data-guardian/types";

/* ── sub-navigation ───────────────────────────────────────────────── */

export const DG_SECTIONS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/admin/data-guardian", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/data-guardian/history", label: "Backup history", icon: History },
  { href: "/admin/data-guardian/import", label: "Import backup", icon: Upload },
  { href: "/admin/data-guardian/account", label: "Account recovery", icon: LifeBuoy },
  { href: "/admin/data-guardian/mass", label: "Mass recovery", icon: Users },
  { href: "/admin/data-guardian/emergency", label: "Emergency recovery", icon: Siren },
  { href: "/admin/data-guardian/health", label: "Backup health", icon: Activity },
  { href: "/admin/data-guardian/audit", label: "Recovery audit", icon: ScrollText },
  { href: "/admin/data-guardian/settings", label: "Recovery settings", icon: SlidersHorizontal },
];

export function DgSectionNav() {
  const path = usePathname() ?? "/admin/data-guardian";
  return (
    <nav aria-label="Data Guardian" className="-mx-1 overflow-x-auto pb-1 no-scrollbar">
      <ul className="flex min-w-max gap-1.5 px-1">
        {DG_SECTIONS.map((s) => {
          const on = s.href === "/admin/data-guardian" ? path === s.href : path.startsWith(s.href);
          const Icon = s.icon;
          return (
            <li key={s.href}>
              <Link
                href={s.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-200 motion-reduce:transition-none",
                  on ? "border-accent/40 bg-accent/10 text-accent" : "border-line text-paper/65 hover:border-paper/25 hover:text-paper",
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {s.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* ── health ───────────────────────────────────────────────────────── */

export const HEALTH: Record<DgHealthState, { label: string; tone: "positive" | "warning" | "danger" | "default"; summary: string }> = {
  healthy: { label: "Healthy", tone: "positive", summary: "The latest backup is recent, signed and verified." },
  overdue: { label: "Backup overdue", tone: "danger", summary: "No successful backup has arrived within the expected interval." },
  verification_pending: { label: "Verification pending", tone: "warning", summary: "A recent backup exists, but a verification step is outstanding." },
  failed: { label: "Backup failed", tone: "danger", summary: "The latest attempt reported a failure, newer than the last success." },
  recovery_required: { label: "Recovery required", tone: "danger", summary: "Student snapshots that existed are missing from the database now." },
  not_configured: { label: "Integration not configured", tone: "default", summary: "No trusted key or no verified backup yet: nothing can be confirmed." },
  unknown: { label: "Unknown", tone: "default", summary: "Monitoring is off, and the newest known backup is old. The schedule can't be confirmed." },
};

export function HealthBadge({ state }: { state: DgHealthState }) {
  const h = HEALTH[state] ?? HEALTH.unknown;
  return <Badge tone={h.tone}>{h.label}</Badge>;
}

export const ISSUE_LABEL: Record<string, string> = {
  snapshots_missing: "Student snapshots missing from the database",
  backup_failed: "The latest backup attempt failed",
  backup_overdue: "Backup overdue",
  backup_old: "The newest known backup is older than expected",
  account_count_drop: "Fewer accounts than the previous backup",
  size_drop: "The backup is much smaller than the previous one",
  verification_pending: "The latest backup's encrypted file hasn't been checksum-verified yet",
  decryption_check_due: "No owner-side decryption check recently",
};

/* ── the distinct verification states ─────────────────────────────── */

const LADDER: { key: keyof DgBackup | "_restored"; label: string; icon: LucideIcon; hint: string }[] = [
  { key: "uploadVerifiedAt", label: "Uploaded", icon: Upload, hint: "The worker reported Drive's own checksum matched." },
  { key: "packageVerifiedAt", label: "Encrypted file verified", icon: FileCheck2, hint: "The encrypted file was hashed and matched its manifest. Its contents were not read." },
  { key: "signatureVerifiedAt", label: "Manifest signature verified", icon: KeyRound, hint: "The server checked the Ed25519 signature with its trusted key." },
  { key: "decryptionVerifiedAt", label: "Decrypted (owner)", icon: ClipboardCheck, hint: "The owner decrypted it locally and every account checksum matched." },
  { key: "recoveryTestedAt", label: "Recovery tested", icon: ArchiveRestore, hint: "The owner recovered an account from it in a drill." },
];

/** Each state on its own: one never implies another. */
export function VerificationLadder({ backup, restoredAt }: { backup: DgBackup; restoredAt?: string | null }) {
  const rows = [...LADDER.map((l) => ({ ...l, at: l.key === "_restored" ? null : (backup[l.key as keyof DgBackup] as string | null) })),
    { key: "_restored" as const, label: "Production restoration", icon: Check, hint: "A recovery from this backup was executed and read back.", at: restoredAt ?? null }];
  return (
    <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((r) => {
        const Icon = r.at ? r.icon : CircleDashed;
        return (
          <li key={r.label} className={cn("flex items-start gap-2.5 rounded-xl border px-3 py-2.5", r.at ? "border-positive/25 bg-positive/[0.06]" : "border-line bg-paper/[0.02]")}>
            <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", r.at ? "text-positive" : "text-paper/35")} aria-hidden />
            <div className="min-w-0">
              <p className={cn("text-xs font-semibold", r.at ? "text-paper" : "text-paper/55")}>{r.label}</p>
              <p className="text-[0.7rem] text-paper/50">{r.at ? <Dual at={r.at} compact /> : "Not yet"}</p>
              <p className="mt-0.5 text-[0.68rem] leading-snug text-paper/45">{r.hint}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* ── times: IST and UTC ───────────────────────────────────────────── */

const fmt = (zone: string, withSeconds = false) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: zone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", ...(withSeconds ? { second: "2-digit" } : {}) });
const IST = fmt("Asia/Kolkata");
const UTC = fmt("UTC", true);

export function Dual({ at, compact }: { at: string | null | undefined; compact?: boolean }) {
  if (!at) return <span className="text-paper/45">Never</span>;
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return <span className="text-paper/45">Unknown</span>;
  return (
    <time dateTime={d.toISOString()} title={`${UTC.format(d)} UTC`}>
      {IST.format(d)} IST{!compact && <span className="text-paper/45"> · {UTC.format(d)} UTC</span>}
    </time>
  );
}

export function sinceText(at: string | null | undefined): string {
  if (!at) return "Never";
  const h = (Date.now() - Date.parse(at)) / 3600_000;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min ago`;
  if (h < 48) return `${Math.round(h)} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export function bytes(n: number | null | undefined): string {
  if (n === null || n === undefined) return "–";
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

/* ── small pieces ─────────────────────────────────────────────────── */

export function Fact({ label, children, mono }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.7rem] font-medium text-paper/50">{label}</dt>
      <dd className={cn("mt-0.5 truncate text-sm text-paper", mono && "font-mono text-[0.78rem]")}>{children}</dd>
    </div>
  );
}

/** A Terminal command with a copy button. Commands are built from validated ids only. */
export function CommandBlock({ label, command }: { label: string; command: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-paper/70">{label}</p>
      <div className="flex items-start gap-2 rounded-xl border border-line bg-ink/40 p-3">
        <code className="min-w-0 flex-1 whitespace-pre-wrap break-all font-mono text-[0.74rem] leading-relaxed text-paper/85">{command}</code>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(command).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            });
          }}
          className="shrink-0 rounded-lg border border-line p-1.5 text-paper/60 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
          aria-label={copied ? "Copied" : `Copy: ${label}`}
        >
          {copied ? <Check className="h-3.5 w-3.5 text-positive" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
        </button>
      </div>
    </div>
  );
}

export function Notice({ tone = "default", title, children }: { tone?: "default" | "warning" | "danger" | "positive"; title: string; children?: React.ReactNode }) {
  const tones = {
    default: "border-line bg-paper/[0.03]",
    warning: "border-warning/30 bg-warning/[0.07]",
    danger: "border-danger/30 bg-danger/[0.07]",
    positive: "border-positive/30 bg-positive/[0.07]",
  };
  return (
    <div role={tone === "danger" ? "alert" : undefined} className={cn("rounded-2xl border px-4 py-3 text-sm", tones[tone])}>
      <p className="font-semibold text-paper">{title}</p>
      {children && <div className="mt-1 text-[0.8rem] leading-relaxed text-paper/70">{children}</div>}
    </div>
  );
}
