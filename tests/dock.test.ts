import assert from "node:assert/strict";
import { test } from "node:test";
import { helpBadgeText, helpButtonLabel, lensOffset } from "../src/lib/dock";

test("the Help button says how many answers are waiting", () => {
  assert.equal(helpButtonLabel(0), "Help & feedback");
  assert.equal(helpButtonLabel(1), "Help & feedback: the team answered a message");
  assert.equal(helpButtonLabel(3), "Help & feedback: the team answered 3 messages");
});

test("the Help badge shows nothing at zero and caps at 9+", () => {
  assert.equal(helpBadgeText(0), null);
  assert.equal(helpBadgeText(-1), null);
  assert.equal(helpBadgeText(7), "7");
  assert.equal(helpBadgeText(10), "9+");
});

test("the lens travels a quarter of the dock and its centre, as the CSS does", () => {
  // bottom-nav.module.css: calc((100% + var(--dock-center-width)) / ±4)
  assert.equal(lensOffset(null, 252, 96), 0);
  assert.equal(lensOffset("home", 252, 96), -87);
  assert.equal(lensOffset("help", 252, 96), 87);
  assert.ok(Math.abs(lensOffset("help", 295.2, 111.6) - 101.7) < 1e-9);
});
