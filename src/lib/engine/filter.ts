/**
 * Filtering: decides which catalogue products may be recommended at all.
 *
 * Hard exclusions (independent of budget and of other products):
 * - contains an ingredient family the user reacts to or wants to avoid (confirmed present);
 * - the brand describes it only for skin types that aren't the user's;
 * - no verified price (we never plan a purchase around an unknown price);
 * - optionally, prices older than the freshness window (policy "exclude");
 * - sunscreens below the minimum SPF;
 * - treatments that target none of the user's concerns;
 * - user-submitted products (they're never recommended to buy).
 *
 * Then a per-category preference filter keeps only the products that miss the fewest of
 * the user's declared preferences. It runs before the budget is considered, so a cheaper
 * product can never win by ignoring a preference that a pricier one meets.
 */
import type { EngineConfig } from "@/lib/engine/config";
import { familyStatus, familyEvidence } from "@/lib/engine/families";
import { checkPreferences, countMissed } from "@/lib/engine/preferences";
import type {
  EngineProduct,
  EngineProfile,
  ExclusionReason,
  PreferenceCheck,
} from "@/lib/engine/types";
import { getPriceFreshness } from "@/lib/pricing";
import type { ProductPreference, ProductSkinType, SkinTypeValue } from "@/lib/vocabulary";

export type SkinRelation = "match" | "all" | "related" | "unstated" | "other";

/** Skin types that overlap enough to be a partial match (combination skin is oily in places). */
const RELATED_SKIN_TYPES: Partial<Record<SkinTypeValue, ProductSkinType[]>> = {
  COMBINATION: ["OILY", "NORMAL"],
  NORMAL: ["COMBINATION"],
};

export function skinRelation(skinType: SkinTypeValue, stated: readonly ProductSkinType[]): SkinRelation {
  if (stated.length === 0) return "unstated";
  if (skinType === "UNSURE") return stated.length >= 4 ? "all" : "other";
  if (stated.includes(skinType as ProductSkinType)) return "match";
  if (RELATED_SKIN_TYPES[skinType]?.some((t) => stated.includes(t))) return "related";
  return "other";
}

/** The brand describes the product only for other skin types. */
export function isSkinMismatch(skinType: SkinTypeValue, stated: readonly ProductSkinType[]): boolean {
  // "Not sure" and "sensitive" users aren't filtered on skin type: sensitive skin can be
  // oily or dry too, and the brand's silence isn't a mismatch.
  if (skinType === "UNSURE" || skinType === "SENSITIVE") return false;
  return skinRelation(skinType, stated) === "other";
}

export function avoidedFamilies(profile: EngineProfile): { family: string; source: "sensitivity" | "exclusion" }[] {
  const seen = new Set<string>();
  const out: { family: string; source: "sensitivity" | "exclusion" }[] = [];
  for (const family of profile.sensitivities) {
    if (!seen.has(family)) out.push({ family, source: "sensitivity" });
    seen.add(family);
  }
  for (const family of profile.excludedIngredients) {
    if (!seen.has(family)) out.push({ family, source: "exclusion" });
    seen.add(family);
  }
  return out;
}

/** Families the user avoids that this product is confirmed to contain. */
export function avoidedFamilyConflicts(product: EngineProduct, profile: EngineProfile): ExclusionReason[] {
  const reasons: ExclusionReason[] = [];
  const evidence = familyEvidence(product);
  for (const { family, source } of avoidedFamilies(profile)) {
    if (familyStatus(product, family) === "present") {
      reasons.push({ kind: "contains-avoided", family, source, ingredient: evidence.present.get(family) ?? family });
    }
  }
  return reasons;
}

export interface FilterContext {
  profile: EngineProfile;
  config: EngineConfig;
  now: Date;
}

/** Every hard reason this product can't be recommended for purchase. Empty = eligible. */
export function hardExclusions(product: EngineProduct, ctx: FilterContext): ExclusionReason[] {
  const reasons: ExclusionReason[] = [];
  if (product.verificationStatus === "USER_SUBMITTED") reasons.push({ kind: "not-public" });

  reasons.push(...avoidedFamilyConflicts(product, ctx.profile));

  if (isSkinMismatch(ctx.profile.skinType, product.suitableSkinTypes)) {
    reasons.push({ kind: "skin-mismatch", stated: product.suitableSkinTypes });
  }

  const verifiedAt = product.price?.verifiedAt ?? null;
  if (!product.price || !verifiedAt) {
    reasons.push({ kind: "no-verified-price" });
  } else if (
    ctx.config.outdatedPricePolicy === "exclude" &&
    getPriceFreshness(new Date(verifiedAt), ctx.now) === "outdated"
  ) {
    reasons.push({ kind: "outdated-price", verifiedAt });
  }

  if (product.category === "SUNSCREEN" && (product.spf === null || product.spf < ctx.config.minSpf)) {
    reasons.push({ kind: "low-spf", spf: product.spf });
  }

  if (
    product.category === "TREATMENT" &&
    ctx.profile.concerns.length > 0 &&
    !product.targetConcerns.some((c) => ctx.profile.concerns.includes(c))
  ) {
    reasons.push({ kind: "no-concern-match" });
  }
  return reasons;
}

export interface PreferenceFilterResult<T> {
  kept: T[];
  excluded: { item: T; missed: ProductPreference[] }[];
  /** Preferences no kept product meets, so they couldn't be honoured in this category. */
  unmet: ProductPreference[];
}

/**
 * Keeps the products that miss the fewest declared preferences. If every product misses a
 * preference, nothing is removed for it — and the caller says so in the explanation.
 */
export function preferenceFilter<T extends { preferences: PreferenceCheck[] }>(items: readonly T[]): PreferenceFilterResult<T> {
  if (items.length === 0) return { kept: [], excluded: [], unmet: [] };
  const fewest = Math.min(...items.map((i) => countMissed(i.preferences)));
  const kept: T[] = [];
  const excluded: PreferenceFilterResult<T>["excluded"] = [];
  for (const item of items) {
    if (countMissed(item.preferences) > fewest) {
      excluded.push({ item, missed: item.preferences.filter((p) => p.verdict === "missed").map((p) => p.preference) });
    } else {
      kept.push(item);
    }
  }
  const unmet = new Set<ProductPreference>();
  if (fewest > 0) {
    for (const check of kept[0]!.preferences) {
      if (kept.every((k) => k.preferences.some((p) => p.preference === check.preference && p.verdict === "missed"))) {
        unmet.add(check.preference);
      }
    }
  }
  return { kept, excluded, unmet: [...unmet] };
}

export { checkPreferences };
