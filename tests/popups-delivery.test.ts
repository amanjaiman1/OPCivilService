import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ENTRY_SETTLE_MS,
  INTERRUPTION_GAP_MS,
  REOPEN_AFTER_MS,
  TYPING_QUIET_MS,
  effectiveRank,
  examYearOf,
  holdReason,
  pickCandidate,
  readOpening,
  resolveOpening,
  sectionMatches,
  type SafetySignals,
} from "@/lib/popups/delivery";
import type { PopupCandidate } from "@/lib/popups/types";

let n = 0;
const id = () => `opening-${++n}`;
const T0 = 1_000_000_000_000;

test("what counts as a new opening, and what doesn't", () => {
  const first = resolveOpening(null, T0, true, id);
  assert.ok(first.isNew, "the first time a tab shows the app");
  // A reload: the tab kept its state (sessionStorage), so it's the same opening.
  const reloaded = resolveOpening(readOpening(JSON.stringify(first.state)), T0 + 5_000, true, id);
  assert.ok(!reloaded.isNew);
  assert.equal(reloaded.state.id, first.state.id);
  // Another page, a theme change: nothing goes off screen, nothing changes.
  assert.ok(!resolveOpening(reloaded.state, T0 + 60_000, true, id).isNew);
  // A short trip to another tab.
  const away = resolveOpening(reloaded.state, T0 + 61_000, false, id).state;
  assert.equal(away.hiddenAt, T0 + 61_000);
  assert.ok(!resolveOpening(away, T0 + 61_000 + REOPEN_AFTER_MS - 1, true, id).isNew, "back within 15 minutes");
  // Back after fifteen minutes or more: a new opening, its count starting again.
  const later = resolveOpening({ ...away, presented: 1 }, T0 + 61_000 + REOPEN_AFTER_MS, true, id);
  assert.ok(later.isNew);
  assert.equal(later.state.presented, 0);
  // Anything unreadable in storage is no opening at all.
  for (const junk of [null, "", "{", JSON.stringify({ id: 4 }), JSON.stringify({ hello: "world" })]) assert.equal(readOpening(junk), null);
});

const calm = (over: Partial<SafetySignals> = {}): SafetySignals => ({
  visible: true,
  overlayOpen: false,
  shellBlocked: false,
  walkthroughOpen: false,
  captureOpen: false,
  editing: false,
  lastInputAt: 0,
  openingStartedAt: T0 - 60_000,
  lastInterruptionAt: 0,
  ...over,
});

test("a popup waits for a safe moment: never over a dialog, a walkthrough, a form or typing", () => {
  assert.equal(holdReason(calm(), T0), null);
  assert.equal(holdReason(calm({ visible: false }), T0), "hidden");
  assert.equal(holdReason(calm({ overlayOpen: true }), T0), "overlay");
  assert.equal(holdReason(calm({ shellBlocked: true }), T0), "shell");
  assert.equal(holdReason(calm({ walkthroughOpen: true }), T0), "walkthrough");
  assert.equal(holdReason(calm({ captureOpen: true }), T0), "capture");
  assert.equal(holdReason(calm({ editing: true }), T0), "editing");
  assert.equal(holdReason(calm({ lastInputAt: T0 - TYPING_QUIET_MS + 1 }), T0), "typing");
  assert.equal(holdReason(calm({ lastInputAt: T0 - TYPING_QUIET_MS }), T0), null);
  assert.equal(holdReason(calm({ openingStartedAt: T0 - ENTRY_SETTLE_MS + 1 }), T0), "settling");
  // Straight after the review invitation, an ordinary popup waits; critical and tests don't.
  assert.equal(holdReason(calm({ lastInterruptionAt: T0 - 1_000 }), T0), "interrupted");
  assert.equal(holdReason(calm({ lastInterruptionAt: T0 - 1_000 }), T0, { critical: true }), null);
  assert.equal(holdReason(calm({ lastInterruptionAt: T0 - INTERRUPTION_GAP_MS }), T0), null);
  // Even critical never goes over a form.
  assert.equal(holdReason(calm({ editing: true }), T0, { critical: true }), "editing");
});

const c = (id: string, over: Partial<PopupCandidate> = {}): PopupCandidate => ({
  id,
  deliveryVersion: 1,
  revision: 1,
  priority: "normal",
  mode: "once",
  interrupt: "next_opening",
  sections: null,
  endsAt: null,
  ...over,
});
const fresh = { presented: 0, presentedCritical: false };

test("one popup per opening, in the database's order; a critical one may follow once", () => {
  const items = [c("critical", { priority: "critical", interrupt: "safe_moment" }), c("high", { priority: "high" }), c("normal")];
  assert.equal(pickCandidate(items, { opening: fresh, occasion: "opening", pathname: "/dashboard" })?.id, "critical");
  assert.equal(pickCandidate(items.slice(1), { opening: { presented: 1, presentedCritical: false }, occasion: "opening", pathname: "/dashboard" }), null, "no second ordinary popup");
  assert.equal(pickCandidate(items, { opening: { presented: 1, presentedCritical: false }, occasion: "live", pathname: "/x" })?.id, "critical");
  assert.equal(pickCandidate(items, { opening: { presented: 2, presentedCritical: true }, occasion: "live", pathname: "/x" }), null, "and only once");
  // Something published while the app is open waits for the next opening unless it may interrupt.
  assert.equal(pickCandidate([c("normal")], { opening: fresh, occasion: "live", pathname: "/x" }), null);
  assert.equal(pickCandidate([c("urgent", { interrupt: "safe_moment" })], { opening: fresh, occasion: "live", pathname: "/x" })?.id, "urgent");
  // A candidate that couldn't be claimed is skipped for the next one.
  assert.equal(pickCandidate(items, { opening: fresh, occasion: "opening", pathname: "/", skip: new Set(["critical"]) })?.id, "high");
});

test("contextual campaigns open only in their sections, and only they open on navigation", () => {
  const ctx = c("mocks-tip", { mode: "contextual", sections: ["mocks"] });
  assert.ok(sectionMatches(["mocks"], "/mocks"));
  assert.ok(sectionMatches(["journal"], "/journal/2026-12-02"));
  assert.ok(!sectionMatches(["mocks"], "/mistakes"));
  assert.ok(!sectionMatches([], "/mocks"));
  assert.equal(pickCandidate([ctx], { opening: fresh, occasion: "opening", pathname: "/dashboard" }), null);
  assert.equal(pickCandidate([ctx, c("plain")], { opening: fresh, occasion: "navigation", pathname: "/mocks" })?.id, "mocks-tip");
  assert.equal(pickCandidate([c("plain")], { opening: fresh, occasion: "navigation", pathname: "/mocks" }), null, "moving page is not an opening");
});

test("the order written out matches the database: priority, and a low one ages into normal", () => {
  const now = Date.parse("2026-12-10T00:00:00Z");
  assert.equal(effectiveRank("critical", "2026-12-09T00:00:00Z", now), 3);
  assert.equal(effectiveRank("low", "2026-12-09T00:00:00Z", now), 0);
  assert.equal(effectiveRank("low", "2026-12-06T00:00:00Z", now), 1);
  assert.equal(effectiveRank("normal", "2026-11-01T00:00:00Z", now), 1, "only low ages");
  assert.equal(examYearOf("UPSC CSE 2027"), "2027");
  assert.equal(examYearOf(""), null);
});
