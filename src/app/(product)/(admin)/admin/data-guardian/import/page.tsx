"use client";

import { Card } from "@/components/ui/card";
import { PackageImport } from "@/components/admin/data-guardian/package-import";

export default function ImportBackupPage() {
  return (
    <div className="space-y-4">
      <Card className="space-y-2 p-5">
        <h2 className="font-semibold text-paper">Import a recovery backup</h2>
        <p className="text-sm text-paper/65">
          Each backup in the Google Drive folder <span className="font-semibold text-paper/80">DoOrDie Data Guardian Backups</span> is three files with one id:
        </p>
        <ul className="space-y-1 font-mono text-[0.72rem] text-paper/70">
          <li>dataguardian-&lt;BACKUP-ID&gt;.json.gz.age — encrypted student snapshots</li>
          <li>dataguardian-&lt;BACKUP-ID&gt;.manifest.json — the manifest</li>
          <li>dataguardian-&lt;BACKUP-ID&gt;.manifest.json.sig — its signature</li>
        </ul>
        <p className="text-xs text-paper/50">
          Checked here: the signature (with the server&apos;s own trusted key, never one in the package), the manifest&apos;s format and version, that it is a production backup, and that the encrypted file&apos;s size and SHA-256 match. A package that passes is <em>verified</em>, not decrypted or restored.
        </p>
      </Card>
      <PackageImport />
    </div>
  );
}
