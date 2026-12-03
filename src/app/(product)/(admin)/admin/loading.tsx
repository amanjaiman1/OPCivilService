import { AdminLoader } from "@/components/admin/admin-loader";
import { RouteProgressHold } from "@/components/layout/route-transition";

/**
 * An admin page whose code or data isn't in yet. Like the app's own
 * loading.tsx, it stands in for the page, so the header's page-change loader
 * gives way to it while it's up (`RouteProgressHold`).
 */
export default function Loading() {
  return (
    <>
      <AdminLoader />
      <RouteProgressHold />
    </>
  );
}
