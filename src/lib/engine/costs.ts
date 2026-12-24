/**
 * Cost arithmetic. Everything stays in integer paise; rounding happens once, at the end
 * of each calculation.
 *
 * - Upfront cost: what you pay at checkout.
 * - Monthly cost: the price spread over how long one pack lasts (₹400 lasting two months
 *   is ₹200 a month).
 * - Unit price: paise per ml or g, for comparing sizes.
 */
import type { EngineConfig } from "@/lib/engine/config";
import type { CostSnapshot, EngineProduct } from "@/lib/engine/types";

/** Days in an average month, used to turn pack life into a monthly figure. */
export const DAYS_PER_MONTH = 30;

/** How many days one pack is expected to last. The user's own estimate always wins. */
export function estimatePackDays(
  product: Pick<EngineProduct, "category" | "sizeValue">,
  config: Pick<EngineConfig, "dailyUsage">,
  userEstimateDays?: number | null,
): { days: number; source: "user" | "estimate" } {
  if (userEstimateDays && userEstimateDays > 0) return { days: Math.round(userEstimateDays), source: "user" };
  const perDay = config.dailyUsage[product.category];
  return { days: Math.max(1, Math.round(product.sizeValue / perDay)), source: "estimate" };
}

export function monthlyCostPaise(pricePaise: number, packDays: number): number {
  if (!(packDays > 0)) throw new RangeError("packDays must be positive");
  return Math.round((pricePaise * DAYS_PER_MONTH) / packDays);
}

/** Paise per ml or g, rounded to two decimals of a paisa for stable comparisons. */
export function unitPricePaise(pricePaise: number, sizeValue: number): number {
  if (!(sizeValue > 0)) throw new RangeError("sizeValue must be positive");
  return Math.round((pricePaise / sizeValue) * 100) / 100;
}

export function costSnapshot(
  product: Pick<EngineProduct, "category" | "sizeValue">,
  pricePaise: number,
  config: Pick<EngineConfig, "dailyUsage">,
  userEstimateDays?: number | null,
): CostSnapshot {
  const pack = estimatePackDays(product, config, userEstimateDays);
  return {
    upfrontPaise: pricePaise,
    monthlyPaise: monthlyCostPaise(pricePaise, pack.days),
    unitPaise: unitPricePaise(pricePaise, product.sizeValue),
    packDays: pack.days,
    packDaysSource: pack.source,
  };
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}
