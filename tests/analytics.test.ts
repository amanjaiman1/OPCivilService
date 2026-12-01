import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/* What analytics may carry. Events reach Tag Manager only once it has been
   loaded (after consent, on a public page), and every event in the codebase
   sends names and public paths, never anything a person typed or recorded. */

type FakeWindow = { dataLayer: unknown[]; gtag?: unknown; location: { origin: string; pathname: string; search: string } };

async function withPage(tagManager: boolean, run: (w: FakeWindow) => Promise<void>) {
  const g = globalThis as unknown as { window?: FakeWindow; document?: unknown };
  const before = { window: g.window, document: g.document };
  g.window = { dataLayer: [], location: { origin: "https://itsdoordie.site", pathname: "/", search: "" } };
  g.document = { getElementById: (id: string) => (tagManager && id.startsWith("GTM-") ? {} : null) };
  try {
    await run(g.window);
  } finally {
    g.window = before.window;
    g.document = before.document;
  }
}

test("with Tag Manager loaded, events become dataLayer events its triggers can use", async () => {
  const { track } = await import("@/components/marketing/analytics");
  await withPage(true, async (w) => {
    track("cta_click", { cta: "cta_hero", link_url: "/signup", page_path: "/" });
    track("tool_use", { tool: "negative_marking_calculator", action: "calculate" });
    assert.deepEqual(w.dataLayer, [
      { event: "cta_click", cta: "cta_hero", link_url: "/signup", page_path: "/" },
      { event: "tool_use", tool: "negative_marking_calculator", action: "calculate" },
    ]);
  });
});

test("without consent Tag Manager isn't loaded, and nothing is queued for it", async () => {
  const { track } = await import("@/components/marketing/analytics");
  await withPage(false, async (w) => {
    track("cta_click", { cta: "cta_hero" });
    assert.deepEqual(w.dataLayer, []);
  });
});

/** Every `track("event", { … })` call in the source, with its parameter names. */
function trackCalls(): { file: string; event: string; keys: string[] }[] {
  const root = join(process.cwd(), "src");
  const out: { file: string; event: string; keys: string[] }[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx?$/.test(name)) {
        const text = readFileSync(full, "utf8");
        for (const m of text.matchAll(/\btrack\("([a-z_]+)"(?:,\s*\{([^}]*)\})?\)/g)) {
          const keys = (m[2] ?? "")
            .split(",")
            .map((part) => part.split(":")[0].trim())
            .filter(Boolean);
          out.push({ file: full.slice(root.length + 1), event: m[1], keys });
        }
      }
    }
  };
  walk(root);
  return out;
}

test("every event in the codebase is a known one, with only public, non-personal parameters", () => {
  const EVENTS = new Set(["cta_click", "tool_use", "sign_up", "page_view"]);
  const PARAMS = new Set(["cta", "link_url", "page_path", "page_title", "page_location", "tool", "action", "method"]);
  const calls = trackCalls();
  assert.ok(calls.length >= 5, "the scan found the existing calls");
  for (const c of calls) {
    assert.ok(EVENTS.has(c.event), `${c.file}: unexpected event ${c.event}`);
    for (const k of c.keys) assert.ok(PARAMS.has(k), `${c.file}: ${c.event} sends "${k}"`);
  }
});

test("analytics never loads inside the app: the app's layouts don't mount it", () => {
  const appLayout = readFileSync(join(process.cwd(), "src", "app", "(product)", "(app)", "layout.tsx"), "utf8");
  const productLayout = readFileSync(join(process.cwd(), "src", "app", "(product)", "layout.tsx"), "utf8");
  assert.ok(!/components\/marketing\/analytics/.test(appLayout));
  assert.ok(!/components\/marketing\/analytics/.test(productLayout));
});
