import type { ReleaseBoundary } from "./schema";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the first release's exact range
   Kept apart from the ledger (pr-ledger.ts) so that the manifest,
   which needs only these constants, doesn't carry the inventory with it.
   ════════════════════════════════════════════════════════════════ */

export const RELEASE_BOUNDARY: ReleaseBoundary = {
  repository: "amanjaiman1/OPCivilService",
  firstPr: 86,
  lastPr: 111,
  /** main before #86 merged: the merge of #82. */
  baseCommit: "d3907d0d878f97743bf04bec2fe9ccc91d07686d",
  /** main at the audit: the merge of #111. */
  targetCommit: "2be09772b3af60160762af21a9df0bb22f4d0a89",
  auditedAt: "2026-12-03T13:31:35Z",
};
