import { Suspense } from "react";
import { notFound } from "next/navigation";
import { NewReleasePage } from "@/components/admin/releases/new-release";
import { AdminLoader } from "@/components/admin/admin-loader";
import { discoverEnabled } from "@/lib/discover/mode";

/** Create a release (Discover ONE): Express Studio or Creative Studio, chosen each time. A 404 wherever Discover is off. */
export default function NewReleaseRoute() {
  if (!discoverEnabled()) notFound();
  return (
    <Suspense fallback={<AdminLoader label="Opening Release Studio…" />}>
      <NewReleasePage />
    </Suspense>
  );
}
