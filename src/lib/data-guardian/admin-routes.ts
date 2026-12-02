/* ════════════════════════════════════════════════════════════════
   DATA GUARDIAN IN THE ADMIN API
   Every route needs recovery.manage, which only Super Admin holds (no
   setting widens it). The database checks it again in every function.

   What reaches the server
     import      the manifest text and its signature, plus the encrypted
                 file's size, SHA-256 and age header as the browser
                 measured them. The encrypted file itself never leaves the
                 owner's computer.
     recovery    ONE account's recovery file, made on the owner's Mac by
                 the local utility, carrying a plan signed with the owner's
                 offline recovery key. Nothing else can authorise a write.

   Executing a recovery or a rollback also needs: the server switch
   DATA_GUARDIAN_RECOVERY_ENABLED=true, a sign-in within the last ten
   minutes, and the target account typed out again.
   ════════════════════════════════════════════════════════════════ */

import { isRecentSignIn } from "@/lib/account/reauth";
import { isUuid } from "@/lib/platform/validate";
import { PlatformError } from "@/lib/platform/server/errors";
import type { AdminRoute, Ctx } from "@/lib/platform/server/admin-api";
import {
  APP_SNAPSHOT_SCHEMA,
  BACKUP_ID,
  MAX_MANIFEST_BYTES,
  MAX_SIGNATURE_BYTES,
  checkManifest,
  checkSource,
  compareObserved,
  ownerCommands,
  splitRecoveryFile,
  type Observed,
} from "./formats";
import { dgConfig, manifestDigest, sha256Hex, verifySignature, type DgConfig } from "./server";

export interface DataGuardianDeps {
  /** The trusted keys and switches, from the deployment's environment. */
  dg?: () => DgConfig;
}

/** Recovery files travel in one request; Vercel accepts at most 4.5 MB. */
export const RECOVERY_MAX_BODY = 4_400_000;
const RECENT_SIGN_IN_SECONDS = 10 * 60;

const config = (ctx: Ctx) => (ctx.deps.dg ?? dgConfig)();
const actorArgs = (ctx: Ctx) => ({ p_actor: ctx.actor.userId });
const bad = (message: string, code = "invalid") => new PlatformError(400, code, message);
const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function trustedStatus(c: DgConfig) {
  return {
    manifestKeyConfigured: Boolean(c.manifestKey),
    manifestKeyFingerprint: c.manifestKeyFingerprint,
    recoveryKeyConfigured: Boolean(c.recoveryKey),
    recoveryKeyFingerprint: c.recoveryKeyFingerprint,
    sourceLabel: c.sourceLabel,
    recoveryEnabled: c.recoveryEnabled,
    massRecoveryEnabled: c.massRecoveryEnabled,
    problems: c.problems,
  };
}

function requireRecentSignIn(ctx: Ctx) {
  if (!isRecentSignIn(ctx.token, RECENT_SIGN_IN_SECONDS)) {
    throw new PlatformError(401, "reauthenticate", "Confirm your password again, then approve within ten minutes.");
  }
}

function requireRecoveryEnabled(c: DgConfig) {
  if (!c.recoveryEnabled) {
    // 409, not 403: the caller is authorised; the server is set not to write.
    throw new PlatformError(409, "recovery_disabled",
      "Recovery execution is switched off on this server (DATA_GUARDIAN_RECOVERY_ENABLED). Previews still work. See docs/DATA_GUARDIAN_ADMIN_SETUP.md.");
  }
}

/** The recovery file, its signature checked against the trusted recovery key. */
function verifiedRecoveryFile(c: DgConfig, raw: unknown) {
  if (!c.recoveryKey) {
    throw new PlatformError(503, "not_configured", "Recovery plans can't be checked: DATA_GUARDIAN_RECOVERY_PUBLIC_KEY isn't set on the server.");
  }
  if (typeof raw !== "string" || !raw.trim()) throw bad("Choose the account's recovery file.");
  const file = splitRecoveryFile(raw);
  if (!file.ok) throw bad(file.error);
  if (!verifySignature(c.recoveryKey, file.value.planText, file.value.signature)) {
    throw bad("The recovery plan's signature isn't from the trusted recovery key. Nothing was checked further.", "untrusted");
  }
  if (sha256Hex(file.value.snapshotText) !== file.value.plan.snapshotSha256) {
    throw bad("The snapshot in this file doesn't match its signed plan. The file was changed after it was made.", "tampered");
  }
  return file.value;
}

function parseObserved(v: unknown): Observed | null {
  const o = asRecord(v);
  if (typeof o.name !== "string" || !Number.isSafeInteger(o.bytes) || typeof o.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(o.sha256)) return null;
  if (!Array.isArray(o.stanzaTypes) || !o.stanzaTypes.every((t) => typeof t === "string" && t.length <= 40) || typeof o.postQuantum !== "boolean") return null;
  return { name: o.name.slice(0, 120), bytes: o.bytes as number, sha256: o.sha256, stanzaTypes: (o.stanzaTypes as string[]).slice(0, 20), postQuantum: o.postQuantum };
}

const intIn = (v: unknown, min: number, max: number) => Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;

export const DATA_GUARDIAN_ROUTES: AdminRoute[] = [
  {
    method: "GET",
    path: "data-guardian/overview",
    permission: "recovery.manage",
    run: async (ctx) => {
      const c = config(ctx);
      const out = asRecord(await ctx.deps.rpc("platform_admin_dg_overview", actorArgs(ctx)));
      const health = asRecord(out.health);
      // Without a trusted key nothing can be verified, whatever is stored.
      if (!c.manifestKey && health.state !== "recovery_required") health.state = "not_configured";
      return { ...out, health, trust: trustedStatus(c) };
    },
  },
  {
    method: "GET",
    path: "data-guardian/backups",
    permission: "recovery.manage",
    run: (ctx) => {
      const q = ctx.query;
      const date = (k: string) => {
        const v = q.get(k);
        if (!v) return null;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw bad("Dates are YYYY-MM-DD.");
        return `${v}T00:00:00Z`;
      };
      const to = date("to");
      const status = q.get("status") ?? "all";
      const sort = q.get("sort") ?? "newest";
      if (!["all", "decrypted", "package_verified", "unverified"].includes(status) || !["newest", "oldest", "accounts", "size"].includes(sort)) {
        throw bad("Unknown filter or sort.");
      }
      const limit = Math.min(Math.max(Number(q.get("limit") ?? 25) || 25, 1), 100);
      const offset = Math.max(Number(q.get("offset") ?? 0) || 0, 0);
      return ctx.deps.rpc("platform_admin_dg_list_backups", {
        ...actorArgs(ctx),
        p_query: (q.get("q") ?? "").replace(/[^0-9A-Za-z-]/g, "").slice(0, 40),
        p_from: date("from"),
        // "to" is inclusive: up to the start of the next day.
        p_to: to ? new Date(Date.parse(to) + 86_400_000).toISOString() : null,
        p_status: status,
        p_sort: sort,
        p_limit: limit,
        p_offset: offset,
      });
    },
  },
  {
    method: "GET",
    path: "data-guardian/backup",
    permission: "recovery.manage",
    run: async (ctx) => {
      const id = ctx.query.get("id") ?? "";
      if (!BACKUP_ID.test(id)) throw bad("That isn't a backup id.");
      const b = await ctx.deps.rpc("platform_admin_dg_get_backup", { ...actorArgs(ctx), p_backup_id: id });
      return { ...asRecord(b), commands: ownerCommands(id) };
    },
  },
  {
    method: "POST",
    path: "data-guardian/import",
    permission: "recovery.manage",
    run: async (ctx) => {
      const c = config(ctx);
      if (!c.manifestKey) {
        throw new PlatformError(503, "not_configured", "Backups can't be verified: DATA_GUARDIAN_MANIFEST_PUBLIC_KEY isn't set on the server.");
      }
      const body = asRecord(ctx.body);
      const text = body.manifest;
      const signature = body.signature;
      if (typeof text !== "string" || typeof signature !== "string") throw bad("Select all three files of the backup.");
      if (text.length > MAX_MANIFEST_BYTES || signature.length > MAX_SIGNATURE_BYTES) throw bad("The manifest or signature is far larger than Data Guardian writes.");
      const observed = parseObserved(body.observed);
      if (!observed) throw bad("The encrypted file's measurements are missing. Select all three files.");

      const checks: { check: string; ok: boolean; detail?: string }[] = [];
      const signed = verifySignature(c.manifestKey, text, signature);
      checks.push({ check: "Manifest signature (Ed25519, trusted server key)", ok: signed });
      if (!signed) throw new PlatformError(400, "untrusted", "The manifest's signature isn't from the trusted Data Guardian key. The package is refused.");
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        throw bad("The manifest is not valid JSON.");
      }
      const m = checkManifest(raw);
      if (!m.ok) throw bad(m.error);
      checks.push({ check: "Manifest format and version", ok: true, detail: `version ${m.value.manifestVersion}` });
      if (m.value.signing?.publicKeyFingerprint && m.value.signing.publicKeyFingerprint !== c.manifestKeyFingerprint) {
        throw bad("The manifest names a different signing key than the trusted one.", "untrusted");
      }
      if (Date.parse(m.value.createdAt) > Date.now() + 5 * 60_000) throw bad("The backup is dated in the future.");
      const source = checkSource(m.value, c.sourceLabel);
      if (!source.ok) throw bad(source.error, "wrong_source");
      checks.push({ check: "Production source", ok: true, detail: m.value.source?.label });
      const same = compareObserved(m.value, observed);
      if (!same.ok) throw bad(same.error, "tampered");
      checks.push({ check: "Encrypted file size and SHA-256 (measured in your browser)", ok: true, detail: `${observed.bytes} bytes` });
      checks.push({ check: "Post-quantum age header", ok: true, detail: observed.stanzaTypes.join(", ") });

      const out = await ctx.deps.rpc("platform_admin_dg_import", {
        ...actorArgs(ctx),
        p_manifest: raw,
        p_manifest_sha256: manifestDigest(text),
        p_signing_fingerprint: c.manifestKeyFingerprint,
        p_package_verified: true,
      });
      return { ...asRecord(out), checks, commands: ownerCommands(m.value.backupId) };
    },
  },
  {
    method: "GET",
    path: "data-guardian/account",
    permission: "recovery.manage",
    run: (ctx) => {
      const q = (ctx.query.get("q") ?? "").trim();
      if (!q || q.length > 254) throw bad("Search by the account's exact UUID or exact email.");
      return ctx.deps.rpc("platform_admin_dg_account", { ...actorArgs(ctx), p_query: q });
    },
  },
  {
    method: "POST",
    path: "data-guardian/inventory",
    permission: "recovery.manage",
    maxBody: 2_000_000,
    run: (ctx) => {
      const list = asRecord(ctx.body).accounts;
      if (list !== undefined && list !== null && (!Array.isArray(list) || list.length > 5000)) throw bad("Give at most 5,000 accounts.");
      const accounts = Array.isArray(list)
        ? list.map((e) => {
            const r = asRecord(e);
            return {
              userId: typeof r.userId === "string" ? r.userId.toLowerCase().slice(0, 36) : null,
              snapshotVersion: Number.isSafeInteger(r.snapshotVersion) ? String(r.snapshotVersion) : null,
              updatedAt: typeof r.updatedAt === "string" ? r.updatedAt.slice(0, 40) : null,
            };
          })
        : null;
      return ctx.deps.rpc("platform_admin_dg_inventory", { ...actorArgs(ctx), p_accounts: accounts });
    },
  },
  {
    method: "POST",
    path: "data-guardian/recovery/prepare",
    permission: "recovery.manage",
    maxBody: RECOVERY_MAX_BODY,
    run: async (ctx) => {
      const c = config(ctx);
      const body = asRecord(ctx.body);
      const file = verifiedRecoveryFile(c, body.file);
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (reason.length < 10 || reason.length > 500) throw bad("Give a recovery reason of 10 to 500 characters.");
      const incident = typeof body.incidentId === "string" && body.incidentId.trim() ? body.incidentId.trim() : null;
      if (body.expectedAccount !== undefined && body.expectedAccount !== file.plan.accountId) {
        throw bad("This recovery file is for a different account than the one you selected.", "wrong_account");
      }
      const out = await ctx.deps.rpc("platform_admin_dg_prepare_recovery", {
        ...actorArgs(ctx),
        p_plan: file.plan,
        p_snapshot: file.snapshotText,
        p_reason: reason,
        p_incident: incident,
        p_app_schema: APP_SNAPSHOT_SCHEMA,
      });
      return { ...asRecord(out), recoveryEnabled: c.recoveryEnabled, operation: file.plan.operation };
    },
  },
  {
    method: "POST",
    path: "data-guardian/recovery/:id/execute",
    permission: "recovery.manage",
    maxBody: RECOVERY_MAX_BODY,
    run: async (ctx) => {
      const c = config(ctx);
      requireRecoveryEnabled(c);
      requireRecentSignIn(ctx);
      const body = asRecord(ctx.body);
      // The Mass recovery runner marks its requests; it needs its own switch,
      // and only restores snapshots that are missing.
      if (body.batch === true && !c.massRecoveryEnabled) {
        throw new PlatformError(409, "mass_recovery_disabled", "Mass recovery is switched off on this server (DATA_GUARDIAN_MASS_RECOVERY_ENABLED).");
      }
      const file = verifiedRecoveryFile(c, body.file);
      if (body.batch === true && file.plan.operation !== "restore_missing") {
        throw bad("Mass recovery only restores missing snapshots. Replace existing data one account at a time.");
      }
      if (body.confirmAccount !== file.plan.accountId) throw bad("Type the account's UUID exactly to confirm the target.", "wrong_account");
      try {
        return await ctx.deps.rpc("platform_admin_dg_execute_recovery", {
          ...actorArgs(ctx),
          p_recovery_id: ctx.params.id,
          p_snapshot: file.snapshotText,
          p_acknowledge_destructive: body.acknowledgeDestructive === true,
        });
      } catch (e) {
        // The transaction rolled back; record why, best effort. Validation refusals aren't failures.
        if (!(e instanceof PlatformError) || !["invalid", "forbidden", "not_found"].includes(e.code)) {
          await ctx.deps
            .rpc("platform_admin_dg_mark_failed", { ...actorArgs(ctx), p_recovery_id: ctx.params.id, p_failure: e instanceof PlatformError ? e.code : "server" })
            .catch(() => {});
        }
        throw e;
      }
    },
  },
  {
    method: "POST",
    path: "data-guardian/recovery/:id/rollback",
    permission: "recovery.manage",
    run: (ctx) => {
      const c = config(ctx);
      requireRecoveryEnabled(c);
      requireRecentSignIn(ctx);
      const body = asRecord(ctx.body);
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (reason.length < 10 || reason.length > 500) throw bad("Give a reason of 10 to 500 characters.");
      if (!intIn(body.expectedVersion, 1, Number.MAX_SAFE_INTEGER)) throw bad("The account's current version is required.");
      return ctx.deps.rpc("platform_admin_dg_rollback_recovery", {
        ...actorArgs(ctx),
        p_recovery_id: ctx.params.id,
        p_expected_version: body.expectedVersion,
        p_reason: reason,
      });
    },
  },
  {
    method: "GET",
    path: "data-guardian/recovery/by-plan",
    permission: "recovery.manage",
    run: (ctx) => {
      const plan = ctx.query.get("plan") ?? "";
      if (!isUuid(plan)) throw bad("That isn't a plan id.");
      return ctx.deps.rpc("platform_admin_dg_recovery_by_plan", { ...actorArgs(ctx), p_plan_id: plan.toLowerCase() });
    },
  },
  {
    method: "GET",
    path: "data-guardian/recoveries",
    permission: "recovery.manage",
    run: (ctx) => {
      const target = ctx.query.get("target");
      if (target && !isUuid(target)) throw bad("That isn't an account UUID.");
      return ctx.deps.rpc("platform_admin_dg_list_recoveries", {
        ...actorArgs(ctx),
        p_target: target ? target.toLowerCase() : null,
        p_limit: Math.min(Math.max(Number(ctx.query.get("limit") ?? 25) || 25, 1), 100),
        p_offset: Math.max(Number(ctx.query.get("offset") ?? 0) || 0, 0),
      });
    },
  },
  {
    method: "GET",
    path: "data-guardian/config",
    permission: "recovery.manage",
    run: async (ctx) => ({ settings: await ctx.deps.rpc("platform_admin_dg_get_config", actorArgs(ctx)), trust: trustedStatus(config(ctx)) }),
  },
  {
    method: "PATCH",
    path: "data-guardian/config",
    permission: "recovery.manage",
    run: async (ctx) => {
      const b = asRecord(ctx.body);
      const values: Record<string, unknown> = {};
      if (b.monitoringEnabled !== undefined) {
        if (typeof b.monitoringEnabled !== "boolean") throw bad("Monitoring is on or off.");
        values.monitoringEnabled = b.monitoringEnabled;
      }
      if (b.expectedIntervalHours !== undefined) {
        if (!intIn(b.expectedIntervalHours, 1, 168)) throw bad("The interval is 1 to 168 hours.");
        values.expectedIntervalHours = b.expectedIntervalHours;
      }
      if (b.graceHours !== undefined) {
        if (!intIn(b.graceHours, 1, 72)) throw bad("The grace period is 1 to 72 hours.");
        values.graceHours = b.graceHours;
      }
      if (b.decryptionCheckDays !== undefined) {
        if (!intIn(b.decryptionCheckDays, 1, 365)) throw bad("The decryption check interval is 1 to 365 days.");
        values.decryptionCheckDays = b.decryptionCheckDays;
      }
      if (b.scheduleNote !== undefined) {
        if (typeof b.scheduleNote !== "string" || b.scheduleNote.length > 120) throw bad("The schedule note is at most 120 characters.");
        values.scheduleNote = b.scheduleNote;
      }
      if (!Object.keys(values).length) throw bad("Nothing to change.");
      return { settings: await ctx.deps.rpc("platform_admin_dg_update_config", { ...actorArgs(ctx), p_values: values }), trust: trustedStatus(config(ctx)) };
    },
  },
];
