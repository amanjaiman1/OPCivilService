import { notFound } from "next/navigation";
import { ReleaseStudioOverview } from "@/components/admin/releases/overview";
import { discoverEnabled } from "@/lib/discover/mode";

/**
 * Release Studio (Project DISCOVER): the Admin Center's Publishing section.
 * Only where Discover exists: production has no such page before Phase 04.
 * What a role may do is checked by the Admin API on every request; the
 * shell only hides the entry from roles without releases.manage.
 */
export default function ReleaseStudioPage() {
  if (!discoverEnabled()) notFound();
  return <ReleaseStudioOverview />;
}
