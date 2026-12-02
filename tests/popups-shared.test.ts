/*
 * Popup Studio's shared rules (src/lib/popups, except server/) are what a
 * native app reuses (docs/popup-studio/NATIVE_INTEGRATION.md). The native
 * branch has a guard of its own that refuses web-only packages, style sheets
 * and browser globals read while a module loads; this checks the same for
 * these modules on this branch, and that they reach no React component.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const DIR = join(process.cwd(), "src", "lib", "popups");
const files = readdirSync(DIR).filter((f) => f.endsWith(".ts") && statSync(join(DIR, f)).isFile());

test("the shared Popup Studio modules import nothing web-only", () => {
  assert.ok(files.length >= 9, "found the modules");
  for (const f of files) {
    const text = readFileSync(join(DIR, f), "utf8");
    const imports = [...text.matchAll(/(?:import|export)\s[^"';]*?from\s*["']([^"']+)["']/g)].map((m) => m[1]);
    for (const spec of imports) {
      assert.ok(!/^(next|react|react-dom|framer-motion|lucide-react|server-only)(\/|$)/.test(spec), `${f} imports ${spec}`);
      assert.ok(!/\.(css|scss)$/.test(spec), `${f} imports a style sheet`);
      assert.ok(!spec.startsWith("@/components"), `${f} imports a component`);
      if (spec.startsWith("@/lib/") && !spec.startsWith("@/lib/popups")) {
        assert.ok(["@/lib/features"].includes(spec), `${f} imports ${spec}, which the native app may not have`);
      }
    }
    assert.doesNotMatch(text, /^["']use (client|server)["']/m, `${f} is marked for one runtime`);
  }
});

test("no shared module reads a browser global while it loads", () => {
  for (const f of files) {
    const text = readFileSync(join(DIR, f), "utf8");
    for (const line of text.split("\n")) {
      // Top-level statements start in column 0; reading a global there runs at load.
      if (/^(const|let|var|export const|export let)\s/.test(line)) {
        // Words inside strings ("window" is a delivery mode) aren't globals.
        const code = line.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g, '""');
        assert.doesNotMatch(code, /\b(window|document|localStorage|sessionStorage|navigator)\b/, `${f}: ${line.trim()}`);
      }
    }
  }
});
