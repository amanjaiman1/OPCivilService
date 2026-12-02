"use client";

import { Siren } from "lucide-react";
import { Card } from "@/components/ui/card";
import { CommandBlock, Notice } from "@/components/admin/data-guardian/dg-ui";

const ID = '"$HOME/DoOrDie-SecureKeys/recovery-pq.txt"';
const BOOTSTRAP = `-- Supabase Dashboard → SQL Editor (as the project owner). Replace the UUID with
-- the VERIFIED account's id from Authentication → Users, then run.
INSERT INTO public.platform_admin_memberships (user_id, role)
VALUES ('VERIFIED_OWNER_ACCOUNT_UUID', 'super_admin')
ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin';

-- Check it:
SELECT m.user_id, u.email, m.role FROM public.platform_admin_memberships m
JOIN auth.users u ON u.id = m.user_id ORDER BY m.created_at;`;

/**
 * Pathway B, on screen for convenience only: the same steps are in
 * docs/EMERGENCY_ADMIN_RECOVERY.md and docs/DISASTER_RECOVERY_RUNBOOK.md,
 * which work when this website is down.
 */
export default function EmergencyRecoveryPage() {
  return (
    <div className="space-y-4">
      <Notice tone="warning" title="This page is a copy. The originals live outside the website.">
        Everything here works without DoOrDie, Vercel or this Admin Center: it runs on the owner&apos;s Mac with the Data Guardian utility, and in the Supabase Dashboard. Keep a printed or offline copy of docs/EMERGENCY_ADMIN_RECOVERY.md and docs/DISASTER_RECOVERY_RUNBOOK.md.
      </Notice>

      <Card className="space-y-3 p-5">
        <h2 className="flex items-center gap-2 font-semibold text-paper"><Siren className="h-4 w-4 text-danger" aria-hidden /> When the website or the Admin Center is down</h2>
        <p className="text-sm text-paper/65">On the Mac with the recovery identity, in the <code>DoOrDie-DataGuardian</code> folder:</p>
        <div className="grid gap-3 lg:grid-cols-2">
          <CommandBlock label="1. List every backup in Google Drive" command="node bin/dg.mjs list" />
          <CommandBlock label="2. Download one backup's three files" command='node bin/dg.mjs download --backup BACKUP_ID --out "$HOME/DataGuardianCopies"' />
          <CommandBlock label="3. Verify the signature and decrypt in memory" command={`node bin/dg.mjs verify --from "$HOME/DataGuardianCopies" --backup BACKUP_ID --identity ${ID}`} />
          <CommandBlock label="4a. Recover one student's file" command={`node bin/dg.mjs recover --backup BACKUP_ID --identity ${ID} --account STUDENT_UUID --out "$HOME/DataGuardianRecovery"`} />
          <CommandBlock label="4b. Recover every account's file (and index.json)" command={`node bin/dg.mjs recover --backup BACKUP_ID --identity ${ID} --out "$HOME/DataGuardianRecovery"`} />
        </div>
        <p className="text-xs text-paper/55">The recovered files are plaintext student data. Keep them on the Mac only and delete them when done (<code>rm -rf &quot;$HOME/DataGuardianRecovery&quot;</code>).</p>
      </Card>

      <Card className="space-y-3 p-5">
        <h2 className="font-semibold text-paper">When the Super Admin account is lost</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-paper/70">
          <li><strong className="text-paper/85">Role lost, account still there:</strong> run the statement below with the same account&apos;s UUID.</li>
          <li><strong className="text-paper/85">Account deleted:</strong> sign up again on the website with an email you control, confirm it, copy the new account&apos;s UUID from Supabase → Authentication → Users, run the statement with it, then review Admin access for anything obsolete.</li>
          <li><strong className="text-paper/85">Whole Supabase project lost:</strong> follow docs/DISASTER_RECOVERY_RUNBOOK.md. Data Guardian snapshots alone can&apos;t recreate sign-in identities.</li>
        </ul>
        <CommandBlock label="Super Admin bootstrap (Supabase SQL Editor only)" command={BOOTSTRAP} />
        <p className="text-xs text-paper/55">Only the person who controls the Supabase project can do this. There is no emergency login, master password or bypass in DoOrDie, by design.</p>
      </Card>
    </div>
  );
}
