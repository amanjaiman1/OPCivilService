import { test } from "node:test";
import assert from "node:assert/strict";
import { campaignProblems, parseAudience, parseCampaignFields, parseDefinition, parseDelivery } from "@/lib/popups/schema";
import { ACTIONS, NAV_TARGETS, parseAction, planAction } from "@/lib/popups/actions";
import { isSafeExternalUrl, normaliseLink, parseInline, parseText, plainText } from "@/lib/popups/text";
import { POPUP_TEMPLATES, blankDefinition } from "@/lib/popups/templates";
import { ACTION_KINDS, type PopupDefinition } from "@/lib/popups/types";
import { FEATURES } from "@/lib/features";

const MEDIA = { id: "0a000000-0000-4000-8000-00000000000a", path: "campaigns/0a000000-0000-4000-8000-00000000000a.webp", mime: "image/webp" as const, width: 1600, height: 900 };
const def = (over: Partial<PopupDefinition["content"]> = {}, actions: Partial<PopupDefinition["actions"]> = {}): PopupDefinition => {
  const d = blankDefinition();
  return { ...d, content: { ...d.content, headline: "Mock week is here", blocks: [{ id: "b1", type: "paragraph", text: "Three mocks." }], ...over }, actions: { ...d.actions, ...actions } };
};
const parsed = (input: unknown, draft = false) => {
  const r = parseDefinition(input, { draft });
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.value;
};
const refused = (input: unknown, pattern: RegExp, draft = true) => {
  const r = parseDefinition(input, { draft });
  assert.equal(r.ok, false, "should be refused");
  if (!r.ok) assert.match(r.error, pattern);
};

test("a definition is rebuilt from known fields only", () => {
  const input = { ...def(), extra: "<script>", content: { ...def().content, onclick: "alert(1)", html: "<b>x</b>" }, design: { layout: "giant", radius: "huge" } };
  const out = parsed(input);
  assert.ok(!("extra" in out) && !("onclick" in out.content) && !("html" in out.content));
  assert.equal(out.design.layout, "standard", "an unknown layout falls back");
  assert.equal(out.design.radius, "lg");
  // Text is kept as text: HTML is just characters, rendered as such.
  const html = parsed(def({ headline: "<img src=x onerror=alert(1)>" }));
  assert.equal(html.content.headline, "<img src=x onerror=alert(1)>");
  // Control characters go; single-line fields stay on one line.
  assert.equal(parsed(def({ headline: "Mock\u0000 week\nis here" })).content.headline, "Mock week is here");
});

test("a draft may be unfinished, never unsafe", () => {
  assert.ok(parseDefinition(def({ headline: "" }), { draft: true }).ok, "an empty headline while writing");
  assert.equal(parseDefinition(def({ headline: "" }), { draft: false }).ok, false, "but not to publish");
  refused(def({}, { primary: { kind: "external", label: "Go", target: "javascript:alert(1)" } }), /https/);
  refused(def({}, { primary: { kind: "external", label: "Go", target: "http://example.com/" } }), /https/);
  refused(def({}, { primary: { kind: "eval" as never, label: "Run", target: null } }), /Unknown button/);
  refused(def({ media: { kind: "image", media: { ...MEDIA, path: "campaigns/evil.svg" }, alt: "x", aspect: "auto" } }), /uploaded/);
  refused(def({ media: { kind: "image", media: { ...MEDIA, path: "https://evil.example/x.png" }, alt: "x", aspect: "auto" } }), /uploaded/);
  refused(def({ media: { kind: "youtube", video: { id: "<script>xx", start: 0, short: false } } as never }), /YouTube/);
  refused(def({ blocks: [{ id: "BAD ID", type: "paragraph", text: "x" }] }), /id of its own/);
  refused(def({ blocks: [{ id: "b1", type: "paragraph", text: "x" }, { id: "b1", type: "divider" }] }), /id of its own/);
  refused(def({ blocks: [{ id: "b1", type: "iframe" as never }] }), /Unknown block/);
  refused(def({ headline: "x".repeat(91) }), /90/);
  refused(def({ blocks: Array.from({ length: 13 }, (_, i) => ({ id: `b${i}`, type: "divider" as const })) }), /12 blocks/);
  refused(def({ footer: "x".repeat(241) }), /240/);
});

test("polls and ratings are checked against their own rules", () => {
  const poll = (over: Record<string, unknown>) => def({ blocks: [{ id: "p1", type: "poll", question: "Next?", description: null, options: [{ id: "a", label: "One" }, { id: "b", label: "Two" }], multiple: false, maxSelections: 1, closesAt: null, results: "after_vote", allowChange: false, ...over } as never] });
  assert.equal(parsed(poll({ multiple: true, maxSelections: 9 })).content.blocks[0].type === "poll" && (parsed(poll({ multiple: true, maxSelections: 9 })).content.blocks[0] as { maxSelections: number }).maxSelections, 2, "never more than the options");
  assert.equal((parsed(poll({ multiple: false, maxSelections: 2 })).content.blocks[0] as { maxSelections: number }).maxSelections, 1);
  refused(poll({ options: [{ id: "a", label: "One" }] }), /2 answers/, false);
  refused(poll({ options: [{ id: "a", label: "One" }, { id: "a", label: "Two" }] }), /id of its own/);
  refused(poll({ closesAt: "next week" }), /date/);
  const rating = parsed(def({ blocks: [{ id: "r1", type: "rating", question: "How was it?", scale: "emoji", followUp: { prompt: "Why?", maxLength: 9999 } }] }));
  assert.equal((rating.content.blocks[0] as { followUp: { maxLength: number } }).followUp.maxLength, 500, "follow-ups are capped at 500");
  refused(def({ blocks: Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, type: "rating" as const, question: "How was it?", scale: "stars" as const, followUp: null })) }), /4 questions/);
});

test("checks before publishing: what blocks it and what's worth a look", () => {
  const base = { mode: "once" as const, audience: { type: "all" as const }, delivery: {}, priority: "normal" as const, endsAt: null };
  assert.deepEqual(campaignProblems({ ...base, definition: def() }).errors, []);
  const noAlt = campaignProblems({ ...base, definition: def({ media: { kind: "image", media: MEDIA, alt: "", aspect: "16:9" } }) });
  assert.ok(noAlt.errors.some((e) => /Describe the image/.test(e)));
  const video = campaignProblems({ ...base, definition: def({ media: { kind: "youtube", video: { id: "aqz-KE-bpKQ", start: 0, short: false }, title: null, description: null, aspect: "auto", poster: "youtube", posterMedia: null, fullscreen: true, externalLink: true, watchLater: true } }) });
  assert.ok(video.warnings.some((w) => /summary/.test(w)) && video.warnings.some((w) => /thumbnail/.test(w)));
  const noVideo = campaignProblems({ ...base, definition: def({}, { primary: { kind: "youtube", label: "Watch", target: null } }) });
  assert.ok(noVideo.errors.some((e) => /needs a YouTube video/.test(e)));
  const submit = campaignProblems({ ...base, definition: def({}, { primary: { kind: "submit", label: "Send", target: null } }) });
  assert.ok(submit.errors.some((e) => /poll or a question/.test(e)));
  assert.ok(campaignProblems({ ...base, mode: "contextual", definition: def() }).errors.some((e) => /section/.test(e)));
  assert.ok(campaignProblems({ ...base, mode: "until_ack", definition: def({}, { primary: { kind: "close", label: "Close", target: null } }) }).errors.some((e) => /Got it/.test(e)));
  assert.ok(campaignProblems({ ...base, audience: { type: "accounts", accounts: [] }, definition: def() }).errors.some((e) => /account/.test(e)));
  assert.ok(campaignProblems({ ...base, priority: "critical", definition: def() }).warnings.some((w) => /Critical/.test(w)));
});

test("audiences and delivery settings keep only what their kind uses, within bounds", () => {
  const a = parseAudience({ type: "new", withinDays: 999, accounts: ["x"], platforms: ["web", "toaster"], examYears: ["2027", "1999", 2028] });
  assert.ok(a.ok);
  assert.deepEqual(a.ok && a.value, { type: "new", withinDays: 90, platforms: ["web"], examYears: ["2027", "2028"] });
  const acc = parseAudience({ type: "accounts", accounts: ["0A000000-0000-4000-8000-000000000001", "0a000000-0000-4000-8000-000000000001", "nope"] });
  assert.deepEqual(acc.ok && acc.value.accounts, ["0a000000-0000-4000-8000-000000000001"]);
  assert.equal(parseAudience({ type: "everyone" }).ok, false);
  assert.equal(parseAudience({ type: "accounts", accounts: Array.from({ length: 501 }, (_, i) => `0a000000-0000-4000-8000-${String(i).padStart(12, "0")}`) }).ok, false);
  const d = parseDelivery({ reofferHours: 1, maxShows: 99, sections: ["mocks"], window: { from: "25:00" } }, "until_ack");
  assert.deepEqual(d.ok && d.value, { reofferHours: 4, maxShows: 10 });
  const w = parseDelivery({ window: { from: "19:00", to: "22:00", days: [1, 1, 9, 3] } }, "window");
  assert.deepEqual(w.ok && w.value.window, { from: "19:00", to: "22:00", days: [1, 3] });
  const c = parseDelivery({ sections: ["mocks", "nowhere", "revision"], repeat: "daily" }, "contextual");
  assert.deepEqual(c.ok && c.value, { sections: ["mocks", "revision"], repeat: "daily" });
  assert.equal(parseDelivery({ minAccountAgeDays: 10, maxAccountAgeDays: 5 }, "welcome").ok, false);
  const f = parseCampaignFields({ name: "Test only", mode: "test", audience: { type: "all" }, definition: def() });
  assert.deepEqual(f.ok && f.value.audience, { type: "test_accounts" }, "a test campaign only ever reaches the test list");
  assert.equal(parseCampaignFields({ name: "x", definition: def() }).ok, false);
});

test("text formatting becomes data, and only safe links survive", () => {
  assert.deepEqual(parseInline("Read **this** and *that*"), [
    { kind: "text", text: "Read " },
    { kind: "strong", text: "this" },
    { kind: "text", text: " and " },
    { kind: "em", text: "that" },
  ]);
  assert.deepEqual(parseInline("[the guide](https://itsdoordie.site/guide)"), [{ kind: "link", text: "the guide", href: "https://itsdoordie.site/guide", external: true }]);
  assert.deepEqual(parseInline("[Roadmap](/roadmap)"), [{ kind: "link", text: "Roadmap", href: "/roadmap", external: false }]);
  for (const bad of ["[x](javascript:alert(1))", "[x](data:text/html,hi)", "[x](//evil.example)", "[x](http://example.com)", "[x](/admin)", "[x](https://evil.example\"onmouseover=\"x)"]) {
    const out = parseInline(bad);
    assert.ok(out.every((p) => p.kind !== "link"), `${bad} became a link`);
  }
  const blocks = parseText("First line\nsecond\n\n- one\n- two\n\n1. a\n2. b");
  assert.deepEqual(blocks.map((b) => b.kind), ["p", "ul", "ol"]);
  assert.equal(plainText("**Bold** [link](https://a.example/) - x"), "Bold link - x");
  for (const url of ["https://example.com/", "https://docs.example.org/a?b=c#d"]) assert.ok(isSafeExternalUrl(url), url);
  for (const url of ["http://example.com/", "https://localhost/", "https://1.2.3.4/", "https://user@example.com/", "https://example.com:8443/", "https://exa mple.com/", "https://example.com/<x>"]) {
    assert.equal(isSafeExternalUrl(url), false, url);
  }
  assert.equal(normaliseLink("example.com"), "https://example.com/");
  assert.equal(normaliseLink("https://example.com?x=1"), "https://example.com/?x=1");
});

test("buttons come only from the registry, and each resolves to a plan", () => {
  assert.deepEqual([...ACTION_KINDS].sort(), Object.keys(ACTIONS).sort());
  for (const key of Object.keys(NAV_TARGETS)) assert.ok(key in FEATURES, `${key} is a feature`);
  assert.equal(parseAction({ kind: "navigate", label: "Go", target: "nowhere" }).ok, false);
  assert.equal(parseAction({ kind: "open_announcement", label: "Read", target: "' or 1=1" }).ok, false);
  const ext = parseAction({ kind: "external", label: "Docs", target: "example.com/docs" });
  assert.deepEqual(ext.ok && ext.value, { kind: "external", label: "Docs", target: "https://example.com/docs" });
  assert.equal(parseAction({ kind: "external", label: "x".repeat(33), target: null }).ok, false);
  const ctx = { videoUrl: "https://www.youtube.com/watch?v=aqz-KE-bpKQ", canOpen: () => true, helpAvailable: true, captureAvailable: true };
  assert.deepEqual(planAction({ kind: "navigate", label: "Mocks", target: "mocks" }, ctx), { type: "route", href: "/mocks", feature: "mocks" });
  assert.deepEqual(planAction({ kind: "open_capture", label: "Log", target: null }, ctx), { type: "overlay", overlay: "capture" });
  assert.deepEqual(planAction({ kind: "open_help", label: "Tell us", target: null }, { ...ctx, helpAvailable: false }), { type: "unavailable" });
  assert.deepEqual(planAction({ kind: "navigate", label: "Mocks", target: "mocks" }, { ...ctx, canOpen: () => false }), { type: "unavailable" });
  assert.deepEqual(planAction({ kind: "external", label: "Go", target: "javascript:alert(1)" }, ctx), { type: "unavailable" });
  assert.deepEqual(planAction({ kind: "youtube", label: "Watch", target: null }, ctx), { type: "link", href: ctx.videoUrl, act: "video_external" });
  assert.deepEqual(planAction({ kind: "dismiss_forever", label: "No", target: null }, ctx), { type: "close", act: "dismiss_forever" });
});

test("all eleven templates are complete campaigns, except the video that needs its link", () => {
  assert.equal(POPUP_TEMPLATES.length, 11);
  assert.equal(new Set(POPUP_TEMPLATES.map((t) => t.key)).size, 11);
  const now = new Date("2026-12-02T10:00:00Z");
  for (const t of POPUP_TEMPLATES) {
    const d = t.build(now);
    assert.ok(parseDefinition(d, { draft: true }).ok, `${t.key} saves`);
    const problems = campaignProblems({ definition: d, mode: t.mode, audience: t.audience, delivery: t.delivery, priority: t.priority, endsAt: null });
    if (t.key === "video_announcement") assert.ok(problems.errors.some((e) => /YouTube/.test(e)), "the video template asks for its link");
    else assert.deepEqual(problems.errors, [], `${t.key} publishes as it is`);
    assert.ok(d.content.headline.length >= 3);
  }
});
