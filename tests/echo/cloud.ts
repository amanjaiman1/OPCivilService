import { STORE_VERSION } from "@/lib/store";
import type { BaseStore, RemoteHead, Snapshot, SyncBase, SyncTransport } from "@/lib/sync/engine";

/* PROJECT ECHO — an in-memory cloud row for synthetic accounts, with the server's optimistic versioning. */

export class MemoryCloud {
  row: { data: Snapshot; version: number; updatedAt: string } | null = null;
  saves = 0;
  private clock = Date.parse("2026-11-25T13:00:00Z");

  private head(): RemoteHead {
    return { version: this.row?.version ?? 0, updatedAt: this.row?.updatedAt ?? null, schema: STORE_VERSION };
  }

  seed(snapshot: Snapshot, version = 10): void {
    this.row = { data: structuredClone(snapshot), version, updatedAt: new Date(this.clock).toISOString() };
  }

  transport(): SyncTransport {
    return {
      head: async () => (this.row ? this.head() : null),
      fetch: async () => (this.row ? { data: structuredClone(this.row.data), ...this.head() } : null),
      save: async (snapshot, base) => {
        if (!this.row) return { status: "missing" };
        if (this.row.version !== base) return { status: "conflict", head: this.head() };
        this.saves++;
        this.row = { data: structuredClone(snapshot), version: this.row.version + 1, updatedAt: new Date((this.clock += 1000)).toISOString() };
        return { status: "saved", head: this.head() };
      },
      init: async () => (this.row ? { status: "exists", head: this.head() } : { status: "needs_recovery", reason: "missing" }),
      confirmReplace: async () => ({ status: "expired" }),
    };
  }
}

export function memoryBase(): BaseStore {
  let base: SyncBase | null = null;
  return {
    load: async () => structuredClone(base),
    save: async (b) => {
      base = structuredClone(b);
    },
  };
}
