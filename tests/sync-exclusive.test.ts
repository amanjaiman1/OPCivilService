import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, readCloudSnapshot, STORE_VERSION, useChronicle } from "@/lib/store";
import { chronicleStoreAdapter } from "@/lib/sync/store-adapter";
import { SyncEngine, type Snapshot } from "@/lib/sync/engine";
import { MemoryCloud, memoryBase } from "./echo/cloud";
import { data } from "./echo/harness";

/* ════════════════════════════════════════════════════════════════
   THE SYNC ENGINE — a save made outside the ordinary push
   SyncEngine.exclusive, which Echo's saves to a signed-in account run
   in: only from a device fully in step with the cloud, with no push or
   pull in between, and a save it reports folded in three ways, so an
   edit made meanwhile is kept and pushed after.
   ════════════════════════════════════════════════════════════════ */

const ID = "5f0c7a3e-9b1d-4c2e-8f6a-1d2b3c4d5e6f";

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(ID);
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(data()) });
});

async function started() {
  const cloud = new MemoryCloud();
  const adapter = chronicleStoreAdapter(ID);
  cloud.seed(adapter.read(), 1);
  const engine = new SyncEngine({ transport: cloud.transport(), store: adapter, baseStore: memoryBase(), pristine: false, schema: STORE_VERSION, debounceMs: 60_000 });
  assert.equal(await engine.start(), true);
  return { cloud, engine };
}

/** As echo_commit does it: a save against the version named. */
function saveOnCloud(cloud: MemoryCloud, data: Snapshot, base: number) {
  assert.equal(cloud.row!.version, base);
  cloud.row = { data: structuredClone(data), version: base + 1, updatedAt: new Date(Date.parse(cloud.row!.updatedAt) + 1000).toISOString() };
  return { head: { version: base + 1, updatedAt: cloud.row.updatedAt, schema: STORE_VERSION }, data };
}

test("runs only from a device in step with the cloud", async () => {
  const { engine } = await started();
  useChronicle.getState().updateProfile({ name: "Not pushed yet" });
  let ran = false;
  assert.deepEqual(
    await engine.exclusive(async () => {
      ran = true;
      return { saved: null, value: 1 };
    }),
    { ok: false, reason: "unsynced" },
  );
  assert.equal(ran, false);
  await engine.sync();
  assert.deepEqual(await engine.exclusive(async (base) => ({ saved: null, value: base.version })), { ok: true, value: 2 });
  engine.stop();
  assert.deepEqual(await engine.exclusive(async () => ({ saved: null, value: 1 })), { ok: false, reason: "stopped" });
});

test("no push runs while it does; a sync asked for meanwhile runs after, on top of its save", async () => {
  const { cloud, engine } = await started();
  let pushesDuring = -1;
  const result = await engine.exclusive(async (base) => {
    const saves = cloud.saves;
    // The student edits, and something asks to sync, while the save is with the server.
    useChronicle.getState().updateProfile({ name: "Edited meanwhile" });
    void engine.sync();
    await new Promise((r) => setTimeout(r, 10));
    pushesDuring = cloud.saves - saves;
    const snapshot = { ...structuredClone(base.data), accomplished: [...((base.data.accomplished as string[]) ?? []), "2026-11-20"] };
    return { saved: saveOnCloud(cloud, snapshot, base.version), value: "done" };
  });
  assert.deepEqual(result, { ok: true, value: "done" });
  assert.equal(pushesDuring, 0, "nothing was pushed while the save was with the server");
  await engine.sync();
  // Both are in: the save, folded in, and the edit made meanwhile, pushed on top.
  const local = readCloudSnapshot();
  assert.ok((local.accomplished as string[]).includes("2026-11-20"));
  assert.equal(local.profile.name, "Edited meanwhile");
  assert.equal((cloud.row!.data.profile as { name: string }).name, "Edited meanwhile");
  assert.ok((cloud.row!.data.accomplished as string[]).includes("2026-11-20"));
  assert.equal(engine.getState().pending, false);
  engine.stop();
});

test("a failure in the work is the work's own: sync carries on as it was", async () => {
  const { engine } = await started();
  await assert.rejects(engine.exclusive(async () => {
    throw new Error("the work failed");
  }), /the work failed/);
  assert.equal(engine.getState().status, "synced");
  assert.equal(engine.getState().error, null);
  assert.deepEqual(await engine.exclusive(async () => ({ saved: null, value: "again" })), { ok: true, value: "again" });
  engine.stop();
});
