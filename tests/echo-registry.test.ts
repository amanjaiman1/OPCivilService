import { test } from "node:test";
import assert from "node:assert/strict";
import { SNAPSHOT_KEYS } from "@/lib/store";
import { LIFE_INPUTS } from "@/lib/life-entry";
import { MAX_SLEEP_HOURS } from "@/lib/sleep";
import { MAX_DAY_STUDY_HOURS } from "@/lib/journal-draft";
import { auditedProperties, coverageSummary, fieldById, FIELD_AUDIT, FIELD_REGISTRY, REGISTRY_VERSION } from "@/lib/echo/registry";
import { ACTIONS } from "@/lib/echo/actions/registry";
import { ECHO_CONFIG } from "@/lib/echo/config";

/* PROJECT ECHO — the Universal Field Registry holds to the app it describes. */

test("field ids are unique and the version is dated", () => {
  const ids = FIELD_REGISTRY.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.match(REGISTRY_VERSION, /^\d{4}-\d{2}-\d{2}\.\d+$/);
});

test("every field is stored in a synced collection", () => {
  const keys = new Set<string>(SNAPSHOT_KEYS);
  for (const f of FIELD_REGISTRY) assert.ok(keys.has(f.storage.collection), `${f.id} → ${f.storage.collection}`);
});

test("every audited property names a registered field, and every field is audited", () => {
  const audited = auditedProperties();
  for (const p of audited) if (p.fieldId) assert.ok(fieldById(p.fieldId), `${p.type}.${p.property} → ${p.fieldId}`);
  const named = new Set(audited.flatMap((p) => (p.fieldId ? [p.fieldId] : [])));
  // Fields that span several properties or a whole record are named by the audit too.
  // Only a figure computed on the fly and never stored (a connected habit's evidence) is exempt.
  for (const f of FIELD_REGISTRY) {
    if (f.writability === "derived" && f.storage.path.startsWith("derived by")) continue;
    assert.ok(named.has(f.id), `${f.id} is not named by any audited property`);
  }
  for (const key of SNAPSHOT_KEYS) assert.ok(key in FIELD_AUDIT.Snapshot, `snapshot key ${key} is not audited`);
});

test("the action allowlist and the registry agree, both ways", () => {
  // Phase 03: a field may be written by more than one action (a check-in is set by
  // habit.checkin.set and taken back by habit.correct), so `actions` lists them all.
  for (const f of FIELD_REGISTRY) {
    if (!f.echo.interpretation) {
      assert.equal(f.echo.adapter, null, `${f.id} has an adapter but no interpretation`);
      assert.deepEqual(f.echo.actions, [], `${f.id} has actions but no interpretation`);
      assert.ok(f.echo.unsupportedReason, `${f.id} says why it isn't supported`);
      continue;
    }
    assert.ok(f.echo.adapter, `${f.id} is interpreted without an adapter`);
    assert.equal(f.echo.actions[0], f.echo.adapter, `${f.id}: the adapter is its first action`);
    for (const a of f.echo.actions) assert.ok(ACTIONS[a as keyof typeof ACTIONS]?.fields.includes(f.id), `${f.id} missing from ${a}`);
    assert.ok(f.echo.operations.length > 0);
    assert.ok(f.writer, `${f.id} has no trusted writer`);
    assert.ok(["direct", "reference"].includes(f.writability), `${f.id} is ${f.writability}`);
  }
  for (const a of Object.values(ACTIONS)) {
    for (const id of a.fields) {
      const f = fieldById(id);
      assert.ok(f, `${a.type} names unknown field ${id}`);
      assert.ok(f!.echo.actions.includes(a.type), `${id} is written by ${f!.echo.actions.join(", ")}, not ${a.type}`);
    }
  }
});

test("no constant executes against a real account: only fields Echo can write are writable for one, through the server", () => {
  // The client's own flags stay off: a real account is written only through an account target, which the server authorises.
  assert.equal(ECHO_CONFIG.productionExecution, false);
  assert.equal(ECHO_CONFIG.enabled, false);
  for (const f of FIELD_REGISTRY) assert.equal(f.echo.production, f.echo.interpretation, f.id);
});

test("limits are the app's own, not restated", () => {
  for (const d of LIFE_INPUTS) {
    const f = fieldById(`life.${d.key}`);
    if (d.key === "sleepHours") {
      assert.equal(fieldById("life.sleepHours")!.constraints.max, MAX_SLEEP_HOURS * 60);
      continue;
    }
    assert.ok(f, d.key);
    const scale = d.key === "deepWorkHours" ? 60 : 1;
    assert.equal(f!.constraints.min, d.min * scale, d.key);
    assert.equal(f!.constraints.max, d.max * scale, d.key);
    assert.equal(Boolean(f!.constraints.integer), Boolean(d.integer), d.key);
  }
  assert.equal(fieldById("journal.study.minutes")!.constraints.max, MAX_DAY_STUDY_HOURS * 60);
});

test("privacy classes: the diary is private, readings are health, reflections sensitive", () => {
  for (const f of FIELD_REGISTRY) {
    if (f.module === "diary") assert.equal(f.privacy, "private", f.id);
    if (f.module === "life" && !["life.note", "life.fileIds", "life.sleepMeta"].includes(f.id)) assert.equal(f.privacy, "health", f.id);
  }
  for (const id of ["journal.wins", "journal.reflection", "journal.mood"]) assert.equal(fieldById(id)!.privacy, "sensitive", id);
});

test("derived fields are never writable by Echo", () => {
  for (const f of FIELD_REGISTRY) if (f.writability === "derived") assert.equal(f.echo.interpretation, false, f.id);
});

test("coverage summary adds up", () => {
  const c = coverageSummary();
  assert.equal(c.registeredFields, FIELD_REGISTRY.length);
  assert.equal(c.interpretationSupported + c.unsupported, c.registeredFields);
  assert.equal(c.productionExecution, c.interpretationSupported);
  assert.equal(c.adapters, c.interpretationSupported);
  assert.equal(c.auditedProperties, auditedProperties().length);
  assert.equal(Object.values(c.byModule).reduce((a, m) => a + m.registered, 0), c.registeredFields);
});
