# Data Guardian: owner setup for the Admin Center

What the owner does, once, to connect the Admin Center's Data Guardian
section to the backup system. Nothing here is done by a pull request or by
the website itself: each step is the owner's, in Supabase, Vercel or on the
Mac.

Before this: Data Guardian itself is set up and has made at least one
backup (`DoOrDie-DataGuardian/docs/SETUP.md`, Steps 1–10).

Until these steps are done the section still opens for a Super Admin and
says "Integration not configured". Nothing breaks.

## 1. Run the migration (Supabase SQL Editor)

`supabase/migrations/20261225120000_data_guardian.sql` needs every earlier
migration, in filename order. Check the newest one already applied:

```sql
select to_regclass('public.chronicle_accounts') is not null  as sync_safety,
       to_regclass('public.platform_attention_versions') is not null as admin_attention,
       to_regclass('public.platform_dg_backups') is not null as data_guardian;
```

If `sync_safety` or `admin_attention` is false, run the missing migrations
first ([ADMIN_SETUP.md](ADMIN_SETUP.md), "Run the migrations"). Then paste
the whole Data Guardian migration into the SQL Editor and run it. It is safe
to run again. It creates four `platform_dg_*` tables and their functions,
adds the `recovery.manage` permission for Super Admin, and changes no
student data.

Check it:

```sql
select count(*) from public.platform_dg_backups;              -- 0 at first
select monitoring_enabled from public.platform_dg_config;      -- false
select has_function_privilege('authenticated', 'public.platform_admin_dg_overview(uuid)', 'execute'); -- false
```

## 2. Give the website the manifest public key (Vercel)

The key that checks manifests and status reports is the **public** half of
Data Guardian's signing key. On the Mac:

```sh
cat "$HOME/Library/Application Support/DoOrDie-DataGuardian/manifest-signing.pub.pem"
```

(It is also the GitHub variable `DG_MANIFEST_SIGNING_PUBLIC_KEY`.)

Vercel → the project → Settings → Environment Variables → add for
**Production** (and Preview only if you want to test there):

| Name | Value |
| --- | --- |
| `DATA_GUARDIAN_MANIFEST_PUBLIC_KEY` | The whole PEM, `-----BEGIN PUBLIC KEY-----` to `-----END PUBLIC KEY-----`. Multi-line is fine; `\n` escapes also work. |
| `DATA_GUARDIAN_SOURCE_LABEL` | Optional. Only if Data Guardian runs with a `DG_SOURCE_LABEL` other than `doordie`. |

Never put the private key (`manifest-signing.key.pem`) in Vercel.

## 3. Make the offline recovery key (Mac) and give Vercel its public half

The recovery key signs recovery plans. Its private half stays on the Mac and
is never stored in GitHub, Vercel or Google Drive.

```sh
mkdir -p "$HOME/DoOrDie-SecureKeys" && chmod 700 "$HOME/DoOrDie-SecureKeys"
node -e '
const c = require("node:crypto"), fs = require("node:fs");
const dir = process.env.HOME + "/DoOrDie-SecureKeys";
const { privateKey, publicKey } = c.generateKeyPairSync("ed25519");
fs.writeFileSync(dir + "/recovery-plan-signing.pem", privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600, flag: "wx" });
fs.writeFileSync(dir + "/recovery-plan-signing.pub.pem", publicKey.export({ type: "spki", format: "pem" }), { flag: "wx" });
console.log("fingerprint sha256:" + c.createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("hex").slice(0, 32));
'
cat "$HOME/DoOrDie-SecureKeys/recovery-plan-signing.pub.pem"
```

It refuses to overwrite an existing key (`flag: "wx"`). Data Guardian 0.3
replaces this with `node tools/macos/dg-setup.mjs recovery-key`
([DATA_GUARDIAN_PROMPTS.md](DATA_GUARDIAN_PROMPTS.md), prompt 1).

Keep an offline copy of `recovery-plan-signing.pem` with the age identity
(for example the same encrypted USB stick). Losing it only means making a new
one and updating Vercel; nobody can recover data with it alone.

Add to Vercel, Production:

| Name | Value |
| --- | --- |
| `DATA_GUARDIAN_RECOVERY_PUBLIC_KEY` | The whole public PEM printed above |

It must differ from the manifest key; the server refuses it otherwise.

## 4. Leave execution off

Don't add these yet:

| Name | Effect when `true` |
| --- | --- |
| `DATA_GUARDIAN_RECOVERY_ENABLED` | Allows executing and rolling back a recovery. Previews work without it. |
| `DATA_GUARDIAN_MASS_RECOVERY_ENABLED` | Also allows Mass recovery's batch runner (needs the first as well) |

Turn `DATA_GUARDIAN_RECOVERY_ENABLED` on when a recovery is needed, or for a
rehearsal, and off again afterwards. Turn the mass switch on only after a
rehearsal on a disposable project
([DISASTER_RECOVERY_RUNBOOK.md](DISASTER_RECOVERY_RUNBOOK.md)).

## 5. Redeploy and check

Vercel reads environment variables at deployment: redeploy Production.

Admin Center → Data Guardian → **Recovery settings** → "Trust and switches":

- `DATA_GUARDIAN_MANIFEST_PUBLIC_KEY` configured, with a fingerprint. It
  must equal `signing.publicKeyFingerprint` in any manifest in the Drive
  folder (open one `.manifest.json`).
- `DATA_GUARDIAN_RECOVERY_PUBLIC_KEY` configured, with the fingerprint the
  command in step 3 printed.
- Both execution switches off.
- No problems listed.

## 6. Import the latest backup

Admin Center → Data Guardian → **Import backup** → the three files of the
newest backup in Drive → **Verify package**. It should say "Encrypted
package verified" and appear in **Backup history**. Then decrypt it on the
Mac ([DATA_GUARDIAN_RECOVERY.md](DATA_GUARDIAN_RECOVERY.md), "Import a
backup", step 5).

## 7. Monitoring

Turn monitoring on only once nightly backups are actually scheduled
(`DG_SCHEDULED_BACKUPS_ENABLED=true` in the Data Guardian repository and a
scheduled run seen in its Actions tab). Then Recovery settings →
**Monitoring**: on, expected interval 24 hours, grace 6 hours, decryption
check every 30 days, and a note such as "nightly 21:47 UTC (03:17 IST)".

While it is off, an old backup shows as "Unknown" rather than "Overdue":
the Admin Center doesn't claim a schedule it can't see.

## 8. Missed-backup alerts

The Admin Center computes health only when someone opens it. To hear about a
backup that never ran:

- **Failed runs**: GitHub notifies the person who last changed the
  workflow's schedule when a scheduled run fails. Keep Actions notifications
  on in GitHub → Settings → Notifications, at least for failed workflows.
- **Runs that never start** (schedule disabled, repository archived, Actions
  outage): nothing in GitHub reports these. Options, none built yet:
  - a free external check-in monitor that alerts when the workflow's final
    step hasn't pinged it in 30 hours (the ping would be added to Data
    Guardian's workflow);
  - status reports (Data Guardian 0.3) plus opening the Admin Center weekly;
    "Overdue" appears once monitoring is on.

## 9. Status reports (after Data Guardian 0.3)

With prompt 1 of [DATA_GUARDIAN_PROMPTS.md](DATA_GUARDIAN_PROMPTS.md)
implemented, the worker posts signed reports to
`https://<your domain>/api/data-guardian/report`. Give Data Guardian that
address (the new GitHub variable it introduces). No new secret is needed:
reports are signed with the manifest key the worker already has.

## Checklist

| Step | Done when |
| --- | --- |
| Migration | `platform_dg_config` exists; `authenticated` can't execute `platform_admin_dg_overview` |
| Manifest key | Recovery settings shows it, fingerprint equals the manifests' |
| Recovery key | Recovery settings shows it; private half only on the Mac and offline |
| Switches | Both off |
| First import | "Encrypted package verified"; listed in Backup history |
| Decryption | `dg verify --identity` says VERIFIED |
| Monitoring | On only after a scheduled run is seen |
