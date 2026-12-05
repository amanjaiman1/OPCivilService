import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the isolation boundary
   A lesson must be unable to create, change or delete any real record,
   sync, upload, send a notification, open Echo or start a Focus session,
   whatever the student types or presses in Let me try. These tests guard
   the boundary by source: every file that renders over the sandbox (the
   sandbox, the replica, the pointer, the pictures, the connected
   outcomes, the introduction, Show me, the practices) and the whole pure
   content layer must import none of the store's mutations, the sync
   engine, Supabase, push, attachments, the platform client, capture,
   Echo or Focus Mode's runtime, and must make no network call or device
   write of their own. The coach on the real page may only measure it.
   A test that merely looked different on screen would not prove this;
   reading the imports does.
   ════════════════════════════════════════════════════════════════ */

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");
const dir = (rel: string) =>
  readdirSync(resolve(root, rel))
    .filter((f) => /\.(ts|tsx)$/.test(f))
    .map((f) => join(rel, f));

/** Modules a lesson must never reach: anything that persists, sends, or runs a real workspace. */
const FORBIDDEN = [
  "@/lib/store",
  "../store",
  "@/lib/supabase",
  "@/lib/sync",
  "@/lib/push",
  "@/lib/file-storage",
  "@/lib/platform",
  "@/lib/crash-report",
  "@/lib/echo",
  "@/lib/focus/actions",
  "@/lib/focus/controller",
  "@/components/capture",
  "@/components/account",
  "@/components/echo",
  "@/components/focus",
  "supabase",
];

/** Everything that renders a lesson over the sandbox (the player chunk, apart from its entry point). */
const PLAYER_ENTRY = "src/components/walkthrough/player/index.tsx";
const SANDBOX_FILES = dir("src/components/walkthrough/player").filter((f) => f !== PLAYER_ENTRY);

/** The pure content layer: registry, progress, playback, fixtures, outcomes, lessons, practice rules, guides. */
const LIB_FILES = [...dir("src/lib/walkthroughs"), ...dir("src/lib/walkthroughs/lessons")];

function imports(source: string): string[] {
  const out: string[] = [];
  const re = /\bimport\b[^;]*?\bfrom\s*["']([^"']+)["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) out.push(m[1]);
  const dyn = /\bimport\(\s*["']([^"']+)["']\s*\)/g;
  while ((m = dyn.exec(source))) out.push(m[1]);
  return out;
}

const banned = (spec: string) => FORBIDDEN.some((bad) => spec === bad || spec.startsWith(`${bad}/`));

test("the lesson player covers every file that renders over the sandbox", () => {
  for (const f of ["sandbox.tsx", "replica.tsx", "pointer.tsx", "show.tsx", "practice.tsx", "echo-practice.tsx", "focus-practice.tsx", "stage.tsx", "connected.tsx", "intro.tsx", "guide.tsx", "motifs.tsx"]) {
    assert.ok(SANDBOX_FILES.some((p) => p.endsWith(`/${f}`)), `${f} is part of the lesson player`);
  }
  assert.ok(LIB_FILES.some((p) => p.endsWith("lessons/intelligence.ts")), "the lessons are part of the pure layer");
});

test("the files that render a lesson import nothing that persists, sends or runs a real workspace", () => {
  for (const file of SANDBOX_FILES) {
    for (const spec of imports(read(file))) assert.ok(!banned(spec), `${file} imports forbidden module ${spec}`);
  }
});

test("the lesson content layer is pure: no store, sync, network, persistence or real workspace", () => {
  for (const file of LIB_FILES) {
    for (const spec of imports(read(file))) assert.ok(!banned(spec), `${file} imports forbidden module ${spec}`);
  }
});

test("the lesson files make no network call and touch no device storage of their own", () => {
  for (const file of [...SANDBOX_FILES, ...LIB_FILES]) {
    const src = read(file);
    assert.doesNotMatch(src, /\bfetch\s*\(/, `${file} calls fetch`);
    assert.doesNotMatch(src, /XMLHttpRequest|WebSocket|EventSource/, `${file} opens a connection`);
    assert.doesNotMatch(src, /navigator\.(serviceWorker|sendBeacon|mediaDevices)|getUserMedia/, `${file} touches the service worker, a beacon or the microphone`);
    assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB|document\.cookie/, `${file} touches persistent storage`);
    assert.doesNotMatch(src, /new Notification\(|showNotification/, `${file} sends a notification`);
  }
});

test("the sandbox exposes only in-memory operations, nothing that saves", () => {
  const src = read("src/components/walkthrough/player/sandbox.tsx");
  // Its whole surface is set, setActive, setSaved, reset, get and snapshot — all local React state.
  for (const verb of ["upsertJournal", "saveJournalEntry", "upsertGoal", "toggleHabit", "upsertLifeEntry", "reviseItem", "savePlan", "localStorage", "sessionStorage", "fetch("]) {
    assert.doesNotMatch(src, new RegExp(verb.replace(/[()]/g, "\\$&")), `sandbox references ${verb}`);
  }
});

test("Let me try can't reach Echo or Focus Mode: its practices run on example data and the pure Focus engine", () => {
  const echo = read("src/components/walkthrough/player/echo-practice.tsx");
  for (const spec of imports(echo)) assert.ok(!/(^|\/)echo(\/|$)|echo-provider|use-radial-actions/.test(spec) || spec.includes("lessons/echo-data"), `the Echo practice imports ${spec}`);
  const focus = read("src/components/walkthrough/player/focus-practice.tsx");
  const focusImports = imports(focus).filter((s) => s.includes("focus"));
  for (const spec of focusImports) assert.ok(spec === "@/lib/focus/engine" || spec === "@/lib/focus/types", `the Focus practice imports ${spec}`);
  // The practice clock starts from a fixed moment: it never reads the real clock for the session.
  assert.doesNotMatch(focus, /Date\.now\(\)/, "the Focus practice reads the real clock");
});

test("Guide me only measures the real page: it never presses, types, submits or changes anything", () => {
  const src = read("src/components/walkthrough/player/guide.tsx");
  for (const bad of [/\.click\(\)/, /\.submit\(/, /dispatchEvent\(/, /\.value\s*=/, /\.setAttribute\(/, /\.removeAttribute\(/, /preventDefault\(\)/, /\.innerHTML/, /\binert\b/]) {
    assert.doesNotMatch(src, bad, `the guide does ${bad}`);
  }
  // It never makes the page inert or takes it over: no dialog stack, no focus trap.
  assert.doesNotMatch(src, /useLockApp|useFocusTrap|useOverlayLayer|aria-modal="true"/, "the guide blocks the page");
});

test("the player's entry point reads the profile but never writes real records", () => {
  // index.tsx may read useChronicle for the person's preferences (clock, week
  // start) so the example reads like their app, but must not call a mutation.
  const src = read(PLAYER_ENTRY);
  assert.match(src, /useChronicle/, "index reads the profile for preferences");
  for (const verb of ["saveJournalEntry", "upsertGoal", "toggleHabit", "upsertLifeEntry", "reviseItem", "savePlan", "upsertMock", "updateProfile", "setState"]) {
    assert.doesNotMatch(src, new RegExp(`\\.${verb}\\b|\\b${verb}\\(`), `index calls a mutation: ${verb}`);
  }
});

test("only the provider writes progress, and only the walkthroughs profile field", () => {
  // Progress is the one legitimate write, and it only ever touches
  // profile.walkthroughs via updateProfile — never a data record.
  const src = read("src/components/walkthrough/walkthrough-provider.tsx");
  assert.match(src, /updateProfile\(\{ walkthroughs:/, "provider writes only lesson progress");
  assert.equal((src.match(/updateProfile\(/g) ?? []).length, 1, "the provider writes in one place only");
  for (const verb of ["saveJournalEntry", "upsertGoal", "toggleHabit", "upsertLifeEntry", "reviseItem", "savePlan", "upsertMock", "deleteGoal"]) {
    assert.doesNotMatch(src, new RegExp(`\\b${verb}\\(`), `provider calls a data mutation: ${verb}`);
  }
  // The Learning Centre and the button only open lessons; they write nothing.
  for (const file of ["src/components/settings/learning-centre.tsx", "src/components/walkthrough/walkthrough-button.tsx", "src/components/walkthrough/lumen-bridge.tsx"]) {
    assert.doesNotMatch(read(file), /updateProfile|upsert|save[A-Z]/, `${file} writes something`);
  }
});
