"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Archive, ArchiveRestore, ArrowLeft, Copy, Flag, FolderOpen, Pencil, Plus, Search, SlidersHorizontal, Target, Trash2, X } from "lucide-react";
import type { PlanItemStatus, PlanPriority, RoadmapPlan } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import {
  ITEM_STATUSES,
  NO_FILTERS,
  PLAN_PRIORITIES,
  STATUS_LABEL,
  WEEKDAY_NAMES,
  formatDayShort,
  isArchived,
  isOverdue,
  monthLabel,
  monthsBetween,
  periodLabel,
  planContext,
  planName,
  searchRoadmap,
  usedCategories,
  weekStartOf,
  type RoadmapFilters,
} from "@/lib/roadmap";
import { activityShare, librarySections, summarize, type LevelFilter } from "@/lib/horizon";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { HowToFillButton } from "@/components/walkthrough/walkthrough-button";
import { cn } from "@/lib/utils";
import { LevelMark, MoreMenu, ProgressRing, useHorizon } from "./horizon-bits";
import { FinishBanner } from "./horizon-finish";
import { DeletePlanDialog, DuplicatePlanDialog } from "./plan-dialogs";
import { StatusBadge, useToday, useWeekStart } from "./shared";
import styles from "./horizon.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — My plans
   Every plan you've made, by where it stands in time: now, coming up,
   earlier, and (when asked for) archived. Each says its period, its
   own name, how much of its planned work is done (never "completed"
   just because its dates went by), its objectives and milestones, and
   what it's part of. All, yearly, monthly or weekly; "Find a plan…"
   searches titles, focus, objectives, notes and reviews, and the other
   filters (year, month, week, status, priority, goal, subject,
   category, archived) wait behind Filters. Edit, Duplicate, Archive,
   Restore and Delete are under each plan's More, with the same
   confirmations as before.
   ════════════════════════════════════════════════════════════════ */

export interface LibraryState {
  query: string;
  filters: RoadmapFilters;
  filtersOpen: boolean;
  showArchived: boolean;
}

export const NO_LIBRARY: LibraryState = { query: "", filters: NO_FILTERS, filtersOpen: false, showArchived: false };

const PAGE = 12;

const LEVEL_OPTIONS: { label: string; value: LevelFilter }[] = [
  { label: "All", value: "all" },
  { label: "Yearly", value: "year" },
  { label: "Monthly", value: "month" },
  { label: "Weekly", value: "week" },
];

/** Anything beyond the level narrowing the list: a word, a date, a status… */
export function isSearching(s: LibraryState): boolean {
  const f = s.filters;
  return Boolean(
    s.query.trim() ||
      f.year !== "all" ||
      f.month !== "all" ||
      f.week ||
      f.status !== "all" ||
      f.priority !== "all" ||
      f.goalId !== "all" ||
      f.subjectId !== "all" ||
      f.category !== "all",
  );
}

export function HorizonLibrary({
  plans,
  level,
  find,
  state,
  onState,
}: {
  plans: RoadmapPlan[];
  level: LevelFilter;
  find: boolean;
  state: LibraryState;
  onState: (s: LibraryState) => void;
}) {
  const nav = useHorizon();
  const today = useToday();
  const goals = useChronicle((s) => s.goals);
  const subjects = useChronicle((s) => s.subjects);
  const weekStart = useWeekStart();
  const updateProfile = useChronicle((s) => s.updateProfile);
  const setPlanArchived = useChronicle((s) => s.setPlanArchived);
  const toast = useToast();
  const search = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState<Record<string, number>>({});
  const [dialog, setDialog] = useState<{ kind: "delete" | "duplicate"; id: string } | null>(null);
  const notice = nav.notice && nav.notice.at === "library" ? nav.notice : null;
  const noticePlan = notice ? plans.find((p) => p.id === notice.planId) : undefined;

  useEffect(() => {
    if (find) requestAnimationFrame(() => search.current?.focus());
  }, [find]);

  const searching = isSearching(state);
  const results = useMemo(
    () => (searching ? searchRoadmap(plans, state.query, { ...state.filters, level, includeArchived: state.filters.includeArchived || state.showArchived }, today) : null),
    [searching, plans, state.query, state.filters, state.showArchived, level, today],
  );
  const sections = useMemo(() => librarySections(plans, today, level, state.showArchived), [plans, today, level, state.showArchived]);
  const ofLevel = plans.filter((p) => level === "all" || p.level === level);
  const archivedCount = ofLevel.filter((p) => isArchived(plans, p)).length;
  const liveCount = ofLevel.length - archivedCount;
  const dialogPlan = dialog ? plans.find((p) => p.id === dialog.id) : undefined;

  const set = (patch: Partial<LibraryState>) => onState({ ...state, ...patch });
  const setFilter = (patch: Partial<RoadmapFilters>) => onState({ ...state, filters: { ...state.filters, ...patch } });

  function actionsFor(p: RoadmapPlan) {
    const archived = isArchived(plans, p);
    return [
      { id: "open", label: "Open", icon: FolderOpen, onSelect: () => nav.go({ kind: "plan", planId: p.id }) },
      ...(!archived ? [{ id: "edit", label: "Edit plan", icon: Pencil, onSelect: () => nav.go({ kind: "studio", request: { mode: "edit" as const, planId: p.id } }) }] : []),
      { id: "duplicate", label: "Duplicate…", icon: Copy, onSelect: () => setDialog({ kind: "duplicate", id: p.id }) },
      ...(!p.parentId
        ? [
            {
              id: "archive",
              label: p.archivedAt ? "Restore" : "Archive",
              icon: p.archivedAt ? ArchiveRestore : Archive,
              note: p.archivedAt ? undefined : "Kept as history, with everything inside it",
              onSelect: () => {
                const was = Boolean(p.archivedAt);
                setPlanArchived(p.id, !was);
                toast({ title: was ? `“${planName(p)}” restored` : `“${planName(p)}” archived`, action: { label: "Undo", onClick: () => setPlanArchived(p.id, was) } });
              },
            },
          ]
        : []),
      { id: "delete", label: "Delete…", icon: Trash2, danger: true, onSelect: () => setDialog({ kind: "delete", id: p.id }) },
    ];
  }

  return (
    <div className={styles.view} data-testid="horizon-library">
      <button type="button" className={styles.backLink} onClick={() => nav.leave({ kind: "journey" })}>
        <ArrowLeft className="h-4 w-4" aria-hidden /> Roadmap
      </button>
      <header className={styles.libraryHead}>
        <div className="min-w-0">
          <div className={styles.heroTitleRow}>
            <h1 className={styles.pageTitle}>My plans</h1>
            <HowToFillButton />
          </div>
          <p className={styles.pageLede} data-testid="horizon-library-count">
            {liveCount === 0 && archivedCount === 0 ? "No plans here yet." : `${liveCount} ${liveCount === 1 ? "plan" : "plans"}${archivedCount ? ` · ${archivedCount} archived` : ""}`}
          </p>
        </div>
        <Button onClick={() => nav.go({ kind: "studio", request: { mode: "new", ...(level !== "all" ? { level } : {}) } })} data-testid="horizon-library-create">
          <Plus className="h-4 w-4" aria-hidden /> Create a plan
        </Button>
      </header>

      {notice && <FinishBanner notice={notice} plan={noticePlan} />}

      <div className={styles.libraryTools}>
        <div className={styles.levelSwitch} role="group" aria-label="Which plans">
          {LEVEL_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={level === o.value}
              className={styles.levelSwitchButton}
              onClick={() => {
                setShown({});
                nav.go({ kind: "library", level: o.value, find: false, overdue: false }, { replace: true });
              }}
              data-testid={`horizon-level-filter-${o.value}`}
            >
              {o.label}
            </button>
          ))}
        </div>
        {level === "week" && (
          <label className={styles.weekStart}>
            Weeks start on
            <Select value={String(weekStart)} onChange={(e) => updateProfile({ weekStart: Number(e.target.value) })} className="h-9 w-auto py-1 text-[0.8rem]">
              {WEEKDAY_NAMES.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>

      <Finder state={state} onState={onState} plans={plans} goals={goals} subjects={subjects} searchRef={search} setFilter={setFilter} />

      {searching && results ? (
        <Results results={results} goals={goals} today={today} count={results.plans.length + results.items.length} onClear={() => set({ query: "", filters: NO_FILTERS })} />
      ) : sections.length === 0 ? (
        <div className={styles.noMatch} data-testid="horizon-library-empty">
          <p>{level === "all" ? "No plans yet." : `No ${level === "year" ? "yearly" : level === "month" ? "monthly" : "weekly"} plans yet.`}</p>
          <Button variant="outline" onClick={() => nav.go({ kind: "studio", request: { mode: "new", ...(level !== "all" ? { level } : {}) } })}>
            <Plus className="h-4 w-4" aria-hidden /> Create {level === "all" ? "a plan" : `a ${level === "year" ? "yearly" : level === "month" ? "monthly" : "weekly"} plan`}
          </Button>
        </div>
      ) : (
        <div className={styles.sections}>
          {sections.map((s) => {
            const n = shown[s.key] ?? PAGE;
            return (
              <section key={s.key} aria-labelledby={`horizon-sec-${s.key}`} className={styles.librarySection} data-testid={`horizon-section-${s.key}`}>
                <div className={styles.libraryLabel}>
                  <h2 id={`horizon-sec-${s.key}`} className={styles.groupTitle}>
                    {s.title} <span className={styles.groupCount}>{s.plans.length}</span>
                  </h2>
                  <p className={styles.groupHint}>{s.hint}</p>
                </div>
                <ul className={styles.planList}>
                  {s.plans.slice(0, n).map((p, i) => (
                    <li key={p.id} className={styles.planItem}>
                      <PlanRow plan={p} plans={plans} today={today} index={i} highlight={notice?.planId === p.id} />
                      <MoreMenu label={`More for “${planName(p)}”`} actions={actionsFor(p)} className={styles.rowMore} testId={`horizon-more-${p.id}`} />
                    </li>
                  ))}
                </ul>
                {s.plans.length > n && (
                  <Button variant="subtle" onClick={() => setShown((m) => ({ ...m, [s.key]: n + PAGE }))} className="mt-2">
                    Show {Math.min(PAGE, s.plans.length - n)} more of {s.plans.length - n}
                  </Button>
                )}
              </section>
            );
          })}
        </div>
      )}

      {archivedCount > 0 && !searching && (
        <div className={styles.archivedToggle}>
          <Button variant={state.showArchived ? "outline" : "subtle"} size="sm" onClick={() => set({ showArchived: !state.showArchived })} aria-pressed={state.showArchived} data-testid="horizon-show-archived">
            <Archive className="h-3.5 w-3.5" aria-hidden /> {state.showArchived ? "Hide archived" : "Show archived"} ({archivedCount})
          </Button>
        </div>
      )}

      {dialogPlan && dialog?.kind === "delete" && (
        <DeletePlanDialog
          plan={dialogPlan}
          open
          onClose={() => setDialog(null)}
          onDeleted={() => {
            setDialog(null);
            toast({ title: "Plan deleted" });
          }}
        />
      )}
      {dialogPlan && dialog?.kind === "duplicate" && (
        <DuplicatePlanDialog
          plan={dialogPlan}
          open
          onClose={() => setDialog(null)}
          onDone={(id) => {
            setDialog(null);
            nav.go({ kind: "plan", planId: id });
          }}
        />
      )}
    </div>
  );
}

/* ── one plan ────────────────────────────────────────────────────── */

export function PlanRow({ plan, plans, today, index = 0, highlight = false }: { plan: RoadmapPlan; plans: RoadmapPlan[]; today: string; index?: number; highlight?: boolean }) {
  const nav = useHorizon();
  const sum = summarize(plans, plan, today);
  const c = sum.counts;
  const share = activityShare(c);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!highlight) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }, [highlight]);
  const facts = [
    c.total && c.objectives ? `${c.objectivesDone} of ${c.objectives} ${c.objectives === 1 ? "objective" : "objectives"}` : "",
    c.milestones && (c.total || c.objectives) ? `${c.milestonesDone} of ${c.milestones} ${c.milestones === 1 ? "milestone" : "milestones"}` : "",
    sum.rollup ? "with the plans inside it" : "",
  ].filter(Boolean);
  return (
    <button
      ref={ref}
      type="button"
      className={styles.planRow}
      style={{ "--i": Math.min(index, 8) } as React.CSSProperties}
      onClick={() => nav.go({ kind: "plan", planId: plan.id })}
      data-highlight={highlight ? "true" : undefined}
      data-when={sum.when}
      data-archived={sum.archived ? "true" : undefined}
      data-testid="horizon-plan-row"
      data-plan-id={plan.id}
    >
      <ProgressRing share={share} done={sum.allDone} size={40} className={styles.rowRing} />
      <span className={styles.rowText}>
        <span className={styles.rowTop}>
          <LevelMark level={plan.level} className={styles.inlineMark} />
          <span className={styles.rowPeriod}>{periodLabel(plan)}</span>
          <span className={styles.rowState} data-when={sum.when} data-archived={sum.archived ? "true" : undefined}>
            {sum.archived ? "Archived" : sum.when === "current" ? "Now" : sum.when === "upcoming" ? "Coming up" : "Ended"}
          </span>
        </span>
        <span className={styles.rowName} data-testid="horizon-plan-name">
          {planName(plan)}
        </span>
        <span className={styles.rowMeta}>
          <span>{sum.workLabel}</span>
          {facts.map((f) => (
            <span key={f}>{f}</span>
          ))}
          <span>{sum.parent ? `Part of ${planName(sum.parent)}` : plan.level === "year" ? "Yearly plan" : "On its own"}</span>
        </span>
      </span>
      {highlight && (
        <span className={styles.savedMark} aria-hidden data-testid="horizon-saved-mark">
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10" pathLength={1} />
            <path d="M7.5 12.5l3 3 6-6.5" pathLength={1} />
          </svg>
        </span>
      )}
      {highlight && <span className="sr-only">Just saved</span>}
    </button>
  );
}

/* ── finding ─────────────────────────────────────────────────────── */

function Finder({
  state,
  onState,
  plans,
  goals,
  subjects,
  searchRef,
  setFilter,
}: {
  state: LibraryState;
  onState: (s: LibraryState) => void;
  plans: RoadmapPlan[];
  goals: { id: string; title: string }[];
  subjects: { id: string; name: string }[];
  searchRef: React.RefObject<HTMLInputElement>;
  setFilter: (p: Partial<RoadmapFilters>) => void;
}) {
  const f = state.filters;
  const weekStart = useWeekStart();
  const years = useMemo(() => {
    const set = new Set<number>();
    for (const p of plans) for (let y = Number(p.start.slice(0, 4)); y <= Number(p.end.slice(0, 4)); y++) set.add(y);
    return [...set].sort((a, b) => b - a);
  }, [plans]);
  const months = useMemo(() => {
    const set = new Set<string>();
    for (const p of plans) for (const k of monthsBetween(p.start, p.end)) set.add(k);
    return [...set].sort((a, b) => b.localeCompare(a)).slice(0, 48);
  }, [plans]);
  const categories = useMemo(() => usedCategories(plans), [plans]);
  const usedSubjects = useMemo(() => {
    const ids = new Set<string>();
    for (const p of plans) for (const it of p.items ?? []) if (it.subjectId) ids.add(it.subjectId);
    return subjects.filter((s) => ids.has(s.id));
  }, [plans, subjects]);

  const chips: { key: string; label: string; clear: Partial<RoadmapFilters> }[] = [];
  if (f.year !== "all") chips.push({ key: "year", label: String(f.year), clear: { year: "all" } });
  if (f.month !== "all") chips.push({ key: "month", label: monthLabel(f.month), clear: { month: "all" } });
  if (f.week) chips.push({ key: "week", label: `Week of ${formatDayShort(f.week)}`, clear: { week: "" } });
  if (f.status !== "all") chips.push({ key: "status", label: f.status === "overdue" ? "Past their date" : STATUS_LABEL[f.status], clear: { status: "all" } });
  if (f.priority !== "all") chips.push({ key: "priority", label: `${f.priority} priority`, clear: { priority: "all" } });
  if (f.goalId !== "all") chips.push({ key: "goal", label: goals.find((g) => g.id === f.goalId)?.title ?? "A goal", clear: { goalId: "all" } });
  if (f.subjectId !== "all") chips.push({ key: "subject", label: subjects.find((s) => s.id === f.subjectId)?.name ?? "A subject", clear: { subjectId: "all" } });
  if (f.category !== "all") chips.push({ key: "category", label: f.category, clear: { category: "all" } });
  if (f.includeArchived) chips.push({ key: "archived", label: "Including archived", clear: { includeArchived: false } });

  return (
    <div className={styles.finder}>
      <div className={styles.finderRow}>
        <label className={styles.search}>
          <span className="sr-only">Find a plan</span>
          <Search className={styles.searchIcon} aria-hidden />
          <Input
            ref={searchRef}
            value={state.query}
            onChange={(e) => onState({ ...state, query: e.target.value })}
            placeholder="Find a plan…"
            className={styles.searchInput}
            data-testid="horizon-search"
          />
        </label>
        <button
          type="button"
          className={styles.filterButton}
          aria-expanded={state.filtersOpen}
          aria-controls="horizon-filters"
          onClick={() => onState({ ...state, filtersOpen: !state.filtersOpen })}
          data-testid="horizon-filters-toggle"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          Filters
          {chips.length > 0 && <span className={styles.countPill}>{chips.length}</span>}
        </button>
      </div>
      {state.filtersOpen && (
        <div id="horizon-filters" className={styles.filters} data-testid="horizon-filters">
          <FilterField label="Year">
            <Select value={String(f.year)} onChange={(e) => setFilter({ year: e.target.value === "all" ? "all" : Number(e.target.value) })} aria-label="Year">
              <option value="all">Any year</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
          </FilterField>
          <FilterField label="Month">
            <Select value={f.month} onChange={(e) => setFilter({ month: e.target.value })} aria-label="Month">
              <option value="all">Any month</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </Select>
          </FilterField>
          <FilterField label="A week containing">
            {/* Any day picks its whole week, from the week's first day. */}
            <Input type="date" value={f.week} onChange={(e) => setFilter({ week: e.target.value ? weekStartOf(e.target.value, weekStart) : "" })} aria-label="A week containing" />
          </FilterField>
          <FilterField label="Status">
            <Select value={f.status} onChange={(e) => setFilter({ status: e.target.value as PlanItemStatus | "overdue" | "all" })} aria-label="Status">
              <option value="all">Any status</option>
              {ITEM_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
              <option value="overdue">Past their date (overdue)</option>
            </Select>
          </FilterField>
          <FilterField label="Priority">
            <Select value={f.priority} onChange={(e) => setFilter({ priority: e.target.value as PlanPriority | "all" })} aria-label="Priority">
              <option value="all">Any priority</option>
              {PLAN_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p} priority
                </option>
              ))}
            </Select>
          </FilterField>
          <FilterField label="Goal">
            <Select value={f.goalId} onChange={(e) => setFilter({ goalId: e.target.value })} aria-label="Linked goal">
              <option value="all">Any goal</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </Select>
          </FilterField>
          <FilterField label="Subject">
            <Select value={f.subjectId} onChange={(e) => setFilter({ subjectId: e.target.value })} aria-label="Subject" disabled={!usedSubjects.length}>
              <option value="all">Any subject</option>
              {usedSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FilterField>
          <FilterField label="Category">
            <Select value={f.category} onChange={(e) => setFilter({ category: e.target.value })} aria-label="Category" disabled={!categories.length}>
              <option value="all">Any category</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </FilterField>
          <label className={styles.filterCheck}>
            <input type="checkbox" checked={f.includeArchived} onChange={(e) => setFilter({ includeArchived: e.target.checked })} />
            Include archived plans
          </label>
        </div>
      )}
      {chips.length > 0 && (
        <div className={styles.activeFilters} aria-label="Filters in use">
          {chips.map((c) => (
            <span key={c.key} className={styles.activeChip}>
              {c.label}
              <button type="button" onClick={() => setFilter(c.clear)} aria-label={`Remove the filter ${c.label}`} className={styles.chipClose}>
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          ))}
          <button type="button" className={styles.linkButton} onClick={() => onState({ ...state, filters: NO_FILTERS })} data-testid="horizon-clear-filters">
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={styles.filterField}>
      <span className={styles.groupLabel}>{label}</span>
      {children}
    </div>
  );
}

function Results({
  results,
  goals,
  today,
  count,
  onClear,
}: {
  results: ReturnType<typeof searchRoadmap>;
  goals: { id: string; title: string }[];
  today: string;
  count: number;
  onClear: () => void;
}) {
  const nav = useHorizon();
  const [shown, setShown] = useState(30);
  return (
    <div className={styles.results} data-testid="horizon-results">
      <p className={styles.resultCount} role="status">
        {count === 0
          ? "Nothing matches."
          : `${results.plans.length} ${results.plans.length === 1 ? "plan" : "plans"} · ${results.items.length} ${results.items.length === 1 ? "activity or milestone" : "activities and milestones"}`}
        <button type="button" className={styles.linkButton} onClick={onClear}>
          Clear
        </button>
      </p>
      {results.plans.length > 0 && (
        <section aria-labelledby="horizon-res-plans" className={styles.resultGroup}>
          <h2 id="horizon-res-plans" className={styles.groupTitle}>
            Plans
          </h2>
          <ul className={styles.resultList}>
            {results.plans.slice(0, shown).map((p) => (
              <li key={p.id}>
                <button type="button" className={styles.resultRow} onClick={() => nav.go({ kind: "plan", planId: p.id })}>
                  <LevelMark level={p.level} />
                  <span className="min-w-0 flex-1">
                    <span className={styles.resultTitle}>{planName(p)}</span>
                    <span className={styles.resultMeta}>
                      {planContext(p)}
                      {p.focus ? ` · ${p.focus}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {results.items.length > 0 && (
        <section aria-labelledby="horizon-res-items" className={styles.resultGroup}>
          <h2 id="horizon-res-items" className={styles.groupTitle}>
            Activities and milestones
          </h2>
          <ul className={styles.resultList}>
            {results.items.slice(0, shown).map(({ plan, item }) => {
              const goal = item.goalId ? goals.find((g) => g.id === item.goalId) : undefined;
              const late = isOverdue(item, plan, today);
              return (
                <li key={`${plan.id}:${item.id}`}>
                  <button type="button" className={styles.resultRow} onClick={() => nav.go({ kind: "plan", planId: plan.id, item: item.id })}>
                    {item.kind === "milestone" ? <Flag className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden /> : <span className={styles.resultDot} aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span className={cn(styles.resultTitle, item.status === "completed" && styles.doneText)}>{item.title}</span>
                      <span className={styles.resultMeta}>
                        {planName(plan)}
                        {item.targetDate ? ` · ${late ? "was due " : ""}${formatDayShort(item.targetDate)}` : ""}
                        {item.kind === "activity" ? ` · ${item.priority ?? "Medium"} priority` : ""}
                        {goal ? (
                          <>
                            {" · "}
                            <Target className="inline h-3 w-3 align-[-1px]" aria-hidden /> {goal.title}
                          </>
                        ) : null}
                      </span>
                    </span>
                    <StatusBadge status={item.status} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {Math.max(results.plans.length, results.items.length) > shown && (
        <Button variant="subtle" onClick={() => setShown((n) => n + 30)}>
          Show more
        </Button>
      )}
    </div>
  );
}
