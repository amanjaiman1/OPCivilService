import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, cloudSnapshotOf, useChronicle } from "@/lib/store";
import type { ChronicleData, EchoReceipt } from "@/lib/types";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { snapshotFromStore } from "@/lib/echo/context";
import { DEV, HELDOUT } from "./echo/corpus";
import { PHASE02_HELDOUT } from "./echo/corpus-phase02";
import { PHASE03_DEV, PHASE03_HELDOUT } from "./echo/corpus-phase03";
import { account06, PHASE06_FRESH, PHASE06_HELDOUT } from "./echo/corpus-phase06";
import { accountId, ALL_PERMISSIONS, phase03Data, request, syntheticData, TODAY } from "./echo/fixtures";
import { malformed, NEVER, outsideScope, type Operation } from "./echo/commit-scope";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — what an Echo save may change, against Echo itself
   echo_commit refuses a snapshot that changes parts of the account its
   operations can't (settings, appearance, the diary without a diary
   operation, health days without a health one, the profile beyond its
   Echo part), and operations not in Echo's own forms. Those rules must
   never refuse what Echo really does. So every case in the Echo
   corpora is run through the store's own actions, as a save would be,
   and the snapshot before and after, and the operations the save would
   send, are held to the server's rules (tests/echo/commit-scope.ts,
   the SQL's twin).
   ════════════════════════════════════════════════════════════════ */

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
});

type Row = Record<string, unknown>;
const ID = accountId("scope");
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x ?? null)) as T;
const receiptsOf = (snapshot: Row) => (((snapshot.profile as Row | undefined)?.echo as Row | undefined)?.receipts as EchoReceipt[] | undefined) ?? [];

/** Runs `text` on `data` as a save would (every valid proposal approved), and what the server would be sent. */
async function save(text: string, data: ChronicleData): Promise<{ before: Row; after: Row; operations: Operation[]; actions: string[] } | null> {
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(data) });
  const echo = new EchoOrchestrator();
  const result = await echo.propose(request(text, { account: ID, permissions: ALL_PERMISSIONS }), snapshotFromStore(useChronicle.getState() as unknown as ChronicleData, ID));
  const valid = result.proposals.filter((p) => p.state === "valid");
  if (!valid.length) return null;
  const before = json(cloudSnapshotOf(useChronicle.getState())) as unknown as Row;
  const approval = echo.approve(result, valid.map((p) => p.proposalId), result.reference.now);
  if ("refused" in approval) return null;
  const report = await echo.execute(result, approval, { kind: "synthetic", accountId: ID, store: useChronicle, generation: () => 1 });
  const applied = report.actions.filter((a) => a.history.includes("applied_locally"));
  if (!applied.length) return null;
  const after = json(cloudSnapshotOf(useChronicle.getState())) as unknown as Row;
  const had = new Set(receiptsOf(before).map((r) => r.id));
  // As the orchestrator builds an account save's operations from the receipts the run recorded.
  const operations = receiptsOf(after)
    .filter((r) => !had.has(r.id))
    .map((r) => ({ id: r.id, batch: result.batchId, key: (r.r || r.id).slice(0, 300), fingerprint: (r.f || "absent").slice(0, 200) }));
  return { before, after, operations, actions: applied.map((a) => a.action ?? "?") };
}

const CASES: { id: string; text: string; data: () => ChronicleData }[] = [
  ...[...DEV, ...HELDOUT, ...PHASE02_HELDOUT, ...PHASE03_DEV, ...PHASE03_HELDOUT].map((c) => ({
    id: c.id,
    text: c.text,
    data: () => (c.account === "phase03" ? phase03Data() : syntheticData((c.account as "small" | "medium" | "large" | undefined) ?? "medium")),
  })),
  ...[...PHASE06_HELDOUT, ...PHASE06_FRESH].map((c) => ({ id: c.id, text: c.text, data: () => account06(c.account) })),
];

test("every Echo action in the corpora stays inside what echo_commit lets a save change, in Echo's own forms", async () => {
  let executed = 0;
  const actions = new Set<string>();
  const failures: string[] = [];
  for (const c of CASES) {
    const ran = await save(c.text, c.data());
    if (!ran) continue;
    executed++;
    for (const a of ran.actions) actions.add(a);
    const outside = outsideScope(ran.before, ran.after, ran.operations);
    if (outside.length) failures.push(`${c.id} "${c.text}": changes ${outside.join(", ")} (operations ${ran.operations.map((o) => o.key).join(", ")})`);
    const bad = malformed(ran.operations);
    if (bad) failures.push(`${c.id} "${c.text}": ${bad}: ${JSON.stringify(ran.operations)}`);
    // The parts no Echo operation changes, checked directly as well.
    for (const k of NEVER) if (JSON.stringify(ran.after[k] ?? null) !== JSON.stringify(ran.before[k] ?? null)) failures.push(`${c.id}: changed ${k}`);
  }
  assert.deepEqual(failures, []);
  // The corpora really ran, across Echo's writers.
  assert.ok(executed >= 250, `only ${executed} cases executed`);
  for (const a of ["journal.day.apply", "life.day.apply", "diary.entry.create", "personal.alias.set", "habit.checkin.set", "goal.update", "book.progress.set", "roadmap.item.create", "topic.progress.set", "graph.link.create"]) {
    assert.ok(actions.has(a), `no case ran ${a} (ran: ${[...actions].sort().join(", ")})`);
  }
});

test("saving a day or a diary entry may clear away files nothing holds, and their links on health days; never more", async () => {
  // An account with an attachment that only a health day still names: the store's own writers clear it away.
  const base = phase03Data();
  const file = { id: "file-1", name: "scan.pdf", mime: "application/pdf", size: 10, path: "u/scan.pdf", hash: "h1", createdAt: "2026-11-20T10:00:00.000Z" };
  const lifeLog = [...base.lifeLog.filter((l) => l.date !== TODAY), { id: `life-${TODAY}`, date: TODAY, waterLiters: 1, fileIds: ["file-1"] }];
  const data = { ...base, files: [file], lifeLog } as unknown as ChronicleData;
  const linked = (snapshot: Row) => ((snapshot.lifeLog as { date: string; fileIds?: string[] }[]).find((l) => l.date === TODAY)?.fileIds ?? []).length;

  for (const text of ["Write in my diary: today felt calm and focused.", "Studied two more hours of Polity today"]) {
    const ran = await save(text, data);
    assert.ok(ran, `"${text}" wasn't saved`);
    // The tidying really happened, so this proves something.
    assert.deepEqual(ran.before.files, [file]);
    assert.deepEqual(ran.after.files, [], text);
    assert.equal(linked(ran.before), 1);
    assert.equal(linked(ran.after), 0, text);
    assert.deepEqual(outsideScope(ran.before, ran.after, ran.operations), [], text);
  }
  const diary = (await save("Write in my diary: today felt calm and focused.", data))!;
  assert.ok(diary.operations.some((o) => o.key.startsWith("diary:") && o.fingerprint === "unread"), JSON.stringify(diary.operations));
  // The same change named by no diary operation: the diary itself is out of scope, the tidying isn't.
  assert.deepEqual(outsideScope(diary.before, diary.after, diary.operations.filter((o) => !o.key.startsWith("diary:"))), ["reflections"]);
  // A file added or edited, or a health reading changed beside the links, is out of scope.
  const ops = diary.operations;
  assert.deepEqual(outsideScope(diary.before, { ...diary.after, files: [file, { ...file, id: "file-2" }] }, ops), ["files"]);
  assert.deepEqual(outsideScope(diary.before, { ...diary.after, files: [{ ...file, name: "renamed.pdf" }] }, ops), ["files"]);
  const reading = (diary.after.lifeLog as Row[]).map((l) => (l.date === TODAY ? { ...l, waterLiters: 3 } : l));
  assert.deepEqual(outsideScope(diary.before, { ...diary.after, lifeLog: reading }, ops), ["lifeLog"]);
});

test("the scope rule itself: settings, appearance, the profile, and parts left out", () => {
  const stored: Row = { profile: { name: "A", echo: { v: 1 } }, notify: { enabled: true }, coach: { decisions: [], briefings: [] }, reflections: [{ id: "d1" }], lifeLog: [], journal: [] };
  const op = (key: string) => [{ key }];
  assert.deepEqual(outsideScope(stored, { ...stored, journal: [{ id: "j" }] }, op("journal:2026-11-25")), []);
  assert.deepEqual(outsideScope(stored, { ...stored, profile: { name: "A", echo: { v: 1, receipts: [] } } }, op("journal:2026-11-25")), []);
  assert.deepEqual(outsideScope(stored, { ...stored, profile: { name: "B", echo: { v: 1 } } }, op("journal:2026-11-25")), ["profile"]);
  assert.deepEqual(outsideScope(stored, { ...stored, notify: { enabled: false } }, op("journal:2026-11-25")), ["notify"]);
  assert.deepEqual(outsideScope(stored, { ...stored, reflections: [] }, op("journal:2026-11-25")), ["reflections"]);
  assert.deepEqual(outsideScope(stored, { ...stored, reflections: [] }, op("diary:d1")), []);
  assert.deepEqual(outsideScope(stored, { ...stored, lifeLog: [{ id: "l" }] }, op("life:2026-11-25")), []);
  // Left out: removed by the save, so out of scope; the coach is kept by the save, so not.
  const { coach: _c, notify: _n, ...rest } = stored;
  void _c;
  void _n;
  assert.deepEqual(outsideScope(stored, rest, op("journal:2026-11-25")), ["notify"]);
  // A part the stored snapshot doesn't have yet may be added.
  assert.deepEqual(outsideScope(stored, { ...stored, notifyState: { readIds: [] } }, op("journal:2026-11-25")), []);
});

test("operations in Echo's own forms, and nothing else", () => {
  const ok: Operation = { id: "0123456789abcdef012345", batch: "eb_0123456789abcdef012345", key: "journal:2026-11-25", fingerprint: "absent" };
  assert.equal(malformed([ok]), null);
  assert.equal(malformed([{ ...ok, key: "ep_0123456789abcdef012345" }]), null);
  assert.equal(malformed([{ ...ok, key: "habit-name:Read the paper" }]), null);
  for (const bad of [
    [],
    [{ ...ok, id: "op1" }],
    [{ ...ok, batch: "eb" }],
    [{ ...ok, fingerprint: "fp" }],
    [{ ...ok, key: "diary:d1", fingerprint: "0123456789abcdef012345" }],
    [{ ...ok, key: "journal:x\ny" }],
    [{ ...ok, key: `journal:${"x".repeat(300)}` }],
    [{ ...ok, words: "two more hours" }],
    [ok, ok],
    [ok, { ...ok, id: "abcdefabcdefabcdefabcd", batch: "eb_abcdefabcdefabcdefabcd" }],
    Array.from({ length: 49 }, (_, i) => ({ ...ok, id: i.toString(16).padStart(22, "0") })),
  ]) {
    assert.notEqual(malformed(bad), null, JSON.stringify(bad).slice(0, 120));
  }
});
