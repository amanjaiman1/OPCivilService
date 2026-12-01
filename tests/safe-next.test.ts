import assert from "node:assert/strict";
import { test } from "node:test";
import { safeNext } from "../src/lib/safe-next";

test("a path on this site is kept, with its query and fragment", () => {
  assert.equal(safeNext("/settings"), "/settings");
  assert.equal(safeNext("/journal?tab=topics#summary"), "/journal?tab=topics#summary");
  assert.equal(safeNext("/admin/users?q=a%20b"), "/admin/users?q=a%20b");
});

test("nothing, the public home page and relative paths open the dashboard", () => {
  assert.equal(safeNext(null), "/dashboard");
  assert.equal(safeNext(""), "/dashboard");
  assert.equal(safeNext("/"), "/dashboard");
  assert.equal(safeNext("settings"), "/dashboard");
  assert.equal(safeNext("https://evil.example/"), "/dashboard");
  assert.equal(safeNext("javascript:alert(1)"), "/dashboard");
});

test("every spelling of another site is refused", () => {
  for (const raw of ["//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "/\r\n/evil.example"]) {
    // What a browser makes of it: another site, although it starts with one slash.
    assert.equal(new URL(raw, "https://doordie.example").host, "evil.example", JSON.stringify(raw));
    assert.equal(safeNext(raw), "/dashboard", JSON.stringify(raw));
  }
  assert.equal(safeNext("/%2F/evil.example"), "/%2F/evil.example", "an encoded slash stays a path on this site");
});

test("an unreasonably long value is refused", () => {
  assert.equal(safeNext(`/${"a".repeat(3000)}`), "/dashboard");
});
