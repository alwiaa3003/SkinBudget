import { describe, expect, it } from "vitest";
import { BUDGET_SCALE } from "@/lib/budget-scale";
import { validateCatalogue } from "@/lib/catalogue/schema";
import { assessProductFit, categoryMedianUnitPaise } from "@/lib/engine/fit";
import { coversEssentials, coversEverything, findBudgetMilestones } from "@/lib/engine/milestones";
import { generatePlan } from "@/lib/engine/plan";
import type { EngineInput } from "@/lib/engine/types";
import { CONCERNS, SKIN_TYPES } from "@/lib/vocabulary";
import { readCatalogueFiles } from "@/server/catalogue-seed";
import { basicCatalogue, engineProductsFromCatalogue, input, NOW, owned, product, profile, strict } from "../../support/engine-fixtures";

const realCatalogue = engineProductsFromCatalogue(validateCatalogue(readCatalogueFiles()).data!);

/** The exact answer, by running the engine at every candidate. */
function scan(base: EngineInput, candidates: readonly number[], test: (plan: ReturnType<typeof generatePlan>) => boolean) {
  for (const rupees of candidates) {
    const plan = generatePlan({ ...base, budget: { ...base.budget, monthlyBudgetPaise: rupees * 100 } });
    if (test(plan)) return rupees * 100;
  }
  return null;
}

function seeded(seed: number) {
  return () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31;
    return seed / 2 ** 31;
  };
}

describe("budget milestones", () => {
  it("finds the smallest budget covering the essentials, and the smallest covering everything", () => {
    const base = input({ catalogue: basicCatalogue(), profile: profile({ concerns: ["PIGMENTATION"] }), budget: strict(200) });
    const milestones = findBudgetMilestones(base, BUDGET_SCALE);
    const essentials = milestones.find((m) => m.key === "all-essentials")!;
    const everything = milestones.find((m) => m.key === "everything")!;

    expect(essentials.budgetPaise).toBe(scan(base, BUDGET_SCALE, coversEssentials));
    expect(everything.budgetPaise).toBe(scan(base, BUDGET_SCALE, coversEverything));
    expect(everything.budgetPaise).toBeGreaterThan(essentials.budgetPaise);
    expect(coversEssentials(essentials.plan)).toBe(true);
    expect(coversEverything(everything.plan)).toBe(true);
    // Cheapest essentials here: 250 + 230 + 450 = ₹930, so the first ₹50 step that fits is ₹950.
    expect(essentials.budgetPaise).toBe(95_000);
  });

  it("matches an exhaustive scan on the real catalogue for many profiles", () => {
    const random = seeded(7);
    for (let run = 0; run < 25; run++) {
      const base = input({
        catalogue: realCatalogue,
        profile: profile({
          skinType: SKIN_TYPES[Math.floor(random() * SKIN_TYPES.length)]!,
          concerns: CONCERNS.filter(() => random() < 0.3).slice(0, 3),
        }),
        budget: strict(500),
      });
      const milestones = findBudgetMilestones(base, BUDGET_SCALE);
      const essentials = milestones.find((m) => m.key === "all-essentials");
      const everything = milestones.find((m) => m.key === "everything");
      const exactEssentials = scan(base, BUDGET_SCALE, coversEssentials);
      const exactEverything = scan(base, BUDGET_SCALE, coversEverything);
      if (essentials) expect(essentials.budgetPaise).toBe(exactEssentials);
      if (everything) expect(everything.budgetPaise).toBe(exactEverything);
      // A single milestone means one budget covers everything.
      if (essentials && !everything) expect(exactEverything).toBe(exactEssentials);
      if (!essentials && everything) expect(everything.budgetPaise).toBe(exactEssentials);
    }
  });

  it("never loses essential coverage as the budget rises (what makes binary search exact)", () => {
    const random = seeded(11);
    for (let run = 0; run < 10; run++) {
      const base = input({
        catalogue: realCatalogue,
        profile: profile({ skinType: SKIN_TYPES[Math.floor(random() * SKIN_TYPES.length)]!, concerns: CONCERNS.filter(() => random() < 0.3) }),
      });
      let covered = false;
      for (const rupees of BUDGET_SCALE) {
        const now = coversEssentials(generatePlan({ ...base, budget: strict(rupees) }));
        if (covered) expect(now).toBe(true);
        covered = now;
      }
    }
  });

  it("returns nothing when no candidate covers the essentials", () => {
    const base = input({ catalogue: basicCatalogue(), budget: strict(200) });
    expect(findBudgetMilestones(base, [200, 300, 400])).toEqual([]);
    expect(findBudgetMilestones(base, [])).toEqual([]);
  });

  it("reports one milestone when the user already owns every essential", () => {
    const catalogue = basicCatalogue();
    const inventory = ["cl-cheap", "mo-cheap", "su-cheap"].map((id) => owned(catalogue.find((p) => p.id === id)!, { percentRemaining: 90 }));
    const milestones = findBudgetMilestones(input({ catalogue, inventory, profile: profile({ concerns: [] }) }), BUDGET_SCALE);
    expect(milestones).toHaveLength(1);
    expect(milestones[0]!.budgetPaise).toBe(BUDGET_SCALE[0]! * 100);
  });
});

describe("product fit outside a plan", () => {
  it("gives the same score the planner gives the same product", () => {
    const base = input({ catalogue: realCatalogue, profile: profile({ skinType: "OILY", concerns: ["ACNE", "OILINESS"] }), budget: strict(1_500) });
    const plan = generatePlan(base);
    expect(plan.purchases.length).toBeGreaterThan(0);
    for (const purchase of plan.purchases) {
      const candidate = realCatalogue.find((p) => p.id === purchase.candidate.product.id)!;
      const fit = assessProductFit(candidate, { catalogue: realCatalogue, profile: base.profile, budgetPaise: base.budget.monthlyBudgetPaise, now: NOW });
      expect(fit.excluded).toEqual([]);
      expect(fit.scored.breakdown.total).toBe(purchase.candidate.score.total);
    }
  });

  it("reports hard exclusions for an avoided ingredient", () => {
    const withBha = product({ id: "bha-wash", category: "CLEANSER", rupees: 300, families: ["bha"] });
    const fit = assessProductFit(withBha, { catalogue: [withBha], profile: profile({ excludedIngredients: ["bha"] }), budgetPaise: 100_000, now: NOW });
    expect(fit.excluded.map((r) => r.kind)).toContain("contains-avoided");
  });

  it("ignores user-submitted products when working out the typical price", () => {
    const pub = product({ id: "pub", category: "CLEANSER", rupees: 300, sizeValue: 100 });
    const mine = { ...product({ id: "mine", category: "CLEANSER", rupees: 3_000, sizeValue: 100 }), verificationStatus: "USER_SUBMITTED" as const };
    expect(categoryMedianUnitPaise("CLEANSER", [pub, mine])).toBe(categoryMedianUnitPaise("CLEANSER", [pub]));
    expect(categoryMedianUnitPaise("SUNSCREEN", [pub])).toBeNull();
  });
});
