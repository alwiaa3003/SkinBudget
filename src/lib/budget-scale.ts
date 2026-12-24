import { BUDGET_LIMITS } from "@/lib/vocabulary";

/**
 * A non-linear scale for the budget slider. Most budgets sit between ₹200 and ₹2,000,
 * so that range gets fine ₹50 steps and most of the slider's travel; higher budgets use
 * coarser steps. The slider's value is an index into this list.
 */
function buildScale(): number[] {
  const values: number[] = [];
  for (let v = BUDGET_LIMITS.min; v <= 2_000; v += 50) values.push(v);
  for (let v = 2_100; v <= 5_000; v += 100) values.push(v);
  for (let v = 5_250; v <= BUDGET_LIMITS.max; v += 250) values.push(v);
  return values;
}

export const BUDGET_SCALE: readonly number[] = buildScale();

/** Index of the scale value closest to `rupees` (used when the amount is typed). */
export function budgetToSliderIndex(rupees: number): number {
  let best = 0;
  for (let i = 1; i < BUDGET_SCALE.length; i++) {
    if (Math.abs(BUDGET_SCALE[i]! - rupees) < Math.abs(BUDGET_SCALE[best]! - rupees)) best = i;
  }
  return best;
}

export function sliderIndexToBudget(index: number): number {
  const clamped = Math.min(Math.max(Math.round(index), 0), BUDGET_SCALE.length - 1);
  return BUDGET_SCALE[clamped]!;
}

/** The most a flexible budget may reach, in rupees (rounded down to whole rupees). */
export function flexibleCeiling(monthlyRupees: number, flexPercent: number): number {
  return Math.floor((monthlyRupees * (100 + flexPercent)) / 100);
}
