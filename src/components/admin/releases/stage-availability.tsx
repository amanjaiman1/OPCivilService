"use client";

import { ShieldCheck, TriangleAlert } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { DiscoverRelease } from "@/lib/discover/schema";
import { STUDIO_STAGES, setAnnounced, setAudience } from "@/lib/discover/studio";
import type { ReleaseCheck } from "@/lib/discover/studio-check";
import { cn } from "@/lib/utils";
import { StageHead, StageIssueList, type StageIssues } from "./fields";

/* Stage 04: who the release is for, and what each feature really needs.
   The requirements come from the code (the inventory): build switches,
   the team's runtime controls, the device, roles. The Studio can't widen
   any of them; it shows them, and flags where the release's words say
   more than the code allows. Students only ever see each feature's real
   state on its page. */

const stage = STUDIO_STAGES[3];

function Toggle({ label, hint, checked, onChange, disabled, testId }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void; disabled: boolean; testId: string }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-2xl border border-line px-4 py-3" data-testid={testId}>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-paper">{label}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-paper/55">{hint}</p>
      </div>
      <Switch label={label} checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}

export function AvailabilityStage({ draft, setDraft, editable, issues, check }: { draft: DiscoverRelease; setDraft: (f: (d: DiscoverRelease) => DiscoverRelease) => void; editable: boolean; issues: StageIssues; check: ReleaseCheck | null }) {
  const a = draft.availability;
  const conflicts = check?.conflicts ?? [];
  const rows = check?.availability ?? [];
  return (
    <section className="space-y-5" aria-labelledby="stage-availability-title" data-testid="stage-availability">
      <StageHead id="stage-availability-title" number={stage.number} title={stage.title} purpose={stage.purpose} />
      <StageIssueList issues={issues} stage="availability" />
      <div className="grid gap-3 md:grid-cols-2">
        <Toggle label="Signed-in students" hint="In the app: Home, Help & feedback, Settings and /discover." checked={a.students} onChange={(v) => setDraft((d) => setAudience(d, { students: v }))} disabled={!editable} testId="availability-students" />
        <Toggle label="The demo" hint="On the sample account. Progress stays in the visit; nothing reaches an account." checked={a.demo} onChange={(v) => setDraft((d) => setAudience(d, { demo: v }))} disabled={!editable} testId="availability-demo" />
        <Toggle label="The public page" hint="/whats-new, for anyone: public-safe features and public links only." checked={a.public} onChange={(v) => setDraft((d) => setAudience(d, { public: v }))} disabled={!editable} testId="availability-public" />
        <Toggle
          label="May be announced"
          hint={draft.kind === "major" ? "Lets you create an announcement in Popup Studio once it's published. Publishing never sends one." : "Only a major release is announced."}
          checked={draft.announcement.enabled}
          onChange={(v) => setDraft((d) => setAnnounced(d, v))}
          disabled={!editable || draft.kind !== "major"}
          testId="availability-announce"
        />
      </div>

      <section aria-labelledby="availability-conflicts" className="space-y-2">
        <h3 id="availability-conflicts" className="text-sm font-semibold text-paper">
          Where the words and the code disagree
        </h3>
        {conflicts.length ? (
          <ul className="space-y-1.5" data-testid="availability-conflicts">
            {conflicts.map((c, i) => (
              <li key={i} className={cn("flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed", c.severity === "blocking" ? "border-danger/30 bg-danger/[0.05] text-danger" : "border-warning/30 bg-warning/[0.06] text-paper/80")}>
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {c.message}
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-xs text-paper/60">
            <ShieldCheck className="h-4 w-4 text-positive" aria-hidden /> {check ? "Nothing claims more than the code allows." : "Checking…"}
          </p>
        )}
      </section>

      <section aria-labelledby="availability-table" className="space-y-2">
        <h3 id="availability-table" className="text-sm font-semibold text-paper">
          What each feature needs ({rows.length})
        </h3>
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[44rem] text-left text-xs" data-testid="availability-rows">
            <thead className="bg-paper/[0.03] text-[0.68rem] uppercase tracking-wide text-paper/50">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">Feature</th>
                <th scope="col" className="px-3 py-2 font-semibold">Where</th>
                <th scope="col" className="px-3 py-2 font-semibold">Needs</th>
                <th scope="col" className="px-3 py-2 font-semibold">Reach</th>
                <th scope="col" className="px-3 py-2 font-semibold">Public page</th>
                <th scope="col" className="px-3 py-2 font-semibold">Limits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.feature} data-feature={r.feature}>
                  <td className="px-3 py-2 font-semibold text-paper">{r.name}</td>
                  <td className="px-3 py-2 text-paper/65">{r.chapter ?? "All changes"}</td>
                  <td className="px-3 py-2 text-paper/75">{r.need}</td>
                  <td className="px-3 py-2 text-paper/65">{r.reach}</td>
                  <td className="px-3 py-2 text-paper/65">{r.publicSafe ? "Shown" : "Left out"}</td>
                  <td className="px-3 py-2 text-paper/55">{[...r.restrictions, ...r.limitations].slice(0, 3).join(" ") || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
