import { announcementDecision } from "./eligibility";
import type { DiscoverRecords } from "./progress";
import { latestFor, type DiscoverSummary } from "./summary";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — a release's announcement, in the popup host
   Popup Studio delivers the announcement under its own rules; this is
   the one thing it can't know by itself: whether a campaign is a
   release's announcement, and whether this student should get it.
   Only the popup host imports this (it's loaded after the app settles),
   so no page carries the delivery rules for nothing.
   ════════════════════════════════════════════════════════════════ */

/**
 * Whether a Popup Studio campaign is a release's announcement, and if so
 * whether this student should be offered it now:
 *
 * - "other": not linked to any release; Popup Studio decides alone.
 * - "announce": the latest release's campaign, for an existing student
 *   who hasn't explored or dismissed it at this announcement revision.
 * - "skip": a release's campaign that must not appear: an older release
 *   (no backlog), a student who already explored or dismissed it, one
 *   who joined after it was published (Home's card is enough), setup
 *   not finished, or a release not meant for students.
 */
export function campaignDecision(
  campaignId: string,
  summary: DiscoverSummary | null,
  input: { records: DiscoverRecords | undefined; onboardedAt: string | undefined },
): "other" | "announce" | "skip" {
  if (!summary) return "other";
  const id = campaignId.toLowerCase();
  if (summary.retiredCampaigns.includes(id)) return "skip";
  const release = summary.releases.find((b) => b.popupCampaignId === id);
  if (!release) return "other";
  const latest = latestFor(summary, "student");
  if (!latest || latest.id !== release.id || summary.source !== "published") return "skip";
  const decision = announcementDecision({
    release: {
      id: release.id,
      kind: release.kind,
      revision: release.revision,
      status: "published",
      announcement: { enabled: release.announce, announceRevision: release.announceRevision },
      publishedAt: release.publishedAt ?? undefined,
    },
    latestId: latest.id,
    record: input.records?.[release.id],
    viewer: "student",
    onboardedAt: input.onboardedAt,
  });
  return decision === "announce" ? "announce" : "skip";
}
