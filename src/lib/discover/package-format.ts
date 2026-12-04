import type { AnnouncementInvitation, DiscoverRelease, ReleaseCategory, ReleaseKind } from "./schema";
import type { IssueCode } from "./validate";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER ONE — the Discover release package, as a file
   A `.discover.json` file is one release, ready to arrange: the
   release manifest Release Studio already edits (schema.ts), with the
   improvements and notes it describes itself (`release.definitions`)
   and the announcement it proposes (`release.announcement.invitation`),
   in a small envelope that says what it is:

     {
       "format": "doordie.discover-package",
       "formatVersion": 1,
       "release": { …a draft manifest… },
       "prepared": { "by": "…", "at": "…", "notes": "…" }     optional
     }

   A bare manifest (what Creative Studio imports) is accepted too. The
   server reads every package at the trust boundary (package.ts); this
   module holds only the constants and the shapes both sides share, so
   the browser carries none of the validator.
   ════════════════════════════════════════════════════════════════ */

export const PACKAGE_FORMAT = "doordie.discover-package";
export const PACKAGE_FORMAT_VERSION = 1;
export const SUPPORTED_PACKAGE_VERSIONS: readonly number[] = [PACKAGE_FORMAT_VERSION];
export const PACKAGE_EXTENSION = ".discover.json";

/** The release part of a package, as JSON. The working copy Release Studio stores is at most 200 KB. */
export const MAX_PACKAGE_BYTES = 200_000;
/** A file as uploaded: a backup export may carry its frozen revision beside the package (not imported). */
export const MAX_PACKAGE_FILE_BYTES = 1_000_000;

/** Structural limits for untrusted JSON, checked before anything reads it. */
export const JSON_LIMITS = Object.freeze({ depth: 12, nodes: 25_000, keysPerObject: 120, arrayItems: 400, stringLength: 4_000 });

export interface PackageEnvelope {
  format: typeof PACKAGE_FORMAT;
  formatVersion: number;
  release: DiscoverRelease;
  prepared?: { by?: string; at?: string; notes?: string };
}

/** How a problem may be fixed without touching the file: choose another value, edit the words, or remove the part. */
export type PackageFix =
  | { kind: "choose"; options: { value: string; label: string }[]; removePath?: string; removeLabel?: string }
  | { kind: "text"; max: number; value: string }
  | { kind: "remove"; removePath: string; removeLabel: string };

export interface PackageIssue {
  /** Where in the package, as the validator names it ("release.chapters[2].actions[0].destination"). */
  path: string;
  code: IssueCode | "json" | "format" | "size";
  severity: "blocking" | "warning";
  /** What's wrong, in the owner's words. */
  message: string;
  /** The same, as the validator said it (for Technical details). */
  technical: string;
  fix?: PackageFix;
}

/** A safe replacement the reader made, shown to the owner exactly. */
export interface PackageNotice {
  path: string;
  message: string;
  from?: string;
  to?: string;
}

export interface PackageSummary {
  kind: "package" | "manifest";
  formatVersion: number | null;
  prepared: { by: string | null; at: string | null; notes: string | null } | null;
  release: {
    id: string;
    slug: string;
    title: string;
    subtitle: string;
    summary: string;
    kind: ReleaseKind;
    category: ReleaseCategory | null;
    firstPr: number;
    lastPr: number;
    includedPrs: number[];
    excludedPrs: number[];
    targetCommit: string;
  };
  chapters: { id: string; title: string; features: number; sample: boolean; steps: boolean }[];
  improvements: { total: number; described: number; fromCode: number; publicSafe: number };
  notes: { total: number; described: number };
  presentation: { adjusted: number };
  announcement: { prepared: boolean; announced: boolean; reason: string | null; invitation: AnnouncementInvitation };
  sources: { prs: number[]; files: number; commits: number; audited: number[]; supplied: number[] };
  publicPage: boolean;
  bytes: number;
}

export interface PackageReport {
  /** Nothing blocks creating a draft from it. */
  ok: boolean;
  summary: PackageSummary | null;
  issues: PackageIssue[];
  warnings: PackageIssue[];
  notices: PackageNotice[];
}

/** Whether a parsed file is a package envelope (else it may be a bare manifest). */
export const isEnvelope = (v: unknown): v is { format: unknown; release?: unknown } =>
  Boolean(v && typeof v === "object" && !Array.isArray(v) && "format" in (v as object));
