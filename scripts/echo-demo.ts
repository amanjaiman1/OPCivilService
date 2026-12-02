/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — npm run echo:demo [-- "what you'd say"]
   One request through all nine agents on a synthetic account: what was
   understood, the proposals with their before and after, the explicit
   approval, the writes through the store's own actions, the read-back
   and the confirmation from an in-memory cloud. Offline and synthetic:
   the store lives in memory, the cloud is a Map, no real account or
   network is touched.
   ════════════════════════════════════════════════════════════════ */

import { MemoryStorage } from "../tests/memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, STORE_VERSION, useChronicle } from "@/lib/store";
import { chronicleStoreAdapter } from "@/lib/sync/store-adapter";
import { SyncEngine } from "@/lib/sync/engine";
import type { ChronicleData } from "@/lib/types";
import { EchoOrchestrator, AGENTS } from "@/lib/echo";
import { formatValue } from "@/lib/echo/format";
import { accountId, ALL_PERMISSIONS, request, snapshotOf, syntheticData, YESTERDAY } from "../tests/echo/fixtures";
import { MemoryCloud, memoryBase } from "../tests/echo/cloud";

const DEMO = "Yesterday I studied Polity for three hours, revised Fundamental Rights, drank another litre of water and completed my weekly History objective.";

async function main() {
  const text = process.argv.slice(2).join(" ").trim() || DEMO;
  const id = accountId("demo");

  // A synthetic account in an in-memory store, with yesterday's journal not yet written.
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  const data = syntheticData("medium");
  data.journal = data.journal.filter((j) => j.date !== YESTERDAY);
  useChronicle.setState({ ...blankChronicleState(), ...data });
  const cloud = new MemoryCloud();
  const adapter = chronicleStoreAdapter(id);
  cloud.seed(adapter.read());
  const engine = new SyncEngine({ transport: cloud.transport(), store: adapter, baseStore: memoryBase(), pristine: false, schema: STORE_VERSION, debounceMs: 60_000 });
  await engine.start();

  console.log(`\nPROJECT ECHO — Phase 01 demo (${AGENTS.length} agents, synthetic account ${id})`);
  console.log(`\n“${text}”\n`);

  const echo = new EchoOrchestrator();
  const result = await echo.propose(request(text, { account: id, requestId: "demo-1", permissions: ALL_PERMISSIONS }), snapshotOf(useChronicle.getState() as unknown as ChronicleData, id));
  console.log(`Understood (${result.status}), measured against ${result.reference.today} in ${result.reference.timeZone}:`);
  for (const c of result.clauses) {
    const date = c.date?.kind === "date" ? c.date.date : (c.date?.kind ?? "today");
    const names = c.entities.map((e) => `${e.role}=${e.selected?.label ?? e.status}`).join(", ");
    console.log(`  ${c.index + 1}. “${c.text}” → ${c.intent} (${c.mode}), ${date}${names ? `, ${names}` : ""}`);
  }
  console.log("\nProposals (each waits for an explicit yes):");
  for (const p of result.proposals) {
    console.log(`  [${p.state}] ${p.fieldId} on ${p.recordKey}: ${formatValue(p.existing)} → ${formatValue(p.proposed)} (${p.operation})`);
    if (p.reasons.length) console.log(`      reasons: ${p.reasons.join(", ")}`);
    if (p.warnings.length) console.log(`      warnings: ${p.warnings.join(", ")}`);
    if (p.downstream.length) console.log(`      then the app works out: ${[...new Set(p.downstream.map((d) => d.effect))].join(", ")}`);
    for (const o of p.options) console.log(`      option: ${o.label}`);
  }
  for (const n of result.notices) console.log(`  notice: ${n.code}${n.ref ? ` (${n.ref.label})` : ""}`);
  for (const u of result.unresolved) console.log(`  not recorded: “${u.text}” (${u.reason})`);

  const valid = result.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId);
  if (!valid.length) {
    console.log("\nNothing to approve.");
    engine.stop();
    return;
  }
  const approval = echo.approve(result, valid, new Date().toISOString());
  if ("refused" in approval) throw new Error(approval.refused);
  console.log(`\nApproved ${valid.length} proposal(s). Executing on the synthetic account…`);
  const report = await echo.execute(result, approval, {
    kind: "synthetic",
    accountId: id,
    store: useChronicle,
    generation: () => 1,
    flush: () => engine.flush(5_000),
    readRemote: async () => (cloud.row?.data ?? null) as never,
  });
  engine.stop();
  console.log(`\nExecution: ${report.status} (atomic across records: ${report.atomic})`);
  for (const a of report.actions) console.log(`  ${a.action}: ${a.state} — local ${a.local ?? "-"}, cloud ${a.remote ?? "-"}${a.reasons.length ? ` (${a.reasons.join(", ")})` : ""}`);
  console.log(`\nDiagnostics (codes and counts only): ${report.diagnostics.map((d) => `${d.stage}:${d.code}${d.count !== undefined ? `=${d.count}` : ""}`).join(" ")}`);

  const again = await echo.execute(result, approval, { kind: "synthetic", accountId: id, store: useChronicle, generation: () => 1 });
  console.log(`\nThe same approval again: ${again.actions.map((a) => a.state).join(", ")}`);
  const production = await echo.execute(result, approval, { kind: "production", accountId: id });
  console.log(`Against production: ${production.status} (${[...new Set(production.actions.flatMap((a) => a.reasons))].join(", ")})\n`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
