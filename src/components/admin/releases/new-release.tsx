"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, FileJson, Package, PencilRuler, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/misc";
import { Field, Textarea } from "@/components/ui/form";
import { useAdminActor } from "@/components/admin/admin-context";
import { ErrorPanel, LoadingRows } from "@/components/admin/ui";
import { adminApi, useAdmin } from "@/lib/platform/client";
import type { CatalogSeed, ReleaseDetail, StudioReleaseList } from "@/lib/discover/studio-api";
import { cn } from "@/lib/utils";
import { prRange } from "./common";
import { PackageUpload } from "./package-upload";

/* Create a release (Discover ONE). Every time, two choices, and an
   explicit one: Express Studio (a prepared package: upload, preview,
   publish) or Creative Studio (the six-stage editor). Express is marked
   as the usual way for ordinary updates; neither is forced, and a release
   started in one can be finished in the other. Nothing is created until a
   package passes its checks, or a catalog release or manifest does. */

const MAX_BYTES = 250_000;

function BackLink({ href = "/admin/releases", children = "Release Studio" }: { href?: string; children?: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-paper/70 hover:text-paper">
      <ArrowLeft className="h-4 w-4" aria-hidden /> {children}
    </Link>
  );
}

function Workflow({ steps }: { steps: readonly string[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.72rem] font-semibold text-paper/70" aria-label="How it goes">
      {steps.map((s, i) => (
        <li key={s} className="inline-flex items-center gap-1.5">
          <span className="rounded-full border border-line px-2.5 py-0.5">{s}</span>
          {i < steps.length - 1 && <ArrowRight className="h-3 w-3 text-paper/35" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

function ModeCard({
  mode,
  icon: Icon,
  name,
  headline,
  description,
  steps,
  benefits,
  cta,
  recommended,
}: {
  mode: "express" | "creative";
  icon: React.ElementType;
  name: string;
  headline: string;
  description: string;
  steps: readonly string[];
  benefits: readonly string[];
  cta: string;
  recommended?: string;
}) {
  return (
    <Link
      href={`/admin/releases/new?mode=${mode}`}
      className={cn(
        "group relative flex min-w-0 flex-col rounded-[1.75rem] border bg-card p-6 shadow-soft transition sm:p-7",
        "hover:-translate-y-0.5 hover:border-accent/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        recommended ? "border-accent/30" : "border-line",
      )}
      data-testid={`mode-${mode}`}
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-paper/55">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/[0.12] text-accent">
            <Icon className="h-[1.1rem] w-[1.1rem]" aria-hidden />
          </span>
          {name}
        </span>
        {recommended && <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-[0.68rem] font-semibold text-accent">{recommended}</span>}
      </span>
      <span className="mt-5 block font-display text-[1.65rem] font-semibold leading-[1.15] tracking-snugg text-paper sm:text-[1.9rem]">{headline}</span>
      <span className="mt-2 block text-sm leading-relaxed text-paper/65">{description}</span>
      <span className="mt-4 block">
        <Workflow steps={steps} />
      </span>
      <ul className="mt-5 space-y-1.5 text-[0.82rem] text-paper/75">
        {benefits.map((b) => (
          <li key={b} className="flex items-start gap-2">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-positive" aria-hidden /> {b}
          </li>
        ))}
      </ul>
      <span className="mt-auto pt-6">
        <span className={cn("inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold transition", recommended ? "bg-accent text-accent-fg shadow-accent group-hover:brightness-[1.06]" : "border border-line text-paper group-hover:border-paper/30")}>
          {cta} <ArrowRight className="h-4 w-4" aria-hidden />
        </span>
      </span>
    </Link>
  );
}

function ChooseMode() {
  return (
    <div className="space-y-7" data-testid="release-modes">
      <BackLink />
      <header className="max-w-2xl">
        <p className="eyebrow">Create a release</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-snugg text-paper sm:text-4xl">How would you like to create it?</h1>
        <p className="mt-2 text-sm leading-relaxed text-paper/65">Both ways build the same release, with the same checks and the same publication. You can move from one to the other at any time, and nothing is lost.</p>
      </header>
      <div className="grid gap-5 lg:grid-cols-2">
        <ModeCard
          mode="express"
          icon={Sparkles}
          name="Express Studio"
          headline="Your update, ready to publish."
          description="Upload a prepared Discover package, preview the complete experience and introduce it to your students."
          steps={["Upload", "Preview", "Publish"]}
          benefits={["No manual chapter construction", "No technical configuration", "New improvements described by the package itself", "A ready-made presentation", "The announcement, managed in the same place"]}
          cta="Start with a package"
          recommended="Recommended for ordinary updates"
        />
        <ModeCard
          mode="creative"
          icon={PencilRuler}
          name="Creative Studio"
          headline="Create something entirely your own."
          description="Design and customize every part of your release using the complete Release Studio editor."
          steps={["Design", "Customize", "Review", "Publish"]}
          benefits={["The complete six-stage editor", "Every chapter, word and arrangement", "Detailed feature management", "Advanced availability controls", "The full publication lifecycle"]}
          cta="Open Creative Studio"
        />
      </div>
      <p className="flex items-start gap-2 text-sm text-paper/65">
        <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
        <span>
          No package yet?{" "}
          <Link href="/admin/releases/prepare" className="font-semibold text-accent hover:underline">
            Prepare one with AI
          </Link>
          , then come back to Express Studio.
        </span>
      </p>
    </div>
  );
}

function ExpressStart() {
  return (
    <div className="space-y-6" data-testid="express-start">
      <BackLink href="/admin/releases/new">Choose another way</BackLink>
      <header className="max-w-2xl">
        <p className="eyebrow">Express Studio · 01 Upload</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-snugg text-paper sm:text-4xl">Bring your next release to life.</h1>
        <p className="mt-2 text-sm leading-relaxed text-paper/65">Upload your Discover package. We&apos;ll prepare the experience for your review.</p>
      </header>
      <PackageUpload target={{ kind: "new" }} />
    </div>
  );
}

/** Creative Studio's start: a release from this version's catalog, or a manifest prepared beforehand. */
function CreativeStart({ seeds }: { seeds: CatalogSeed[] }) {
  const router = useRouter();
  const [from, setFrom] = useState<"catalog" | "import">(seeds.length ? "catalog" : "import");
  const [seed, setSeed] = useState<string>(seeds[0]?.id ?? "");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFrom(seeds.length ? "catalog" : "import");
    setSeed(seeds[0]?.id ?? "");
  }, [seeds]);

  async function readFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BYTES) return setError("That file is larger than 250 KB: a release manifest is a few dozen kilobytes.");
    setText(await file.text());
    setError(null);
  }

  async function create() {
    setError(null);
    let body: unknown;
    if (from === "catalog") {
      if (!seed) return setError("Choose a release from the catalog.");
      body = { source: "catalog", id: seed };
    } else {
      let manifest: unknown;
      try {
        manifest = JSON.parse(text);
      } catch {
        return setError("That isn't JSON. Paste the manifest exactly as the release tools wrote it.");
      }
      body = { source: "import", manifest };
    }
    setBusy(true);
    try {
      const made = await adminApi.post<ReleaseDetail>("releases", body);
      router.push(`/admin/releases/${made.id}?view=creative`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "It couldn't be created.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6" data-testid="creative-start">
      <BackLink href="/admin/releases/new">Choose another way</BackLink>
      <header className="max-w-2xl">
        <p className="eyebrow">Creative Studio</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-snugg text-paper sm:text-4xl">Create something entirely your own.</h1>
        <p className="mt-2 text-sm leading-relaxed text-paper/65">Start from a release in this version&apos;s catalog, or a manifest prepared beforehand. It starts as a draft: nothing reaches students until it&apos;s reviewed and published.</p>
      </header>
      <Card className="max-w-2xl space-y-4 p-5 sm:p-6" data-testid="release-create">
        <Segmented
          label="Start from"
          options={[
            { value: "catalog", label: "This version's catalog" },
            { value: "import", label: "Import a manifest" },
          ]}
          value={from}
          onChange={setFrom}
        />
        {from === "catalog" ? (
          seeds.length ? (
            <ul className="space-y-2" role="radiogroup" aria-label="Releases in this version's catalog">
              {seeds.map((s) => (
                <li key={s.id}>
                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line px-3.5 py-3 has-[:checked]:border-accent/50 has-[:checked]:bg-accent/[0.05]">
                    <input type="radio" name="seed" value={s.id} checked={seed === s.id} onChange={() => setSeed(s.id)} className="mt-1 accent-[rgb(var(--accent))]" />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-sm font-semibold text-paper">
                        <Package className="h-4 w-4 text-accent" aria-hidden /> {s.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-paper/60">{s.subtitle}</span>
                      <span className="mt-1 block text-[0.72rem] text-paper/50">
                        Pull requests {prRange(s.firstPr, s.lastPr)} · {s.chapters} chapters
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-paper/60">Every release in this version&apos;s catalog is already in Release Studio.</p>
          )
        ) : (
          <div className="space-y-3">
            <Field label="Manifest (JSON)" hint="A release manifest, or a Discover package. It's checked in full before anything is kept.">
              <Textarea value={text} onChange={(e) => setText(e.target.value.slice(0, MAX_BYTES))} rows={8} className="font-mono text-xs" placeholder='{"id": "…", "schemaVersion": 1, …}' data-testid="release-import-text" />
            </Field>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-accent">
              <FileJson className="h-4 w-4" aria-hidden /> Or choose a .json file
              <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void readFile(e.target.files?.[0])} />
            </label>
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.06] px-3 py-2 text-xs leading-relaxed text-danger" data-testid="release-create-error">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <Button onClick={() => void create()} busy={busy} data-testid="release-create-confirm">
            {busy ? "Checking…" : "Create the draft"}
          </Button>
        </div>
      </Card>
    </div>
  );
}

export function NewReleasePage() {
  const { can } = useAdminActor();
  const search = useSearchParams();
  const mode = search.get("mode");
  const list = useAdmin<StudioReleaseList>(mode === "creative" ? "releases" : null, { live: false });
  if (!can("releases.manage")) {
    return (
      <div className="space-y-4">
        <BackLink />
        <p className="rounded-2xl border border-line px-4 py-6 text-sm text-paper/70">Creating a release needs the releases.manage permission.</p>
      </div>
    );
  }
  if (mode === "express") return <ExpressStart />;
  if (mode === "creative") {
    if (list.error && !list.data) return <ErrorPanel error={list.error} onRetry={list.reload} />;
    if (!list.data) return <LoadingRows rows={3} />;
    return <CreativeStart seeds={list.data.seeds} />;
  }
  return <ChooseMode />;
}
