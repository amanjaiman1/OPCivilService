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

test("by source: nothing outside lib/discover imports it yet, so no page loads any of it", () => {
  const others = [...files(join(src, "app")), ...files(join(src, "components")), ...files(join(src, "lib")).filter((f) => !f.includes(join("lib", "discover")))];
  for (const f of others) {
    for (const spec of valueImports(readFileSync(f, "utf8"))) assert.ok(!/lib\/discover/.test(spec), `${relative(root, f)} imports ${spec}`);
  }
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
    if (d.engine === "walkthrough-player") assert.ok(d.walkthrough && walkthroughs.has(d.walkthrough), d.id);
    assert.equal(d.readiness === "engine-ready", PURE_ENGINES.includes(d.engine), `${d.id}: engine-ready means a pure engine`);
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
  assert.throws(() => startDemonstration("echo-instruction-to-proposal"), DemonstrationUnavailableError, "contract-only until Phase 02");
  assert.throws(() => startDemonstration("solace-diary-writing"), DemonstrationUnavailableError);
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
      (s) => s.dispatch({ type: "start" }),
      (s) => s.advance(10 * MIN),
      (s) => s.dispatch({ type: "pause" }),
      (s) => s.advance(5 * MIN),
      (s) => s.dispatch({ type: "resume" }),
      (s) => s.advance(15 * MIN),
      (s) => s.dispatch({ type: "finish" }),
    ],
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
  s.dispatch({ type: "finish" });
  const done = s.get();
  assert.equal(done.phase, "completed");
  assert.deepEqual(done.credit, { before: 2.5, after: 2.9 });
  assert.equal(done.session.accountId, SYNTHETIC_ACCOUNT_ID);
  assert.ok(!/^[0-9a-f-]{36}$/.test(done.session.accountId), "a synthetic id can never be a real account's");
  assert.equal(done.simulated, true);
  assert.throws(() => s.dispatch({ type: "pause" }), DemoActionError);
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
