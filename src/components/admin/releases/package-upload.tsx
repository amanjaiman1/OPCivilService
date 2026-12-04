"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, CircleDashed, FileJson, Info, ShieldCheck, Sparkles, UploadCloud, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/misc";
import { Input, Select, Textarea } from "@/components/ui/form";
import { LoadingState } from "@/components/ui/loaders";
import { adminApi } from "@/lib/platform/client";
import { MAX_PACKAGE_BYTES, MAX_PACKAGE_FILE_BYTES, PACKAGE_EXTENSION, type PackageIssue, type PackageReport } from "@/lib/discover/package-format";
import type { ReleaseDetail } from "@/lib/discover/studio-api";
import { cn } from "@/lib/utils";
import { prRange } from "./common";
import { LinkButton } from "./one-ui";

/* Express Studio's upload: a Discover package (or an existing manifest),
   dropped or chosen, read here only as far as JSON, then checked in full
   by the server, which stores nothing. The report says what was found in
   plain words, what was adjusted for this version, and what needs a
   decision; most decisions can be made right here (choose a supported
   destination, shorten a sentence, remove a button), and each one is
   checked again by the server. Only a package with nothing blocking
   becomes a draft, and the server checks it once more then. */

type Obj = Record<string, unknown>;

/** The parts of a validator path: "release.chapters[2].actions[0]" → ["chapters", 2, "actions", 0] (inside the release). */
function partsOf(path: string): (string | number)[] {
  const out: (string | number)[] = [];
  for (const m of path.matchAll(/([^.[\]]+)|\[(\d+)\]/g)) out.push(m[2] !== undefined ? Number(m[2]) : m[1]);
  return out[0] === "release" ? out.slice(1) : out;
}

/** The release inside what was uploaded: the envelope's, or the bare manifest itself. */
const releaseOf = (pkg: Obj): Obj => (pkg && typeof pkg === "object" && "format" in pkg && pkg.release && typeof pkg.release === "object" ? (pkg.release as Obj) : pkg);

/** A copy of the upload with one value set, or one part removed (an item of a list, or a key). */
function applyFix(pkg: Obj, path: string, change: { set: unknown } | { remove: true }): Obj {
  const next = JSON.parse(JSON.stringify(pkg)) as Obj;
  const parts = partsOf(path);
  if (!parts.length) return next;
  let parent: unknown = releaseOf(next);
  for (const p of parts.slice(0, -1)) {
    if (!parent || typeof parent !== "object") return next;
    parent = (parent as Record<string | number, unknown>)[p];
  }
  const last = parts[parts.length - 1];
  if (!parent || typeof parent !== "object") return next;
  if ("remove" in change) {
    if (Array.isArray(parent) && typeof last === "number") parent.splice(last, 1);
    else delete (parent as Record<string, unknown>)[String(last)];
  } else {
    (parent as Record<string | number, unknown>)[last] = change.set;
  }
  return next;
}

function Row({ state, title, children, testId }: { state: "ok" | "warn" | "bad" | "info"; title: string; children: React.ReactNode; testId?: string }) {
  const Icon = state === "ok" ? CheckCircle2 : state === "bad" ? CircleAlert : state === "warn" ? CircleAlert : Info;
  const tone = state === "ok" ? "text-positive" : state === "bad" ? "text-danger" : state === "warn" ? "text-warning" : "text-accent";
  return (
    <li className="flex items-start gap-3 py-2.5" data-testid={testId} data-state={state}>
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", tone)} aria-hidden />
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-paper">{title}</span>
        <span className="block text-xs leading-relaxed text-paper/65">{children}</span>
      </span>
    </li>
  );
}

function FixControl({ issue, onFix, busy }: { issue: PackageIssue; onFix: (path: string, change: { set: unknown } | { remove: true }) => void; busy: boolean }) {
  const fix = issue.fix!;
  const [value, setValue] = useState(fix.kind === "text" ? fix.value : fix.kind === "choose" ? fix.options[0]?.value ?? "" : "");
  if (fix.kind === "remove") {
    return (
      <Button size="sm" variant="ghost" onClick={() => onFix(fix.removePath, { remove: true })} disabled={busy}>
        {fix.removeLabel}
      </Button>
    );
  }
  if (fix.kind === "choose") {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <Select aria-label="Choose a supported value" value={value} onChange={(e) => setValue(e.target.value)} className="h-9 max-w-full text-xs sm:max-w-xs">
          {fix.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
        <Button size="sm" onClick={() => onFix(issue.path, { set: value })} disabled={busy || !value}>
          Use this
        </Button>
        {fix.removePath && (
          <Button size="sm" variant="ghost" onClick={() => onFix(fix.removePath!, { remove: true })} disabled={busy}>
            {fix.removeLabel ?? "Remove"}
          </Button>
        )}
      </span>
    );
  }
  const long = fix.max > 120;
  return (
    <span className="flex w-full flex-col gap-2">
      {long ? (
        <Textarea aria-label="New words" value={value} onChange={(e) => setValue(e.target.value)} rows={3} className="text-sm" />
      ) : (
        <Input aria-label="New words" value={value} onChange={(e) => setValue(e.target.value)} className="text-sm" />
      )}
      <span className="flex items-center gap-2">
        <span className={cn("tabular text-[0.7rem]", value.length > fix.max ? "text-danger" : "text-paper/45")}>
          {value.length}/{fix.max}
        </span>
        <Button size="sm" onClick={() => onFix(issue.path, { set: value.replace(/\s+/g, " ").trim() })} disabled={busy || !value.trim() || value.length > fix.max}>
          Use these words
        </Button>
      </span>
    </span>
  );
}

function IssueItem({ issue, onFix, busy }: { issue: PackageIssue; onFix: (path: string, change: { set: unknown } | { remove: true }) => void; busy: boolean }) {
  return (
    <li className={cn("space-y-2 rounded-2xl border px-4 py-3", issue.severity === "blocking" ? "border-danger/30 bg-danger/[0.04]" : "border-warning/30 bg-warning/[0.05]")} data-testid={issue.severity === "blocking" ? "package-issue" : "package-warning"}>
      <p className="text-sm leading-relaxed text-paper/85">{issue.message}</p>
      {issue.fix && <FixControl key={`${issue.path}-${issue.technical}`} issue={issue} onFix={onFix} busy={busy} />}
    </li>
  );
}

/** What the server found, in the owner's words. */
export function PackageReportView({ report, fileName, onFix, busy }: { report: PackageReport; fileName: string | null; onFix: (path: string, change: { set: unknown } | { remove: true }) => void; busy: boolean }) {
  const s = report.summary;
  const blocking = report.issues.length;
  return (
    <div className="space-y-5" data-testid="package-report" data-ok={report.ok ? "true" : "false"}>
      {s && (
        <div className="min-w-0">
          <p className="eyebrow flex flex-wrap items-center gap-2">
            <FileJson className="h-3.5 w-3.5" aria-hidden /> {fileName ?? "Your package"}
          </p>
          <h2 className="mt-1 break-words text-2xl font-semibold tracking-snugg text-paper" data-testid="package-title">
            {s.release.title}
          </h2>
          <p className="mt-1 break-words text-sm text-paper/65">{s.release.subtitle}</p>
        </div>
      )}
      <ul className="divide-y divide-line rounded-2xl border border-line bg-card px-4 shadow-soft" data-testid="package-summary">
        <Row state={s ? "ok" : "bad"} title="Release identified" testId="package-row-identity">
          {s ? `${s.release.title}, pull requests ${prRange(s.release.firstPr, s.release.lastPr)} (${s.release.includedPrs.length} included${s.release.excludedPrs.length ? `, ${s.release.excludedPrs.length} left out` : ""}).` : "The file doesn't describe a release this version can read."}
        </Row>
        {s && (
          <>
            <Row state={s.chapters.length ? "ok" : "bad"} title={`${s.chapters.length} chapter${s.chapters.length === 1 ? "" : "s"} prepared`} testId="package-row-chapters">
              {s.chapters.map((c) => c.title).join(" · ")}
            </Row>
            <Row state={s.improvements.total ? "ok" : "bad"} title={`${s.improvements.total} improvement${s.improvements.total === 1 ? "" : "s"} included`} testId="package-row-improvements">
              {s.improvements.described} described by this package{s.improvements.fromCode ? `, ${s.improvements.fromCode} from this version of DoOrDie` : ""}; {s.notes.total} release note{s.notes.total === 1 ? "" : "s"}; {s.improvements.publicSafe} may appear on the public website.
            </Row>
            <Row state={report.notices.length ? "warn" : "ok"} title="Presentation compatibility" testId="package-row-presentation">
              {report.notices.length ? `${report.notices.length} part${report.notices.length === 1 ? " was" : "s were"} adjusted to what this version draws: see below.` : `Every layout, sample and destination is one this version supports. ${s.chapters.filter((c) => c.sample).length} chapter${s.chapters.filter((c) => c.sample).length === 1 ? " has" : "s have"} a sample to try; the others explain themselves step by step.`}
            </Row>
            <Row state={s.announcement.announced ? "ok" : "info"} title={s.announcement.announced ? "Announcement prepared" : "No announcement"} testId="package-row-announcement">
              {s.announcement.announced ? `\u201c${s.announcement.invitation.headline}\u201d, with the button \u201c${s.announcement.invitation.action}\u201d. You decide whether to send it when you publish.` : s.announcement.reason}
            </Row>
          </>
        )}
        <Row state={blocking ? "bad" : report.warnings.length ? "warn" : "ok"} title={blocking ? `${blocking} issue${blocking === 1 ? "" : "s"} requiring review` : report.warnings.length ? `${report.warnings.length} thing${report.warnings.length === 1 ? "" : "s"} worth a look` : "Nothing requires review"} testId="package-row-issues">
          {blocking ? "Fix these below before the preview can be prepared." : report.warnings.length ? "None of them stops the preview." : "It's ready for the preview."}
        </Row>
      </ul>

      {s && (
        <Card className="space-y-2 p-4" data-testid="package-trust">
          <p className="flex items-center gap-2 text-sm font-semibold text-paper">
            <ShieldCheck className="h-4 w-4 text-accent" aria-hidden /> What has been checked
          </p>
          <ul className="space-y-1.5 text-xs leading-relaxed">
            <li className="flex items-start gap-2 text-paper/75">
              <CheckCircle2 className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", blocking ? "text-paper/40" : "text-positive")} aria-hidden /> Package structure {blocking ? "read" : "validated"}: format, sizes and every part&apos;s shape.
            </li>
            <li className="flex items-start gap-2 text-paper/75">
              <CheckCircle2 className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", blocking ? "text-paper/40" : "text-positive")} aria-hidden /> Compatibility {blocking ? "checked, with issues" : "validated"}: destinations, samples, walkthroughs and presets this version supports, and no overlap with published releases.
            </li>
            <li className="flex items-start gap-2 text-paper/75">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden /> Source references supplied: {s.sources.prs.length} pull request{s.sources.prs.length === 1 ? "" : "s"}, {s.sources.files} file{s.sources.files === 1 ? "" : "s"}, {s.sources.commits} commit{s.sources.commits === 1 ? "" : "s"}.{" "}
              {s.sources.supplied.length ? `Not checked against GitHub: DoOrDie doesn't read its own history.` : "This version's own audit covers them."}
            </li>
            <li className="flex items-start gap-2 text-paper/75">
              <CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden /> Implementation facts: awaiting your confirmation. Before publishing, check that every improvement is merged and live.
            </li>
          </ul>
        </Card>
      )}

      {report.issues.length > 0 && (
        <section aria-labelledby="package-issues-title" className="space-y-2">
          <h3 id="package-issues-title" className="text-sm font-semibold text-paper">
            To fix before the preview
          </h3>
          <ul className="space-y-2">
            {report.issues.map((i, n) => (
              <IssueItem key={`${i.path}-${n}-${i.technical}`} issue={i} onFix={onFix} busy={busy} />
            ))}
          </ul>
        </section>
      )}
      {report.warnings.length > 0 && (
        <section aria-labelledby="package-warnings-title" className="space-y-2">
          <h3 id="package-warnings-title" className="text-sm font-semibold text-paper">
            Worth a look
          </h3>
          <ul className="space-y-2">
            {report.warnings.map((i, n) => (
              <IssueItem key={`${i.path}-${n}`} issue={i} onFix={onFix} busy={busy} />
            ))}
          </ul>
        </section>
      )}
      {report.notices.length > 0 && (
        <section aria-labelledby="package-notices-title" className="space-y-2" data-testid="package-notices">
          <h3 id="package-notices-title" className="text-sm font-semibold text-paper">
            Adjusted for this version
          </h3>
          <ul className="space-y-1.5">
            {report.notices.map((n, i) => (
              <li key={`${n.path}-${i}`} className="rounded-xl border border-line bg-paper/[0.02] px-3 py-2 text-xs leading-relaxed text-paper/75">
                {n.message}
                {n.from && n.to && (
                  <span className="mt-0.5 block font-mono text-[0.68rem] text-paper/50">
                    {n.from} → {n.to}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <Disclosure summary="Technical details">
        <dl className="grid gap-x-4 gap-y-2 text-xs text-paper/70 sm:grid-cols-2">
          {s && (
            <>
              <div>
                <dt className="font-semibold text-paper/45">Format</dt>
                <dd>{s.kind === "package" ? `Discover package, version ${s.formatVersion}` : "A release manifest (no package envelope)"}</dd>
              </div>
              <div>
                <dt className="font-semibold text-paper/45">Release id and address</dt>
                <dd className="break-all font-mono">
                  {s.release.id} · /discover/{s.release.slug}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-paper/45">Target commit</dt>
                <dd className="break-all font-mono">{s.release.targetCommit || "none"}</dd>
              </div>
              <div>
                <dt className="font-semibold text-paper/45">What students would read</dt>
                <dd>{s.bytes ? `${(s.bytes / 1000).toFixed(1)} KB` : "not assembled yet"}</dd>
              </div>
              {s.prepared && (
                <div className="sm:col-span-2">
                  <dt className="font-semibold text-paper/45">Prepared</dt>
                  <dd className="break-words">
                    {[s.prepared.by, s.prepared.at, s.prepared.notes].filter(Boolean).join(" · ") || "No details"}
                  </dd>
                </div>
              )}
            </>
          )}
          {[...report.issues, ...report.warnings].length > 0 && (
            <div className="sm:col-span-2">
              <dt className="font-semibold text-paper/45">As the validator says it</dt>
              <dd>
                <ul className="mt-1 space-y-1 break-words font-mono text-[0.68rem]">
                  {[...report.issues, ...report.warnings].map((i, n) => (
                    <li key={`${i.technical}-${n}`}>{i.technical}</li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
        </dl>
      </Disclosure>
    </div>
  );
}

export type UploadTarget = { kind: "new" } | { kind: "replace"; id: string; version: number; onReplaced: (d: ReleaseDetail) => void; onCancel: () => void };

/** The upload, end to end: choose, check, fix, then create the draft (or replace the working copy). */
export function PackageUpload({ target }: { target: UploadTarget }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [pkg, setPkg] = useState<Obj | null>(null);
  const [report, setReport] = useState<PackageReport | null>(null);
  const [checking, setChecking] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checkPath = target.kind === "new" ? "releases/package/check" : `releases/${target.id}/package/check`;

  const check = useCallback(
    async (value: Obj) => {
      setChecking(true);
      setError(null);
      try {
        setReport(await adminApi.post<PackageReport>(checkPath, { package: value }));
      } catch (e) {
        setReport(null);
        setError(e instanceof Error ? e.message : "The package couldn't be checked.");
      } finally {
        setChecking(false);
      }
    },
    [checkPath],
  );

  async function read(file: File | undefined) {
    if (!file) return;
    setError(null);
    setReport(null);
    setFileName(file.name);
    if (file.size > MAX_PACKAGE_FILE_BYTES) return setError(`That file is ${(file.size / 1_000_000).toFixed(1)} MB. A Discover package is at most ${Math.round(MAX_PACKAGE_BYTES / 1000)} KB.`);
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      return setError(`That file isn't JSON. A Discover package is a ${PACKAGE_EXTENSION} file, exactly as the assistant or Release Studio wrote it.`);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return setError("That file doesn't hold a release. Choose the package the assistant gave you.");
    const value = { ...(parsed as Obj) };
    // A backup carries its frozen revision beside the package: it isn't imported, so only the fact
    // that it's a backup is sent (the server says what that means), not the revision itself.
    if ("backup" in value) value.backup = {};
    if (JSON.stringify(value).length > MAX_PACKAGE_BYTES + 2_000) return setError(`The release in that file is larger than ${Math.round(MAX_PACKAGE_BYTES / 1000)} KB. Split it into two releases.`);
    setPkg(value);
    await check(value);
  }

  const fix = useCallback(
    (path: string, change: { set: unknown } | { remove: true }) => {
      if (!pkg) return;
      const next = applyFix(pkg, path, change);
      setPkg(next);
      void check(next);
    },
    [pkg, check],
  );

  async function proceed() {
    if (!pkg || !report?.ok) return;
    setCreating(true);
    setError(null);
    try {
      if (target.kind === "new") {
        const made = await adminApi.post<ReleaseDetail>("releases", { source: "package", package: pkg });
        router.push(`/admin/releases/${made.id}?view=express&step=preview`);
      } else {
        const saved = await adminApi.post<ReleaseDetail>(`releases/${target.id}/package`, { package: pkg, expectedVersion: target.version });
        target.onReplaced(saved);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "It couldn't be prepared.");
      setCreating(false);
    }
  }

  // A new file replaces whatever was being looked at.
  useEffect(() => {
    if (!pkg) setReport(null);
  }, [pkg]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    void read(e.dataTransfer.files?.[0]);
  };

  // Once a package is being looked at, the drop area steps back to a single row so the report leads.
  const compact = pkg !== null;

  return (
    <div className="space-y-6" data-testid="package-upload">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn(
          "relative overflow-hidden rounded-[1.6rem] border-2 border-dashed transition",
          compact ? "flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5" : "px-5 py-9 text-center sm:px-10 sm:py-12",
          over ? "border-accent bg-accent/[0.06]" : "border-line bg-paper/[0.02]",
        )}
        data-testid="package-dropzone"
        data-compact={compact ? "true" : "false"}
      >
        <span className={cn("grid place-items-center rounded-2xl bg-accent/[0.12] text-accent", compact ? "h-10 w-10 shrink-0" : "mx-auto h-14 w-14")}>
          <UploadCloud className={compact ? "h-5 w-5" : "h-6 w-6"} aria-hidden />
        </span>
        <div className={cn(compact && "min-w-0 grow basis-56")}>
          <p className={cn("font-semibold text-paper", compact ? "text-sm" : "mt-4 text-base")}>{compact ? "Choose another package" : "Drop your Discover package here"}</p>
          <p className={cn("text-xs leading-relaxed text-paper/60", compact ? "mt-0.5" : "mx-auto mt-1 max-w-md")}>
            {compact ? (
              <>Drop a different file here, or choose one. Nothing is kept until you prepare the preview.</>
            ) : (
              <>
                A <span className="font-mono">{PACKAGE_EXTENSION}</span> file of up to {Math.round(MAX_PACKAGE_BYTES / 1000)} KB, or a release manifest. It&apos;s checked first; nothing is kept until you prepare the preview.
              </>
            )}
          </p>
        </div>
        <div className={cn("flex flex-wrap gap-2", !compact && "mt-5 justify-center")}>
          <Button onClick={() => input.current?.click()} disabled={checking || creating} data-testid="package-choose">
            <FileJson className="h-4 w-4" aria-hidden /> Choose a file
          </Button>
          {target.kind === "new" && (
            <LinkButton href="/admin/releases/prepare" variant="ghost">
              <Wand2 className="h-4 w-4" aria-hidden /> Prepare one with AI
            </LinkButton>
          )}
          {target.kind === "replace" && (
            <Button variant="ghost" onClick={target.onCancel} disabled={creating}>
              Keep the current package
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          tabIndex={-1}
          aria-label="Discover package file"
          onChange={(e) => {
            void read(e.target.files?.[0]);
            e.target.value = "";
          }}
          data-testid="package-file"
        />
      </div>

      {checking && !report && <LoadingState scope="section" label="Checking your package" className="min-h-40" />}
      {error && (
        <p role="alert" className="rounded-2xl border border-danger/30 bg-danger/[0.06] px-4 py-3 text-sm leading-relaxed text-danger" data-testid="package-error">
          {error}
        </p>
      )}
      {report && (
        <>
          <PackageReportView report={report} fileName={fileName} onFix={fix} busy={checking || creating} />
          <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card/95 px-4 py-3 shadow-soft backdrop-blur-sm">
            <p className="min-w-0 text-xs text-paper/65" aria-live="polite">
              {checking ? "Checking again…" : report.ok ? (target.kind === "new" ? "Ready. The preview is assembled from the real Discover pages." : "Ready to replace the working copy.") : "Fix what's listed above, then prepare the preview."}
            </p>
            <Button onClick={() => void proceed()} disabled={!report.ok || checking} busy={creating} data-testid="package-proceed">
              <Sparkles className="h-4 w-4" aria-hidden /> {target.kind === "new" ? "Prepare the preview" : "Replace the package"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
