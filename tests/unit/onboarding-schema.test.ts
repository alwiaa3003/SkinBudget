import { describe, expect, it } from "vitest";
import { fieldErrors, onboardingSchema, type OnboardingInput } from "@/lib/validation/onboarding";

const valid: OnboardingInput = {
  budget: { monthlyBudgetRupees: 1_000, mode: "STRICT", flexPercent: 0 },
  skinType: "OILY",
  concerns: ["ACNE", "OILINESS"],
  sensitivities: ["fragrance"],
  excludedIngredients: ["essential-oils"],
  preferredIngredients: ["niacinamide"],
  productPreferences: ["fragrance-free"],
};

const errorsFor = (input: unknown) => {
  const result = onboardingSchema.safeParse(input);
  return result.success ? {} : fieldErrors(result.error);
};

describe("onboardingSchema", () => {
  it("accepts a complete, valid profile", () => {
    expect(onboardingSchema.safeParse(valid).success).toBe(true);
  });

  it("accepts the minimum: a budget and a skin type", () => {
    const minimal = { ...valid, concerns: [], sensitivities: [], excludedIngredients: [], preferredIngredients: [], productPreferences: [] };
    expect(onboardingSchema.safeParse(minimal).success).toBe(true);
  });

  it("accepts a flexible budget with an allowed overspend", () => {
    expect(onboardingSchema.safeParse({ ...valid, budget: { monthlyBudgetRupees: 1_500, mode: "FLEXIBLE", flexPercent: 10 } }).success).toBe(true);
  });

  it.each([
    [199, "The minimum budget is ₹200"],
    [10_001, "The maximum budget is ₹10,000"],
    [999.5, "Use whole rupees"],
  ])("rejects a budget of ₹%s", (amount, message) => {
    expect(errorsFor({ ...valid, budget: { ...valid.budget, monthlyBudgetRupees: amount } })["budget.monthlyBudgetRupees"]).toBe(message);
  });

  it("rejects a missing budget amount with a friendly message", () => {
    expect(errorsFor({ ...valid, budget: { ...valid.budget, monthlyBudgetRupees: null } })["budget.monthlyBudgetRupees"]).toBe(
      "Enter your monthly budget",
    );
  });

  it("doesn't allow overspend on a strict budget", () => {
    expect(errorsFor({ ...valid, budget: { ...valid.budget, flexPercent: 10 } })["budget.flexPercent"]).toBeDefined();
  });

  it("only allows the offered overspend options on a flexible budget", () => {
    expect(errorsFor({ ...valid, budget: { monthlyBudgetRupees: 1_000, mode: "FLEXIBLE", flexPercent: 7 } })["budget.flexPercent"]).toBeDefined();
    expect(errorsFor({ ...valid, budget: { monthlyBudgetRupees: 1_000, mode: "FLEXIBLE", flexPercent: 0 } })["budget.flexPercent"]).toBeDefined();
  });

  it("requires a skin type", () => {
    expect(errorsFor({ ...valid, skinType: undefined }).skinType).toBe("Choose the option closest to your skin");
  });

  it("allows at most three concerns, without duplicates", () => {
    expect(errorsFor({ ...valid, concerns: ["ACNE", "OILINESS", "DULLNESS", "REDNESS"] }).concerns).toBeDefined();
    expect(errorsFor({ ...valid, concerns: ["ACNE", "ACNE"] }).concerns).toBeDefined();
  });

  it("rejects values outside the vocabulary", () => {
    expect(errorsFor({ ...valid, concerns: ["WRINKLES"] })["concerns.0"]).toBeDefined();
    expect(errorsFor({ ...valid, sensitivities: ["gluten"] })["sensitivities.0"]).toBeDefined();
    expect(errorsFor({ ...valid, productPreferences: ["cheap"] })["productPreferences.0"]).toBeDefined();
  });

  it("refuses an ingredient family that is both avoided and preferred", () => {
    const errors = errorsFor({ ...valid, excludedIngredients: ["retinoid"], preferredIngredients: ["retinoid"] });
    expect(errors.preferredIngredients).toMatch(/both your "avoid" and "like" lists/);
  });

  it("rejects unexpected shapes from a tampered request", () => {
    expect(onboardingSchema.safeParse(null).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, concerns: "ACNE" }).success).toBe(false);
  });
});
