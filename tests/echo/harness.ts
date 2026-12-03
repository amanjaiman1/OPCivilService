import type { ChronicleData } from "@/lib/types";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import type { ActionProposal, EchoRequest, EchoResult, EntityResolution } from "@/lib/echo/types";
import { accountId, request, snapshotOf, syntheticData, type AccountSize } from "./fixtures";

/* PROJECT ECHO — small helpers the Echo tests share. */

const DATA = new Map<AccountSize, ChronicleData>();
export function data(size: AccountSize = "medium"): ChronicleData {
  let d = DATA.get(size);
  if (!d) DATA.set(size, (d = syntheticData(size)));
  return d;
}

export async function propose(
  text: string,
  opts: Parameters<typeof request>[1] & { data?: ChronicleData; echo?: EchoOrchestrator } = {},
): Promise<EchoResult> {
  const echo = opts.echo ?? new EchoOrchestrator();
  const account = opts.account ?? accountId("medium-a");
  return echo.propose(request(text, { ...opts, account }), snapshotOf(opts.data ?? data(), account));
}

export async function proposeRequest(req: EchoRequest, d: ChronicleData = data(), echo = new EchoOrchestrator()): Promise<EchoResult> {
  return echo.propose(req, snapshotOf(d, req.scope.accountId));
}

export function only(result: EchoResult): ActionProposal {
  if (result.proposals.length !== 1) throw new Error(`expected one proposal, got ${result.proposals.length}: ${result.proposals.map((p) => `${p.fieldId}:${p.state}`).join(", ")} (${result.status} ${result.reasons.join(",")})`);
  return result.proposals[0];
}

export function entity(result: EchoResult, clause = 0, n = 0): EntityResolution {
  const e = result.clauses[clause]?.entities[n];
  if (!e) throw new Error(`no entity ${n} in clause ${clause}`);
  return e;
}

export const amount = (p: ActionProposal | undefined, which: "existing" | "proposed" | "delta" = "proposed"): number | null => {
  const v = p?.[which];
  return v && v.kind === "number" ? v.value : null;
};
