import { handleStatusReport } from "@/lib/data-guardian/report-route";
import { serviceRpc } from "@/lib/platform/server/rpc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Signed status reports from the independent Data Guardian worker (and the
 * owner's Mac). No login: the Ed25519 signature, checked against the key in
 * DATA_GUARDIAN_MANIFEST_PUBLIC_KEY, is the authentication. Replays are
 * refused by report id and time window. Metadata only.
 */
export async function POST(request: Request) {
  return handleStatusReport(request, { rpc: serviceRpc, now: Date.now });
}
