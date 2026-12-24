/**
 * Scoring: a weighted sum of five components, each between 0 and 1.
 *
 *   score = Σ weight_k × component_k      (weights from EngineConfig, summing to 1)
 *
 * The score measures how well a product matches what the user told us. It is not a
 * clinical rating and says nothing about whether a product "works".
 *
 * Neutral values (0.5) are used where there's nothing to go on — e.g. the brand doesn't
 * say which skin types a product suits, or the user has no preferred ingredients — so
 * missing information neither rewards nor punishes a product.
 */
import type { EngineConfig } from "@/lib/engine/config";
import { familyEvidence, familyStatus } from "@/lib/engine/families";
import { avoidedFamilies, skinRelation } from "@/lib/engine/filter";
import { checkPreferences } from "@/lib/engine/preferences";
import type {
  EngineProduct,
  EngineProfile,
  IngredientCertainty,
  PreferenceCheck,
  ScoreBreakdown,
  ScoreComponent,
  ScoreComponentKey,
  ScoreNote,
} from "@/lib/engine/types";
import { unitPricePaise } from "@/lib/engine/costs";
import { getPriceFreshness } from "@/lib/pricing";

export interface ScoreContext {
  profile: EngineProfile;
  budgetPaise: number;
  /** Median paise per ml/g across priced products in the same category. */
  medianUnitPaise: number | null;
  config: EngineConfig;
  now: Date;
}

export interface ScoredResult {
  breakdown: ScoreBreakdown;
  preferences: PreferenceCheck[];
  certainty: IngredientCertainty;
}

const round4 = (n: number) => Math.round(n * 10_000) / 10_000;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function skinComponent(product: EngineProduct, profile: EngineProfile): { value: number; notes: ScoreNote[] } {
  const relation = skinRelation(profile.skinType, product.suitableSkinTypes);
  switch (relation) {
    case "match":
      return { value: 1, notes: [{ kind: "skin-match", skinType: profile.skinType }] };
    case "all":
      return { value: 1, notes: [{ kind: "skin-all-types" }] };
    case "related":
      return { value: 0.6, notes: [{ kind: "skin-related", skinType: profile.skinType, stated: product.suitableSkinTypes }] };
    case "unstated":
      return { value: 0.5, notes: [{ kind: "skin-unstated" }] };
    case "other": {
      const value = profile.skinType === "UNSURE" ? 0.5 : profile.skinType === "SENSITIVE" ? 0.4 : 0.1;
      return { value, notes: [{ kind: "skin-other", stated: product.suitableSkinTypes }] };
    }
  }
}

export function concernComponent(product: EngineProduct, profile: EngineProfile): { value: number; notes: ScoreNote[] } {
  if (profile.concerns.length === 0) return { value: 0.5, notes: [{ kind: "concern-not-asked" }] };
  const matched = profile.concerns.filter((c) => product.targetConcerns.includes(c));
  if (matched.length === 0) return { value: 0, notes: [{ kind: "concern-none", of: profile.concerns.length }] };
  return {
    value: matched.length / profile.concerns.length,
    notes: [{ kind: "concern-match", matched, of: profile.concerns.length }],
  };
}

export function ingredientComponent(
  product: EngineProduct,
  profile: EngineProfile,
): { value: number; notes: ScoreNote[]; certainty: IngredientCertainty } {
  const notes: ScoreNote[] = [];
  const { present } = familyEvidence(product);

  let preferenceValue = 0.5;
  if (profile.preferredIngredients.length === 0) {
    notes.push({ kind: "ingredient-no-preference" });
  } else {
    const matched = profile.preferredIngredients.filter((f) => present.has(f));
    // Matching two preferred families is a full match: no product needs to contain all of them.
    preferenceValue = Math.min(1, matched.length / Math.min(profile.preferredIngredients.length, 2));
    notes.push(matched.length > 0 ? { kind: "ingredient-preferred", families: matched } : { kind: "ingredient-no-preferred-match" });
  }

  const avoided = avoidedFamilies(profile).map((a) => a.family);
  const confirmedAbsent = avoided.filter((f) => familyStatus(product, f) === "absent");
  const unconfirmed = avoided.filter((f) => familyStatus(product, f) === "unknown");
  const certainty = { confirmedAbsent, unconfirmed };

  if (avoided.length === 0) return { value: preferenceValue, notes, certainty };

  notes.push({ kind: "ingredient-certainty", confirmedAbsent, unconfirmed });
  const certaintyValue = confirmedAbsent.length / avoided.length;
  return { value: 0.7 * preferenceValue + 0.3 * certaintyValue, notes, certainty };
}

export function affordabilityComponent(
  product: EngineProduct,
  ctx: Pick<ScoreContext, "budgetPaise" | "medianUnitPaise" | "config" | "now">,
): { value: number; notes: ScoreNote[] } {
  if (!product.price) return { value: 0.5, notes: [] };
  const price = product.price.pricePaise;
  const notes: ScoreNote[] = [{ kind: "price-share", pricePaise: price, budgetPaise: ctx.budgetPaise }];
  const share = ctx.budgetPaise > 0 ? clamp01(1 - price / ctx.budgetPaise) : 0;

  let unitValue = 0.5;
  const unit = unitPricePaise(price, product.sizeValue);
  if (ctx.medianUnitPaise && ctx.medianUnitPaise > 0) {
    // At the median → 0.5; half the median or less → 1; 1.5× the median or more → 0.
    unitValue = clamp01(1.5 - unit / ctx.medianUnitPaise);
    notes.push({ kind: "unit-price", unitPaise: unit, medianUnitPaise: ctx.medianUnitPaise, unit: product.sizeUnit });
  }

  let value = 0.5 * share + 0.5 * unitValue;
  const verifiedAt = product.price.verifiedAt;
  if (verifiedAt && getPriceFreshness(new Date(verifiedAt), ctx.now) === "outdated") {
    value *= ctx.config.outdatedAffordabilityFactor;
    notes.push({ kind: "price-outdated", verifiedAt });
  }
  return { value, notes };
}

export function preferenceComponent(checks: readonly PreferenceCheck[]): { value: number; notes: ScoreNote[] } {
  if (checks.length === 0) return { value: 0.5, notes: [{ kind: "preference-none" }] };
  const points = { met: 1, unknown: 0.5, missed: 0 } as const;
  const value = checks.reduce((sum, c) => sum + points[c.verdict], 0) / checks.length;
  const notes: ScoreNote[] = [];
  const by = (v: PreferenceCheck["verdict"]) => checks.filter((c) => c.verdict === v).map((c) => c.preference);
  if (by("met").length) notes.push({ kind: "preference-met", preferences: by("met") });
  if (by("unknown").length) notes.push({ kind: "preference-unknown", preferences: by("unknown") });
  if (by("missed").length) notes.push({ kind: "preference-missed", preferences: by("missed") });
  return { value, notes };
}

export function scoreProduct(product: EngineProduct, ctx: ScoreContext): ScoredResult {
  const preferences = checkPreferences(product, ctx.profile.productPreferences);
  const ingredient = ingredientComponent(product, ctx.profile);
  const raw: Record<ScoreComponentKey, { value: number; notes: ScoreNote[] }> = {
    skin: skinComponent(product, ctx.profile),
    concern: concernComponent(product, ctx.profile),
    ingredient,
    affordability: affordabilityComponent(product, ctx),
    preference: preferenceComponent(preferences),
  };

  let total = 0;
  const components = {} as Record<ScoreComponentKey, ScoreComponent>;
  for (const key of Object.keys(raw) as ScoreComponentKey[]) {
    const weight = ctx.config.weights[key];
    const value = round4(clamp01(raw[key].value));
    const contribution = round4(value * weight);
    total += contribution;
    components[key] = { value, weight, contribution, notes: raw[key].notes };
  }
  return { breakdown: { total: round4(total), components }, preferences, certainty: ingredient.certainty };
}
