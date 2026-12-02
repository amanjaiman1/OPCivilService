import type { ChronicleData } from "@/lib/types";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { EchoOrchestrator, type ExecuteOptions, type ExecutionReport } from "@/lib/echo/orchestrator";
import type { EchoApproval } from "@/lib/echo/actions/protocol";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import { snapshotFromStore } from "@/lib/echo/context";
import type { Clarification, EchoResult } from "@/lib/echo/types";
import { accountId, ALL_PERMISSIONS, NOW, phase03Data, request } from "./fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — helpers for the Phase 03 tests
   The real store with its real trusted actions, loaded with the Phase
   03 synthetic account; a cloud that holds what the store pushed; and
   propose → clarify → approve → execute in one call where a test only
   cares about the outcome.
   ════════════════════════════════════════════════════════════════ */

export const P3 = accountId("phase03-a");
/** One minute after the fixture's "now": when the person says yes. */
export const AT = "2026-11-25T18:31:00+05:30";

export const state = () => useChronicle.getState();
export const snapshot = (id = P3) => snapshotFromStore(state() as unknown as ChronicleData, id);

export function loadPhase03(extra: Partial<ChronicleData> = {}): void {
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(phase03Data()), ...structuredClone(extra) });
}

/** A cloud that keeps a copy of what the store held when the device pushed. */
export function copyCloud(): { flush: () => Promise<boolean>; readRemote: () => Promise<ChronicleData | null>; pushes: () => number } {
  let copy: ChronicleData | null = null;
  let pushes = 0;
  return {
    flush: async () => {
      // The data only: the store's actions don't travel.
      copy = JSON.parse(JSON.stringify(state())) as ChronicleData;
      pushes++;
      return true;
    },
    readRemote: async () => (copy ? structuredClone(copy) : null),
    pushes: () => pushes,
  };
}

export const target = (over: Partial<SyntheticTarget> = {}): SyntheticTarget => ({ kind: "synthetic", accountId: P3, store: useChronicle, generation: () => 1, ...over });

export async function proposeP3(echo: EchoOrchestrator, text: string, opts: Parameters<typeof request>[1] = {}): Promise<EchoResult> {
  return echo.propose(request(text, { account: P3, permissions: ALL_PERMISSIONS, ...opts }), snapshot());
}

/** Answers every open question with the option whose label contains the words given, by change key; re-proposes with them. */
export async function clarify(echo: EchoOrchestrator, text: string, first: EchoResult, picks: Record<string, string>, opts: Parameters<typeof request>[1] = {}): Promise<EchoResult> {
  const clarifications: Clarification[] = [];
  for (const [key, words] of Object.entries(picks)) {
    const p = first.proposals.find((x) => x.changeKey === key);
    const option = p?.options.find((o) => o.label.toLowerCase().includes(words.toLowerCase()));
    if (!option) throw new Error(`no option "${words}" on ${key}: ${p?.options.map((o) => o.label).join(" | ") ?? "no proposal"}`);
    clarifications.push({ changeKey: key, choice: option.choice });
  }
  return proposeP3(echo, text, { ...opts, requestId: first.requestId, clarifications });
}

export function approveValid(echo: EchoOrchestrator, r: EchoResult, at = AT): EchoApproval {
  const a = echo.approve(r, r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId), at);
  if ("refused" in a) throw new Error(`approval refused: ${a.refused}`);
  return a;
}

/** Propose, answer the questions given, approve every valid proposal and execute; the result and the report. */
export async function run(text: string, opts: { picks?: Record<string, string>; echo?: EchoOrchestrator; target?: Partial<SyntheticTarget>; execute?: ExecuteOptions; request?: Parameters<typeof request>[1] } = {}): Promise<{ result: EchoResult; report: ExecutionReport }> {
  const echo = opts.echo ?? new EchoOrchestrator();
  let result = await proposeP3(echo, text, opts.request);
  if (opts.picks) result = await clarify(echo, text, result, opts.picks, opts.request);
  const report = await echo.execute(result, approveValid(echo, result), target(opts.target), opts.execute);
  return { result, report };
}

export const NOW_P3 = NOW;
