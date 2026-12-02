"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Upload, ShieldCheck, AlertTriangle, Loader2 } from "lucide-react";
import {
  useChronicle,
  readCloudSnapshot,
  SNAPSHOT_KEYS,
  STORE_VERSION,
} from "@/lib/store";
import type { CloudSnapshot } from "@/lib/store";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useConfirmedDownload } from "@/components/ui/confirm-download";
import { useAccount, useSyncStatus } from "@/components/account/account-session";
import { dropForeignFiles } from "@/lib/files";
import { BACKUP_APP_ID, MAX_RESTORE_BYTES, checkRestoreFile } from "@/lib/backup-file";
import { keepSafetyCopy } from "@/lib/account/session";
import { countRecords, destructiveSummary, LIST_LABELS } from "@/lib/sync/integrity";
import type { Snapshot } from "@/lib/sync/engine";
import { supabase } from "@/lib/supabase";

type Note = { kind: "ok" | "err" | "busy"; text: string } | null;

/** How long a restore waits for the cloud to confirm before saying it hasn't yet. */
const CLOUD_CONFIRM_MS = 20_000;

/**
 * Export / import the signed-in account's chronicle as a portable JSON file.
 *
 * Exports contain this account's data and nothing else — the store only ever
 * holds the active account. A restore is checked first (lib/backup-file.ts):
 * a file from another account is refused, so is a damaged or newer one.
 * Before applying, this device's data is kept as a safety copy (Settings →
 * Data → Recovery). Success is only shown once the cloud has accepted the
 * restored data and reading it back matches what was applied.
 */
export function DataBackup() {
  const applyCloudSnapshot = useChronicle((s) => s.applyCloudSnapshot);
  const { accountId, mode, flush } = useAccount();
  const { sync } = useSyncStatus();
  const syncRef = useRef(sync);
  useEffect(() => {
    syncRef.current = sync;
  }, [sync]);
  const confirm = useConfirm();
  const download = useConfirmedDownload();
  const fileRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<Note>(null);

  async function handleExport() {
    setNote(null);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const done = await download({
        title: "Download all your data?",
        description:
          "Everything in your account: the journal, syllabus, revision, mocks, goals, plans, habits, reviews, your Personal Diary and settings, as a JSON file you can restore from later. Attached files are listed by name, not included.",
        fileName: `upsc-chronicle-backup-${stamp}.json`,
        // Read when you say yes, so the file holds the data as it is then.
        content: () =>
          JSON.stringify(
            {
              app: BACKUP_APP_ID,
              // The store's own version, so a restore knows how old the data is.
              schemaVersion: STORE_VERSION,
              exportedAt: new Date().toISOString(),
              account: { id: accountId },
              data: readCloudSnapshot(),
            },
            null,
            2,
          ),
        type: "application/json",
      });
      if (done) setNote({ kind: "ok", text: "Backup downloaded to your device." });
    } catch {
      setNote({ kind: "err", text: "Couldn't create the backup. Try again." });
    }
  }

  /** The cloud's copy read back, compared record list by record list with what this device applied. */
  async function cloudMatches(applied: Snapshot, beforeVersion: number | null): Promise<{ ok: boolean; version: number | null }> {
    if (!supabase) return { ok: false, version: null };
    const { data, error } = await supabase.from("chronicle_state").select("version, data").eq("user_id", accountId).maybeSingle();
    if (error || !data) return { ok: false, version: null };
    const row = data as { version: number; data: Snapshot };
    const a = countRecords(applied);
    const b = countRecords(row.data);
    const same = (Object.keys(a) as (keyof typeof a)[]).every((k) => a[k] === b[k]);
    return { ok: same && (beforeVersion === null || row.version > beforeVersion), version: row.version };
  }

  async function handleImport(file: File) {
    setNote(null);
    if (file.size > MAX_RESTORE_BYTES) {
      setNote({ kind: "err", text: "That file is larger than any backup this app makes (12 MB)." });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      setNote({ kind: "err", text: "Couldn't read that file." });
      return;
    }
    const check = checkRestoreFile(text, { accountId, appSchema: STORE_VERSION, knownKeys: SNAPSHOT_KEYS, bytes: file.size });
    if (!check.ok) {
      setNote({ kind: "err", text: check.message });
      return;
    }

    const current = readCloudSnapshot() as unknown as Snapshot;
    const incoming = dropForeignFiles(check.data as Partial<CloudSnapshot>, accountId) as unknown as Snapshot;
    const loss = destructiveSummary(current, incoming);
    const lost = loss
      ? (Object.entries(loss.lists) as [string, [number, number]][])
          .filter(([, [before, after]]) => after < before)
          .map(([k, [before, after]]) => `${LIST_LABELS[k as keyof typeof LIST_LABELS] ?? k} ${before} → ${after}`)
      : [];
    const ok = await confirm({
      title: check.kind === "recovery" ? "Restore this recovery file?" : "Restore this backup?",
      description: [
        check.origin ? `Recovered by the DoOrDie team from backup ${check.origin.backupId}.` : "",
        ...check.notes,
        "It replaces the data in your account, on this device and in the cloud.",
        lost.length ? `It has fewer records than you have now: ${lost.join(", ")}.` : "",
        "Your data as it is now is kept as a safety copy first (Settings → Data → Recovery).",
      ]
        .filter(Boolean)
        .join(" "),
      confirmLabel: lost.length ? "Replace my data" : "Restore backup",
      tone: "danger",
    });
    if (!ok) return;

    // A copy of this device's data first. If it can't be kept, nothing is restored.
    if (!keepSafetyCopy(accountId, { reason: "before_restore_file", data: current })) {
      setNote({ kind: "err", text: "This browser couldn't keep a safety copy of your current data (storage is full), so nothing was restored." });
      return;
    }

    let beforeVersion: number | null = null;
    if (mode === "cloud" && supabase) {
      const { data } = await supabase.from("chronicle_state").select("version").eq("user_id", accountId).maybeSingle();
      beforeVersion = (data as { version?: number } | null)?.version ?? null;
    }

    applyCloudSnapshot(incoming as Partial<CloudSnapshot>);
    if (mode !== "cloud") {
      setNote({ kind: "ok", text: "Restored on this device. You're not signed in to the cloud, so this browser holds the only copy." });
      return;
    }

    setNote({ kind: "busy", text: "Restoring… waiting for the cloud to confirm." });
    const synced = await flush(CLOUD_CONFIRM_MS);
    const status = syncRef.current.status;
    if (!synced) {
      setNote({
        kind: "err",
        text:
          status === "held"
            ? "The cloud is holding this restore because it removes records. Confirm it in the message that appeared, and it will finish."
            : "Restored on this device, but the cloud hasn't confirmed it yet. Keep the app open while it syncs; your previous data is in the safety copy.",
      });
      return;
    }
    const applied = readCloudSnapshot() as unknown as Snapshot;
    const back = await cloudMatches(applied, beforeVersion);
    setNote(
      back.ok
        ? { kind: "ok", text: `Restored and confirmed in the cloud${back.version ? ` (version ${back.version})` : ""}. Your other devices pick it up as they sync.` }
        : { kind: "err", text: "Restored on this device, but reading the cloud back didn't match yet. Open Settings → Data → Recovery and check again in a minute." },
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <button
          onClick={() => void handleExport()}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg shadow-soft transition-all hover:opacity-90"
        >
          <Download className="h-4 w-4" />
          Download my data (JSON)
        </button>
        <button
          onClick={() => fileRef.current?.click()}
          disabled={note?.kind === "busy"}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-paper/[0.03] px-4 py-2.5 text-sm font-medium text-paper/80 transition-all hover:border-paper/30 hover:bg-paper/[0.06] disabled:opacity-60"
        >
          <Upload className="h-4 w-4" />
          Restore from file
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleImport(file);
            e.target.value = ""; // allow re-importing the same file
          }}
        />
      </div>

      {note && (
        <p
          role={note.kind === "err" ? "alert" : "status"}
          className={
            "mt-3 flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs " +
            (note.kind === "err" ? "border border-danger/30 bg-danger/10 text-paper/80" : "border border-accent/30 bg-accent/10 text-paper/80")
          }
        >
          {note.kind === "ok" ? (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          ) : note.kind === "busy" ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          )}
          {note.text}
        </p>
      )}
    </div>
  );
}
