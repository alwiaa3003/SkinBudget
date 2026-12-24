import { describe, expect, it } from "vitest";
import { BUDGET_SCALE, budgetToSliderIndex, flexibleCeiling, sliderIndexToBudget } from "@/lib/budget-scale";
import { BUDGET_LIMITS } from "@/lib/vocabulary";

describe("budget slider scale", () => {
  it("spans the allowed budget range", () => {
    expect(BUDGET_SCALE[0]).toBe(BUDGET_LIMITS.min);
    expect(BUDGET_SCALE.at(-1)).toBe(BUDGET_LIMITS.max);
  });

  it("is strictly increasing", () => {
    for (let i = 1; i < BUDGET_SCALE.length; i++) expect(BUDGET_SCALE[i]!).toBeGreaterThan(BUDGET_SCALE[i - 1]!);
  });

  it("includes the default and every preset", () => {
    for (const value of [BUDGET_LIMITS.default, ...BUDGET_LIMITS.presets]) expect(BUDGET_SCALE).toContain(value);
  });

  it("round-trips every value on the scale", () => {
    for (const value of BUDGET_SCALE) expect(sliderIndexToBudget(budgetToSliderIndex(value))).toBe(value);
  });

  it("snaps typed amounts to the nearest step", () => {
    expect(sliderIndexToBudget(budgetToSliderIndex(1_234))).toBe(1_250);
    expect(sliderIndexToBudget(budgetToSliderIndex(50))).toBe(BUDGET_LIMITS.min);
    expect(sliderIndexToBudget(budgetToSliderIndex(99_999))).toBe(BUDGET_LIMITS.max);
  });

  it("clamps out-of-range slider indexes", () => {
    expect(sliderIndexToBudget(-5)).toBe(BUDGET_LIMITS.min);
    expect(sliderIndexToBudget(10_000)).toBe(BUDGET_LIMITS.max);
  });
});

describe("flexibleCeiling", () => {
  it("adds the allowed overspend", () => {
    expect(flexibleCeiling(1_000, 10)).toBe(1_100);
    expect(flexibleCeiling(1_000, 0)).toBe(1_000);
  });

  it("rounds down so the ceiling is never exceeded", () => {
    expect(flexibleCeiling(999, 15)).toBe(1_148);
  });
});
