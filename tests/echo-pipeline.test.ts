import { test } from "node:test";
import assert from "node:assert/strict";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { approve } from "@/lib/echo/actions/protocol";
import type { ActionProposal, EchoResult } from "@/lib/echo/types";
import { accountId, request, snapshotOf, STUDY_ONLY, TODAY, YESTERDAY } from "./echo/fixtures";
import { amount, data, only, propose } from "./echo/harness";

/* PROJECT ECHO — intent, reconciliation and validation, end to end up to the confirmation boundary. */

const study = (p: ActionProposal) => (p.params?.action === "journal.day.apply" ? p.params.studyMinutes : undefined);
const byField = (r: EchoResult, field: string) => r.proposals.filter((p) => p.fieldId === field);

test("five ways of talking about two hours give five different actions", async () => {
  const add = only(await propose("Add two hours of Polity yesterday."));
  const set = only(await propose("Set Polity study time to two hours yesterday."));
  const correct = only(await propose("Change my History entry to Polity."));
  const another = only(await propose("I studied another two hours."));
  const total = only(await propose("I studied two hours in total."));
  for (const p of [add, set, correct, another, total]) assert.equal(p.state, "valid", `${p.source.text}: ${p.reasons}`);

  assert.deepEqual([add.operation, amount(add, "existing"), amount(add), study(add)?.mode, study(add)?.minutes], ["increment", 180, 300, "append-row", 120]);
  assert.deepEqual([set.operation, amount(set, "existing"), amount(set), study(set)?.mode, study(set)?.minutes], ["replace", 180, 120, "replace-row", 120]);
  assert.deepEqual([correct.operation, correct.fieldId, correct.params?.action === "journal.day.apply" && correct.params.correction], ["correct", "journal.study.subject", { fromSubjectId: "modern-history", toSubjectId: "polity" }]);
  assert.deepEqual([another.operation, amount(another, "existing"), amount(another), study(another)?.subjectId], ["increment", 90, 210, "modern-history"]);
  assert.deepEqual([total.operation, amount(total, "existing"), amount(total), study(total)?.mode], ["replace", 90, 120, "replace-row"]);
  const distinct = new Set([add, set, correct, another, total].map((p) => JSON.stringify(p.params)));
  assert.equal(distinct.size, 5);
});

test("180 minutes of Polity: two more hours makes 300; a total of two hours makes 120, shown as a reduction", async () => {
  const more = only(await propose("Yesterday I studied two more hours of Polity"));
  assert.deepEqual([more.state, amount(more, "existing"), amount(more), amount(more, "delta")], ["valid", 180, 300, 120]);
  assert.deepEqual(more.warnings, []);
  const total = only(await propose("Make my total Polity study time two hours yesterday"));
  assert.deepEqual([total.state, amount(total, "existing"), amount(total), amount(total, "delta")], ["valid", 180, 120, -60]);
  assert.ok(total.warnings.includes("reduces_existing_value"));
  assert.equal(total.operation, "replace");
});

test("nothing there yet is a create; the same amount again is already recorded", async () => {
  const create = only(await propose("Studied Geography for 2 hours"));
  assert.deepEqual([create.state, create.operation, amount(create, "existing"), amount(create)], ["valid", "create", null, 120]);
  assert.equal(create.effectiveDate, TODAY);
  const again = only(await propose("Yesterday I studied Polity for three hours"));
  assert.deepEqual([again.state, again.operation], ["noop", "noop"]);
  assert.ok(again.reasons.includes("already_recorded"));
  assert.equal(again.params, null);
});

test("an amount that could be added or be the total is asked about, and the answer decides", async () => {
  const r = await propose("I studied Polity for two hours yesterday", { requestId: "ask-1" });
  const p = only(r);
  assert.equal(p.state, "ambiguous");
  assert.ok(p.reasons.includes("ambiguous_add_or_set"));
  assert.deepEqual(p.options.map((o) => o.choice), [{ kind: "mode", mode: "add" }, { kind: "mode", mode: "set" }]);
  const added = only(await propose("I studied Polity for two hours yesterday", { requestId: "ask-1", clarifications: [{ changeKey: p.changeKey, choice: { kind: "mode", mode: "add" } }] }));
  assert.deepEqual([added.state, amount(added)], ["valid", 300]);
  const set = only(await propose("I studied Polity for two hours yesterday", { requestId: "ask-1", clarifications: [{ changeKey: p.changeKey, choice: { kind: "mode", mode: "set" } }] }));
  assert.deepEqual([set.state, amount(set)], ["valid", 120]);
});

test("another litre is added to the day's water", async () => {
  const p = only(await propose("drank another litre of water"));
  assert.deepEqual([p.fieldId, p.state, p.operation, amount(p, "existing"), amount(p)], ["life.waterLiters", "valid", "increment", 1, 2]);
  assert.equal(p.recordKey, `life:${TODAY}`);
});

test("the demo: four records in four modules from one sentence", async () => {
  const text = "Yesterday I studied Polity for three hours, revised Fundamental Rights, drank another litre of water and completed my weekly History objective.";
  const d = structuredClone(data());
  d.journal = d.journal.filter((j) => j.date !== YESTERDAY);
  const r = await propose(text, { data: d });
  assert.equal(r.status, "ok");
  assert.deepEqual(r.proposals.map((p) => [p.fieldId, p.state, p.operation, p.effectiveDate]), [
    ["journal.study.minutes", "valid", "create", YESTERDAY],
    ["journal.revisionSessions", "valid", "append", YESTERDAY],
    ["life.waterLiters", "valid", "increment", YESTERDAY],
    ["roadmap.item.status", "valid", "complete", YESTERDAY],
  ]);
  const [s, rev, water, item] = r.proposals;
  assert.equal(amount(s), 180);
  assert.equal(rev.params?.action === "journal.day.apply" && rev.params.revision?.revisionItemId, "rev-fr");
  assert.deepEqual([amount(water, "existing"), amount(water)], [2, 3]);
  assert.equal(item.params?.action === "roadmap.target.complete" && item.params.intent.itemId, "item-gandhi");
  // One journal write for the day; the study and the revision share it.
  assert.equal(s.writeGroup, rev.writeGroup);
  assert.ok(r.proposals.every((p) => p.requiresConfirmation));
});

test("two different totals for the same thing conflict; neither is kept silently", async () => {
  const r = await propose("Set polity to 2 hours today. Set polity to 3 hours today.");
  assert.equal(r.status, "needs_attention");
  assert.deepEqual(r.proposals.map((p) => p.state), ["conflicting", "conflicting"]);
  assert.ok(r.proposals.every((p) => p.reasons.includes("conflicting_values") && p.params === null));
});

test("corrections: a clash with an existing row, a row that isn't there", async () => {
  const d = structuredClone(data());
  d.journal = d.journal.map((j) => (j.date === TODAY ? { ...j, blocks: [...j.blocks, { subjectId: "polity", hours: 1 }] } : j));
  const clash = only(await propose("Change my History entry to Polity.", { data: d }));
  assert.equal(clash.state, "conflicting");
  assert.ok(clash.reasons.includes("correction_conflict"));
  const missing = only(await propose("Change my Geography entry to Polity."));
  assert.equal(missing.state, "invalid");
  assert.ok(missing.reasons.includes("correction_target_missing"));
});

test("the day's limits are the journal's: 24 hours, no future, one row to replace", async () => {
  const over = only(await propose("studied economy for 25 hours yesterday"));
  assert.deepEqual([over.state, over.reasons], ["invalid", ["day_total_exceeds_24h"]]);
  const plus = only(await propose("Yesterday I studied 22 more hours of Polity"));
  assert.ok(plus.reasons.includes("day_total_exceeds_24h"));
  const future = only(await propose("Tomorrow I will study polity for 2 hours"));
  assert.deepEqual([future.state, future.effectiveDate], ["invalid", "2026-11-26"]);
  assert.ok(future.reasons.includes("date_in_future"));
  const rows = only(await propose("Set economy study time to 2 hours day before yesterday"));
  assert.deepEqual([rows.state, rows.reasons], ["invalid", ["multiple_rows_for_subject"]]);
});

test("a clause said twice is a duplicate, not twice the time", async () => {
  const r = await propose("Studied geography for 2 hours. Studied geography for 2 hours.");
  assert.deepEqual(r.proposals.map((p) => p.state), ["valid", "duplicate"]);
});

test("revisions: due items are linked, others asked about or recorded freehand", async () => {
  const due = only(await propose("revised Fundamental Rights"));
  assert.equal(due.params?.action === "journal.day.apply" && due.params.revision?.revisionItemId, "rev-fr");
  assert.ok(due.downstream.some((d) => d.effect === "revision_advanced"));
  const r = await propose("revised DPSP", { requestId: "dpsp" });
  const notDue = only(r);
  assert.deepEqual([notDue.state, notDue.reasons], ["needs_info", ["revision_not_due"]]);
  const freehand = only(await propose("revised DPSP", { requestId: "dpsp", clarifications: [{ changeKey: notDue.changeKey, choice: { kind: "freehand_revision" } }] }));
  assert.equal(freehand.state, "valid");
  assert.equal(freehand.params?.action === "journal.day.apply" && freehand.params.revision?.revisionItemId, null);
  const offQueue = only(await propose("revised Climatology"));
  assert.equal(offQueue.state, "valid");
  assert.ok(offQueue.warnings.includes("not_on_revision_queue"));
  const forgot = only(await propose("revised Fundamental Rights but couldn't recall it"));
  assert.equal(forgot.params?.action === "journal.day.apply" && forgot.params.revision?.recalled, false);
});

test("what the app fills in by itself becomes a notice, never a write", async () => {
  const topic = await propose("completed Federalism");
  assert.equal(byField(topic, "journal.completedTopics")[0].state, "valid");
  assert.equal(byField(topic, "roadmap.item.status").length, 0);
  assert.deepEqual(topic.notices.map((n) => [n.code, n.ref?.id]), [["weekly_target_matches_topic", "item-federalism"]]);
  const habit = await propose("completed my daily study habit");
  assert.deepEqual([habit.proposals.length, habit.notices[0]?.code], [0, "habit_updates_automatically"]);
  const goal = await propose("my prelims study hours goal is at 30");
  assert.deepEqual([goal.proposals.length, goal.notices[0]?.code], [0, "goal_measures_automatically"]);
});

test("goals, milestones, habits and books", async () => {
  const goal = only(await propose("my answer writing goal is at 15 in total"));
  assert.deepEqual([goal.state, amount(goal, "existing"), amount(goal), goal.params?.action], ["valid", 10, 15, "goal.reading.log"]);
  const more = only(await propose("logged 5 more answers for my answer writing goal"));
  assert.deepEqual([more.state, amount(more)], ["valid", 15]);
  const ms = only(await propose("completed the first 25 answers milestone"));
  assert.deepEqual([ms.state, ms.params?.action === "goal.milestone.complete" && ms.params.milestoneId], ["valid", "ms-25"]);
  const habits = await propose("Read the newspaper and no social media today");
  assert.deepEqual(habits.proposals.map((p) => p.params?.action === "habit.checkin.set" && p.params.habitId), ["news", "nosocial"]);
  const pages = only(await propose("read 30 pages of Laxmikanth"));
  assert.deepEqual([pages.state, amount(pages, "existing"), amount(pages)], ["valid", 120, 150]);
  const over = only(await propose("Laxmikanth page 950"));
  assert.deepEqual([over.state, over.reasons], ["invalid", ["exceeds_total_pages"]]);
  const done = only(await propose("finished Laxmikanth"));
  assert.deepEqual([done.state, amount(done)], ["valid", 900]);
  assert.ok(done.warnings.includes("book_will_complete"));
});

test("planned items: only this week's, only ones that can still be done", async () => {
  const deferred = only(await propose("completed my weekly essay activity"));
  assert.deepEqual([deferred.state, deferred.reasons], ["invalid", ["plan_item_not_completable"]]);
  const objective = only(await propose("completed my weekly polity objective"));
  assert.equal(objective.params?.action === "roadmap.target.complete" && objective.params.intent.itemId, "item-federalism");
  assert.equal(objective.params?.action === "roadmap.target.complete" && objective.params.intent.expectedStatus, "notStarted");
});

test("readings: ratings, nights, units and what can't be stored exactly", async () => {
  const mood = only(await propose("mood 4"));
  assert.deepEqual([mood.fieldId, mood.state, amount(mood, "existing"), amount(mood)], ["journal.mood", "valid", 3, 4]);
  assert.ok(only(await propose("mood 7")).reasons.includes("value_out_of_range"));
  assert.equal(amount(only(await propose("my focus was 4 out of 5"))), 4);
  const night = only(await propose("Last night I slept at 11:30 pm and woke up at 6 am"));
  assert.deepEqual([night.state, night.recordKey, night.proposed], ["valid", `life:${TODAY}`, { kind: "night", bedtime: "23:30", wakeTime: "06:00", hoursMinutes: null, quality: null }]);
  const midnight = only(await propose("slept at midnight, woke at 7"));
  assert.deepEqual(midnight.proposed, { kind: "night", bedtime: "00:00", wakeTime: "07:00", hoursMinutes: null, quality: null });
  const swapped = only(await propose("slept at 9 am and woke up at 8 am"));
  assert.ok(swapped.reasons.includes("sleep_interval_invalid"));
  assert.ok(only(await propose("drank 3 glasses of water")).reasons.includes("unsupported_unit"));
  assert.ok(only(await propose("weighed 72")).reasons.includes("ambiguous_unit"));
  assert.ok(only(await propose("deep work 50 minutes")).reasons.includes("value_not_representable"));
  assert.ok(only(await propose("meditated 12.5 minutes")).reasons.includes("value_not_representable"));
  assert.ok(only(await propose("weighed another 2 kg")).reasons.includes("operation_not_allowed"));
  const run = await propose("ran 5 km in 30 minutes");
  assert.deepEqual(run.proposals.map((p) => [p.fieldId, amount(p)]), [["life.runKm", 5], ["life.exerciseMinutes", 30]]);
});

test("health readings need the request's permission, and aren't even loaded without it", async () => {
  const r = await propose("drank another litre of water", { permissions: STUDY_ONLY });
  const p = only(r);
  assert.equal(p.state, "invalid");
  assert.ok(p.reasons.includes("health_permission_required"));
  assert.ok(!r.diagnostics.some((d) => d.code === "read:lifeLog"));
  const study = await propose("Studied geography for 2 hours", { permissions: { health: true, diary: false } });
  assert.ok(!study.diagnostics.some((d) => d.code === "read:lifeLog"), "no reading named, so none loaded");
});

test("an ambiguous date is asked about, and the chosen one is used", async () => {
  const r = await propose("kal geography 2 ghante", { requestId: "kal" });
  const p = only(r);
  assert.equal(p.state, "ambiguous");
  assert.ok(p.reasons.includes("ambiguous_date"));
  assert.deepEqual(p.options.map((o) => o.choice), [{ kind: "date", date: "2026-11-24" }, { kind: "date", date: "2026-11-26" }]);
  const chosen = only(await propose("kal geography 2 ghante", { requestId: "kal", clarifications: [{ changeKey: p.changeKey, choice: { kind: "date", date: "2026-11-24" } }] }));
  assert.deepEqual([chosen.state, chosen.effectiveDate], ["valid", "2026-11-24"]);
});

test("a change built on an earlier one depends on it, and can't be approved without it", async () => {
  const r = await propose("Studied Economy for 2 hours, then another hour");
  const [first, second] = r.proposals;
  assert.deepEqual([amount(first), amount(second)], [120, 180]);
  assert.deepEqual(second.dependsOn, [first.proposalId]);
  assert.deepEqual(approve(r, [second.proposalId], "t"), { refused: "dependency_failed", proposalId: second.proposalId });
  assert.ok("digest" in approve(r, [first.proposalId, second.proposalId], "t"));
});

test("the same request over the same records gives the same result, byte for byte", async () => {
  const text = "Yesterday I studied two more hours of Polity, revised Fundamental Rights, drank another litre of water and completed my weekly History objective.";
  const a = await propose(text, { requestId: "same" });
  const b = await new EchoOrchestrator().propose(request(text, { requestId: "same" }), snapshotOf(structuredClone(data()), accountId("medium-a")));
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const c = await propose(text, { requestId: "other" });
  assert.notEqual(a.batchId, c.batchId);
  assert.deepEqual(a.proposals.map((p) => p.params), c.proposals.map((p) => p.params));
});

test("a clarification can't point a write at a habit or goal the app fills in itself", async () => {
  const r = await propose("ticked off answer writing", { requestId: "pick" });
  const p = only(r);
  const automatic = only(await propose("ticked off answer writing", { requestId: "pick", clarifications: [{ changeKey: p.changeKey, choice: { kind: "entity", role: "habit", id: "meditate" } }] }));
  assert.deepEqual([automatic.state, automatic.reasons], ["invalid", ["automatic_habit_not_writable"]]);
  const g = await propose("my answer writing goal is at 15 in total", { requestId: "goal-pick" });
  const measured = only(await propose("my answer writing goal is at 15 in total", { requestId: "goal-pick", clarifications: [{ changeKey: only(g).changeKey, choice: { kind: "entity", role: "goal", id: "g-hours" } }] }));
  assert.deepEqual([measured.state, measured.reasons], ["invalid", ["measured_goal_not_writable"]]);
});
