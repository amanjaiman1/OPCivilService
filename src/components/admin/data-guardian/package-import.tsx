"use client";

import { useRef, useState } from "react";
import { CheckCircle2, CircleDashed, FileArchive, FileJson, FileKey2, RotateCcw, ShieldCheck, Upload, XCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { adminApi, toApiError } from "@/lib/platform/client";
import {
  MAX_ENCRYPTED_BYTES,
  MAX_MANIFEST_BYTES,
  MAX_SIGNATURE_BYTES,
  checkManifest,
  classifyFile,
  compareObserved,
  fileNames,
  parseAgeHeader,
  type FileRole,
  type Observed,
} from "@/lib/data-guardian/formats";
import type { DgBackup } from "@/lib/data-guardian/types";
import { CommandBlock, Notice, bytes } from "./dg-ui";
import { cn } from "@/lib/utils";
import { ThreeBody } from "@/components/ui/loaders";

/* The encrypted file is read and hashed HERE, in this browser, and never
   uploaded. Only the manifest, its signature and the measured size, SHA-256
   and age header go to the server, which checks the signature with its own
   trusted key. Nothing selected here is stored anywhere. */

const SLOTS: { role: FileRole; label: string; icon: React.ElementType; max: number }[] = [
  { role: "backup", label: "Encrypted student snapshots", icon: FileArchive, max: MAX_ENCRYPTED_BYTES },
  { role: "manifest", label: "Backup manifest", icon: FileJson, max: MAX_MANIFEST_BYTES },
  { role: "signature", label: "Digital signature", icon: FileKey2, max: MAX_SIGNATURE_BYTES },
];

type Picked = Partial<Record<FileRole, File>>;
type Result = { status: string; backup: DgBackup; checks: { check: string; ok: boolean; detail?: string }[]; commands: Record<string, string> };

async function sha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function PackageImport({ onImported }: { onImported?: (backupId: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked>({});
  const [problems, setProblems] = useState<string[]>([]);
  const [stage, setStage] = useState<"idle" | "hashing" | "verifying">("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [drag, setDrag] = useState(false);

  const ids = [...new Set(Object.values(picked).map((f) => classifyFile(f!.name)?.backupId))];
  const backupId = ids.length === 1 ? ids[0] ?? null : null;
  const complete = SLOTS.every((s) => picked[s.role]) && Boolean(backupId);

  function add(files: FileList | File[]) {
    setResult(null);
    setError(null);
    const next: Picked = { ...picked };
    const issues: string[] = [];
    for (const f of Array.from(files)) {
      const c = classifyFile(f.name);
      if (!c) {
        issues.push(`"${f.name}" isn't named like a Data Guardian file. Use the names exactly as in Google Drive (a browser may add " (1)" to a second download: remove the older copy).`);
        continue;
      }
      const slot = SLOTS.find((s) => s.role === c.role)!;
      if (f.size === 0 || f.size > slot.max) {
        issues.push(`"${f.name}" is ${bytes(f.size)}, which a ${slot.label.toLowerCase()} file can't be.`);
        continue;
      }
      next[c.role] = f;
    }
    const all = [...new Set(Object.values(next).map((f) => classifyFile(f!.name)?.backupId))];
    if (all.length > 1) issues.push(`These files come from ${all.length} different backups (${all.join(", ")}). Choose the three files of one backup.`);
    setPicked(next);
    setProblems(issues);
  }

  function reset() {
    setPicked({});
    setProblems([]);
    setResult(null);
    setError(null);
    setStage("idle");
    if (input.current) input.current.value = "";
  }

  async function verify() {
    if (!complete || !backupId) return;
    setError(null);
    setResult(null);
    try {
      setStage("hashing");
      const manifestText = await picked.manifest!.text();
      const signature = (await picked.signature!.text()).trim();
      let raw: unknown;
      try {
        raw = JSON.parse(manifestText);
      } catch {
        throw new Error("The manifest file isn't valid JSON.");
      }
      const m = checkManifest(raw);
      if (!m.ok) throw new Error(m.error);
      if (m.value.backupId !== backupId) throw new Error("The manifest inside names a different backup than its file name.");
      const header = parseAgeHeader(new Uint8Array(await picked.backup!.slice(0, 65536).arrayBuffer()));
      if (!header.ok) throw new Error(header.error);
      const observed: Observed = { name: picked.backup!.name, bytes: picked.backup!.size, sha256: await sha256(picked.backup!), ...header.value };
      const local = compareObserved(m.value, observed);
      if (!local.ok) throw new Error(local.error);
      setStage("verifying");
      const out = await adminApi.post<Result>("data-guardian/import", { manifest: manifestText, signature, observed });
      setResult(out);
      onImported?.(backupId);
    } catch (e) {
      setError(e instanceof Error && !(e as { status?: number }).status ? e.message : toApiError(e).message);
    } finally {
      setStage("idle");
    }
  }

  return (
    <div className="space-y-4">
      <Card
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        className={cn("border-dashed p-6 text-center transition-colors duration-200 motion-reduce:transition-none", drag ? "border-accent/60 bg-accent/[0.06]" : "border-line")}
      >
        <Upload className="mx-auto h-7 w-7 text-accent" aria-hidden />
        <p className="mt-2 font-semibold text-paper">Drop the three files of one backup here</p>
        <p className="mt-1 text-xs text-paper/55">or choose them together. They stay on this computer: only their checks are sent.</p>
        <div className="mt-4 flex justify-center gap-2">
          <Button size="sm" onClick={() => input.current?.click()}>Choose files</Button>
          {Object.keys(picked).length > 0 && <Button size="sm" variant="ghost" onClick={reset}><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Start over</Button>}
        </div>
        <input ref={input} type="file" multiple className="hidden" aria-label="Backup files" onChange={(e) => e.target.files && add(e.target.files)} />
      </Card>

      <ol className="grid gap-2 md:grid-cols-3" aria-label="Package completeness">
        {SLOTS.map((s) => {
          const f = picked[s.role];
          const Icon = s.icon;
          return (
            <li key={s.role} className={cn("flex items-start gap-3 rounded-2xl border p-3.5", f ? "border-positive/30 bg-positive/[0.05]" : "border-line")}>
              <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", f ? "text-positive" : "text-paper/35")} aria-hidden />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-paper">{s.label}</p>
                <p className="truncate font-mono text-[0.68rem] text-paper/55">{f ? f.name : backupId ? fileNames(backupId)[s.role] : "Not chosen yet"}</p>
                {f && <p className="text-[0.7rem] text-paper/45">{bytes(f.size)}</p>}
              </div>
              {f ? <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-positive" aria-label="Present" /> : <CircleDashed className="ml-auto h-4 w-4 shrink-0 text-paper/30" aria-label="Missing" />}
            </li>
          );
        })}
      </ol>

      {problems.map((p) => <Notice key={p} tone="warning" title="Not used">{p}</Notice>)}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void verify()} disabled={!complete || stage !== "idle"} aria-busy={stage !== "idle" || undefined}>
          {stage === "idle" ? <ShieldCheck className="h-4 w-4" aria-hidden /> : <ThreeBody size="inline" tone="current" />}
          {stage === "hashing" ? "Hashing the encrypted file…" : stage === "verifying" ? "Checking the signature…" : "Verify package"}
        </Button>
        {!complete && <p className="text-xs text-paper/55">{3 - Object.keys(picked).length > 0 ? `${3 - Object.keys(picked).length} of 3 files still missing.` : ""}</p>}
      </div>

      {error && (
        <Notice tone="danger" title="Package refused">
          <span className="flex items-start gap-1.5"><XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{error}</span>
        </Notice>
      )}

      {result && (
        <Card className="space-y-4 border-positive/30 p-5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-positive" aria-hidden />
            <div>
              <h3 className="font-semibold text-paper">Encrypted package verified</h3>
              <p className="text-xs text-paper/60">
                {result.status === "already_recorded" ? "Already in the history; its checks were refreshed." : "Added to the backup history."} No student data was decrypted or restored.
              </p>
            </div>
          </div>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {result.checks.map((c) => (
              <li key={c.check} className="flex items-start gap-2 text-sm">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden />
                <span className="text-paper/80">{c.check}{c.detail ? <span className="text-paper/50"> · {c.detail}</span> : null}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-paper/55">Next, decrypt on the Mac that holds the recovery identity. It never comes to this website.</p>
          <div className="grid gap-3 lg:grid-cols-2">
            {result.commands.verifyLocal && <CommandBlock label="Decrypt and verify these files in memory" command={result.commands.verifyLocal} />}
            {result.commands.verify && <CommandBlock label="Or straight from Google Drive" command={result.commands.verify} />}
          </div>
        </Card>
      )}
    </div>
  );
}
