/**
 * Budget milestones: the smallest monthly budget (from a list of candidate amounts) at
 * which the plan covers every essential step, and every step including optional ones.
 *
 * Each probe re-runs the full engine, so the answer reflects the real plan (preferences,
 * actives limit and all) rather than a price sum. See findBudgetMilestones for the search.
 */
import type { EngineConfig } from "@/lib/engine/config";
import { generatePlan } from "@/lib/engine/plan";
import type { EngineInput, PlanResult } from "@/lib/engine/types";

export interface Milestone {
  key: "all-essentials" | "everything";
  budgetPaise: number;
  plan: PlanResult;
}

export function coversEssentials(plan: PlanResult): boolean {
  return plan.purchases.every((p) => p.tier !== "essential" || p.fitsBudget);
}

export function coversEverything(plan: PlanResult): boolean {
  return plan.purchases.every((p) => p.fitsBudget);
}

type Found = { index: number; budgetPaise: number; plan: PlanResult };

function runAt(input: EngineInput, rupees: number, overrides: Partial<EngineConfig>): PlanResult {
  return generatePlan({ ...input, budget: { ...input.budget, monthlyBudgetPaise: rupees * 100 } }, overrides);
}

/** Smallest candidate passing a test that is monotone in the budget. O(log n) engine runs. */
function binarySearch(
  input: EngineInput,
  candidatesRupees: readonly number[],
  test: (plan: PlanResult) => boolean,
  overrides: Partial<EngineConfig>,
): Found | null {
  let lo = 0;
  let hi = candidatesRupees.length - 1;
  const top = runAt(input, candidatesRupees[hi]!, overrides);
  if (!test(top)) return null;
  let best: Found = { index: hi, budgetPaise: candidatesRupees[hi]! * 100, plan: top };
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const plan = runAt(input, candidatesRupees[mid]!, overrides);
    if (test(plan)) {
      best = { index: mid, budgetPaise: candidatesRupees[mid]! * 100, plan };
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }
  return best;
}

/** Smallest candidate at or after `from` passing any test. Stops at the first hit. */
function linearSearch(
  input: EngineInput,
  candidatesRupees: readonly number[],
  from: number,
  test: (plan: PlanResult) => boolean,
  overrides: Partial<EngineConfig>,
): Found | null {
  for (let i = from; i < candidatesRupees.length; i++) {
    const plan = runAt(input, candidatesRupees[i]!, overrides);
    if (test(plan)) return { index: i, budgetPaise: candidatesRupees[i]! * 100, plan };
  }
  return null;
}

/**
 * "Every essential step" is monotone: essential coverage is the optimiser's first
 * objective and a larger budget only adds feasible choices, so binary search is exact.
 *
 * "Everything" is not: optional items enter through the score term, so at a higher
 * budget the optimiser may prefer better-fitting essentials over an extra. It is found
 * by scanning upward from the essentials milestone (below it, essentials aren't covered,
 * so neither is everything), stopping at the first budget that covers it all.
 */
export function findBudgetMilestones(
  input: EngineInput,
  candidatesRupees: readonly number[],
  overrides: Partial<EngineConfig> = {},
): Milestone[] {
  if (candidatesRupees.length === 0) return [];
  const milestones: Milestone[] = [];
  const essentials = binarySearch(input, candidatesRupees, coversEssentials, overrides);
  if (!essentials) return milestones;
  milestones.push({ key: "all-essentials", budgetPaise: essentials.budgetPaise, plan: essentials.plan });
  const everything = coversEverything(essentials.plan)
    ? essentials
    : linearSearch(input, candidatesRupees, essentials.index + 1, coversEverything, overrides);
  if (everything && everything.budgetPaise !== essentials.budgetPaise) {
    milestones.push({ key: "everything", budgetPaise: everything.budgetPaise, plan: everything.plan });
  } else if (everything && essentials.plan.purchases.some((p) => p.tier !== "essential")) {
    // One budget covers it all: report it once, as the fuller milestone.
    milestones[0] = { ...milestones[0]!, key: "everything" };
  }
  return milestones;
}
