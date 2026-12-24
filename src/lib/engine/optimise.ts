/**
 * Optimisation: a multiple-choice 0/1 knapsack solved exactly by dynamic programming.
 *
 * Each routine slot that needs a purchase is a group. From each group we pick at most one
 * product (or nothing). Picks cost money and may add a "strong active". We maximise a
 * value vector, compared lexicographically, subject to:
 *
 *   Σ cost ≤ capacity            (the budget)
 *   Σ actives ≤ maxActives       (avoid stacking strong actives)
 *   at most one option per group (no duplicate cleansers, etc.)
 *
 * Lexicographic value vectors let the caller express priorities that must never be
 * traded against each other (e.g. "cover an essential step" always beats "a slightly
 * better score"). Component-wise addition preserves lexicographic order, so the classic
 * knapsack recurrence remains exact.
 *
 * State: dp[c][a] = best value reachable with exactly cost c (in units) and a actives.
 * Time O(G · K · C · A), memory O(G · C · A) for backpointers, where G = groups,
 * K = options per group, C = capacity in units and A = active limit + 1.
 *
 * Costs are measured in the largest unit that divides every price (normally ₹1), which is
 * exact. If that would make the table too large, costs are rounded up to whole rupees and
 * capacity rounded down — still never exceeding the budget, but possibly missing a combo
 * that fits only by a few paise (reported as exact: false).
 */

export interface OptimiseOption {
  key: string;
  costPaise: number;
  actives: number;
  /** Same length for every option; compared lexicographically, larger is better. */
  value: readonly number[];
}

export interface OptimiseGroup {
  key: string;
  options: readonly OptimiseOption[];
}

export interface OptimiseInput {
  groups: readonly OptimiseGroup[];
  capacityPaise: number;
  maxActives: number;
  /** Safety bound on the cost dimension. */
  maxCapacityUnits?: number;
}

export interface OptimiseResult {
  /** Index of the chosen option in each group, or null for none. */
  choice: (number | null)[];
  costPaise: number;
  value: number[];
  states: number;
  unitPaise: number;
  exact: boolean;
}

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return Math.abs(a);
}

/** Lexicographic comparison. Returns > 0 when a is better. */
export function compareValues(a: ArrayLike<number>, b: ArrayLike<number>): number {
  for (let i = 0; i < a.length; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

function valueLength(groups: readonly OptimiseGroup[]): number {
  for (const g of groups) for (const o of g.options) return o.value.length;
  return 0;
}

export function optimise(input: OptimiseInput): OptimiseResult {
  const { groups, maxActives } = input;
  const maxUnits = input.maxCapacityUnits ?? 250_000;
  const V = valueLength(groups);
  const capacity = Math.max(0, Math.floor(input.capacityPaise));

  for (const g of groups) {
    for (const o of g.options) {
      if (!Number.isInteger(o.costPaise) || o.costPaise < 0) throw new RangeError(`Invalid cost for ${o.key}`);
      if (o.value.length !== V) throw new RangeError("All value vectors must have the same length");
    }
  }

  // Pick the cost unit.
  let unit = 0;
  for (const g of groups) for (const o of g.options) if (o.costPaise > 0) unit = gcd(unit, o.costPaise);
  if (unit === 0) unit = 100;
  let exact = true;
  if (Math.floor(capacity / unit) > maxUnits) {
    unit = Math.max(100, Math.ceil(capacity / maxUnits));
    exact = false;
  }
  const toUnits = (paise: number) => (exact ? paise / unit : Math.ceil(paise / unit));
  const C = Math.floor(capacity / unit);
  const A = Math.max(0, Math.floor(maxActives));
  const width = (C + 1) * (A + 1);
  const idx = (c: number, a: number) => c * (A + 1) + a;

  let prevValues = new Float64Array(width * V);
  let prevReach = new Uint8Array(width);
  prevReach[idx(0, 0)] = 1;

  // back[g][state] = chosen option index + 1 (0 = none), for reconstruction.
  const back: Int16Array[] = [];

  for (const group of groups) {
    const values = new Float64Array(width * V);
    const reach = new Uint8Array(width);
    const choice = new Int16Array(width);
    const costs = group.options.map((o) => toUnits(o.costPaise));

    const relax = (from: number, to: number, add: readonly number[] | null, pick: number) => {
      if (!reach[to]) {
        reach[to] = 1;
        for (let v = 0; v < V; v++) values[to * V + v] = prevValues[from * V + v]! + (add ? add[v]! : 0);
        choice[to] = pick;
        return;
      }
      for (let v = 0; v < V; v++) {
        const candidate = prevValues[from * V + v]! + (add ? add[v]! : 0);
        const current = values[to * V + v]!;
        if (candidate > current) break;
        if (candidate < current) return;
        if (v === V - 1) return; // tie: keep the first one found (deterministic)
      }
      for (let v = 0; v < V; v++) values[to * V + v] = prevValues[from * V + v]! + (add ? add[v]! : 0);
      choice[to] = pick;
    };

    for (let c = 0; c <= C; c++) {
      for (let a = 0; a <= A; a++) {
        const from = idx(c, a);
        if (!prevReach[from]) continue;
        // Option "none".
        relax(from, from, null, 0);
        group.options.forEach((option, k) => {
          const nc = c + costs[k]!;
          const na = a + option.actives;
          if (nc > C || na > A) return;
          relax(from, idx(nc, na), option.value, k + 1);
        });
      }
    }

    back.push(choice);
    prevValues = values;
    prevReach = reach;
  }

  // Best final state: highest value, then lowest cost, then fewest actives.
  let best = -1;
  for (let c = 0; c <= C; c++) {
    for (let a = 0; a <= A; a++) {
      const s = idx(c, a);
      if (!prevReach[s]) continue;
      if (best === -1) {
        best = s;
        continue;
      }
      const cmp = compareValues(prevValues.subarray(s * V, s * V + V), prevValues.subarray(best * V, best * V + V));
      if (cmp > 0) best = s;
    }
  }

  // Reconstruct.
  const result: (number | null)[] = new Array(groups.length).fill(null);
  let c = Math.floor(best / (A + 1));
  let a = best % (A + 1);
  for (let g = groups.length - 1; g >= 0; g--) {
    const pick = back[g]![idx(c, a)]!;
    if (pick > 0) {
      const option = groups[g]!.options[pick - 1]!;
      result[g] = pick - 1;
      c -= toUnits(option.costPaise);
      a -= option.actives;
    }
  }

  const value = new Array<number>(V).fill(0);
  let costPaise = 0;
  result.forEach((pick, g) => {
    if (pick === null) return;
    const option = groups[g]!.options[pick]!;
    costPaise += option.costPaise;
    option.value.forEach((x, v) => (value[v]! += x));
  });

  return { choice: result, costPaise, value, states: width * Math.max(1, groups.length), unitPaise: unit, exact };
}

/**
 * Reference implementation: tries every combination. Exponential, so only for tests and
 * tiny inputs. Same tie-breaking contract: best value, then lowest cost.
 */
export function bruteForceOptimise(input: OptimiseInput): { costPaise: number; value: number[] } {
  const V = valueLength(input.groups);
  let best: { costPaise: number; value: number[] } = { costPaise: 0, value: new Array(V).fill(0) };
  const walk = (g: number, cost: number, actives: number, value: number[]) => {
    if (cost > input.capacityPaise || actives > input.maxActives) return;
    if (g === input.groups.length) {
      const cmp = compareValues(value, best.value);
      if (cmp > 0 || (cmp === 0 && cost < best.costPaise)) best = { costPaise: cost, value: [...value] };
      return;
    }
    walk(g + 1, cost, actives, value);
    for (const option of input.groups[g]!.options) {
      walk(
        g + 1,
        cost + option.costPaise,
        actives + option.actives,
        value.map((x, v) => x + option.value[v]!),
      );
    }
  };
  walk(0, 0, 0, new Array(V).fill(0));
  return best;
}
