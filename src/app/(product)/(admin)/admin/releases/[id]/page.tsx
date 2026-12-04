import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ReleaseWorkspace } from "@/components/admin/releases/release-workspace";
import { AdminLoader } from "@/components/admin/admin-loader";
import { discoverEnabled } from "@/lib/discover/mode";

/** One release in Release Studio: its page, Express Studio or Creative Studio (?view=). A 404 wherever Discover is off. */
export default async function ReleaseRoute({ params }: { params: Promise<{ id: string }> }) {
  if (!discoverEnabled()) notFound();
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  return (
    <Suspense fallback={<AdminLoader label="Opening the release…" />}>
      <ReleaseWorkspace id={id.toLowerCase()} />
    </Suspense>
  );
}
