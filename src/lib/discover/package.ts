import { DEFAULT_CONTEXT } from "./catalog";
import { demonstration, DEMONSTRATIONS } from "./demonstrations";
import { definedIds } from "./definitions";
import { DESTINATIONS, isDestinationId } from "./destinations";
import {
  JSON_LIMITS,
  MAX_PACKAGE_BYTES,
  PACKAGE_FORMAT,
  PACKAGE_FORMAT_VERSION,
  SUPPORTED_PACKAGE_VERSIONS,
  isEnvelope,
  type PackageFix,
  type PackageIssue,
  type PackageNotice,
  type PackageReport,
  type PackageSummary,
} from "./package-format";
import { ledgerRecord } from "./pr-ledger";
import {
  CHAPTER_ARTS,
  CHAPTER_LAYOUTS,
  DEFAULT_INVITATION,
  DISCOVER_SURFACES,
  EXHIBIT_ARTS,
  EXHIBIT_SIZES,
  INVITATION_LIMITS,
  MOTION_PROFILES,
  PACKAGE_VISUALS,
  type AnnouncementInvitation,
  type DiscoverRelease,
} from "./schema";
import { MAX_SNAPSHOT_BYTES, snapshotBytes, snapshotRelease } from "./snapshot";
import { availabilityReview, sequenceIssues, type OtherRelease } from "./studio-check";
import { STEP_MAX, TEXT_LIMITS, WALKTHROUGH_IDS, validateRelease, type Issue, type ValidationContext } from "./validate";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER ONE — reading a release package (the server)
   A package is untrusted: whoever prepared it (a person, an outside AI
   assistant) may be wrong, and the file may be hostile. This is the
   trust boundary, in four steps, before anything is stored:

     1. the JSON itself: size, depth, number of parts, no keys that
        could reach an object's prototype;
     2. the envelope: a known format and version, or a bare manifest;
     3. safe replacements, each shown to the owner: a presentation this
        version doesn't draw becomes the nearest one it does, and a
        sample it doesn't have is left out (the chapter then explains
        itself in words). Replacements only change a value or drop an
        optional field, never an item of a list, so every place the
        owner is shown still points at the same part of their file;
     4. the validator (validate.ts) and Release Studio's own checks:
        everything a manifest must be, plus what the package describes
        itself, plus the range against releases already published.

   What can't be checked here is whether the words are true: no GitHub
   history is read and no code is inspected. The report says so, and
   publishing asks the owner to confirm it.
   ════════════════════════════════════════════════════════════════ */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/* ── 1. the JSON ─────────────────────────────────────────────── */

/** Structural problems of untrusted JSON, before anything reads it. Iterative, so a deep file can't exhaust the stack. */
export function jsonProblems(value: unknown): string[] {
  const problems: string[] = [];
  let nodes = 0;
  const stack: { v: unknown; depth: number; path: string }[] = [{ v: value, depth: 0, path: "package" }];
  while (stack.length) {
    const { v, depth, path } = stack.pop()!;
    if (++nodes > JSON_LIMITS.nodes) {
      problems.push(`It has more than ${JSON_LIMITS.nodes.toLocaleString("en-IN")} parts.`);
      break;
    }
    if (depth > JSON_LIMITS.depth) {
      problems.push(`${path} is nested more than ${JSON_LIMITS.depth} levels deep.`);
      continue;
    }
    if (typeof v === "string") {
      if (v.length > JSON_LIMITS.stringLength) problems.push(`${path} is longer than ${JSON_LIMITS.stringLength.toLocaleString("en-IN")} characters.`);
    } else if (typeof v === "number") {
      if (!Number.isFinite(v)) problems.push(`${path} isn't a number JSON can hold.`);
    } else if (Array.isArray(v)) {
      if (v.length > JSON_LIMITS.arrayItems) problems.push(`${path} has more than ${JSON_LIMITS.arrayItems} items.`);
      else v.forEach((x, i) => stack.push({ v: x, depth: depth + 1, path: `${path}[${i}]` }));
    } else if (v !== null && typeof v === "object") {
      if (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) {
        problems.push(`${path} isn't plain data.`);
        continue;
      }
      const keys = Object.keys(v);
      if (keys.length > JSON_LIMITS.keysPerObject) problems.push(`${path} has more than ${JSON_LIMITS.keysPerObject} keys.`);
      for (const k of keys) {
        if (FORBIDDEN_KEYS.has(k)) {
          problems.push(`${path} has a key named "${k}", which a release never uses.`);
          continue;
        }
        stack.push({ v: (v as Obj)[k], depth: depth + 1, path: `${path}.${k}` });
      }
    } else if (v !== null && typeof v !== "boolean") {
      problems.push(`${path} isn't JSON.`);
    }
    if (problems.length >= 12) break;
  }
  return problems;
}

/** A deep copy made of fresh plain objects, after jsonProblems found none. */
const copyOf = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/* ── 2 and 3. the envelope, and safe replacements ────────────── */

const ENVELOPE_KEYS = ["format", "formatVersion", "release", "prepared", "backup"];

export type ReadPackage =
  | { ok: true; kind: "package" | "manifest"; formatVersion: number | null; release: Obj; prepared: PackageSummary["prepared"]; notices: PackageNotice[] }
  | { ok: false; issues: PackageIssue[] };

const blocking = (path: string, code: PackageIssue["code"], message: string, technical = message): PackageIssue => ({ path, code, severity: "blocking", message, technical });

function plainOrNull(v: unknown, max: number): string | null {
  return typeof v === "string" && v.trim() && v.length <= max && !/[<>`]|https?:\/\/|javascript:|data:/i.test(v) ? v.trim() : null;
}

/**
 * The release inside a package (or a bare manifest), as a draft ready to
 * check: lifecycle fields reset (a file never publishes anything) and the
 * presentation this version can't draw replaced, each change listed.
 */
export function readPackage(raw: unknown, ctx: Pick<ValidationContext, "inventory"> = DEFAULT_CONTEXT): ReadPackage {
  if (!isObj(raw)) return { ok: false, issues: [blocking("package", "format", "This file isn't a Discover package: it should be a JSON object, as the preparation kit describes.")] };
  const problems = jsonProblems(raw);
  if (problems.length) return { ok: false, issues: problems.slice(0, 6).map((p) => blocking("package", "json", `This file can't be read safely: ${p}`, p)) };

  let kind: "package" | "manifest";
  let formatVersion: number | null = null;
  let release: unknown;
  let prepared: PackageSummary["prepared"] = null;
  const notices: PackageNotice[] = [];
  if (isEnvelope(raw)) {
    if (raw.format !== PACKAGE_FORMAT) return { ok: false, issues: [blocking("package.format", "format", `This file says it's "${String(raw.format).slice(0, 60)}", not a Discover package ("${PACKAGE_FORMAT}").`)] };
    const extra = Object.keys(raw).filter((k) => !ENVELOPE_KEYS.includes(k));
    if (extra.length) return { ok: false, issues: [blocking("package", "unknown-key", `This package has parts a Discover package doesn't have (${extra.slice(0, 5).join(", ")}). Prepare it again with the current kit.`)] };
    const v = (raw as Obj).formatVersion;
    if (typeof v !== "number" || !SUPPORTED_PACKAGE_VERSIONS.includes(v)) {
      return { ok: false, issues: [blocking("package.formatVersion", "format", `This package is format version ${String(v)}; this version of DoOrDie reads version ${SUPPORTED_PACKAGE_VERSIONS.join(", ")}. Prepare it again with the current kit.`)] };
    }
    formatVersion = v;
    kind = "package";
    release = (raw as Obj).release;
    const p = (raw as Obj).prepared;
    if (p !== undefined) {
      if (!isObj(p) || Object.keys(p).some((k) => !["by", "at", "notes"].includes(k))) return { ok: false, issues: [blocking("package.prepared", "shape", "The package's \"prepared\" part should say only who prepared it, when, and any notes.")] };
      prepared = { by: plainOrNull(p.by, 80), at: typeof p.at === "string" && Number.isFinite(Date.parse(p.at)) ? p.at.slice(0, 40) : null, notes: plainOrNull(p.notes, 500) };
    }
    if ((raw as Obj).backup !== undefined) notices.push({ path: "package.backup", message: "This is a Release Studio backup. Its publication state and announcement aren't imported: it starts as a new draft, and nothing is published or announced." });
  } else {
    kind = "manifest";
    release = raw;
  }
  if (!isObj(release)) return { ok: false, issues: [blocking("release", "shape", "The package has no release in it.")] };
  const r = copyOf(release);
  if (JSON.stringify(r).length > MAX_PACKAGE_BYTES) {
    return { ok: false, issues: [blocking("release", "size", `The release is larger than ${Math.round(MAX_PACKAGE_BYTES / 1000)} KB. A release has at most 12 chapters; split it into two releases.`)] };
  }

  // A file never publishes anything: whatever it says, it's a new draft at revision 1.
  if (r.status !== "draft") {
    notices.push({ path: "release.status", message: "The package said it was published. It starts here as a draft; publishing happens in Release Studio, by you.", from: String(r.status), to: "draft" });
    r.status = "draft";
  }
  if (r.revision !== 1) {
    if (r.revision !== undefined) notices.push({ path: "release.revision", message: "A new release starts at revision 1.", from: String(r.revision), to: "1" });
    r.revision = 1;
  }
  if (r.publishedAt !== undefined) delete r.publishedAt;
  if (isObj(r.announcement) && r.announcement.popupCampaignId !== undefined) {
    notices.push({ path: "release.announcement.popupCampaignId", message: "The package named an announcement campaign. Announcements are created here when you publish, so it was left out." });
    delete r.announcement.popupCampaignId;
  }

  // Presentation this version can't draw: the nearest it can, each change shown.
  const replace = (o: Obj, key: string, allowed: readonly string[], fallback: string, path: string, what: string) => {
    if (o[key] === undefined || allowed.includes(String(o[key]))) return;
    notices.push({ path: `${path}.${key}`, message: `${what} "${String(o[key]).slice(0, 40)}" isn't one this version draws, so it uses "${fallback}".`, from: String(o[key]).slice(0, 40), to: fallback });
    o[key] = fallback;
  };
  const chapters = Array.isArray(r.chapters) ? r.chapters : [];
  const defined = isObj(r.definitions) && Array.isArray(r.definitions.features) ? (r.definitions.features as unknown[]) : [];
  defined.forEach((f, i) => {
    if (!isObj(f)) return;
    const path = `release.definitions.features[${i}]`;
    if (f.visual === "before-after") {
      notices.push({ path: `${path}.visual`, message: `"${plainOrNull(f.name, 80) ?? f.id}": before-and-after pictures need the repository's own screenshots, so it's shown as a spotlight.`, from: "before-after", to: "spotlight" });
      f.visual = "spotlight";
    } else replace(f, "visual", PACKAGE_VISUALS, "spotlight", path, "The visual");
    if (f.demonstration !== undefined && !(typeof f.demonstration === "string" && demonstration(f.demonstration))) {
      notices.push({ path: `${path}.demonstration`, message: `"${plainOrNull(f.name, 80) ?? f.id}" names a sample this version doesn't have ("${String(f.demonstration).slice(0, 40)}"). It's left out; the chapter explains it in words instead.`, from: String(f.demonstration).slice(0, 40) });
      delete f.demonstration;
    }
  });
  chapters.forEach((c, i) => {
    if (!isObj(c)) return;
    const path = `release.chapters[${i}]`;
    if (isObj(c.presentation)) {
      replace(c.presentation, "layout", CHAPTER_LAYOUTS, "editorial", `${path}.presentation`, "The layout");
      replace(c.presentation, "art", CHAPTER_ARTS, "horizon", `${path}.presentation`, "The art");
      replace(c.presentation, "motion", MOTION_PROFILES, "calm", `${path}.presentation`, "The motion");
    }
    if (c.demonstration !== undefined) {
      const id = isObj(c.demonstration) ? c.demonstration.id : undefined;
      if (!(typeof id === "string" && demonstration(id))) {
        notices.push({ path: `${path}.demonstration`, message: `"${plainOrNull(c.title, 48) ?? `Chapter ${i + 1}`}" names a sample this version doesn't have ("${String(id).slice(0, 40)}"). It's left out; the chapter explains itself in words instead.`, from: String(id).slice(0, 40) });
        delete c.demonstration;
      }
    }
    // A layout made for a sample, with no sample left to show: the editorial layout.
    if (isObj(c.presentation) && c.presentation.layout === "split-demo") {
      const ids = Array.isArray(c.features) ? c.features.flatMap((x) => (isObj(x) && typeof x.feature === "string" ? [x.feature] : [])) : [];
      const sample =
        c.demonstration !== undefined ||
        ids.some((id) => ctx.inventory.find((f) => f.id === id)?.demonstration || defined.some((d) => isObj(d) && d.id === id && typeof d.demonstration === "string"));
      if (!sample) {
        notices.push({ path: `${path}.presentation.layout`, message: `"${plainOrNull(c.title, 48) ?? `Chapter ${i + 1}`}" was laid out around a sample it doesn't have, so it uses the editorial layout.`, from: "split-demo", to: "editorial" });
        c.presentation.layout = "editorial";
      }
    }
  });
  if (Array.isArray(r.gallery)) {
    r.gallery.forEach((x, i) => {
      if (!isObj(x)) return;
      replace(x, "art", EXHIBIT_ARTS, "guidance", `release.gallery[${i}]`, "The exhibit art");
      replace(x, "size", EXHIBIT_SIZES, "standard", `release.gallery[${i}]`, "The exhibit size");
    });
  }
  return { ok: true, kind, formatVersion, release: r, prepared, notices };
}

/* ── 4. the checks, in the owner's words ─────────────────────── */

const FIELD_WORDS: Record<string, string> = {
  title: "the title",
  subtitle: "the subtitle",
  summary: "the summary",
  name: "the name",
  eyebrow: "the small line above the title",
  headline: "the headline",
  introduced: "\u201cwhat's new\u201d",
  matters: "\u201cwhy it matters\u201d",
  detail: "the details",
  problem: "the difficulty it removes",
  benefit: "what gets easier",
  project: "the project name",
  label: "the button's words",
  statement: "the sentence",
  message: "the message",
  action: "the button's words",
  evidence: "the evidence note",
  destination: "where it leads",
  walkthrough: "the walkthrough",
  surface: "what it opens",
  sourcePrs: "the pull requests",
  sourceFiles: "the source files",
  commits: "the commits",
  reason: "the reason",
};

/** Reads a validator path ("release.chapters[2].actions[0].label") into the parts it names. */
function partsOf(path: string): (string | number)[] {
  const out: (string | number)[] = [];
  for (const m of path.matchAll(/([^.[\]]+)|\[(\d+)\]/g)) out.push(m[2] !== undefined ? Number(m[2]) : m[1]);
  return out;
}

function at(root: unknown, parts: readonly (string | number)[]): unknown {
  let v: unknown = root;
  for (const p of parts) {
    if (v === null || typeof v !== "object") return undefined;
    v = (v as Record<string | number, unknown>)[p];
  }
  return v;
}

const quoted = (v: unknown, fallback: string) => (typeof v === "string" && v.trim() ? `\u201c${v.trim().slice(0, 60)}\u201d` : fallback);

/** Where a path is, in words: "The “Open the Roadmap” button in “Plans that Adapt”". */
export function placeOf(path: string, release: unknown): { where: string; field: string | null } {
  const parts = partsOf(path);
  const r = parts[0] === "release" ? release : undefined;
  const rest = parts[0] === "release" ? parts.slice(1) : parts.slice(0);
  const field = typeof rest[rest.length - 1] === "string" ? (rest[rest.length - 1] as string) : null;
  if (parts[0] === "releaseNotes") return { where: `The release note \u201c${String(parts[1])}\u201d`, field: typeof parts[2] === "string" ? parts[2] : null };
  if (rest[0] === "chapters" && typeof rest[1] === "number") {
    const chapter = at(r, ["chapters", rest[1]]) as Obj | undefined;
    const name = quoted(chapter?.title, `chapter ${rest[1] + 1}`);
    if (rest[2] === "actions" && typeof rest[3] === "number") {
      const action = at(r, ["chapters", rest[1], "actions", rest[3]]) as Obj | undefined;
      return { where: `The ${quoted(action?.label, `button ${rest[3] + 1}`)} button in ${name}`, field };
    }
    if (rest[2] === "features" && typeof rest[3] === "number") {
      const ref = at(r, ["chapters", rest[1], "features", rest[3]]) as Obj | undefined;
      return { where: `In ${name}, the improvement ${quoted(ref?.feature, `${rest[3] + 1}`)}`, field: field === "feature" ? null : field };
    }
    if (rest[2] === "presentation") return { where: `The look of ${name}`, field };
    if (rest[2] === "demonstration") return { where: `The sample in ${name}`, field: null };
    return { where: `Chapter ${name}`, field: rest.length > 2 ? field : null };
  }
  if (rest[0] === "definitions" && rest[1] === "features" && typeof rest[2] === "number") {
    const f = at(r, ["definitions", "features", rest[2]]) as Obj | undefined;
    return { where: `The improvement ${quoted(f?.name, quoted(f?.id, `${rest[2] + 1}`))}`, field: rest.length > 3 ? field : null };
  }
  if (rest[0] === "definitions" && rest[1] === "notes" && typeof rest[2] === "number") {
    const n = at(r, ["definitions", "notes", rest[2]]) as Obj | undefined;
    return { where: `The release note ${quoted(n?.title, quoted(n?.id, `${rest[2] + 1}`))}`, field: rest.length > 3 ? field : null };
  }
  if (rest[0] === "gallery" && typeof rest[1] === "number") {
    const x = at(r, ["gallery", rest[1]]) as Obj | undefined;
    return { where: `The gallery exhibit ${quoted(x?.headline, `${rest[1] + 1}`)}`, field: rest.length > 2 ? field : null };
  }
  if (rest[0] === "announcement") return { where: "The announcement", field: rest[1] === "invitation" ? field : null };
  if (rest[0] === "source") return { where: "The release's pull-request range", field: null };
  if (rest[0] === "copy" && typeof rest[1] === "string") return { where: `The release's own words for \u201c${rest[1]}\u201d`, field };
  if (rest[0] === "completion") return { where: "The closing page", field };
  if (rest[0] === "availability") return { where: "Who sees the release", field: null };
  if (rest[0] === "releaseNotes") return { where: "The list of release notes", field: null };
  return { where: "The release", field: rest.length === 1 ? field : null };
}

const DESTINATION_OPTIONS = () => Object.entries(DESTINATIONS).map(([value, d]) => ({ value, label: `${d.describes} (${d.href})` }));
const WALKTHROUGH_OPTIONS = () => WALKTHROUGH_IDS.map((value) => ({ value, label: value.replace(/-/g, " ") }));
const SURFACE_OPTIONS = () => DISCOVER_SURFACES.map((value) => ({ value, label: value }));

/** One validator issue, in words the owner can act on, with a fix where one can be made without editing the file. */
export function describeIssue(issue: Issue, release: unknown, severity: PackageIssue["severity"] = "blocking"): PackageIssue {
  const { where, field } = placeOf(issue.path, release);
  const fieldWords = field ? FIELD_WORDS[field] ?? field : null;
  const subject = fieldWords ? `${where}: ${fieldWords}` : where;
  const parts = partsOf(issue.path);
  const value = at({ release }, parts);
  const technical = `${issue.path}: ${issue.message}`;
  let message = `${subject}. ${issue.message}`;
  let fix: PackageFix | undefined;
  const actionPath = (() => {
    const i = parts.indexOf("actions");
    return i > 0 && typeof parts[i + 1] === "number" ? issue.path.slice(0, issue.path.indexOf("]", issue.path.indexOf("actions[")) + 1) : null;
  })();
  if (issue.code === "destination") {
    const it = actionPath ? "remove the button" : "leave it without a destination";
    message = `${where} leads to a place this version of DoOrDie doesn't recognise (\u201c${String(value).slice(0, 40)}\u201d). Choose a supported destination, or ${it}.`;
    fix = { kind: "choose", options: DESTINATION_OPTIONS(), removePath: actionPath ?? issue.path, removeLabel: actionPath ? "Remove the button" : "No destination" };
  } else if (issue.code === "demonstration" && actionPath) {
    message = `${where} starts a sample this version doesn't have (\u201c${String(value).slice(0, 40)}\u201d). Remove the button; the chapter explains itself in words.`;
    fix = { kind: "remove", removePath: actionPath, removeLabel: "Remove the button" };
  } else if (issue.code === "reference" && field === "walkthrough") {
    message = `${where} plays a walkthrough this version doesn't have (\u201c${String(value).slice(0, 40)}\u201d). Choose one it has, or ${actionPath ? "remove the button" : "leave it out"}.`;
    fix = { kind: "choose", options: WALKTHROUGH_OPTIONS(), removePath: actionPath ?? issue.path, removeLabel: actionPath ? "Remove the button" : "No walkthrough" };
  } else if (issue.code === "reference" && field === "surface") {
    message = `${where} opens something this version doesn't have (\u201c${String(value).slice(0, 40)}\u201d). Choose what it opens, or remove the button.`;
    fix = { kind: "choose", options: SURFACE_OPTIONS(), removePath: actionPath ?? issue.path, removeLabel: "Remove the button" };
  } else if ((issue.code === "text" || issue.code === "claim") && typeof value === "string") {
    const max = /Longer than (\d+)/.exec(issue.message)?.[1];
    const limit = max ? Number(max) : textLimitOf(field);
    if (issue.code === "claim") message = `${subject} makes a promise the app can't keep (${issue.message.replace(/\.$/, "").toLowerCase()}). Say what it does instead.`;
    else if (max) message = `${subject} is ${value.length} characters; the most is ${max}. Shorten it.`;
    else if (/Markup/.test(issue.message)) message = `${subject} has markup, a link or code in it. Use plain words.`;
    else message = `${subject}: ${issue.message.charAt(0).toLowerCase()}${issue.message.slice(1)}`;
    fix = { kind: "text", max: limit, value };
  } else if (issue.code === "reference" && /isn't in the inventory/.test(issue.message)) {
    message = `${where} names an improvement that neither this package nor this version of DoOrDie describes (${issue.message.split(" isn't")[0]}). Add it to the package's definitions, or prepare the package again.`;
  } else if (issue.code === "duplicate" && /already one of this version's improvements/.test(issue.message)) {
    message = `${where} uses an id this version of DoOrDie already has for another improvement. Prepare the package again with a new id for it.`;
  } else if (issue.path === "release.previousReleaseId") {
    message = `The release follows \u201c${String(value).slice(0, 48)}\u201d, which isn't a published release in this Release Studio${issue.code === "source" ? " that ends before it starts" : ""}. Publish that one first, or don't link this release to an earlier one.`;
    fix = { kind: "remove", removePath: "release.previousReleaseId", removeLabel: "Don't link it to an earlier release" };
  } else if (issue.code === "source") {
    message = `${subject}. ${issue.message}`;
  }
  return { path: issue.path, code: issue.code, severity, message, technical, ...(fix ? { fix } : {}) };
}

function textLimitOf(field: string | null): number {
  switch (field) {
    case "title":
      return TEXT_LIMITS.title;
    case "subtitle":
      return TEXT_LIMITS.subtitle;
    case "summary":
      return TEXT_LIMITS.summary;
    case "eyebrow":
      return TEXT_LIMITS.eyebrow;
    case "headline":
      return TEXT_LIMITS.headline;
    case "introduced":
    case "matters":
      return TEXT_LIMITS.paragraph;
    case "label":
      return TEXT_LIMITS.label;
    case "name":
      return TEXT_LIMITS.featureName;
    case "detail":
      return TEXT_LIMITS.featureDetail;
    case "message":
      return INVITATION_LIMITS.message;
    case "action":
      return INVITATION_LIMITS.action;
    default:
      return field && /^\d+$/.test(field) ? STEP_MAX : TEXT_LIMITS.featureSentence;
  }
}

/** The announcement a release proposes: its own words, else the What's new template's, with the release's title above. */
export function invitationOf(release: Pick<DiscoverRelease, "title" | "announcement">): AnnouncementInvitation {
  const own = release.announcement?.invitation;
  return {
    eyebrow: own?.eyebrow ?? release.title.toUpperCase().slice(0, 40),
    headline: own?.headline ?? DEFAULT_INVITATION.headline,
    message: own?.message ?? DEFAULT_INVITATION.message,
    action: own?.action ?? DEFAULT_INVITATION.action,
    appearance: own?.appearance ?? DEFAULT_INVITATION.appearance,
    audience: own?.audience ?? DEFAULT_INVITATION.audience,
    timing: own?.timing ?? DEFAULT_INVITATION.timing,
  };
}

export interface CheckedPackage {
  report: PackageReport;
  /** The draft to store, once nothing blocks it. */
  release: DiscoverRelease | null;
}

/**
 * Reads and checks a package against this version of DoOrDie and the
 * releases Release Studio already has. Writes nothing.
 */
export function checkPackage(raw: unknown, input: { others: readonly (OtherRelease & { slug?: string })[]; self?: string; keep?: { id: string; slug: string } }, ctx: ValidationContext = DEFAULT_CONTEXT): CheckedPackage {
  const read = readPackage(raw, ctx);
  if (!read.ok) return { report: { ok: false, summary: null, issues: read.issues, warnings: [], notices: [] }, release: null };
  const r = read.release;
  const issues: PackageIssue[] = [];
  const warnings: PackageIssue[] = [];

  const v = validateRelease(r, ctx, { published: {} });
  if (!v.ok) {
    for (const i of v.issues) issues.push(describeIssue(i, r));
    return { report: { ok: false, summary: summaryOf(r, read, null), issues, warnings, notices: read.notices }, release: null };
  }
  const release = v.value;

  // Pull requests this version's audit knows were never merged can't be released.
  for (const n of release.source.includedPrs) {
    const rec = ledgerRecord(n);
    if (rec && (rec.disposition === "excluded-open" || rec.disposition === "excluded-unmerged")) {
      issues.push(describeIssue({ path: "release.source.includedPrs", code: "source", message: `#${n} wasn't merged when this version was audited (${rec.disposition === "excluded-open" ? "still open" : "closed without merging"}), so it can't be released.` }, r));
    }
  }
  // Where it sits among the releases Release Studio has: ids, addresses, and ranges already published.
  for (const i of sequenceIssues(release, input.others, input.self)) issues.push(describeIssue(i, r));
  for (const o of input.others) {
    // A new release can't take an id Release Studio already has (replacing a release's package names it as `self`).
    if (!input.self && o.key === release.id) issues.push(describeIssue({ path: "release.id", code: "duplicate", message: `Release Studio already has a release "${o.key}". Open it to replace its package, or give this one another id.` }, r));
    if (o.key === (input.self ?? release.id)) continue;
    if (o.slug && o.slug === release.slug && o.key !== release.id) issues.push(describeIssue({ path: "release.slug", code: "duplicate", message: `Another release already has the address "${release.slug}".` }, r));
  }
  if (input.keep && (release.id !== input.keep.id || release.slug !== input.keep.slug)) {
    issues.push(describeIssue({ path: "release.id", code: "reference", message: `This package is for "${release.id}", not for "${input.keep.id}". A published release keeps its id and address: replace it with a package for the same release.` }, r));
  }
  const review = availabilityReview(release, ctx);
  for (const c of review.conflicts) (c.severity === "blocking" ? issues : warnings).push(describeIssue({ path: c.path, code: "availability", message: c.message }, r, c.severity));

  let bytes = 0;
  try {
    const snapshot = snapshotRelease(release, ctx);
    bytes = snapshotBytes(snapshot);
    if (bytes > MAX_SNAPSHOT_BYTES) issues.push(blocking("release", "size", `What students would read is over ${Math.round(MAX_SNAPSHOT_BYTES / 1000)} KB. Split it into two releases.`));
  } catch (e) {
    issues.push(blocking("release", "reference", `It couldn't be assembled: ${(e as Error).message}`));
  }

  // What's worth a look, but doesn't stop anything.
  const defined = definedIds(release);
  const placed = new Set(release.chapters.flatMap((c) => c.features.map((f) => f.feature)));
  for (const [i, f] of (release.definitions?.features ?? []).entries()) {
    if (!placed.has(f.id) && !f.notesOnly) warnings.push({ path: `release.definitions.features[${i}]`, code: "placement", severity: "warning", message: `\u201c${f.name}\u201d is described but has no chapter, so students won't see it. Customize further to give it one, or leave it out.`, technical: `${f.id}: defined, not placed, not notesOnly.` });
    if (f.demonstration) {
      const d = DEMONSTRATIONS.find((x) => x.id === f.demonstration);
      if (d) warnings.push({ path: `release.definitions.features[${i}].demonstration`, code: "demonstration", severity: "warning", message: `\u201c${f.name}\u201d uses the \u201c${d.title}\u201d sample, which was built for an earlier change. In the preview, check that the sample matches how it works now.`, technical: `${f.id} uses ${d.id} (${d.features.join(", ")}).` });
    }
  }
  for (const [i, n] of (release.definitions?.notes ?? []).entries()) {
    if (!release.releaseNotes.includes(n.id)) warnings.push({ path: `release.definitions.notes[${i}]`, code: "placement", severity: "warning", message: `The release note \u201c${n.title}\u201d is described but not listed, so students won't see it.`, technical: `${n.id}: defined, not in releaseNotes.` });
  }
  const names = new Map<string, string>();
  for (const f of release.definitions?.features ?? []) {
    const k = f.name.toLowerCase();
    if (names.has(k)) warnings.push({ path: "release.definitions.features", code: "duplicate", severity: "warning", message: `Two improvements are both called \u201c${f.name}\u201d. Check they aren't the same change told twice.`, technical: `${names.get(k)} and ${f.id}` });
    names.set(k, f.id);
  }
  if (defined.features.size + defined.notes.size > 0 && !release.definitions?.features.some((f) => f.evidence)) {
    warnings.push({ path: "release.definitions", code: "source", severity: "warning", message: "The package doesn't say what was checked in the merged code for any improvement. Before publishing, make sure each one is merged and live.", technical: "No definition has an evidence note." });
  }
  return {
    report: { ok: issues.length === 0, summary: summaryOf(r, read, release, bytes), issues, warnings, notices: read.notices },
    release: issues.length === 0 ? release : null,
  };
}

function summaryOf(raw: Obj, read: Extract<ReadPackage, { ok: true }>, release: DiscoverRelease | null, bytes = 0): PackageSummary | null {
  const r = (release ?? raw) as Partial<DiscoverRelease> & Obj;
  const source = isObj(r.source) ? (r.source as Partial<DiscoverRelease["source"]>) : {};
  if (typeof r.id !== "string" || typeof r.title !== "string") return null;
  const chapters = Array.isArray(r.chapters) ? (r.chapters as unknown[]).filter(isObj) : [];
  const defs: Obj = isObj(r.definitions) ? r.definitions : {};
  const defFeatures = Array.isArray(defs.features) ? (defs.features as unknown[]).filter(isObj) : [];
  const defNotes = Array.isArray(defs.notes) ? (defs.notes as unknown[]).filter(isObj) : [];
  const definedFeature = (id: unknown) => defFeatures.find((f) => f.id === id);
  const featureIds = chapters.flatMap((c) => (Array.isArray(c.features) ? (c.features as unknown[]).flatMap((x) => (isObj(x) && typeof x.feature === "string" ? [x.feature] : [])) : []));
  const prs = Array.isArray(source.includedPrs) ? source.includedPrs.filter((n): n is number => typeof n === "number") : [];
  const files = new Set<string>();
  let commits = 0;
  for (const f of [...defFeatures, ...defNotes]) {
    if (Array.isArray(f.sourceFiles)) for (const x of f.sourceFiles) if (typeof x === "string") files.add(x);
    if (Array.isArray(f.commits)) commits += f.commits.length;
  }
  const kind = r.kind === "major" ? "major" : "minor";
  const announcement: Obj = isObj(r.announcement) ? r.announcement : {};
  const announced = kind === "major" && announcement.enabled === true;
  const invitation = invitationOf({ title: r.title, announcement: { enabled: announced, announceRevision: 1, ...(isObj(announcement.invitation) ? { invitation: announcement.invitation as unknown as AnnouncementInvitation } : {}) } });
  return {
    kind: read.kind,
    formatVersion: read.formatVersion,
    prepared: read.prepared,
    release: {
      id: r.id,
      slug: typeof r.slug === "string" ? r.slug : r.id,
      title: r.title,
      subtitle: typeof r.subtitle === "string" ? r.subtitle : "",
      summary: typeof r.summary === "string" ? r.summary : "",
      kind,
      category: typeof r.category === "string" ? (r.category as PackageSummary["release"]["category"]) : null,
      firstPr: typeof source.firstPr === "number" ? source.firstPr : 0,
      lastPr: typeof source.lastPr === "number" ? source.lastPr : 0,
      includedPrs: prs,
      excludedPrs: Array.isArray(source.excludedPrs) ? source.excludedPrs.filter((n): n is number => typeof n === "number") : [],
      targetCommit: typeof source.targetCommit === "string" ? source.targetCommit : "",
    },
    chapters: chapters.map((c, i) => {
      const ids = Array.isArray(c.features) ? (c.features as unknown[]).flatMap((x) => (isObj(x) && typeof x.feature === "string" ? [x.feature] : [])) : [];
      const sample = c.demonstration !== undefined || ids.some((id) => DEFAULT_CONTEXT.inventory.find((f) => f.id === id)?.demonstration || definedFeature(id)?.demonstration);
      return {
        id: typeof c.id === "string" ? c.id : `chapter-${i + 1}`,
        title: typeof c.title === "string" ? c.title : `Chapter ${i + 1}`,
        features: ids.length,
        sample: Boolean(sample),
        steps: ids.some((id) => Array.isArray(definedFeature(id)?.steps) || DEFAULT_CONTEXT.inventory.find((f) => f.id === id)?.steps?.length),
      };
    }),
    improvements: {
      total: new Set(featureIds).size,
      described: featureIds.filter((id) => definedFeature(id)).length,
      fromCode: featureIds.filter((id) => !definedFeature(id)).length,
      publicSafe: featureIds.filter((id) => (definedFeature(id)?.publicSafe ?? DEFAULT_CONTEXT.inventory.find((f) => f.id === id)?.publicSafe) === true).length,
    },
    notes: { total: Array.isArray(r.releaseNotes) ? r.releaseNotes.length : 0, described: defNotes.length },
    presentation: { adjusted: read.notices.filter((n) => /presentation|visual|gallery|demonstration/.test(n.path)).length },
    announcement: {
      prepared: isObj(announcement.invitation),
      announced,
      reason: kind === "minor" ? "A minor release isn't announced by itself." : announced ? null : "Announcements are turned off for this release.",
      invitation,
    },
    sources: {
      prs,
      files: files.size,
      commits,
      audited: prs.filter((n) => ledgerRecord(n) !== undefined),
      supplied: prs.filter((n) => ledgerRecord(n) === undefined),
    },
    publicPage: isObj(r.availability) && r.availability.public === true,
    bytes,
  };
}

/* ── the other way: a release as a package ───────────────────── */

export interface PackageBackup {
  exportedAt: string;
  publication: { status: string; currentRevision: number | null; publishedAt: string | null; revisedAt: string | null; archivedAt: string | null };
  announcement: { campaignId: string; name: string; status: string; state: string } | null;
  /** What students read now: the frozen revision, words and all. Kept for the record; never imported. */
  revision: { revision: number; kind: string; fingerprint: string; createdAt: string; snapshot: unknown } | null;
}

/**
 * A release as a complete package: the editable release with every
 * improvement and note it describes itself, the announcement it proposes,
 * and (for a backup) where it stands and what students read now. Imported
 * again, it is a new draft: nothing is published or announced by it.
 */
export function packageOf(working: DiscoverRelease, options: { by: string; at: string; backup?: PackageBackup }): Obj {
  const release = copyOf(working) as DiscoverRelease & Obj;
  release.status = "draft";
  release.revision = 1;
  delete release.publishedAt;
  release.announcement = { ...release.announcement, announceRevision: 1 };
  delete (release.announcement as Partial<DiscoverRelease["announcement"]>).popupCampaignId;
  return {
    format: PACKAGE_FORMAT,
    formatVersion: PACKAGE_FORMAT_VERSION,
    release,
    prepared: { by: options.by, at: options.at },
    ...(options.backup ? { backup: options.backup } : {}),
  };
}

/** A destination id's words, for the report. */
export const destinationWords = (id: string): string | null => (isDestinationId(id) ? DESTINATIONS[id].describes : null);
