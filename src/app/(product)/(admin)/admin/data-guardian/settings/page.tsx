"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CircleSlash, Save } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { ErrorPanel, LoadingRows } from "@/components/admin/ui";
import { adminApi, toApiError, useAdmin } from "@/lib/platform/client";
import type { DgTrust } from "@/lib/data-guardian/types";
import { Dual, Notice } from "@/components/admin/data-guardian/dg-ui";

type Settings = { monitoringEnabled: boolean; expectedIntervalHours: number; graceHours: number; decryptionCheckDays: number; scheduleNote: string; updatedAt: string; updatedBy: string | null };
type Config = { settings: Settings; trust: DgTrust };

export default function RecoverySettingsPage() {
  const { data, error, loading, reload, set } = useAdmin<Config>("data-guardian/config");
  const [draft, setDraft] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (data) setDraft(data.settings); }, [data]);
  if (loading && !data) return <LoadingRows rows={3} />;
  if (error && !data) return <ErrorPanel error={error} onRetry={reload} />;
  if (!data || !draft) return null;
  const t = data.trust;

  async function save() {
    setBusy(true);
    setNote(null);
    try {
      const out = await adminApi.patch<Config>("data-guardian/config", {
        monitoringEnabled: draft!.monitoringEnabled, expectedIntervalHours: Number(draft!.expectedIntervalHours),
        graceHours: Number(draft!.graceHours), decryptionCheckDays: Number(draft!.decryptionCheckDays), scheduleNote: draft!.scheduleNote,
      });
      set(out);
      setNote({ ok: true, text: "Saved. Recorded in the audit log." });
    } catch (e) {
      setNote({ ok: false, text: toApiError(e).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-4 p-5">
        <h2 className="font-semibold text-paper">Monitoring</h2>
        <label className="flex items-start gap-2 text-sm text-paper/80">
          <input type="checkbox" checked={draft.monitoringEnabled} onChange={(e) => setDraft({ ...draft, monitoringEnabled: e.target.checked })} className="mt-1 accent-[rgb(var(--accent))]" />
          The nightly backup schedule is active: treat a missing backup as overdue.
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Expected every (hours)"><Input type="number" min={1} max={168} value={draft.expectedIntervalHours} onChange={(e) => setDraft({ ...draft, expectedIntervalHours: Number(e.target.value) })} /></Field>
          <Field label="Grace (hours)"><Input type="number" min={1} max={72} value={draft.graceHours} onChange={(e) => setDraft({ ...draft, graceHours: Number(e.target.value) })} /></Field>
          <Field label="Decryption check (days)"><Input type="number" min={1} max={365} value={draft.decryptionCheckDays} onChange={(e) => setDraft({ ...draft, decryptionCheckDays: Number(e.target.value) })} /></Field>
        </div>
        <Field label="Schedule note"><Input value={draft.scheduleNote} maxLength={120} onChange={(e) => setDraft({ ...draft, scheduleNote: e.target.value })} /></Field>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void save()} disabled={busy}><Save className="h-4 w-4" aria-hidden /> Save</Button>
          <span className="text-xs text-paper/50">Last changed <Dual at={data.settings.updatedAt} compact />{data.settings.updatedBy ? ` by ${data.settings.updatedBy}` : ""}</span>
        </div>
        {note && <Notice tone={note.ok ? "positive" : "danger"} title={note.ok ? "Saved" : "Not saved"}>{note.text}</Notice>}
      </Card>

      <Card className="space-y-3 p-5">
        <h2 className="font-semibold text-paper">Trust and switches (server environment)</h2>
        <p className="text-xs text-paper/55">Set in Vercel, not here, so a compromised Admin Center session can&apos;t change them (docs/DATA_GUARDIAN_ADMIN_SETUP.md).</p>
        {[
          ["DATA_GUARDIAN_MANIFEST_PUBLIC_KEY", t.manifestKeyConfigured, t.manifestKeyFingerprint ?? "not set"],
          ["DATA_GUARDIAN_RECOVERY_PUBLIC_KEY", t.recoveryKeyConfigured, t.recoveryKeyFingerprint ?? "not set"],
          ["DATA_GUARDIAN_SOURCE_LABEL", true, t.sourceLabel],
          ["DATA_GUARDIAN_RECOVERY_ENABLED", t.recoveryEnabled, t.recoveryEnabled ? "true" : "off"],
          ["DATA_GUARDIAN_MASS_RECOVERY_ENABLED", t.massRecoveryEnabled, t.massRecoveryEnabled ? "true" : "off"],
        ].map(([name, ok, value]) => (
          <div key={name as string} className="flex items-start gap-2 text-sm">
            {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden /> : <CircleSlash className="mt-0.5 h-4 w-4 shrink-0 text-paper/40" aria-hidden />}
            <div className="min-w-0"><p className="font-mono text-[0.72rem] text-paper/80">{name as string}</p><p className="truncate font-mono text-[0.7rem] text-paper/50">{value as string}</p></div>
          </div>
        ))}
        {t.problems.map((p) => <p key={p} className="text-xs text-danger">{p}</p>)}
      </Card>
    </div>
  );
}
