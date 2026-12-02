"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { supabase } from "@/lib/supabase";
import { LIST_LABELS } from "@/lib/sync/integrity";
import type { Counts, DgRecovery } from "@/lib/data-guardian/types";
import { cn } from "@/lib/utils";
import { ThreeBody } from "@/components/ui/loaders";

/** The record groups the preview shows, in the order an aspirant would think of them. Counts only. */
const GROUPS: { key: string; label: string; sensitive?: boolean }[] = [
  { key: "journal", label: "Journal entries" },
  { key: "topicsTouched", label: "Syllabus topics studied" },
  { key: "plans", label: "Roadmap activities" },
  { key: "goals", label: "Goals" },
  { key: "habits", label: "Habits" },
  { key: "mocks", label: "Mock tests" },
  { key: "mistakes", label: "Mistakes" },
  { key: "revisions", label: "Revisions" },
  { key: "currentAffairs", label: "Current affairs" },
  { key: "reflections", label: "Personal Diary entries", sensitive: true },
  { key: "lifeLog", label: "Life and health days", sensitive: true },
  { key: "sleep", label: "Sleep records", sensitive: true },
  { key: "exercise", label: "Exercise records", sensitive: true },
  { key: "reviews", label: "Performance reviews" },
  { key: "accomplished", label: "Accomplishments" },
];
const label = (k: string) => GROUPS.find((g) => g.key === k)?.label ?? (LIST_LABELS as Record<string, string>)[k] ?? k;

/** Current vs recovered, counts only. Sensitive groups are counted, never shown. */
export function CountsTable({ current, recovered, files }: { current: Counts | null | undefined; recovered: Counts | undefined; files?: { current?: number; recovered?: number; missing?: number } }) {
  const keys = GROUPS.map((g) => g.key).filter((k) => (current?.[k] ?? 0) > 0 || (recovered?.[k] ?? 0) > 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm">
        <thead className="text-[0.7rem] uppercase tracking-wide text-paper/50">
          <tr className="border-b border-line"><th className="py-2 text-left font-medium">Records</th><th className="py-2 text-right font-medium">Now</th><th className="py-2 text-right font-medium">From backup</th><th className="py-2 text-right font-medium">Change</th></tr>
        </thead>
        <tbody>
          {keys.map((k) => {
            const now = current?.[k] ?? 0;
            const rec = recovered?.[k] ?? 0;
            const d = rec - now;
            return (
              <tr key={k} className="border-b border-line/50 last:border-0">
                <td className="py-2 text-paper/80">{label(k)}{GROUPS.find((g) => g.key === k)?.sensitive && <span className="ml-1.5 text-[0.65rem] text-paper/40">private: count only</span>}</td>
                <td className="tabular py-2 text-right text-paper/70">{current ? now : "–"}</td>
                <td className="tabular py-2 text-right text-paper">{rec}</td>
                <td className={cn("tabular py-2 text-right font-medium", d > 0 ? "text-positive" : d < 0 ? "text-danger" : "text-paper/40")}>{d > 0 ? `+${d}` : d === 0 ? "=" : d}</td>
              </tr>
            );
          })}
          {files && (
            <tr>
              <td className="py-2 text-paper/80">Attachment references</td>
              <td className="tabular py-2 text-right text-paper/70">{files.current ?? 0}</td>
              <td className="tabular py-2 text-right text-paper">{files.recovered ?? 0}</td>
              <td className={cn("tabular py-2 text-right text-xs", (files.missing ?? 0) > 0 ? "text-warning" : "text-paper/40")}>{(files.missing ?? 0) > 0 ? `${files.missing} file${files.missing === 1 ? "" : "s"} not in Storage` : "all present"}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/** What a preview would do, in words: additions, replacements, removals. */
export function changeSummary(r: DgRecovery): { added: number; removed: number; lists: string[] } {
  const cur = r.counts.current ?? {};
  const rec = r.counts.recovered ?? {};
  let added = 0;
  let removed = 0;
  const lists: string[] = [];
  for (const g of GROUPS) {
    const d = (rec[g.key] ?? 0) - (cur[g.key] ?? 0);
    if (d > 0) added += d;
    if (d < 0) {
      removed -= d;
      lists.push(g.label);
    }
  }
  return { added, removed, lists };
}

/**
 * Re-enter the password: Supabase stamps the new session's `amr` with the
 * time, and the server accepts approvals only within ten minutes of it.
 */
export function FreshSignIn({ email, onDone }: { email: string | null; onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  async function confirm() {
    if (!supabase || !email) return setError("This session has no email to confirm with.");
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    setPassword("");
    if (e) return setError("That password didn't work.");
    setDone(true);
    onDone();
  }
  if (done) return <p className="flex items-center gap-1.5 text-sm text-positive"><KeyRound className="h-4 w-4" aria-hidden /> Identity confirmed. Approve within ten minutes.</p>;
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field label={`Password for ${email ?? "this account"}`} error={error}>
        <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="min-w-[240px]" />
      </Field>
      <Button variant="outline" onClick={() => void confirm()} disabled={busy || !password} aria-busy={busy || undefined}>
        {busy ? <ThreeBody size="inline" /> : <KeyRound className="h-4 w-4" aria-hidden />} Confirm it&apos;s you
      </Button>
    </div>
  );
}

export const STATUS_LABEL: Record<DgRecovery["status"], { label: string; tone: "positive" | "warning" | "danger" | "default" }> = {
  planned: { label: "Previewed", tone: "default" },
  executed: { label: "Executed and verified", tone: "positive" },
  failed: { label: "Failed", tone: "danger" },
  invalidated: { label: "Invalidated: account changed", tone: "warning" },
  expired: { label: "Expired", tone: "default" },
};
