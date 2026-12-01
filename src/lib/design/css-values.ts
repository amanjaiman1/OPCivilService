/* ════════════════════════════════════════════════════════════════
   CSS VALUES, WITHOUT A BROWSER
   The web's design values live in CSS custom properties. The native app
   can't read CSS, so these helpers do what a browser does with them:
   substitute var(), work out calc() and color-mix(), and rewrite colours
   in the comma syntax every React Native version reads. The token
   generator (scripts/design/extract-tokens.mjs) uses them at build time;
   the native app uses them at run time for material recipes.
   Pure functions, no DOM, no dependencies.
   ════════════════════════════════════════════════════════════════ */

export type CssVariables = Readonly<Record<string, string>>;

/** Splits `a, b, c` on top-level commas only, so `rgb(1, 2, 3), x` stays two items. */
export function splitTopLevel(value: string, separator = ","): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
    else if (ch === separator && depth === 0) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts.filter((p) => p.length > 0);
}

/** The index of the parenthesis that closes the one at `open`, or -1. */
function closingParen(value: string, open: number): number {
  let depth = 0;
  for (let i = open; i < value.length; i += 1) {
    if (value[i] === "(") depth += 1;
    else if (value[i] === ")") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Replaces every `name(...)` call, left to right, with `fn(inner)`. With
 * `nested`, calls inside the arguments are replaced first (for calc() and
 * color-mix()); without it the arguments are passed as written (for var(),
 * whose fallback must only be read when the variable is missing).
 * Returns null if `fn` does, or if a parenthesis never closes.
 */
function replaceCalls(
  value: string,
  name: string,
  fn: (inner: string) => string | null,
  nested = true,
): string | null {
  const re = new RegExp(`(^|[^a-zA-Z0-9-])(?:${name})\\(`, "g");
  let out = "";
  let i = 0;
  for (;;) {
    re.lastIndex = i;
    const match = re.exec(value);
    if (!match) return out + value.slice(i);
    const start = match.index + match[1].length;
    const open = match.index + match[0].length - 1;
    const close = closingParen(value, open);
    if (close < 0) return null;
    const rawInner = value.slice(open + 1, close);
    const inner = nested ? replaceCalls(rawInner, name, fn, true) : rawInner;
    if (inner === null) return null;
    const replaced = fn(inner);
    if (replaced === null) return null;
    out += value.slice(i, start) + replaced;
    i = close + 1;
  }
}

/**
 * Substitutes `var(--name, fallback)` from `vars`, as a browser does at
 * computed-value time. Returns null when a variable is missing with no
 * fallback (the browser's "guaranteed-invalid" value).
 */
export function substituteVars(value: string, vars: CssVariables, seen: ReadonlySet<string> = new Set()): string | null {
  return replaceCalls(
    value,
    "var",
    (inner) => {
      const comma = inner.indexOf(",");
      const name = (comma < 0 ? inner : inner.slice(0, comma)).trim();
      const fallback = comma < 0 ? undefined : inner.slice(comma + 1).trim();
      // A variable that refers back to itself is invalid, as in a browser.
      if (!seen.has(name)) {
        const raw = vars[name];
        if (raw !== undefined) {
          const resolved = substituteVars(raw, vars, new Set(seen).add(name));
          if (resolved !== null) return resolved;
        }
      }
      if (fallback === undefined) return null;
      return substituteVars(fallback, vars, seen);
    },
    false,
  );
}

/** Lengths in a value: rem becomes px (16px root), so React Native can read them. */
export function remToPx(value: string): string {
  return value.replace(/(-?\d*\.?\d+)rem\b/g, (_, n: string) => `${round(parseFloat(n) * 16, 3)}px`);
}

function round(n: number, places: number): number {
  const f = 10 ** places;
  return Math.round(n * f) / f;
}

/** Works out `calc()` when every term is a plain number or the same unit. Otherwise leaves it. */
export function evaluateCalc(value: string): string {
  return (
    replaceCalls(value, "calc", (inner) => {
      const unitMatch = inner.match(/[a-z%]+/gi)?.filter((u) => u !== "e") ?? [];
      const units = new Set(unitMatch);
      if (units.size > 1) return `calc(${inner})`;
      const unit = units.size === 1 ? [...units][0] : "";
      const expr = inner.replace(new RegExp(unit ? `(\\d)${unit}` : "$^", "g"), "$1");
      if (!/^[\d\s.+\-*/()]+$/.test(expr)) return `calc(${inner})`;
      const result = evaluateArithmetic(expr);
      return result === null ? `calc(${inner})` : `${round(result, 4)}${unit}`;
    }) ?? value
  );
}

/** A small recursive-descent evaluator for + - * / and parentheses. */
function evaluateArithmetic(expr: string): number | null {
  const tokens = expr.match(/\d*\.?\d+|[+\-*/()]/g);
  if (!tokens) return null;
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  const factor = (): number | null => {
    const t = next();
    if (t === "(") {
      const v = sum();
      if (next() !== ")") return null;
      return v;
    }
    if (t === "-") {
      const v = factor();
      return v === null ? null : -v;
    }
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  };
  const product = (): number | null => {
    let v = factor();
    while (v !== null && (peek() === "*" || peek() === "/")) {
      const op = next();
      const r = factor();
      if (r === null) return null;
      v = op === "*" ? v * r : v / r;
    }
    return v;
  };
  const sum = (): number | null => {
    let v = product();
    while (v !== null && (peek() === "+" || peek() === "-")) {
      const op = next();
      const r = product();
      if (r === null) return null;
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  const value = sum();
  return i === tokens.length ? value : null;
}

export interface Rgba { r: number; g: number; b: number; a: number }

const NAMED: Record<string, Rgba> = {
  transparent: { r: 0, g: 0, b: 0, a: 0 },
  white: { r: 255, g: 255, b: 255, a: 1 },
  black: { r: 0, g: 0, b: 0, a: 1 },
};

/** Reads one colour: hex, rgb()/rgba() in either syntax, or a few names. */
export function parseColor(value: string): Rgba | null {
  const v = value.trim().toLowerCase();
  if (NAMED[v]) return { ...NAMED[v] };
  const hex = v.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    const h = hex[1];
    const full = h.length <= 4 ? h.split("").map((c) => c + c).join("") : h;
    if (full.length !== 6 && full.length !== 8) return null;
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
      a: full.length === 8 ? round(parseInt(full.slice(6, 8), 16) / 255, 4) : 1,
    };
  }
  const fn = v.match(/^rgba?\((.*)\)$/);
  if (!fn) return null;
  const body = fn[1].trim();
  let channels: string[];
  let alpha = "1";
  if (body.includes(",")) {
    channels = body.split(",").map((s) => s.trim());
    if (channels.length === 4) alpha = channels.pop() as string;
  } else {
    const [rgb, a] = body.split("/").map((s) => s.trim());
    channels = rgb.split(/\s+/);
    if (a !== undefined) alpha = a;
  }
  if (channels.length !== 3) return null;
  const nums = channels.map((c) => (c.endsWith("%") ? (parseFloat(c) / 100) * 255 : parseFloat(c)));
  const a = alpha.endsWith("%") ? parseFloat(alpha) / 100 : parseFloat(alpha);
  if ([...nums, a].some((n) => !Number.isFinite(n))) return null;
  return { r: nums[0], g: nums[1], b: nums[2], a };
}

/** A colour in the comma syntax: `rgb(r, g, b)` when opaque, `rgba(r, g, b, a)` otherwise. */
export function formatColor({ r, g, b, a }: Rgba): string {
  const c = (n: number) => round(Math.min(255, Math.max(0, n)), 2);
  const alpha = round(Math.min(1, Math.max(0, a)), 4);
  return alpha === 1 ? `rgb(${c(r)}, ${c(g)}, ${c(b)})` : `rgba(${c(r)}, ${c(g)}, ${c(b)}, ${alpha})`;
}

/**
 * `color-mix(in srgb, A p%, B q%)` by CSS Color 5: premultiplied sRGB,
 * percentages normalised, and an alpha multiplier when they add up to less
 * than 100%.
 */
export function colorMix(inner: string): string | null {
  const parts = splitTopLevel(inner);
  if (parts.length !== 3 || parts[0].replace(/\s+/g, " ") !== "in srgb") return null;
  const read = (part: string) => {
    const m = part.match(/^(.*?)(?:\s+(-?\d*\.?\d+)%)?$/s);
    if (!m) return null;
    const color = parseColor(normalizeColorSyntax(m[1].trim()));
    return color ? { color, p: m[2] === undefined ? undefined : parseFloat(m[2]) } : null;
  };
  const a = read(parts[1]);
  const b = read(parts[2]);
  if (!a || !b) return null;
  let p1 = a.p;
  let p2 = b.p;
  if (p1 === undefined && p2 === undefined) { p1 = 50; p2 = 50; }
  else if (p1 === undefined) p1 = 100 - (p2 as number);
  else if (p2 === undefined) p2 = 100 - p1;
  const total = (p1 as number) + (p2 as number);
  if (total <= 0) return null;
  const multiplier = total < 100 ? total / 100 : 1;
  const w1 = (p1 as number) / total;
  const w2 = (p2 as number) / total;
  const alpha = a.color.a * w1 + b.color.a * w2;
  const channel = (k: "r" | "g" | "b") =>
    alpha === 0 ? 0 : (a.color[k] * a.color.a * w1 + b.color[k] * b.color.a * w2) / alpha;
  return formatColor({ r: channel("r"), g: channel("g"), b: channel("b"), a: alpha * multiplier });
}

/** Rewrites every rgb()/rgba() and #rgba/#rrggbbaa in a value to the comma syntax. */
export function normalizeColorSyntax(value: string): string {
  const withFns =
    replaceCalls(value, "rgba?", (inner) => {
      const parsed = parseColor(`rgb(${evaluateCalc(inner)})`);
      return parsed ? formatColor(parsed) : `rgb(${inner})`;
    }) ?? value;
  return withFns.replace(/#([0-9a-fA-F]{4}|[0-9a-fA-F]{8})\b/g, (m) => {
    const parsed = parseColor(m);
    return parsed ? formatColor(parsed) : m;
  });
}

/**
 * The full pipeline for one value: var() substitution, rem to px, calc(),
 * colour syntax, then color-mix(). Returns null when the browser would
 * treat the value as invalid.
 */
export function resolveCssValue(value: string, vars: CssVariables): string | null {
  const substituted = substituteVars(value, vars);
  if (substituted === null) return null;
  const units = remToPx(substituted);
  const calculated = evaluateCalc(units);
  const colors = normalizeColorSyntax(calculated);
  const mixed = replaceCalls(colors, "color-mix", (inner) => colorMix(inner));
  if (mixed === null) return null;
  return mixed.replace(/\s+/g, " ").trim();
}

/** `22 49 71` (an RGB triplet token) with an alpha, as React Native reads it. */
export function tripletColor(triplet: string, alpha = 1): string {
  const parts = triplet.trim().split(/\s+/).map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    throw new Error(`Not an RGB triplet: "${triplet}"`);
  }
  return formatColor({ r: parts[0], g: parts[1], b: parts[2], a: alpha });
}

/** `blur(18px) saturate(1.4)` as numbers, for a native blur view. */
export function parseBackdropFilter(value: string | null | undefined): { blur: number; saturate: number } | null {
  if (!value || value.trim() === "none") return null;
  const blur = value.match(/blur\(\s*(-?\d*\.?\d+)px\s*\)/);
  const saturate = value.match(/saturate\(\s*(-?\d*\.?\d+)(%?)\s*\)/);
  const s = saturate ? parseFloat(saturate[1]) / (saturate[2] === "%" ? 100 : 1) : 1;
  return { blur: blur ? parseFloat(blur[1]) : 0, saturate: s };
}
