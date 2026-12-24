import { describe, expect, it } from "vitest";
import { generatePlan } from "@/lib/engine/plan";
import type { PlanResult } from "@/lib/engine/types";
import {
  basicCatalogue,
  flexible,
  input,
  NOW,
  OLD,
  owned,
  product,
  profile,
  strict,
} from "../../support/engine-fixtures";

const bought = (plan: PlanResult) => plan.purchases.filter((p) => p.fitsBudget);
const boughtCategories = (plan: PlanResult) => bought(plan).map((p) => p.category).sort();
const purchaseFor = (plan: PlanResult, category: string) => plan.purchases.find((p) => p.category === category);
const outcome = (plan: PlanResult, category: string) => plan.categories.find((c) => c.category === category)!.outcome.kind;

describe("generatePlan — required scenarios", () => {
  it("1. owns a cleanser: doesn't buy another, and uses the owned one", () => {
    const catalogue = basicCatalogue();
    const mine = owned(product({ id: "my-cleanser", category: "CLEANSER" }));
    const plan = generatePlan(input({ catalogue, inventory: [mine] }));
    expect(plan.purchases.some((p) => p.category === "CLEANSER")).toBe(false);
    expect(plan.owned.map((o) => o.inventoryId)).toEqual([mine.id]);
    expect(outcome(plan, "CLEANSER")).toBe("owned");
    expect(plan.schedule.AM[0]).toMatchObject({ category: "CLEANSER", source: "owned", inventoryId: mine.id });
  });

  it("2. strict ₹500 budget: never exceeds it", () => {
    const plan = generatePlan(input({ catalogue: basicCatalogue(), budget: strict(500) }));
    expect(plan.budget.upfrontPaise).toBeLessThanOrEqual(50_000);
    expect(plan.budget.overspendPaise).toBe(0);
    expect(bought(plan).reduce((s, p) => s + p.candidate.cost!.upfrontPaise, 0)).toBe(plan.budget.upfrontPaise);
    // ₹250 cleanser + ₹230 moisturiser is the only way to cover two steps.
    expect(boughtCategories(plan)).toEqual(["CLEANSER", "MOISTURISER"]);
    expect(plan.budget.remainingPaise).toBe(50_000 - 48_000);
  });

  it("3. no sunscreen fits: defers it with an honest reason and states the limitation", () => {
    const plan = generatePlan(input({ catalogue: basicCatalogue(), budget: strict(500) }));
    const sunscreen = purchaseFor(plan, "SUNSCREEN")!;
    expect(sunscreen.fitsBudget).toBe(false);
    expect(sunscreen.label).toBe("can-wait");
    expect(sunscreen.explanation.reasons.join(" ")).toContain("most affordable suitable sunscreen costs ₹450");
    expect(sunscreen.shortfallPaise).toBeGreaterThan(0);
    expect(plan.budget.limitation).toContain("covers 2 of the 3 essential steps");
    expect(plan.budget.limitation).toContain("₹930"); // 250 + 230 + 450
  });

  it("4. excluded ingredient: never recommended, not even as an alternative", () => {
    const catalogue = [
      product({ id: "cl-bha", category: "CLEANSER", rupees: 200, families: ["bha"], targetConcerns: ["ACNE"] }),
      product({ id: "cl-plain", category: "CLEANSER", rupees: 300 }),
      product({ id: "tr-bha", category: "TREATMENT", rupees: 300, families: ["bha"], targetConcerns: ["ACNE"] }),
      product({ id: "tr-ok", category: "TREATMENT", rupees: 400, families: ["niacinamide"], targetConcerns: ["ACNE"] }),
    ];
    const plan = generatePlan(input({ catalogue, profile: profile({ concerns: ["ACNE"], excludedIngredients: ["bha"] }) }));
    const recommended = [
      ...plan.purchases.map((p) => p.candidate.product.id),
      ...plan.categories.flatMap((c) => c.alternatives.map((a) => a.candidate.product.id)),
    ];
    expect(recommended).not.toContain("cl-bha");
    expect(recommended).not.toContain("tr-bha");
    expect(purchaseFor(plan, "CLEANSER")!.candidate.product.id).toBe("cl-plain");
    expect(plan.categories.find((c) => c.category === "CLEANSER")!.excluded).toBe(1);
  });

  it("5. only optional products missing: nothing to buy first, optional treatment offered", () => {
    const catalogue = basicCatalogue();
    const inventory = ["CLEANSER", "MOISTURISER", "SUNSCREEN"].map((category) =>
      owned(product({ category: category as "CLEANSER" })),
    );
    const plan = generatePlan(input({ catalogue, inventory, profile: profile({ concerns: ["PIGMENTATION"] }) }));
    expect(plan.purchases.filter((p) => p.label === "buy-first")).toEqual([]);
    expect(plan.purchases).toHaveLength(1);
    expect(plan.purchases[0]).toMatchObject({ category: "TREATMENT", tier: "optional", label: "optional", fitsBudget: true });
    expect(plan.purchases[0]!.candidate.product.id).toBe("tr-a");
    expect(plan.budget.optionalPaise).toBe(50_000);
  });

  it("6. outdated price: flagged and discounted, or excluded by policy", () => {
    const catalogue = [
      product({ id: "cl-old", category: "CLEANSER", rupees: 250, verifiedAt: OLD }),
      product({ id: "cl-new", category: "CLEANSER", rupees: 250 }),
    ];
    const flagged = generatePlan(input({ catalogue: [catalogue[0]!] }));
    const item = purchaseFor(flagged, "CLEANSER")!;
    expect(item.candidate.price!.freshness).toBe("outdated");
    expect(item.explanation.cautions.join(" ")).toMatch(/last checked on 1 Jun 2026, so it may have changed/);
    expect(flagged.warnings).toContainEqual({ kind: "outdated-prices", count: 1 });

    // With an equal fresh alternative, the fresh price wins.
    expect(purchaseFor(generatePlan(input({ catalogue })), "CLEANSER")!.candidate.product.id).toBe("cl-new");

    const excluded = generatePlan(input({ catalogue: [catalogue[0]!] }), { outdatedPricePolicy: "exclude" });
    expect(purchaseFor(excluded, "CLEANSER")).toBeUndefined();
    expect(outcome(excluded, "CLEANSER")).toBe("no-candidates");
  });

  it("7. budget change: regenerating with more money covers more", () => {
    const catalogue = basicCatalogue();
    const tight = generatePlan(input({ catalogue, budget: strict(500) }));
    const roomy = generatePlan(input({ catalogue, budget: strict(1_500), profile: profile() }));
    expect(bought(tight)).toHaveLength(2);
    expect(boughtCategories(roomy)).toEqual(["CLEANSER", "MOISTURISER", "SUNSCREEN"]);
    expect(roomy.budget.upfrontPaise).toBeLessThanOrEqual(150_000);
    for (let rupees = 200; rupees <= 3_000; rupees += 50) {
      const plan = generatePlan(input({ catalogue, budget: strict(rupees), profile: profile({ concerns: ["PIGMENTATION"] }) }));
      const next = generatePlan(input({ catalogue, budget: strict(rupees + 50), profile: profile({ concerns: ["PIGMENTATION"] }) }));
      const essentials = (p: PlanResult) => bought(p).filter((x) => x.tier === "essential").length;
      expect(essentials(next)).toBeGreaterThanOrEqual(essentials(plan));
      expect(plan.budget.upfrontPaise).toBeLessThanOrEqual(rupees * 100);
    }
  });

  it("8. no valid combination: buys nothing and explains why", () => {
    const plan = generatePlan(input({ catalogue: basicCatalogue(), budget: strict(200) }));
    expect(bought(plan)).toEqual([]);
    expect(plan.budget.upfrontPaise).toBe(0);
    expect(plan.purchases.every((p) => !p.fitsBudget)).toBe(true);
    expect(purchaseFor(plan, "CLEANSER")!.explanation.reasons[0]).toContain("more than your ₹200 budget");
    expect(plan.budget.limitation).toContain("covers 0 of the 3 essential steps");

    const nothingSuitable = generatePlan(
      input({ catalogue: [product({ category: "SUNSCREEN", families: ["chemical-uv-filter"] })], profile: profile({ sensitivities: ["chemical-uv-filter"] }) }),
    );
    expect(outcome(nothingSuitable, "SUNSCREEN")).toBe("no-candidates");
    expect(nothingSuitable.categories.find((c) => c.category === "SUNSCREEN")!.notes[0]).toContain("contains an ingredient you avoid");
  });

  it("9. inventory change: adding an owned moisturiser removes it from the shopping list", () => {
    const catalogue = basicCatalogue();
    const before = generatePlan(input({ catalogue, budget: strict(1_500) }));
    expect(boughtCategories(before)).toContain("MOISTURISER");
    const after = generatePlan(input({ catalogue, budget: strict(1_500), inventory: [owned(product({ category: "MOISTURISER" }))] }));
    expect(after.purchases.some((p) => p.category === "MOISTURISER")).toBe(false);
    expect(after.budget.upfrontPaise).toBeLessThan(before.budget.upfrontPaise + 1);
  });

  it("10. monthly cost differs from upfront cost", () => {
    const catalogue = [product({ id: "cl", category: "CLEANSER", rupees: 450, sizeValue: 150 })]; // ~100 days
    const plan = generatePlan(input({ catalogue }));
    const cost = purchaseFor(plan, "CLEANSER")!.candidate.cost!;
    expect(cost.upfrontPaise).toBe(45_000);
    expect(cost.packDays).toBe(100);
    expect(cost.monthlyPaise).toBe(13_500);
    expect(plan.budget.monthlyRoutinePaise).toBe(13_500);
    expect(plan.budget.upfrontPaise).toBe(45_000);
  });

  it("11. flexible budget: may stretch to cover an essential, discloses it, never past the limit", () => {
    const catalogue = basicCatalogue();
    // ₹900 can't buy all three essentials (₹930), but +10% (₹990) can.
    const plan = generatePlan(input({ catalogue, budget: flexible(900, 10), profile: profile({ concerns: ["PIGMENTATION"] }) }));
    expect(boughtCategories(plan)).toEqual(["CLEANSER", "MOISTURISER", "SUNSCREEN"]);
    expect(plan.optimiser.usedFlex).toBe(true);
    expect(plan.budget.upfrontPaise).toBeLessThanOrEqual(plan.budget.ceilingPaise);
    expect(plan.budget.ceilingPaise).toBe(99_000);
    expect(plan.budget.overspendPaise).toBe(plan.budget.upfrontPaise - 90_000);
    expect(plan.warnings).toContainEqual({ kind: "flex-used", overspendPaise: plan.budget.overspendPaise });
    expect(plan.budget.limitation).toContain("flexible allowance");
    // Optional extras never use the allowance, and the reason given says so truthfully:
    // measured against the ₹900 budget (already exceeded), not the ₹990 limit.
    expect(bought(plan).some((p) => p.tier === "optional")).toBe(false);
    const extra = plan.purchases.find((p) => p.tier === "optional")!;
    expect(extra.fitsBudget).toBe(false);
    expect(extra.explanation.reasons[0]).toBe("After the items above, ₹0 is left this month; the most affordable suitable treatment costs ₹500.");
    expect(extra.explanation.reasons.join(" ")).not.toMatch(/strong actives/);
    expect(plan.purchases.some((p) => p.usesFlex)).toBe(true);

    // When the base budget already covers everything essential, the allowance isn't touched.
    const roomy = generatePlan(input({ catalogue, budget: flexible(1_000, 20) }));
    expect(roomy.optimiser.usedFlex).toBe(false);
    expect(roomy.budget.upfrontPaise).toBeLessThanOrEqual(100_000);
  });

  it("12. duplicates prevented: one product per step, nothing bought twice or re-bought", () => {
    const catalogue = basicCatalogue();
    const mine = owned(catalogue[0]!); // owns cl-cheap
    const plan = generatePlan(input({ catalogue, inventory: [mine], budget: strict(5_000), profile: profile({ concerns: ["PIGMENTATION"] }) }));
    const categories = plan.purchases.map((p) => p.category);
    expect(new Set(categories).size).toBe(categories.length);
    const ids = plan.purchases.map((p) => p.candidate.product.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain("cl-cheap");
    expect(categories).not.toContain("CLEANSER");
    for (const report of plan.categories) {
      const current = plan.purchases.find((p) => p.category === report.category)?.candidate.product.id;
      expect(report.alternatives.map((a) => a.candidate.product.id)).not.toContain(current);
    }
  });

  it("13. incomplete preferences: still produces a sensible plan without a treatment", () => {
    const plan = generatePlan(input({ catalogue: basicCatalogue(), profile: profile({ skinType: "UNSURE" }) }));
    expect(boughtCategories(plan)).toEqual(["CLEANSER", "MOISTURISER", "SUNSCREEN"]);
    expect(outcome(plan, "TREATMENT")).toBe("not-needed");
    for (const p of plan.purchases) expect(p.explanation.summary.length).toBeGreaterThan(0);
  });

  it("14. incomplete ingredient info: cautions instead of claiming the product is free of it", () => {
    const catalogue = [product({ id: "cl", category: "CLEANSER" })];
    const plan = generatePlan(input({ catalogue, profile: profile({ excludedIngredients: ["fragrance"] }) }));
    const item = purchaseFor(plan, "CLEANSER")!;
    expect(item.candidate.certainty.unconfirmed).toEqual(["fragrance"]);
    expect(item.explanation.cautions.join(" ")).toContain("we can't confirm it's free of fragrance");
    expect(item.explanation.reasons.join(" ")).not.toContain("fragrance-free");
    expect(plan.warnings).toContainEqual({ kind: "incomplete-ingredients", count: 1, families: ["fragrance"] });
  });
});

describe("generatePlan — routine behaviour", () => {
  it("plans a replacement for a product that's running low", () => {
    const catalogue = basicCatalogue();
    const low = owned(catalogue[1]!, { percentRemaining: 10 });
    const plan = generatePlan(input({ catalogue, inventory: [low], budget: strict(2_000) }));
    expect(outcome(plan, "CLEANSER")).toBe("owned-replace-soon");
    const replacement = purchaseFor(plan, "CLEANSER")!;
    expect(replacement).toMatchObject({ tier: "replacement", label: "can-wait", replaces: { inventoryId: low.id } });
    expect(replacement.explanation.reasons.join(" ")).toContain("is running low");
    // The routine still uses what you own today.
    expect(plan.schedule.AM[0]).toMatchObject({ source: "owned", inventoryId: low.id });
    // Essentials you don't have come before replacements.
    expect(plan.purchases[0]!.tier).toBe("essential");
  });

  it("treats used-up products as gone and conflicting ones as unusable", () => {
    const catalogue = basicCatalogue();
    const empty = owned(catalogue[0]!, { percentRemaining: 0 });
    const conflict = owned(product({ category: "MOISTURISER", families: ["fragrance"] }));
    const plan = generatePlan(input({ catalogue, inventory: [empty, conflict], profile: profile({ sensitivities: ["fragrance"] }), budget: strict(1_500) }));
    expect(boughtCategories(plan)).toEqual(["CLEANSER", "MOISTURISER", "SUNSCREEN"]);
    const moisturiser = plan.categories.find((c) => c.category === "MOISTURISER")!;
    expect(moisturiser.unusedOwned[0]).toMatchObject({ why: "conflict" });
    expect(moisturiser.unusedOwned[0]!.detail).toContain("which you react to");
    expect(plan.warnings).toContainEqual({ kind: "owned-conflict", count: 1 });
  });

  it("keeps leave-on strong actives within the limit, counting owned ones", () => {
    const catalogue = [
      product({ id: "mo-active", category: "MOISTURISER", rupees: 300, families: ["bha"], targetConcerns: ["ACNE"] }),
      product({ id: "mo-plain", category: "MOISTURISER", rupees: 300 }),
      product({ id: "su-active", category: "SUNSCREEN", rupees: 300, families: ["vitamin-c"], targetConcerns: ["ACNE"] }),
      product({ id: "su-plain", category: "SUNSCREEN", rupees: 300 }),
    ];
    const ownedTreatment = owned(product({ category: "TREATMENT", families: ["retinoid"] }));
    const plan = generatePlan(input({ catalogue, inventory: [ownedTreatment], profile: profile({ concerns: ["ACNE"] }), budget: strict(2_000) }));
    const actives = bought(plan).filter((p) => p.candidate.strongActives.length > 0);
    expect(actives).toHaveLength(1); // owned retinoid + one more = limit of 2
    const sensitive = generatePlan(input({ catalogue, inventory: [ownedTreatment], profile: profile({ skinType: "SENSITIVE", concerns: ["ACNE"] }), budget: strict(2_000) }));
    expect(bought(sensitive).filter((p) => p.candidate.strongActives.length > 0)).toHaveLength(0);
  });

  it("honours a swap (pin) and recalculates the rest within budget", () => {
    const catalogue = basicCatalogue();
    const pinned = generatePlan(input({ catalogue, budget: strict(1_200), request: { pins: { SUNSCREEN: "su-mid" }, skipped: [] } }));
    expect(purchaseFor(pinned, "SUNSCREEN")).toMatchObject({ pinned: true, fitsBudget: true });
    expect(purchaseFor(pinned, "SUNSCREEN")!.candidate.product.id).toBe("su-mid");
    expect(pinned.budget.upfrontPaise).toBeLessThanOrEqual(120_000);
    // The pricier sunscreen forces the cheaper cleanser and moisturiser.
    expect(purchaseFor(pinned, "CLEANSER")!.candidate.product.id).toBe("cl-cheap");
    // Alternatives still list the other sunscreens.
    expect(pinned.categories.find((c) => c.category === "SUNSCREEN")!.alternatives.map((a) => a.candidate.product.id)).toContain("su-cheap");
  });

  it("ignores a pin that's no longer eligible, and says so", () => {
    const plan = generatePlan(input({ catalogue: basicCatalogue(), request: { pins: { CLEANSER: "gone" }, skipped: [] } }));
    expect(plan.warnings).toContainEqual({ kind: "pin-ignored", category: "CLEANSER", productId: "gone" });
    expect(purchaseFor(plan, "CLEANSER")).toBeDefined();
  });

  it("skips categories the user doesn't want to buy", () => {
    const plan = generatePlan(input({ catalogue: basicCatalogue(), request: { pins: {}, skipped: ["MOISTURISER"] } }));
    expect(outcome(plan, "MOISTURISER")).toBe("skipped");
    expect(plan.purchases.some((p) => p.category === "MOISTURISER")).toBe(false);
  });

  it("explains a trade-off with the real numbers", () => {
    const catalogue = basicCatalogue();
    const plan = generatePlan(input({ catalogue, budget: strict(1_000) }));
    const cleanser = purchaseFor(plan, "CLEANSER")!;
    expect(cleanser.candidate.product.id).toBe("cl-cheap");
    expect(cleanser.explanation.reasons.join(" ")).toMatch(/closest match, .*cl-mid.* would take your plan to ₹1,\d{3}, over your ₹1,000 budget/);
  });

  it("puts sunscreen in the morning and vitamin C treatments in the morning", () => {
    const catalogue = [...basicCatalogue(), product({ id: "tr-c", category: "TREATMENT", rupees: 300, families: ["vitamin-c"], targetConcerns: ["DULLNESS"] })];
    const plan = generatePlan(input({ catalogue, budget: strict(3_000), profile: profile({ concerns: ["DULLNESS"] }) }));
    expect(plan.schedule.AM.map((s) => s.category)).toEqual(["CLEANSER", "TREATMENT", "MOISTURISER", "SUNSCREEN"]);
    expect(plan.schedule.PM.map((s) => s.category)).toEqual(["CLEANSER", "MOISTURISER"]);
  });

  it("respects declared preferences regardless of price", () => {
    const catalogue = [
      product({ id: "cheap-scented", category: "CLEANSER", rupees: 150 }),
      product({ id: "dear-ff", category: "CLEANSER", rupees: 900, claims: ["fragrance-free"] }),
    ];
    const plan = generatePlan(input({ catalogue, budget: strict(500), profile: profile({ productPreferences: ["fragrance-free"] }) }));
    // The only fragrance-free option doesn't fit, so it waits — the cheaper one isn't swapped in.
    expect(bought(plan)).toEqual([]);
    expect(purchaseFor(plan, "CLEANSER")!.candidate.product.id).toBe("dear-ff");
  });

  it("is deterministic", () => {
    const make = () => generatePlan(input({ catalogue: basicCatalogue().map((p) => ({ ...p })), budget: strict(1_100), profile: profile({ concerns: ["PIGMENTATION"] }) }));
    const a = make();
    const b = make();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.generatedAt).toBe(NOW.toISOString());
  });
});
