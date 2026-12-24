import { describe, expect, it } from "vitest";
import { DEFAULT_ENGINE_CONFIG, EngineConfigError, resolveConfig } from "@/lib/engine/config";
import { familyStatus, leaveOnStrongActives } from "@/lib/engine/families";
import { hardExclusions, isSkinMismatch, preferenceFilter, skinRelation } from "@/lib/engine/filter";
import { checkPreferences } from "@/lib/engine/preferences";
import { scoreProduct, type ScoreContext } from "@/lib/engine/score";
import { NOW, OLD, product, profile } from "../../support/engine-fixtures";

const ctx = (overrides: Partial<ScoreContext> = {}): ScoreContext => ({
  profile: profile(),
  budgetPaise: 100_000,
  medianUnitPaise: 400,
  config: DEFAULT_ENGINE_CONFIG,
  now: NOW,
  ...overrides,
});
const filterCtx = (p = profile(), config = DEFAULT_ENGINE_CONFIG) => ({ profile: p, config, now: NOW });

describe("engine config", () => {
  it("uses the documented default weights", () => {
    expect(DEFAULT_ENGINE_CONFIG.weights).toEqual({ skin: 0.3, concern: 0.25, ingredient: 0.2, affordability: 0.15, preference: 0.1 });
  });

  it("accepts adjusted weights that sum to 1 and rejects ones that don't", () => {
    expect(resolveConfig({ weights: { skin: 0.4, concern: 0.2, ingredient: 0.2, affordability: 0.1, preference: 0.1 } }).weights.skin).toBe(0.4);
    expect(() => resolveConfig({ weights: { skin: 0.5, concern: 0.25, ingredient: 0.2, affordability: 0.15, preference: 0.1 } })).toThrow(EngineConfigError);
    expect(() => resolveConfig({ weights: { skin: -0.1, concern: 0.45, ingredient: 0.2, affordability: 0.35, preference: 0.1 } })).toThrow(EngineConfigError);
  });
});

describe("ingredient families", () => {
  it("only confirms absence with a full list or a fragrance-free claim", () => {
    const keyOnly = product({ category: "CLEANSER", families: ["niacinamide"] });
    expect(familyStatus(keyOnly, "niacinamide")).toBe("present");
    expect(familyStatus(keyOnly, "fragrance")).toBe("unknown");

    const claimed = product({ category: "CLEANSER", claims: ["fragrance-free"] });
    expect(familyStatus(claimed, "fragrance")).toBe("absent");
    expect(familyStatus(claimed, "essential-oils")).toBe("unknown");

    const full = product({
      category: "MOISTURISER",
      ingredientListStatus: "FULL",
      fullIngredientList: "Aqua, Glycerin, Cetyl Alcohol, Sodium Hyaluronate, Parfum, Ethylhexyl Salicylate",
    });
    expect(familyStatus(full, "fragrance")).toBe("present");
    expect(familyStatus(full, "hyaluronic-acid")).toBe("present");
    // Cetyl alcohol isn't a drying alcohol, and ethylhexyl salicylate isn't a BHA.
    expect(familyStatus(full, "drying-alcohol")).toBe("absent");
    expect(familyStatus(full, "bha")).toBe("absent");
  });

  it("recognises vitamin C salts in a full list, and doesn't read the antioxidant BHA as salicylic acid", () => {
    // From a real published list: sodium ascorbate is a vitamin C form; "BHA" here is butylated hydroxyanisole.
    const full = product({
      category: "TREATMENT",
      ingredientListStatus: "FULL",
      fullIngredientList: "Aqua, Propylene glycol, Retinol, BHT, BHA, Sodium Ascorbate, Betaine, Niacinamide",
    });
    expect(familyStatus(full, "vitamin-c")).toBe("present");
    expect(familyStatus(full, "retinoid")).toBe("present");
    expect(familyStatus(full, "bha")).toBe("absent");
  });

  it("counts strong actives only in leave-on products", () => {
    expect(leaveOnStrongActives(product({ category: "CLEANSER", families: ["bha"] }), DEFAULT_ENGINE_CONFIG.strongActiveFamilies)).toEqual([]);
    expect(leaveOnStrongActives(product({ category: "TREATMENT", families: ["bha", "niacinamide"] }), DEFAULT_ENGINE_CONFIG.strongActiveFamilies)).toEqual(["bha"]);
  });
});

describe("filtering", () => {
  it("excludes products confirmed to contain an avoided family", () => {
    const bha = product({ category: "CLEANSER", families: ["bha"] });
    const reasons = hardExclusions(bha, filterCtx(profile({ excludedIngredients: ["bha"] })));
    expect(reasons).toEqual([{ kind: "contains-avoided", family: "bha", source: "exclusion", ingredient: "bha ingredient" }]);
    expect(hardExclusions(bha, filterCtx(profile({ sensitivities: ["bha"] })))[0]).toMatchObject({ source: "sensitivity" });
  });

  it("does not treat an incomplete list as proof of absence, but doesn't exclude on a guess either", () => {
    const unknown = product({ category: "CLEANSER", families: ["niacinamide"] });
    expect(hardExclusions(unknown, filterCtx(profile({ excludedIngredients: ["fragrance"] })))).toEqual([]);
  });

  it("filters explicit skin-type mismatches but not unstated or related types", () => {
    expect(isSkinMismatch("OILY", ["DRY"])).toBe(true);
    expect(isSkinMismatch("OILY", [])).toBe(false);
    expect(isSkinMismatch("COMBINATION", ["OILY"])).toBe(false);
    expect(skinRelation("COMBINATION", ["OILY"])).toBe("related");
    expect(isSkinMismatch("SENSITIVE", ["OILY"])).toBe(false);
    expect(isSkinMismatch("UNSURE", ["DRY"])).toBe(false);
  });

  it("never plans a purchase without a verified price", () => {
    expect(hardExclusions(product({ category: "CLEANSER", rupees: null }), filterCtx())).toContainEqual({ kind: "no-verified-price" });
    expect(hardExclusions(product({ category: "CLEANSER", verifiedAt: null }), filterCtx())).toContainEqual({ kind: "no-verified-price" });
  });

  it("can exclude outdated prices when configured to", () => {
    const old = product({ category: "CLEANSER", verifiedAt: OLD });
    expect(hardExclusions(old, filterCtx())).toEqual([]);
    expect(hardExclusions(old, filterCtx(profile(), resolveConfig({ outdatedPricePolicy: "exclude" })))).toContainEqual({ kind: "outdated-price", verifiedAt: OLD });
  });

  it("requires SPF 30+ and concern-matching treatments", () => {
    expect(hardExclusions(product({ category: "SUNSCREEN", spf: 15 }), filterCtx())).toContainEqual({ kind: "low-spf", spf: 15 });
    const treatment = product({ category: "TREATMENT", targetConcerns: ["ACNE"] });
    expect(hardExclusions(treatment, filterCtx(profile({ concerns: ["PIGMENTATION"] })))).toContainEqual({ kind: "no-concern-match" });
    expect(hardExclusions(treatment, filterCtx(profile({ concerns: ["ACNE"] })))).toEqual([]);
  });

  it("never recommends user-submitted products for purchase", () => {
    expect(hardExclusions(product({ category: "CLEANSER", verificationStatus: "USER_SUBMITTED" }), filterCtx())).toContainEqual({ kind: "not-public" });
  });

  it("keeps only the products that miss the fewest declared preferences", () => {
    const prefs = ["fragrance-free", "oil-free"];
    const both = product({ category: "MOISTURISER", claims: ["fragrance-free", "oil-free"] });
    const one = product({ category: "MOISTURISER", claims: ["oil-free"] });
    const none = product({ category: "MOISTURISER" });
    const items = [both, one, none].map((p) => ({ p, preferences: checkPreferences(p, prefs) }));
    const result = preferenceFilter(items);
    expect(result.kept.map((k) => k.p)).toEqual([both]);
    expect(result.excluded).toHaveLength(2);
    expect(result.unmet).toEqual([]);
  });

  it("reports preferences that no product in a category can meet", () => {
    const items = [product({ category: "TREATMENT" }), product({ category: "TREATMENT" })].map((p) => ({
      p,
      preferences: checkPreferences(p, ["oil-free"]),
    }));
    const result = preferenceFilter(items);
    expect(result.kept).toHaveLength(2);
    expect(result.unmet).toEqual(["oil-free"]);
  });

  it("only applies a preference to the categories it's about", () => {
    expect(checkPreferences(product({ category: "CLEANSER" }), ["no-white-cast", "matte-finish"])).toEqual([]);
    expect(checkPreferences(product({ category: "SUNSCREEN", texture: "cream" }), ["lightweight-texture"])).toEqual([
      { preference: "lightweight-texture", verdict: "missed" },
    ]);
    expect(checkPreferences(product({ category: "SUNSCREEN" }), ["lightweight-texture"])).toEqual([
      { preference: "lightweight-texture", verdict: "unknown" },
    ]);
  });
});

describe("scoring", () => {
  it("is a weighted sum of five components between 0 and 1", () => {
    const scored = scoreProduct(product({ category: "MOISTURISER", suitableSkinTypes: ["COMBINATION"] }), ctx());
    const { components, total } = scored.breakdown;
    const sum = Object.values(components).reduce((s, c) => s + c.contribution, 0);
    expect(total).toBeCloseTo(sum, 4);
    for (const c of Object.values(components)) {
      expect(c.value).toBeGreaterThanOrEqual(0);
      expect(c.value).toBeLessThanOrEqual(1);
    }
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(1);
  });

  it("uses neutral values when there's nothing to go on", () => {
    const scored = scoreProduct(product({ category: "CLEANSER" }), ctx({ profile: profile({ skinType: "UNSURE" }) }));
    expect(scored.breakdown.components.skin.value).toBe(0.5);
    expect(scored.breakdown.components.concern.value).toBe(0.5);
    expect(scored.breakdown.components.ingredient.value).toBe(0.5);
    expect(scored.breakdown.components.preference.value).toBe(0.5);
  });

  it("rewards matching skin type, concerns and preferred ingredients", () => {
    const p = profile({ concerns: ["ACNE", "OILINESS"], preferredIngredients: ["niacinamide"] });
    const matching = scoreProduct(
      product({ category: "TREATMENT", suitableSkinTypes: ["COMBINATION"], targetConcerns: ["ACNE", "OILINESS"], families: ["niacinamide"] }),
      ctx({ profile: p }),
    );
    const plain = scoreProduct(product({ category: "TREATMENT", targetConcerns: ["ACNE"] }), ctx({ profile: p }));
    expect(matching.breakdown.components.skin.value).toBe(1);
    expect(matching.breakdown.components.concern.value).toBe(1);
    expect(matching.breakdown.components.ingredient.value).toBe(1);
    expect(plain.breakdown.components.concern.value).toBe(0.5);
    expect(matching.breakdown.total).toBeGreaterThan(plain.breakdown.total);
  });

  it("penalises uncertainty when the user avoids ingredients", () => {
    const p = profile({ excludedIngredients: ["fragrance"] });
    const confirmed = scoreProduct(product({ category: "CLEANSER", claims: ["fragrance-free"] }), ctx({ profile: p }));
    const unknown = scoreProduct(product({ category: "CLEANSER" }), ctx({ profile: p }));
    expect(confirmed.certainty).toEqual({ confirmedAbsent: ["fragrance"], unconfirmed: [] });
    expect(unknown.certainty).toEqual({ confirmedAbsent: [], unconfirmed: ["fragrance"] });
    expect(confirmed.breakdown.components.ingredient.value).toBeGreaterThan(unknown.breakdown.components.ingredient.value);
  });

  it("scores affordability from budget share and unit price, discounting outdated prices", () => {
    const cheap = scoreProduct(product({ category: "CLEANSER", rupees: 200 }), ctx());
    const dear = scoreProduct(product({ category: "CLEANSER", rupees: 800 }), ctx());
    const old = scoreProduct(product({ category: "CLEANSER", rupees: 200, verifiedAt: OLD }), ctx());
    expect(cheap.breakdown.components.affordability.value).toBeGreaterThan(dear.breakdown.components.affordability.value);
    expect(old.breakdown.components.affordability.value).toBeCloseTo(cheap.breakdown.components.affordability.value * 0.75, 3);
    expect(old.breakdown.components.affordability.notes).toContainEqual({ kind: "price-outdated", verifiedAt: OLD });
  });

  it("changes rankings when weights are adjusted, without code changes", () => {
    const p = profile({ concerns: ["ACNE"] });
    const cheapPlain = product({ category: "CLEANSER", rupees: 150 });
    const dearMatch = product({ category: "CLEANSER", rupees: 900, targetConcerns: ["ACNE"] });
    const byDefault = (x: typeof cheapPlain) => scoreProduct(x, ctx({ profile: p })).breakdown.total;
    expect(byDefault(dearMatch)).toBeGreaterThan(byDefault(cheapPlain));
    const priceHeavy = resolveConfig({ weights: { skin: 0.1, concern: 0.1, ingredient: 0.1, affordability: 0.6, preference: 0.1 } });
    const byPrice = (x: typeof cheapPlain) => scoreProduct(x, ctx({ profile: p, config: priceHeavy })).breakdown.total;
    expect(byPrice(cheapPlain)).toBeGreaterThan(byPrice(dearMatch));
  });
});
