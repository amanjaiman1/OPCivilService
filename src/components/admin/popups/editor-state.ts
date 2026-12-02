/* The editor's copy of a campaign, and how it compares with the server's. */

import { parseAudience, parseDefinition, parseDelivery, type CampaignFields } from "@/lib/popups/schema";
import type { AdminCampaign, AdminCampaignDetail, PopupDefinition } from "@/lib/popups/types";

export type Draft = CampaignFields;

/** JSON with object keys sorted, so the database's key order never reads as a change. */
export function stableJson(v: unknown): string {
  return JSON.stringify(v, (_k, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.keys(x as Record<string, unknown>).sort().map((k) => [k, (x as Record<string, unknown>)[k]]))
      : x,
  );
}

export const sameDraft = (a: Draft | null, b: Draft | null) => Boolean(a && b) && stableJson(a) === stableJson(b);

/** The server's campaign as the editor holds it, with every field the editor reads filled in. */
export function draftOf(c: AdminCampaign): Draft {
  const def = parseDefinition(c.definition, { draft: true });
  const audience = parseAudience(c.audience);
  const delivery = parseDelivery(c.delivery, c.mode);
  return {
    name: c.name,
    priority: c.priority,
    mode: c.mode,
    definition: def.ok ? def.value : (c.definition as PopupDefinition),
    audience: audience.ok ? audience.value : c.audience,
    delivery: delivery.ok ? delivery.value : c.delivery,
    templateKey: c.templateKey,
    linkedAnnouncementId: c.linkedAnnouncementId,
    linkedChangelogId: c.linkedChangelogId,
    startsAt: c.startsAt,
    endsAt: c.endsAt,
  };
}

/** What the preview needs from a draft. */
export function previewProps(d: Draft, detail: Pick<AdminCampaignDetail, "linkable"> | null) {
  return {
    definition: d.definition,
    priority: d.priority,
    linkedAnnouncementId: d.linkedAnnouncementId,
    linkedChangelogSlug: d.linkedChangelogId ? (detail?.linkable.changelog.find((e) => e.id === d.linkedChangelogId)?.slug ?? null) : null,
    test: d.mode === "test",
  };
}

/* ── an unsaved copy on this device ─────────────────────────────
   Kept for the tab's life (sessionStorage), so moving to another page,
   a reload or a failed save doesn't lose what was typed. Cleared once
   the server has it. */

const KEY = (id: string) => `doordie:popups:unsaved:${id}`;

export interface Recovery {
  revision: number;
  at: string;
  draft: Draft;
}

export function readRecovery(id: string): Recovery | null {
  try {
    const raw = sessionStorage.getItem(KEY(id));
    if (!raw) return null;
    const r = JSON.parse(raw) as Partial<Recovery>;
    if (typeof r.revision !== "number" || typeof r.at !== "string" || !r.draft || typeof r.draft !== "object") return null;
    return r as Recovery;
  } catch {
    return null;
  }
}

export function writeRecovery(id: string, revision: number, draft: Draft): void {
  try {
    sessionStorage.setItem(KEY(id), JSON.stringify({ revision, at: new Date().toISOString(), draft } satisfies Recovery));
  } catch {
    // Storage full or off: the server copy is all there is.
  }
}

export function clearRecovery(id: string): void {
  try {
    sessionStorage.removeItem(KEY(id));
  } catch {
    // Nothing to clear.
  }
}
