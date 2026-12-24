/**
 * Inventory assessment: is an owned product still usable, running low, or used up?
 *
 * - Used up: the user says 0% is left.
 * - Running low: 25% or less left, or an estimated 14 days or fewer left. An estimate
 *   based only on the purchase date can't prove a product is finished (people use things
 *   at different rates), so the most it can say is "running low — check how much is left".
 * - Usable: anything else, including when we have nothing to go on.
 */
import type { EngineConfig } from "@/lib/engine/config";
import { estimatePackDays } from "@/lib/engine/costs";
import type { EngineInventoryItem, InventoryAssessment } from "@/lib/engine/types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function assessInventoryItem(
  item: Pick<EngineInventoryItem, "percentRemaining" | "purchaseDate" | "estimatedUsageDays" | "product">,
  now: Date,
  config: Pick<EngineConfig, "inventory" | "dailyUsage">,
): InventoryAssessment {
  const pack = estimatePackDays(item.product, config, item.estimatedUsageDays);
  const base = { packDays: pack.days, packDaysSource: pack.source };

  if (item.percentRemaining !== null) {
    const percent = Math.min(100, Math.max(0, item.percentRemaining));
    if (percent === 0) return { ...base, state: "used-up", daysLeft: 0, basis: "percent" };
    const daysLeft = Math.round((pack.days * percent) / 100);
    const low = percent <= config.inventory.lowPercent || daysLeft <= config.inventory.lowDays;
    return { ...base, state: low ? "running-low" : "usable", daysLeft, basis: "percent" };
  }

  if (item.purchaseDate) {
    const elapsed = Math.floor((now.getTime() - new Date(item.purchaseDate).getTime()) / DAY_MS);
    const daysLeft = Math.max(0, pack.days - Math.max(0, elapsed));
    const low = daysLeft <= config.inventory.lowDays;
    return { ...base, state: low ? "running-low" : "usable", daysLeft, basis: "purchase-date" };
  }

  return { ...base, state: "usable", daysLeft: null, basis: "none" };
}
