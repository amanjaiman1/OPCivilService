import { FEATURE_INVENTORY } from "./inventory";
import { RELEASE_NOTES } from "./release-notes";
import type { PrDisposition, PrRecord } from "./schema";

export { RELEASE_BOUNDARY } from "./boundary";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the audited pull-request ledger
   Taken on 3 December 2026 at 13:31 UTC with the GitHub REST API and
   the repository's own history (docs/discover/MERGED_PR_AUDIT.md has
   the commands). The range is every pull request numbered 86 to 111.

   A pull request counts as released only when its merge commit is an
   ancestor of the target commit. Three (#88, #89, #91) reached main
   through #92, which merged them with their own merge commits; GitHub
   marks them merged, their head commits are in main, and their merge
   commits are second parents. Their changes are described once, under
   their own numbers; #92 itself contributes only its follow-ups.

   Open pull requests (#90 native app, #109 REVELATION) are excluded:
   nothing of them is in main, and nothing of them is advertised.
   ════════════════════════════════════════════════════════════════ */

export const PR_LEDGER: readonly PrRecord[] = [
  {
    number: 86,
    title: "Quality audit: security, reliability, guidance and accessibility",
    disposition: "included",
    mergeCommit: "aab685fa656f3daae40b32000121e6118eb1ef48",
    mergedAt: "2026-12-01T08:55:40Z",
    note: "Its tour button on every page and entry-guide examples were replaced by #89 and #95.",
  },
  {
    number: 87,
    title: "Reorder the navigation and rename Goals and the Life Dashboard",
    disposition: "included",
    mergeCommit: "d6489259b5d8560850c56dc808f55caf1d4451e0",
    mergedAt: "2026-12-01T10:08:02Z",
    note: "Routes, ids and stored data unchanged.",
  },
  {
    number: 88,
    title: "Keep three themes: Lavender, Light and Dark",
    disposition: "merged-via-combined",
    via: 92,
    mergeCommit: "9f2e13d35bce5af9f491d9ce75d6a21afcae82dc",
    mergedAt: "2026-12-01T22:36:31Z",
    note: "The three-theme lineup was superseded by #94's fourth theme; the retirement of four older themes stands.",
  },
  {
    number: 89,
    title: "Replace the tour with per-form walkthroughs, and introduce the Radial Command Dock",
    disposition: "merged-via-combined",
    via: 92,
    mergeCommit: "157801c78c26900a1f8c3ef4722f718f33afcacf",
    mergedAt: "2026-12-01T22:36:31Z",
    note: "The dock's bare Plus was replaced by #97 and then by #111's Crown.",
  },
  {
    number: 90,
    title: "Phase 05: native app (work in progress)",
    disposition: "excluded-open",
    note: "Open at the audit; not merged, not in main, not advertised.",
  },
  {
    number: 91,
    title: "Project Search Dominance — Comprehensive SEO, Indexing, Performance and Organic Growth Transformation",
    disposition: "merged-via-combined",
    via: 92,
    mergeCommit: "8b8402a3ea5ff5ca30f0b782c28c601de00b802a",
    mergedAt: "2026-12-01T22:36:31Z",
    note: "Public pages and search checks.",
  },
  {
    number: 92,
    title: "Combine #88, #89 and #91: three themes, form walkthroughs and the Radial Command Dock, and the SEO transformation",
    disposition: "combined",
    carries: [88, 89, 91],
    mergeCommit: "e01555df05f12ef5ac40d60b849f7d73269bb572",
    mergedAt: "2026-12-01T22:36:29Z",
    note: "Counted only for its own follow-ups; the carried changes are counted under #88, #89 and #91.",
  },
  {
    number: 93,
    title: "Data Guardian Backup & Recovery Center in the Admin Center (Phase 06B)",
    disposition: "included",
    mergeCommit: "1dc5e794cfe4f44a9acedac3c887af370e3ef84b",
    mergedAt: "2026-12-02T05:17:42Z",
    note: "Recovery execution is Super Admin only and switched off by default; not advertised to students.",
  },
  {
    number: 94,
    title: "Introduce the Crimson Liquid Glass Theme (Lavender Stays the Default)",
    disposition: "included",
    mergeCommit: "b69853b51c934983d39714d193604faf29843329",
    mergedAt: "2026-12-02T10:38:09Z",
    note: "Store version 20.",
  },
  {
    number: 95,
    title: "How to fill on each page, spelled out, and a walkthrough that fits phones",
    disposition: "included",
    mergeCommit: "02957cb4d77148b9ae3d2d7b0cb875e48b08d566",
    mergedAt: "2026-12-02T10:38:24Z",
    note: "",
  },
  {
    number: 96,
    title: "Project Echo Phases 01–06 and Project Focus: release candidate, safe to merge with everything off",
    disposition: "included",
    mergeCommit: "acbbcf27df68c5bedec75971d79b6e382de617dd",
    mergedAt: "2026-12-03T02:04:14Z",
    note: "Merged with everything off; its demo-only decisions were superseded by #107's staged rollout. Voice decisions unchanged.",
  },
  {
    number: 97,
    title: "Dock: turn the bare + into a Log today button that shows how today stands",
    disposition: "included",
    mergeCommit: "5b5c72a48b750f73122b9a5a7e2141652a6729c4",
    mergedAt: "2026-12-02T12:59:57Z",
    note: "The pill's look was superseded by #111's Crown; its states carried over.",
  },
  {
    number: 98,
    title: "Introduce Popup Studio — Intelligent In-App Campaigns, YouTube Videos and Student Engagement",
    disposition: "included",
    mergeCommit: "16a626e3ee2074ee5a54006755e60f26a813c6a5",
    mergedAt: "2026-12-02T13:37:25Z",
    note: "Data Guardian doesn't back up its tables.",
  },
  {
    number: 99,
    title: "Introduce Aman Jaiman Creator Page — Premium Professional Identity and Personal Brand SEO",
    disposition: "included",
    mergeCommit: "3572d55def28d5fce909743b4e46a0d98398bbfc",
    mergedAt: "2026-12-02T16:24:10Z",
    note: "",
  },
  {
    number: 100,
    title: "Project INTENT — Intelligent Goal, Habit, Roadmap and Progress Experience",
    disposition: "included",
    mergeCommit: "b2cec96d9d495a2af652e45e76fa31cddb22626c",
    mergedAt: "2026-12-02T20:06:22Z",
    note: "English only.",
  },
  {
    number: 101,
    title: "Fix: the page stops responding after saving a goal or habit",
    disposition: "included",
    mergeCommit: "2760d9539ae290d8c5d3bc8c2fcf58d090a441a6",
    mergedAt: "2026-12-02T21:02:27Z",
    note: "",
  },
  {
    number: 102,
    title: "Project First Impression — Exceptional DoOrDie Homepage Redesign",
    disposition: "included",
    mergeCommit: "5600444d571ec5dc242aabb838bd1886c767991d",
    mergedAt: "2026-12-02T22:51:58Z",
    note: "",
  },
  {
    number: 103,
    title: "Project FLUID — Unified Premium Loading Experience",
    disposition: "included",
    mergeCommit: "1b1ad04cb7f124504f086418276d1eaf41b78c77",
    mergedAt: "2026-12-03T01:52:21Z",
    note: "",
  },
  {
    number: 104,
    title: "Fix Echo and Focus loading indicators after PR #96",
    disposition: "included",
    mergeCommit: "f1bd9840f91479a2e29570b950d43d568f9b2c6d",
    mergedAt: "2026-12-03T02:16:12Z",
    note: "A follow-up joining #96's screens to #103's loaders.",
  },
  {
    number: 105,
    title: "Professional cookie consent: equal choices, Cookie settings and real withdrawal",
    disposition: "included",
    mergeCommit: "524f37670015d4c8bbe336da6453f52d5f49a54f",
    mergedAt: "2026-12-03T03:07:08Z",
    note: "",
  },
  {
    number: 106,
    title: "Project FLOW — The Complete Echo & Focus Experience Transformation",
    disposition: "included",
    mergeCommit: "cbfe8227fc165361cb894acad4826921429ac148",
    mergedAt: "2026-12-03T07:16:17Z",
    note: "",
  },
  {
    number: 107,
    title: "Echo & Focus public release, integrated with FLOW: typed Echo for accounts, hardened echo_commit, runtime controls",
    disposition: "included",
    mergeCommit: "931a3fcd24cdc9dfae7316150137d98162a1f119",
    mergedAt: "2026-12-03T09:19:02Z",
    note: "All five runtime controls start off; typed Echo for every student and English voice remain NO-GO in its own report.",
  },
  {
    number: 108,
    title: "Dock: Personal note button for the Personal Diary, and animated Home and Personal note",
    disposition: "included",
    mergeCommit: "37556ea4a7bf833e5cec97ca23a4084a7ab5f354",
    mergedAt: "2026-12-03T10:12:21Z",
    note: "",
  },
  {
    number: 109,
    title: "Project REVELATION — DoOrDie 2.0 Official Cinematic Commercial",
    disposition: "excluded-open",
    note: "Open at the audit; the owner decided the video isn't part of DISCOVER. Untouched.",
  },
  {
    number: 110,
    title: "Project SOLACE — Premium Personal Diary Experience",
    disposition: "included",
    mergeCommit: "a94ed0a60100052a12187f285b3478fef22d176a",
    mergedAt: "2026-12-03T11:58:01Z",
    note: "",
  },
  {
    number: 111,
    title: "Project CROWN — Diamond Crystal Dock Experience",
    disposition: "included",
    mergeCommit: "2be09772b3af60160762af21a9df0bb22f4d0a89",
    mergedAt: "2026-12-03T13:00:11Z",
    note: "Merged after the planning discussion (which ended at #110); included because it is merged at the audit.",
  },
];

/** Dispositions whose changes are released (in main at the target). */
export const RELEASED: readonly PrDisposition[] = ["included", "merged-via-combined", "combined"];

export function isReleased(record: Pick<PrRecord, "disposition">): boolean {
  return RELEASED.includes(record.disposition);
}

export function ledgerRecord(n: number): PrRecord | undefined {
  return PR_LEDGER.find((r) => r.number === n);
}

/** What one pull request is the source of: inventory features and release notes, by id. */
export function coverageOf(n: number): { features: string[]; releaseNotes: string[] } {
  return {
    features: FEATURE_INVENTORY.filter((f) => f.sourcePrs.includes(n)).map((f) => f.id),
    releaseNotes: RELEASE_NOTES.filter((r) => r.sourcePrs.includes(n)).map((r) => r.id),
  };
}

export interface LedgerSummary {
  inspected: number;
  released: number;
  excluded: number;
  combined: number;
  mergedViaCombined: number;
}

export function ledgerSummary(ledger: readonly PrRecord[] = PR_LEDGER): LedgerSummary {
  return {
    inspected: ledger.length,
    released: ledger.filter(isReleased).length,
    excluded: ledger.filter((r) => !isReleased(r)).length,
    combined: ledger.filter((r) => r.disposition === "combined").length,
    mergedViaCombined: ledger.filter((r) => r.disposition === "merged-via-combined").length,
  };
}
