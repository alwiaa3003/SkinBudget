import { z } from "zod";
import {
  AVOIDABLE_FAMILIES,
  BUDGET_LIMITS,
  CONCERNS,
  FLEX_PERCENT_OPTIONS,
  INGREDIENT_FAMILIES,
  MAX_CONCERNS,
  PREFERABLE_FAMILIES,
  PRODUCT_PREFERENCE_KEYS,
  SKIN_TYPES,
} from "@/lib/vocabulary";

const uniqueArray = <T extends z.ZodType>(item: T, max?: number) => {
  let arr = z.array(item);
  if (max !== undefined) arr = arr.max(max);
  return arr.refine((values) => new Set(values).size === values.length, { message: "Duplicate values" });
};

export const budgetSchema = z
  .object({
    monthlyBudgetRupees: z
      .number({ error: "Enter your monthly budget" })
      .int("Use whole rupees")
      .min(BUDGET_LIMITS.min, `The minimum budget is ₹${BUDGET_LIMITS.min}`)
      .max(BUDGET_LIMITS.max, `The maximum budget is ₹${BUDGET_LIMITS.max.toLocaleString("en-IN")}`),
    mode: z.enum(["STRICT", "FLEXIBLE"]),
    flexPercent: z.number().int(),
  })
  .superRefine((budget, ctx) => {
    if (budget.mode === "STRICT" && budget.flexPercent !== 0) {
      ctx.addIssue({ code: "custom", path: ["flexPercent"], message: "Strict budgets don't allow overspend" });
    }
    if (budget.mode === "FLEXIBLE" && !(FLEX_PERCENT_OPTIONS as readonly number[]).includes(budget.flexPercent)) {
      ctx.addIssue({ code: "custom", path: ["flexPercent"], message: "Choose how much overspend to allow" });
    }
  });

export const onboardingSchema = z
  .object({
    budget: budgetSchema,
    skinType: z.enum(SKIN_TYPES, { error: "Choose the option closest to your skin" }),
    concerns: uniqueArray(z.enum(CONCERNS), MAX_CONCERNS),
    sensitivities: uniqueArray(z.enum(AVOIDABLE_FAMILIES as [string, ...string[]])),
    excludedIngredients: uniqueArray(z.enum(AVOIDABLE_FAMILIES as [string, ...string[]])),
    preferredIngredients: uniqueArray(z.enum(PREFERABLE_FAMILIES as [string, ...string[]])),
    productPreferences: uniqueArray(z.enum(PRODUCT_PREFERENCE_KEYS as [string, ...string[]])),
  })
  .superRefine((data, ctx) => {
    const avoided = new Set([...data.sensitivities, ...data.excludedIngredients]);
    for (const family of data.preferredIngredients) {
      if (avoided.has(family)) {
        const label = INGREDIENT_FAMILIES[family as keyof typeof INGREDIENT_FAMILIES].label;
        ctx.addIssue({
          code: "custom",
          path: ["preferredIngredients"],
          message: `${label} is in both your "avoid" and "like" lists. Remove it from one.`,
        });
      }
    }
  });

export type OnboardingInput = z.infer<typeof onboardingSchema>;

/** Turns zod issues into { "budget.monthlyBudgetRupees": "message" } for form display. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
