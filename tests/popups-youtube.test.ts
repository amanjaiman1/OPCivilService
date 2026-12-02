import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EMBED_ORIGIN,
  embedUrl,
  formatStartTime,
  isYouTubeId,
  parseStartTime,
  parseYouTubeUrl,
  playerErrorText,
  readStartInput,
  thumbnailUrl,
  watchUrl,
} from "@/lib/popups/youtube";

const ID = "aqz-KE-bpKQ";
const ok = (input: string) => {
  const r = parseYouTubeUrl(input);
  assert.ok(r.ok, `${input} should parse: ${r.ok ? "" : r.error}`);
  return r;
};
const refused = (input: unknown) => {
  const r = parseYouTubeUrl(input);
  assert.equal(r.ok, false, `${String(input)} should be refused`);
};

test("every ordinary way of linking a video gives its id", () => {
  for (const url of [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&feature=share`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=Xr2-sharetracking`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `https://www.youtube.com/v/${ID}`,
    `http://www.youtube.com/watch?v=${ID}`,
    `youtu.be/${ID}`,
    `  https://www.youtube.com/watch?v=${ID}  `,
    `https://WWW.YOUTUBE.COM/watch?v=${ID}`,
  ]) {
    const r = ok(url);
    if (!r.ok) continue;
    assert.equal(r.video.id, ID, url);
    assert.equal(r.video.short, false, url);
    assert.equal(r.canonical, `https://www.youtube.com/watch?v=${ID}`, url);
  }
});

test("a Short is recognised from its address, and keeps its own canonical link", () => {
  const r = ok(`https://www.youtube.com/shorts/${ID}`);
  assert.ok(r.ok && r.video.short);
  assert.equal(r.ok && r.canonical, `https://www.youtube.com/shorts/${ID}`);
  const m = ok(`https://m.youtube.com/shorts/${ID}?feature=share`);
  assert.ok(m.ok && m.video.short);
});

test("start times in t=, start= and #t= are kept, in every format YouTube writes", () => {
  const cases: [string, number][] = [
    [`https://youtu.be/${ID}?t=90`, 90],
    [`https://youtu.be/${ID}?t=90s`, 90],
    [`https://www.youtube.com/watch?v=${ID}&t=1m30s`, 90],
    [`https://www.youtube.com/watch?v=${ID}&t=1h2m3s`, 3723],
    [`https://www.youtube.com/embed/${ID}?start=45`, 45],
    [`https://www.youtube.com/watch?v=${ID}#t=2m`, 120],
  ];
  for (const [url, s] of cases) {
    const r = ok(url);
    assert.equal(r.ok && r.video.start, s, url);
  }
  const unreadable = ok(`https://youtu.be/${ID}?t=soon`);
  assert.ok(unreadable.ok && unreadable.video.start === 0 && unreadable.notes.length === 1);
  const playlist = ok(`https://www.youtube.com/watch?v=${ID}&list=PL123`);
  assert.ok(playlist.ok && playlist.notes.some((n) => /playlist/.test(n)));
  assert.equal(watchUrl({ id: ID, start: 90, short: false }), `https://www.youtube.com/watch?v=${ID}&t=90s`);
});

test("look-alike hosts, other sites, hidden hosts, ports and other protocols are refused", () => {
  for (const url of [
    `https://youtube.com.evil.example/watch?v=${ID}`,
    `https://evil-youtube.com/watch?v=${ID}`,
    `https://www.youtube.co/watch?v=${ID}`,
    `https://www.y0utube.com/watch?v=${ID}`,
    `https://xn--yutube-wqf.com/watch?v=${ID}`,
    `https://www.youtube.com@evil.example/watch?v=${ID}`,
    `https://user:pass@www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com:8443/watch?v=${ID}`,
    `javascript:alert(1)//youtube.com/watch?v=${ID}`,
    `data:text/html,<iframe src="https://www.youtube.com/embed/${ID}">`,
    `ftp://www.youtube.com/watch?v=${ID}`,
    `<iframe src="https://www.youtube.com/embed/${ID}"></iframe>`,
    `https://vimeo.com/123456`,
    `https://www.youtube-nocookie.com/watch?v=${ID}`,
  ]) {
    refused(url);
  }
});

test("ids that aren't eleven safe characters, and links to no video, are refused", () => {
  for (const url of [
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/watch?v=aqz-KE-bpKQX",
    'https://www.youtube.com/watch?v=aqz-KE"bpKQ',
    "https://youtu.be/<script>xx",
    "https://www.youtube.com/",
    "https://www.youtube.com/@BlenderStudio",
    "https://www.youtube.com/playlist?list=PL123",
    "https://www.youtube.com/watch",
  ]) {
    refused(url);
  }
  for (const junk of ["", "   ", null, undefined, 42, {}, "x".repeat(600)]) refused(junk);
  assert.equal(isYouTubeId(ID), true);
  for (const v of ["", "aqz-KE-bpK", "aqz KE bpKQ", null, 1]) assert.equal(isYouTubeId(v), false);
});

test("the player's address carries the video and the player's needs, nothing about the student", () => {
  const src = embedUrl({ id: ID, start: 30, short: false }, "https://itsdoordie.site", { autoplay: true });
  const u = new URL(src);
  assert.equal(u.origin, EMBED_ORIGIN, "the privacy-enhanced origin");
  assert.equal(u.pathname, `/embed/${ID}`);
  assert.deepEqual(
    [...u.searchParams.keys()].sort(),
    ["autoplay", "enablejsapi", "origin", "playsinline", "rel", "start"],
    "no other parameters, so nothing personal can travel in it",
  );
  assert.equal(u.searchParams.get("origin"), "https://itsdoordie.site");
  assert.equal(u.searchParams.get("start"), "30");
  // An origin that isn't one is left out rather than passed on.
  assert.equal(new URL(embedUrl({ id: ID, start: 0, short: false }, "javascript:alert(1)")).searchParams.get("origin"), null);
  assert.throws(() => embedUrl({ id: "bad", start: 0, short: false }, "https://itsdoordie.site"));
  assert.equal(thumbnailUrl(ID), `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`);
  assert.equal(thumbnailUrl("bad"), null);
});

test("start times read and print the way an editor types them", () => {
  assert.equal(parseStartTime("1h2m3s"), 3723);
  assert.equal(parseStartTime("abc"), null);
  assert.equal(readStartInput("1:30"), 90);
  assert.equal(readStartInput("1:02:03"), 3723);
  assert.equal(readStartInput(""), 0);
  assert.equal(readStartInput("1:75"), null);
  assert.equal(readStartInput("99:00:00"), null);
  assert.equal(formatStartTime(3723), "1:02:03");
  assert.equal(formatStartTime(90), "1:30");
});

test("every player error has words a student can act on", () => {
  for (const code of [2, 5, 100, 101, 150, 153]) assert.ok(playerErrorText(code).length > 20, `error ${code}`);
  assert.match(playerErrorText(999), /couldn't be played/);
  assert.match(playerErrorText(153), /which site/);
});
