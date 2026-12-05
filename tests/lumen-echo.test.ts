import { test } from "node:test";
import assert from "node:assert/strict";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { snapshotFromStore } from "@/lib/echo/context";
import { buildConfirmation, type ConfirmationContract } from "@/lib/echo/confirmation";
import { echoWorld } from "@/lib/walkthroughs/fixtures";
import { ECHO_EXAMPLES, type EchoChange, type EchoValue } from "@/lib/walkthroughs/lessons/echo-data";
import { buildDefinition } from "@/lib/walkthroughs/definitions";
import { demoWorld } from "@/lib/walkthroughs/fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — Echo's lesson, held to Echo's engine
   Echo's lesson and practice can't run Echo (only Echo's own provider
   may), so they work from what Echo proposes for two example sentences
   (lessons/echo-data.ts). This runs the real engine — the orchestrator
   and the confirmation the review screen is built from — on the same
   example world, and fails if a field, a record, the question, an option
   or a value the lesson shows is not what Echo itself would say.
   ════════════════════════════════════════════════════════════════ */

const TODAY = "2026-12-05";
const ACCOUNT = "echo-synthetic:lumen";

async function propose(text: string, health: boolean, clarifications: { changeKey: string; choice: unknown }[] = []): Promise<ConfirmationContract> {
  const w = echoWorld(TODAY);
  const state = { ...w, profile: { weekStart: 1, timeFormat: "24h" } };
  // As Echo's hosts do: without the health permission, health readings aren't even read.
  const snapshot = snapshotFromStore((health ? state : { ...state, lifeLog: [] }) as never, ACCOUNT);
  const result = await new EchoOrchestrator().propose(
    {
      requestId: "lumen",
      scope: { accountId: ACCOUNT, generation: 1 },
      text,
      source: { kind: "typed", providerId: "keyboard" },
      reference: { now: `${TODAY}T10:00:00.000Z`, timeZone: "Asia/Kolkata", weekStart: 1, timeFormat: "24h" },
      permissions: { health, diary: false },
      clarifications,
    } as never,
    snapshot,
  );
  return buildConfirmation(result);
}

type Item = ConfirmationContract["items"][number];
const itemOf = (c: ConfirmationContract, key: string): Item => {
  const it = c.items.find((i) => (i as { changeKey?: string }).changeKey === key);
  assert.ok(it, `Echo proposes no change ${key}`);
  return it!;
};
const recordOf = (it: Item) => it.records.filter((r) => r.label && r.label !== it.field.label).map((r) => r.label).join(" · ") || null;
const value = (vs: EchoValue[], label: EchoValue["label"]) => vs.find((v) => v.label === label)?.value ?? null;

function sameAsLesson(it: Item, c: EchoChange) {
  assert.equal(it.field.label, c.field, `${c.key}: the field`);
  assert.equal(recordOf(it), c.record, `${c.key}: the record`);
  assert.equal(it.said, c.said, `${c.key}: the words it came from`);
}

for (const ex of ECHO_EXAMPLES) {
  test(`"${ex.text}": Echo proposes exactly what the lesson shows`, async () => {
    // First read: Echo asks its question, and (for water) needs the health permission.
    const first = await propose(ex.text, false);
    const q = itemOf(first, ex.question.key);
    assert.ok(!q.approvable, "the study time waits for an answer");
    assert.ok(q.reasons.some((r) => r.text === ex.question.text), `the question is "${q.reasons.map((r) => r.text).join(" / ")}"`);
    assert.deepEqual(q.options.map((o) => o.label), ex.question.options.map((o) => o.label));
    for (const c of ex.changes) sameAsLesson(itemOf(first, c.key), c);
    if (ex.permission) {
      const water = itemOf(first, ex.permission.key);
      assert.ok(!water.approvable && water.reasons.some((r) => r.code === "health_permission_required"), "water needs the health permission first");
      assert.equal(water.sensitive, true);
    }

    // Each answer to the question: the values the lesson shows for it.
    for (const [i, option] of ex.question.options.entries()) {
      const choice = q.options[i].choice;
      const answered = await propose(ex.text, Boolean(ex.permission), [{ changeKey: ex.question.key, choice }]);
      const study = itemOf(answered, ex.question.key);
      assert.ok(study.approvable, `answer ${i}: ready to save`);
      assert.equal(study.before, value(option.values, "Before"));
      assert.equal(study.after, value(option.values, "After"));
      assert.equal(study.delta, value(option.values, "Adding") ?? value(option.values, "Difference"));
      assert.equal(study.operation, i === 0 ? "increment" : "replace");
      for (const c of ex.changes.filter((c) => !c.needs)) {
        const it = itemOf(answered, c.key);
        assert.ok(it.approvable);
        assert.equal(it.after, value(c.values, "Adding") ?? value(c.values, "New"));
        assert.equal(it.operation, "append");
      }
      if (ex.permission) {
        const water = itemOf(answered, ex.permission.key);
        const c = ex.changes.find((x) => x.key === ex.permission!.key)!;
        assert.ok(water.approvable, "with the permission, the water is ready");
        assert.equal(water.operation, "create");
        assert.equal(water.after, value(c.values, "New"));
      }
    }
  });
}

test("Echo's lesson shows the same question, options and values as its practice", () => {
  const scenes = buildDefinition("echo", demoWorld(TODAY), { today: TODAY, timeFormat: "24h", weekStart: 1, echo: true, voice: false }).chapters.flatMap((c) => c.scenes);
  const ask = scenes.find((s) => s.kind === "visual" && s.visual.type === "echo-ask");
  const review = scenes.find((s) => s.kind === "visual" && s.visual.type === "echo-review");
  assert.ok(ask && ask.kind === "visual" && ask.visual.type === "echo-ask");
  assert.equal(ask.visual.question, ECHO_EXAMPLES[0].question.text);
  assert.deepEqual(ask.visual.options, ECHO_EXAMPLES[0].question.options.map((o) => o.label));
  assert.ok(review && review.kind === "visual" && review.visual.type === "echo-review");
  assert.equal(review.visual.changes[0].after, value(ECHO_EXAMPLES[0].question.options[0].values, "After"));
});
