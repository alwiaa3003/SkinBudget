/**
 * Shared vocabulary for SkinBudget: the one place that defines skin types, concerns,
 * categories, ingredient families, claims and preferences — with user-facing copy.
 *
 * This file is safe to import from client components (no server or Prisma imports).
 * `src/server/vocabulary-check.ts` asserts at compile time that these lists match the
 * Prisma enums, so the database and the UI can't drift apart.
 */

export const SKIN_TYPES = ["OILY", "DRY", "COMBINATION", "NORMAL", "SENSITIVE", "UNSURE"] as const;
export type SkinTypeValue = (typeof SKIN_TYPES)[number];

export const SKIN_TYPE_INFO: Record<SkinTypeValue, { label: string; description: string }> = {
  OILY: { label: "Oily", description: "Shiny by midday, especially across the T-zone." },
  DRY: { label: "Dry", description: "Often feels tight or flaky, particularly after washing." },
  COMBINATION: { label: "Combination", description: "Oily in some areas, normal or dry in others." },
  NORMAL: { label: "Normal", description: "Rarely very oily or very dry." },
  SENSITIVE: { label: "Sensitive", description: "Reacts easily to new products or weather changes." },
  UNSURE: { label: "Not sure", description: "That's fine. We'll favour gentle, widely suitable options." },
};

/** Skin types a product can be described as suiting ("not sure" only applies to people). */
export const PRODUCT_SKIN_TYPES = ["OILY", "DRY", "COMBINATION", "NORMAL", "SENSITIVE"] as const;
export type ProductSkinType = (typeof PRODUCT_SKIN_TYPES)[number];

export const CONCERNS = [
  "ACNE",
  "OILINESS",
  "DRYNESS",
  "PIGMENTATION",
  "DARK_SPOTS",
  "UNEVEN_TEXTURE",
  "DULLNESS",
  "LARGE_PORES",
  "REDNESS",
] as const;
export type ConcernValue = (typeof CONCERNS)[number];

export const CONCERN_INFO: Record<ConcernValue, { label: string }> = {
  ACNE: { label: "Breakouts" },
  OILINESS: { label: "Excess oil" },
  DRYNESS: { label: "Dryness" },
  PIGMENTATION: { label: "Uneven tone" },
  DARK_SPOTS: { label: "Dark spots & marks" },
  UNEVEN_TEXTURE: { label: "Rough texture" },
  DULLNESS: { label: "Dullness" },
  LARGE_PORES: { label: "Visible pores" },
  REDNESS: { label: "Redness" },
};

/** Users pick up to this many concerns so the engine can prioritise meaningfully. */
export const MAX_CONCERNS = 3;

export const CATEGORIES = ["CLEANSER", "MOISTURISER", "SUNSCREEN", "TREATMENT"] as const;
export type CategoryValue = (typeof CATEGORIES)[number];

export const CATEGORY_INFO: Record<
  CategoryValue,
  { label: string; plural: string; core: boolean; description: string }
> = {
  CLEANSER: {
    label: "Cleanser",
    plural: "Cleansers",
    core: true,
    description: "Removes oil, sunscreen and grime.",
  },
  MOISTURISER: {
    label: "Moisturiser",
    plural: "Moisturisers",
    core: true,
    description: "Keeps skin comfortable and hydrated.",
  },
  SUNSCREEN: {
    label: "Sunscreen",
    plural: "Sunscreens",
    core: true,
    description: "Daily UV protection.",
  },
  TREATMENT: {
    label: "Treatment",
    plural: "Treatments & serums",
    core: false,
    description: "Optional. Targets a specific concern.",
  },
};

/**
 * Ingredient families are how users talk about ingredients ("I avoid fragrance") and how
 * the catalogue tags them. A product contains a family if any of its known ingredients
 * belongs to it.
 */
export const INGREDIENT_FAMILIES = {
  fragrance: { label: "Fragrance", hint: "Added fragrance or parfum" },
  "essential-oils": { label: "Essential oils", hint: "Plant-derived aromatic oils" },
  "drying-alcohol": { label: "Drying alcohols", hint: "Such as alcohol denat." },
  aha: { label: "AHAs", hint: "Glycolic, lactic acid" },
  bha: { label: "BHA", hint: "Salicylic acid" },
  pha: { label: "PHAs", hint: "Gentle exfoliating acids" },
  retinoid: { label: "Retinoids", hint: "Retinol and related" },
  "vitamin-c": { label: "Vitamin C", hint: "Ascorbic acid and derivatives" },
  niacinamide: { label: "Niacinamide", hint: "Vitamin B3" },
  "benzoyl-peroxide": { label: "Benzoyl peroxide", hint: "" },
  "azelaic-acid": { label: "Azelaic acid", hint: "" },
  "kojic-acid": { label: "Kojic acid", hint: "" },
  "alpha-arbutin": { label: "Alpha arbutin", hint: "" },
  "tranexamic-acid": { label: "Tranexamic acid", hint: "" },
  "hyaluronic-acid": { label: "Hyaluronic acid", hint: "" },
  ceramides: { label: "Ceramides", hint: "" },
  peptides: { label: "Peptides", hint: "" },
  centella: { label: "Centella (cica)", hint: "" },
  "snail-mucin": { label: "Snail mucin", hint: "" },
  "propylene-glycol": { label: "Propylene glycol", hint: "" },
  "chemical-uv-filter": { label: "Chemical UV filters", hint: "Organic sunscreen filters" },
  "mineral-uv-filter": { label: "Mineral UV filters", hint: "Zinc oxide, titanium dioxide" },
} as const satisfies Record<string, { label: string; hint: string }>;
export type IngredientFamily = keyof typeof INGREDIENT_FAMILIES;
export const INGREDIENT_FAMILY_KEYS = Object.keys(INGREDIENT_FAMILIES) as IngredientFamily[];

/** Families offered under "ingredients you react to / would rather avoid". */
export const AVOIDABLE_FAMILIES: IngredientFamily[] = [
  "fragrance",
  "essential-oils",
  "drying-alcohol",
  "aha",
  "bha",
  "retinoid",
  "vitamin-c",
  "niacinamide",
  "benzoyl-peroxide",
  "chemical-uv-filter",
  "snail-mucin",
  "propylene-glycol",
];

/** Families offered under "ingredients you'd like". */
export const PREFERABLE_FAMILIES: IngredientFamily[] = [
  "niacinamide",
  "hyaluronic-acid",
  "ceramides",
  "vitamin-c",
  "bha",
  "azelaic-acid",
  "alpha-arbutin",
  "kojic-acid",
  "tranexamic-acid",
  "peptides",
  "centella",
  "retinoid",
  "mineral-uv-filter",
];

/** Claims made by the brand. Displayed as "Brand states: …", never as our own verdict. */
export const CLAIMS = {
  "fragrance-free": "Fragrance-free",
  "soap-free": "Soap-free",
  "oil-free": "Oil-free",
  "non-comedogenic": "Non-comedogenic",
  "no-white-cast": "No white cast",
  "water-resistant": "Water-resistant",
} as const satisfies Record<string, string>;
export type Claim = keyof typeof CLAIMS;
export const CLAIM_KEYS = Object.keys(CLAIMS) as Claim[];

export const TEXTURES = ["gel", "cream", "lotion", "foam", "serum"] as const;
export type Texture = (typeof TEXTURES)[number];

export const FINISHES = ["matte", "dewy", "natural", "tinted"] as const;
export type Finish = (typeof FINISHES)[number];

export const PRODUCT_PREFERENCES = {
  "fragrance-free": {
    label: "Fragrance-free",
    description: "Only products the brand states are fragrance-free.",
  },
  "oil-free": { label: "Oil-free", description: "Prefer formulas the brand states are oil-free." },
  "lightweight-texture": {
    label: "Lightweight textures",
    description: "Gels, foams and serums over rich creams.",
  },
  "matte-finish": { label: "Matte finish", description: "Less shine, especially for sunscreen." },
  "no-white-cast": {
    label: "No white cast",
    description: "Sunscreens the brand states leave no white cast.",
  },
} as const satisfies Record<string, { label: string; description: string }>;
export type ProductPreference = keyof typeof PRODUCT_PREFERENCES;
export const PRODUCT_PREFERENCE_KEYS = Object.keys(PRODUCT_PREFERENCES) as ProductPreference[];

/** Monthly budget bounds, in whole rupees. */
export const BUDGET_LIMITS = {
  min: 200,
  max: 10_000,
  step: 50,
  default: 1_000,
  presets: [500, 1_000, 2_000],
} as const;

/** Allowed overspend options for flexible budgets, in percent. */
export const FLEX_PERCENT_OPTIONS = [5, 10, 15, 20] as const;
