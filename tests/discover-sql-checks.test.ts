import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the owner's read-only SQL checks (Phase 04)
   supabase/checks/discover_preflight.sql and discover_postflight.sql
   are what the owner pastes into the Supabase SQL Editor before and
   after applying Release Studio's migration. Here they run on a copy
   of the schema in memory: the preflight passes on the migrations
   before Release Studio's and the postflight passes after it, both
   say so plainly when something is missing, and neither can write.
   ════════════════════════════════════════════════════════════════ */

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
const shim = /const SUPABASE_SHIM = `([\s\S]*?)`;/.exec(read("scripts/test-db.mjs"))?.[1] ?? "";
const RELEASE_STUDIO = "20261228120000_discover_release_studio.sql";
const OWNER = "7d000000-0000-4000-8000-000000000001";

async function database(upTo: "before" | "after", { superAdmin = true } = {}) {
  const db = new PGlite();
  await db.exec(shim);
  await db.exec(read("supabase/tests/storage_shim.sql"));
  await db.exec(read("supabase/tests/realtime_shim.sql"));
  await db.exec(read("supabase/schema.sql"));
  for (const f of readdirSync(join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    if (upTo === "before" && f >= RELEASE_STUDIO) break;
    await db.exec(read(join("supabase/migrations", f)));
  }
  await db.exec(`insert into auth.users (id, email) values ('${OWNER}', 'owner@example.com');`);
  if (superAdmin) await db.exec(`insert into public.platform_admin_memberships (user_id, role) values ('${OWNER}', 'super_admin');`);
  return db;
}

/** Runs a check file the way the SQL Editor does, and returns its rows. */
async function run(db: PGlite, file: string) {
  const results = await db.exec(read(file));
  const rows = results.flatMap((r) => r.rows as { check_name: string; ok: boolean; detail: string }[]).filter((r) => typeof r.check_name === "string");
  return rows;
}

test("the preflight passes before the migration and the postflight after it", async () => {
  const before = await database("before");
  try {
    const pre = await run(before, "supabase/checks/discover_preflight.sql");
    assert.equal(pre.length, 7);
    assert.deepEqual(pre.filter((r) => !r.ok).map((r) => r.check_name), []);
    // Before the migration the postflight says what's missing rather than passing.
    await assert.rejects(run(before, "supabase/checks/discover_postflight.sql"), /platform_discover|does not exist/);
  } finally {
    await before.close();
  }
  const after = await database("after");
  try {
    const post = await run(after, "supabase/checks/discover_postflight.sql");
    assert.equal(post.length, 9);
    assert.deepEqual(post.filter((r) => !r.ok).map((r) => r.check_name), []);
    // Run again after it: the preflight's "not applied yet" turns false, and only that one.
    const pre = await run(after, "supabase/checks/discover_preflight.sql");
    assert.deepEqual(pre.filter((r) => !r.ok).map((r) => r.check_name), ["Release Studio not applied yet"]);
  } finally {
    await after.close();
  }
});

test("the checks fail plainly when a prerequisite is missing or a grant is wrong", async () => {
  const db = await database("before", { superAdmin: false });
  try {
    assert.deepEqual((await run(db, "supabase/checks/discover_preflight.sql")).filter((r) => !r.ok).map((r) => r.check_name), ["a Super Admin exists"]);
  } finally {
    await db.close();
  }
  const after = await database("after");
  try {
    await after.exec("grant select on public.platform_discover_releases to anon");
    await after.exec("grant execute on function public.platform_admin_discover_list(uuid) to authenticated");
    const failing = (await run(after, "supabase/checks/discover_postflight.sql")).filter((r) => !r.ok).map((r) => r.check_name);
    assert.deepEqual(failing, ["no table privileges for anon or authenticated", "11 admin functions, service role only"]);
  } finally {
    await after.close();
  }
});

test("neither check can write: both run in a read-only transaction and end with a rollback", () => {
  for (const f of ["supabase/checks/discover_preflight.sql", "supabase/checks/discover_postflight.sql"]) {
    // Comments and quoted words (privilege names, details) aside, it is all reading.
    const sql = read(f).replace(/--.*$/gm, "").replace(/'(?:[^']|'')*'/g, "''");
    assert.match(sql, /^\s*begin transaction read only;/m, f);
    assert.match(sql.trim(), /rollback;$/, f);
    assert.doesNotMatch(sql, /\b(insert|update|delete|create|alter|drop|grant|revoke|truncate)\b/i, f);
  }
});

test("the removal script takes away all Release Studio added, leaves Popup Studio's permissions, and the migration applies again", async () => {
  // Every role under two sets of switches, as the database answers it.
  const matrix = async (db: PGlite) =>
    (
      await db.query(
        `select r, f, public.platform_role_permissions(r, f) as perms
           from unnest(array['super_admin', 'admin', 'moderator', 'student']) r,
                unnest(array['{}'::jsonb, '{"admins_read_audit": true, "moderators_hide_reviews": false, "moderators_handle_feedback": true}'::jsonb]) f
          order by 1, 2::text`,
      )
    ).rows;
  const left = async (db: PGlite) =>
    (
      await db.query<{ name: string }>(
        `select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and (p.proname like 'platform\\_discover\\_%' or p.proname like 'platform\\_admin\\_discover%' or p.proname like 'platform\\_public\\_discover%')
         union all
         select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname like 'platform\\_discover\\_%'`,
      )
    ).rows.map((r) => r.name);
  const before = await database("before");
  const after = await database("after");
  try {
    const expected = await matrix(before);
    assert.notDeepEqual(await matrix(after), expected, "the migration adds the releases.* permissions");
    // A release in the table: the script removes data too, not only empty tables.
    await after.exec(`insert into public.platform_discover_releases (release_key, slug, working, first_pr, last_pr, created_by, updated_by)
                      values ('the-next-chapter', 'the-next-chapter', '{}'::jsonb, 86, 111, '${OWNER}', '${OWNER}')`);
    assert.equal((await after.query("select 1 from public.platform_discover_releases")).rows.length, 1);
    await after.exec(read("supabase/rollback/discover_release_studio_down.sql"));
    assert.deepEqual(await left(after), []);
    assert.deepEqual(await matrix(after), expected);
    assert.deepEqual((await run(after, "supabase/checks/discover_preflight.sql")).filter((r) => !r.ok).map((r) => r.check_name), []);
    // Popup Studio is untouched, and Release Studio can be applied again from scratch.
    const popup = await after.query<{ ok: boolean }>("select to_regprocedure('public.platform_admin_popup_save(uuid, uuid, jsonb, integer)') is not null and to_regclass('public.platform_popup_campaigns') is not null as ok");
    assert.equal(popup.rows[0]?.ok, true);
    await after.exec(read(join("supabase/migrations", RELEASE_STUDIO)));
    assert.deepEqual((await run(after, "supabase/checks/discover_postflight.sql")).filter((r) => !r.ok).map((r) => r.check_name), []);
  } finally {
    await before.close();
    await after.close();
  }
});
