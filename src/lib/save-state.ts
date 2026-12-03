/* ════════════════════════════════════════════════════════════════
   How a save stands, in words a student can rely on
   Shared by every Finish that saves through the store and lets the
   sync carry it to the account: Short Term Goals (Project ASCEND) and
   My Habits (Project RHYTHM). Saving…, Saved on this device (or in the
   demo), Waiting to sync, Synced (only once a sync has finished after
   the save), or Couldn't save, with whether trying again can help.
   ════════════════════════════════════════════════════════════════ */

export type SaveStatus =
  | { phase: "idle" }
  | { phase: "saving" }
  | { phase: "saved"; at: string; durability: "device" | "demo" }
  | { phase: "failed"; reason: "storage" | "error" | "deleted" | "account" };

export interface SyncView {
  mode: "cloud" | "local" | "demo";
  status?: string;
  pending?: boolean;
  lastSyncedAt?: string | null;
}

export interface SaveLabel {
  text: string;
  tone: "quiet" | "busy" | "done" | "pending" | "problem";
  detail: string;
  retry: boolean;
}

const PAUSED = new Set(["offline", "error", "held", "recovery", "outdated"]);

/** The same four words for anything saved through a Finish: "goal", "habit". */
export function saveLabel(s: SaveStatus, sync: SyncView, noun: string): SaveLabel {
  if (s.phase === "saving") return { text: "Saving…", tone: "busy", detail: `Saving your ${noun}.`, retry: false };
  if (s.phase === "failed") {
    if (s.reason === "storage") return { text: "Couldn't save — try again", tone: "problem", detail: `This browser didn't keep the ${noun}, so it isn't saved yet. Everything you entered is still here.`, retry: true };
    if (s.reason === "deleted") return { text: `This ${noun} was deleted elsewhere`, tone: "problem", detail: "It was deleted in another tab or on another device, so these changes weren't written back.", retry: false };
    if (s.reason === "account") return { text: "Not saved: the account changed", tone: "problem", detail: "Another account is open now, so nothing was saved to it.", retry: false };
    return { text: "Couldn't save — try again", tone: "problem", detail: "Something went wrong while saving. Everything you entered is still here.", retry: true };
  }
  if (s.phase === "idle") return { text: "", tone: "quiet", detail: "", retry: false };
  if (s.durability === "demo") return { text: "Saved in this demo", tone: "done", detail: "The demo keeps nothing once you leave it.", retry: false };
  if (sync.mode !== "cloud") return { text: "Saved on this device", tone: "done", detail: "Kept in this browser.", retry: false };
  const synced = !sync.pending && sync.status === "synced" && Boolean(sync.lastSyncedAt && sync.lastSyncedAt >= s.at);
  if (synced) return { text: "Synced", tone: "done", detail: "Saved on this device and in your account.", retry: false };
  if (sync.status && PAUSED.has(sync.status))
    return {
      text: "Saved on this device",
      tone: "pending",
      detail: sync.status === "offline" ? "You're offline. It syncs to your account when you're back." : "It syncs to your account once syncing can carry on.",
      retry: false,
    };
  return { text: "Waiting to sync", tone: "pending", detail: "Saved on this device, and on its way to your account.", retry: false };
}
