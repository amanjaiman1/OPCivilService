/* ════════════════════════════════════════════════════════════════
   POPUP TEXT
   A paragraph's light formatting: **bold**, *italic*, lines starting
   with "- " (a list) or "1. " (a numbered list), and [a link](address).
   It becomes data, never HTML: each renderer makes text nodes from it,
   so nothing written in the Admin Center can run in a student's app.

   Links are kept only when the address is https:// on a real host, or
   one of the app's own pages from the action registry. Anything else
   ("javascript:", "data:", "//elsewhere", an address with quotes or
   spaces) stays as plain text, brackets and all.
   ════════════════════════════════════════════════════════════════ */

import { NAV_TARGETS } from "./actions";
import { isSafeExternalUrl } from "./links";

export { isSafeExternalUrl, normaliseLink } from "./links";

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "strong"; text: string }
  | { kind: "em"; text: string }
  | { kind: "link"; text: string; href: string; external: boolean };

export type TextBlock = { kind: "p"; lines: Inline[][] } | { kind: "ul" | "ol"; items: Inline[][] };

/** One of the app's own pages, by its path ("/roadmap"), for links inside text. */
function internalHref(v: string): string | null {
  const path = v.split("#")[0];
  return Object.values(NAV_TARGETS).some((t) => t.href === path) ? v : null;
}

const LINK = /\[([^\]\n]{1,80})\]\(([^)\s]{1,300})\)/g;

/** **bold**, *italic*, _italic_ and [links](…) within one line. */
export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  const push = (part: Inline) => {
    const last = out[out.length - 1];
    if (part.kind === "text" && last?.kind === "text") last.text += part.text;
    else if (part.text) out.push(part);
  };
  let last = 0;
  for (const m of line.matchAll(LINK)) {
    const at = m.index ?? 0;
    if (at > last) for (const p of emphasis(line.slice(last, at))) push(p);
    const href = m[2];
    if (isSafeExternalUrl(href)) push({ kind: "link", text: m[1], href, external: true });
    else if (href.startsWith("/") && internalHref(href)) push({ kind: "link", text: m[1], href, external: false });
    else push({ kind: "text", text: m[0] });
    last = at + m[0].length;
  }
  if (last < line.length) for (const p of emphasis(line.slice(last))) push(p);
  return out;
}

function emphasis(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ kind: "text", text: text.slice(last, at) });
    if (m[1] !== undefined) out.push({ kind: "strong", text: m[1] });
    else out.push({ kind: "em", text: m[2] ?? m[3] ?? "" });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

/** A paragraph block's text as paragraphs and lists. */
export function parseText(text: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  let i = 0;
  const bullet = /^\s*[-*•]\s+/;
  const numbered = /^\s*\d+[.)]\s+/;
  while (i < lines.length) {
    if (!lines[i].trim()) {
      i++;
      continue;
    }
    if (bullet.test(lines[i]) || numbered.test(lines[i])) {
      const kind = bullet.test(lines[i]) ? "ul" : "ol";
      const re = kind === "ul" ? bullet : numbered;
      const items: Inline[][] = [];
      while (i < lines.length && re.test(lines[i])) items.push(parseInline(lines[i++].replace(re, "")));
      blocks.push({ kind, items });
      continue;
    }
    const para: Inline[][] = [];
    while (i < lines.length && lines[i].trim() && !bullet.test(lines[i]) && !numbered.test(lines[i])) para.push(parseInline(lines[i++]));
    blocks.push({ kind: "p", lines: para });
  }
  return blocks;
}

/** The words without the marks: for previews, the list and character counts. */
export function plainText(text: string): string {
  return text
    .replace(LINK, "$1")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
