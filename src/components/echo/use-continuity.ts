"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useOptionalAccount, useOptionalSyncStatus } from "@/components/account/account-session";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useFocus } from "@/components/focus/focus-provider";
import { buildContext, type ContinuitySource } from "@/lib/continuity/context";
import { dailyBriefing, type Briefing } from "@/lib/continuity/briefing";
import { decisionFor, stillCurrent } from "@/lib/continuity/lifecycle";
import { prioritize } from "@/lib/continuity/priority";
import type { ContextSnapshot, ContinuityFeatures, Recommendation, ScopeMode } from "@/lib/continuity/types";
import { useToday } from "@/lib/hooks";
import { useHasHydrated } from "@/lib/store";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoInternals, useEchoRecords } from "./echo-runtime";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — the context as Echo's workspace reads it
   The account's records (the store's own arrays, or Discover's sample
   copy), its day (rolling over at midnight), whether the records are in
   yet, how current they are, the features open to it and Echo's health
   permission, made into one ContextSnapshot. It is worked out again only
   when one of those changes: a keystroke in the composer changes none of
   them, so nothing is worked out on typing.

   The same scope is handed to the controller, so a typed question is
   answered from the context the home is showing.
   ════════════════════════════════════════════════════════════════ */

export interface Continuity {
  ctx: ContextSnapshot;
  briefing: Briefing;
  /** A signed-in account: pull other devices' saves now. Null where there's nothing to pull. */
  refresh: (() => void) | null;
  refreshing: boolean;
  /** "Not now": recorded as the Study Coach's own decision, if the recommendation is still what was shown. */
  notNow: (rec: Recommendation) => boolean;
  /** The student took its main action: accepted, which isn't done. */
  accept: (rec: Recommendation) => void;
}

export function useContinuity(state: EchoViewState, controller: EchoController): Continuity {
  const { mode, sample } = useEchoInternals();
  const account = useOptionalAccount();
  const syncStatus = useOptionalSyncStatus();
  const access = useFeatureAccess();
  const focus = useFocus();
  const hydrated = useHasHydrated();
  const today = useToday();

  const journal = useEchoRecords((s) => s.journal);
  const subjects = useEchoRecords((s) => s.subjects);
  const revisions = useEchoRecords((s) => s.revisions);
  const plans = useEchoRecords((s) => s.plans);
  const goals = useEchoRecords((s) => s.goals);
  const habits = useEchoRecords((s) => s.habits);
  const mocks = useEchoRecords((s) => s.mocks);
  const books = useEchoRecords((s) => s.books);
  const currentAffairs = useEchoRecords((s) => s.currentAffairs);
  const mistakes = useEchoRecords((s) => s.mistakes);
  const lifeLog = useEchoRecords((s) => s.lifeLog);
  const coach = useEchoRecords((s) => s.coach);
  const weekStart = useEchoRecords((s) => s.profile.weekStart);
  const dailyHourTarget = useEchoRecords((s) => s.profile.dailyHourTarget);
  const examDate = useEchoRecords((s) => s.profile.examDate);
  const targetExam = useEchoRecords((s) => s.profile.targetExam);
  const timezone = useEchoRecords((s) => s.profile.timezone);
  const optionalSubject = useEchoRecords((s) => s.profile.optionalSubject);
  const focusData = useEchoRecords((s) => s.profile.focus);
  const recordCoachDecision = useEchoRecords((s) => s.recordCoachDecision);

  const scopeMode: ScopeMode = sample ? "sample" : mode;
  const accountId = sample ? "sample" : (account?.accountId ?? null);
  const syncState = syncStatus?.sync;
  const sync = useMemo(() => (syncState ? { status: syncState.status ?? "idle", pending: Boolean(syncState.pending) } : null), [syncState]);
  const has = access.has;
  const focusOpen = focus.available && !sample;
  const features = useMemo<ContinuityFeatures>(
    () => ({
      journal: has("journal"),
      subjects: has("subjects"),
      revision: has("revision"),
      roadmap: has("roadmap"),
      goals: has("goals"),
      // A sample's suggestions never prepare the account's own Focus.
      focus: focusOpen,
      coach: has("coach"),
      life: has("life"),
    }),
    [has, focusOpen],
  );

  const source = useMemo<ContinuitySource>(
    () => ({
      journal,
      subjects,
      revisions,
      plans,
      goals,
      habits,
      mocks,
      books,
      currentAffairs,
      mistakes,
      lifeLog,
      coach,
      profile: { weekStart, dailyHourTarget, examDate, targetExam, timezone, optionalSubject, focus: focusData },
    }),
    [journal, subjects, revisions, plans, goals, habits, mocks, books, currentAffairs, mistakes, lifeLog, coach, weekStart, dailyHourTarget, examDate, targetExam, timezone, optionalSubject, focusData],
  );

  const health = state.permissions.health;
  const ctx = useMemo(
    () => buildContext({ accountId, mode: scopeMode, hydrated: sample || hydrated, sync, today, permissions: { health }, features, source }),
    [accountId, scopeMode, sample, hydrated, sync, today, health, features, source],
  );
  const briefing = useMemo(() => dailyBriefing(ctx), [ctx]);

  // Answers to typed questions read this same scope, and "Why?" explains what the home shows first.
  useEffect(() => {
    controller.setScope({ accountId, mode: scopeMode, sync, features });
  }, [controller, accountId, scopeMode, sync, features]);
  const primaryId = briefing.primary?.id ?? null;
  useEffect(() => {
    controller.noteRecommendation(primaryId);
  }, [controller, primaryId]);

  const [refreshing, setRefreshing] = useState(false);
  const canSync = scopeMode === "cloud" && Boolean(account);
  const syncAndWait = account?.syncAndWait;
  const refresh = useCallback(() => {
    if (!syncAndWait) return;
    setRefreshing(true);
    void syncAndWait(10_000)
      .catch(() => false)
      .finally(() => setRefreshing(false));
  }, [syncAndWait]);

  const notNow = useCallback(
    (rec: Recommendation) => {
      // Acted on only as it was shown: a recommendation whose records changed since isn't put away by an old press.
      const fresh = prioritize(ctx);
      const now = stillCurrent(rec, fresh.ranked);
      if (!now) return false;
      recordCoachDecision(decisionFor(now, "dismissed"));
      return true;
    },
    [ctx, recordCoachDecision],
  );
  const accept = useCallback(
    (rec: Recommendation) => {
      if (rec.class === 5 || rec.decision?.status === "accepted") return;
      const now = stillCurrent(rec, prioritize(ctx).ranked);
      if (now) recordCoachDecision(decisionFor(now, "accepted"));
    },
    [ctx, recordCoachDecision],
  );

  return { ctx, briefing, refresh: canSync ? refresh : null, refreshing, notNow, accept };
}
