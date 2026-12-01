import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the isolation boundary
   The demonstration must be unable to create, change or delete any real
   record, sync, upload, or send a notification. These tests guard the
   boundary by source: the files that run a demonstration (the sandbox,
   the replica, the pointer, the ecosystem, and the pure definition
   layer) must import none of the store's mutations, the sync engine,
   Supabase, push, attachments, the platform client or capture, and must
   make no network call of their own. A test that merely looked
   different on screen would not prove this; reading the imports does.
   ════════════════════════════════════════════════════════════════ */

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

/** Modules a demonstration must never reach: anything that persists or sends. */
const FORBIDDEN = [
  "@/lib/store",
  "../store",
  "@/lib/supabase",
  "@/lib/sync",
  "@/lib/push",
  "@/lib/file-storage",
  "@/lib/platform",
  "@/lib/crash-report",
  "@/components/capture",
  "@/components/account",
  "supabase",
];

/** The files that actually run a demonstration, over the sandbox alone. */
const SANDBOX_FILES = [
  "src/components/walkthrough/player/sandbox.tsx",
  "src/components/walkthrough/player/replica.tsx",
  "src/components/walkthrough/player/ecosystem.tsx",
  "src/components/walkthrough/player/pointer.tsx",
  "src/components/walkthrough/player/player.tsx",
];

/** The pure content layer: fixtures, outcomes, definitions, schema, types, playback timing. */
const LIB_FILES = [
  "src/lib/walkthroughs/fixtures.ts",
  "src/lib/walkthroughs/outcomes.ts",
  "src/lib/walkthroughs/definitions.ts",
  "src/lib/walkthroughs/schema.ts",
  "src/lib/walkthroughs/types.ts",
  "src/lib/walkthroughs/registry.ts",
  "src/lib/walkthroughs/progress.ts",
  "src/lib/walkthroughs/playback.ts",
];

function imports(source: string): string[] {
  const out: string[] = [];
  const re = /\bimport\b[^;]*?\bfrom\s*["']([^"']+)["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) out.push(m[1]);
  // Also dynamic imports.
  const dyn = /\bimport\(\s*["']([^"']+)["']\s*\)/g;
  while ((m = dyn.exec(source))) out.push(m[1]);
  return out;
}

test("the sandbox demonstration files import nothing that persists or sends", () => {
  for (const file of SANDBOX_FILES) {
    const src = read(file);
    for (const spec of imports(src)) {
      for (const bad of FORBIDDEN) {
        assert.ok(!(spec === bad || spec.startsWith(`${bad}/`)), `${file} imports forbidden module ${spec}`);
      }
    }
  }
});

test("the walkthrough content layer is pure: no store, sync, network or persistence", () => {
  for (const file of LIB_FILES) {
    const src = read(file);
    for (const spec of imports(src)) {
      for (const bad of FORBIDDEN) {
        assert.ok(!(spec === bad || spec.startsWith(`${bad}/`)), `${file} imports forbidden module ${spec}`);
      }
    }
  }
});

test("the demonstration files make no network call of their own", () => {
  for (const file of SANDBOX_FILES) {
    const src = read(file);
    assert.doesNotMatch(src, /\bfetch\s*\(/, `${file} calls fetch`);
    assert.doesNotMatch(src, /XMLHttpRequest/, `${file} uses XMLHttpRequest`);
    assert.doesNotMatch(src, /navigator\.(serviceWorker|sendBeacon)/, `${file} touches the service worker or beacon`);
    assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB/, `${file} touches persistent storage`);
  }
});

test("the sandbox exposes only in-memory operations, nothing that saves", () => {
  const src = read("src/components/walkthrough/player/sandbox.tsx");
  // The whole public surface is set, setActive, setSaved, reset and get — all
  // local React state. It names no store mutation and no persistence verb.
  for (const verb of ["upsertJournal", "saveJournalEntry", "upsertGoal", "toggleHabit", "upsertLifeEntry", "reviseItem", "savePlan", "localStorage", "sessionStorage", "fetch("]) {
    assert.doesNotMatch(src, new RegExp(verb.replace(/[()]/g, "\\$&")), `sandbox references ${verb}`);
  }
});

test("the player's entry point reads the profile but never writes real records", () => {
  // index.tsx may read useChronicle for the person's preferences (clock, week
  // start) so the example reads like their app, but must not call a mutation.
  const src = read("src/components/walkthrough/player/index.tsx");
  assert.match(src, /useChronicle/, "index reads the profile for preferences");
  for (const verb of ["saveJournalEntry", "upsertGoal", "toggleHabit", "upsertLifeEntry", "reviseItem", "savePlan", "upsertMock", "setState"]) {
    assert.doesNotMatch(src, new RegExp(`\\.${verb}\\b|\\b${verb}\\(`), `index calls a mutation: ${verb}`);
  }
});

test("only the provider writes progress, and only the walkthroughs profile field", () => {
  // Progress is the one legitimate write, and it only ever touches
  // profile.walkthroughs via updateProfile — never a data record.
  const src = read("src/components/walkthrough/walkthrough-provider.tsx");
  assert.match(src, /updateProfile\(\{ walkthroughs:/, "provider writes only walkthrough progress");
  for (const verb of ["saveJournalEntry", "upsertGoal", "toggleHabit", "upsertLifeEntry", "reviseItem", "savePlan", "upsertMock", "deleteGoal"]) {
    assert.doesNotMatch(src, new RegExp(`\\b${verb}\\(`), `provider calls a data mutation: ${verb}`);
  }
});
