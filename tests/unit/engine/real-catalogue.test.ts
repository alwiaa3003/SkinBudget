import { describe, expect, it } from "vitest";
import { validateCatalogue } from "@/lib/catalogue/schema";
import { familyStatus } from "@/lib/engine/families";
import { generatePlan } from "@/lib/engine/plan";
import { readCatalogueFiles } from "@/server/catalogue-seed";
import { AVOIDABLE_FAMILIES, CONCERNS, PREFERABLE_FAMILIES, PRODUCT_PREFERENCE_KEYS, SKIN_TYPES } from "@/lib/vocabulary";
import { engineProductsFromCatalogue, input, profile } from "../../support/engine-fixtures";

const catalogue = engineProductsFromCatalogue(validateCatalogue(readCatalogueFiles()).data!);
const byId = new Map(catalogue.map((p) => [p.id, p]));

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(random: () => number, items: readonly T[], max: number): T[] =>
  items.filter(() => random() < max / items.length).slice(0, max);

describe("engine invariants on the real catalogue", () => {
  it("holds for 400 random profiles and budgets", () => {
    const random = mulberry32(57);
    for (let run = 0; run < 400; run++) {
      const avoided = pick(random, AVOIDABLE_FAMILIES, 2);
      const p = profile({
        skinType: SKIN_TYPES[Math.floor(random() * SKIN_TYPES.length)]!,
        concerns: pick(random, CONCERNS, 3),
        sensitivities: avoided.slice(0, 1),
        excludedIngredients: avoided.slice(1),
        preferredIngredients: pick(random, PREFERABLE_FAMILIES.filter((f) => !avoided.includes(f)), 2),
        productPreferences: pick(random, PRODUCT_PREFERENCE_KEYS, 2),
      });
      const rupees = 200 + Math.floor(random() * 60) * 50;
      const mode = random() < 0.5 ? "STRICT" : "FLEXIBLE";
      const flexPercent = mode === "FLEXIBLE" ? [5, 10, 15, 20][Math.floor(random() * 4)]! : 0;
      const plan = generatePlan(input({ catalogue, profile: p, budget: { monthlyBudgetPaise: rupees * 100, mode, flexPercent } }));
      const label = `run ${run}: ${JSON.stringify({ p, rupees, mode, flexPercent })}`;

      // Budget: strict never exceeded; flexible never past its ceiling.
      const limit = mode === "STRICT" ? rupees * 100 : Math.floor((rupees * (100 + flexPercent)) / 100) * 100;
      expect(plan.budget.upfrontPaise, label).toBeLessThanOrEqual(limit);
      const fitting = plan.purchases.filter((x) => x.fitsBudget);
      expect(fitting.reduce((s, x) => s + x.candidate.cost!.upfrontPaise, 0), label).toBe(plan.budget.upfrontPaise);
      // Optional purchases always fit inside the base budget.
      if (fitting.some((x) => x.tier === "optional")) expect(plan.budget.upfrontPaise, label).toBeLessThanOrEqual(rupees * 100);

      // One item per step.
      const categories = plan.purchases.map((x) => x.category);
      expect(new Set(categories).size, label).toBe(categories.length);

      // Nothing recommended contains a family the user avoids.
      const recommended = [
        ...plan.purchases.map((x) => x.candidate.product.id),
        ...plan.categories.flatMap((c) => c.alternatives.map((a) => a.candidate.product.id)),
      ];
      for (const id of recommended) {
        for (const family of avoided) expect(familyStatus(byId.get(id)!, family), `${label} ${id} ${family}`).not.toBe("present");
      }

      // Explanations exist for everything shown.
      for (const x of plan.purchases) expect(x.explanation.summary.length, label).toBeGreaterThan(0);
      // Priorities are 1..n.
      expect(plan.purchases.map((x) => x.priority), label).toEqual(plan.purchases.map((_, i) => i + 1));
    }
  });
});
