"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileJson, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/misc";
import { Field, Textarea } from "@/components/ui/form";
import { adminApi } from "@/lib/platform/client";
import type { CatalogSeed, ReleaseDetail } from "@/lib/discover/studio-api";
import { prRange } from "./common";

/* "Create a release": from this version's catalog (a release prepared in
   code, The Next Chapter among them), or from a manifest someone prepared
   with the release tools (npm run discover:intel, then a manifest). Either
   way the server checks it in full first, and it starts as a draft. */

const MAX_BYTES = 250_000;

export function CreateReleaseDialog({ open, onClose, seeds }: { open: boolean; onClose: () => void; seeds: CatalogSeed[] }) {
  const router = useRouter();
  const [from, setFrom] = useState<"catalog" | "import">(seeds.length ? "catalog" : "import");
  const [seed, setSeed] = useState<string>(seeds[0]?.id ?? "");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setBusy(false);
    setFrom(seeds.length ? "catalog" : "import");
    setSeed(seeds[0]?.id ?? "");
  }, [open, seeds]);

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
      onClose();
      router.push(`/admin/releases/${made.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "It couldn't be created.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Create a release"
      description="A release starts as a draft. Nothing reaches students until it's reviewed and published."
      className="sm:max-w-lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void create()} busy={busy} data-testid="release-create-confirm">
            {busy ? "Checking…" : "Create the draft"}
          </Button>
        </>
      }
    >
      <div className="space-y-4" data-testid="release-create">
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
            <Field label="Manifest (JSON)" hint="Prepared with npm run discover:intel and the release notes, as docs/discover/OWNER_PUBLICATION_GUIDE.md describes. It's checked in full before anything is kept.">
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
      </div>
    </Modal>
  );
}
