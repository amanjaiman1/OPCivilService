import assert from "node:assert/strict";
import { test } from "node:test";
import { allNavItems, appPageTitle } from "../src/lib/nav";

test("every page in the navigation names its browser tab", () => {
  for (const item of allNavItems) assert.equal(appPageTitle(item.href), `${item.label} · DoOrDie`);
});

test("nested pages, metric pages and pages outside the navigation are named too", () => {
  assert.equal(appPageTitle("/journal/history"), "Daily Journal · DoOrDie");
  assert.equal(appPageTitle("/journal/2026-11-30"), "Daily Journal · DoOrDie");
  assert.equal(appPageTitle("/wellbeing/sleep"), "Sleep · DoOrDie");
  assert.equal(appPageTitle("/wellbeing"), "Life Dashboard · DoOrDie");
  assert.equal(appPageTitle("/announcements"), "Announcements · DoOrDie");
  assert.equal(appPageTitle("/somewhere-else"), "DoOrDie");
});
