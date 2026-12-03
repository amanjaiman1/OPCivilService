import { LoadingState, ThreeBody } from "@/components/ui/loaders";

/**
 * The Admin Center's waits, in the one loader the whole product uses:
 * Three-Body (Project FLUID). The first check of an Admin Center session is
 * the start-up screen instead (BootScreen, "Checking your access…").
 *
 *   default  in place of a page: an admin page's code or data on its way
 *   compact  a chip held at the top of the page while the admin data the
 *            page shows is loading. It gives way to a section's own loader
 *            (`.fluid-admin-stage`, loaders.css), so one request shows one.
 */
export function AdminLoader({ label = "Loading Admin Center…", compact = false }: {
  label?: string;
  compact?: boolean;
}) {
  if (!compact) return <LoadingState scope="section" label={label} className="min-h-52" />;
  return (
    <div className="fluid-admin-chip flex justify-center self-start pt-3">
      <div role="status" className="flex items-center gap-2.5 rounded-full border border-line bg-card px-4 py-2.5 text-xs font-semibold text-paper shadow-lift">
        <ThreeBody size="inline" />
        {label}
      </div>
    </div>
  );
}
