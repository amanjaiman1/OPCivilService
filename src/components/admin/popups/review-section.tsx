"use client";

/* Everything checked before publishing, in one place: what must be fixed,
   what's worth a second look, who it reaches and what else runs then. */

import Link from "next/link";
import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { HistoryList, When } from "@/components/admin/ui";
import { AUDIENCE, MODE, PRIORITY } from "@/lib/popups/content";
import { campaignProblems } from "@/lib/popups/schema";
import type { AdminCampaignDetail } from "@/lib/popups/types";
import type { Draft } from "./editor-state";
import { EditorSection } from "./fields";
import { PriorityBadge, StateBadge, n } from "./common";

export function checklist(draft: Pick<Draft, "definition" | "mode" | "audience" | "delivery" | "priority" | "endsAt">) {
  return campaignProblems(draft);
}

export function ReviewSection({ draft, detail }: { draft: Draft; detail: AdminCampaignDetail }) {
  const { errors, warnings } = checklist(draft);
  const interrupt = draft.delivery.interrupt ?? (draft.priority === "critical" ? "safe_moment" : "next_opening");
  return (
    <div className="space-y-4">
      <EditorSection title="Before it goes out">
        {errors.length === 0 ? (
          <p className="inline-flex items-center gap-2 text-sm font-medium text-positive">
            <CircleCheck className="h-4 w-4" aria-hidden /> Ready to publish.
          </p>
        ) : (
          <ul className="space-y-1.5" aria-label="To fix before publishing">
            {errors.map((e) => (
              <li key={e} className="flex items-start gap-2 text-sm text-danger">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {e}
              </li>
            ))}
          </ul>
        )}
        {warnings.length > 0 && (
          <ul className="space-y-1.5" aria-label="Worth a second look">
            {warnings.map((w) => (
              <li key={w} className="flex items-start gap-2 text-xs leading-relaxed text-warning">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {w}
              </li>
            ))}
          </ul>
        )}
      </EditorSection>

      <EditorSection title="What students get">
        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-paper/55">Priority</dt>
          <dd className="text-paper">{PRIORITY[draft.priority].label}: <span className="text-paper/70">{PRIORITY[draft.priority].description}</span></dd>
          <dt className="text-paper/55">Delivery</dt>
          <dd className="text-paper">{MODE[draft.mode].label}: <span className="text-paper/70">{MODE[draft.mode].description}</span></dd>
          <dt className="text-paper/55">If the app is open</dt>
          <dd className="text-paper/80">{interrupt === "safe_moment" ? "At the next safe moment" : "At the next opening"}</dd>
          <dt className="text-paper/55">Audience</dt>
          <dd className="text-paper">
            {AUDIENCE[draft.audience.type].label}
            {detail.estimate?.estimate !== null && detail.estimate?.estimate !== undefined && (
              <span className="text-paper/70"> · about {n(detail.estimate.estimate)} accounts (as last saved)</span>
            )}
          </dd>
          <dt className="text-paper/55">Dates</dt>
          <dd className="text-paper/80">
            {draft.startsAt ? <When at={draft.startsAt} /> : "From publishing"} to {draft.endsAt ? <When at={draft.endsAt} /> : "until it's ended"}
          </dd>
        </dl>
      </EditorSection>

      <EditorSection
        title="Running at the same time"
        description="A student sees at most one popup per opening of the app, and the daily limits apply across campaigns. The others wait their turn."
      >
        {detail.overlaps.length ? (
          <ul className="space-y-2">
            {detail.overlaps.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm">
                <Link href={`/admin/popups/${o.id}`} className="min-w-0 truncate font-medium text-paper hover:underline">
                  {o.name}
                </Link>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-paper/60">
                  <StateBadge state={o.state} />
                  <PriorityBadge priority={o.priority} />
                  {MODE[o.mode].label}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-paper/55">No other campaign runs in these dates.</p>
        )}
      </EditorSection>

      <EditorSection title="History" description="Every change, publication and test, newest first.">
        <HistoryList entries={detail.history} />
        {detail.revisions.length > 0 && (
          <div className="pt-2">
            <p className="mb-1.5 text-[0.78rem] font-semibold text-paper/60">Copies kept of what students saw</p>
            <ul className="space-y-1 text-xs text-paper/65">
              {detail.revisions.slice(0, 8).map((r) => (
                <li key={r.id}>
                  Revision {r.revision}, version {r.deliveryVersion}: {r.reason} · <When at={r.createdAt} />
                  {r.actorEmail ? ` · ${r.actorEmail}` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}
      </EditorSection>
    </div>
  );
}
