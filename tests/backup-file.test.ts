import { test } from "node:test";
import assert from "node:assert/strict";
import { checkRestoreFile, MAX_RESTORE_BYTES } from "@/lib/backup-file";
import { readCloudSnapshot, SNAPSHOT_KEYS, STORE_VERSION } from "@/lib/store";

/* Settings → Data → "Restore from file": what is accepted and what is refused.
   Synthetic data only. */

const ME = "0e000000-0000-4000-8000-000000000005";
const OTHER = "0e000000-0000-4000-8000-0000000000ff";
const data = { profile: { name: "SYNTHETIC", onboardedAt: "2026-06-01" }, journal: [{ date: "2026-10-01" }], goals: [] };
const check = (file: unknown, over: { accountId?: string; bytes?: number } = {}) =>
  checkRestoreFile(typeof file === "string" ? file : JSON.stringify(file), { accountId: over.accountId ?? ME, appSchema: STORE_VERSION, knownKeys: SNAPSHOT_KEYS, bytes: over.bytes });
const code = (r: ReturnType<typeof check>) => (r.ok ? "ok" : r.code);

test("this account's own export, an older export, a device copy and pre-account data are accepted", () => {
  const own = check({ app: "the-upsc-chronicle", schemaVersion: STORE_VERSION, account: { id: ME }, data });
  assert.ok(own.ok && own.kind === "export");
  assert.equal(code(check({ app: "the-upsc-chronicle", schemaVersion: 17, account: { id: ME }, data })), "ok", "the old exports said 17");
  assert.ok((check({ exportedAt: "2026-11-01", account: { id: ME }, data }) as { kind: string }).kind === "device_copy");
  const raw = check({ state: data });
  assert.ok(raw.ok && raw.kind === "raw" && raw.notes.length === 1);
  const local = check({ app: "the-upsc-chronicle", schemaVersion: 18, account: { id: "local" }, data });
  assert.ok(local.ok && local.notes.some((n) => n.includes("before you had an account")));
});

test("a Data Guardian recovery file restores only into its own account", () => {
  const dg = { app: "the-upsc-chronicle", schemaVersion: 19, account: { id: ME }, dataGuardian: { backupId: "20261202T020621953Z-a15782", snapshotVersion: 7 }, data };
  const ok = check(dg);
  assert.ok(ok.ok && ok.kind === "recovery" && ok.origin?.backupId === "20261202T020621953Z-a15782" && ok.origin.snapshotVersion === 7);
  assert.equal(code(check(dg, { accountId: OTHER })), "wrong_account");
  assert.equal(code(check({ ...dg, account: { id: ME.toUpperCase() } })), "ok", "UUIDs compare case-insensitively");
  assert.equal(code(check({ ...dg, account: undefined })), "no_account");
  assert.equal(code(check({ ...dg, account: { id: "local" } })), "no_account");
  assert.equal(code(check({ ...dg, app: "something-else" })), "unrecognised");
});

test("a file from another cloud account is refused, not merely warned about", () => {
  const r = check({ app: "the-upsc-chronicle", schemaVersion: 19, account: { id: OTHER }, data });
  assert.equal(code(r), "wrong_account");
  assert.match((r as { message: string }).message, /different account/);
  assert.equal(code(check({ exportedAt: "x", account: { id: OTHER }, data })), "wrong_account");
});

test("a full export of the store's own data is accepted, with every key in its real shape", () => {
  // The shape "Download my data" writes: every snapshot key, as the store holds it.
  const full: Record<string, unknown> = { ...readCloudSnapshot(), accomplished: ["2026-11-30", "2026-12-01"], selection: [{ id: "prelims", status: "cleared" }] };
  for (const k of SNAPSHOT_KEYS) assert.ok(k in full, `${k} is in the export`);
  const r = check({ app: "the-upsc-chronicle", schemaVersion: STORE_VERSION, account: { id: ME }, data: full });
  assert.ok(r.ok, r.ok ? "" : r.message);
  assert.equal(code(check({ data: { ...data, accomplished: [{ date: "2026-12-01" }] } })), "invalid_shape", "accomplished holds dates");
  assert.equal(code(check({ data: { ...data, selection: { stage: "x" } } })), "invalid_shape", "selection is a list");
});

test("newer schemas, damaged shapes, malformed JSON, oversized and unrelated files are refused", () => {
  assert.equal(code(check({ app: "the-upsc-chronicle", schemaVersion: STORE_VERSION + 1, account: { id: ME }, data })), "newer_schema");
  assert.equal(code(check({ app: "the-upsc-chronicle", schemaVersion: "19", account: { id: ME }, data })), "invalid_shape");
  assert.equal(code(check({ data: { ...data, journal: "not a list" } })), "invalid_shape");
  assert.equal(code(check({ data: { ...data, goals: [1, 2] } })), "invalid_shape");
  assert.equal(code(check({ data: { ...data, profile: "x" } })), "invalid_shape");
  assert.equal(code(check("{ not json")), "malformed");
  assert.equal(code(check({ hello: "world" })), "unrecognised");
  assert.equal(code(check([1, 2, 3])), "unrecognised");
  assert.equal(code(check({ data }, { bytes: MAX_RESTORE_BYTES + 1 })), "too_large");
});
