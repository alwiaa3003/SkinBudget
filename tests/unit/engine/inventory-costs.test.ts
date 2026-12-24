import { describe, expect, it } from "vitest";
import { DEFAULT_ENGINE_CONFIG } from "@/lib/engine/config";
import { costSnapshot, estimatePackDays, median, monthlyCostPaise, unitPricePaise } from "@/lib/engine/costs";
import { assessInventoryItem } from "@/lib/engine/inventory";
import { NOW, owned, product } from "../../support/engine-fixtures";

const config = DEFAULT_ENGINE_CONFIG;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe("costs", () => {
  it("spreads a price over how long the pack lasts (₹400 lasting two months is ₹200 a month)", () => {
    expect(monthlyCostPaise(40_000, 60)).toBe(20_000);
  });

  it("estimates pack life from size and typical daily use, unless the user says otherwise", () => {
    expect(estimatePackDays({ category: "CLEANSER", sizeValue: 150 }, config)).toEqual({ days: 100, source: "estimate" });
    expect(estimatePackDays({ category: "SUNSCREEN", sizeValue: 50 }, config)).toEqual({ days: 40, source: "estimate" });
    expect(estimatePackDays({ category: "SUNSCREEN", sizeValue: 50 }, config, 25)).toEqual({ days: 25, source: "user" });
  });

  it("keeps upfront, monthly and unit prices separate", () => {
    const cost = costSnapshot({ category: "SUNSCREEN", sizeValue: 50 }, 49_900, config);
    expect(cost.upfrontPaise).toBe(49_900);
    expect(cost.monthlyPaise).toBe(Math.round((49_900 * 30) / 40));
    expect(cost.monthlyPaise).not.toBe(cost.upfrontPaise);
    expect(cost.unitPaise).toBe(998);
  });

  it("computes unit prices and medians", () => {
    expect(unitPricePaise(34_900, 100)).toBe(349);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it("rejects impossible inputs", () => {
    expect(() => monthlyCostPaise(100, 0)).toThrow(RangeError);
    expect(() => unitPricePaise(100, 0)).toThrow(RangeError);
  });
});

describe("inventory assessment", () => {
  const cleanser = product({ category: "CLEANSER", sizeValue: 150 }); // ~100 days

  it("treats 0% left as used up", () => {
    expect(assessInventoryItem(owned(cleanser, { percentRemaining: 0 }), NOW, config).state).toBe("used-up");
  });

  it("flags 25% or less, or two weeks or less, as running low", () => {
    expect(assessInventoryItem(owned(cleanser, { percentRemaining: 25 }), NOW, config).state).toBe("running-low");
    expect(assessInventoryItem(owned(cleanser, { percentRemaining: 60 }), NOW, config)).toMatchObject({ state: "usable", daysLeft: 60 });
    expect(assessInventoryItem(owned(cleanser, { percentRemaining: 50, estimatedUsageDays: 20 }), NOW, config)).toMatchObject({
      state: "running-low",
      daysLeft: 10,
      packDaysSource: "user",
    });
  });

  it("uses the purchase date when there's no percentage, but never declares it used up from a date alone", () => {
    expect(assessInventoryItem(owned(cleanser, { purchaseDate: daysAgo(30) }), NOW, config)).toMatchObject({
      state: "usable",
      daysLeft: 70,
      basis: "purchase-date",
    });
    expect(assessInventoryItem(owned(cleanser, { purchaseDate: daysAgo(400) }), NOW, config)).toMatchObject({
      state: "running-low",
      daysLeft: 0,
    });
  });

  it("assumes usable when there's nothing to go on", () => {
    expect(assessInventoryItem(owned(cleanser), NOW, config)).toMatchObject({ state: "usable", daysLeft: null, basis: "none" });
  });
});
