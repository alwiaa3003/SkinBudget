/**
 * Ingredient-family detection. A product's families come from two places:
 * 1. the families tagged on its recorded ingredients (key ingredients, or all of them), and
 * 2. for products with a complete published ingredient list, simple INCI-name patterns.
 *
 * Absence is only ever "confirmed" when the full list is known, or when the brand states
 * the product is fragrance-free (for the fragrance family). Otherwise it stays unknown:
 * an incomplete list is never treated as proof that something isn't there.
 */
import type { EngineProduct } from "@/lib/engine/types";
import type { IngredientFamily } from "@/lib/vocabulary";

/**
 * Conservative INCI patterns. They deliberately skip ambiguous names: "alcohol" alone
 * (fatty alcohols such as cetyl alcohol aren't drying), citric acid (usually a pH
 * adjuster), and ethylhexyl salicylate (a UV filter, not a BHA).
 */
export const INCI_PATTERNS: Partial<Record<IngredientFamily, RegExp>> = {
  fragrance: /\b(parfum|fragrance|aroma)\b/i,
  "essential-oils":
    /\b(lavandula|citrus|mentha|eucalyptus|rosmarinus|melaleuca|cymbopogon|pelargonium|santalum|cananga|jasminum|rosa damascena)\b[^,]*\boil\b/i,
  "drying-alcohol": /\b(alcohol denat\.?|denatured alcohol|sd alcohol(?: \d+-?\w*)?|isopropyl alcohol|ethanol)(?=[\s,.;)]|$)/i,
  aha: /\b(glycolic|lactic|mandelic) acid\b/i,
  bha: /\b(salicylic acid|betaine salicylate|capryloyl salicylic acid)\b/i,
  pha: /\b(gluconolactone|lactobionic acid)\b/i,
  retinoid: /\b(retinol|retinal|retinaldehyde|retinyl \w+|hydroxypinacolone retinoate|adapalene|tretinoin)\b/i,
  "vitamin-c": /\b(ascorbic acid|ascorbyl \w+|ascorbyl|(?:sodium|calcium|magnesium|tetrahexyldecyl) ascorbate)\b/i,
  niacinamide: /\bniacinamide\b/i,
  "benzoyl-peroxide": /\bbenzoyl peroxide\b/i,
  "azelaic-acid": /\b(azelaic acid|potassium azeloyl diglycinate)\b/i,
  "kojic-acid": /\bkojic acid\b/i,
  "alpha-arbutin": /\balpha[- ]arbutin\b/i,
  "tranexamic-acid": /\btranexamic acid\b/i,
  "hyaluronic-acid": /\b(hyaluronic acid|sodium hyaluronate)\b/i,
  ceramides: /\bceramide\b/i,
  peptides: /peptide/i,
  centella: /\b(centella asiatica|madecassoside|asiaticoside)\b/i,
  "snail-mucin": /\bsnail secretion filtrate\b/i,
  "propylene-glycol": /\bpropylene glycol\b/i,
  "chemical-uv-filter":
    /\b(avobenzone|butyl methoxydibenzoylmethane|octinoxate|ethylhexyl methoxycinnamate|octocrylene|oxybenzone|benzophenone-3|homosalate|octisalate|ethylhexyl salicylate|bemotrizinol|bis-ethylhexyloxyphenol methoxyphenyl triazine|tinosorb|ecamsule|terephthalylidene dicamphor sulfonic acid|ensulizole|phenylbenzimidazole sulfonic acid|diethylamino hydroxybenzoyl hexyl benzoate|ethylhexyl triazone|methylene bis-benzotriazolyl tetramethylbutylphenol)\b/i,
  "mineral-uv-filter": /\b(zinc oxide|titanium dioxide)\b/i,
};

export interface FamilyEvidence {
  /** Families confirmed present, with the ingredient that shows it. */
  present: Map<string, string>;
  /** True when the product's complete ingredient list is known. */
  complete: boolean;
}

const evidenceCache = new WeakMap<EngineProduct, FamilyEvidence>();

export function familyEvidence(product: EngineProduct): FamilyEvidence {
  const cached = evidenceCache.get(product);
  if (cached) return cached;

  const present = new Map<string, string>();
  for (const ingredient of product.ingredients) {
    for (const family of ingredient.families) {
      if (!present.has(family)) present.set(family, ingredient.name);
    }
  }
  const complete = product.ingredientListStatus === "FULL" && Boolean(product.fullIngredientList);
  if (complete && product.fullIngredientList) {
    for (const [family, pattern] of Object.entries(INCI_PATTERNS)) {
      if (present.has(family)) continue;
      const match = product.fullIngredientList.match(pattern);
      if (match) present.set(family, match[0]);
    }
  }
  const evidence = { present, complete };
  evidenceCache.set(product, evidence);
  return evidence;
}

export type FamilyStatus = "present" | "absent" | "unknown";

export function familyStatus(product: EngineProduct, family: string): FamilyStatus {
  const evidence = familyEvidence(product);
  if (evidence.present.has(family)) return "present";
  if (evidence.complete) return "absent";
  if (family === "fragrance" && product.claims.includes("fragrance-free")) return "absent";
  return "unknown";
}

/** Strong actives in a leave-on product. Rinse-off cleansers never count. */
export function leaveOnStrongActives(product: EngineProduct, strongFamilies: readonly string[]): string[] {
  if (product.category === "CLEANSER") return [];
  const { present } = familyEvidence(product);
  return strongFamilies.filter((family) => present.has(family));
}
