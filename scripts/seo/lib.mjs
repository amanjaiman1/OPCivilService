/* ════════════════════════════════════════════════════════════════
   SEO AUDIT: PARSING AND CHECKS
   Pure helpers used by scripts/seo-audit.mjs in all three modes (local
   build, preview deployment, production). HTML is read with a real
   parser (node-html-parser), not regular expressions. Nothing here
   makes a request; the caller fetches and passes the responses in.
   ════════════════════════════════════════════════════════════════ */

import { parse } from "node-html-parser";

/* ── Findings ──────────────────────────────────────────────────── */

/**
 * @typedef {"fail" | "warn" | "info"} Level
 * @typedef {{ level: Level, check: string, message: string, url?: string }} Finding
 */

export class Findings {
  constructor() {
    /** @type {Finding[]} */
    this.items = [];
    /** @type {Map<string, number>} checks that ran, and how many times */
    this.ran = new Map();
  }
  /** Notes that a check ran (so a clean report can say what it covered). */
  ranCheck(check) {
    this.ran.set(check, (this.ran.get(check) ?? 0) + 1);
  }
  fail(check, message, url) {
    this.ranCheck(check);
    this.items.push({ level: "fail", check, message, url });
  }
  warn(check, message, url) {
    this.ranCheck(check);
    this.items.push({ level: "warn", check, message, url });
  }
  info(check, message, url) {
    this.ranCheck(check);
    this.items.push({ level: "info", check, message, url });
  }
  count(level) {
    return this.items.filter((f) => f.level === level).length;
  }
}

/* ── HTML ──────────────────────────────────────────────────────── */

const GENERIC_ANCHORS = new Set(["click here", "here", "read more", "learn more", "more", "link", "this page"]);

/** Visible text of an element, without scripts, styles and noscript fallbacks. */
function textOf(el) {
  if (!el) return "";
  const clone = parse(el.toString());
  for (const junk of clone.querySelectorAll("script, style, noscript, template")) junk.remove();
  return clone.textContent.replace(/\s+/g, " ").trim();
}

const wordCount = (text) => (text ? text.split(" ").filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0);

/** Whether an element sits inside something hidden from assistive technology. */
function hiddenFromAT(el) {
  for (let n = el; n && n.tagName; n = n.parentNode) {
    if (n.getAttribute?.("aria-hidden") === "true" || n.getAttribute?.("aria-hidden") === "") return true;
    const role = n.getAttribute?.("role");
    if (role === "presentation" || role === "none") return true;
  }
  return false;
}

/**
 * Everything the audit needs from one HTML document.
 * @param {string} html
 */
export function analyseHtml(html) {
  const root = parse(html, { comment: false, blockTextElements: { script: true, style: true, noscript: true, pre: true } });
  const head = root.querySelector("head");
  const metaBy = (attr, value) =>
    root
      .querySelectorAll("meta")
      .find((m) => (m.getAttribute(attr) ?? "").toLowerCase() === value.toLowerCase())
      ?.getAttribute("content") ?? null;
  const links = root.querySelectorAll("link");
  const linkRel = (rel) => links.find((l) => (l.getAttribute("rel") ?? "").toLowerCase().split(/\s+/).includes(rel));

  const headings = root.querySelectorAll("h1, h2, h3, h4, h5, h6").map((h) => ({
    level: Number(h.tagName.slice(1)),
    text: textOf(h),
  }));

  const main = root.querySelector("main");
  const mainText = textOf(main ?? root.querySelector("body"));
  // Header and footer sit outside <main>; a link inside it is part of the page's own content.
  const inside = (el, container) => {
    for (let n = el; n; n = n.parentNode) if (n === container) return true;
    return false;
  };
  const navs = main ? main.querySelectorAll('nav[aria-label="Breadcrumb"]') : [];

  const anchors = root.querySelectorAll("a[href]").map((a) => {
    const img = a.querySelector("img[alt]");
    const name = (a.getAttribute("aria-label") ?? "").trim() || textOf(a) || (img?.getAttribute("alt") ?? "").trim();
    return {
      href: a.getAttribute("href") ?? "",
      text: name,
      rel: a.getAttribute("rel") ?? "",
      // In the page's content, and not just its breadcrumb trail.
      inContent: Boolean(main && inside(a, main) && !navs.some((nav) => inside(a, nav))),
    };
  });

  const images = root.querySelectorAll("img").map((img) => ({
    src: img.getAttribute("src") ?? "",
    alt: img.getAttribute("alt"),
    decorativeContext: hiddenFromAT(img),
    loading: img.getAttribute("loading"),
    fetchPriority: img.getAttribute("fetchpriority") ?? img.getAttribute("fetchPriority"),
  }));

  const scripts = root.querySelectorAll("script");
  const jsonLd = scripts
    .filter((s) => (s.getAttribute("type") ?? "").toLowerCase() === "application/ld+json")
    .map((s) => s.rawText);
  const scriptSrcs = scripts
    .filter((s) => s.getAttribute("src") && !s.hasAttribute("nomodule") && !s.hasAttribute("noModule"))
    .map((s) => s.getAttribute("src"));
  const preloads = links
    .filter((l) => (l.getAttribute("rel") ?? "").toLowerCase() === "preload")
    .map((l) => ({ as: (l.getAttribute("as") ?? "").toLowerCase(), href: l.getAttribute("href") ?? l.getAttribute("imagesrcset") ?? "" }));

  return {
    lang: root.querySelector("html")?.getAttribute("lang") ?? null,
    title: textOf(head?.querySelector("title")) || null,
    titleCount: head?.querySelectorAll("title").length ?? 0,
    description: metaBy("name", "description"),
    robots: [metaBy("name", "robots"), metaBy("name", "googlebot")].filter(Boolean).join(", ") || null,
    canonical: linkRel("canonical")?.getAttribute("href") ?? null,
    canonicalCount: links.filter((l) => (l.getAttribute("rel") ?? "").toLowerCase() === "canonical").length,
    og: {
      title: metaBy("property", "og:title"),
      description: metaBy("property", "og:description"),
      url: metaBy("property", "og:url"),
      image: metaBy("property", "og:image"),
      imageAlt: metaBy("property", "og:image:alt"),
      imageWidth: metaBy("property", "og:image:width"),
      imageHeight: metaBy("property", "og:image:height"),
      type: metaBy("property", "og:type"),
      siteName: metaBy("property", "og:site_name"),
      locale: metaBy("property", "og:locale"),
    },
    twitter: { card: metaBy("name", "twitter:card"), image: metaBy("name", "twitter:image"), title: metaBy("name", "twitter:title") },
    headings,
    h1: headings.filter((h) => h.level === 1),
    hasMain: Boolean(main),
    mainWords: wordCount(mainText),
    mainText,
    anchors,
    images,
    jsonLd,
    scriptSrcs,
    preloads,
  };
}

/* ── URLs ──────────────────────────────────────────────────────── */

/**
 * The canonical form of an internal link target, or null for anything that
 * isn't a page on the site (mailto:, another host, a file download).
 * @param {string} href
 * @param {string} base  the page the link is on
 * @param {string} site  the canonical origin
 */
export function internalTarget(href, base, site) {
  if (!href || /^(mailto:|tel:|javascript:|data:)/i.test(href)) return null;
  if (href.startsWith("#")) return null;
  let u;
  try {
    u = new URL(href, base);
  } catch {
    return null;
  }
  const s = new URL(site);
  const sameSite = u.host === s.host || u.host === `www.${s.host}` || `www.${u.host}` === s.host || u.origin === new URL(base).origin;
  if (!sameSite) return null;
  return { url: u, path: u.pathname, search: u.search, origin: u.origin };
}

/** Problems with how an internal link is written (it works, but isn't the canonical address). */
export function linkSpellingProblems(href, base, site) {
  const t = internalTarget(href, base, site);
  if (!t || !/^https?:/i.test(href)) return [];
  const out = [];
  const s = new URL(site);
  if (t.url.protocol !== s.protocol) out.push(`uses ${t.url.protocol.replace(":", "")}`);
  if (t.url.host !== s.host) out.push(`points at ${t.url.host}`);
  return out;
}

/* ── robots.txt ────────────────────────────────────────────────── */

/**
 * @param {string} body
 * @returns {{ groups: { agents: string[], allow: string[], disallow: string[] }[], sitemaps: string[], unknown: string[] }}
 */
export function parseRobots(body) {
  const groups = [];
  const sitemaps = [];
  const unknown = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) {
      unknown.push(raw);
      continue;
    }
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], allow: [], disallow: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === "sitemap") sitemaps.push(value);
    else if (key === "allow" && current) current.allow.push(value);
    else if (key === "disallow" && current) current.disallow.push(value);
    else if (key === "crawl-delay" || key === "host") continue;
    else unknown.push(raw);
  }
  return { groups, sitemaps, unknown };
}

/** Whether robots.txt lets the wildcard agent fetch a path (longest match wins; Allow wins ties). */
export function robotsAllows(robots, path, agent = "*") {
  const group = robots.groups.find((g) => g.agents.includes(agent.toLowerCase())) ?? robots.groups.find((g) => g.agents.includes("*"));
  if (!group) return true;
  const matches = (rule) => {
    if (rule === "") return false;
    const anchored = rule.endsWith("$");
    const pattern = rule
      .replace(/\$$/, "")
      .split("*")
      .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*");
    return new RegExp(`^${pattern}${anchored ? "$" : ""}`).test(path);
  };
  let best = { length: -1, allow: true };
  for (const rule of group.allow) if (matches(rule) && rule.length >= best.length) best = { length: rule.length, allow: true };
  for (const rule of group.disallow) if (matches(rule) && rule.length > best.length) best = { length: rule.length, allow: false };
  return best.allow;
}

/* ── sitemap.xml ───────────────────────────────────────────────── */

const W3C_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;

/**
 * Reads a sitemap and reports anything a search engine would reject.
 * @returns {{ entries: { loc: string, lastmod: string | null }[], problems: string[] }}
 */
export function parseSitemap(xml, now = new Date()) {
  const problems = [];
  if (!/^\s*<\?xml[^>]*\?>/.test(xml)) problems.push("does not start with an XML declaration");
  if (!/<urlset[^>]+xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/.test(xml)) problems.push("<urlset> lacks the sitemaps.org namespace");
  if (/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-f]+;)/i.test(xml)) problems.push("contains an unescaped &");
  const opens = (xml.match(/<url>/g) ?? []).length;
  const closes = (xml.match(/<\/url>/g) ?? []).length;
  if (opens !== closes) problems.push(`has ${opens} <url> and ${closes} </url>`);
  const entries = [];
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = /<loc>([^<]*)<\/loc>/.exec(m[1])?.[1]?.trim() ?? "";
    const lastmod = /<lastmod>([^<]*)<\/lastmod>/.exec(m[1])?.[1]?.trim() ?? null;
    if (!loc) problems.push("an entry has no <loc>");
    if (lastmod !== null) {
      if (!W3C_DATE.test(lastmod)) problems.push(`lastmod "${lastmod}" for ${loc} is not a W3C date`);
      else if (Date.parse(lastmod.length === 10 ? `${lastmod}T00:00:00Z` : lastmod) > now.getTime() + 60_000) {
        problems.push(`lastmod ${lastmod} for ${loc} is in the future`);
      }
    }
    entries.push({ loc: loc.replace(/&amp;/g, "&"), lastmod });
  }
  if (entries.length > 50_000) problems.push(`lists ${entries.length} URLs; the limit is 50,000 per file`);
  if (Buffer.byteLength(xml) > 50 * 1024 * 1024) problems.push("is larger than 50 MB uncompressed");
  const seen = new Set();
  for (const e of entries) {
    if (seen.has(e.loc)) problems.push(`lists ${e.loc} twice`);
    seen.add(e.loc);
  }
  return { entries, problems };
}

/* ── Structured data ───────────────────────────────────────────── */

/** Every node in the page's JSON-LD blocks, flattened out of @graph. */
export function jsonLdNodes(blocks, findings, url) {
  const nodes = [];
  for (const raw of blocks) {
    if (/<\/script/i.test(raw) || raw.includes("<")) findings.warn("structured-data", "a JSON-LD block contains a raw '<'; escape it as \\u003c", url);
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      findings.fail("structured-data", "a JSON-LD block does not parse", url);
      continue;
    }
    for (const top of Array.isArray(data) ? data : [data]) {
      if (!top || typeof top !== "object") continue;
      if (top["@context"] && !/^https?:\/\/schema\.org\/?$/.test(String(top["@context"]))) {
        findings.warn("structured-data", `unexpected @context ${top["@context"]}`, url);
      }
      const list = Array.isArray(top["@graph"]) ? top["@graph"] : [top];
      for (const n of list) if (n && typeof n === "object") nodes.push(n);
    }
  }
  return nodes;
}

const typesOf = (n) => (Array.isArray(n["@type"]) ? n["@type"] : [n["@type"]]).filter(Boolean);
export const hasType = (nodes, type) => nodes.some((n) => typesOf(n).includes(type));
export const nodesOfType = (nodes, type) => nodes.filter((n) => typesOf(n).includes(type));

/** Every URL-valued property in a node tree, with where it was found. */
export function urlsIn(node, path = "") {
  const out = [];
  const URL_KEYS = new Set(["@id", "url", "item", "mainEntityOfPage", "contentUrl", "thumbnailUrl", "image", "logo", "screenshot", "sameAs", "embedUrl"]);
  const visit = (v, key, at) => {
    if (typeof v === "string") {
      if (URL_KEYS.has(key) && (/^https?:\/\//.test(v) || v.startsWith("/"))) out.push({ at, value: v });
    } else if (Array.isArray(v)) v.forEach((x, i) => visit(x, key, `${at}[${i}]`));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) visit(x, k, at ? `${at}.${k}` : k);
  };
  visit(node, "", path);
  return out;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;
/** YouTube's privacy-enhanced player for one video: the only off-site address a VideoObject may name. */
const YOUTUBE_EMBED = /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}$/;

/**
 * Checks the structured data one page carries against what that kind of
 * page should say, and against the visible page.
 */
export function checkStructuredData({ nodes, page, expected, site, findings, now = new Date() }) {
  const url = expected.url;
  const check = "structured-data";
  findings.ranCheck(check);
  if (!nodes.length) {
    findings.fail(check, "no JSON-LD", url);
    return;
  }
  for (const n of nodes) {
    if (!n["@type"]) findings.fail(check, "a node has no @type", url);
    for (const u of urlsIn(n)) {
      if (!/^https:\/\//.test(u.value) && !/^http:\/\/localhost/.test(u.value)) findings.fail(check, `${u.at} is not an absolute https URL: ${u.value}`, url);
      else if (u.at.startsWith("sameAs")) continue;
      // A video's player may be YouTube's privacy-enhanced embed, and only that.
      else if (u.at === "embedUrl" && YOUTUBE_EMBED.test(u.value)) continue;
      else if (!u.value.startsWith(site)) findings.fail(check, `${u.at} points off the canonical origin: ${u.value}`, url);
    }
  }
  // Sitewide entities.
  const org = nodesOfType(nodes, "Organization")[0];
  const website = nodesOfType(nodes, "WebSite")[0];
  if (!org) findings.fail(check, "no Organization node", url);
  else {
    if (org["@id"] !== `${site}/#organization`) findings.fail(check, `Organization @id is ${org["@id"]}`, url);
    if (!org.name || !org.url || !org.logo) findings.fail(check, "Organization lacks name, url or logo", url);
  }
  if (!website) findings.fail(check, "no WebSite node", url);
  else {
    if (website["@id"] !== `${site}/#website`) findings.fail(check, `WebSite @id is ${website["@id"]}`, url);
    if (website.url !== `${site}/`) findings.fail(check, `WebSite url is ${website.url}, expected ${site}/`, url);
    if (!website.name) findings.fail(check, "WebSite has no name", url);
  }
  // Breadcrumbs on every inner page, ending at the page itself.
  const crumbs = nodesOfType(nodes, "BreadcrumbList")[0];
  if (expected.kind !== "home") {
    if (!crumbs) findings.fail(check, "no BreadcrumbList", url);
    else {
      const items = crumbs.itemListElement ?? [];
      if (!items.length) findings.fail(check, "BreadcrumbList is empty", url);
      items.forEach((it, i) => {
        if (it.position !== i + 1) findings.fail(check, `breadcrumb ${i + 1} has position ${it.position}`, url);
        if (!it.name || !it.item) findings.fail(check, `breadcrumb ${i + 1} lacks name or item`, url);
      });
      if (items[0]?.item !== `${site}/`) findings.fail(check, `first breadcrumb is ${items[0]?.item}, expected the home page`, url);
      if (items.at(-1)?.item !== url) findings.fail(check, `last breadcrumb is ${items.at(-1)?.item}, expected ${url}`, url);
    }
  }
  // Home: the product, and the film.
  if (expected.kind === "home") {
    const app = nodesOfType(nodes, "WebApplication")[0];
    if (!app) findings.fail(check, "home page has no WebApplication", url);
    else {
      if (app.offers?.price !== "0" || !app.offers?.priceCurrency) findings.fail(check, "WebApplication offers must state price 0 with a currency", url);
      if (app.aggregateRating || app.review) findings.fail(check, "the home page must not carry ratings or reviews", url);
    }
    for (const v of nodesOfType(nodes, "VideoObject")) {
      for (const k of ["name", "description", "thumbnailUrl", "uploadDate"]) {
        if (!v[k]) findings.fail(check, `VideoObject lacks ${k}`, url);
      }
      // The file itself, or the player it plays in (a YouTube film has only the player).
      if (!v.contentUrl && !v.embedUrl) findings.fail(check, "VideoObject lacks contentUrl or embedUrl", url);
      if (v.uploadDate && !ISO_DATE.test(v.uploadDate)) findings.fail(check, `VideoObject uploadDate ${v.uploadDate} is not ISO 8601`, url);
    }
  }
  // Guides: the article, matching what the page shows.
  if (expected.kind === "post") {
    const post = nodesOfType(nodes, "BlogPosting")[0] ?? nodesOfType(nodes, "Article")[0];
    if (!post) findings.fail(check, "guide has no BlogPosting", url);
    else {
      for (const k of ["headline", "datePublished", "dateModified", "image", "author", "publisher", "mainEntityOfPage"]) {
        if (!post[k]) findings.fail(check, `BlogPosting lacks ${k}`, url);
      }
      const h1 = page.h1[0]?.text;
      if (h1 && post.headline !== h1) findings.fail(check, `BlogPosting headline "${post.headline}" differs from the H1 "${h1}"`, url);
      for (const k of ["datePublished", "dateModified"]) {
        if (post[k] && !ISO_DATE.test(post[k])) findings.fail(check, `${k} ${post[k]} is not ISO 8601`, url);
        if (post[k] && Date.parse(post[k]) > now.getTime()) findings.fail(check, `${k} ${post[k]} is in the future`, url);
      }
      if (post.dateModified && post.datePublished && post.dateModified < post.datePublished) findings.fail(check, "dateModified is before datePublished", url);
      if (post.mainEntityOfPage && post.mainEntityOfPage !== url) findings.fail(check, `mainEntityOfPage is ${post.mainEntityOfPage}`, url);
      if (post.datePublished && !page.mainText.includes(new Date(`${post.datePublished.slice(0, 10)}T00:00:00Z`).getUTCFullYear().toString())) {
        findings.warn(check, "the publication year isn't visible on the page", url);
      }
    }
  }
  // A profile page (the Creator page): its main entity is a Person on the
  // page, named in the H1, with https profile links and no private contact
  // details (Google's profile page guidelines).
  for (const profile of nodesOfType(nodes, "ProfilePage")) {
    const ref = profile.mainEntity?.["@id"];
    const person = ref ? nodes.find((n) => n["@id"] === ref) : profile.mainEntity;
    if (!person) {
      findings.fail(check, "ProfilePage mainEntity does not resolve to a node on the page", url);
      continue;
    }
    if (!typesOf(person).some((t) => t === "Person" || t === "Organization")) findings.fail(check, "ProfilePage mainEntity is not a Person or Organization", url);
    if (!person.name) findings.fail(check, "the profile's Person has no name", url);
    const h1 = page.h1[0]?.text;
    if (person.name && h1 && !h1.includes(person.name)) findings.fail(check, `the profile's name "${person.name}" is not in the H1 "${h1}"`, url);
    if (profile.url && profile.url !== url) findings.fail(check, `ProfilePage url is ${profile.url}, expected ${url}`, url);
    for (const k of ["dateCreated", "dateModified"]) {
      if (profile[k] && !ISO_DATE.test(profile[k])) findings.fail(check, `ProfilePage ${k} ${profile[k]} is not ISO 8601`, url);
    }
    for (const s of [].concat(person.sameAs ?? [])) if (!/^https:\/\//.test(s)) findings.fail(check, `sameAs ${s} is not an https URL`, url);
    for (const k of ["email", "telephone", "address"]) if (person[k]) findings.fail(check, `the profile's Person publishes ${k}`, url);
  }
  // Reviews only where reviews are shown, and ratings in range.
  const reviewed = [...nodesOfType(nodes, "Review"), ...nodes.flatMap((n) => (Array.isArray(n.review) ? n.review : []))];
  if (reviewed.length && !/\/reviews(\/|$)/.test(new URL(url).pathname)) findings.fail(check, "review markup outside the reviews pages", url);
  for (const r of reviewed) {
    const v = Number(r.reviewRating?.ratingValue);
    if (!(v >= 1 && v <= 5)) findings.fail(check, `a review's rating is ${r.reviewRating?.ratingValue}`, url);
    if (!r.author?.name) findings.fail(check, "a review has no author name", url);
  }
  for (const n of nodes) {
    if (n.aggregateRating) {
      const a = n.aggregateRating;
      if (!(Number(a.ratingValue) >= 1 && Number(a.ratingValue) <= 5) || !(Number(a.reviewCount) >= 1)) findings.fail(check, "aggregateRating is out of range", url);
    }
  }
  if (hasType(nodes, "FAQPage")) findings.warn(check, "FAQPage markup: Google no longer shows FAQ rich results for this kind of site", url);
}

/* ── Link graph ────────────────────────────────────────────────── */

/**
 * Click depth from the home page, and incoming and outgoing links, over the
 * links in the server-rendered HTML only (what a crawler sees first).
 * @param {Map<string, Set<string>>} edges path → paths it links to
 */
export function linkGraph(edges, start = "/") {
  const depth = new Map([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    const at = queue.shift();
    for (const next of edges.get(at) ?? []) {
      if (!depth.has(next)) {
        depth.set(next, depth.get(at) + 1);
        queue.push(next);
      }
    }
  }
  const incoming = new Map();
  for (const [from, tos] of edges) for (const to of tos) if (to !== from) incoming.set(to, (incoming.get(to) ?? 0) + 1);
  return { depth, incoming };
}
