/* ════════════════════════════════════════════════════════════════
   SIGNED STATUS REPORTS  (POST /api/data-guardian/report)
   The worker sends {"report": "<JSON text>", "signature": "<base64>"}
   and, for a successful backup, {"manifest": "<text>",
   "manifestSignature": "<base64>"} too. Both are verified with the
   trusted key before the database sees anything. Accepted once per
   report id, within 15 minutes of the server's clock.
   ════════════════════════════════════════════════════════════════ */

import { json, PlatformError, errorResponse } from "@/lib/platform/server/errors";
import { checkManifest, checkReport, checkSource, MAX_MANIFEST_BYTES, MAX_SIGNATURE_BYTES } from "./formats";
import { dgConfig, manifestDigest, verifySignature, type DgConfig } from "./server";

export interface ReportDeps {
  rpc: <T = unknown>(fn: string, args: Record<string, unknown>) => Promise<T>;
  now: () => number;
  config?: () => DgConfig;
}

const hits: number[] = [];
/** At most 60 reports a minute per server instance. */
function allow(now: number): boolean {
  while (hits.length && now - hits[0] > 60_000) hits.shift();
  if (hits.length >= 60) return false;
  hits.push(now);
  return true;
}

const MAX_BODY = 2 * MAX_MANIFEST_BYTES + 4096;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new PlatformError(400, "invalid", "Signed content is not valid JSON.");
  }
}

export async function handleStatusReport(request: Request, deps: ReportDeps): Promise<Response> {
  try {
    const c = (deps.config ?? dgConfig)();
    if (!c.manifestKey) throw new PlatformError(503, "not_configured", "Status reports are not accepted: no trusted key is configured.");
    if (!allow(deps.now())) throw new PlatformError(429, "rate_limited", "Too many reports.");
    const raw = await request.text();
    if (raw.length > MAX_BODY) throw new PlatformError(413, "too_large", "Report too large.");
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      throw new PlatformError(400, "invalid", "Expected JSON.");
    }
    const { report, signature, manifest, manifestSignature } = body;
    if (typeof report !== "string" || typeof signature !== "string" || report.length > 8192 || signature.length > MAX_SIGNATURE_BYTES) {
      throw new PlatformError(400, "invalid", "A report and its signature are required.");
    }
    if (!verifySignature(c.manifestKey, report, signature)) throw new PlatformError(401, "untrusted", "Signature not valid for the trusted key.");
    const r = checkReport(parseJson(report), deps.now());
    if (!r.ok) throw new PlatformError(400, "invalid", r.error);
    if (r.value.sourceLabel !== c.sourceLabel) throw new PlatformError(400, "wrong_source", "Report from an unexpected source.");

    let manifestRaw: unknown = null;
    let digest: string | null = null;
    if (r.value.kind === "backup_succeeded") {
      if (typeof manifest !== "string" || typeof manifestSignature !== "string" || manifest.length > MAX_MANIFEST_BYTES) {
        throw new PlatformError(400, "invalid", "A success report must include the signed manifest.");
      }
      if (!verifySignature(c.manifestKey, manifest, manifestSignature)) throw new PlatformError(401, "untrusted", "Manifest signature not valid.");
      manifestRaw = parseJson(manifest);
      const m = checkManifest(manifestRaw);
      if (!m.ok) throw new PlatformError(400, "invalid", m.error);
      const s = checkSource(m.value, c.sourceLabel);
      if (!s.ok) throw new PlatformError(400, "wrong_source", s.error);
      digest = manifestDigest(manifest);
      if (m.value.backupId !== r.value.backupId || (r.value.manifestSha256 && r.value.manifestSha256 !== digest)) {
        throw new PlatformError(400, "invalid", "The report and the manifest describe different backups.");
      }
    }
    const out = await deps.rpc("platform_admin_dg_record_report", {
      p_report: r.value,
      p_manifest: manifestRaw,
      p_manifest_sha256: digest,
      p_signing_fingerprint: c.manifestKeyFingerprint,
    });
    return json({ data: out });
  } catch (e) {
    return errorResponse(e);
  }
}
