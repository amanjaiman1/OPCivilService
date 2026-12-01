import assert from "node:assert/strict";
import { test } from "node:test";
import { NAV_ICONS, essentialNavItems, metricNavItems, navGroups, practiceNavItems, searchableNavItems } from "../src/lib/nav";
import {
  essentialNavSpec,
  metricNavSpec,
  navGroupSpecs,
  practiceNavSpec,
  searchableNavSpecs,
  type NavSpecItem,
} from "../src/lib/nav-spec";

// The approved order (PR #87). Changing it is a product decision: update
// this list, the native app and docs/mobile-revised/NAVIGATION_PARITY.md together.
const APPROVED = [
  ["Essentials", ["Roadmap", "Short Term Goals", "My Habits", "My Health", "Daily Journal"]],
  ["Practice and current affairs", ["Mock Analytics", "Mistake Tracker", "Current Affairs"]],
  ["Home and planning", ["Home", "Study Coach"]],
  ["Study tools", ["Revision", "Subject Progress", "Library", "Knowledge Graph"]],
  ["Habits and personal", ["Personal Diary"]],
  ["Analytics and reviews", ["Study Heatmap", "Performance Review"]],
  ["Account", ["Settings"]],
];

const plain = (items: { label: string; href: string; short: string; tab?: string }[]) =>
  items.map(({ label, href, short, tab }) => ({ label, href, short, tab }));

test("the navigation keeps the approved sections and order", () => {
  assert.deepEqual(navGroupSpecs.map((g) => [g.label, g.items.map((i) => i.label)]), APPROVED);
});

test("the web's menu is the shared list, item for item", () => {
  assert.deepEqual(navGroups.map((g) => [g.label, g.prominent, plain(g.items)]), navGroupSpecs.map((g) => [g.label, g.prominent, plain(g.items)]));
  assert.deepEqual(plain(essentialNavItems), plain(essentialNavSpec));
  assert.deepEqual(plain(practiceNavItems), plain(practiceNavSpec));
  assert.deepEqual(plain(metricNavItems), plain(metricNavSpec));
  assert.deepEqual(plain(searchableNavItems), plain(searchableNavSpecs));
  // The first two sections stay the same arrays the rest of the web imports.
  assert.equal(navGroups[0].items, essentialNavItems);
  assert.equal(navGroups[1].items, practiceNavItems);
});

test("every named icon has a web icon, and every page is in one section only", () => {
  const all: NavSpecItem[] = [...navGroupSpecs.flatMap((g) => g.items), ...metricNavSpec];
  for (const item of all) assert.ok(NAV_ICONS[item.icon], `${item.label}: no web icon for ${item.icon}`);
  for (const item of navGroups.flatMap((g) => g.items)) assert.equal(item.icon, NAV_ICONS[navGroupSpecs.flatMap((g) => g.items).find((s) => s.href === item.href)!.icon]);
  const hrefs = navGroupSpecs.flatMap((g) => g.items.map((i) => i.href));
  assert.equal(new Set(hrefs).size, hrefs.length);
});
