"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Goal, GoalStatus } from "@/lib/types";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { batchAccountWrites, didAccountSnapshotWriteFail } from "@/lib/account/scope";
import { canAccessFeature } from "@/lib/features";
import { computeGoalProgress, emptyGoal, goalPortfolio, goalViewCounts, type GoalData, type GoalProgress } from "@/lib/goals";
import { weeklyGoalItems } from "@/lib/weekly-goal-items";
import {
  DEFAULT_FILTER,
  categoryCounts,
  chooseFocus,
  glance as glanceOf,
  goalMatches,
  isFiltering,
  revealGoal,
  sortGoals,
  sortWeekly,
  usedCategories,
  weeklyMatches,
  type FocusReason,
  type LibraryFilter,
} from "@/lib/ascend";
import { useAccount } from "@/components/account/account-session";
import { useFeatureAccess } from "@/components/features/feature-access";
import { Loading } from "@/components/ui/loading";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { useToday } from "@/lib/hooks";
import { AscendOverview, type SavedNote } from "./ascend-overview";
import { AscendStudio, type StudioResult } from "./ascend-studio";
import { AscendWorkspace } from "./ascend-workspace";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — Short Term Goals: Decide. Begin. Progress. Achieve.
   Three views, one at a time, each with its place in the browser's
   history so the phone's back gesture moves within the page:

     /goals                 the Achievement Space (focus, goals,
                            achievements, shared Roadmap targets)
     /goals?goal=<id>       one goal's workspace
     /goals?studio=new      the Goal Studio, a new goal
     /goals?edit=<id>       the Goal Studio, editing that goal

   The addresses the rest of the app already uses still work:
   /goals?goal=<id> opens the goal; /goals?new=1 (with &intent= from
   the habit form, and &from= to go back afterwards) opens the Studio.
   A link to a goal that no longer exists says so, on the goals page.

   Finish returns to where the Studio was opened from, with the goal
   brought into view (a filter that would hide it makes way) and marked
   for a moment. Completing a goal is celebrated once, where it was
   completed, and only then.
   ════════════════════════════════════════════════════════════════ */

type Origin = { kind: "space" } | { kind: "workspace"; id: string } | { kind: "external"; label: string; href: string };

type Screen =
  | { kind: "space" }
  | { kind: "workspace"; id: string }
  | { kind: "studio"; goal: Goal; isNew: boolean; intent?: string; origin: Origin; focusDeadline?: boolean };

interface HistoryState {
  goals: "space" | "workspace" | "studio";
  id?: string;
  depth: number;
}

/** Pages that send a student here to make a goal, and back. */
const ORIGINS: Record<string, { label: string; href: string }> = {
  habits: { label: "Back to My Habits", href: "/habits" },
  wellbeing: { label: "Back to My Health", href: "/wellbeing" },
};

const stateOf = (s: Screen, d: number): HistoryState =>
  s.kind === "space" ? { goals: "space", depth: 0 } : s.kind === "workspace" ? { goals: "workspace", id: s.id, depth: d } : { goals: "studio", id: s.isNew ? "new" : s.goal.id, depth: d };
const urlOf = (s: Screen) =>
  s.kind === "space" ? "/goals" : s.kind === "workspace" ? `/goals?goal=${encodeURIComponent(s.id)}` : s.isNew ? "/goals?studio=new" : `/goals?edit=${encodeURIComponent(s.goal.id)}`;
/** The app's scroller. */
const main = () => document.querySelector<HTMLElement>("main");

const HIGHLIGHT_MS = 2600;
/** The mark draws itself once per visit, the first time the page shows. */
let revealedThisVisit = false;

export function AscendApp() {
  const hydrated = useHasHydrated();
  const router = useRouter();
  const params = useSearchParams();
  const { mode, accountId } = useAccount();
  const goals = useChronicle((s) => s.goals);
  const plans = useChronicle((s) => s.plans);
  const journal = useChronicle((s) => s.journal);
  const subjects = useChronicle((s) => s.subjects);
  const mocks = useChronicle((s) => s.mocks);
  const revisions = useChronicle((s) => s.revisions);
  const books = useChronicle((s) => s.books);
  const currentAffairs = useChronicle((s) => s.currentAffairs);
  const reflections = useChronicle((s) => s.reflections);
  const mistakes = useChronicle((s) => s.mistakes);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const setGoalStatus = useChronicle((s) => s.setGoalStatus);
  const deleteGoal = useChronicle((s) => s.deleteGoal);
  const roadmapEnabled = canAccessFeature(useFeatureAccess(), "roadmap");
  const today = useToday();
  const confirm = useConfirm();
  const toast = useToast();

  const [screen, setScreenState] = useState<Screen>({ kind: "space" });
  const [filter, setFilter] = useState<LibraryFilter>(DEFAULT_FILTER);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedNote | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [celebrating, setCelebrating] = useState<{ id: string; focusReason: FocusReason | null; order: string[] } | null>(null);
  const [reveal] = useState(() => !revealedThisVisit);
  const screenRef = useRef<Screen>(screen);
  const depth = useRef(0);
  const ownPops = useRef(0);
  const studioDirty = useRef(false);
  const started = useRef(false);
  const account = useRef(accountId);
  const spaceScroll = useRef(0);

  const setScreen = useCallback((next: Screen) => {
    screenRef.current = next;
    setScreenState(next);
  }, []);

  useEffect(() => {
    if (screen.kind === "space") revealedThisVisit = true;
  }, [screen.kind]);

  /* ── the records ────────────────────────────────────────────── */

  const data: GoalData = useMemo(
    () => ({ journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog, plans }),
    [journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog, plans],
  );
  const all = useMemo(() => goals.map((g) => computeGoalProgress(g, data, today)), [goals, data, today]);
  const byId = useMemo(() => new Map(all.map((p) => [p.goal.id, p])), [all]);
  const weekly = useMemo(() => (roadmapEnabled ? weeklyGoalItems(plans, today) : []), [plans, today, roadmapEnabled]);
  const portfolio = useMemo(() => goalPortfolio(all), [all]);
  const viewCounts = useMemo(() => goalViewCounts(all), [all]);
  const counts = { active: viewCounts.active, completed: viewCounts.completed, all: viewCounts.all };
  const categories = useMemo(() => usedCategories(goals, weekly.length > 0), [goals, weekly.length]);
  const perCategory = useMemo(() => categoryCounts(all, filter, today), [all, filter, today]);

  const focus = useMemo(() => {
    // A goal completed from the focus stays there while it's celebrated.
    if (celebrating?.focusReason) {
      const p = byId.get(celebrating.id);
      if (p) return { p, reason: celebrating.focusReason };
    }
    return chooseFocus(all);
  }, [all, byId, celebrating]);

  const shown = useMemo(() => {
    const keep = (p: GoalProgress) => goalMatches(p, filter, today) || (celebrating?.id === p.goal.id && filter.view === "active" && !isFiltering(filter));
    const list = sortGoals(all.filter(keep), filter.sort);
    if (!celebrating) return list;
    // While a goal is celebrated in the list, everything stays where it was.
    const at = (id: string) => {
      const i = celebrating.order.indexOf(id);
      return i < 0 ? Number.MAX_SAFE_INTEGER : i;
    };
    return [...list].sort((a, b) => at(a.goal.id) - at(b.goal.id));
  }, [all, filter, celebrating, today]);
  // With no goals of your own there is no list to switch between Active and
  // Completed, so the shared targets show open and completed together
  // (archived plans' still only under All goals, once there is a list).
  const noGoals = goals.length === 0;
  const weeklyShown = useMemo(
    () => sortWeekly(weekly.filter((r) => (noGoals ? !r.archived : weeklyMatches(r, filter))), filter.sort),
    [weekly, filter, noGoals],
  );
  const glance = useMemo(() => glanceOf(all, portfolio, weekly, today), [all, portfolio, weekly, today]);

  /* ── moving between views ───────────────────────────────────── */

  const push = useCallback(
    (next: Screen) => {
      if (screenRef.current.kind === "space") spaceScroll.current = main()?.scrollTop ?? 0;
      depth.current += 1;
      window.history.pushState(stateOf(next, depth.current), "", urlOf(next));
      setScreen(next);
      requestAnimationFrame(() => main()?.scrollTo({ top: 0 }));
    },
    [setScreen],
  );

  /**
   * Back `n` entries this page added, as the browser's own back would, so the
   * phone's back gesture afterwards leaves the page rather than re-entering a
   * view. False when they can't be popped (the page opened on a view by a
   * link), and the caller replaces the address instead.
   */
  const pop = useCallback((n: number): boolean => {
    const ours = typeof (window.history.state as HistoryState | null)?.goals === "string";
    if (n > 0 && ours && depth.current >= n) {
      ownPops.current += 1;
      window.history.go(-n);
      depth.current -= n;
      return true;
    }
    return false;
  }, []);

  const toSpace = useCallback(
    (restoreScroll = true) => {
      if (!pop(depth.current)) {
        depth.current = 0;
        window.history.replaceState({ goals: "space", depth: 0 } satisfies HistoryState, "", "/goals");
      }
      setScreen({ kind: "space" });
      if (restoreScroll) requestAnimationFrame(() => main()?.scrollTo({ top: spaceScroll.current }));
    },
    [pop, setScreen],
  );

  /** Back to one goal's workspace, one entry down. */
  const toWorkspace = useCallback(
    (id: string) => {
      if (!pop(1)) window.history.replaceState(stateOf({ kind: "workspace", id }, depth.current), "", urlOf({ kind: "workspace", id }));
      setScreen({ kind: "workspace", id });
    },
    [pop, setScreen],
  );

  const openGoal = useCallback(
    (id: string) => {
      if (!useChronicle.getState().goals.some((g) => g.id === id)) {
        setNotice("That goal isn't here any more. It may have been deleted.");
        return;
      }
      setSaved(null);
      setCelebrating((c) => (c?.id === id ? null : c));
      if (screenRef.current.kind === "workspace") {
        window.history.replaceState(stateOf({ kind: "workspace", id }, depth.current), "", urlOf({ kind: "workspace", id }));
        setScreen({ kind: "workspace", id });
        return;
      }
      push({ kind: "workspace", id });
    },
    [push, setScreen],
  );

  const newGoal = useCallback(
    (intent?: string, origin: Origin = { kind: "space" }) => {
      setSaved(null);
      setCelebrating(null);
      push({ kind: "studio", goal: emptyGoal(), isNew: true, intent, origin });
    },
    [push],
  );

  const editGoal = useCallback(
    (id: string, focusDeadline = false) => {
      const g = useChronicle.getState().goals.find((x) => x.id === id);
      if (!g) {
        setNotice("That goal isn't here any more. It may have been deleted.");
        return;
      }
      const from = screenRef.current;
      setSaved(null);
      push({ kind: "studio", goal: g, isNew: false, origin: from.kind === "workspace" ? { kind: "workspace", id: from.id } : { kind: "space" }, focusDeadline });
    },
    [push],
  );

  /** The address as the page opens, or as another page links here while it's open. */
  const enter = useCallback(
    (q: URLSearchParams) => {
      const all = useChronicle.getState().goals;
      const exists = (id: string) => all.some((g) => g.id === id);
      const goalId = q.get("goal");
      const editId = q.get("edit");
      const from = ORIGINS[q.get("from") ?? ""];
      depth.current = 0;
      window.history.replaceState({ goals: "space", depth: 0 } satisfies HistoryState, "", "/goals");
      setScreen({ kind: "space" });
      if (q.get("new") === "1" || q.get("studio") === "new") {
        const intent = q.get("intent")?.slice(0, 200) || undefined;
        newGoal(intent, from ? { kind: "external", ...from } : { kind: "space" });
      } else if (editId) {
        if (exists(editId)) {
          push({ kind: "workspace", id: editId });
          editGoal(editId);
        } else setNotice("That goal isn't here any more. It may have been deleted.");
      } else if (goalId) {
        if (exists(goalId)) push({ kind: "workspace", id: goalId });
        else setNotice("That goal isn't here any more. It may have been deleted.");
      }
    },
    [setScreen, newGoal, editGoal, push],
  );

  // As the page opens.
  useEffect(() => {
    if (!hydrated || started.current) return;
    started.current = true;
    enter(new URLSearchParams(window.location.search));
    // Only once, when the records are ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  // Another page (or a walkthrough's last step) linking here while the page is open.
  const query = params?.toString() ?? "";
  useEffect(() => {
    if (!hydrated || !started.current) return;
    if (typeof (window.history.state as HistoryState | null)?.goals === "string") return;
    if (!query) return;
    enter(new URLSearchParams(query));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, hydrated]);

  // The browser's back and forward: the view follows the history entry. A Studio with
  // unsaved work stays, and asks first.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      if (ownPops.current > 0) {
        ownPops.current -= 1;
        return;
      }
      const cur = screenRef.current;
      if (cur.kind === "studio" && studioDirty.current) {
        window.history.pushState(stateOf(cur, depth.current), "", urlOf(cur));
        void confirm({
          title: cur.isNew ? "Leave without creating this goal?" : "Leave without saving your changes?",
          description: cur.isNew ? "What you've set up here isn't saved." : "The goal stays exactly as it was.",
          confirmLabel: cur.isNew ? "Discard goal" : "Discard changes",
          cancelLabel: "Keep editing",
          tone: "danger",
        }).then((ok) => {
          if (!ok) return;
          studioDirty.current = false;
          leaveRef.current(cur, { kind: "left" });
        });
        return;
      }
      const st = e.state as HistoryState | null;
      const goalsNow = useChronicle.getState().goals;
      if (st?.goals === "workspace" && st.id && goalsNow.some((g) => g.id === st.id)) {
        depth.current = st.depth ?? 1;
        setScreen({ kind: "workspace", id: st.id });
      } else if (st?.goals === "studio" && st.id && st.id !== "new" && goalsNow.some((g) => g.id === st.id)) {
        depth.current = st.depth ?? 1;
        setScreen({ kind: "studio", goal: goalsNow.find((g) => g.id === st.id)!, isNew: false, origin: { kind: "space" } });
      } else {
        depth.current = 0;
        setScreen({ kind: "space" });
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Another account: whatever was open belonged to the last one.
  useEffect(() => {
    if (account.current === accountId) return;
    account.current = accountId;
    studioDirty.current = false;
    setCelebrating(null);
    setSaved(null);
    setHighlight(null);
    setFilter(DEFAULT_FILTER);
    depth.current = 0;
    setScreen({ kind: "space" });
  }, [accountId, setScreen]);

  // A goal open in its workspace, deleted elsewhere: back to the goals, saying so.
  useEffect(() => {
    if (screen.kind === "workspace" && hydrated && started.current && !byId.has(screen.id)) {
      setNotice("That goal was deleted, so it's no longer here.");
      toSpace(false);
    }
  }, [screen, byId, hydrated, toSpace]);

  useEffect(() => {
    if (!highlight) return;
    const t = window.setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    return () => window.clearTimeout(t);
  }, [highlight]);

  // The goal just saved: brought into view, and the keyboard taken to it.
  useEffect(() => {
    if (!highlight || screen.kind !== "space") return;
    const id = requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`main [data-goal-id="${CSS.escape(highlight)}"]`);
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: "auto" });
      el.querySelector<HTMLElement>("button[aria-label^='Open goal']")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [highlight, screen.kind]);

  /* ── Finish, and leaving the Studio ─────────────────────────── */

  const leaveStudio = useCallback(
    (s: Screen, r: StudioResult) => {
      if (s.kind !== "studio") return;
      studioDirty.current = false;
      const origin = s.origin;
      if (origin.kind === "external") {
        if (r.kind === "saved") {
          const g = r.outcome.goal;
          toast({ title: `“${g.title}” created`, description: "It's in Short Term Goals.", action: { label: "View goal", onClick: () => router.push(`/goals?goal=${encodeURIComponent(g.id)}`) } });
        }
        depth.current = 0;
        router.replace(origin.href);
        return;
      }
      if (r.kind === "saved") {
        const g = r.outcome.goal;
        setSaved({ id: g.id, title: g.title, isNew: r.outcome.isNew, status: { phase: "saved", at: r.outcome.at, durability: r.outcome.durability } });
        setHighlight(g.id);
        if (origin.kind === "workspace" && !r.outcome.isNew && g.id === origin.id) {
          toWorkspace(g.id);
          return;
        }
        const p = computeGoalProgress(g, data, today);
        setFilter((f) => revealGoal(p, f, today));
        toSpace(false);
        return;
      }
      if (origin.kind === "workspace" && useChronicle.getState().goals.some((g) => g.id === origin.id)) {
        toWorkspace(origin.id);
        return;
      }
      toSpace(true);
    },
    [toast, router, toWorkspace, toSpace, data, today],
  );
  const leaveRef = useRef(leaveStudio);
  leaveRef.current = leaveStudio;

  /* ── completing, pausing, deleting ──────────────────────────── */

  /** A status change through the store, kept only if the browser keeps it. */
  const changeStatus = useCallback(
    (id: string, status: GoalStatus): boolean => {
      const before = useChronicle.getState().goals.find((g) => g.id === id);
      if (!before) return false;
      batchAccountWrites(() => setGoalStatus(id, status));
      const back = useChronicle.getState().goals.find((g) => g.id === id);
      if (back?.status !== status || (mode !== "demo" && didAccountSnapshotWriteFail())) {
        // Not kept: put it back as it was, and say so.
        if (back && back.status !== before.status) useChronicle.getState().upsertGoal(before);
        setNotice("Couldn't save that change: this browser didn't keep it. Try again.");
        return false;
      }
      return true;
    },
    [setGoalStatus, mode],
  );

  const complete = useCallback(
    (p: GoalProgress) => {
      const order = shown.map((x) => x.goal.id);
      const wasFocus = focus?.p.goal.id === p.goal.id ? focus.reason : null;
      if (!changeStatus(p.goal.id, "Completed")) return;
      setHighlight(null);
      setCelebrating({ id: p.goal.id, focusReason: wasFocus, order });
    },
    [changeStatus, shown, focus],
  );

  const undoComplete = useCallback(
    (p: GoalProgress) => {
      if (!changeStatus(p.goal.id, "Active")) return;
      setCelebrating(null);
      setHighlight(p.goal.id);
    },
    [changeStatus],
  );

  const setStatus = useCallback(
    (p: GoalProgress, s: GoalStatus) => {
      if (s === p.goal.status) return;
      if (s === "Completed") return complete(p);
      if (!changeStatus(p.goal.id, s)) return;
      setCelebrating((c) => (c?.id === p.goal.id ? null : c));
      if (s === "Paused") setNotice(`“${p.goal.title}” is paused. Resume it whenever you like.`);
      if (s === "Active" && (p.goal.status === "Completed" || p.goal.status === "Missed")) setNotice(`“${p.goal.title}” is open again.`);
    },
    [changeStatus, complete],
  );

  const remove = useCallback(
    async (g: Goal) => {
      const links = (g.journalDates?.length ?? 0) + (g.fileIds?.length ?? 0);
      const ok = await confirm({
        title: "Delete this goal?",
        description: `“${g.title}” and its steps, history and notes will be removed.${links ? " Linked journal days and files are not deleted." : ""}`,
        confirmLabel: "Delete goal",
      });
      if (!ok) return;
      deleteGoal(g.id);
      setCelebrating((c) => (c?.id === g.id ? null : c));
      setNotice(`“${g.title}” was deleted.`);
      if (screenRef.current.kind === "workspace") toSpace(false);
    },
    [confirm, deleteGoal, toSpace],
  );

  const seeAchievements = useCallback(() => {
    setCelebrating(null);
    setFilter((f) => ({ ...f, view: "completed", refine: null, query: "", category: "all" }));
    if (screenRef.current.kind !== "space") toSpace(false);
    window.setTimeout(() => document.getElementById("ascend-library-title")?.scrollIntoView({ block: "start" }), 80);
  }, [toSpace]);

  // Leaving the space ends a celebration there.
  useEffect(() => {
    if (screen.kind === "studio") setCelebrating(null);
  }, [screen.kind]);

  /** A new view or filter: a celebration in the list has been seen. */
  const changeFilter = (f: LibraryFilter) => {
    setCelebrating(null);
    setFilter(f);
  };

  if (!hydrated) return <Loading />;

  const handlers = {
    onOpen: openGoal,
    onEdit: editGoal,
    onPause: (p: GoalProgress) => setStatus(p, "Paused"),
    onComplete: complete,
    onUndoComplete: undoComplete,
  };

  return (
    <div className={styles.ascend} data-screen={screen.kind}>
      {screen.kind === "studio" ? (
        <AscendStudio
          key={screen.isNew ? `new:${screen.goal.id}` : `edit:${screen.goal.id}`}
          initial={screen.goal}
          isNew={screen.isNew}
          intent={screen.intent}
          data={data}
          backLabel={screen.origin.kind === "external" ? screen.origin.label : screen.origin.kind === "workspace" ? "Back to the goal" : "Back to goals"}
          focusDeadline={screen.focusDeadline}
          dirtyRef={studioDirty}
          onDone={(r) => leaveStudio(screenRef.current, r)}
        />
      ) : screen.kind === "workspace" && byId.get(screen.id) ? (
        <AscendWorkspace
          key={screen.id}
          p={byId.get(screen.id)!}
          data={data}
          today={today}
          roadmapEnabled={roadmapEnabled}
          celebrating={celebrating?.id === screen.id}
          highlight={highlight === screen.id}
          onBack={() => {
            setCelebrating(null);
            toSpace(true);
          }}
          onEdit={(focusDeadline) => editGoal(screen.id, focusDeadline)}
          onDelete={(g) => void remove(g)}
          onComplete={complete}
          onUndoComplete={undoComplete}
          onSetStatus={setStatus}
          onSeeAchievements={seeAchievements}
        />
      ) : (
        <AscendOverview
          reveal={reveal}
          empty={goals.length === 0}
          today={today}
          mode={mode}
          focus={focus}
          focusHighlight={Boolean(highlight && focus?.p.goal.id === highlight)}
          celebrating={celebrating?.id ?? null}
          attention={glance.attention}
          library={{ filter, onFilter: changeFilter, shown, counts, categories, categoryCounts: perCategory, highlight, total: goals.length }}
          weekly={{ rows: weeklyShown, total: weekly.length }}
          glance={glance}
          saved={saved}
          notice={notice}
          onDismissSaved={() => setSaved(null)}
          onDismissNotice={() => setNotice(null)}
          onNew={(intent) => newGoal(intent)}
          onOpen={openGoal}
          handlers={handlers}
        />
      )}
    </div>
  );
}
