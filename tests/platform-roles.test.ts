import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GRANTABLE_ROLES,
  PERMISSIONS,
  PLATFORM_ROLES,
  can,
  isGrantableRole,
  isPlatformRole,
  permissionsFor,
} from "@/lib/platform/roles";
import { ADMIN_NAV_ITEMS, activeAdminItem } from "@/lib/platform/nav";

/* The same table exists in SQL (platform_permissions); the admin e2e test
   compares the two against a real database. */

test("a Super Admin holds every permission", () => {
  assert.deepEqual(permissionsFor("super_admin"), [...PERMISSIONS]);
});

test("an Admin runs the platform but can't touch settings, access or the audit log", () => {
  const p = permissionsFor("admin");
  for (const held of ["admin.access", "users.read", "users.suspend", "reviews.moderate", "feedback.manage", "announcements.manage", "changelog.manage"]) {
    assert.ok(p.includes(held as never), `admin should hold ${held}`);
  }
  for (const withheld of ["settings.manage", "access.manage", "audit.read"]) {
    assert.ok(!p.includes(withheld as never), `admin must not hold ${withheld}`);
  }
});

test("a Moderator moderates reviews, hides them unless switched off, and handles feedback only when switched on", () => {
  assert.deepEqual(permissionsFor("moderator"), ["admin.access", "reviews.moderate", "reviews.hide"]);
  assert.deepEqual(permissionsFor("moderator", { moderatorsHideReviews: false }), ["admin.access", "reviews.moderate"]);
  assert.deepEqual(permissionsFor("moderator", { moderatorsHandleFeedback: true }), [
    "admin.access",
    "reviews.moderate",
    "reviews.hide",
    "feedback.manage",
  ]);
  // The Moderator switches are about Moderators only.
  assert.deepEqual(permissionsFor("admin", { moderatorsHandleFeedback: true, moderatorsHideReviews: false }), permissionsFor("admin"));
});

test("Admins read the audit log only when switched on, and never settings or access", () => {
  const p = permissionsFor("admin", { adminsReadAudit: true });
  assert.ok(p.includes("audit.read") && p.includes("reviews.hide"));
  assert.ok(!p.includes("settings.manage") && !p.includes("access.manage"));
  assert.deepEqual(permissionsFor("moderator", { adminsReadAudit: true }), permissionsFor("moderator"));
});

test("permissions come out in one fixed order, whatever the role and switches", () => {
  for (const role of PLATFORM_ROLES) {
    for (const switches of [{}, { moderatorsHandleFeedback: true, adminsReadAudit: true }, { moderatorsHideReviews: false }]) {
      const p = permissionsFor(role, switches);
      assert.deepEqual(p, PERMISSIONS.filter((x) => p.includes(x)));
    }
  }
});

test("Popup Studio: Admins run campaigns, only Super Admins publish critical ones or pause every popup", () => {
  const studio = ["popups.manage", "popups.publish", "popups.analytics.read"] as const;
  const superOnly = ["popups.critical.publish", "popups.emergency.manage"] as const;
  for (const p of [...studio, ...superOnly]) assert.ok(permissionsFor("super_admin").includes(p), `super admin holds ${p}`);
  const everySwitch = { adminsReadAudit: true, moderatorsHandleFeedback: true, moderatorsHideReviews: true };
  for (const p of studio) assert.ok(permissionsFor("admin").includes(p), `admin holds ${p}`);
  for (const p of superOnly) assert.ok(!permissionsFor("admin", everySwitch).includes(p), `no switch gives an admin ${p}`);
  for (const p of [...studio, ...superOnly]) {
    assert.ok(!permissionsFor("moderator", everySwitch).includes(p), `no switch gives a moderator ${p}`);
  }
});

test("Super Admin can never be granted from the app", () => {
  assert.deepEqual([...GRANTABLE_ROLES], ["admin", "moderator"]);
  assert.equal(isGrantableRole("super_admin"), false);
  assert.equal(isGrantableRole("moderator"), true);
  assert.equal(isPlatformRole("super_admin"), true);
  for (const forged of ["owner", "root", "SUPER_ADMIN", "", null, undefined, 1, { role: "admin" }]) {
    assert.equal(isPlatformRole(forged), false, `${String(forged)} isn't a role`);
  }
});

test("can() is false without an actor or without the permission", () => {
  assert.equal(can(null, "admin.access"), false);
  assert.equal(can(undefined, "admin.access"), false);
  assert.equal(can({ permissions: ["admin.access"] }, "audit.read"), false);
  assert.equal(can({ permissions: ["admin.access", "audit.read"] }, "audit.read"), true);
});

test("every Admin Center page names a real permission, and pages resolve to their own entry", () => {
  for (const item of ADMIN_NAV_ITEMS) {
    assert.ok((PERMISSIONS as readonly string[]).includes(item.permission), `${item.href} names ${item.permission}`);
    assert.ok(item.href === "/admin" || item.href.startsWith("/admin/"), `${item.href} sits under /admin`);
  }
  assert.equal(activeAdminItem("/admin")?.href, "/admin");
  assert.equal(activeAdminItem("/admin/users")?.href, "/admin/users");
  assert.equal(activeAdminItem("/admin/feedback/anything")?.href, "/admin/feedback");
  // The pages only Super Admins hold: the three control pages and Data Guardian.
  const superOnly = ADMIN_NAV_ITEMS.filter((i) => !permissionsFor("admin").includes(i.permission)).map((i) => i.href);
  assert.deepEqual(superOnly.sort(), ["/admin/access", "/admin/audit", "/admin/data-guardian", "/admin/settings"]);
  // No setting can widen an Admin or a Moderator into recovery.
  for (const role of ["admin", "moderator"] as const) {
    assert.ok(!permissionsFor(role, { adminsReadAudit: true, moderatorsHandleFeedback: true, moderatorsHideReviews: true }).includes("recovery.manage"));
  }
  assert.equal(activeAdminItem("/admin/data-guardian/history")?.href, "/admin/data-guardian");
  // A campaign's editor and results are Popup Studio's, and need its permission.
  const campaign = "/admin/popups/0b5c1f0e-8a52-4c3e-9d0e-3f6a2b1c4d5e";
  for (const path of [campaign, `${campaign}/results`]) {
    assert.equal(activeAdminItem(path)?.href, "/admin/popups");
    assert.equal(activeAdminItem(path)?.permission, "popups.manage");
  }
  assert.ok(!permissionsFor("moderator").includes("popups.manage"), "Moderators don't reach Popup Studio");
});
