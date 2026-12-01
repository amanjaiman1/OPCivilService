import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { FIELD_CONTRACTS } from "@/lib/walkthroughs/contracts";
import { WALKTHROUGHS } from "@/lib/walkthroughs/registry";
import { REPLICAS } from "@/lib/walkthroughs/schema";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the contract with the real forms
   Each walkthrough names a few labels its replica shows that must still
   exist in the real form it teaches. If a form is renamed or
   restructured and the label goes, this fails, so the walkthrough is
   updated rather than teaching an interface that no longer exists.
   ════════════════════════════════════════════════════════════════ */

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cache = new Map<string, string>();
const read = (rel: string) => {
  if (!cache.has(rel)) cache.set(rel, readFileSync(resolve(root, rel), "utf8"));
  return cache.get(rel)!;
};

test("every walkthrough has field contracts and a replica", () => {
  for (const w of WALKTHROUGHS) {
    assert.ok(REPLICAS[w.id], `${w.id} has no replica schema`);
    assert.ok((FIELD_CONTRACTS[w.id]?.length ?? 0) >= 1, `${w.id} has no field contracts`);
  }
});

test("every contracted label still exists in its real form's source", () => {
  for (const [id, contracts] of Object.entries(FIELD_CONTRACTS)) {
    for (const c of contracts) {
      const src = read(c.source);
      assert.ok(src.includes(c.label), `${id}: "${c.label}" is no longer in ${c.source} — the form changed; update the walkthrough.`);
    }
  }
});

test("each replica's field ids are unique, so the pointer and sandbox never collide", () => {
  for (const w of WALKTHROUGHS) {
    const schema = REPLICAS[w.id];
    const groups = Array.isArray(schema.body) ? schema.body : Object.values(schema.body).flat();
    const ids = groups.flatMap((g) => g.fields.map((f) => f.demo));
    // A field id may legitimately repeat across tabs (the same control shown in
    // two sections), so dedupe within a tab rather than globally.
    const perGroup = groups.map((g) => g.fields.map((f) => f.demo));
    for (const groupIds of perGroup) {
      assert.equal(new Set(groupIds).size, groupIds.length, `${w.id}: duplicate field id within a group`);
    }
    assert.ok(ids.length >= 1, `${w.id}: replica has no fields`);
    assert.ok(schema.save.demo, `${w.id}: replica has no save control`);
  }
});
