/* ════════════════════════════════════════════════════════════════
   ECHO & FOCUS RELEASE — what the release costs, measured
   node --import tsx scripts/release-measure.ts

   Runs the real migrations in a throwaway in-memory Postgres (PGlite,
   as npm run test:db does) and measures what the free-tier report
   (docs/echo-focus-release/FREE_TIER.md) quotes: the bytes an Echo
   receipt takes, the answers the app reads, the interactive demo's
   sample account as a stand-in for a mature account, and a credited
   Focus session. Nothing touches a real project.
   ════════════════════════════════════════════════════════════════ */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { buildSampleChronicle } from "../src/lib/demo/sample-chronicle";

const root = join(import.meta.dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const bytes = (v: unknown) => Buffer.byteLength(typeof v === "string" ? v : JSON.stringify(v));
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

const SHIM = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text unique, created_at timestamptz not null default now(),
    email_confirmed_at timestamptz default now(), last_sign_in_at timestamptz, banned_until timestamptz);
  create function auth.uid() returns uuid language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
  grant usage on schema public to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

async function main() {
  const db = new PGlite();
  await db.exec(SHIM);
  await db.exec(read("supabase/tests/storage_shim.sql"));
  await db.exec(read("supabase/tests/realtime_shim.sql"));
  await db.exec(read("supabase/schema.sql"));
  for (const f of readdirSync(join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) await db.exec(read(join("supabase/migrations", f)));

  // ── Echo receipts: 100 accounts × 100 operations, ids shaped as the app makes them ──
  const USERS = 100;
  const PER = 100;
  await db.exec(`insert into auth.users (id, email) select ('e7000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid, 'm' || i || '@example.invalid' from generate_series(1, ${USERS}) i`);
  await db.exec(`
    insert into public.echo_receipts (user_id, operation_id, batch_id, record_key, fingerprint, source, state_version)
    select ('e7000000-0000-4000-8000-' || lpad(u::text, 12, '0'))::uuid,
           substr(md5(u || ':' || n), 1, 22), 'eb_' || substr(md5('b' || u || ':' || (n / 3)), 1, 22),
           'journal:2026-' || lpad((1 + n % 12)::text, 2, '0') || '-' || lpad((1 + n % 28)::text, 2, '0'),
           substr(md5('f' || u || ':' || n), 1, 22), 'typed', 1000 + n
      from generate_series(1, ${USERS}) u, generate_series(1, ${PER}) n`);
  const size = (await db.query<{ total: number; heap: number }>(
    "select pg_total_relation_size('public.echo_receipts')::int as total, pg_relation_size('public.echo_receipts')::int as heap",
  )).rows[0];
  const rows = USERS * PER;

  // ── what the app reads ──
  const features = JSON.stringify({ focus: true, echo: { workspace: true, typed: true, voice: false, execution: true }, recovery: 0 });
  const sample = buildSampleChronicle(new Date("2026-12-02T12:00:00+05:30"));
  const snapshot = JSON.stringify(sample);
  const day = sample.journal.find((j) => j.blocks.length) ?? sample.journal[0];
  const recordsAnswer = JSON.stringify({ version: 42, records: { [`journal:${day.date}`]: day } });
  const commitAnswer = JSON.stringify([{ status: "saved", version: 43, updated_at: "2026-12-02T06:30:00.000000+00:00", schema_version: 20, detail: null }]);

  // ── a credited Pomodoro session, as profile.focus.sessions keeps it, and its marker in the journal ──
  const at = "2026-12-02T11:05:12.345Z";
  const session = {
    id: "fs_0123456789abcdef012345",
    mode: "pomodoro",
    outcome: "completed",
    subjectId: "polity",
    topicId: "polity-t3",
    objective: "Finish the Fundamental Rights chapter",
    zone: "Asia/Kolkata",
    startedAt: "2026-12-02T09:00:00.000Z",
    endedAt: at,
    plannedMin: 100,
    focusMs: 6_000_000,
    breakMs: 1_200_000,
    pausedMs: 300_000,
    cycles: 4,
    distractions: [
      { at: "2026-12-02T09:40:00.000Z", category: "phone" },
      { at: "2026-12-02T10:20:00.000Z", category: "thought", note: "check the DPSP notes" },
    ],
    days: [{ date: "2026-12-02", ms: 6_000_000 }],
    endReason: "completed",
    credit: { status: "verified", at, subjectId: "polity", entries: [{ date: "2026-12-02", entryId: "j_2026-12-02", minutes: 100, before: 60, after: 160 }], checkedAt: at },
  };
  const marker = { id: `${session.id}@2026-12-02`, sessionId: session.id, subjectId: "polity", minutes: 100, at };
  const perSession = bytes(session) + bytes(marker) + 2;

  const out = {
    receipts: { rows, totalBytes: size.total, heapBytes: size.heap, bytesPerRow: Math.round(size.total / rows) },
    answers: {
      platform_my_features: bytes(features),
      echo_commit_saved: bytes(commitAnswer),
      chronicle_records_one_journal_day: bytes(recordsAnswer),
      full_snapshot_of_the_demo_sample: bytes(snapshot),
    },
    sample: { journalDays: sample.journal.length, lifeDays: sample.lifeLog.length, subjects: sample.subjects.length },
    focus: { sessionBytes: bytes(session), markerBytes: bytes(marker), perCreditedSession: perSession },
  };
  console.log(JSON.stringify(out, null, 2));
  console.log(
    [
      `Echo receipt: ${out.receipts.bytesPerRow} bytes a row with its index (${rows} rows: ${kb(size.total)}).`,
      `platform_my_features: ${out.answers.platform_my_features} bytes. echo_commit's answer: ${out.answers.echo_commit_saved} bytes.`,
      `A journal day read back: ${out.answers.chronicle_records_one_journal_day} bytes, against ${kb(out.answers.full_snapshot_of_the_demo_sample)} for the whole sample account (${out.sample.journalDays} journal days).`,
      `A credited Focus session: ${perSession} bytes in the snapshot (record ${out.focus.sessionBytes}, journal marker ${out.focus.markerBytes}).`,
    ].join("\n"),
  );
  await db.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
