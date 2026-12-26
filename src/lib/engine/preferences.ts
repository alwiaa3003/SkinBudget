import { familyStatus } from "@/lib/engine/families";
import type { EngineProduct, PreferenceCheck, PreferenceVerdict } from "@/lib/engine/types";
import { CATEGORIES, PRODUCT_PREFERENCE_KEYS, type CategoryValue, type ProductPreference } from "@/lib/vocabulary";

interface PreferenceRule {
  categories: readonly CategoryValue[];
  evaluate(product: EngineProduct): PreferenceVerdict;
}

const LEAVE_ON: CategoryValue[] = ["MOISTURISER", "SUNSCREEN", "TREATMENT"];
const LIGHT_TEXTURES = new Set(["gel", "serum", "lotion", "foam"]);

export const PREFERENCE_RULES: Record<ProductPreference, PreferenceRule> = {
  "fragrance-free": {
    categories: CATEGORIES,
    evaluate: (p) => (familyStatus(p, "fragrance") === "absent" ? "met" : "missed"),
  },
  "oil-free": {
    categories: LEAVE_ON,
    evaluate: (p) => (p.claims.includes("oil-free") ? "met" : "missed"),
  },
  "no-white-cast": {
    categories: ["SUNSCREEN"],
    evaluate: (p) => (p.claims.includes("no-white-cast") ? "met" : "missed"),
  },
  "lightweight-texture": {
    categories: LEAVE_ON,
    evaluate: (p) => {
      if (!p.texture) return "unknown";
      return LIGHT_TEXTURES.has(p.texture) ? "met" : "missed";
    },
  },
  "matte-finish": {
    categories: ["MOISTURISER", "SUNSCREEN"],
    evaluate: (p) => {
      if (p.finish === "matte") return "met";
      if (p.finish === "dewy") return "missed";
      return "unknown";
    },
  },
};

function isPreference(value: string): value is ProductPreference {
  return (PRODUCT_PREFERENCE_KEYS as string[]).includes(value);
}

export function checkPreferences(product: EngineProduct, preferences: readonly string[]): PreferenceCheck[] {
  const checks: PreferenceCheck[] = [];
  for (const preference of preferences) {
    if (!isPreference(preference)) continue;
    const rule = PREFERENCE_RULES[preference];
    if (!rule.categories.includes(product.category)) continue;
    checks.push({ preference, verdict: rule.evaluate(product) });
  }
  return checks;
}

export function countMissed(checks: readonly PreferenceCheck[]): number {
  return checks.filter((c) => c.verdict === "missed").length;
}
