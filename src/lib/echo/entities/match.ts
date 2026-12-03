/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — string matching, bounded
   Fuzzy matching is the one place a request could cost more as an
   account grows, so every comparison is counted against a budget
   (ECHO_LIMITS.maxFuzzyComparisons) and every distance is cut off
   as soon as it passes the word's allowance (fuzzyBudget). When the
   budget runs out, matching carries on with exact and alias tiers
   only, and the result says so.
   ════════════════════════════════════════════════════════════════ */

export class ComparisonBudget {
  used = 0;
  exhausted = false;
  constructor(readonly limit: number) {}

  /** Takes one comparison; false (and exhausted from then on) when none are left. */
  take(): boolean {
    if (this.used >= this.limit) {
      this.exhausted = true;
      return false;
    }
    this.used++;
    return true;
  }
}

/**
 * Optimal string alignment distance (Damerau-Levenshtein with adjacent
 * transpositions), or `max + 1` as soon as it must exceed `max`.
 */
export function boundedDistance(a: string, b: string, max: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length;
  const m = b.length;
  let prevPrev: number[] = new Array(m + 1).fill(0);
  let prev: number[] = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur: number[] = new Array(m + 1).fill(0);
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prevPrev[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prevPrev = prev;
    prev = cur;
  }
  return Math.min(prev[m], max + 1);
}
