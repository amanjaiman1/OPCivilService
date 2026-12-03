"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { describeAvailability, offersAction, type Availability, type AvailabilityContext } from "@/lib/discover/availability";
import { DESTINATIONS, isDestinationId, isSameSitePath } from "@/lib/discover/destinations";
import { actionAvailability } from "@/lib/discover/integration";
import { discoverStatus, resumeChapter, type DiscoverRecord, type DiscoverStatus, type ProgressEvent, type ReleaseShape } from "@/lib/discover/progress";
import type { DiscoverAction } from "@/lib/discover/schema";
import type { ReleaseSummary } from "@/lib/discover/view";
import { canAccessFeature } from "@/lib/features";
import { walkthroughMeta } from "@/lib/walkthroughs/registry";
import { useDiscoverEnv } from "./env";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the workspace's view of its viewer
   Three answers, each from the environment around the workspace
   (env.tsx: the app's own, or Release Studio's preview):

   - what this viewer can use (useDiscoverAvailability);
   - what they have explored (useDiscoverProgress): one small record per
     release, through progress.ts's store, written only when it changes;
   - what a "Use it yourself" button does (useDiscoverActions): the real
     opener, only on the viewer's click, and only when they really have it.
   ════════════════════════════════════════════════════════════════ */

export function useDiscoverAvailability(): AvailabilityContext {
  return useDiscoverEnv().availability;
}

/* ── progress ────────────────────────────────────────────────── */

const listeners = new Set<() => void>();
let version = 0;
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const changed = () => {
  version += 1;
  for (const l of [...listeners]) l();
};

export const shapeOf = (r: ReleaseSummary): ReleaseShape => ({ id: r.id, revision: r.revision, chapters: r.chapterIds, announceRevision: r.announceRevision });

export interface DiscoverProgress {
  record: DiscoverRecord | undefined;
  status: DiscoverStatus;
  /** The chapter to pick up at. */
  resume: string | undefined;
  /** Chapters finished, as the release has them now. */
  done: ReadonlySet<string>;
  /** Kept with the account (false: the demo's or the preview's memory). */
  persistent: boolean;
  apply: (event: ProgressEvent) => void;
}

export function useDiscoverProgress(release: ReleaseSummary): DiscoverProgress {
  const { progress } = useDiscoverEnv();
  const { store, hydrated, version: records } = progress;
  const tick = useSyncExternalStore(subscribe, () => version, () => version);
  const shape = useMemo(() => shapeOf(release), [release]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `records` and `tick` are what change it
  const record = useMemo(() => store.get(release.id), [store, release.id, records, tick]);
  const apply = useCallback(
    (event: ProgressEvent) => {
      // Nothing is written before the account's own records are loaded.
      if (!hydrated) return;
      store.apply(shape, event, new Date().toISOString());
      changed();
    },
    [store, shape, hydrated],
  );
  const done = useMemo(() => new Set((record?.chapters ?? []).filter((c) => release.chapterIds.includes(c))), [record, release.chapterIds]);
  return { record, status: discoverStatus(record, shape), resume: resumeChapter(record, shape), done, persistent: store.persistent, apply };
}

/* ── "Use it yourself" ───────────────────────────────────────── */

export interface ActionState {
  /** The button may be offered: this account can really open it now. */
  offered: boolean;
  availability: Availability;
  /** What the page says when it isn't offered, or beside it when it's the demo. */
  words: { label: string; sentence: string };
  /** For "open" actions and the walkthrough library: where it goes. */
  href: string | null;
  /** Runs it. Only ever called from the viewer's click. */
  run: (() => void) | null;
}

/** Each action of a chapter, as this viewer can use it. Nothing here runs anything until a click calls `run`. */
export function useDiscoverActions(actions: readonly DiscoverAction[], ctx: AvailabilityContext, extra: { onDemonstration?: (id: string) => void; allChangesHref: string }): ActionState[] {
  const { openers: placed, openWalkthrough } = useDiscoverEnv();
  return useMemo(
    () =>
      actions.map((action): ActionState => {
        const base = actionAvailability(action, ctx);
        const words = describeAvailability(base);
        switch (action.kind) {
          case "open": {
            if (!isDestinationId(action.destination)) return { offered: false, availability: { state: "unreleased" }, words: describeAvailability({ state: "unreleased" }), href: null, run: null };
            const href = DESTINATIONS[action.destination].href;
            const offered = offersAction(base) && isSameSitePath(href);
            return { offered, availability: base, words, href: offered ? href : null, run: null };
          }
          case "surface": {
            if (action.surface === "appearance") {
              // The Appearance controls in Settings: the same ones the sheet shows, saved with the account.
              const href = DESTINATIONS["settings-appearance"].href;
              const offered = offersAction(base);
              return { offered, availability: base, words, href: offered ? href : null, run: null };
            }
            const real = placed.find((p) => p.id === action.surface);
            if (real && offersAction(base)) return { offered: true, availability: base, words, href: null, run: real.run };
            // The account has it, but its opener isn't ready on this page yet (an answer still on its way): say so, offer nothing.
            const shown: Availability = offersAction(base) ? { state: "pending" } : base;
            return { offered: false, availability: shown, words: describeAvailability(shown), href: null, run: null };
          }
          case "walkthrough": {
            const meta = walkthroughMeta(action.walkthrough);
            const has = !meta.feature || canAccessFeature(ctx.access!, meta.feature);
            const availability: Availability = !ctx.access ? { state: "pending" } : has ? base : { state: "eligible-accounts", need: "eligibility" };
            const offered = offersAction(availability);
            return { offered, availability, words: describeAvailability(availability), href: null, run: offered ? () => openWalkthrough(action.walkthrough) : null };
          }
          case "demonstration":
            return { offered: Boolean(extra.onDemonstration), availability: base, words, href: null, run: extra.onDemonstration ? () => extra.onDemonstration!(action.demonstration) : null };
          case "release-notes":
            return { offered: true, availability: base, words, href: extra.allChangesHref, run: null };
          default:
            return { offered: false, availability: { state: "unreleased" }, words: describeAvailability({ state: "unreleased" }), href: null, run: null };
        }
      }),
    [actions, ctx, placed, openWalkthrough, extra.onDemonstration, extra.allChangesHref],
  );
}
