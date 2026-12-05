/* ════════════════════════════════════════════════════════════════
   SIGNAL — load benchmark
   How long SIGNAL's worker takes to plan and send for 100, 1,000 and
   10,000 accounts that all become due in the same minute (a single-zone
   audience at the start of a window: the worst case for this app, whose
   students are mostly in one time zone).

     node --import tsx scripts/signal-benchmark.ts
     node --import tsx scripts/signal-benchmark.ts --sizes=100,1000 --push-ms=120 --rtt-ms=25 --concurrency=16

   Real: the migration's functions (claims, leases, plan commits, per-device
   outcomes) in Postgres, the privacy projection the dispatcher reads, the
   planner and the policy, the worker tick with its time budgets (20 s of
   planning, 40 s in all, as on Vercel), and realistic accounts.
   Simulated, and said so in the results: the database is PGlite (Postgres
   compiled to WebAssembly, in this process, one connection), each call to it
   waits `--rtt-ms` first, standing in for the trip to Supabase; and the push
   service is a wait of about `--push-ms` per push, with 1% of subscriptions
   gone (410) and 2% of sends failing once (503) and retried.
   ════════════════════════════════════════════════════════════════ */

import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { PGlite } from "@electric-sql/pglite";
import { planAccount, type ContextEvent, type PlanContext, type PlanDevice } from "@/lib/signal/planner";
import { runSignalTick, type ClaimedDelivery, type SignalTickDeps, type TickResult } from "@/lib/signal/relay";
import { NEW_ACCOUNT_SIGNAL } from "@/lib/signal/settings";
import type { Snapshot } from "@/lib/push-dispatch";

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
const arg = (name: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const SIZES = arg("sizes", "100,1000,10000").split(",").map(Number).filter((n) => n > 0);
const PUSH_MS = Number(arg("push-ms", "120"));
const RTT_MS = Number(arg("rtt-ms", "25"));
const CONCURRENCY = Number(arg("concurrency", "32"));
/** Scheduler calls running at once (Supabase Cron with a second job, say): they share the queue through its leases. */
const WORKERS = Math.max(1, Number(arg("workers", "1")));
const CADENCE_S = 120;
const OUT = arg("out", "benchmark.json");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

/** A zone where it's late morning now: the day's rhythm has a window open, and it isn't quiet hours. */
const ZONES = ["Pacific/Kiritimati", "Pacific/Auckland", "Australia/Sydney", "Asia/Tokyo", "Asia/Shanghai", "Asia/Bangkok", "Asia/Dhaka", "Asia/Kolkata", "Asia/Karachi", "Asia/Dubai", "Europe/Moscow", "Europe/Athens", "Europe/Paris", "UTC", "Atlantic/Azores", "America/Noronha", "America/Sao_Paulo", "America/Halifax", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu", "Pacific/Pago_Pago"];
const hourIn = (z: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: z, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
const ZONE = ZONES.find((z) => hourIn(z) >= 11 && hourIn(z) <= 13) ?? "UTC";
const dayIn = (shift: number) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(Date.now() + shift * 86_400_000));

/** One realistic account: three weeks of records, revisions and mistakes coming due, goals, habits, a Roadmap week, a mock. */
function snapshot(): Snapshot {
  const journal = Array.from({ length: 20 }, (_, i) => ({
    id: `j${i}`, date: dayIn(-(i + 1)), blocks: [{ subjectId: "polity", hours: 2 }, { subjectId: "economy", hours: 1.5 }], totalHours: 3.5,
    mood: 3, energy: 3, motivation: 4, focus: 3, notes: "Read two chapters, made notes, revised the morning's topics.",
  }));
  const revisions = Array.from({ length: 30 }, (_, i) => ({
    id: `r${i}`, subjectId: i % 2 ? "polity" : "history", topic: `Topic ${i}`, addedOn: dayIn(-40),
    nextDue: dayIn(i < 3 ? -2 : i < 5 ? 0 : i), intervalDays: 3, repetitions: 2, confidence: 3,
  }));
  const habits = [
    { id: "h1", name: "Read the newspaper", cadence: "daily", createdOn: dayIn(-30), log: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [dayIn(-(i + 1)), true])) },
    { id: "h2", name: "Answer writing", cadence: "daily", createdOn: dayIn(-30), remindAt: "21:00", log: {} },
    { id: "h3", name: "Revise notes", cadence: "daily", createdOn: dayIn(-30), log: {} },
  ];
  const goals = [
    { id: "g1", title: "Finish Laxmikanth", horizon: "short", status: "Active", createdOn: dayIn(-20), deadline: dayIn(2), metric: "manual", target: 30, current: 22 },
    { id: "g2", title: "Ten mocks this month", horizon: "short", status: "Active", createdOn: dayIn(-10), deadline: dayIn(20), metric: "manual", target: 10, current: 3 },
  ];
  const plans = [{
    id: "p1", level: "week", start: dayIn(-2), end: dayIn(4), title: "This week",
    items: Array.from({ length: 6 }, (_, i) => ({ id: `a${i}`, kind: "activity", title: `Activity ${i}`, status: i < 2 ? "completed" : "notStarted", targetDate: dayIn(i - 2), completedOn: i < 2 ? dayIn(i - 2) : undefined })),
  }];
  return {
    profile: { name: "Student", targetExam: "UPSC CSE 2028", examDate: "2028-05-28", attemptNumber: 1, optionalSubject: "", startDate: dayIn(-60), dailyHourTarget: 8, onboardedAt: dayIn(-60), timezone: ZONE },
    journal, revisions, habits, goals, plans,
    mistakes: Array.from({ length: 5 }, (_, i) => ({ id: `m${i}`, subjectId: "polity", question: "x", correctAnswer: "y", addedOn: dayIn(-10), nextReview: dayIn(i - 2), interval: 1, reviews: [] })),
    mocks: [{ id: "k1", date: dayIn(-20), type: "Prelims", name: "Test 1", score: 92, maxScore: 200 }],
    notify: { ...NEW_ACCOUNT_SIGNAL, enabled: true, deliver: true, quietFrom: 22, quietTo: 7, minGapMinutes: 45, reminderHour: 18, mutedRules: [], mutedCategories: [] },
  } as unknown as Snapshot;
}

async function freshDb(): Promise<PGlite> {
  const shim = /const SUPABASE_SHIM = `([\s\S]*?)`;/.exec(read("scripts/test-db.mjs"))?.[1] ?? "";
  if (!shim.includes("create role anon")) throw new Error("Supabase shim not found in scripts/test-db.mjs");
  const db = new PGlite();
  await db.exec(shim);
  await db.exec(read("supabase/tests/storage_shim.sql"));
  await db.exec(read("supabase/tests/realtime_shim.sql"));
  await db.exec(read("supabase/schema.sql"));
  for (const f of readdirSync(join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) await db.exec(read(join("supabase/migrations", f)));
  await db.query("insert into public.platform_settings (key, value) values ('signal_relay', '\"everyone\"') on conflict (key) do update set value = excluded.value");
  return db;
}

async function populate(db: PGlite, n: number): Promise<{ accounts: number; devices: number; seconds: number }> {
  const t0 = performance.now();
  await db.query("insert into auth.users (id, email) select gen_random_uuid(), 'bench-' || g || '@example.com' from generate_series(1, $1::int) g", [n]);
  await db.query("insert into public.chronicle_state (user_id, data) select id, $1::jsonb from auth.users where email like 'bench-%'", [JSON.stringify(snapshot())]);
  // One device each, and a second for every other account: 1.5 on average.
  await db.query(
    `insert into public.chronicle_push_subscriptions (user_id, endpoint, key_p256dh, key_auth, platform, timezone)
     select u.id, 'https://fcm.googleapis.com/fcm/send/bench-' || u.id || '-' || d, 'k', 'a', case d when 1 then 'android' else 'windows' end, $1
       from auth.users u cross join generate_series(1, 2) d
      where u.email like 'bench-%' and (d = 1 or abs(hashtext(u.id::text)) % 2 = 0)`,
    [ZONE],
  );
  // All due in the same minute: the start of a window.
  await db.query("insert into public.signal_accounts (user_id, next_plan_at) select id, now() - interval '1 minute' from auth.users where email like 'bench-%' on conflict (user_id) do update set next_plan_at = excluded.next_plan_at");
  const devices = Number((await db.query<{ c: number }>("select count(*)::int as c from public.chronicle_push_subscriptions")).rows[0].c);
  return { accounts: n, devices, seconds: (performance.now() - t0) / 1000 };
}

type Timings = Record<string, number[]>;
/** When planning and sending began and ended in a tick, across its workers (performance.now()). */
interface Marks {
  planStart: number;
  planEnd: number;
  sendStart: number;
  sendEnd: number;
}
const noMarks = (): Marks => ({ planStart: Infinity, planEnd: -Infinity, sendStart: Infinity, sendEnd: -Infinity });
const pct = (list: number[], p: number) => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v === null || v === undefined ? null : String(v));
const pgArray = (ids: string[]) => `{${ids.join(",")}}`;

/** The worker's database and push service, as the dispatch route wires them (lib/signal/server.ts), against PGlite. */
function benchDeps(db: PGlite, owner: string, timings: Timings, gone: Set<string>, flaky: Set<string>, marks: Marks = noMarks()): SignalTickDeps {
  const started = Date.now();
  const call = async <T>(name: string, sql: string, params: unknown[] = []): Promise<T[]> => {
    const t0 = performance.now();
    if (RTT_MS) await sleep(RTT_MS);
    const rows = (await db.query<T>(sql, params)).rows;
    (timings[name] ??= []).push(performance.now() - t0);
    return rows;
  };
  return {
    now: () => new Date(),
    elapsed: () => Date.now() - started,
    owner,
    publishDueCampaigns: async () => Number((await call<{ n: number }>("publish_due_campaigns", "select public.signal_publish_due_campaigns() as n"))[0]?.n ?? 0),
    claimAccounts: async (limit, lease) => {
      const t = performance.now();
      const ids = (await call<{ id: string }>("claim_accounts", "select public.signal_claim_accounts($1, $2, $3, 'everyone') as id", [owner, limit, lease])).map((r) => r.id);
      if (ids.length) marks.planStart = Math.min(marks.planStart, t);
      return ids;
    },
    loadAccounts: async (ids) => {
      const arr = pgArray(ids);
      const snaps = await call<{ user_id: string; data: Snapshot }>("dispatch_snapshots", "select user_id, data from public.chronicle_dispatch_snapshots($1::uuid[])", [arr]);
      const ctx = await call<{ user_id: string; devices: PlanDevice[]; events: ContextEvent[]; legacy: PlanContext["legacyLog"]; focus_until: unknown; present: boolean }>(
        "plan_context",
        "select * from public.signal_plan_context($1::uuid[])",
        [arr],
      );
      const eligible = await call<{ ids: string[] | string }>("eligible_users", "select public.platform_push_eligible_users($1::uuid[]) as ids", [arr]);
      const raw = eligible[0]?.ids ?? [];
      const allowed = new Set(Array.isArray(raw) ? raw : String(raw).replace(/[{}]/g, "").split(",").filter(Boolean));
      const snapshots = new Map(snaps.map((r) => [r.user_id, r.data]));
      const devices = new Map<string, PlanDevice[]>();
      const context = new Map<string, PlanContext>();
      for (const r of ctx) {
        devices.set(r.user_id, allowed.has(r.user_id) ? (r.devices ?? []) : []);
        context.set(r.user_id, { events: r.events ?? [], legacyLog: r.legacy ?? null, focusUntil: iso(r.focus_until), present: r.present === true });
      }
      return { snapshots, devices, context };
    },
    commitPlans: async (plans) => {
      const r = (await call<{ r: { committed: number; events: number; deliveries: number } }>("plan_commit", "select public.signal_plan_commit($1, $2::jsonb) as r", [owner, JSON.stringify(plans)]))[0]?.r;
      marks.planEnd = Math.max(marks.planEnd, performance.now());
      return r ?? null;
    },
    releaseAccounts: async (ids, next) => {
      await call("release_accounts", "select public.signal_release_accounts($1, $2::uuid[], $3)", [owner, pgArray(ids), next.toISOString()]);
    },
    claimDeliveries: async (limit, lease) => {
      const t = performance.now();
      const rows = (await call<ClaimedDelivery>("claim_deliveries", "select * from public.signal_claim_deliveries($1, $2, $3)", [owner, limit, lease])).map((d) => ({
        ...d,
        expires_at: iso(d.expires_at) as string,
      }));
      if (rows.length) marks.sendStart = Math.min(marks.sendStart, t);
      return rows;
    },
    recheckDeliveries: async (ids) => {
      const rows = await call<{ delivery_id: string; reason: string }>("recheck_deliveries", "select * from public.signal_recheck_deliveries($1, $2::uuid[])", [owner, pgArray(ids)]);
      return new Map(rows.map((r) => [r.delivery_id, r.reason]));
    },
    finishDeliveries: async (results) => {
      await call("finish_deliveries", "select public.signal_finish_deliveries($1, $2::jsonb)", [owner, JSON.stringify(results)]);
      if (results.length) marks.sendEnd = Math.max(marks.sendEnd, performance.now());
    },
    send: async (d) => {
      await sleep(PUSH_MS * (0.6 + Math.random() * 0.8));
      if (gone.has(d.subscription_id)) throw Object.assign(new Error("Gone"), { statusCode: 410 });
      if (flaky.has(d.subscription_id) && d.attempts === 1) throw Object.assign(new Error("Service unavailable"), { statusCode: 503, headers: {} });
    },
    issueAction: async () => true,
    revokeAction: async () => undefined,
    token: () => randomBytes(32).toString("hex"),
    sha256: sha,
  };
}

interface SizeResult {
  accounts: number;
  devices: number;
  setupSeconds: number;
  ticks: { n: number; seconds: number; planned: number; events: number; queued: number; sent: number; accepted: number; retrying: number; gone: number; failed: number; more: boolean }[];
  ticksToPlanAll: number;
  ticksToFinish: number;
  minutesAtCadence: number;
  planPerSecond: number;
  pushesPerSecond: number;
  plannerMicrosPerAccount: number;
  idleTickMs: number;
  rpc: Record<string, { calls: number; p50: number | null; p95: number | null }>;
  final: Record<string, number>;
  checks: { oneInterruptionEach: boolean; duplicateEvents: number; duplicateDeliveries: number; retiredDevices: number };
}

async function runSize(n: number): Promise<SizeResult> {
  const db = await freshDb();
  const setup = await populate(db, n);
  const subs = (await db.query<{ id: string }>("select id from public.chronicle_push_subscriptions order by id")).rows.map((r) => r.id);
  // 1% of subscriptions ended at the push service; 2% fail once and succeed on the retry.
  const gone = new Set(subs.filter((_, i) => i % 100 === 7));
  const flaky = new Set(subs.filter((_, i) => i % 50 === 3));
  const timings: Timings = {};

  // The planner on its own: microseconds per account, from real snapshots.
  const sample = (await db.query<{ id: string }>("select id from auth.users where email like 'bench-%' limit 200")).rows.map((r) => r.id);
  const probe = benchDeps(db, "probe", {}, gone, flaky);
  const loaded = await probe.loadAccounts(sample);
  const t0 = performance.now();
  for (const id of sample) planAccount(id, loaded!.snapshots.get(id), loaded!.devices.get(id) ?? [], loaded!.context.get(id) ?? { events: [] }, new Date());
  const plannerMicros = ((performance.now() - t0) * 1000) / sample.length;

  const ticks: SizeResult["ticks"] = [];
  let plannedAll = 0;
  let plannedTotal = 0;
  let planSeconds = 0;
  let sendSeconds = 0;
  let pushes = 0;
  for (let i = 1; i <= 60; i++) {
    const tick: Timings = {};
    const marks = noMarks();
    const started = performance.now();
    const all: TickResult[] = await Promise.all(
      Array.from({ length: WORKERS }, (_, w) => runSignalTick(benchDeps(db, `bench-${i}-${w}`, tick, gone, flaky, marks), { concurrency: CONCURRENCY })),
    );
    const seconds = (performance.now() - started) / 1000;
    for (const [k, v] of Object.entries(tick)) (timings[k] ??= []).push(...v);
    const r = all.reduce((a, x) => ({ ...a, planned: a.planned + x.planned, events: a.events + x.events, queued: a.queued + x.queued, sent: a.sent + x.sent, accepted: a.accepted + x.accepted, retrying: a.retrying + x.retrying, gone: a.gone + x.gone, failed: a.failed + x.failed, more: a.more || x.more }));
    // Wall-clock time of each phase, from its first claim to its last write.
    if (r.planned) planSeconds += Math.max(0, marks.planEnd - marks.planStart) / 1000;
    if (r.sent) {
      pushes += r.sent;
      sendSeconds += Math.max(0, marks.sendEnd - marks.sendStart) / 1000;
    }
    ticks.push({ n: i, seconds, planned: r.planned, events: r.events, queued: r.queued, sent: r.sent, accepted: r.accepted, retrying: r.retrying, gone: r.gone, failed: r.failed, more: r.more });
    plannedTotal += r.planned;
    if (!plannedAll && plannedTotal >= n) plannedAll = i;
    /*
     * The next scheduler call comes two minutes after this one: whatever is
     * due by then (a retry's wait, mostly under a minute) is due for it. So
     * each tick here stands for one call of a 2-minute cadence, without the
     * benchmark waiting the two minutes.
     */
    await db.query("update public.signal_deliveries set next_attempt_at = now() where status = 'retrying' and next_attempt_at <= now() + make_interval(secs => $1::int)", [CADENCE_S]);
    const pending = Number((await db.query<{ c: number }>("select count(*)::int as c from public.signal_deliveries where status in ('queued', 'retrying', 'processing')")).rows[0].c);
    const due = Number((await db.query<{ c: number }>("select count(*)::int as c from public.signal_accounts where next_plan_at <= now()")).rows[0].c);
    if (pending === 0 && due === 0) break;
  }
  const finishTick = ticks.length;

  // An idle tick: what every scheduler call costs when nothing is due.
  const idleStart = performance.now();
  await runSignalTick(benchDeps(db, "idle", {}, gone, flaky));
  const idleTickMs = performance.now() - idleStart;

  const final = Object.fromEntries(
    (await db.query<{ status: string; c: number }>("select status, count(*)::int as c from public.signal_deliveries group by status")).rows.map((r) => [r.status, Number(r.c)]),
  );
  const perAccount = (await db.query<{ c: number }>("select count(distinct group_key)::int as c from public.signal_events where kind = 'reminder' group by user_id")).rows;
  const dupEvents = Number((await db.query<{ c: number }>("select count(*)::int as c from (select user_id, key, round from public.signal_events group by 1, 2, 3 having count(*) > 1) x")).rows[0].c);
  const dupDeliveries = Number((await db.query<{ c: number }>("select count(*)::int as c from (select event_id, subscription_id from public.signal_deliveries group by 1, 2 having count(*) > 1) x")).rows[0].c);
  const retired = Number((await db.query<{ c: number }>("select count(*)::int as c from public.chronicle_push_subscriptions where retired_at is not null")).rows[0].c);
  await db.close();
  const rpc: SizeResult["rpc"] = {};
  for (const [name, list] of Object.entries(timings)) rpc[name] = { calls: list.length, p50: pct(list, 50), p95: pct(list, 95) };
  return {
    accounts: n,
    devices: setup.devices,
    setupSeconds: setup.seconds,
    ticks,
    ticksToPlanAll: plannedAll,
    ticksToFinish: finishTick,
    minutesAtCadence: ((finishTick - 1) * CADENCE_S + (ticks[ticks.length - 1]?.seconds ?? 0)) / 60,
    planPerSecond: n / Math.max(0.001, planSeconds),
    pushesPerSecond: pushes / Math.max(0.001, sendSeconds),
    plannerMicrosPerAccount: plannerMicros,
    idleTickMs,
    rpc,
    final,
    checks: { oneInterruptionEach: perAccount.length === n && perAccount.every((r) => Number(r.c) === 1), duplicateEvents: dupEvents, duplicateDeliveries: dupDeliveries, retiredDevices: retired },
  };
}

async function main() {
  console.log(`SIGNAL benchmark · zone ${ZONE} (${hourIn(ZONE)}:00 there) · push ≈${PUSH_MS} ms · database round trip ${RTT_MS} ms · ${CONCURRENCY} sends at once · ${WORKERS} worker${WORKERS === 1 ? "" : "s"} per call · ticks of 20 s planning / 40 s in all`);
  const results: SizeResult[] = [];
  for (const n of SIZES) {
    process.stdout.write(`\n${n.toLocaleString("en-GB")} accounts … `);
    const r = await runSize(n);
    results.push(r);
    console.log(`done: ${r.ticksToFinish} ticks, ${r.minutesAtCadence.toFixed(1)} min at a 2-minute cadence`);
    for (const t of r.ticks) {
      console.log(`  tick ${t.n}: ${t.seconds.toFixed(1)} s · planned ${t.planned} · events ${t.events} · queued ${t.queued} · sent ${t.sent} (accepted ${t.accepted}, retrying ${t.retrying}, gone ${t.gone}, failed ${t.failed})${t.more ? " · more left" : ""}`);
    }
  }
  console.log("\n| Accounts | Devices | Ticks to plan all | Ticks until every push finished | At a 2-minute cadence | Planning | Sending | Planner per account | Idle tick |");
  console.log("|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const r of results) {
    console.log(
      `| ${r.accounts.toLocaleString("en-GB")} | ${r.devices.toLocaleString("en-GB")} | ${r.ticksToPlanAll} | ${r.ticksToFinish} | ${r.minutesAtCadence.toFixed(1)} min | ${Math.round(r.planPerSecond)} accounts/s | ${Math.round(r.pushesPerSecond)} pushes/s | ${Math.round(r.plannerMicrosPerAccount)} µs | ${Math.round(r.idleTickMs)} ms |`,
    );
  }
  console.log("\nDatabase calls (ms, including the simulated round trip):");
  for (const r of results) {
    console.log(`  ${r.accounts}: ${Object.entries(r.rpc).map(([k, v]) => `${k} p50 ${v.p50?.toFixed(0)} p95 ${v.p95?.toFixed(0)} (${v.calls})`).join(" · ")}`);
    console.log(`     final deliveries ${JSON.stringify(r.final)} · checks ${JSON.stringify(r.checks)}`);
  }
  const out = join(root, "docs", "signal");
  mkdirSync(out, { recursive: true });
  writeFileSync(
    join(out, OUT),
    `${JSON.stringify({ ranAt: new Date().toISOString(), zone: ZONE, pushMs: PUSH_MS, rttMs: RTT_MS, concurrency: CONCURRENCY, workers: WORKERS, node: process.version, results }, null, 2)}\n`,
  );
  console.log(`\nWrote docs/signal/${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
