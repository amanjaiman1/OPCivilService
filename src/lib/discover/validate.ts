import { FEATURE_KEYS } from "../features";
import { PERMISSIONS } from "../platform/roles";
import type { WalkthroughId } from "../walkthroughs/types";
import { isDemonstrationId, demonstration } from "./demonstrations";
import { contextWith } from "./definitions";
import { isDestinationId } from "./destinations";
import { fingerprint, FINGERPRINT_PATTERN } from "./fingerprint";
import {
  CHANGE_CATEGORIES,
  INVITATION_APPEARANCES,
  INVITATION_AUDIENCES,
  INVITATION_LIMITS,
  INVITATION_TIMINGS,
  PACKAGE_AVAILABILITY_KINDS,
  PACKAGE_FEATURE_CATEGORIES,
  PACKAGE_REACH,
  PACKAGE_VISUALS,
  CHAPTER_ARTS,
  CHAPTER_LAYOUTS,
  DISCOVER_SURFACES,
  EXHIBIT_ARTS,
  EXHIBIT_SIZES,
  FEATURE_COPY_FIELDS,
  MOTION_PROFILES,
  RELEASE_CATEGORIES,
  RELEASE_STATUSES,
  SUPPORTED_SCHEMA_VERSIONS,
  RESERVED_CHAPTER_IDS,
  RESERVED_RELEASE_IDS,
  categoryKind,
  isDiscoverId,
  type AvailabilityRequirement,
  type DiscoverRelease,
  type FeatureEntry,
  type PackageFeature,
  type PackageNote,
  type ReleaseCategory,
  type ReleaseNote,
} from "./schema";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — validation at the trust boundary
   Every release is validated before anything reads it: the catalog in
   tests and in `npm run discover:validate`, and in Phase 03 any
   manifest Release Studio imports. A release is accepted only if it is
   exactly the shape schema.ts describes (no extra keys), every id it
   names resolves through an allowlist, every word is plain text within
   its length, no claim goes beyond what the code does, and a published
   revision's content is unchanged since it was published.

   The checks report every problem at once, each with the path to it,
   so a draft can be fixed in one pass.
   ════════════════════════════════════════════════════════════════ */

export type IssueCode =
  | "shape"
  | "unknown-key"
  | "schema-version"
  | "id"
  | "duplicate"
  | "reference"
  | "destination"
  | "demonstration"
  | "availability"
  | "placement"
  | "text"
  | "claim"
  | "status"
  | "source"
  | "fingerprint"
  | "announcement";

export interface Issue {
  path: string;
  code: IssueCode;
  message: string;
}

export type Validation<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };

/** Fingerprints of published revisions, by release id then revision (catalog.ts keeps the real ones). */
export type PublishedFingerprints = Readonly<Record<string, Readonly<Record<number, string>>>>;

export interface ValidationContext {
  inventory: readonly FeatureEntry[];
  notes: readonly ReleaseNote[];
  published: PublishedFingerprints;
}

/** The walkthrough ids, for references; tests/discover-manifest.test.ts holds this equal to the registry. */
export const WALKTHROUGH_IDS = [
  "home",
  "daily-capture",
  "focus",
  "echo",
  "journal",
  "goals",
  "habits",
  "roadmap",
  "subjects",
  "revision",
  "life",
  "sleep",
  "mocks",
  "current-affairs",
  "library",
  "mistakes",
  "diary",
  "performance-review",
  "coach",
  "knowledge-graph",
  "feedback",
  "product-review",
] as const satisfies readonly WalkthroughId[];

/* ── words ───────────────────────────────────────────────────── */

export const TEXT_LIMITS = {
  title: 60,
  subtitle: 120,
  summary: 320,
  eyebrow: 24,
  chapterTitle: 48,
  headline: 90,
  paragraph: 360,
  label: 40,
  featureName: 80,
  featureSentence: 200,
  featureDetail: 600,
} as const;

/** Promises the code can't keep. Matched against every word a student reads. */
const ABSOLUTE_CLAIMS =
  /\b100 ?%|\bguarantee|never (lose|loses|lost|fail|fails|breaks?)\b|\bunhackable\b|\bbank-grade\b|\bmilitary-grade\b|\bcompletely (secure|safe|private)\b|\bfully secure\b|\bzero downtime\b|\bflawless\b|\bbulletproof\b|\bfoolproof\b|\bperfect(ly)? (accuracy|accurate|safe|secure)\b|\balways (accurate|correct|right)\b|\bimpossible to (lose|hack|break)\b|\babsolutely (safe|secure)\b/i;

/** Themes retired on 1 December 2026 (lib/theme.ts RETIRED_THEMES), by name and by id. */
const RETIRED_THEME_NAMES = /\b(aurora jade|royal porcelain|dreamscape|emerald liquid glass|aurora-jade|royal-porcelain|emerald-liquid-glass)\b/i;

/** A sentence offering Hindi or Hinglish speech. Allowed only when it says it isn't available. */
const SPOKEN_OTHER = /\b(hindi|hinglish)\b[^.!?]{0,60}\b(voice|speech|speak|spoken|speaking)\b|\b(voice|speech|speak|spoken|speaking)\b[^.!?]{0,60}\b(hindi|hinglish)\b/i;
const NEGATED = /\b(no|not|isn't|aren't|cannot|can't|unavailable|never)\b/i;

/** Markup, links and control characters: none belong in plain text. */
const MARKUP = /[<>`]|\]\(|\*\*|__|\bjavascript:|\bdata:|https?:\/\/|www\.|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/i;

export function textIssues(value: unknown, path: string, max: number, opts: { optional?: boolean } = {}): Issue[] {
  if (value === undefined && opts.optional) return [];
  if (typeof value !== "string") return [{ path, code: "shape", message: "Expected text." }];
  const issues: Issue[] = [];
  if (!value.trim()) issues.push({ path, code: "text", message: "Empty." });
  if (value.length > max) issues.push({ path, code: "text", message: `Longer than ${max} characters.` });
  if (value !== value.trim()) issues.push({ path, code: "text", message: "Starts or ends with a space." });
  if (MARKUP.test(value)) issues.push({ path, code: "text", message: "Markup, a link or a control character in plain text." });
  issues.push(...claimIssues(value, path));
  return issues;
}

export function claimIssues(value: string, path: string): Issue[] {
  const issues: Issue[] = [];
  if (ABSOLUTE_CLAIMS.test(value)) issues.push({ path, code: "claim", message: "An absolute promise the code can't keep." });
  if (RETIRED_THEME_NAMES.test(value)) issues.push({ path, code: "claim", message: "Names a retired theme." });
  for (const sentence of value.split(/(?<=[.!?])\s+/)) {
    if (SPOKEN_OTHER.test(sentence) && !NEGATED.test(sentence)) issues.push({ path, code: "claim", message: "Offers Hindi or Hinglish speech, which isn't available." });
  }
  return issues;
}

/* ── small readers ───────────────────────────────────────────── */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= min;
const isIso = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/.test(v) && Number.isFinite(Date.parse(v));
const isSha = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{40}$/.test(v);
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
export { isDiscoverId };

function exactKeys(o: Obj, required: readonly string[], optional: readonly string[], path: string): Issue[] {
  const issues: Issue[] = [];
  for (const k of required) if (!(k in o) || o[k] === undefined) issues.push({ path: `${path}.${k}`, code: "shape", message: "Missing." });
  for (const k of Object.keys(o)) if (!required.includes(k) && !optional.includes(k)) issues.push({ path: `${path}.${k}`, code: "unknown-key", message: "Not part of the schema." });
  return issues;
}

function ascendingUnique(list: unknown, path: string): Issue[] {
  if (!Array.isArray(list) || !list.every((n) => isInt(n, 1))) return [{ path, code: "shape", message: "Expected pull request numbers." }];
  for (let i = 1; i < list.length; i++) if ((list[i] as number) <= (list[i - 1] as number)) return [{ path, code: "source", message: "Not ascending, or a number twice." }];
  return [];
}

/* ── availability requirements ───────────────────────────────── */

const ECHO_INPUTS = ["workspace", "typed", "voice"];
const STAFF_PERMISSIONS = ["releases.manage", "releases.publish", "releases.analytics.read"];

export function availabilityIssues(value: unknown, path: string): Issue[] {
  if (!isObj(value) || typeof value.kind !== "string") return [{ path, code: "availability", message: "No availability declared." }];
  const r = value as Partial<AvailabilityRequirement> & Obj;
  switch (r.kind) {
    case "feature":
      return exactKeys(r, ["kind", "feature"], [], path).concat((FEATURE_KEYS as readonly string[]).includes(String(r.feature)) ? [] : [{ path: `${path}.feature`, code: "availability", message: "Unknown product feature." }]);
    case "background":
    case "public":
    case "focus":
      return exactKeys(r, ["kind"], [], path);
    case "echo":
      return exactKeys(r, ["kind", "input"], [], path).concat(ECHO_INPUTS.includes(String(r.input)) ? [] : [{ path: `${path}.input`, code: "availability", message: "Unknown Echo input." }]);
    case "permission":
      return exactKeys(r, ["kind", "permission"], [], path).concat(
        (PERMISSIONS as readonly string[]).includes(String(r.permission)) || STAFF_PERMISSIONS.includes(String(r.permission)) ? [] : [{ path: `${path}.permission`, code: "availability", message: "Unknown permission." }],
      );
    case "unreleased":
      return exactKeys(r, ["kind", "reason"], [], path).concat(textIssues(r.reason, `${path}.reason`, TEXT_LIMITS.featureSentence));
    case "archived":
      return exactKeys(r, ["kind"], ["replacedBy"], path).concat(r.replacedBy === undefined || isDiscoverId(r.replacedBy) ? [] : [{ path: `${path}.replacedBy`, code: "id", message: "Not an id." }]);
    default:
      return [{ path: `${path}.kind`, code: "availability", message: "Unknown kind of availability." }];
  }
}

/* ── the inventory ───────────────────────────────────────────── */

const REACH = ["any", "cloud", "demo", "public", "staff"];
const VISUALS = ["spotlight", "before-after", "gallery", "card", "list"];
const STATUSES = ["shipped", "shipped-default-off", "superseded", "removed"];
/** Categories never placed in a chapter: they're kept for the audit and the developer docs. */
export const AUDIT_ONLY_CATEGORIES: readonly string[] = ["administration", "developer", "superseded"];

export function inventoryIssues(entries: readonly unknown[]): Issue[] {
  const issues: Issue[] = [];
  const ids = new Set<string>();
  const all = new Set(entries.flatMap((e) => (isObj(e) && typeof e.id === "string" ? [e.id] : [])));
  entries.forEach((raw, i) => {
    const path = `inventory[${i}]`;
    if (!isObj(raw)) return issues.push({ path, code: "shape", message: "Expected an entry." });
    const e = raw as Obj;
    issues.push(
      ...exactKeys(
        e,
        ["id", "project", "name", "summary", "detail", "problem", "benefit", "sourcePrs", "sourceFiles", "category", "status", "availability", "reach", "limitations", "visual", "publicSafe", "notesOnly"],
        ["destination", "demonstration", "walkthrough", "supersededBy", "steps"],
        path,
      ),
    );
    issues.push(...stepsIssues(e.steps, `${path}.steps`));
    if (!isDiscoverId(e.id)) issues.push({ path: `${path}.id`, code: "id", message: "Not an id." });
    else if (ids.has(e.id)) issues.push({ path: `${path}.id`, code: "duplicate", message: `Feature "${e.id}" twice.` });
    else ids.add(e.id);
    issues.push(...textIssues(e.project, `${path}.project`, 40));
    issues.push(...textIssues(e.name, `${path}.name`, TEXT_LIMITS.featureName));
    for (const k of ["summary", "problem", "benefit"] as const) issues.push(...textIssues(e[k], `${path}.${k}`, TEXT_LIMITS.featureSentence));
    issues.push(...textIssues(e.detail, `${path}.detail`, TEXT_LIMITS.featureDetail));
    if (!Array.isArray(e.limitations)) issues.push({ path: `${path}.limitations`, code: "shape", message: "Expected a list." });
    else e.limitations.forEach((l, j) => issues.push(...textIssues(l, `${path}.limitations[${j}]`, TEXT_LIMITS.featureSentence)));
    issues.push(...ascendingUnique(e.sourcePrs, `${path}.sourcePrs`));
    if (Array.isArray(e.sourcePrs) && e.sourcePrs.length === 0) issues.push({ path: `${path}.sourcePrs`, code: "source", message: "No pull request." });
    if (!Array.isArray(e.sourceFiles) || e.sourceFiles.length === 0 || !e.sourceFiles.every((f) => typeof f === "string" && /^[\w@()[\].\-/]+$/.test(f) && !f.includes(".."))) {
      issues.push({ path: `${path}.sourceFiles`, code: "source", message: "Expected repository paths." });
    }
    if (!CHANGE_CATEGORIES.includes(e.category as never)) issues.push({ path: `${path}.category`, code: "shape", message: "Unknown category." });
    if (!STATUSES.includes(String(e.status))) issues.push({ path: `${path}.status`, code: "shape", message: "Unknown status." });
    if (!REACH.includes(String(e.reach))) issues.push({ path: `${path}.reach`, code: "shape", message: "Unknown reach." });
    if (!VISUALS.includes(String(e.visual))) issues.push({ path: `${path}.visual`, code: "shape", message: "Unknown visual." });
    if (typeof e.publicSafe !== "boolean" || typeof e.notesOnly !== "boolean") issues.push({ path, code: "shape", message: "publicSafe and notesOnly must be true or false." });
    issues.push(...availabilityIssues(e.availability, `${path}.availability`));
    const kind = isObj(e.availability) ? e.availability.kind : undefined;
    if (e.destination !== undefined && !isDestinationId(e.destination)) issues.push({ path: `${path}.destination`, code: "destination", message: "Not a registered destination." });
    if (e.demonstration !== undefined && !isDemonstrationId(e.demonstration)) issues.push({ path: `${path}.demonstration`, code: "demonstration", message: "Not a registered demonstration." });
    if (e.walkthrough !== undefined && !(WALKTHROUGH_IDS as readonly string[]).includes(String(e.walkthrough))) issues.push({ path: `${path}.walkthrough`, code: "reference", message: "Not a walkthrough." });
    // Superseded entries point at what replaced them, and are never on offer.
    if (e.status === "superseded" || e.category === "superseded") {
      if (typeof e.supersededBy !== "string" || !all.has(e.supersededBy)) issues.push({ path: `${path}.supersededBy`, code: "reference", message: "A superseded entry must name the entry that replaced it." });
      if (kind !== "archived") issues.push({ path: `${path}.availability`, code: "availability", message: "A superseded entry is archived." });
    }
    // Public-safe means safe to describe to anyone: never staff-only, restricted or unreleased.
    if (e.publicSafe === true && (kind === "permission" || kind === "unreleased" || kind === "archived" || e.category === "restricted" || e.category === "administration")) {
      issues.push({ path: `${path}.publicSafe`, code: "availability", message: "Restricted, staff-only or unreleased work isn't public-safe." });
    }
    // Restricted work is never given a chapter of its own: All changes lists it with its state.
    if (e.category === "restricted" && e.notesOnly !== true) issues.push({ path: `${path}.notesOnly`, code: "placement", message: "Restricted work is listed in All changes only." });
  });
  return issues;
}

/** How it works, in one to five short steps (FeatureEntry.steps). */
export const MAX_STEPS = 5;
export const STEP_MAX = 140;
function stepsIssues(value: unknown, path: string): Issue[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_STEPS) return [{ path, code: "shape", message: `Expected 1 to ${MAX_STEPS} steps.` }];
  return value.flatMap((t, i) => textIssues(t, `${path}[${i}]`, STEP_MAX));
}

/* ── what a release describes itself (Discover ONE) ──────────── */

/** At most this many improvements and notes in one package; The Next Chapter has 51 and 20. */
export const MAX_DEFINED_FEATURES = 80;
export const MAX_DEFINED_NOTES = 60;
export const MAX_SOURCE_FILES = 12;
const REPO_PATH = /^[\w@()[\].\-/]+$/;
const COMMIT = /^[0-9a-f]{7,40}$/;
const isRepoPath = (f: unknown): f is string => typeof f === "string" && f.length <= 200 && REPO_PATH.test(f) && !f.includes("..") && !f.startsWith("/");

function sourceRefIssues(e: Obj, path: string, own: ReadonlySet<number>, opts: { filesRequired: boolean }): Issue[] {
  const issues = ascendingUnique(e.sourcePrs, `${path}.sourcePrs`);
  if (Array.isArray(e.sourcePrs)) {
    if (e.sourcePrs.length === 0) issues.push({ path: `${path}.sourcePrs`, code: "source", message: "No pull request." });
    for (const n of e.sourcePrs) if (isInt(n, 1) && !own.has(n)) issues.push({ path: `${path}.sourcePrs`, code: "source", message: `#${n} isn't one of this release's pull requests.` });
  }
  const files = e.sourceFiles;
  if (files === undefined ? opts.filesRequired : !Array.isArray(files) || files.length > MAX_SOURCE_FILES || (opts.filesRequired && files.length === 0) || !files.every(isRepoPath)) {
    issues.push({ path: `${path}.sourceFiles`, code: "source", message: `Expected ${opts.filesRequired ? "1" : "0"} to ${MAX_SOURCE_FILES} repository paths, like src/components/goals/ascend-app.tsx.` });
  }
  if (e.commits !== undefined && (!Array.isArray(e.commits) || e.commits.length === 0 || e.commits.length > 12 || !e.commits.every((c) => typeof c === "string" && COMMIT.test(c)))) {
    issues.push({ path: `${path}.commits`, code: "source", message: "Expected 1 to 12 commits (7 to 40 hex digits)." });
  }
  return issues;
}

/** Whether a definition has the structure the rest of the checks read (its words may still be wrong). */
const usableFeature = (e: Obj): boolean =>
  isDiscoverId(e.id) &&
  ["project", "name", "summary", "detail", "problem", "benefit", "category", "reach", "visual"].every((k) => typeof e[k] === "string") &&
  Array.isArray(e.sourcePrs) && e.sourcePrs.every((n) => isInt(n, 1)) &&
  Array.isArray(e.sourceFiles) && e.sourceFiles.every((f) => typeof f === "string") &&
  Array.isArray(e.limitations) && e.limitations.every((l) => typeof l === "string") &&
  isObj(e.availability) && typeof e.availability.kind === "string" &&
  typeof e.publicSafe === "boolean" && typeof e.notesOnly === "boolean" &&
  (e.steps === undefined || (Array.isArray(e.steps) && e.steps.every((t) => typeof t === "string")));
const usableNote = (n: Obj): boolean =>
  isDiscoverId(n.id) && typeof n.title === "string" && typeof n.detail === "string" && typeof n.category === "string" && Array.isArray(n.sourcePrs) && n.sourcePrs.every((x) => isInt(x, 1)) &&
  (n.sourceFiles === undefined || (Array.isArray(n.sourceFiles) && n.sourceFiles.every((f) => typeof f === "string")));

/**
 * `release.definitions`: improvements and notes the release describes
 * itself. The same rules as the inventory's, and stricter: only this
 * release's own pull requests, only what students meet, nothing staff-only
 * or unreleased, and never an id the code already uses. Returns the
 * entries well-formed enough to be referred to, so a chapter naming one
 * reports that one's problem, not "unknown feature".
 */
export function definitionIssues(raw: unknown, ctx: Pick<ValidationContext, "inventory" | "notes">, own: ReadonlySet<number>): { issues: Issue[]; usable: { features: PackageFeature[]; notes: PackageNote[] } } {
  const issues: Issue[] = [];
  const usable = { features: [] as PackageFeature[], notes: [] as PackageNote[] };
  const path = "release.definitions";
  if (!isObj(raw)) return { issues: [{ path, code: "shape", message: "Expected the release's own improvements and notes." }], usable };
  issues.push(...exactKeys(raw, ["features", "notes"], [], path));
  const codeFeatures = new Set(ctx.inventory.map((f) => f.id));
  const codeNotes = new Set(ctx.notes.map((n) => n.id));

  const features = raw.features;
  if (!Array.isArray(features) || features.length > MAX_DEFINED_FEATURES) issues.push({ path: `${path}.features`, code: "shape", message: `Expected up to ${MAX_DEFINED_FEATURES} improvements.` });
  else {
    const ids = new Set<string>();
    features.forEach((rawF, i) => {
      const fp = `${path}.features[${i}]`;
      if (!isObj(rawF)) return issues.push({ path: fp, code: "shape", message: "Expected an improvement." });
      const e = rawF;
      issues.push(
        ...exactKeys(
          e,
          ["id", "project", "name", "summary", "detail", "problem", "benefit", "sourcePrs", "sourceFiles", "category", "availability", "reach", "limitations", "visual", "publicSafe", "notesOnly"],
          ["destination", "commits", "evidence", "demonstration", "walkthrough", "steps"],
          fp,
        ),
      );
      if (!isDiscoverId(e.id)) issues.push({ path: `${fp}.id`, code: "id", message: "Not an id." });
      else if (codeFeatures.has(e.id)) issues.push({ path: `${fp}.id`, code: "duplicate", message: `"${e.id}" is already one of this version's improvements. Use another id, or leave the definition out.` });
      else if (ids.has(e.id)) issues.push({ path: `${fp}.id`, code: "duplicate", message: `Improvement "${e.id}" twice.` });
      issues.push(...textIssues(e.project, `${fp}.project`, 40), ...textIssues(e.name, `${fp}.name`, TEXT_LIMITS.featureName));
      for (const k of ["summary", "problem", "benefit"] as const) issues.push(...textIssues(e[k], `${fp}.${k}`, TEXT_LIMITS.featureSentence));
      issues.push(...textIssues(e.detail, `${fp}.detail`, TEXT_LIMITS.featureDetail), ...textIssues(e.evidence, `${fp}.evidence`, 300, { optional: true }));
      if (!Array.isArray(e.limitations) || e.limitations.length > 6) issues.push({ path: `${fp}.limitations`, code: "shape", message: "Expected up to 6 limitations." });
      else e.limitations.forEach((l, j) => issues.push(...textIssues(l, `${fp}.limitations[${j}]`, TEXT_LIMITS.featureSentence)));
      issues.push(...sourceRefIssues(e, fp, own, { filesRequired: true }), ...stepsIssues(e.steps, `${fp}.steps`));
      if (!(PACKAGE_FEATURE_CATEGORIES as readonly string[]).includes(String(e.category))) {
        issues.push({ path: `${fp}.category`, code: "placement", message: `A package can describe ${PACKAGE_FEATURE_CATEGORIES.join(", ")} changes. Administration, developer, superseded and restricted work is described in code.` });
      }
      if (!(PACKAGE_REACH as readonly string[]).includes(String(e.reach))) issues.push({ path: `${fp}.reach`, code: "shape", message: `Expected ${PACKAGE_REACH.join(", ")}.` });
      if (!(PACKAGE_VISUALS as readonly string[]).includes(String(e.visual))) issues.push({ path: `${fp}.visual`, code: "shape", message: `Expected ${PACKAGE_VISUALS.join(", ")}.` });
      if (typeof e.publicSafe !== "boolean" || typeof e.notesOnly !== "boolean") issues.push({ path: fp, code: "shape", message: "publicSafe and notesOnly must be true or false." });
      issues.push(...availabilityIssues(e.availability, `${fp}.availability`));
      if (isObj(e.availability) && !(PACKAGE_AVAILABILITY_KINDS as readonly string[]).includes(String(e.availability.kind))) {
        issues.push({ path: `${fp}.availability`, code: "availability", message: "A package can't describe staff-only, unreleased or retired work: those are described in code." });
      }
      if (e.destination !== undefined && !isDestinationId(e.destination)) issues.push({ path: `${fp}.destination`, code: "destination", message: "Not a registered destination." });
      if (e.demonstration !== undefined && !isDemonstrationId(e.demonstration)) issues.push({ path: `${fp}.demonstration`, code: "demonstration", message: "Not a registered demonstration." });
      if (e.walkthrough !== undefined && !(WALKTHROUGH_IDS as readonly string[]).includes(String(e.walkthrough))) issues.push({ path: `${fp}.walkthrough`, code: "reference", message: "Not a walkthrough." });
      if (isDiscoverId(e.id) && !codeFeatures.has(e.id) && !ids.has(e.id) && usableFeature(e)) usable.features.push(e as unknown as PackageFeature);
      if (isDiscoverId(e.id)) ids.add(e.id);
    });
  }

  const notes = raw.notes;
  if (!Array.isArray(notes) || notes.length > MAX_DEFINED_NOTES) issues.push({ path: `${path}.notes`, code: "shape", message: `Expected up to ${MAX_DEFINED_NOTES} notes.` });
  else {
    const ids = new Set<string>();
    notes.forEach((rawN, i) => {
      const np = `${path}.notes[${i}]`;
      if (!isObj(rawN)) return issues.push({ path: np, code: "shape", message: "Expected a note." });
      const n = rawN;
      issues.push(...exactKeys(n, ["id", "title", "detail", "category", "sourcePrs"], ["sourceFiles", "commits"], np));
      if (!isDiscoverId(n.id)) issues.push({ path: `${np}.id`, code: "id", message: "Not an id." });
      else if (codeNotes.has(n.id)) issues.push({ path: `${np}.id`, code: "duplicate", message: `"${n.id}" is already one of this version's release notes. Use another id.` });
      else if (ids.has(n.id)) issues.push({ path: `${np}.id`, code: "duplicate", message: `Note "${n.id}" twice.` });
      issues.push(...textIssues(n.title, `${np}.title`, TEXT_LIMITS.featureName), ...textIssues(n.detail, `${np}.detail`, TEXT_LIMITS.featureDetail));
      if (!(PACKAGE_FEATURE_CATEGORIES as readonly string[]).includes(String(n.category))) issues.push({ path: `${np}.category`, code: "placement", message: `Expected ${PACKAGE_FEATURE_CATEGORIES.join(", ")}.` });
      issues.push(...sourceRefIssues(n, np, own, { filesRequired: false }));
      if (isDiscoverId(n.id) && !codeNotes.has(n.id) && !ids.has(n.id) && usableNote(n)) usable.notes.push(n as unknown as PackageNote);
      if (isDiscoverId(n.id)) ids.add(n.id);
    });
  }
  return { issues, usable };
}

export function invitationIssues(raw: unknown, path: string): Issue[] {
  if (!isObj(raw)) return [{ path, code: "announcement", message: "Expected the announcement's words." }];
  const issues = exactKeys(raw, ["headline", "message", "action"], ["eyebrow", "appearance", "audience", "timing"], path);
  issues.push(
    ...textIssues(raw.eyebrow, `${path}.eyebrow`, INVITATION_LIMITS.eyebrow, { optional: true }),
    ...textIssues(raw.headline, `${path}.headline`, INVITATION_LIMITS.headline),
    ...textIssues(raw.message, `${path}.message`, INVITATION_LIMITS.message),
    ...textIssues(raw.action, `${path}.action`, INVITATION_LIMITS.action),
  );
  if (typeof raw.headline === "string" && raw.headline.trim().length < 3) issues.push({ path: `${path}.headline`, code: "text", message: "At least 3 characters." });
  if (raw.appearance !== undefined && !INVITATION_APPEARANCES.includes(raw.appearance as never)) issues.push({ path: `${path}.appearance`, code: "announcement", message: `Expected ${INVITATION_APPEARANCES.join(", ")}.` });
  if (raw.audience !== undefined && !INVITATION_AUDIENCES.includes(raw.audience as never)) issues.push({ path: `${path}.audience`, code: "announcement", message: `Expected ${INVITATION_AUDIENCES.join(", ")}.` });
  if (raw.timing !== undefined && !INVITATION_TIMINGS.includes(raw.timing as never)) issues.push({ path: `${path}.timing`, code: "announcement", message: `Expected ${INVITATION_TIMINGS.join(", ")}.` });
  return issues;
}

/**
 * Whether a notes-only entry belongs in a release's All changes:
 * student-facing, offered to someone, from the release's own pull
 * requests, and not left out or superseded by the release.
 */
export function listedInAllChanges(f: FeatureEntry, release: Pick<DiscoverRelease, "source"> & Partial<Pick<DiscoverRelease, "excluded" | "superseded">>): boolean {
  return (
    f.notesOnly &&
    !AUDIT_ONLY_CATEGORIES.includes(f.category) &&
    f.availability.kind !== "unreleased" &&
    f.availability.kind !== "archived" &&
    f.availability.kind !== "permission" &&
    f.sourcePrs.some((n) => release.source.includedPrs.includes(n)) &&
    !(release.excluded ?? []).includes(f.id) &&
    !Object.prototype.hasOwnProperty.call(release.superseded ?? {}, f.id)
  );
}

/* ── a release ───────────────────────────────────────────────── */

const RELEASE_KEYS = ["id", "schemaVersion", "revision", "slug", "kind", "title", "subtitle", "summary", "status", "source", "chapters", "availability", "announcement", "releaseNotes"];
/** Optional: a release may leave any of these out. The last six are Release Studio's (Phase 03). */
const RELEASE_OPTIONAL = ["previousReleaseId", "publishedAt", "gallery", "name", "category", "copy", "excluded", "superseded", "completion", "definitions"];
const SOURCE_KEYS = ["repository", "firstPr", "lastPr", "baseCommit", "targetCommit", "auditedAt", "includedPrs", "excludedPrs"];
const CHAPTER_KEYS = ["id", "title", "headline", "introduced", "matters", "features", "presentation", "actions"];
/** At most this many features with words of the release's own, and this many left out. */
export const MAX_COPY = 120;
export const MAX_EXCLUDED = 200;

export function actionIssues(raw: unknown, path: string): Issue[] {
  if (!isObj(raw)) return [{ path, code: "shape", message: "Expected an action." }];
  const a = raw;
  const issues = textIssues(a.label, `${path}.label`, TEXT_LIMITS.label);
  switch (a.kind) {
    case "open":
      issues.push(...exactKeys(a, ["kind", "label", "destination"], [], path));
      if (!isDestinationId(a.destination)) issues.push({ path: `${path}.destination`, code: "destination", message: "Not a registered destination." });
      break;
    case "surface":
      issues.push(...exactKeys(a, ["kind", "label", "surface"], [], path));
      if (!DISCOVER_SURFACES.includes(a.surface as never)) issues.push({ path: `${path}.surface`, code: "reference", message: "Not an app surface." });
      break;
    case "walkthrough":
      issues.push(...exactKeys(a, ["kind", "label", "walkthrough"], [], path));
      if (!(WALKTHROUGH_IDS as readonly string[]).includes(String(a.walkthrough))) issues.push({ path: `${path}.walkthrough`, code: "reference", message: "Not a walkthrough." });
      break;
    case "demonstration":
      issues.push(...exactKeys(a, ["kind", "label", "demonstration"], [], path));
      if (!isDemonstrationId(a.demonstration)) issues.push({ path: `${path}.demonstration`, code: "demonstration", message: "Not a registered demonstration." });
      break;
    case "release-notes":
      issues.push(...exactKeys(a, ["kind", "label"], [], path));
      break;
    default:
      issues.push({ path: `${path}.kind`, code: "shape", message: "Unknown kind of action." });
  }
  return issues;
}

function sourceIssues(raw: unknown, path: string): Issue[] {
  if (!isObj(raw)) return [{ path, code: "shape", message: "Expected the release's source." }];
  const s = raw;
  const issues = exactKeys(s, SOURCE_KEYS, [], path);
  if (typeof s.repository !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(s.repository)) issues.push({ path: `${path}.repository`, code: "source", message: "Expected owner/name." });
  if (!isInt(s.firstPr, 1) || !isInt(s.lastPr, 1) || (s.firstPr as number) > (s.lastPr as number)) issues.push({ path: `${path}.firstPr`, code: "source", message: "Expected a range of pull requests." });
  if (!isSha(s.baseCommit)) issues.push({ path: `${path}.baseCommit`, code: "source", message: "Expected a full commit." });
  if (!isSha(s.targetCommit)) issues.push({ path: `${path}.targetCommit`, code: "source", message: "Expected a full commit." });
  if (isSha(s.baseCommit) && s.baseCommit === s.targetCommit) issues.push({ path: `${path}.targetCommit`, code: "source", message: "The range is empty." });
  if (!isIso(s.auditedAt)) issues.push({ path: `${path}.auditedAt`, code: "source", message: "Expected an ISO time." });
  issues.push(...ascendingUnique(s.includedPrs, `${path}.includedPrs`), ...ascendingUnique(s.excludedPrs, `${path}.excludedPrs`));
  if (Array.isArray(s.includedPrs) && Array.isArray(s.excludedPrs) && isInt(s.firstPr, 1) && isInt(s.lastPr, 1)) {
    const inc = new Set(s.includedPrs as number[]);
    const exc = new Set(s.excludedPrs as number[]);
    for (const n of inc) if (exc.has(n)) issues.push({ path: `${path}.excludedPrs`, code: "source", message: `#${n} is both included and excluded.` });
    for (const n of [...inc, ...exc]) if (n < (s.firstPr as number) || n > (s.lastPr as number)) issues.push({ path, code: "source", message: `#${n} is outside the range.` });
    for (let n = s.firstPr as number; n <= (s.lastPr as number); n++) if (!inc.has(n) && !exc.has(n)) issues.push({ path, code: "source", message: `#${n} is neither included nor excluded.` });
    if (!inc.has(s.firstPr as number) || !inc.has(s.lastPr as number)) issues.push({ path, code: "source", message: "The first and last pull requests must be included ones." });
  }
  return issues;
}

/**
 * Release Studio's fields (all optional): the release's own words for
 * features it shows, entries left out of All changes, entries it treats as
 * superseded, and the closing words. `placed` is every feature a chapter
 * already holds.
 */
function studioIssues(r: Obj, ctx: ValidationContext, placed: ReadonlySet<string>): Issue[] {
  const issues: Issue[] = [];
  const inventory = new Map(ctx.inventory.map((f) => [f.id, f]));
  const source = isObj(r.source) && Array.isArray(r.source.includedPrs) && r.source.includedPrs.every((n) => isInt(n, 1)) ? { includedPrs: r.source.includedPrs as number[] } : null;
  const excluded = Array.isArray(r.excluded) ? r.excluded.filter((x): x is string => typeof x === "string") : [];
  const superseded = isObj(r.superseded) ? (r.superseded as Record<string, string>) : {};
  /** Features the release shows: a chapter's, or one All changes lists. */
  const listed = new Set(source ? ctx.inventory.filter((f) => listedInAllChanges(f, { source: source as DiscoverRelease["source"], excluded, superseded })).map((f) => f.id) : []);
  const shown = (id: string) => placed.has(id) || listed.has(id);

  if (r.copy !== undefined) {
    if (!isObj(r.copy)) issues.push({ path: "release.copy", code: "shape", message: "Expected words by feature." });
    else {
      const entries = Object.entries(r.copy);
      if (entries.length > MAX_COPY) issues.push({ path: "release.copy", code: "shape", message: `At most ${MAX_COPY} features with words of the release's own.` });
      for (const [id, words] of entries) {
        const p = `release.copy.${id}`;
        if (!isDiscoverId(id) || !inventory.has(id)) issues.push({ path: p, code: "reference", message: `"${id}" isn't in the inventory.` });
        else if (!shown(id)) issues.push({ path: p, code: "reference", message: `"${id}" isn't shown in this release, so it has no words to change.` });
        if (!isObj(words)) {
          issues.push({ path: p, code: "shape", message: "Expected the feature's words." });
          continue;
        }
        issues.push(...exactKeys(words, [], FEATURE_COPY_FIELDS, p));
        if (!Object.keys(words).length) issues.push({ path: p, code: "shape", message: "Nothing to change: leave the feature out of copy instead." });
        issues.push(...textIssues(words.name, `${p}.name`, TEXT_LIMITS.featureName, { optional: true }));
        issues.push(...textIssues(words.summary, `${p}.summary`, TEXT_LIMITS.featureSentence, { optional: true }));
        issues.push(...textIssues(words.benefit, `${p}.benefit`, TEXT_LIMITS.featureSentence, { optional: true }));
        issues.push(...textIssues(words.detail, `${p}.detail`, TEXT_LIMITS.featureDetail, { optional: true }));
      }
    }
  }

  if (r.excluded !== undefined) {
    if (!Array.isArray(r.excluded) || r.excluded.length > MAX_EXCLUDED) issues.push({ path: "release.excluded", code: "shape", message: `Expected up to ${MAX_EXCLUDED} feature ids.` });
    else {
      const seen = new Set<string>();
      r.excluded.forEach((id, i) => {
        const p = `release.excluded[${i}]`;
        if (typeof id !== "string" || !inventory.has(id)) return issues.push({ path: p, code: "reference", message: `"${String(id)}" isn't in the inventory.` });
        if (seen.has(id)) issues.push({ path: p, code: "duplicate", message: `"${id}" twice.` });
        seen.add(id);
        if (placed.has(id)) issues.push({ path: p, code: "placement", message: `"${id}" has a place in a chapter: take it out of the chapter instead.` });
      });
    }
  }

  if (r.superseded !== undefined) {
    if (!isObj(r.superseded)) issues.push({ path: "release.superseded", code: "shape", message: "Expected replaced features, each with its replacement." });
    else {
      for (const [from, to] of Object.entries(r.superseded)) {
        const p = `release.superseded.${from}`;
        if (!isDiscoverId(from) || !inventory.has(from)) issues.push({ path: p, code: "reference", message: `"${from}" isn't in the inventory.` });
        if (typeof to !== "string" || !inventory.has(to)) {
          issues.push({ path: p, code: "reference", message: "The replacement isn't in the inventory." });
          continue;
        }
        if (to === from) issues.push({ path: p, code: "reference", message: "A feature can't replace itself." });
        if (placed.has(from)) issues.push({ path: p, code: "placement", message: `"${from}" has a place in a chapter, so it isn't superseded here.` });
        if (Object.prototype.hasOwnProperty.call(r.superseded, to)) issues.push({ path: p, code: "reference", message: "The replacement is itself marked as superseded." });
        else if (!shown(to)) issues.push({ path: p, code: "reference", message: `The replacement "${to}" isn't shown in this release.` });
      }
    }
  }

  if (r.completion !== undefined) {
    if (!isObj(r.completion)) issues.push({ path: "release.completion", code: "shape", message: "Expected the closing words." });
    else {
      issues.push(...exactKeys(r.completion, ["headline", "message"], [], "release.completion"));
      issues.push(...textIssues(r.completion.headline, "release.completion.headline", TEXT_LIMITS.headline), ...textIssues(r.completion.message, "release.completion.message", TEXT_LIMITS.paragraph));
    }
  }
  return issues;
}

/**
 * Validates one release. On success the value is the input, now known to
 * be a DiscoverRelease. Nothing is coerced or defaulted: a release that
 * needs fixing is refused with every issue listed.
 */
export function validateRelease(input: unknown, ctx: ValidationContext, options: { published?: PublishedFingerprints; resolve?: (r: DiscoverRelease) => unknown } = {}): Validation<DiscoverRelease> {
  const issues: Issue[] = [];
  if (!isObj(input)) return { ok: false, issues: [{ path: "release", code: "shape", message: "Expected a release." }] };
  const r = input;
  issues.push(...exactKeys(r, RELEASE_KEYS, RELEASE_OPTIONAL, "release"));
  if (!SUPPORTED_SCHEMA_VERSIONS.includes(r.schemaVersion as number)) {
    // An unknown version is refused before anything else is read: its shape may mean something else.
    return { ok: false, issues: [{ path: "release.schemaVersion", code: "schema-version", message: `Schema version ${String(r.schemaVersion)} isn't supported (supported: ${SUPPORTED_SCHEMA_VERSIONS.join(", ")}).` }] };
  }
  if (!isDiscoverId(r.id)) issues.push({ path: "release.id", code: "id", message: "Not an id." });
  else if (RESERVED_RELEASE_IDS.includes(r.id)) issues.push({ path: "release.id", code: "id", message: `"${r.id}" is a reserved address in the workspace.` });
  if (!isDiscoverId(r.slug)) issues.push({ path: "release.slug", code: "id", message: "Not a slug." });
  else if (RESERVED_RELEASE_IDS.includes(r.slug)) issues.push({ path: "release.slug", code: "id", message: `"${r.slug}" is a reserved address in the workspace.` });
  if (!isInt(r.revision, 1)) issues.push({ path: "release.revision", code: "status", message: "Expected a revision from 1." });
  if (r.kind !== "major" && r.kind !== "minor") issues.push({ path: "release.kind", code: "shape", message: "Expected major or minor." });
  issues.push(...textIssues(r.title, "release.title", TEXT_LIMITS.title), ...textIssues(r.subtitle, "release.subtitle", TEXT_LIMITS.subtitle), ...textIssues(r.summary, "release.summary", TEXT_LIMITS.summary));
  issues.push(...textIssues(r.name, "release.name", TEXT_LIMITS.featureName, { optional: true }));
  if (r.category !== undefined) {
    if (!RELEASE_CATEGORIES.includes(r.category as ReleaseCategory)) issues.push({ path: "release.category", code: "shape", message: "Unknown category." });
    else if ((r.kind === "major" || r.kind === "minor") && categoryKind(r.category as ReleaseCategory) !== r.kind) {
      issues.push({ path: "release.category", code: "announcement", message: r.kind === "major" ? "Only a major release is a major kind of release." : "A major release has to be the major kind." });
    }
  }
  if (!RELEASE_STATUSES.includes(r.status as never)) issues.push({ path: "release.status", code: "status", message: "Unknown status." });
  const live = r.status === "published" || r.status === "archived";
  if (live && !isIso(r.publishedAt)) issues.push({ path: "release.publishedAt", code: "status", message: "A published release needs its publication time." });
  if (!live && r.publishedAt !== undefined) issues.push({ path: "release.publishedAt", code: "status", message: "Only a published release has a publication time." });
  if (r.previousReleaseId !== undefined && (!isDiscoverId(r.previousReleaseId) || r.previousReleaseId === r.id)) issues.push({ path: "release.previousReleaseId", code: "reference", message: "Not another release's id." });
  issues.push(...sourceIssues(r.source, "release.source"));

  if (!isObj(r.availability)) issues.push({ path: "release.availability", code: "availability", message: "No availability declared." });
  else {
    issues.push(...exactKeys(r.availability, ["students", "demo", "public"], [], "release.availability"));
    for (const k of ["students", "demo", "public"]) if (typeof r.availability[k] !== "boolean") issues.push({ path: `release.availability.${k}`, code: "availability", message: "Expected true or false." });
  }
  if (!isObj(r.announcement)) issues.push({ path: "release.announcement", code: "announcement", message: "Expected the announcement policy." });
  else {
    const a = r.announcement;
    issues.push(...exactKeys(a, ["enabled", "announceRevision"], ["popupCampaignId", "invitation"], "release.announcement"));
    if (a.invitation !== undefined) issues.push(...invitationIssues(a.invitation, "release.announcement.invitation"));
    if (typeof a.enabled !== "boolean") issues.push({ path: "release.announcement.enabled", code: "announcement", message: "Expected true or false." });
    if (!isInt(a.announceRevision, 1) || (isInt(r.revision, 1) && (a.announceRevision as number) > (r.revision as number))) {
      issues.push({ path: "release.announcement.announceRevision", code: "announcement", message: "Expected a revision from 1 up to the release's own." });
    }
    if (a.enabled === true && r.kind === "minor") issues.push({ path: "release.announcement.enabled", code: "announcement", message: "A minor release is never announced by itself." });
    if (a.popupCampaignId !== undefined && !isUuid(a.popupCampaignId)) issues.push({ path: "release.announcement.popupCampaignId", code: "reference", message: "Not a campaign id." });
  }

  // A release presents only what its own pull requests changed: an improvement told in an earlier
  // release can't be told again as new, and a later one can't slip into an earlier release.
  const own = new Set(isObj(r.source) && Array.isArray(r.source.includedPrs) ? r.source.includedPrs.filter((n): n is number => typeof n === "number") : []);
  // What the release describes itself joins the inventory for this release only (definitions.ts).
  if (r.definitions !== undefined) {
    const defined = definitionIssues(r.definitions, ctx, own);
    issues.push(...defined.issues);
    ctx = contextWith({ definitions: defined.usable }, ctx);
  }
  const inventory = new Map(ctx.inventory.map((f) => [f.id, f]));
  const placed = new Set<string>();
  const chapterIds = new Set<string>();
  const fromOwnPrs = (prs: readonly number[]) => own.size === 0 || prs.some((n) => own.has(n));
  if (!Array.isArray(r.chapters) || r.chapters.length === 0 || r.chapters.length > 12) {
    issues.push({ path: "release.chapters", code: "shape", message: "Expected 1 to 12 chapters." });
  } else {
    r.chapters.forEach((raw, i) => {
      const path = `release.chapters[${i}]`;
      if (!isObj(raw)) return issues.push({ path, code: "shape", message: "Expected a chapter." });
      const c = raw;
      issues.push(...exactKeys(c, CHAPTER_KEYS, ["eyebrow", "demonstration", "evidence"], path));
      if (c.evidence !== undefined && typeof c.evidence !== "boolean") issues.push({ path: `${path}.evidence`, code: "shape", message: "Expected true or false." });
      if (!isDiscoverId(c.id)) issues.push({ path: `${path}.id`, code: "id", message: "Not an id." });
      else if (RESERVED_CHAPTER_IDS.includes(c.id)) issues.push({ path: `${path}.id`, code: "id", message: `"${c.id}" is a reserved address in the workspace.` });
      else if (chapterIds.has(c.id)) issues.push({ path: `${path}.id`, code: "duplicate", message: `Chapter "${c.id}" twice.` });
      else chapterIds.add(c.id);
      issues.push(
        ...textIssues(c.eyebrow, `${path}.eyebrow`, TEXT_LIMITS.eyebrow, { optional: true }),
        ...textIssues(c.title, `${path}.title`, TEXT_LIMITS.chapterTitle),
        ...textIssues(c.headline, `${path}.headline`, TEXT_LIMITS.headline),
        ...textIssues(c.introduced, `${path}.introduced`, TEXT_LIMITS.paragraph),
        ...textIssues(c.matters, `${path}.matters`, TEXT_LIMITS.paragraph),
      );
      if (!isObj(c.presentation)) issues.push({ path: `${path}.presentation`, code: "shape", message: "Expected a presentation." });
      else {
        const p = c.presentation;
        issues.push(...exactKeys(p, ["layout", "art", "motion"], [], `${path}.presentation`));
        if (!CHAPTER_LAYOUTS.includes(p.layout as never)) issues.push({ path: `${path}.presentation.layout`, code: "shape", message: "Unknown layout." });
        if (!CHAPTER_ARTS.includes(p.art as never)) issues.push({ path: `${path}.presentation.art`, code: "shape", message: "Unknown art." });
        if (!MOTION_PROFILES.includes(p.motion as never)) issues.push({ path: `${path}.presentation.motion`, code: "shape", message: "Unknown motion profile." });
      }
      const mine: string[] = [];
      if (!Array.isArray(c.features) || c.features.length === 0 || c.features.length > 24) issues.push({ path: `${path}.features`, code: "shape", message: "Expected 1 to 24 features." });
      else {
        c.features.forEach((rf, j) => {
          const fp = `${path}.features[${j}]`;
          if (!isObj(rf)) return issues.push({ path: fp, code: "shape", message: "Expected a feature reference." });
          issues.push(...exactKeys(rf, ["feature", "role"], [], fp));
          if (rf.role !== "lead" && rf.role !== "supporting") issues.push({ path: `${fp}.role`, code: "shape", message: "Expected lead or supporting." });
          const id = rf.feature;
          const entry = typeof id === "string" ? inventory.get(id) : undefined;
          if (!entry) return issues.push({ path: `${fp}.feature`, code: "reference", message: `"${String(id)}" isn't in the inventory.` });
          if (placed.has(entry.id)) issues.push({ path: `${fp}.feature`, code: "duplicate", message: `"${entry.id}" is in more than one place.` });
          if (!fromOwnPrs(entry.sourcePrs)) issues.push({ path: `${fp}.feature`, code: "source", message: `"${entry.id}" comes from pull requests outside this release (#${entry.sourcePrs.join(", #")}).` });
          placed.add(entry.id);
          mine.push(entry.id);
          if (entry.notesOnly || AUDIT_ONLY_CATEGORIES.includes(entry.category) || entry.category === "restricted") {
            issues.push({ path: `${fp}.feature`, code: "placement", message: `"${entry.id}" belongs in All changes or the audit, not a chapter.` });
          }
          if (entry.status === "removed" || entry.availability.kind === "archived" || entry.availability.kind === "unreleased") {
            issues.push({ path: `${fp}.feature`, code: "availability", message: `"${entry.id}" isn't available to anyone, so it can't be presented.` });
          }
        });
        if (!c.features.some((f) => isObj(f) && f.role === "lead")) issues.push({ path: `${path}.features`, code: "placement", message: "A chapter needs a lead feature." });
      }
      if (c.demonstration !== undefined) {
        const d = c.demonstration;
        if (!isObj(d)) issues.push({ path: `${path}.demonstration`, code: "shape", message: "Expected a demonstration reference." });
        else {
          issues.push(...exactKeys(d, ["id", "fallback"], [], `${path}.demonstration`));
          if (d.fallback !== "explain") issues.push({ path: `${path}.demonstration.fallback`, code: "shape", message: "Expected explain." });
          const def = typeof d.id === "string" ? demonstration(d.id) : undefined;
          if (!def) issues.push({ path: `${path}.demonstration.id`, code: "demonstration", message: "Not a registered demonstration." });
          else if (!def.features.some((f) => mine.includes(f)) && !mine.some((f) => inventory.get(f)?.demonstration === def.id)) {
            issues.push({ path: `${path}.demonstration.id`, code: "demonstration", message: "It doesn't show any of this chapter's features." });
          }
        }
      }
      if (!Array.isArray(c.actions) || c.actions.length > 4) issues.push({ path: `${path}.actions`, code: "shape", message: "Expected up to 4 actions." });
      else c.actions.forEach((a, j) => issues.push(...actionIssues(a, `${path}.actions[${j}]`)));
    });
  }

  if (r.gallery !== undefined) {
    if (!Array.isArray(r.gallery) || r.gallery.length === 0 || r.gallery.length > 16) issues.push({ path: "release.gallery", code: "shape", message: "Expected 1 to 16 exhibits." });
    else {
      const chapterFeatures = new Map<string, Set<string>>();
      if (Array.isArray(r.chapters)) for (const c of r.chapters) if (isObj(c) && typeof c.id === "string" && Array.isArray(c.features)) chapterFeatures.set(c.id, new Set(c.features.flatMap((f) => (isObj(f) && typeof f.feature === "string" ? [f.feature] : []))));
      const exhibitIds = new Set<string>();
      r.gallery.forEach((raw, i) => {
        const path = `release.gallery[${i}]`;
        if (!isObj(raw)) return issues.push({ path, code: "shape", message: "Expected an exhibit." });
        const x = raw;
        issues.push(...exactKeys(x, ["id", "feature", "chapter", "label", "headline", "statement", "art", "size"], [], path));
        if (!isDiscoverId(x.id)) issues.push({ path: `${path}.id`, code: "id", message: "Not an id." });
        else if (exhibitIds.has(x.id)) issues.push({ path: `${path}.id`, code: "duplicate", message: `Exhibit "${x.id}" twice.` });
        else exhibitIds.add(x.id);
        const placedHere = typeof x.chapter === "string" ? chapterFeatures.get(x.chapter) : undefined;
        if (!placedHere) issues.push({ path: `${path}.chapter`, code: "reference", message: "Not one of this release's chapters." });
        else if (typeof x.feature !== "string" || !placedHere.has(x.feature)) issues.push({ path: `${path}.feature`, code: "reference", message: "The feature isn't in that chapter." });
        issues.push(...textIssues(x.label, `${path}.label`, TEXT_LIMITS.eyebrow), ...textIssues(x.headline, `${path}.headline`, TEXT_LIMITS.title), ...textIssues(x.statement, `${path}.statement`, TEXT_LIMITS.featureSentence));
        if (!EXHIBIT_ARTS.includes(x.art as never)) issues.push({ path: `${path}.art`, code: "shape", message: "Unknown art." });
        if (!EXHIBIT_SIZES.includes(x.size as never)) issues.push({ path: `${path}.size`, code: "shape", message: "Unknown size." });
      });
    }
  }

  if (!Array.isArray(r.releaseNotes)) issues.push({ path: "release.releaseNotes", code: "shape", message: "Expected a list." });
  else {
    const notes = new Map(ctx.notes.map((n) => [n.id, n]));
    const seen = new Set<string>();
    r.releaseNotes.forEach((id, i) => {
      const n = typeof id === "string" ? notes.get(id) : undefined;
      if (!n) return issues.push({ path: `release.releaseNotes[${i}]`, code: "reference", message: `"${String(id)}" isn't a release note.` });
      if (seen.has(n.id)) issues.push({ path: `release.releaseNotes[${i}]`, code: "duplicate", message: `"${n.id}" twice.` });
      seen.add(n.id);
      if (!n.studentVisible) issues.push({ path: `release.releaseNotes[${i}]`, code: "placement", message: `"${n.id}" is for administrators or developers.` });
      if (!fromOwnPrs(n.sourcePrs)) issues.push({ path: `release.releaseNotes[${i}]`, code: "source", message: `"${n.id}" comes from pull requests outside this release (#${n.sourcePrs.join(", #")}).` });
      issues.push(...textIssues(n.title, `releaseNotes.${n.id}.title`, TEXT_LIMITS.featureName), ...textIssues(n.detail, `releaseNotes.${n.id}.detail`, TEXT_LIMITS.featureDetail));
    });
  }

  issues.push(...studioIssues(r, ctx, placed));

  if (issues.length) return { ok: false, issues };
  const release = r as unknown as DiscoverRelease;

  // A published revision is frozen: the fingerprint of what students read must match the one recorded at publication.
  const recorded = (options.published ?? ctx.published)[release.id] ?? {};
  const fp = fingerprint(options.resolve ? options.resolve(release) : release);
  const revisions = Object.keys(recorded).map(Number);
  for (const v of revisions) if (!FINGERPRINT_PATTERN.test(String(recorded[v]))) issues.push({ path: `published.${release.id}.${v}`, code: "fingerprint", message: "Malformed fingerprint." });
  if (release.status === "published" || release.status === "archived") {
    if (!(release.revision in recorded)) issues.push({ path: "release.revision", code: "fingerprint", message: `Revision ${release.revision} has no recorded publication.` });
    else if (recorded[release.revision] !== fp) issues.push({ path: "release.revision", code: "fingerprint", message: `Published revision ${release.revision} changed. Publish the change as revision ${Math.max(release.revision, ...revisions) + 1}.` });
  } else if (revisions.some((v) => v >= release.revision)) {
    issues.push({ path: "release.revision", code: "fingerprint", message: `A draft must come after revision ${Math.max(...revisions)}, which is published.` });
  }
  return issues.length ? { ok: false, issues } : { ok: true, value: release };
}
