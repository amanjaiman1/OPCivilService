/*
 * The shared code the native app runs, checked for anything that only works
 * in a browser or in Next.js (docs/mobile-revised/ARCHITECTURE.md,
 * "Shared-module guard"). It starts from every `@/` import in apps/mobile,
 * follows the shared files' own imports through src/, and fails on:
 *   - packages that exist only for the web: next, react-dom, framer-motion,
 *     lucide-react (the app draws lucide-react-native) and server-only;
 *   - style sheets, CSS modules included;
 *   - server actions ("use server");
 *   - `window`, `document`, `localStorage`, `sessionStorage` or `navigator`
 *     read while a module loads, outside a function and without a `typeof`
 *     guard. Inside functions they're the caller's business: shared code
 *     reads them behind checks, and the app never calls the web-only paths.
 * `@/lib/supabase` is followed as the app's own client, which Metro and Jest
 * give shared code in its place (apps/mobile/metro.config.js).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
const SHARED = join(ROOT, "src");
const APP = join(ROOT, "apps", "mobile");
const WEB_SUPABASE = join(SHARED, "lib", "supabase.ts");
const NATIVE_SUPABASE = join(APP, "src", "platform", "supabase.ts");

const WEB_ONLY_PACKAGES = [/^next(\/|$)/, /^react-dom(\/|$)/, /^framer-motion(\/|$)/, /^lucide-react$/, /^server-only$/];
const BROWSER_GLOBALS = new Set(["window", "document", "localStorage", "sessionStorage", "navigator"]);

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    if (f === "node_modules" || f === "dist" || f.startsWith(".")) return [];
    const p = join(dir, f);
    return statSync(p).isDirectory() ? sourceFiles(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });

/** Every module specifier a file imports or re-exports, static or dynamic. */
function specifiers(file: string): string[] {
  const text = readFileSync(file, "utf8");
  const out: string[] = [];
  for (const m of text.matchAll(/(?:^|[\s;])(?:import|export)\s[^"';]*?\sfrom\s*["']([^"']+)["']/gm)) out.push(m[1]);
  for (const m of text.matchAll(/(?:^|[\s;])import\s*["']([^"']+)["']/gm)) out.push(m[1]);
  for (const m of text.matchAll(/(?:import|require)\(\s*["']([^"']+)["']\s*\)/g)) out.push(m[1]);
  return out;
}

/** A shared module's file, as Metro finds it; null when it isn't one. */
function resolveShared(spec: string, from: string): string | null {
  // Style sheets are reported by the test, not followed as code.
  if (/\.(css|scss|sass)$/.test(spec)) return null;
  let base: string;
  if (spec.startsWith("@/")) base = join(SHARED, spec.slice(2));
  else if (spec.startsWith(".") && from.startsWith(SHARED)) base = join(dirname(from), spec);
  else return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate === WEB_SUPABASE ? NATIVE_SUPABASE : candidate;
  }
  throw new Error(`${relative(ROOT, from)} imports "${spec}", which doesn't resolve`);
}

/** Browser globals a module reads while it loads: outside every function, and not under a `typeof` check. */
function loadTimeBrowserReads(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const guarded = (node: ts.Node): boolean => {
    for (let n: ts.Node | undefined = node; n; n = n.parent) {
      if (ts.isTypeOfExpression(n)) return true;
      const condition = ts.isIfStatement(n) ? n.expression : ts.isConditionalExpression(n) ? n.condition : ts.isBinaryExpression(n) ? n.left : null;
      if (condition && /typeof\s+(window|document|localStorage|sessionStorage|navigator)\b/.test(condition.getText(source))) return true;
    }
    return false;
  };
  const visit = (node: ts.Node, inFunction: boolean) => {
    const fn = ts.isFunctionLike(node) || ts.isClassDeclaration(node) || ts.isClassExpression(node);
    if (ts.isTypeNode(node) || ts.isImportDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
    if (!inFunction && ts.isIdentifier(node) && BROWSER_GLOBALS.has(node.text)) {
      const parent = node.parent;
      // A name that is only a property (`x.window`) or a key (`{ window: … }`) isn't the global.
      const isProperty = (ts.isPropertyAccessExpression(parent) && parent.name === node) || (ts.isPropertyAssignment(parent) && parent.name === node);
      if (!isProperty && !guarded(node)) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
        found.push(`${relative(ROOT, file)}:${line + 1} reads \`${node.text}\` while it loads`);
      }
    }
    ts.forEachChild(node, (child) => visit(child, inFunction || fn));
  };
  visit(source, false);
  return found;
}

/** The shared files the app runs, with the file that first brought each one in. */
function sharedClosure(): Map<string, string> {
  const reached = new Map<string, string>();
  const queue: string[] = [];
  for (const file of [...sourceFiles(join(APP, "src")), ...sourceFiles(join(APP, "app"))]) {
    for (const spec of specifiers(file)) {
      const target = spec.startsWith("@/") ? resolveShared(spec, file) : null;
      if (target && !reached.has(target)) {
        reached.set(target, relative(ROOT, file));
        queue.push(target);
      }
    }
  }
  while (queue.length) {
    const file = queue.shift()!;
    // The app's own client stands in for the web's; it is app code, not shared.
    if (file === NATIVE_SUPABASE) continue;
    for (const spec of specifiers(file)) {
      const target = resolveShared(spec, file);
      if (target && !reached.has(target)) {
        reached.set(target, relative(ROOT, file));
        queue.push(target);
      }
    }
  }
  reached.delete(NATIVE_SUPABASE);
  return reached;
}

test("the shared code the native app runs has nothing that only works on the web", () => {
  const closure = sharedClosure();
  // A sanity check on the walk itself: the app runs the store, Home's figures and the session controller.
  for (const expected of ["lib/store.ts", "lib/home.ts", "lib/account/session-controller.ts", "lib/notifications-source.ts"]) {
    assert.ok(closure.has(join(SHARED, expected)), `the walk should reach src/${expected}`);
  }
  const problems: string[] = [];
  for (const [file, via] of closure) {
    const name = relative(ROOT, file);
    const text = readFileSync(file, "utf8");
    if (/^\s*["']use server["']/m.test(text)) problems.push(`${name} (from ${via}) is a server action module`);
    for (const spec of specifiers(file)) {
      if (/\.(css|scss|sass)$/.test(spec)) problems.push(`${name} (from ${via}) imports a style sheet: ${spec}`);
      if (WEB_ONLY_PACKAGES.some((p) => p.test(spec))) problems.push(`${name} (from ${via}) imports ${spec}, which only works on the web`);
    }
    problems.push(...loadTimeBrowserReads(file).map((p) => `${p} (from ${via})`));
  }
  assert.deepEqual(problems, [], `\n${problems.join("\n")}`);
});
