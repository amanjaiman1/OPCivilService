import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { handleAdminRequest, type AdminDeps } from "@/lib/platform/server/admin-api";
import { permissionsFor, type PlatformRole } from "@/lib/platform/roles";
import {
  APP_SNAPSHOT_SCHEMA,
  checkManifest,
  checkPlan,
  checkReport,
  checkSource,
  classifyFile,
  compareObserved,
  fileNames,
  ownerCommands,
  parseAgeHeader,
  splitRecoveryFile,
  type Manifest,
} from "@/lib/data-guardian/formats";
import { dgConfig, keyFingerprint, manifestDigest, sha256Hex, verifySignature } from "@/lib/data-guardian/server";
import { handleStatusReport } from "@/lib/data-guardian/report-route";
import { STORE_VERSION } from "@/lib/store";

/* Data Guardian in the Admin Center, with fake dependencies and keys made
   here. Every backup, plan and report below is SYNTHETIC; no real key, no
   network. The database side is supabase/tests/data_guardian.sql. */

const keypair = () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return { privateKey, publicKey, pem: publicKey.export({ type: "spki", format: "pem" }).toString() };
};
const MANIFEST_KEY = keypair();
const RECOVERY_KEY = keypair();
const OTHER_KEY = keypair();
const signText = (key: KeyObject, text: string) => sign(null, Buffer.from(text), key).toString("base64");

const ID = "20261202T020621953Z-a15782";
const ACCOUNT = "0e000000-0000-4000-8000-000000000005";
const SUPER = "0a000000-0000-4000-8000-000000000001";
const AGE_HEADER = Buffer.from(readFileSync(join(import.meta.dirname, "fixtures", "age-pq-header.b64"), "utf8"), "base64");
const ENCRYPTED = Buffer.concat([AGE_HEADER, Buffer.from("synthetic encrypted payload bytes")]);
const ENC_SHA = createHash("sha256").update(ENCRYPTED).digest("hex");

function manifestFor(over: Record<string, unknown> = {}, signer = MANIFEST_KEY): { text: string; sig: string; raw: Record<string, unknown> } {
  const raw = {
    format: "doordie-dataguardian-manifest",
    manifestVersion: 2,
    backupId: ID,
    createdAt: "2026-12-02T02:06:21.953Z",
    backupFile: { name: fileNames(ID).backup, bytes: ENCRYPTED.length, sha256: ENC_SHA, md5: "0".repeat(32) },
    content: { formatVersion: 1, accountCount: 63, accountsDigest: "a".repeat(64), jsonBytes: 100, jsonSha256: "b".repeat(64), gzipBytes: 50, gzipSha256: "c".repeat(64) },
    encryption: { tool: "age", ageVersion: "v1.4.0", postQuantum: true, stanzaTypes: ["mlkem768x25519"], recipients: ["sha256:0123"] },
    signing: { algorithm: "ed25519", publicKeyFingerprint: keyFingerprint(signer.publicKey) },
    source: { label: "doordie", table: "public.chronicle_state" },
    tool: { name: "doordie-dataguardian", version: "0.2.1", gitSha: null },
    ...over,
  };
  const text = JSON.stringify(raw, null, 2) + "\n";
  return { text, sig: signText(signer.privateKey, text) + "\n", raw };
}

const observed = (over: Record<string, unknown> = {}) => ({
  name: fileNames(ID).backup,
  bytes: ENCRYPTED.length,
  sha256: ENC_SHA,
  ...(parseAgeHeader(AGE_HEADER) as { ok: true; value: { stanzaTypes: string[]; postQuantum: boolean } }).value,
  ...over,
});

const SNAPSHOT = '{"profile":{"name":"SYNTHETIC","onboardedAt":"2026-06-01"},"journal":[{"date":"2026-10-01","data":{"nested":1}}],"big":12345678901234567890}';
function recoveryFile(over: Record<string, unknown> = {}, opts: { signer?: KeyObject; snapshot?: string; tamper?: boolean } = {}) {
  const snapshot = opts.snapshot ?? SNAPSHOT;
  const now = Date.now();
  const plan = {
    format: "doordie-dataguardian-recovery-plan",
    formatVersion: 1,
    planId: "f0000000-0000-4000-8000-0000000000a1",
    operation: "replace",
    accountId: ACCOUNT,
    backupId: ID,
    manifestSha256: "sha256:" + "4".repeat(64),
    snapshotSha256: sha256Hex(snapshot),
    snapshotVersion: 7,
    schemaVersion: 19,
    createdAt: new Date(now - 60_000).toISOString(),
    expiresAt: new Date(now + 3600_000).toISOString(),
    ...over,
  };
  const planText = JSON.stringify(plan);
  const head = JSON.stringify({
    app: "the-upsc-chronicle",
    schemaVersion: 19,
    exportedAt: "2026-12-02T02:06:21.953Z",
    account: { id: plan.accountId },
    dataGuardian: { backupId: ID, snapshotVersion: 7 },
    dataGuardianPlan: planText,
    dataGuardianPlanSignature: signText(opts.signer ?? RECOVERY_KEY.privateKey, planText),
  });
  const body = opts.tamper ? snapshot.replace("SYNTHETIC", "TAMPERED!") : snapshot;
  return `${head.slice(0, -1)},"data":${body}}\n`;
}

/* ── the three-file package ──────────────────────────────────────── */

test("file roles come from exact Drive names; renamed copies are refused", () => {
  const n = fileNames(ID);
  assert.deepEqual(classifyFile(n.backup), { role: "backup", backupId: ID });
  assert.deepEqual(classifyFile(n.manifest), { role: "manifest", backupId: ID });
  assert.deepEqual(classifyFile(n.signature), { role: "signature", backupId: ID });
  assert.equal(classifyFile(`dataguardian-${ID} (1).json.gz.age`), null);
  assert.equal(classifyFile("backup.json"), null);
});

test("manifest checks: format, version, file binding, post-quantum, hashes", () => {
  assert.ok(checkManifest(manifestFor().raw).ok);
  const bad = (o: Record<string, unknown>) => checkManifest(manifestFor(o).raw);
  assert.match((bad({ manifestVersion: 3 }) as { error: string }).error, /isn't supported/);
  assert.match((bad({ format: "something-else" }) as { error: string }).error, /not a Data Guardian manifest/);
  assert.match((bad({ backupFile: { name: "other.age", bytes: 1, sha256: ENC_SHA, md5: "0".repeat(32) } }) as { error: string }).error, /different encrypted file/);
  assert.match((bad({ encryption: { tool: "age", postQuantum: false, recipients: ["x"] } }) as { error: string }).error, /not post-quantum/);
  assert.match((bad({ content: { formatVersion: 9 } }) as { error: string }).error, /content format/);
});

test("the age header is read without the payload, and must be post-quantum", () => {
  const h = parseAgeHeader(AGE_HEADER);
  assert.ok(h.ok && h.value.postQuantum && h.value.stanzaTypes[0] === "mlkem768x25519");
  const legacy = parseAgeHeader(Buffer.from("age-encryption.org/v1\n-> X25519 abc\nxyz\n--- mac\n"));
  assert.ok(legacy.ok && !legacy.value.postQuantum);
  assert.equal(parseAgeHeader(Buffer.from("PK\x03\x04 not age")).ok, false);
});

test("a corrupted, truncated or swapped encrypted file is caught against the manifest", () => {
  const m = manifestFor().raw as unknown as Manifest;
  assert.ok(compareObserved(m, observed()).ok);
  assert.match((compareObserved(m, observed({ sha256: "f".repeat(64) })) as { error: string }).error, /SHA-256/);
  assert.match((compareObserved(m, observed({ bytes: 10 })) as { error: string }).error, /incomplete or corrupted/);
  assert.match((compareObserved(m, observed({ name: fileNames("20261201T020621953Z-000000").backup })) as { error: string }).error, /name/);
});

test("synthetic test backups and other sources are refused for production", () => {
  const m = (label: string) => manifestFor({ source: { label, table: "public.chronicle_state" } }).raw as unknown as Manifest;
  assert.ok(checkSource(m("doordie"), "doordie").ok);
  assert.match((checkSource(m("synthetic"), "doordie") as { error: string }).error, /test backup/);
  assert.match((checkSource(m("staging"), "doordie") as { error: string }).error, /not "doordie"/);
});

test("signatures: only the trusted key verifies; one changed byte fails; malformed signatures fail", () => {
  const { text, sig } = manifestFor();
  assert.ok(verifySignature(MANIFEST_KEY.publicKey, text, sig));
  assert.equal(verifySignature(OTHER_KEY.publicKey, text, sig), false);
  assert.equal(verifySignature(MANIFEST_KEY.publicKey, text.replace('"accountCount": 63', '"accountCount": 64'), sig), false);
  assert.equal(verifySignature(MANIFEST_KEY.publicKey, text, "not-base64"), false);
  assert.equal(verifySignature(null, text, sig), false);
});

test("server config: keys from the environment, recovery off by default, the two keys must differ", () => {
  const c = dgConfig({ DATA_GUARDIAN_MANIFEST_PUBLIC_KEY: MANIFEST_KEY.pem, DATA_GUARDIAN_RECOVERY_PUBLIC_KEY: RECOVERY_KEY.pem });
  assert.ok(c.manifestKey && c.recoveryKey && !c.recoveryEnabled && c.sourceLabel === "doordie");
  assert.equal(c.manifestKeyFingerprint, keyFingerprint(MANIFEST_KEY.publicKey));
  const same = dgConfig({ DATA_GUARDIAN_MANIFEST_PUBLIC_KEY: MANIFEST_KEY.pem, DATA_GUARDIAN_RECOVERY_PUBLIC_KEY: MANIFEST_KEY.pem });
  assert.equal(same.recoveryKey, null);
  assert.ok(same.problems.some((p) => p.includes("must differ")));
  assert.ok(dgConfig({ DATA_GUARDIAN_MANIFEST_PUBLIC_KEY: "garbage" }).problems.length);
  assert.equal(dgConfig({}).manifestKey, null);
});

test("the server's schema constant follows the store", () => {
  assert.equal(APP_SNAPSHOT_SCHEMA, STORE_VERSION);
});

/* ── recovery files and plans ──────────────────────────────────── */

test("a recovery file splits into plan and snapshot text without re-encoding (precision kept)", () => {
  const f = splitRecoveryFile(recoveryFile());
  assert.ok(f.ok);
  assert.equal(f.value.snapshotText, SNAPSHOT);
  assert.ok(f.value.snapshotText.includes("12345678901234567890"));
  assert.equal(sha256Hex(f.value.snapshotText), f.value.plan.snapshotSha256);
});

test("recovery files: unsigned, malformed, mismatched or expired are refused", () => {
  assert.match((splitRecoveryFile("{not json") as { error: string }).error, /not valid JSON/);
  assert.match((splitRecoveryFile(JSON.stringify({ app: "the-upsc-chronicle", account: { id: ACCOUNT }, data: {} })) as { error: string }).error, /no signed plan/);
  assert.match((splitRecoveryFile(recoveryFile({ expiresAt: new Date(Date.now() - 1000).toISOString() })) as { error: string }).error, /expired/);
  assert.equal(checkPlan({ format: "doordie-dataguardian-recovery-plan", formatVersion: 2 }).ok, false);
  const wrong = recoveryFile().replace(`"account":{"id":"${ACCOUNT}"}`, '"account":{"id":"0e000000-0000-4000-8000-0000000000ff"}');
  assert.match((splitRecoveryFile(wrong) as { error: string }).error, /doesn't match its plan/);
});

/* ── status reports ─────────────────────────────────────────────── */

const report = (over: Record<string, unknown> = {}, at = Date.now()) => ({
  format: "doordie-dataguardian-status-report",
  formatVersion: 1,
  reportId: "e0000000-0000-4000-8000-000000000001",
  kind: "backup_failed",
  sentAt: new Date(at).toISOString(),
  sourceLabel: "doordie",
  toolVersion: "0.3.0",
  errorCode: "database_auth",
  ...over,
});

test("status reports: format, kinds, replay window, small details only", () => {
  assert.ok(checkReport(report()).ok);
  assert.match((checkReport(report({}, Date.now() - 20 * 60_000)) as { error: string }).error, /replay/);
  assert.match((checkReport(report({}, Date.now() + 20 * 60_000)) as { error: string }).error, /replay/);
  assert.equal(checkReport(report({ kind: "delete_everything" })).ok, false);
  assert.equal(checkReport(report({ kind: "backup_succeeded", errorCode: undefined })).ok, false, "a success names its backup");
  assert.equal(checkReport(report({ detail: { stack: "x".repeat(200) } })).ok, false);
  assert.equal(checkReport(report({ reportId: "not-a-uuid" })).ok, false);
});

function reportRequest(body: unknown) {
  return new Request("https://doordie.example/api/data-guardian/report", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
}
const trusted = () => dgConfig({ DATA_GUARDIAN_MANIFEST_PUBLIC_KEY: MANIFEST_KEY.pem, DATA_GUARDIAN_RECOVERY_PUBLIC_KEY: RECOVERY_KEY.pem });

test("the report endpoint: signed reports recorded, forged or replayed ones refused, unconfigured server refuses", async () => {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps = { rpc: async <T>(fn: string, args: Record<string, unknown>) => (calls.push({ fn, args }), { status: "recorded" } as T), now: Date.now, config: trusted };
  const text = JSON.stringify(report());
  let res = await handleStatusReport(reportRequest({ report: text, signature: signText(MANIFEST_KEY.privateKey, text) }), deps);
  assert.equal(res.status, 200);
  assert.equal(calls.at(-1)?.fn, "platform_admin_dg_record_report");

  res = await handleStatusReport(reportRequest({ report: text, signature: signText(OTHER_KEY.privateKey, text) }), deps);
  assert.equal(res.status, 401, "forged signature");
  const old = JSON.stringify(report({}, Date.now() - 3600_000));
  res = await handleStatusReport(reportRequest({ report: old, signature: signText(MANIFEST_KEY.privateKey, old) }), deps);
  assert.equal(res.status, 400, "a replay outside the window");
  res = await handleStatusReport(reportRequest({ report: "{bad", signature: signText(MANIFEST_KEY.privateKey, "{bad") }), deps);
  assert.equal(res.status, 400);

  const ok = JSON.stringify(report({ kind: "backup_succeeded", errorCode: undefined, backupId: ID }));
  const m = manifestFor();
  res = await handleStatusReport(reportRequest({ report: ok, signature: signText(MANIFEST_KEY.privateKey, ok), manifest: m.text, manifestSignature: m.sig }), deps);
  assert.equal(res.status, 200);
  assert.equal(calls.at(-1)?.args.p_manifest_sha256, manifestDigest(m.text));
  const syn = manifestFor({ source: { label: "synthetic" } });
  res = await handleStatusReport(reportRequest({ report: ok, signature: signText(MANIFEST_KEY.privateKey, ok), manifest: syn.text, manifestSignature: syn.sig }), deps);
  assert.equal(res.status, 400, "a synthetic manifest in a production report");

  const before = calls.length;
  res = await handleStatusReport(reportRequest({ report: text, signature: "x" }), { ...deps, config: () => dgConfig({}) });
  assert.equal(res.status, 503);
  assert.equal(calls.length, before, "nothing reached the database");
});

/* ── the Admin API routes ──────────────────────────────────────── */

const TOKENS: Record<string, { id: string; role: PlatformRole | null }> = {
  "t-super": { id: SUPER, role: "super_admin" },
  "t-admin": { id: "0b000000-0000-4000-8000-000000000002", role: "admin" },
  "t-mod": { id: "0c000000-0000-4000-8000-000000000003", role: "moderator" },
  "t-student": { id: "0d000000-0000-4000-8000-000000000004", role: null },
};

/** A token whose sign-in (`amr`) was `ageSeconds` ago. Only read after the fake verify() accepts it. */
function jwtWithSignInAge(name: string, ageSeconds: number) {
  const now = Math.floor(Date.now() / 1000);
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${enc({ alg: "none" })}.${enc({ sub: name, iat: now, amr: [{ method: "password", timestamp: now - ageSeconds }] })}.sig`;
}

function fakeDeps(env: Record<string, string> = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps: AdminDeps = {
    verify: async (token) => {
      const name = token.includes(".") ? JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub : token;
      const t = TOKENS[name];
      return t ? { id: t.id, email: `${name}@example.invalid` } : null;
    },
    whoami: async (id) => {
      const t = Object.values(TOKENS).find((x) => x.id === id);
      return t?.role ? { role: t.role, permissions: permissionsFor(t.role) } : null;
    },
    rpc: async <T>(fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      if (fn === "platform_admin_dg_overview") return { health: { state: "healthy", issues: [] } } as T;
      return { fn, status: "ok" } as T;
    },
    setBan: async () => {},
    signScreenshot: async () => null,
    revalidate: () => {},
    allowMutation: () => true,
    dg: () => dgConfig({ DATA_GUARDIAN_MANIFEST_PUBLIC_KEY: MANIFEST_KEY.pem, DATA_GUARDIAN_RECOVERY_PUBLIC_KEY: RECOVERY_KEY.pem, ...env }),
  };
  return { deps, calls };
}

async function api(deps: AdminDeps, method: string, path: string, token: string, body?: unknown) {
  const headers: Record<string, string> = { "sec-fetch-site": "same-origin", authorization: `Bearer ${token}` };
  const raw = body === undefined ? undefined : JSON.stringify(body);
  if (raw) headers["content-type"] = "application/json";
  const res = await handleAdminRequest(new Request(`https://doordie.example/api/admin/${path}`, { method, headers, body: raw }), path.split("?")[0].split("/"), deps);
  return { status: res.status, body: (await res.json()) as { data?: Record<string, unknown>; error?: string; code?: string }, cache: res.headers.get("cache-control") };
}

const importBody = (o: { text?: string; sig?: string; obs?: Record<string, unknown> } = {}) => {
  const m = manifestFor();
  return { manifest: o.text ?? m.text, signature: o.sig ?? m.sig, observed: observed(o.obs) };
};

test("only a Super Admin reaches Data Guardian; admins, moderators and students get 403 and nothing runs", async () => {
  for (const t of ["t-admin", "t-mod", "t-student"]) {
    const { deps, calls } = fakeDeps();
    for (const [method, path, body] of [
      ["GET", "data-guardian/overview"],
      ["POST", "data-guardian/import", importBody()],
      ["GET", "data-guardian/account?q=a@b.c"],
      ["POST", "data-guardian/recovery/prepare", { file: recoveryFile(), reason: "a valid reason here" }],
      ["POST", `data-guardian/recovery/${ACCOUNT}/execute`, { file: recoveryFile(), confirmAccount: ACCOUNT }],
    ] as [string, string, unknown?][]) {
      assert.equal((await api(deps, method, path, t, body)).status, 403, `${t} ${method} ${path}`);
    }
    assert.equal(calls.length, 0);
  }
  const { deps } = fakeDeps();
  const ok = await api(deps, "GET", "data-guardian/overview", "t-super");
  assert.equal(ok.status, 200);
  assert.equal(ok.cache, "private, no-store");
});

test("import: a valid package is recorded with its digest; every kind of bad package is refused before the database", async () => {
  const { deps, calls } = fakeDeps();
  const res = await api(deps, "POST", "data-guardian/import", "t-super", importBody());
  assert.equal(res.status, 200);
  const rec = calls.find((c) => c.fn === "platform_admin_dg_import");
  assert.equal(rec?.args.p_manifest_sha256, manifestDigest(manifestFor().text));
  assert.equal(rec?.args.p_package_verified, true);

  const refused: [string, Record<string, unknown>, RegExp][] = [
    ["missing signature", { ...importBody(), signature: undefined }, /all three files/],
    ["missing encrypted file", { ...importBody(), observed: undefined }, /measurements are missing/],
    ["invalid signature", importBody({ sig: signText(OTHER_KEY.privateKey, manifestFor().text) }), /trusted Data Guardian key/],
    ["tampered manifest", importBody({ text: manifestFor().text.replace('"accountCount": 63', '"accountCount": 64') }), /trusted Data Guardian key/],
    ["tampered encrypted file", importBody({ obs: { sha256: "f".repeat(64) } }), /SHA-256/],
    ["unexpected size", importBody({ obs: { bytes: 5 } }), /incomplete or corrupted/],
    ["mismatched ids", importBody({ obs: { name: fileNames("20261201T020621953Z-000000").backup } }), /name/],
    ["legacy header", importBody({ obs: { postQuantum: false, stanzaTypes: ["X25519"] } }), /post-quantum/],
  ];
  for (const [label, body, message] of refused) {
    const before = calls.length;
    const r = await api(deps, "POST", "data-guardian/import", "t-super", body);
    assert.ok(r.status >= 400, label);
    assert.match(r.body.error ?? "", message, label);
    assert.equal(calls.length, before, `${label} reached the database`);
  }
  // Signed by the same key but for an unsupported version, or a synthetic run.
  for (const [label, over, message] of [
    ["unsupported format", { manifestVersion: 1 }, /isn't supported/],
    ["synthetic backup", { source: { label: "synthetic", table: "public.chronicle_state" } }, /test backup/],
  ] as [string, Record<string, unknown>, RegExp][]) {
    const m = manifestFor(over);
    const r = await api(deps, "POST", "data-guardian/import", "t-super", importBody({ text: m.text, sig: m.sig }));
    assert.equal(r.status, 400, label);
    assert.match(r.body.error ?? "", message);
  }
  // A key the server doesn't trust can't be smuggled in through the manifest.
  const foreign = manifestFor({}, OTHER_KEY);
  const r = await api(deps, "POST", "data-guardian/import", "t-super", importBody({ text: foreign.text, sig: foreign.sig }));
  assert.equal(r.status, 400);
  // Without the trusted key configured, nothing is accepted.
  const bare = fakeDeps({ DATA_GUARDIAN_MANIFEST_PUBLIC_KEY: "" });
  assert.equal((await api(bare.deps, "POST", "data-guardian/import", "t-super", importBody())).status, 503);
});

test("recovery preview needs a plan signed by the OFFLINE recovery key; the manifest key can't authorise one", async () => {
  const { deps, calls } = fakeDeps();
  const ok = await api(deps, "POST", "data-guardian/recovery/prepare", "t-super", { file: recoveryFile(), reason: "Journal lost in a sync bug", incidentId: "INC-1" });
  assert.equal(ok.status, 200);
  const prep = calls.find((c) => c.fn === "platform_admin_dg_prepare_recovery");
  assert.equal(prep?.args.p_snapshot, SNAPSHOT, "the snapshot text is passed through untouched");
  assert.equal(prep?.args.p_app_schema, STORE_VERSION);

  for (const [label, body, code] of [
    ["signed by the manifest key", { file: recoveryFile({}, { signer: MANIFEST_KEY.privateKey }), reason: "a valid reason here" }, "untrusted"],
    ["changed after signing", { file: recoveryFile({}, { tamper: true }), reason: "a valid reason here" }, "tampered"],
    ["wrong selected account", { file: recoveryFile(), reason: "a valid reason here", expectedAccount: "0e000000-0000-4000-8000-0000000000ff" }, "wrong_account"],
    ["no reason", { file: recoveryFile(), reason: "short" }, "invalid"],
    ["malformed", { file: "{]", reason: "a valid reason here" }, "invalid"],
  ] as [string, Record<string, unknown>, string][]) {
    const before = calls.length;
    const r = await api(deps, "POST", "data-guardian/recovery/prepare", "t-super", body);
    assert.equal(r.body.code, code, label);
    assert.equal(calls.length, before, `${label} reached the database`);
  }
});

test("execute and rollback: off by default, then need a recent sign-in and the typed account", async () => {
  const off = fakeDeps();
  const body = { file: recoveryFile(), confirmAccount: ACCOUNT, acknowledgeDestructive: true };
  let r = await api(off.deps, "POST", `data-guardian/recovery/${ACCOUNT}/execute`, jwtWithSignInAge("t-super", 30), body);
  assert.equal(r.body.code, "recovery_disabled");
  assert.equal(off.calls.length, 0);

  const on = fakeDeps({ DATA_GUARDIAN_RECOVERY_ENABLED: "true" });
  r = await api(on.deps, "POST", `data-guardian/recovery/${ACCOUNT}/execute`, jwtWithSignInAge("t-super", 3600), body);
  assert.equal(r.body.code, "reauthenticate", "a sign-in an hour old is not fresh");
  r = await api(on.deps, "POST", `data-guardian/recovery/${ACCOUNT}/execute`, jwtWithSignInAge("t-super", 30), { ...body, confirmAccount: "0e000000-0000-4000-8000-0000000000ff" });
  assert.equal(r.body.code, "wrong_account");
  assert.equal(on.calls.length, 0);
  r = await api(on.deps, "POST", `data-guardian/recovery/${ACCOUNT}/execute`, jwtWithSignInAge("t-super", 30), body);
  assert.equal(r.status, 200);
  assert.equal(on.calls.at(-1)?.fn, "platform_admin_dg_execute_recovery");
  assert.equal(on.calls.at(-1)?.args.p_snapshot, SNAPSHOT);

  r = await api(on.deps, "POST", `data-guardian/recovery/${ACCOUNT}/rollback`, jwtWithSignInAge("t-super", 3600), { reason: "Wrong recovery point", expectedVersion: 4 });
  assert.equal(r.body.code, "reauthenticate");
  r = await api(on.deps, "POST", `data-guardian/recovery/${ACCOUNT}/rollback`, jwtWithSignInAge("t-super", 30), { reason: "Wrong recovery point", expectedVersion: 4 });
  assert.equal(r.status, 200);
});

test("a failure during execution is recorded without content; a validation refusal is not a failure", async () => {
  const { deps, calls } = fakeDeps({ DATA_GUARDIAN_RECOVERY_ENABLED: "true" });
  const { PlatformError } = await import("@/lib/platform/server/errors");
  deps.rpc = (async (fn: string, args: Record<string, unknown>) => {
    calls.push({ fn, args });
    if (fn === "platform_admin_dg_execute_recovery") throw new PlatformError(409, "safety_copy_failed", "The current snapshot could not be preserved.");
    return null;
  }) as AdminDeps["rpc"];
  const r = await api(deps, "POST", `data-guardian/recovery/${ACCOUNT}/execute`, jwtWithSignInAge("t-super", 30), { file: recoveryFile(), confirmAccount: ACCOUNT });
  assert.equal(r.body.code, "safety_copy_failed");
  const mark = calls.find((c) => c.fn === "platform_admin_dg_mark_failed");
  assert.equal(mark?.args.p_failure, "safety_copy_failed");
  assert.ok(!JSON.stringify(mark).includes("SYNTHETIC"));
});

test("owner commands are built from validated ids only", () => {
  const c = ownerCommands(ID, ACCOUNT);
  assert.match(c.verify, /^node bin\/dg\.mjs verify --backup 20261202T020621953Z-a15782 --identity "\$HOME\/DoOrDie-SecureKeys\/recovery-pq\.txt"$/);
  assert.match(c.recoverAccount, new RegExp(`--account ${ACCOUNT} --out "\\$HOME/DataGuardianRecovery"$`));
  assert.match(c.verifyLocal, /--from "\$HOME\/DataGuardianCopies"/);
  assert.deepEqual(ownerCommands("$(rm -rf ~)"), {});
  assert.deepEqual(ownerCommands(ID, "x; rm -rf ~"), {});
});

test("the migration keeps recovery Super Admin only and closes every new function to browsers", () => {
  const sql = readFileSync(join(import.meta.dirname, "..", "supabase", "migrations", "20261225120000_data_guardian.sql"), "utf8");
  const roles = sql.slice(sql.indexOf("platform_role_permissions"), sql.indexOf("-- 2. Tables"));
  assert.equal((roles.match(/recovery\.manage/g) ?? []).length, 1, "granted to exactly one role");
  assert.ok(roles.indexOf("recovery.manage") < roles.indexOf("when 'admin'"), "and that role is super_admin");
  for (const m of sql.matchAll(/create or replace function public\.(platform_admin_dg_\w+)\(/g)) {
    const body = sql.slice(m.index, sql.indexOf("\n$$;", m.index));
    if (m[1] !== "platform_admin_dg_record_report") assert.match(body, /platform_dg_assert\(p_actor\)/, `${m[1]} checks the actor`);
  }
  assert.match(sql, /revoke all on function %s from public, anon, authenticated/);
  assert.doesNotMatch(sql, /grant [^;]*to (anon|authenticated)/i);
});

test("the Mass recovery runner needs its own switch and only restores missing snapshots", async () => {
  const one = fakeDeps({ DATA_GUARDIAN_RECOVERY_ENABLED: "true" });
  const fresh = jwtWithSignInAge("t-super", 30);
  let r = await api(one.deps, "POST", `data-guardian/recovery/${ACCOUNT}/execute`, fresh, { file: recoveryFile({ operation: "restore_missing" }), confirmAccount: ACCOUNT, batch: true });
  assert.equal(r.body.code, "mass_recovery_disabled");
  const mass = fakeDeps({ DATA_GUARDIAN_RECOVERY_ENABLED: "true", DATA_GUARDIAN_MASS_RECOVERY_ENABLED: "true" });
  r = await api(mass.deps, "POST", `data-guardian/recovery/${ACCOUNT}/execute`, fresh, { file: recoveryFile(), confirmAccount: ACCOUNT, batch: true });
  assert.match(r.body.error ?? "", /only restores missing snapshots/);
  r = await api(mass.deps, "POST", `data-guardian/recovery/${ACCOUNT}/execute`, fresh, { file: recoveryFile({ operation: "restore_missing" }), confirmAccount: ACCOUNT, batch: true });
  assert.equal(r.status, 200);
  assert.equal(dgConfig({ DATA_GUARDIAN_MASS_RECOVERY_ENABLED: "true" }).massRecoveryEnabled, false, "mass needs recovery enabled too");
});
