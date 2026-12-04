import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { enableWrites, setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { EchoAccountRuntime, type RuntimeRefusal } from "@/lib/echo/runtime";
import type { EchoResult } from "@/lib/echo/types";
import type { ExecutionReport } from "@/lib/echo/orchestrator";
import { SAMPLE_ECHO_ACCOUNT, createSampleHost, createSampleRecords, sampleBreach } from "@/components/echo/sample-host";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — Echo's sample runs the real engine on nobody's records
   The sample host (components/echo/sample-host.ts) behind Discover's
   Echo demonstration: the real interpretation, confirmation and
   synthetic execution, on a copy of the made-up sample account. A
   student's own records sit in the app's store throughout; the sample
   never reads them, never changes them, writes nothing to storage and
   makes no request.
   ════════════════════════════════════════════════════════════════ */

const SENTENCE = "Today I studied two more hours of Polity, revised Parliament and drank another litre of water.";
const REAL_ACCOUNT = "11111111-1111-4111-8111-111111111111";
const disk = new MemoryStorage();
let calls: string[] = [];
const realFetch = globalThis.fetch;
const previousMode = process.env.NEXT_PUBLIC_ECHO_MODE;

before(() => {
  // A build that offers Echo to the demo (a Vercel Preview, local builds), where the sample may run.
  process.env.NEXT_PUBLIC_ECHO_MODE = "demo";
  setStorageBackend(disk as unknown as Storage);
  setActiveAccount(REAL_ACCOUNT);
  enableWrites();
  // A student's own records, recognisable anywhere they might leak to.
  useChronicle.setState({
    ...blankChronicleState(),
    subjects: [{ id: "real-subject", name: "PRIVATE-SUBJECT", topics: [], color: "#000000" } as never],
    journal: [],
  });
  globalThis.fetch = (async (input: unknown) => {
    calls.push(String(input));
    throw new Error("No request may leave a sample");
  }) as typeof fetch;
});

after(() => {
  globalThis.fetch = realFetch;
  setActiveAccount(null);
  setStorageBackend(null);
  if (previousMode === undefined) delete process.env.NEXT_PUBLIC_ECHO_MODE;
  else process.env.NEXT_PUBLIC_ECHO_MODE = previousMode;
});

const refused = (r: unknown): r is RuntimeRefusal => Boolean(r) && (r as RuntimeRefusal).status === "refused";

test("the real engine interprets the sample instruction into several reviewed proposals", async () => {
  calls = [];
  const records = createSampleRecords(new Date("2026-12-07T09:30:00+05:30"));
  let alive = true;
  const host = createSampleHost({ records, permissions: () => ({ health: true, diary: false }), generation: () => 1, alive: () => alive, clock: { now: () => new Date("2026-12-07T09:30:00+05:30") } });
  const runtime = new EchoAccountRuntime(host);
  const live = useChronicle.getState();
  // The student's own copy on this device (written by the setup above), exactly as it is now.
  const stored = disk.keys().map((k) => [k, disk.getItem(k)]);

  const r = await runtime.propose({ requestId: "discover-1", text: SENTENCE, permissions: { health: true, diary: false } });
  assert.ok(!refused(r), JSON.stringify(r));
  const result = r as EchoResult;
  const valid = result.proposals.filter((p) => p.state === "valid");
  assert.ok(valid.length >= 3, `expected the study, revision and water changes, got ${result.proposals.map((p) => `${p.action}:${p.state}`).join(", ")}`);
  assert.equal(result.scope.accountId, SAMPLE_ECHO_ACCOUNT);
  // Nothing from the student's records reached the proposals.
  assert.ok(!JSON.stringify(result).includes("PRIVATE-SUBJECT"));

  // Confirm, and the change lands in the copy only.
  const approval = runtime.approve(result, valid.map((p) => p.proposalId));
  assert.ok(!refused(approval));
  const before = JSON.stringify(records.getState().journal);
  const report = await runtime.execute(result, approval as never);
  assert.ok(!refused(report), JSON.stringify(report));
  const rep = report as ExecutionReport;
  assert.equal(rep.status, "applied");
  assert.ok(rep.actions.every((a) => a.local === "verified"), "each change read back from the copy");
  assert.notEqual(JSON.stringify(records.getState().journal), before, "the copy now holds the change");

  // The student's store, storage and network are as they were.
  assert.equal(useChronicle.getState(), live, "the app's store never changed");
  assert.equal(useChronicle.getState().subjects[0].name, "PRIVATE-SUBJECT");
  assert.deepEqual(disk.keys().map((k) => [k, disk.getItem(k)]), stored, "nothing in storage changed");
  assert.deepEqual(calls, [], "no request was made");

  // Closing the sample refuses everything after.
  alive = false;
  const after = await runtime.propose({ requestId: "discover-2", text: SENTENCE, permissions: { health: true, diary: false } });
  assert.ok(refused(after), "a closed sample proposes nothing");
});

test("health readings reach the sample only when allowed, as in the real workspace", async () => {
  const records = createSampleRecords(new Date("2026-12-07T09:30:00+05:30"));
  const runtime = new EchoAccountRuntime(createSampleHost({ records, permissions: () => ({ health: false, diary: false }), generation: () => 1, alive: () => true, clock: { now: () => new Date("2026-12-07T09:30:00+05:30") } }));
  const r = (await runtime.propose({ requestId: "discover-3", text: SENTENCE, permissions: { health: false, diary: false } })) as EchoResult;
  assert.ok(!refused(r));
  assert.ok(!r.proposals.some((p) => p.state === "valid" && /life|water/i.test(String(p.action))), "no health change is proposed without the permission");
});

test("the sample runs only where the build offers Echo to the demo", () => {
  process.env.NEXT_PUBLIC_ECHO_MODE = "off";
  assert.equal(sampleBreach(true), "echo_off_in_this_build");
  process.env.NEXT_PUBLIC_ECHO_MODE = "on";
  assert.equal(sampleBreach(true), null);
  assert.equal(sampleBreach(false), "sample_closed");
  process.env.NEXT_PUBLIC_ECHO_MODE = "demo";
});
