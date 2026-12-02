"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, BarChart3, Pencil } from "lucide-react";
import { useAdminActor } from "@/components/admin/admin-context";
import { AdminHeader, ErrorPanel, LoadingRows, When } from "@/components/admin/ui";
import { ResultsView } from "@/components/admin/popups/results";
import { LinkButton, ModeBadge, PriorityBadge, StateBadge } from "@/components/admin/popups/common";
import { useAdmin } from "@/lib/platform/client";
import type { PopupAnalytics } from "@/lib/popups/types";

export default function PopupResultsPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAdminActor();
  const allowed = can("popups.analytics.read");
  const analytics = useAdmin<PopupAnalytics>(allowed ? `popups/${id}/analytics` : null);
  const a = analytics.data;

  return (
    <div className="space-y-6">
      <Link href="/admin/popups" className="inline-flex items-center gap-1.5 text-xs font-semibold text-paper/65 hover:text-paper">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Popup Studio
      </Link>
      <AdminHeader
        icon={BarChart3}
        title={a ? `Results: ${a.campaign.name}` : "Results"}
        description={
          a ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <StateBadge state={a.campaign.state} />
              <PriorityBadge priority={a.campaign.priority} />
              <ModeBadge mode={a.campaign.mode} />
              {a.campaign.startsAt && (
                <span className="text-paper/60">
                  from <When at={a.campaign.startsAt} />
                  {a.campaign.endsAt && (
                    <>
                      {" "}
                      to <When at={a.campaign.endsAt} />
                    </>
                  )}
                </span>
              )}
            </span>
          ) : (
            "What students did with the campaign, counted from their apps' confirmations."
          )
        }
        actions={
          can("popups.manage") && (
            <LinkButton href={`/admin/popups/${id}`}>
              <Pencil className="h-3.5 w-3.5" aria-hidden /> Open the campaign
            </LinkButton>
          )
        }
      />
      {!allowed ? (
        <ErrorPanel error={{ message: "Your role doesn't include Popup Studio's results." }} />
      ) : (
        <>
          <ErrorPanel error={analytics.error} onRetry={analytics.reload} />
          {analytics.loading && !a ? <LoadingRows rows={4} /> : a ? <ResultsView analytics={a} /> : null}
        </>
      )}
    </div>
  );
}
