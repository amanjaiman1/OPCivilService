import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MemoryStorage } from "./memory-storage";
import { batchAccountWrites, setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { useChronicle } from "@/lib/store";
import type { ChronicleData } from "@/lib/types";
import { EchoAccountRuntime, type EchoHost } from "@/lib/echo/runtime";
import { buildConfirmation, NOTICE_TEXT, REASON_TEXT, WARNING_TEXT } from "@/lib/echo/confirmation";
import { snapshotFromStore } from "@/lib/echo/context";
import { coverageMarkdown, coverageMatrix } from "@/lib/echo/registry/coverage";
import { ELIGIBLE_STATUSES, FIELD_STATUSES } from "@/lib/echo/registry/types";
import { FIELD_REGISTRY } from "@/lib/echo/registry";
import { REASON_CODES, WARNING_CODES } from "@/lib/echo/types";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { ZONE } from "./echo/fixtures";
import { copyCloud, loadPhase03, P3, proposeP3, state } from "./echo/phase03";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the account runtime, the confirmation contract and
   registry v3: how Phase 04 will use Echo, what a confirmation screen
   gets, and where every field stands.
   ════════════════════════════════════════════════════════════════ */

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  loadPhase03();
});

function host(over: Partial<EchoHost> = {}, flags = { enabled: true, killed: false }): EchoHost & { flags: typeof flags; session: { accountId(): string | null; generation(): number }; gen: { n: number; id: string | null } } {
  const gen = { n: 1, id: P3 as string | null };
  const cloud = copyCloud();
  return {
    flags,
    gen,
    session: { accountId: () => gen.id, generation: () => gen.n },
    store: useChronicle,
    snapshot: () => snapshotFromStore(useChronicle.getState() as unknown as ChronicleData, P3),
    batchWrites: batchAccountWrites,
    flush: cloud.flush,
    readRemote: cloud.readRemote,
    clock: { now: () => "2026-11-25T18:30:00+05:30", deviceDay: () => "2026-11-25" },
    preferences: () => ({ timeZone: ZONE, weekStart: 1 }),
    switches: { enabled: () => flags.enabled, killed: () => flags.killed },
    ...over,
  };
}

test("Echo is off unless the host turns it on, and the kill switch stops every step", async () => {
  const off = new EchoAccountRuntime(host({ switches: undefined }));
  assert.deepEqual(await off.propose({ requestId: "r1", text: "Mark Federalism as learning", permissions: { health: false, diary: false } }), { status: "refused", reasons: ["echo_disabled"] });
  const h = host();
  const rt = new EchoAccountRuntime(h);
  const r = await rt.propose({ requestId: "r2", text: "Mark Federalism as learning", permissions: { health: false, diary: false } });
  assert.ok(!("reasons" in r && r.status === "refused"));
  const result = r as Awaited<ReturnType<EchoOrchestrator["propose"]>>;
  h.flags.killed = true;
  assert.deepEqual(rt.approve(result, result.proposals.map((p) => p.proposalId)), { status: "refused", reasons: ["kill_switch_engaged"] });
  h.flags.killed = false;
  const approval = rt.approve(result, result.proposals.map((p) => p.proposalId));
  assert.ok("digest" in approval);
  h.flags.killed = true;
  assert.deepEqual(await rt.execute(result, approval as never), { status: "refused", reasons: ["kill_switch_engaged"] });
  assert.equal(state().subjects.find((s) => s.id === "polity")!.topics.find((t) => t.id === "polity-t5")!.status, "untouched");
});

test("through the runtime: proposed, confirmed, applied with its receipt in one batch, verified in the cloud", async () => {
  const rt = new EchoAccountRuntime(host());
  const r = await rt.propose({ requestId: "r3", text: "Mark Federalism as learning. Add a health note: knee pain after the run.", permissions: { health: true, diary: false } });
  if ("reasons" in r && r.status === "refused") throw new Error(r.reasons.join());
  const result = r as Awaited<ReturnType<EchoOrchestrator["propose"]>>;
  const contract = rt.confirmation(result);
  assert.deepEqual(contract.approvable.length, 2);
  const approval = rt.approve(result, contract.approvable);
  assert.ok("digest" in approval);
  const report = await rt.execute(result, approval as never);
  assert.ok("actions" in report);
  if (!("actions" in report)) return;
  assert.equal(report.status, "applied");
  assert.deepEqual(report.actions.map((a) => a.state), ["content_verified", "content_verified"]);
  assert.equal(state().profile.echo?.receipts?.length, 2);
});

test("an account switch between proposing and applying stops it", async () => {
  const h = host();
  const rt = new EchoAccountRuntime(h);
  const result = (await rt.propose({ requestId: "r4", text: "Mark Federalism as learning", permissions: { health: false, diary: false } })) as Awaited<ReturnType<EchoOrchestrator["propose"]>>;
  const approval = rt.approve(result, result.proposals.map((p) => p.proposalId));
  h.gen.n = 2;
  const report = await rt.execute(result, approval as never);
  assert.ok("actions" in report && report.actions.every((a) => a.reasons.includes("account_changed")));
  h.gen.id = null;
  assert.deepEqual(await rt.propose({ requestId: "r5", text: "Mark Federalism as learning", permissions: { health: false, diary: false } }), { status: "refused", reasons: ["account_changed"] });
});

test("a real account is never written, even with Echo on", async () => {
  const real = "5f0c7a3e-9b1d-4c2e-8f6a-1d2b3c4d5e6f";
  const h = host({ session: { accountId: () => real, generation: () => 1 }, snapshot: () => snapshotFromStore(useChronicle.getState() as unknown as ChronicleData, real) });
  const rt = new EchoAccountRuntime(h);
  const result = (await rt.propose({ requestId: "r6", text: "Mark Federalism as learning", permissions: { health: false, diary: false } })) as Awaited<ReturnType<EchoOrchestrator["propose"]>>;
  const report = await rt.execute(result, rt.approve(result, result.proposals.map((p) => p.proposalId)) as never);
  assert.ok("actions" in report && report.actions.every((a) => a.state === "refused" && a.reasons.includes("not_synthetic_account")));
});

test("the confirmation contract: every change in words, the questions with their choices, what can be approved together", async () => {
  const echo = new EchoOrchestrator();
  const r = await proposeP3(echo, "Today I studied Polity for three hours. I scored 110 out of 200 in my Prelims GS mock. Completed my meditation habit. Create a diary entry titled Quiet Day. Felt calm.");
  const c = buildConfirmation(r);
  assert.equal(c.requiresConfirmation, true);
  assert.equal(c.expiresAt, "2026-11-25T13:15:00.000Z");
  const mock = c.items.find((i) => i.action === "mock.create")!;
  assert.deepEqual([mock.state, mock.reasons.map((x) => x.text), mock.approvable], ["needs_info", ["What should it be called?"], false]);
  assert.equal(mock.options[0].label, 'Call it "Prelims GS mock, 25 Nov 2026"');
  assert.ok(mock.fields.some((f) => f.label === "Score" && f.value === "110 of 200"));
  assert.deepEqual(c.notices.map((n) => n.text), [NOTICE_TEXT.habit_updates_automatically]);
  const diary = c.items.find((i) => i.module === "diary")!;
  assert.deepEqual([diary.said, diary.after], ["", "10 characters"], "the diary's words never appear");
  assert.ok(!c.approvable.includes(mock.proposalId));
  assert.deepEqual(c.groups.map((g) => g.label), ["Daily Journal", "Mock Analytics", "Personal Diary"]);
});

test("every reason, warning and notice has words for the person", () => {
  for (const code of REASON_CODES) assert.ok(REASON_TEXT[code]?.length > 3, code);
  for (const code of WARNING_CODES) assert.ok(WARNING_TEXT[code]?.length > 3, code);
});

test("registry v3: every field has exactly one of the eight final statuses, with its reason", () => {
  assert.equal(FIELD_STATUSES.length, 8);
  for (const f of FIELD_REGISTRY) {
    assert.ok(FIELD_STATUSES.includes(f.echo.status), `${f.id}: ${f.echo.status}`);
    const writable = f.echo.status === "supported" || f.echo.status === "partially_supported";
    assert.equal(f.echo.interpretation, writable, `${f.id}: interpretation and status agree`);
    if (f.echo.status === "partially_supported") assert.ok(f.echo.partial, `${f.id} says what isn't supported`);
    if (!writable) assert.ok(f.echo.unsupportedReason, `${f.id} says why`);
    if (f.writability === "derived") assert.equal(f.echo.status, "derived", f.id);
    assert.equal(f.verification, writable ? "store-and-cloud-read-back" : "not-written", f.id);
    // Writable for a signed-in account exactly where Echo can write it (and then only through the server's save).
    assert.equal(f.echo.production, writable, f.id);
  }
  const c = coverageMatrix();
  assert.equal(c.registered, FIELD_REGISTRY.length);
  assert.equal(c.eligible, FIELD_REGISTRY.filter((f) => ELIGIBLE_STATUSES.includes(f.echo.status)).length);
  assert.equal(FIELD_STATUSES.reduce((a, s) => a + c.byStatus[s], 0), c.registered);
  assert.equal(c.since["01"] + c.since["03"], c.byStatus.supported + c.byStatus.partially_supported);
});

test("the coverage matrix document is the registry's own, up to date", () => {
  const doc = readFileSync(resolve(process.cwd(), "docs/echo/FIELD_COVERAGE_MATRIX.md"), "utf8");
  assert.equal(doc, coverageMarkdown(), "run npm run echo:coverage");
});
