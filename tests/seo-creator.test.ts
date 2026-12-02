import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { CREATOR, CREATOR_INTRODUCTION, CREATOR_PAGE, CREATOR_SAME_AS } from "@/content/creator";
import { PAGES } from "@/lib/seo/pages";
import { absoluteUrl } from "@/lib/seo/config";
import { fullTitle, pageMetadata } from "@/lib/seo/metadata";
import { sitemapEntries } from "@/lib/seo/sitemap";
import { socialImageFor } from "@/lib/seo/social-cards";
import { APP_ID, PERSON_ID, PROFILE_ID, WEBSITE_ID, breadcrumbList, creatorProfileGraph, siteGraph, softwareApplication } from "@/lib/seo/schema";
import { FOOTER_COLUMNS } from "@/components/marketing/site-footer";
import { Findings, checkStructuredData, jsonLdNodes } from "../scripts/seo/lib.mjs";

/* The Creator page (/creator): a distinct, accurate identity for Aman
   Jaiman, the software engineer who created DoOrDie. Its registry entry,
   metadata, sitemap entry, structured data, social card, portrait and the
   links to it, and that nothing private about him is published. */

type Node = Record<string, unknown>;
const page = PAGES.creator;
const publicFile = (p: string) => join(process.cwd(), "public", p.replace(/^\//, ""));
const graph = () => (creatorProfileGraph()["@graph"] as Node[]);
const node = (type: string) => graph().find((n) => n["@type"] === type) as Node;

test("the page is registered once, with its own title, description and keyword", () => {
  assert.equal(page.path, "/creator");
  assert.equal(page.kind, "company");
  assert.equal(page.primaryKeyword, "Aman Jaiman");
  // The title names DoOrDie already: no " | DoOrDie" suffix, and DoOrDie once.
  assert.equal(fullTitle(page), "Aman Jaiman — Software Engineer & Creator of DoOrDie");
  assert.ok(fullTitle(page).length <= 65);
  assert.ok(page.description.length >= 70 && page.description.length <= 175, `${page.description.length} characters`);
  assert.match(page.description, /^Meet Aman Jaiman, the software engineer and creator of DoOrDie/);
});

test("metadata: self-referencing canonical, profile Open Graph, X card, its own social image", () => {
  const meta = pageMetadata(page, {
    type: "profile",
    profile: { firstName: CREATOR.givenName, lastName: CREATOR.familyName },
    authors: [{ name: CREATOR.name, url: absoluteUrl(page.path) }],
  });
  assert.equal((meta.alternates as { canonical: string }).canonical, "/creator");
  const og = meta.openGraph as Record<string, unknown>;
  assert.equal(og.type, "profile");
  assert.equal(og.url, "/creator");
  assert.equal(og.title, "Meet Aman Jaiman — The Mind Behind DoOrDie");
  assert.match(String(og.description), /^Discover the software engineer behind DoOrDie/);
  assert.equal(og.firstName, "Aman");
  assert.equal(og.lastName, "Jaiman");
  const [image] = og.images as { url: string; width: number; height: number; alt: string }[];
  assert.deepEqual([image.url, image.width, image.height], ["/creator/og-creator.png", 1200, 630]);
  assert.match(image.alt, /Aman Jaiman/);
  const twitter = meta.twitter as Record<string, unknown>;
  assert.equal(twitter.card, "summary_large_image");
  assert.equal(twitter.title, og.title);
  assert.deepEqual(meta.authors, [{ name: "Aman Jaiman", url: absoluteUrl("/creator") }]);
  // Robots are the root layout's: indexable in production, noindex on previews.
  assert.equal(meta.robots, undefined);
  // The search result keeps the page's own title; only the shared link reads differently.
  assert.equal((meta.title as { absolute: string }).absolute, fullTitle(page));
});

test("the page itself does not override robots, so preview deployments stay noindex", () => {
  const source = readFileSync(join(process.cwd(), "src", "app", "(marketing)", "creator", "page.tsx"), "utf8");
  assert.ok(!/\brobots\s*:/.test(source), "the Creator page must inherit robots from the root layout");
  assert.ok(!/from\s+["'][^"']*(supabase|public-content)[^"']*["']/i.test(source), "the Creator page must not depend on the database");
  assert.ok(!/export const (dynamic|revalidate)/.test(source), "the Creator page is static");
});

test("the sitemap lists the canonical address with the page's recorded date", () => {
  const entries = sitemapEntries({ changelog: [], changelogKnownEmpty: false, reviews: [], now: new Date("2026-12-03T00:00:00Z") });
  const entry = entries.find((e) => e.url === absoluteUrl("/creator"));
  assert.deepEqual(entry, { url: absoluteUrl("/creator"), lastModified: page.updated });
});

test("ProfilePage: its main entity is the Person, by a stable @id", () => {
  const profile = node("ProfilePage");
  assert.equal(profile["@id"], absoluteUrl("/creator#profile"));
  assert.equal(profile["@id"], PROFILE_ID);
  assert.equal(profile.url, absoluteUrl("/creator"));
  assert.equal(profile.name, fullTitle(page));
  assert.deepEqual(profile.mainEntity, { "@id": PERSON_ID });
  assert.deepEqual(profile.isPartOf, { "@id": WEBSITE_ID });
  for (const k of ["dateCreated", "dateModified"]) assert.match(String(profile[k]), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(profile.dateModified, page.updated);
  assert.ok(String(profile.dateCreated) <= String(profile.dateModified));
});

test("Person: the verified identity, exactly the two verified profiles, nothing private", () => {
  const person = node("Person");
  assert.equal(person["@id"], absoluteUrl("/creator#person"));
  assert.equal(person.name, "Aman Jaiman");
  assert.equal(person.jobTitle, "Software Engineer");
  assert.equal(person.description, "Software engineer and creator of DoOrDie.");
  assert.equal(person.alternateName, "amanjaiman1");
  assert.equal(person.url, absoluteUrl("/creator"));
  assert.deepEqual(person.sameAs, ["https://in.linkedin.com/in/aman-jaiman", "https://github.com/amanjaiman1"]);
  assert.deepEqual(CREATOR_SAME_AS, person.sameAs);
  assert.deepEqual(person.alumniOf, { "@type": "CollegeOrUniversity", name: "Lovely Professional University" });
  assert.deepEqual(person.knowsAbout, CREATOR_PAGE.engineer.focus.map((f) => f.name));
  for (const key of ["email", "telephone", "address", "homeLocation", "birthDate", "nationality", "worksFor", "founder", "award", "hasCredential", "gender"]) {
    assert.equal(person[key], undefined, `Person must not publish ${key}`);
  }
  const images = person.image as string[];
  assert.equal(images.length, 3);
  for (const url of images) {
    assert.ok(url.startsWith(absoluteUrl("/creator/")), url);
    assert.ok(existsSync(publicFile(new URL(url).pathname)), `missing ${url}`);
  }
});

test("one Person, defined only on the Creator page; DoOrDie links to it as its creator", () => {
  assert.equal(graph().filter((n) => n["@type"] === "Person").length, 1);
  const app = softwareApplication(["x"]);
  assert.equal(app["@id"], APP_ID);
  assert.deepEqual(app.creator, { "@type": "Person", "@id": PERSON_ID, name: CREATOR.name, url: absoluteUrl("/creator") });
  // Not a founder of a company: DoOrDie is an independent project.
  assert.equal(app.founder, undefined);
  const site = siteGraph()["@graph"] as Node[];
  for (const n of site) {
    assert.equal(n.founder, undefined);
    assert.notEqual(n["@type"], "Person");
  }
  // The brand's own profiles stay separate from his.
  const org = site.find((n) => n["@type"] === "Organization") as Node;
  for (const url of CREATOR_SAME_AS) assert.ok(!([] as unknown[]).concat(org.sameAs ?? []).includes(url));
});

test("the page's structured data passes the SEO audit's checks", () => {
  const blocks = [creatorProfileGraph(), breadcrumbList([{ name: "Home", path: "/" }, { name: CREATOR.name, path: page.path }]), siteGraph()].map((b) => JSON.stringify(b));
  const findings = new Findings();
  const url = absoluteUrl(page.path);
  const nodes = jsonLdNodes(blocks, findings, url);
  checkStructuredData({
    nodes,
    page: { h1: [{ text: CREATOR.name }], mainText: "" },
    expected: { url, kind: "company" },
    site: new URL(absoluteUrl("/")).origin,
    findings,
  });
  assert.deepEqual(findings.items.filter((f: { level: string }) => f.level === "fail"), []);
});

test("the audit catches a profile whose Person isn't the H1 or publishes an email address", () => {
  const url = absoluteUrl(page.path);
  const broken = creatorProfileGraph();
  (broken["@graph"] as Node[])[1] = { ...(broken["@graph"] as Node[])[1], email: "someone@example.com" };
  const findings = new Findings();
  const nodes = jsonLdNodes([JSON.stringify(broken), JSON.stringify(siteGraph())], findings, url);
  checkStructuredData({ nodes, page: { h1: [{ text: "Somebody else" }], mainText: "" }, expected: { url, kind: "home" }, site: new URL(absoluteUrl("/")).origin, findings });
  const fails = findings.items.filter((f: { level: string }) => f.level === "fail").map((f: { message: string }) => f.message).join("\n");
  assert.match(fails, /not in the H1/);
  assert.match(fails, /publishes email/);
});

test("the footer, About and the home page link to the Creator page", () => {
  const column = FOOTER_COLUMNS.find((c) => c.title === "DoOrDie");
  assert.ok(column?.links.some((l) => l.href === "/creator" && l.label === "Meet the Creator"));
  const src = (...p: string[]) => readFileSync(join(process.cwd(), "src", ...p), "utf8");
  assert.match(src("app", "(marketing)", "about", "page.tsx"), /<CreatorIntroCard \/>/);
  const card = src("components", "marketing", "creator-credit.tsx");
  assert.match(card, /href=\{PAGES\.creator\.path\}/);
  assert.match(card, /Meet \{CREATOR\.name\}/);
  // The home page introduces him right after how DoOrDie works, and sends readers to his page.
  const home = src("app", "(marketing)", "page.tsx");
  assert.match(home, /<CreatorIntroduction \/>/);
  assert.ok(home.indexOf("<ConnectedSystem />") >= 0 && home.indexOf("<ConnectedSystem />") < home.indexOf("<CreatorIntroduction />"), "the introduction follows how DoOrDie works");
  const intro = src("components", "marketing", "home", "creator-introduction.tsx");
  assert.match(intro, /href=\{PAGES\.creator\.path\}/);
  assert.match(intro, /href=\{CREATOR\.linkedin\.href\}/);
  assert.match(intro, /\{CREATOR\.name\}/);
  assert.match(intro, /CREATOR\.designation/);
  assert.equal(CREATOR_INTRODUCTION.meet, "Meet the creator");
  // One biography, on his page: the home page's is three sentences from the same registry.
  assert.ok(CREATOR_INTRODUCTION.body.split(/(?<=\.)\s/).length <= 3);
  assert.ok(CREATOR_INTRODUCTION.body.includes(CREATOR.name));
});

test("the social card is the page's own, a 1200×630 PNG small enough for WhatsApp", () => {
  const card = socialImageFor("/creator");
  assert.equal(card?.url, "/creator/og-creator.png");
  const png = readFileSync(publicFile("/creator/og-creator.png"));
  assert.equal(png.subarray(1, 4).toString("latin1"), "PNG");
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.ok(statSync(publicFile("/creator/og-creator.png")).size < 300_000);
});

/** The chunks of a WebP file, and its size, from the RIFF container. */
function webp(file: string) {
  const b = readFileSync(publicFile(file));
  assert.equal(b.subarray(0, 4).toString("latin1"), "RIFF");
  assert.equal(b.subarray(8, 12).toString("latin1"), "WEBP");
  const chunks: string[] = [];
  let width = 0;
  let height = 0;
  for (let at = 12; at + 8 <= b.length; ) {
    const id = b.subarray(at, at + 4).toString("latin1");
    const size = b.readUInt32LE(at + 4);
    chunks.push(id);
    const data = at + 8;
    if (id === "VP8 ") {
      width = b.readUInt16LE(data + 6) & 0x3fff;
      height = b.readUInt16LE(data + 8) & 0x3fff;
    } else if (id === "VP8X") {
      width = 1 + b.readUIntLE(data + 4, 3);
      height = 1 + b.readUIntLE(data + 7, 3);
    } else if (id === "VP8L") {
      const bits = b.readUInt32LE(data + 1);
      width = (bits & 0x3fff) + 1;
      height = ((bits >> 14) & 0x3fff) + 1;
    }
    at = data + size + (size % 2);
  }
  return { chunks, width, height };
}

test("the portrait and its crops are WebP at their declared sizes, with no EXIF or XMP", () => {
  const photo = CREATOR.portrait;
  assert.ok(photo, "an approved portrait is set");
  assert.equal(photo.alt, "Aman Jaiman, software engineer and creator of DoOrDie");
  for (const img of [{ src: photo.src, width: photo.width, height: photo.height }, ...photo.crops]) {
    const w = webp(img.src);
    assert.deepEqual([w.width, w.height], [img.width, img.height], img.src);
    assert.ok(!w.chunks.includes("EXIF") && !w.chunks.includes("XMP "), `${img.src} carries metadata: ${w.chunks.join(", ")}`);
  }
});

test("nothing private or unverified is published about him", () => {
  // Every string the page, its metadata and its structured data take from
  // content/creator.ts, plus the markup. (The e2e test scans the rendered HTML too.)
  const text = JSON.stringify({ CREATOR, CREATOR_PAGE, CREATOR_INTRODUCTION, graph: creatorProfileGraph(), page });
  const forbidden: [RegExp, string][] = [
    [/[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "an email address"],
    [/\+91|\b\d{10}\b/, "a phone number"],
    [/\b(C?GPA|percentage|percentile)\b/i, "marks"],
    [/\b(SSB|NDA|CDS|AFCAT|defen[cs]e (exam|services))\b/i, "defence examinations"],
    [/\b(I am|I'm|myself|my own)\b[^."]{0,80}\b(preparing|aspirant|attempt)/i, "his own exam preparation"],
    [/\bmy (UPSC|civil services|exam|CSE)\b/i, "his own exam preparation"],
    [/\b(father|mother|brother|sister|wife|husband|born in|I live in|he lives in|resident of|hometown)\b/i, "family or residence"],
    [/\b(diagnos\w*|illness|medical condition)\b/i, "health"],
    [/\b(award(ed)?|certified|certification of|years of experience|employed at|works at)\b/i, "an unverified achievement or employer"],
  ];
  for (const [pattern, what] of forbidden) assert.ok(!pattern.test(text), `the creator content mentions ${what}: ${text.match(pattern)?.[0]}`);
});
