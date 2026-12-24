import type { Db } from "@/lib/db";
import type { OnboardingInput } from "@/lib/validation/onboarding";
import type { ConcernValue, SkinTypeValue } from "@/lib/vocabulary";

export interface ProfileView {
  skinType: SkinTypeValue;
  concerns: ConcernValue[];
  sensitivities: string[];
  excludedIngredients: string[];
  preferredIngredients: string[];
  productPreferences: string[];
  updatedAt: Date;
}

export interface BudgetView {
  monthlyBudgetPaise: number;
  mode: "STRICT" | "FLEXIBLE";
  flexPercent: number;
  updatedAt: Date;
}

/** Saves onboarding answers (profile + budget) atomically. Input must already be validated. */
export async function saveOnboarding(db: Db, userId: string, input: OnboardingInput): Promise<void> {
  const profile = {
    skinType: input.skinType,
    concerns: input.concerns,
    sensitivities: input.sensitivities,
    excludedIngredients: input.excludedIngredients,
    preferredIngredients: input.preferredIngredients,
    productPreferences: input.productPreferences,
  };
  const budget = {
    monthlyBudgetPaise: input.budget.monthlyBudgetRupees * 100,
    mode: input.budget.mode,
    flexPercent: input.budget.mode === "STRICT" ? 0 : input.budget.flexPercent,
  };
  await db.$transaction([
    db.skinProfile.upsert({ where: { userId }, create: { userId, ...profile }, update: profile }),
    db.budget.upsert({ where: { userId }, create: { userId, ...budget }, update: budget }),
  ]);
}

export async function getProfileAndBudget(
  db: Db,
  userId: string,
): Promise<{ profile: ProfileView | null; budget: BudgetView | null }> {
  const [profile, budget] = await Promise.all([
    db.skinProfile.findUnique({
      where: { userId },
      select: {
        skinType: true,
        concerns: true,
        sensitivities: true,
        excludedIngredients: true,
        preferredIngredients: true,
        productPreferences: true,
        updatedAt: true,
      },
    }),
    db.budget.findUnique({
      where: { userId },
      select: { monthlyBudgetPaise: true, mode: true, flexPercent: true, updatedAt: true },
    }),
  ]);
  return { profile, budget };
}

/** Converts stored data back into the onboarding form's shape, for editing. */
export function toOnboardingInput(profile: ProfileView, budget: BudgetView): OnboardingInput {
  return {
    budget: {
      monthlyBudgetRupees: Math.round(budget.monthlyBudgetPaise / 100),
      mode: budget.mode,
      flexPercent: budget.flexPercent,
    },
    skinType: profile.skinType,
    concerns: profile.concerns,
    sensitivities: profile.sensitivities,
    excludedIngredients: profile.excludedIngredients,
    preferredIngredients: profile.preferredIngredients,
    productPreferences: profile.productPreferences,
  };
}
