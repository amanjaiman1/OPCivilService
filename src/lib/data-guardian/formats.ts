/* ════════════════════════════════════════════════════════════════
   DATA GUARDIAN FORMATS
   The files and messages the independent backup system
   (amanjaiman1/DoOrDie-DataGuardian) produces, as the Admin Center
   accepts them. Pure: no Node or browser APIs, so the same checks run in
   the browser (on the owner's files, which never leave it) and on the
   server (before anything is recorded).

   manifest            dataguardian-<id>.manifest.json, manifest format 2
                       (DataGuardian src/manifest.mjs). Signed, plaintext,
                       holds no account ids or content.
   status report       a signed message from the worker or the owner's
                       Mac: a backup succeeded or failed, a backup was
                       decrypted or recovery-tested. Format 1, defined here
                       (docs/DATA_GUARDIAN_ARCHITECTURE.md, "Integration contract").
   recovery file       one account, from `dg recover --plan` on the owner's
                       Mac: the app's own backup format plus a plan signed
                       with the owner's offline RECOVERY key. Format 1.
   ════════════════════════════════════════════════════════════════ */

export const BACKUP_ID = /^\d{8}T\d{9}Z-[0-9a-f]{6}$/;
/**
 * The snapshot schema this app version writes (STORE_VERSION in
 * lib/store.ts, kept separate so the server needn't load the client store;
 * tests/data-guardian.test.ts checks the two agree). A recovery whose
 * snapshot is newer than this is refused.
 */
export const APP_SNAPSHOT_SCHEMA = 20;
export const MANIFEST_FORMAT = "doordie-dataguardian-manifest";
export const SUPPORTED_MANIFEST_VERSIONS = [2] as const;
export const SUPPORTED_CONTENT_FORMATS = [1] as const;
export const REPORT_FORMAT = "doordie-dataguardian-status-report";
export const PLAN_FORMAT = "doordie-dataguardian-recovery-plan";
export const REPORT_KINDS = ["backup_succeeded", "backup_failed", "decryption_verified", "recovery_tested"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HEX64 = /^[0-9a-f]{64}$/;

export const fileNames = (id: string) => ({
  backup: `dataguardian-${id}.json.gz.age`,
  manifest: `dataguardian-${id}.manifest.json`,
  signature: `dataguardian-${id}.manifest.json.sig`,
});

/** The largest encrypted backup the browser will hash (the current one is about 70 KB). */
export const MAX_ENCRYPTED_BYTES = 512 * 1024 * 1024;
export const MAX_MANIFEST_BYTES = 64 * 1024;
export const MAX_SIGNATURE_BYTES = 1024;

export type FileRole = "backup" | "manifest" | "signature";
const ROLE_PATTERN: [FileRole, RegExp][] = [
  ["signature", /^dataguardian-(\d{8}T\d{9}Z-[0-9a-f]{6})\.manifest\.json\.sig$/],
  ["manifest", /^dataguardian-(\d{8}T\d{9}Z-[0-9a-f]{6})\.manifest\.json$/],
  ["backup", /^dataguardian-(\d{8}T\d{9}Z-[0-9a-f]{6})\.json\.gz\.age$/],
];

/**
 * Which of the three files this is, by its exact Drive name. Browsers may
 * add " (1)" to a second download of the same name; that is refused rather
 * than guessed, because the name binds the file to its backup.
 */
export function classifyFile(name: string): { role: FileRole; backupId: string } | null {
  for (const [role, re] of ROLE_PATTERN) {
    const m = re.exec(name);
    if (m) return { role, backupId: m[1] };
  }
  return null;
}

export interface Manifest {
  format: typeof MANIFEST_FORMAT;
  manifestVersion: number;
  backupId: string;
  createdAt: string;
  backupFile: { name: string; bytes: number; sha256: string; md5: string };
  content: { formatVersion: number; accountCount: number; accountsDigest: string; jsonBytes: number; jsonSha256: string; gzipBytes: number; gzipSha256: string };
  encryption: { tool: "age"; ageVersion?: string; postQuantum: boolean; stanzaTypes?: string[]; recipients: string[] };
  signing?: { algorithm: string; publicKeyFingerprint: string };
  source?: { label?: string; table?: string };
  tool?: { name?: string; version?: string; gitSha?: string | null };
}

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

function isObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}
const int = (v: unknown, min = 0) => Number.isSafeInteger(v) && (v as number) >= min;

/** The same rules as Data Guardian's own `validate()`, plus the website's: post-quantum, plausible sizes. */
export function checkManifest(raw: unknown): Checked<Manifest> {
  if (!isObject(raw) || raw.format !== MANIFEST_FORMAT) return fail("This is not a Data Guardian manifest.");
  if (!(SUPPORTED_MANIFEST_VERSIONS as readonly number[]).includes(raw.manifestVersion as number))
    return fail(`Manifest version ${String(raw.manifestVersion)} isn't supported here (supported: ${SUPPORTED_MANIFEST_VERSIONS.join(", ")}).`);
  if (typeof raw.backupId !== "string" || !BACKUP_ID.test(raw.backupId)) return fail("The manifest's backup id is malformed.");
  if (typeof raw.createdAt !== "string" || Number.isNaN(Date.parse(raw.createdAt))) return fail("The manifest's creation time is malformed.");
  const f = raw.backupFile;
  if (!isObject(f) || f.name !== fileNames(raw.backupId).backup) return fail("The manifest names a different encrypted file than its backup id.");
  if (!int(f.bytes, 1) || typeof f.sha256 !== "string" || !HEX64.test(f.sha256) || typeof f.md5 !== "string" || !/^[0-9a-f]{32}$/.test(f.md5))
    return fail("The manifest's file hashes are missing or malformed.");
  const c = raw.content;
  if (!isObject(c) || !(SUPPORTED_CONTENT_FORMATS as readonly number[]).includes(c.formatVersion as number))
    return fail("The backup's content format isn't supported here.");
  if (!int(c.accountCount) || typeof c.accountsDigest !== "string" || !HEX64.test(c.accountsDigest)) return fail("The manifest's account summary is malformed.");
  if (!int(c.jsonBytes) || !int(c.gzipBytes) || typeof c.jsonSha256 !== "string" || !HEX64.test(c.jsonSha256) || typeof c.gzipSha256 !== "string" || !HEX64.test(c.gzipSha256))
    return fail("The manifest's content hashes are malformed.");
  const e = raw.encryption;
  if (!isObject(e) || e.tool !== "age" || !Array.isArray(e.recipients) || !e.recipients.length) return fail("The manifest's encryption details are missing.");
  if (e.postQuantum !== true) return fail("This backup is not post-quantum encrypted. It is refused.");
  if ((f.bytes as number) > MAX_ENCRYPTED_BYTES) return fail("The encrypted file is larger than the Admin Center accepts.");
  return { ok: true, value: raw as unknown as Manifest };
}

/**
 * The first lines of an age file (the header is plain text even though the
 * body is encrypted): the version line and one "-> <type> ..." line per
 * recipient. Reads only the header; never the payload.
 */
export function parseAgeHeader(headBytes: Uint8Array): Checked<{ stanzaTypes: string[]; postQuantum: boolean }> {
  const text = new TextDecoder("utf-8", { fatal: false }).decode(headBytes);
  if (!text.startsWith("age-encryption.org/v1\n")) return fail("The encrypted file doesn't start with an age header. It may be corrupted or not an age file.");
  const types: string[] = [];
  for (const line of text.split("\n").slice(1)) {
    if (line.startsWith("---")) break;
    const m = /^-> (\S+)/.exec(line);
    if (m) types.push(m[1]);
  }
  if (!types.length) return fail("The age header names no recipients.");
  const pq = types.every((t) => t === "mlkem768x25519" || t === "mlkem768p256tag" || t === "mlkem768p256tagv2");
  return { ok: true, value: { stanzaTypes: types, postQuantum: pq } };
}

export interface Observed {
  name: string;
  bytes: number;
  sha256: string;
  stanzaTypes: string[];
  postQuantum: boolean;
}

/** The encrypted file as hashed locally, against what the signed manifest says. */
export function compareObserved(m: Manifest, o: Observed): Checked<true> {
  if (o.name !== m.backupFile.name) return fail("The encrypted file's name doesn't match the manifest.");
  if (o.bytes !== m.backupFile.bytes) return fail(`The encrypted file is ${o.bytes} bytes; the manifest says ${m.backupFile.bytes}. It is incomplete or corrupted.`);
  if (o.sha256 !== m.backupFile.sha256) return fail("The encrypted file's SHA-256 doesn't match the manifest. It is corrupted or was replaced.");
  if (!o.postQuantum) return fail("The encrypted file's header is not post-quantum.");
  return { ok: true, value: true };
}

/** Production backups only: the synthetic test runs label themselves "synthetic". */
export function checkSource(m: Manifest, expectedLabel: string): Checked<true> {
  const label = m.source?.label ?? "";
  if (label === "synthetic" || /test|synthetic|demo/i.test(label)) return fail(`This is a "${label}" test backup. It can't be used for production recovery.`);
  if (label !== expectedLabel) return fail(`This backup comes from "${label}", not "${expectedLabel}". It is refused.`);
  if (m.source?.table && m.source.table !== "public.chronicle_state") return fail("This backup covers a different table.");
  return { ok: true, value: true };
}

/* ── status reports ─────────────────────────────────────────────── */

export interface StatusReport {
  format: typeof REPORT_FORMAT;
  formatVersion: 1;
  reportId: string;
  kind: ReportKind;
  sentAt: string;
  sourceLabel: string;
  toolVersion?: string;
  backupId?: string;
  manifestSha256?: string;
  errorCode?: string;
  detail?: Record<string, string | number | boolean | null>;
}

/** Reports are accepted within this window of the server's clock, once each. */
export const REPORT_WINDOW_MS = 15 * 60_000;

export function checkReport(raw: unknown, now = Date.now()): Checked<StatusReport> {
  if (!isObject(raw) || raw.format !== REPORT_FORMAT || raw.formatVersion !== 1) return fail("Not a Data Guardian status report (format 1).");
  if (typeof raw.reportId !== "string" || !UUID.test(raw.reportId)) return fail("The report id must be a lowercase UUID.");
  if (!(REPORT_KINDS as readonly string[]).includes(raw.kind as string)) return fail("Unknown report kind.");
  if (typeof raw.sentAt !== "string" || Number.isNaN(Date.parse(raw.sentAt))) return fail("The report time is malformed.");
  if (Math.abs(now - Date.parse(raw.sentAt)) > REPORT_WINDOW_MS) return fail("The report is too old or from the future. It is refused (replay protection).");
  if (typeof raw.sourceLabel !== "string" || !/^[a-z0-9-]{1,40}$/.test(raw.sourceLabel)) return fail("The report's source label is malformed.");
  if (raw.toolVersion !== undefined && (typeof raw.toolVersion !== "string" || raw.toolVersion.length > 20)) return fail("The tool version is malformed.");
  const needsBackup = raw.kind !== "backup_failed";
  if (needsBackup && (typeof raw.backupId !== "string" || !BACKUP_ID.test(raw.backupId))) return fail("The report must name its backup.");
  if (raw.backupId !== undefined && (typeof raw.backupId !== "string" || !BACKUP_ID.test(raw.backupId))) return fail("The backup id is malformed.");
  if (raw.kind === "backup_failed" && (typeof raw.errorCode !== "string" || !/^[a-z_]{1,40}$/.test(raw.errorCode)))
    return fail("A failure report needs an error code (lowercase letters and underscores).");
  if (raw.detail !== undefined) {
    if (!isObject(raw.detail) || Object.keys(raw.detail).length > 12) return fail("The report detail is malformed.");
    for (const [k, v] of Object.entries(raw.detail)) {
      if (!/^[A-Za-z]{1,30}$/.test(k) || !(v === null || ["string", "number", "boolean"].includes(typeof v)) || (typeof v === "string" && v.length > 80))
        return fail("The report detail may hold only short values.");
    }
  }
  return { ok: true, value: raw as unknown as StatusReport };
}

/* ── recovery files ─────────────────────────────────────────────── */

export interface RecoveryPlan {
  format: typeof PLAN_FORMAT;
  formatVersion: 1;
  planId: string;
  operation: "replace" | "restore_missing";
  accountId: string;
  backupId: string;
  manifestSha256: string;
  snapshotSha256: string;
  snapshotVersion: number;
  schemaVersion: number;
  snapshotUpdatedAt?: string;
  createdAt: string;
  expiresAt: string;
}

/** How long a signed plan may be used after the owner made it on the Mac. */
export const MAX_PLAN_LIFETIME_MS = 7 * 24 * 3600_000;

export function checkPlan(raw: unknown, now = Date.now()): Checked<RecoveryPlan> {
  if (!isObject(raw) || raw.format !== PLAN_FORMAT || raw.formatVersion !== 1) return fail("This file has no Data Guardian recovery plan (format 1).");
  if (typeof raw.planId !== "string" || !UUID.test(raw.planId)) return fail("The plan id is malformed.");
  if (raw.operation !== "replace" && raw.operation !== "restore_missing") return fail("Unknown recovery operation.");
  if (typeof raw.accountId !== "string" || !UUID.test(raw.accountId)) return fail("The plan's account id is malformed.");
  if (typeof raw.backupId !== "string" || !BACKUP_ID.test(raw.backupId)) return fail("The plan's backup id is malformed.");
  if (typeof raw.manifestSha256 !== "string" || !/^sha256:[0-9a-f]{64}$/.test(raw.manifestSha256)) return fail("The plan's manifest digest is malformed.");
  if (typeof raw.snapshotSha256 !== "string" || !HEX64.test(raw.snapshotSha256)) return fail("The plan's snapshot digest is malformed.");
  if (!int(raw.snapshotVersion, 1) || !int(raw.schemaVersion)) return fail("The plan's versions are malformed.");
  const created = Date.parse(String(raw.createdAt));
  const expires = Date.parse(String(raw.expiresAt));
  if (Number.isNaN(created) || Number.isNaN(expires) || expires <= created || expires - created > MAX_PLAN_LIFETIME_MS) return fail("The plan's validity period is malformed.");
  if (created > now + 5 * 60_000) return fail("The plan is dated in the future.");
  if (expires < now) return fail("The plan has expired. Make a new one with the local utility.");
  return { ok: true, value: raw as unknown as RecoveryPlan };
}

export interface RecoveryFile {
  plan: RecoveryPlan;
  planText: string;
  signature: string;
  /** The snapshot exactly as stored in the backup: its SHA-256 is the plan's. */
  snapshotText: string;
}

/**
 * Splits a recovery file into its signed plan and the snapshot text, without
 * re-encoding either (a re-encoded snapshot would round large numbers and
 * break its SHA-256). Layout, one JSON object:
 *   {"app":"the-upsc-chronicle", …, "dataGuardianPlan":"<plan JSON>",
 *    "dataGuardianPlanSignature":"<base64>", "data":<snapshot>}
 * `data` must be the last member.
 */
export function splitRecoveryFile(text: string): Checked<RecoveryFile> {
  if (text.length > 9 * 1024 * 1024) return fail("The recovery file is larger than the database accepts (8 MB).");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail("The recovery file is not valid JSON.");
  }
  if (!isObject(parsed) || parsed.app !== "the-upsc-chronicle" || !isObject(parsed.data)) return fail("This is not a DoOrDie account recovery file.");
  if (typeof parsed.dataGuardianPlan !== "string" || typeof parsed.dataGuardianPlanSignature !== "string")
    return fail("This recovery file has no signed plan. Make it with `dg recover --plan` (docs/DATA_GUARDIAN_RECOVERY.md).");
  // The FIRST occurrence: the header before `data` is a flat object whose
  // string values are JSON-escaped, so `,"data":` can't occur inside it,
  // while the snapshot after it may contain its own nested "data" keys.
  const marker = ',"data":';
  const at = text.indexOf(marker);
  const end = text.trimEnd();
  if (at < 0 || !end.endsWith("}")) return fail("The recovery file's layout is not the one the local utility writes.");
  const snapshotText = end.slice(at + marker.length, -1);
  try {
    JSON.parse(snapshotText);
  } catch {
    return fail("The recovery file's layout is not the one the local utility writes.");
  }
  let planRaw: unknown;
  try {
    planRaw = JSON.parse(parsed.dataGuardianPlan);
  } catch {
    return fail("The recovery plan is not valid JSON.");
  }
  const plan = checkPlan(planRaw);
  if (!plan.ok) return plan;
  if (!isObject(parsed.account) || parsed.account.id !== plan.value.accountId) return fail("The file's account doesn't match its plan.");
  return { ok: true, value: { plan: plan.value, planText: parsed.dataGuardianPlan, signature: parsed.dataGuardianPlanSignature, snapshotText } };
}

/* ── commands for the owner's Mac ───────────────────────────────── */

const IDENTITY = '"$HOME/DoOrDie-SecureKeys/recovery-pq.txt"';
const shellSafe = (s: string) => /^[A-Za-z0-9._:-]+$/.test(s);

/** Copyable commands, built only from validated ids (never from free text). */
export function ownerCommands(backupId: string, accountId?: string): Record<string, string> {
  if (!BACKUP_ID.test(backupId) || (accountId !== undefined && !UUID.test(accountId)) || !shellSafe(backupId)) return {};
  const out: Record<string, string> = {
    download: `node bin/dg.mjs download --backup ${backupId} --out "$HOME/DataGuardianCopies"`,
    verify: `node bin/dg.mjs verify --backup ${backupId} --identity ${IDENTITY}`,
    verifyLocal: `node bin/dg.mjs verify --from "$HOME/DataGuardianCopies" --backup ${backupId} --identity ${IDENTITY}`,
    recoverAll: `node bin/dg.mjs recover --backup ${backupId} --identity ${IDENTITY} --out "$HOME/DataGuardianRecovery"`,
  };
  if (accountId) {
    out.recoverAccount = `node bin/dg.mjs recover --backup ${backupId} --identity ${IDENTITY} --account ${accountId} --out "$HOME/DataGuardianRecovery"`;
  }
  return out;
}
