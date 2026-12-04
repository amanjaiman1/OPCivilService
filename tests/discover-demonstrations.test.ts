import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { MemoryStorage } from "./memory-storage";
import { enableWrites, setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { useChronicle } from "@/lib/store";
import { DemoActionError, DemonstrationDisposedError, createSession, virtualClock } from "@/lib/discover/demo-runtime";
import { DEMONSTRATIONS, DEMO_ISOLATION, PURE_ENGINES, demonstration, demonstrationRunnable } from "@/lib/discover/demonstrations";
import { DemonstrationUnavailableError, startDemonstration } from "@/lib/discover/demos";
import { SYNTHETIC_ACCOUNT_ID } from "@/lib/discover/demos/fixtures";
import { FEATURE_INVENTORY, featureEntry } from "@/lib/discover/inventory";
import { WALKTHROUGHS } from "@/lib/walkthroughs/registry";
import { THEME_MODES } from "@/lib/theme";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — demonstrations are isolated
   Two kinds of proof. By source: nothing under src/lib/discover can
   reach the account store, sync, Supabase, account storage, push,
   Echo's engine, Focus's controller, React or Next, directly or
   through anything it imports, and none of it names a browser API
   that stores, sends, listens or schedules. By running: every
   engine-ready demonstration plays a full script with every one of
   those doors trapped, and none is touched; the account store doesn't
   change; nothing lands in account storage.
   ════════════════════════════════════════════════════════════════ */

const root = process.cwd();
const src = resolve(root, "src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

/** Value imports only: `import type` is erased and reaches nothing at run time. */
function valueImports(source: string): string[] {
  const out: string[] = [];
  const s = stripComments(source);
  for (const m of s.matchAll(/\bimport\s+(type\s+)?([^;]*?)\s*from\s*["']([^"']+)["']/g)) {
    if (m[1]) continue;
    const clause = m[2].trim();
    // `import { type A, type B } from` is type-only too.
    const braces = /^\{([^}]*)\}$/.exec(clause);
    if (braces && braces[1].split(",").every((p) => !p.trim() || /^type\s/.test(p.trim()))) continue;
    out.push(m[3]);
  }
  for (const m of s.matchAll(/\bimport\s*["']([^"']+)["']/g)) out.push(m[1]);
  for (const m of s.matchAll(/\bexport\s+(?!type\b)[^;]*?\bfrom\s*["']([^"']+)["']/g)) out.push(m[1]);
  for (const m of s.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) out.push(m[1]);
  // components/discover/entry/gate.ts reaches its modules with require, in the branch that runs.
  for (const m of s.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g)) out.push(m[1]);
  return out;
}

function resolveSpec(spec: string, from: string): string | null {
  const base = spec.startsWith("@/") ? join(src, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
  if (!base) return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
}

/** Every file reachable by value imports from `entry`, and every package it imports. */
function closure(entries: string[]): { files: Set<string>; packages: Set<string> } {
  const seen = new Set<string>();
  const packages = new Set<string>();
  const todo = [...entries];
  while (todo.length) {
    const f = todo.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    for (const spec of valueImports(readFileSync(f, "utf8"))) {
      const r = resolveSpec(spec, f);
      if (r) todo.push(r);
      else if (!spec.startsWith(".") && !spec.startsWith("@/")) packages.add(spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]);
    }
  }
  return { files: seen, packages };
}

const DISCOVER = files(join(src, "lib/discover"));
const FORBIDDEN_FILES = [
  /^src\/lib\/store\.ts$/,
  /^src\/lib\/sync\//,
  /^src\/lib\/supabase(-admin)?\.ts$/,
  /^src\/lib\/account\//,
  /^src\/lib\/push[^/]*\.ts$/,
  /^src\/lib\/(file-storage|files|download|report|crash-report|pwa|echo-cloud|echo-account)\.ts$/,
  /^src\/lib\/platform\/(client|live-updates|admin-refresh)\.ts$/,
  /^src\/lib\/platform\/server\//,
  /^src\/lib\/popups\/(client-api|server\/)/,
  /^src\/lib\/echo\//,
  /^src\/lib\/focus\/(controller|records|alerts|analytics)\.ts$/,
  /^src\/lib\/demo\//,
  /^src\/lib\/runtime-features\.ts$/,
  /^src\/components\//,
  /^src\/app\//,
];
const FORBIDDEN_PACKAGES = ["@supabase/supabase-js", "@supabase/ssr", "next", "react", "react-dom", "zustand", "framer-motion"];
const BROWSER_DOORS = /\b(fetch|XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|caches|navigator|document|window|setTimeout|setInterval|setImmediate|requestAnimationFrame|requestIdleCallback|getUserMedia|sendBeacon|postMessage|eval)\b|new Function\b|\bimport\(/;

test("by source: nothing in lib/discover reaches persistence, sync, the network, Echo's engine or React", () => {
  const { files: reach, packages } = closure(DISCOVER);
  const rel = [...reach].map((f) => relative(root, f).split("\\").join("/"));
  for (const f of rel) for (const bad of FORBIDDEN_FILES) assert.ok(!bad.test(f), `lib/discover reaches ${f}`);
  for (const p of packages) assert.ok(!FORBIDDEN_PACKAGES.includes(p), `lib/discover reaches the package ${p}`);
  // What it does reach: the pure engines it demonstrates, and small pure helpers.
  assert.ok(rel.includes("src/lib/intent/recognize.ts"));
  assert.ok(rel.includes("src/lib/focus/engine.ts"));
  assert.ok(rel.includes("src/lib/theme.ts"));
});

/** Code without its words: string contents are data (an id like "private-document-guard"), not a call. */
const stripStrings = (s: string) => s.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g, '""');

test("by source: no file in lib/discover names a browser door", () => {
  for (const f of DISCOVER) {
    const code = stripStrings(stripComments(readFileSync(f, "utf8")));
    const m = BROWSER_DOORS.exec(code);
    assert.equal(m, null, `${relative(root, f)} uses ${m?.[0]}`);
  }
});

/*
 * Phase 02 opened one way in: the Discover workspace. Phase 03 adds the
 * entry points (Home's card, Help, Settings, the announcement), Release
 * Studio, the server's reads of published releases and the public page.
 * Nothing else in the app imports any of lib/discover, so no other page
 * loads any of it; and Release Studio's pages carry only its light rules.
 */
const relPath = (f: string) => relative(root, f).split("\\").join("/");
const WORKSPACE = [/^src\/components\/discover\//, /^src\/app\/\(product\)\/\(app\)\/discover\//];
const ENTRY_POINTS = [
  /^src\/app\/\(product\)\/\(app\)\/dashboard\/page\.tsx$/,
  /^src\/app\/\(product\)\/\(app\)\/settings\/page\.tsx$/,
  /^src\/components\/popups\/popup-host\.tsx$/,
];
const STUDIO = [/^src\/components\/admin\/releases\//, /^src\/app\/\(product\)\/\(admin\)\/admin\/releases\//, /^src\/app\/release-preview\//];
const SERVER_SIDE = [/^src\/lib\/release-studio\//, /^src\/app\/\(marketing\)\/whats-new\//, /^src\/app\/sitemap\.ts$/];
const COMPONENTS = files(join(src, "components", "discover"));

test("by source: only Discover's own parts import lib/discover, so no other page loads any of it", () => {
  const others = [...files(join(src, "app")), ...files(join(src, "components")), ...files(join(src, "lib")).filter((f) => !f.includes(join("lib", "discover")))];
  const importers: string[] = [];
  for (const f of others) {
    const rel = relPath(f);
    const imports = valueImports(readFileSync(f, "utf8")).filter((spec) => /lib\/discover/.test(spec));
    if (!imports.length) continue;
    importers.push(rel);
    assert.ok([...WORKSPACE, ...ENTRY_POINTS, ...STUDIO, ...SERVER_SIDE].some((w) => w.test(rel)), `${rel} imports ${imports.join(", ")}`);
  }
  assert.ok(COMPONENTS.length > 0, "the workspace exists");
  // The popup host applies the release's announcement rules (lib/discover/announcement.ts) through the
  // entry points' gate, which a build without Discover leaves out.
  assert.ok(importers.includes("src/components/discover/entry/gate.ts"));
  assert.match(readFileSync(join(src, "components/popups/popup-host.tsx"), "utf8"), /from "@\/components\/discover\/entry\/gate"/);
  assert.ok(importers.some((f) => f.startsWith("src/components/admin/releases/")), "Release Studio's pages");
});

/** What only the server reads: pages are built from these, and a browser gets the page's words alone. */
const SERVER_ONLY = /^src\/lib\/discover\/(catalog|inventory|validate|release-notes|pr-ledger|view|boundary|fingerprint|snapshot|studio-check|demonstrations-server)\.ts$|^src\/lib\/discover\/releases\/|^src\/lib\/release-studio\//;
/** Everything that runs in a browser and reads lib/discover: the workspace, its entry points, Release Studio's pages and its preview. */
const CLIENT_FILES = [...COMPONENTS, ...files(join(src, "components", "admin", "releases")), ...files(join(src, "app", "release-preview"))]
  .concat([join(src, "app/(product)/(app)/dashboard/page.tsx"), join(src, "app/(product)/(app)/settings/page.tsx"), join(src, "components/popups/popup-host.tsx"), join(src, "components/help/help-feedback.tsx"), join(src, "components/help/demo-help.tsx")])
  .filter((f) => /^["']use client["']/m.test(readFileSync(f, "utf8")) || /components\//.test(relPath(f)));

test("by source: the catalog, the inventory and the validator never reach a browser", () => {
  assert.ok(CLIENT_FILES.length > 30);
  for (const f of CLIENT_FILES) {
    for (const r of closure([f]).files) assert.ok(!SERVER_ONLY.test(relPath(r)), `${relPath(f)} reaches ${relPath(r)}`);
  }
  // The pages that do read them do it on the server.
  for (const page of ["app/(product)/(app)/discover/[[...path]]/page.tsx", "app/(product)/(app)/layout.tsx", "app/(marketing)/whats-new/page.tsx", "app/(marketing)/whats-new/[release]/page.tsx"]) {
    const route = readFileSync(join(src, page), "utf8");
    assert.doesNotMatch(route, /^["']use client["']/m, `${page} is a server component`);
    assert.match(route, /lib\/release-studio\/published/, `${page} reads published releases on the server`);
  }
  // The entry points read releases from the layout's list, never with a request of their own.
  for (const f of files(join(src, "components", "discover", "entry"))) assert.doesNotMatch(stripStrings(stripComments(readFileSync(f, "utf8"))), /\b(fetch|XMLHttpRequest|adminApi|apiCall)\b/, relPath(f));
});

/** The samples: each reaches its own engine and the app's presentational parts, never anything that stores, syncs or sends. */
const SAMPLE_FORBIDDEN = FORBIDDEN_FILES.filter((p) => !/components|app/.test(p.source));
const SAMPLES = files(join(src, "components", "discover", "demos")).filter((f) => !f.endsWith("echo-demo.tsx"));

test("by source: no sample reaches the account store, sync, the network or Echo", () => {
  assert.ok(SAMPLES.length >= 8);
  for (const f of SAMPLES) {
    const reach = [...closure([f]).files].map(relPath);
    for (const r of reach) for (const bad of SAMPLE_FORBIDDEN) assert.ok(!bad.test(r), `${relPath(f)} reaches ${r}`);
    // Each carries only the engine it runs: never the table of all of them.
    assert.ok(!reach.includes("src/lib/discover/demos/index.ts"), `${relPath(f)} loads every engine`);
    const code = stripStrings(stripComments(readFileSync(f, "utf8")));
    assert.doesNotMatch(code, /\b(fetch|XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|sendBeacon|getUserMedia)\b/, `${relPath(f)} opens a door`);
  }
  // Echo's sample is the exception, by design: the real workspace over its own host, proven by
  // tests/discover-echo-sample.test.ts and held to one dynamic import by tests/echo-isolation.test.ts.
  const echo = readFileSync(join(src, "components", "discover", "demos", "echo-demo.tsx"), "utf8");
  assert.match(echo, /import\(\s*["']@\/components\/echo\/echo-sample["']\s*\)/);
  assert.doesNotMatch(echo, /from\s*["']@\/(lib\/echo|lib\/store|components\/echo\/(?!echo-sample))/);
});

test("the registry: unique ids, one shared isolation, features and walkthroughs that exist", () => {
  const ids = DEMONSTRATIONS.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(Object.values(DEMO_ISOLATION).every((v) => v === false), "every door closed");
  assert.ok(Object.isFrozen(DEMO_ISOLATION));
  const walkthroughs = new Set(WALKTHROUGHS.map((w) => w.id));
  for (const d of DEMONSTRATIONS) {
    assert.equal(d.isolation, DEMO_ISOLATION, `${d.id} has its own isolation object`);
    for (const f of d.features) assert.ok(featureEntry(f), `${d.id} shows unknown ${f}`);
    if (d.walkthrough) assert.ok(walkthroughs.has(d.walkthrough), `${d.id} names a walkthrough that doesn't exist`);
    assert.equal(d.readiness === "engine-ready", PURE_ENGINES.includes(d.engine), `${d.id}: engine-ready means a pure engine`);
    // The two kinds that run no pure engine are each tied to one engine: Echo's sample host, or evidence.
    if (d.readiness === "host") assert.equal(d.engine, "echo-sample", d.id);
    if (d.readiness === "evidence") assert.equal(d.engine, "evidence", d.id);
  }
  for (const f of FEATURE_INVENTORY.filter((x) => x.demonstration)) {
    assert.ok(demonstration(f.demonstration!)?.features.includes(f.id), `${f.id} names ${f.demonstration}, which doesn't show it`);
  }
  assert.equal(demonstrationRunnable(demonstration("echo-instruction-to-proposal")!, { echoDemoHost: false }), false, "Echo's demonstration needs a build with Echo's demo host");
  assert.equal(demonstrationRunnable(demonstration("intent-goal")!, { echoDemoHost: false }), true);
});

test("only registered, engine-ready demonstrations start", () => {
  assert.throws(() => startDemonstration("run-anything"), DemonstrationUnavailableError);
  assert.throws(() => startDemonstration("../../store"), DemonstrationUnavailableError);
  assert.throws(() => startDemonstration("echo-instruction-to-proposal"), DemonstrationUnavailableError, "Echo's sample runs inside Echo's own host, never here");
  assert.throws(() => startDemonstration("responsive-walkthrough"), DemonstrationUnavailableError, "evidence runs nothing");
  for (const d of DEMONSTRATIONS.filter((x) => x.readiness === "engine-ready")) assert.equal(startDemonstration(d.id).id, d.id);
});

type Script = { id: string; steps: ((s: ReturnType<typeof startDemonstration>) => void)[] };

const MIN = 60_000;
const SCRIPTS: Script[] = [
  {
    id: "intent-goal",
    steps: [
      (s) => s.dispatch({ type: "example", index: 0 }),
      (s) => s.dispatch({ type: "save" }),
      (s) => s.dispatch({ type: "type", text: "Study 10 hours of Polity this week" }),
      (s) => s.dispatch({ type: "example", index: 2 }),
      (s) => s.dispatch({ type: "clear" }),
    ],
  },
  {
    id: "intent-habit",
    steps: [(s) => s.dispatch({ type: "example", index: 0 }), (s) => s.dispatch({ type: "example", index: 2 }), (s) => s.dispatch({ type: "type", text: "Study for 6 hours every day" })],
  },
  {
    id: "focus-session-preview",
    steps: [
      (s) => s.dispatch({ type: "customise", focusMin: 20, breakMin: 5 }),
      (s) => s.dispatch({ type: "start" }),
      (s) => s.advance(10 * MIN),
      (s) => s.dispatch({ type: "minimise", on: true }),
      (s) => s.dispatch({ type: "pause" }),
      (s) => s.advance(5 * MIN),
      (s) => s.dispatch({ type: "resume" }),
      (s) => s.advance(15 * MIN),
      (s) => s.dispatch({ type: "break" }),
      (s) => s.advance(2 * MIN),
      (s) => s.dispatch({ type: "skip-break" }),
      (s) => s.dispatch({ type: "finish" }),
      (s) => s.dispatch({ type: "credit", add: true }),
      (s) => s.dispatch({ type: "choose", mode: "stopwatch" }),
      (s) => s.dispatch({ type: "start" }),
      (s) => s.advance(7 * MIN),
      (s) => s.dispatch({ type: "finish" }),
    ],
  },
  {
    id: "solace-diary-writing",
    steps: [
      (s) => s.dispatch({ type: "search", query: "mock" }),
      (s) => s.dispatch({ type: "filter", flag: "pinned" }),
      (s) => s.dispatch({ type: "filter", flag: "all" }),
      (s) => s.dispatch({ type: "open", id: "sample-d2" }),
      (s) => s.dispatch({ type: "edit" }),
      (s) => s.dispatch({ type: "write", text: "Scored better in CSAT, and wrote it down." }),
      (s) => s.advance(1_300),
      (s) => s.dispatch({ type: "finish" }),
      (s) => s.dispatch({ type: "new" }),
      (s) => s.dispatch({ type: "quiet", on: true }),
      (s) => s.dispatch({ type: "title", text: "A sample page" }),
      (s) => s.dispatch({ type: "write", text: "Words that go nowhere." }),
      (s) => s.dispatch({ type: "finish" }),
    ],
  },
  {
    id: "dock-interaction",
    steps: [
      (s) => s.dispatch({ type: "wheel", open: true }),
      (s) => s.dispatch({ type: "choose", action: "help" }),
      (s) => s.dispatch({ type: "wheel", open: true }),
      (s) => s.dispatch({ type: "choose", action: "capture" }),
      (s) => s.dispatch({ type: "settle" }),
    ],
  },
  {
    id: "personal-note-navigation",
    steps: [(s) => s.dispatch({ type: "go", to: "diary" }), (s) => s.dispatch({ type: "go", to: "home" }), (s) => s.dispatch({ type: "reset" })],
  },
  {
    id: "daily-capture-connected",
    steps: [(s) => s.dispatch({ type: "record" }), (s) => s.dispatch({ type: "reset" })],
  },
  {
    id: "appearance-preview",
    steps: [
      ...THEME_MODES.map((m) => (s: ReturnType<typeof startDemonstration>) => s.dispatch({ type: "preview", mode: m.id })),
      (s) => s.dispatch({ type: "transparency", reduced: true }),
    ],
  },
  {
    id: "fluid-loaders",
    steps: [(s) => s.dispatch({ type: "show", variant: "three-body" }), (s) => s.dispatch({ type: "reduced-motion", on: true }), (s) => s.dispatch({ type: "lite", on: true })],
  },
];

/** Every door a demonstration must not open, trapped for the length of `fn`. Returns what was touched. */
function trapped(fn: () => void): string[] {
  const touched: string[] = [];
  const g = globalThis as Record<string, unknown>;
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const door = (name: string) =>
    new Proxy(function () {}, {
      get: (_t, p) => {
        touched.push(`${name}.${String(p)}`);
        return door(`${name}.${String(p)}`);
      },
      apply: () => {
        touched.push(`${name}()`);
        throw new Error(`${name} called during a demonstration`);
      },
      construct: () => {
        touched.push(`new ${name}`);
        throw new Error(`${name} constructed during a demonstration`);
      },
    });
  const names = ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "localStorage", "sessionStorage", "indexedDB", "caches", "navigator", "document", "window", "setTimeout", "setInterval", "setImmediate", "requestAnimationFrame", "requestIdleCallback", "queueMicrotask"];
  for (const n of names) {
    saved.set(n, Object.getOwnPropertyDescriptor(g, n));
    Object.defineProperty(g, n, { value: door(n), configurable: true, writable: true });
  }
  try {
    fn();
  } finally {
    for (const n of names) {
      const d = saved.get(n);
      if (d) Object.defineProperty(g, n, d);
      else delete g[n];
    }
  }
  return touched;
}

test("by running: every engine-ready demonstration plays its script with every door shut, and the account is untouched", () => {
  const disk = new MemoryStorage();
  setStorageBackend(disk as unknown as Storage);
  setActiveAccount("11111111-1111-4111-8111-111111111111");
  enableWrites();
  const before = useChronicle.getState();
  let storeChanges = 0;
  const unsubscribe = useChronicle.subscribe(() => storeChanges++);
  try {
    const played: string[] = [];
    const touched = trapped(() => {
      for (const script of SCRIPTS) {
        const session = startDemonstration(script.id, { owner: "11111111-1111-4111-8111-111111111111" });
        for (const step of script.steps) step(session);
        session.reset();
        session.dispose();
        played.push(script.id);
      }
    });
    assert.deepEqual(touched, [], `doors touched: ${touched.join(", ")}`);
    assert.deepEqual(played.sort(), DEMONSTRATIONS.filter((d) => d.readiness === "engine-ready").map((d) => d.id).sort(), "every engine-ready demonstration was played");
  } finally {
    unsubscribe();
    setActiveAccount(null);
    setStorageBackend(null);
  }
  assert.equal(storeChanges, 0, "the account store never changed");
  assert.equal(useChronicle.getState(), before);
  assert.equal(disk.length, 0, "nothing reached account storage");
});

test("deterministic: the same script gives the same states, twice", () => {
  for (const script of SCRIPTS) {
    const run = () => {
      const s = startDemonstration(script.id);
      const states = [structuredClone(s.get())];
      for (const step of script.steps) {
        step(s);
        states.push(structuredClone(s.get()));
      }
      return states;
    };
    assert.deepEqual(run(), run(), script.id);
  }
});

test("Focus preview: a real engine on virtual time; nothing credited, nothing stored", () => {
  const s = startDemonstration("focus-session-preview");
  s.dispatch({ type: "start" });
  s.advance(25 * MIN);
  const atEnd = s.get();
  assert.equal(atEnd.session.state, "awaiting_break", "the Pomodoro interval ended on the virtual clock alone");
  assert.equal(atEnd.focusMinutes, 25);
  assert.equal(atEnd.phase, "waiting", "Focus waits for the student to choose a break");
  s.dispatch({ type: "finish" });
  const done = s.get();
  assert.equal(done.phase, "completed");
  assert.deepEqual(done.summary, { focusMinutes: 25, credit: { before: 2.5, after: 2.9 }, decided: null });
  assert.equal(done.session.accountId, SYNTHETIC_ACCOUNT_ID);
  assert.ok(!/^[0-9a-f-]{36}$/.test(done.session.accountId), "a synthetic id can never be a real account's");
  assert.equal(done.simulated, true);
  assert.equal(done.history[0].minutes, 25, "the sample's history shows the finished session first");
  assert.equal(done.insights.sessions, 4);
  assert.throws(() => s.dispatch({ type: "pause" }), DemoActionError);
  // Adding the time is the sample's choice only, and can be made once.
  s.dispatch({ type: "credit", add: true });
  assert.equal(s.get().summary.decided, "added");
  assert.throws(() => s.dispatch({ type: "credit", add: true }), DemoActionError);
  // Every mode runs on the same engine; a customised length outside Focus's limits is clamped to them.
  for (const mode of ["deep", "countdown", "stopwatch", "pomodoro"] as const) {
    s.dispatch({ type: "choose", mode });
    assert.equal(s.get().mode, mode);
  }
  s.dispatch({ type: "customise", focusMin: 999 });
  assert.equal(s.get().plan.focusMin, 120, "Pomodoro's own maximum");
});

test("SOLACE, the dock and the connected entry: real rules on made-up records", () => {
  const diary = startDemonstration("solace-diary-writing");
  const first = diary.get();
  assert.equal(first.sections[0].label.length > 0, true);
  assert.ok(first.sections[0].ids.every((id: string) => first.entries.find((e: { id: string; pinned?: boolean }) => e.id === id)?.pinned), "pinned entries come first, as in the real library");
  diary.dispatch({ type: "search", query: "lake" });
  assert.deepEqual(diary.get().sections.flatMap((x: { ids: string[] }) => x.ids), ["sample-d1"], "Find a memory searches the words");
  diary.dispatch({ type: "new" });
  diary.dispatch({ type: "write", text: "A thought" });
  assert.equal(diary.get().save, "saving");
  diary.advance(1_199);
  assert.equal(diary.get().save, "saving", "not before the 1.2 s pause");
  diary.advance(1);
  assert.equal(diary.get().save, "saved");
  diary.dispatch({ type: "finish" });
  assert.equal(diary.get().view, "library");
  assert.equal(diary.get().entries.length, 5);
  diary.dispatch({ type: "new" });
  diary.dispatch({ type: "finish" });
  assert.equal(diary.get().entries.length, 5, "a blank new page keeps nothing");

  const dock = startDemonstration("dock-interaction");
  assert.equal(dock.get().label, "Log today");
  assert.throws(() => dock.dispatch({ type: "choose", action: "capture" }), DemoActionError, "the wheel opens first");
  dock.dispatch({ type: "wheel", open: true });
  assert.equal(dock.get().label, "Close");
  dock.dispatch({ type: "choose", action: "capture" });
  assert.equal(dock.get().label, "Logged");
  assert.equal(dock.get().celebrating, true);

  const connected = startDemonstration("daily-capture-connected");
  assert.ok(connected.get().links.length >= 3, "the walkthrough's outcome reaches several modules");
  assert.ok(connected.get().links.every((l: { after: string }) => l.after.length > 0));
  connected.dispatch({ type: "record" });
  assert.equal(connected.get().recorded, true);
});

test("INTENT demonstrations: the real recogniser, a simulated save, and no navigation", () => {
  const goal = startDemonstration("intent-goal");
  goal.dispatch({ type: "example", index: 0 });
  const v = goal.get().view;
  assert.ok(v.understood.length > 0, "it understood something from the sentence");
  assert.equal(v.title.length > 0, true);
  goal.dispatch({ type: "save" });
  assert.equal(goal.get().saved, true);
  assert.equal(goal.get().simulated, true);
  const habit = startDemonstration("intent-habit");
  habit.dispatch({ type: "example", index: 0 });
  assert.ok(habit.get().view.understood.length > 0);
  assert.throws(() => habit.dispatch({ type: "answer", option: "made-up" }), DemoActionError);
  assert.throws(() => goal.dispatch({ type: "example", index: 99 }), DemoActionError);
  const long = startDemonstration("intent-goal");
  long.dispatch({ type: "type", text: "x".repeat(5000) });
  assert.equal(long.get().text.length, 200, "input is bounded like the real form's");
});

test("theme preview: attributes for one element; retired or unknown themes refused", () => {
  const s = startDemonstration("appearance-preview");
  assert.equal(s.get().mode, "lavender");
  s.dispatch({ type: "preview", mode: "dark" });
  assert.deepEqual(s.get().scope, { "data-surface": "black", "data-theme-mode": "dark" });
  s.dispatch({ type: "transparency", reduced: true });
  assert.equal(s.get().scope["data-transparency"], "reduced");
  for (const mode of ["dreamscape", "emerald-liquid-glass", "<script>", "lavender; color:red"]) assert.throws(() => s.dispatch({ type: "preview", mode }), DemoActionError, mode);
  assert.deepEqual(s.get().options.map((o: { id: string }) => o.id), THEME_MODES.map((m) => m.id));
});

test("sessions: reset, disposal and account switching", () => {
  const s = startDemonstration("intent-goal", { owner: "alice" });
  s.dispatch({ type: "example", index: 0 });
  const fresh = s.reset();
  assert.equal(fresh.text, "");
  let heard = 0;
  s.subscribe(() => heard++);
  s.dispatch({ type: "example", index: 1 });
  assert.equal(heard, 1);
  assert.equal(s.accountChanged("alice"), false, "the same account keeps its demonstration");
  assert.equal(s.accountChanged("bob"), true, "another account ends it");
  assert.equal(s.disposed, true);
  assert.throws(() => s.get(), DemonstrationDisposedError);
  assert.throws(() => s.dispatch({ type: "clear" }), DemonstrationDisposedError);
  assert.throws(() => s.subscribe(() => undefined), DemonstrationDisposedError);
  const signedOut = startDemonstration("fluid-loaders", { owner: "alice" });
  assert.equal(signedOut.accountChanged(null), true, "signing out ends it too");
});

test("state can't be changed in place, and virtual time only moves forward", () => {
  const s = startDemonstration("appearance-preview");
  const state = s.get();
  assert.throws(() => {
    (state as { mode: string }).mode = "dark";
  }, TypeError);
  assert.throws(() => {
    (state.options as unknown[]).push({ id: "x" });
  }, TypeError);
  const clock = virtualClock(0);
  assert.throws(() => clock.advance(-1), RangeError);
  assert.throws(() => clock.advance(Number.NaN), RangeError);
  const counter = createSession("counter", { init: () => ({ n: 0 }), reduce: (st: { n: number }) => ({ n: st.n + 1 }) });
  counter.dispatch(undefined as never);
  assert.equal(counter.get().n, 1);
});
