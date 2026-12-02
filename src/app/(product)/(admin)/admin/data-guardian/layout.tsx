"use client";

import { DatabaseBackup, Lock } from "lucide-react";
import { AdminHeader } from "@/components/admin/ui";
import { useAdminActor } from "@/components/admin/admin-context";
import { DgSectionNav } from "@/components/admin/data-guardian/dg-ui";
import { EmptyState } from "@/components/ui/misc";

/**
 * Data Guardian: backups, verification and student-data recovery. Super
 * Admin only (recovery.manage). The navigation hides it from other roles,
 * and every request is refused by the API and the database for them anyway.
 */
export default function DataGuardianLayout({ children }: { children: React.ReactNode }) {
  const { can } = useAdminActor();
  return (
    <div className="space-y-5">
      <AdminHeader
        icon={DatabaseBackup}
        title="Data Guardian"
        description="Independent, encrypted backups of every student's preparation snapshot, and controlled recovery. Backups are made and decrypted outside this website."
      />
      {can("recovery.manage") ? (
        <>
          <DgSectionNav />
          {children}
        </>
      ) : (
        <EmptyState icon={<Lock className="h-5 w-5" />} title="Super Admin only" description="Backup monitoring and recovery are limited to Super Admins." />
      )}
    </div>
  );
}
