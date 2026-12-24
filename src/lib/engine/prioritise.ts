/**
 * Prioritisation: orders the purchase list so the most important things come first.
 *
 * 1. Buy first  — essential steps you don't have (selected within budget).
 * 2. Can wait   — replacements for products running low, then essential steps that don't
 *                 fit this month (soonest-needed first, then cheapest).
 * 3. Optional   — treatments: within budget first, then the ones to buy when budget allows.
 *
 * Within each band, the configured category order breaks ties, so results are stable.
 */
import type { CategoryValue } from "@/lib/vocabulary";
import type { PriorityLabel, PurchaseItem, PurchaseTier } from "@/lib/engine/types";

export type UnrankedPurchase = Omit<PurchaseItem, "priority" | "label" | "usesFlex">;

function band(item: UnrankedPurchase): number {
  if (item.tier === "essential" && item.fitsBudget) return 0;
  if (item.tier === "replacement" && item.fitsBudget) return 1;
  if (item.tier === "replacement") return 2;
  if (item.tier === "essential") return 3;
  return item.fitsBudget ? 4 : 5;
}

export function labelFor(tier: PurchaseTier, fitsBudget: boolean): PriorityLabel {
  if (tier === "optional") return "optional";
  if (tier === "essential" && fitsBudget) return "buy-first";
  return "can-wait";
}

export function prioritise(
  items: readonly UnrankedPurchase[],
  categoryOrder: readonly CategoryValue[],
  budgetPaise: number,
): PurchaseItem[] {
  const order = (c: CategoryValue) => categoryOrder.indexOf(c);
  const sorted = [...items].sort((a, b) => {
    const byBand = band(a) - band(b);
    if (byBand !== 0) return byBand;
    const daysA = a.replaces?.daysLeft ?? Number.POSITIVE_INFINITY;
    const daysB = b.replaces?.daysLeft ?? Number.POSITIVE_INFINITY;
    if (daysA !== daysB) return daysA - daysB;
    if (!a.fitsBudget && !b.fitsBudget) {
      const byPrice = a.candidate.cost!.upfrontPaise - b.candidate.cost!.upfrontPaise;
      if (byPrice !== 0) return byPrice;
    }
    return order(a.category) - order(b.category);
  });

  // Buying in this order, which items take the running total past the base budget?
  let running = 0;
  return sorted.map((item, i) => {
    let usesFlex = false;
    if (item.fitsBudget) {
      running += item.candidate.cost!.upfrontPaise;
      usesFlex = running > budgetPaise;
    }
    return { ...item, priority: i + 1, label: labelFor(item.tier, item.fitsBudget), usesFlex };
  });
}
