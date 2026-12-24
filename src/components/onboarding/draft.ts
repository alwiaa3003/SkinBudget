import { budgetSchema, type OnboardingInput } from "@/lib/validation/onboarding";
import { BUDGET_LIMITS, type ConcernValue, type SkinTypeValue } from "@/lib/vocabulary";

/** Onboarding answers while they're being filled in (some may still be missing). */
export interface OnboardingDraft {
  budget: { monthlyBudgetRupees: number | null; mode: "STRICT" | "FLEXIBLE"; flexPercent: number };
  skinType: SkinTypeValue | null;
  concerns: ConcernValue[];
  sensitivities: string[];
  excludedIngredients: string[];
  preferredIngredients: string[];
  productPreferences: string[];
}

export const EMPTY_DRAFT: OnboardingDraft = {
  budget: { monthlyBudgetRupees: BUDGET_LIMITS.default, mode: "STRICT", flexPercent: 0 },
  skinType: null,
  concerns: [],
  sensitivities: [],
  excludedIngredients: [],
  preferredIngredients: [],
  productPreferences: [],
};

export const ONBOARDING_STEPS = [
  "Budget",
  "Skin type",
  "Concerns",
  "Sensitivities",
  "Preferences",
  "Review",
] as const;

export function draftFromInput(input: OnboardingInput): OnboardingDraft {
  return { ...input, budget: { ...input.budget } };
}

/** Per-step checks, so people can't continue past an incomplete step. */
export function validateStep(step: number, draft: OnboardingDraft): Record<string, string> {
  if (step === 0) {
    const result = budgetSchema.safeParse({
      ...draft.budget,
      monthlyBudgetRupees: draft.budget.monthlyBudgetRupees ?? undefined,
    });
    if (result.success) return {};
    const errors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = `budget.${issue.path.join(".")}`;
      errors[key] ??= issue.message;
    }
    return errors;
  }
  if (step === 1 && !draft.skinType) {
    return { skinType: "Choose the option closest to your skin, or “Not sure”." };
  }
  return {};
}

const STORAGE_KEY = "skinbudget:onboarding-draft:v1";

export function loadStoredDraft(): { draft: OnboardingDraft; step: number } | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { draft: OnboardingDraft; step: number };
    if (typeof parsed?.step !== "number" || !parsed.draft?.budget) return null;
    return { draft: { ...EMPTY_DRAFT, ...parsed.draft }, step: Math.min(Math.max(parsed.step, 0), ONBOARDING_STEPS.length - 1) };
  } catch {
    return null;
  }
}

export function storeDraft(draft: OnboardingDraft, step: number) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ draft, step }));
  } catch {
    // Storage can be unavailable (private mode, quota). The wizard still works without it.
  }
}

export function clearStoredDraft() {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
