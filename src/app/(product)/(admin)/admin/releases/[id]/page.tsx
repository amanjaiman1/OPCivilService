import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ReleaseEditorPage } from "@/components/admin/releases/editor";
import { AdminLoader } from "@/components/admin/admin-loader";
import { discoverEnabled } from "@/lib/discover/mode";

/** One release in Release Studio, in its six stages. A 404 wherever Discover is off. */
export default async function ReleaseEditorRoute({ params }: { params: Promise<{ id: string }> }) {
  if (!discoverEnabled()) notFound();
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  return (
    <Suspense fallback={<AdminLoader label="Opening the release…" />}>
      <ReleaseEditorPage id={id.toLowerCase()} />
    </Suspense>
  );
}
