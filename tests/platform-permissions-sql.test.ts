import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PLATFORM_ROLES, permissionsFor } from "@/lib/platform/roles";

/* The permission matrix in TypeScript (roles.ts) and in SQL
   (platform_role_permissions, last redefined by the Release Studio migration),
   compared for every role and every combination of the three switches, in a
   throwaway Postgres with the real migrations. The admin e2e test does the
   same against the mock Supabase; this one needs no build. */

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
const shim = /const SUPABASE_SHIM = `([\s\S]*?)`;/.exec(read("scripts/test-db.mjs"))?.[1] ?? "";

test("the SQL permission table is roles.ts, for every role and every switch", async () => {
  assert.ok(shim.includes("create role anon"), "found the Supabase shim in scripts/test-db.mjs");
  const db = new PGlite();
  try {
    await db.exec(shim);
    await db.exec(read("supabase/tests/storage_shim.sql"));
    await db.exec(read("supabase/tests/realtime_shim.sql"));
    await db.exec(read("supabase/schema.sql"));
    for (const f of readdirSync(join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
      await db.exec(read(join("supabase/migrations", f)));
    }
    const sorted = (list: readonly string[]) => [...list].sort().join(",");
    for (const role of PLATFORM_ROLES) {
      for (const feedback of [false, true]) {
        for (const hide of [false, true]) {
          for (const audit of [false, true]) {
            const flags = JSON.stringify({ moderators_handle_feedback: feedback, moderators_hide_reviews: hide, admins_read_audit: audit });
            const { rows } = await db.query<{ p: string[] }>("select public.platform_role_permissions($1, $2::jsonb) as p", [role, flags]);
            const fromTs = permissionsFor(role, { moderatorsHandleFeedback: feedback, moderatorsHideReviews: hide, adminsReadAudit: audit });
            assert.equal(sorted(rows[0].p), sorted(fromTs), `${role} with ${flags}`);
          }
        }
      }
    }
  } finally {
    await db.close();
  }
});
