"use client";

import { useMemo } from "react";
import { useChronicle } from "@/lib/store";
import { useToday } from "@/lib/hooks";
import { canAccessFeature, type FeatureKey } from "@/lib/features";
import { buildRecommendations, visibleRecommendations, type ShownRecommendation } from "@/lib/coach";
import { todayHabits, type HabitToday } from "@/lib/habit-engine";
import type { GoalData } from "@/lib/goals";
import type { Profile } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useAccount } from "@/components/account/account-session";
import { useHabitContext } from "@/components/habits/habit-ui";
import {
  examState,
  goalsModel,
  habitsModel,
  homeStage,
  journeyDay,
  lifeModel,
  planModel,
  reviewModel,
  revisionModel,
  studyModel,
} from "@/lib/genesis/home-context";
import { nextSteps } from "@/lib/genesis/next-step";
import { momentsOfProgress } from "@/lib/genesis/moments";
import { useDayPhase } from "./use-day-phase";
import { putOffFingerprints, useHomeMemory } from "./home-memory";

/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — everything Home shows, read once
   Each part is memoised on the store slices it reads and nothing else,
   so a habit check-in recounts today's habits and the next step, not a
   year of journal days, and a minute on Home recomputes nothing. The
   Study Coach's engine only runs once the account is established, the
   only stage at which Home uses its suggestions.
   ════════════════════════════════════════════════════════════════ */

const NO_COACH: { shown: ShownRecommendation[]; ids: ReadonlySet<string> } = { shown: [], ids: new Set() };

export function useHomeModel() {
  const today = useToday();
  const phase = useDayPhase();
  const access = useFeatureAccess();
  const { accountId } = useAccount();
  const { memory, putOff, acknowledge } = useHomeMemory(accountId ?? "none");

  const journal = useChronicle((s) => s.journal);
  const mocks = useChronicle((s) => s.mocks);
  const revisions = useChronicle((s) => s.revisions);
  const plans = useChronicle((s) => s.plans);
  const goals = useChronicle((s) => s.goals);
  const habits = useChronicle((s) => s.habits);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const subjects = useChronicle((s) => s.subjects);
  const books = useChronicle((s) => s.books);
  const currentAffairs = useChronicle((s) => s.currentAffairs);
  // Goals that count diary entries see the count, exactly as on the Goals page; no text is read.
  const reflections = useChronicle((s) => s.reflections);
  const mistakes = useChronicle((s) => s.mistakes);
  const reviews = useChronicle((s) => s.reviews);
  const coachLog = useChronicle((s) => s.coach);
  const target = useChronicle((s) => s.profile.dailyHourTarget);
  const weekStart = useChronicle((s) => s.profile.weekStart);
  const lifeFields = useChronicle((s) => s.profile.lifeFields);
  const examDate = useChronicle((s) => s.profile.examDate);
  const targetExam = useChronicle((s) => s.profile.targetExam);
  const startDate = useChronicle((s) => s.profile.startDate);
  const name = useChronicle((s) => s.profile.name);
  const mission = useChronicle((s) => s.profile.mission);

  const study = useMemo(() => studyModel(journal, mocks, revisions, today, target), [journal, mocks, revisions, today, target]);
  const revision = useMemo(() => revisionModel(revisions, today), [revisions, today]);
  const plan = useMemo(() => planModel(plans, today, weekStart), [plans, today, weekStart]);
  const goalData = useMemo<GoalData>(
    () => ({ journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog, plans }),
    [journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog, plans],
  );
  const goalsM = useMemo(() => goalsModel(goals, goalData, today), [goals, goalData, today]);
  const ctx = useHabitContext();
  const habitList = useMemo<HabitToday[]>(
    // What's still open first, as on My Habits.
    () => [...todayHabits(habits, ctx)].sort((a, b) => Number(a.done) - Number(b.done) || b.progress - a.progress),
    [habits, ctx],
  );
  const habitsM = useMemo(() => habitsModel(habits, habitList), [habits, habitList]);
  const life = useMemo(() => lifeModel(lifeLog, journal, today, { lifeFields }), [lifeLog, journal, today, lifeFields]);
  const review = useMemo(() => reviewModel(reviews, journal, today), [reviews, journal, today]);
  const stage = homeStage({ study, plan, goals: goalsM, habits, revisions: revisions.length });

  const can = useMemo(() => (f: FeatureKey) => canAccessFeature(access, f), [access]);

  const coach = useMemo(() => {
    if (stage !== "motion" || !canAccessFeature(access, "coach")) return NO_COACH;
    // The coach reads these profile fields; the rest of the profile (walkthrough records, Focus) can't change it.
    const profile = { ...useChronicle.getState().profile, dailyHourTarget: target, weekStart, examDate, targetExam } as Profile;
    const recs = buildRecommendations({ profile, journal, subjects, revisions, plans, habits, goals, mocks, lifeLog, books, currentAffairs, mistakes }, today);
    return { shown: visibleRecommendations(recs, coachLog).shown, ids: new Set(recs.map((r) => r.id)) };
  }, [stage, access, target, weekStart, examDate, targetExam, journal, subjects, revisions, plans, habits, goals, mocks, lifeLog, books, currentAffairs, mistakes, coachLog, today]);

  const putOffMap = useMemo(() => putOffFingerprints(memory), [memory]);
  const steps = useMemo(
    () =>
      nextSteps({
        today,
        phase,
        stage,
        study,
        revision,
        plan,
        goals: goalsM,
        habits: habitsM,
        life,
        review,
        coach: coach.shown,
        coachIds: coach.ids,
        can,
        putOff: putOffMap,
      }),
    [today, phase, stage, study, revision, plan, goalsM, habitsM, life, review, coach, can, putOffMap],
  );

  const moments = useMemo(() => momentsOfProgress({ study, goals: goalsM, plan, revision }, formatDate), [study, goalsM, plan, revision]);
  // Today's subjects by name, for the Study line ("Polity 2h · Economy 1h 30m").
  const todaySubjects = useMemo(
    () => study.todayBlocks.slice(0, 3).map((b) => ({ name: subjects.find((x) => x.id === b.subjectId)?.name ?? "Unassigned", hours: b.hours })),
    [study.todayBlocks, subjects],
  );
  const exam = useMemo(() => examState(examDate, today), [examDate, today]);

  return {
    today,
    phase,
    stage,
    can,
    study,
    todaySubjects,
    revision,
    plan,
    goals: goalsM,
    habits: habitsM,
    habitList,
    life,
    steps,
    moments,
    memory,
    putOff,
    acknowledge,
    exam,
    profile: { name, mission, targetExam, examDate, journeyDay: journeyDay(startDate, today) },
  };
}

export type HomeModel = ReturnType<typeof useHomeModel>;
