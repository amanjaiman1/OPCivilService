"use client";

import { useId, useState } from "react";
import { BookOpen, HeartPulse, ListChecks, Newspaper, Repeat, Search, SlidersHorizontal, Sparkles, Target, X, type LucideIcon } from "lucide-react";
import type { GoalCategory, ISODate } from "@/lib/types";
import { groupGoalProgress, type GoalProgress } from "@/lib/goals";
import {
  LIBRARY_VIEWS,
  REFINES,
  SORTS,
  activeFilterChips,
  attentionText,
  clearFilters,
  isFiltering,
  withRefine,
  withView,
  type GoalSort,
  type LibraryFilter,
  type LibraryView,
} from "@/lib/ascend";
import { Input, Select } from "@/components/ui/form";
import { Segmented } from "@/components/ui/misc";
import { AscendAchievements } from "./ascend-achievements";
import { AscendGoalCard, AttentionCard } from "./ascend-goal-card";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — My goals
   Every personal goal under three views always on show (Active,
   Completed, All goals) and "Find a goal…", which reads names, steps
   and notes. The other existing views (Needs attention, Overdue,
   Paused), the categories and the sort wait behind Filters; what's in
   use shows as chips that clear one at a time or together. Completed
   becomes the achievement history. Needs attention shows each goal
   with what happened and what can be done.

   The goal in focus is above, so the active list doesn't repeat it
   while nothing is filtered; search and filters always include it.
   ════════════════════════════════════════════════════════════════ */

export interface LibraryHandlers {
  onOpen: (id: string) => void;
  onEdit: (id: string, focusDeadline?: boolean) => void;
  onPause: (p: GoalProgress) => void;
  onComplete: (p: GoalProgress) => void;
  onUndoComplete: (p: GoalProgress) => void;
}

/** PROJECT NEXUS: each category's mark, beside its heading and its quick choice. */
export const CATEGORY_ICON: Record<GoalCategory, LucideIcon> = {
  Study: BookOpen,
  Syllabus: ListChecks,
  Revision: Repeat,
  "Mock tests": Target,
  "Current affairs": Newspaper,
  Health: HeartPulse,
  Personal: Sparkles,
};

export function AscendLibrary({
  filter,
  onFilter,
  shown,
  counts,
  categories,
  categoryCounts,
  focusId,
  today,
  highlight,
  celebrating,
  handlers,
  total,
}: {
  filter: LibraryFilter;
  onFilter: (f: LibraryFilter) => void;
  /** The goals the filter shows, sorted. */
  shown: GoalProgress[];
  counts: Record<LibraryView, number>;
  categories: GoalCategory[];
  /** Goals per category under the filter, apart from its category. */
  categoryCounts: Partial<Record<GoalCategory, number>>;
  /** The goal in focus, left out of the plain active list (it's right above). */
  focusId: string | null;
  today: ISODate;
  highlight: string | null;
  celebrating: string | null;
  handlers: LibraryHandlers;
  total: number;
}) {
  const [open, setOpen] = useState(false);
  const ids = useId();
  const filtering = isFiltering(filter);
  const chips = activeFilterChips(filter);
  const extra = chips.filter((c) => c.key !== "query").length + (filter.sort !== "urgency" ? 1 : 0);
  const plain = !filtering && filter.view === "active";
  const list = plain && focusId ? shown.filter((p) => p.goal.id !== focusId) : shown;
  const attention = filter.refine === "attention";
  // PROJECT NEXUS: goals under their categories, in the product's category order, each keeping the
  // list's own order (urgency first by default). One category needs no heading; an empty one isn't shown.
  const groups = groupGoalProgress(list);
  const grouped = !attention && groups.length > 1;
  const quick = categories.filter((c) => (categoryCounts[c] ?? 0) > 0);
  const card = (p: GoalProgress) => (
    <li key={p.goal.id} className="min-w-0">
      {attention ? (
        <AttentionCard
          p={p}
          text={attentionText(p, today)}
          onOpen={() => handlers.onOpen(p.goal.id)}
          onEdit={() => handlers.onEdit(p.goal.id)}
          onAdjustDate={() => handlers.onEdit(p.goal.id, true)}
          onPause={() => handlers.onPause(p)}
          onComplete={() => handlers.onComplete(p)}
        />
      ) : (
        <AscendGoalCard
          p={p}
          today={today}
          onOpen={() => handlers.onOpen(p.goal.id)}
          onComplete={handlers.onComplete}
          onUndoComplete={handlers.onUndoComplete}
          onSeeAchievements={() => onFilter({ ...clearFilters(filter), view: "completed" })}
          highlight={highlight === p.goal.id}
          celebrating={celebrating === p.goal.id}
        />
      )}
    </li>
  );

  return (
    <section className={styles.library} aria-labelledby="ascend-library-title" data-testid="goal-library">
      <div className={styles.libraryHead}>
        <div className="min-w-0">
          <h2 id="ascend-library-title" className={styles.sectionTitle}>
            My goals
          </h2>
          <p className={styles.sectionSub} data-testid="goal-library-count">
            {filtering ? `${shown.length} of ${counts[filter.view]} shown` : libraryLine(filter.view, counts, plain && focusId ? 1 : 0)}
          </p>
        </div>
        <Segmented<LibraryView>
          label="Which goals"
          compact
          value={filter.view}
          onChange={(v) => onFilter(withView(filter, v))}
          options={LIBRARY_VIEWS.map((v) => ({ value: v.id, label: `${v.label} · ${counts[v.id]}` }))}
        />
      </div>

      <div className={styles.finder}>
        <label className={styles.search}>
          <span className="sr-only">Find a goal</span>
          <Search className={styles.searchIcon} aria-hidden />
          <Input
            value={filter.query}
            onChange={(e) => onFilter({ ...filter, query: e.target.value })}
            placeholder="Find a goal…"
            className={styles.searchInput}
            data-testid="goal-search"
          />
        </label>
        <button type="button" className={styles.filterButton} aria-expanded={open} aria-controls={`${ids}-filters`} onClick={() => setOpen((o) => !o)} data-testid="goal-filters-toggle">
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          Filters
          {extra > 0 && <span className={styles.extraCount}>{extra}</span>}
        </button>
      </div>

      {quick.length > 1 && !attention && <CategoryChoices quick={quick} counts={categoryCounts} value={filter.category} onChoose={(category) => onFilter({ ...filter, category })} />}

      {open && (
        <div id={`${ids}-filters`} className={styles.filters} data-testid="goal-filters">
          <fieldset className={styles.filterGroup}>
            <legend className={styles.groupLabel}>Show only</legend>
            <div className="flex flex-wrap gap-1.5">
              {REFINES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={filter.refine === r.id}
                  title={r.hint}
                  className={styles.filterChip}
                  onClick={() => onFilter(withRefine(filter, filter.refine === r.id ? null : r.id))}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </fieldset>
          <div className={styles.filterSelects}>
            {categories.length > 1 && (
              <label className={styles.filterSelect}>
                <span className={styles.groupLabel}>Category</span>
                <Select value={filter.category} onChange={(e) => onFilter({ ...filter, category: e.target.value as LibraryFilter["category"] })} aria-label="Category">
                  <option value="all">All categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            <label className={styles.filterSelect}>
              <span className={styles.groupLabel}>Order</span>
              <Select value={filter.sort} onChange={(e) => onFilter({ ...filter, sort: e.target.value as GoalSort })} aria-label="Sort">
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        </div>
      )}

      {chips.length > 0 && (
        <div className={styles.chips} data-testid="goal-filter-chips">
          {chips.map((c) => (
            <span key={c.key} className={styles.activeChip}>
              {c.label}
              <button type="button" className={styles.chipClose} aria-label={`Remove filter ${c.label}`} onClick={() => onFilter(c.without)}>
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          ))}
          <button type="button" className={styles.linkButton} onClick={() => onFilter(clearFilters(filter))} data-testid="goal-clear-filters">
            Clear filters
          </button>
        </div>
      )}

      {attention && shown.length > 0 && (
        <p className={styles.attentionIntro}>
          Plans change. These goals have slipped behind or passed their date; nothing is lost, and each can carry on, change, or rest for a while.
        </p>
      )}

      {filter.view === "completed" && !filter.refine && shown.length > 0 ? (
        <AscendAchievements list={shown} onOpen={handlers.onOpen} highlight={highlight} />
      ) : list.length === 0 ? (
        <div className={styles.noMatch} data-testid="goal-library-empty">
          <p>{emptyLine(filter, filtering, total, plain && Boolean(focusId))}</p>
          {filtering && (
            <button type="button" className={styles.linkButton} onClick={() => onFilter(clearFilters(filter))}>
              Clear filters
            </button>
          )}
        </div>
      ) : grouped ? (
        <div className={styles.categoryGroups} data-testid="goal-category-groups">
          {groups.map(({ category, records }) => {
            const Icon = CATEGORY_ICON[category];
            const headingId = `${ids}-cat-${category.replace(/\s+/g, "-").toLowerCase()}`;
            return (
              <section key={category} className={styles.categoryGroup} aria-labelledby={headingId} data-testid="goal-category-group" data-category={category}>
                <h3 id={headingId} className={styles.categoryHead}>
                  <span className={styles.categoryMark} data-category={category} aria-hidden>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span>{category}</span>
                  <span className={styles.categoryCount}>
                    {records.length} {records.length === 1 ? "goal" : "goals"}
                  </span>
                </h3>
                <ul className={styles.cards}>{records.map(card)}</ul>
              </section>
            );
          })}
        </div>
      ) : (
        <ul className={styles.cards}>{list.map(card)}</ul>
      )}
    </section>
  );
}

/**
 * PROJECT NEXUS: the categories as quick choices, each with its count under
 * the filter as it is. Choosing one again shows every category.
 */
function CategoryChoices({ quick, counts, value, onChoose }: { quick: GoalCategory[]; counts: Partial<Record<GoalCategory, number>>; value: LibraryFilter["category"]; onChoose: (c: LibraryFilter["category"]) => void }) {
  const total = quick.reduce((n, c) => n + (counts[c] ?? 0), 0);
  return (
    <div className={styles.categoryChoices} role="group" aria-label="Show a category" data-testid="goal-category-choices">
      <button type="button" className={styles.categoryChoice} aria-pressed={value === "all"} onClick={() => onChoose("all")}>
        All <span className={styles.categoryChoiceCount}>{total}</span>
      </button>
      {quick.map((c) => {
        const Icon = CATEGORY_ICON[c];
        return (
          <button key={c} type="button" className={styles.categoryChoice} aria-pressed={value === c} onClick={() => onChoose(value === c ? "all" : c)} data-category={c}>
            <Icon className="h-3.5 w-3.5" aria-hidden />
            {c} <span className={styles.categoryChoiceCount}>{counts[c]}</span>
          </button>
        );
      })}
    </div>
  );
}

function libraryLine(view: LibraryView, counts: Record<LibraryView, number>, inFocus: number): string {
  if (view === "completed") return counts.completed === 1 ? "1 goal achieved" : `${counts.completed} goals achieved`;
  if (view === "all") return counts.all === 1 ? "1 goal" : `${counts.all} goals`;
  const n = counts.active;
  if (!n) return "No active goals";
  return `${n} active${inFocus && n > 1 ? " · one is in focus above" : inFocus ? " · it's in focus above" : ""}`;
}

function emptyLine(f: LibraryFilter, filtering: boolean, total: number, onlyFocus: boolean): string {
  if (filtering) return "No goals match.";
  if (onlyFocus) return "Your only active goal is in focus above.";
  if (f.view === "completed") return "Nothing completed yet. Your achievements will gather here.";
  if (f.view === "active") return total ? "No active goals right now." : "No goals yet.";
  return "No goals yet.";
}
