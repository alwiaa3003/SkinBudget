/**
 * Validation for the curated catalogue files in data/catalogue. The seed script refuses to
 * load data that fails these checks, and a unit test runs them on every test run.
 *
 * The rules encode the project's data-honesty policy:
 * - a VERIFIED product or price must cite a source URL and a verification date;
 * - an ingredient list is only "FULL" if the full list is actually recorded;
 * - claims, textures, finishes and families must come from the shared vocabulary;
 * - nothing may be dated in the future.
 */
import { z } from "zod";
import {
  CATEGORIES,
  CLAIM_KEYS,
  CONCERNS,
  FINISHES,
  INGREDIENT_FAMILY_KEYS,
  PRODUCT_SKIN_TYPES,
  TEXTURES,
} from "@/lib/vocabulary";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be kebab-case");
const isoDate = z.iso.date();
const httpsUrl = z.url({ protocol: /^https$/ });

export const brandSchema = z.object({
  slug,
  name: z.string().min(1),
  websiteUrl: httpsUrl.nullable().optional(),
});

export const ingredientSchema = z.object({
  slug,
  name: z.string().min(1),
  families: z.array(z.enum(INGREDIENT_FAMILY_KEYS as [string, ...string[]])),
  description: z.string().min(1).nullable(),
});

const priceSchema = z
  .object({
    pricePaise: z.number().int().positive(),
    mrpPaise: z.number().int().positive().nullable(),
    source: z.enum(["BRAND_SITE", "RETAILER"]),
    sourceUrl: httpsUrl.nullable(),
    verifiedAt: isoDate.nullable(),
  })
  .refine((p) => p.mrpPaise === null || p.mrpPaise > p.pricePaise, {
    message: "mrpPaise must be greater than pricePaise when present",
    path: ["mrpPaise"],
  })
  .refine((p) => p.verifiedAt === null || p.sourceUrl !== null, {
    message: "a verified price must cite its sourceUrl",
    path: ["sourceUrl"],
  });

export const productSchema = z
  .object({
    slug,
    brand: slug,
    name: z.string().min(1),
    category: z.enum(CATEGORIES),
    sizeValue: z.number().int().positive(),
    sizeUnit: z.enum(["ML", "G"]),
    description: z.string().min(1).nullable(),
    keyIngredients: z.array(
      z.object({
        ingredient: slug,
        concentration: z
          .string()
          .regex(/^\d+(\.\d+)?%$/, "concentration must look like '2%'")
          .optional(),
      }),
    ),
    ingredientListStatus: z.enum(["FULL", "KEY_ONLY", "UNAVAILABLE"]),
    fullIngredientList: z.string().min(1).nullable().optional(),
    suitableSkinTypes: z.array(z.enum(PRODUCT_SKIN_TYPES)),
    targetConcerns: z.array(z.enum(CONCERNS)),
    claims: z.array(z.enum(CLAIM_KEYS as [string, ...string[]])),
    texture: z.enum(TEXTURES).nullable(),
    finish: z.enum(FINISHES).nullable(),
    spf: z.number().int().min(1).max(100).nullable(),
    paRating: z.enum(["PA+", "PA++", "PA+++", "PA++++"]).nullable(),
    sourceUrl: httpsUrl.nullable(),
    verificationStatus: z.enum(["VERIFIED", "UNVERIFIED"]),
    verifiedAt: isoDate.nullable(),
    /** The exact product title on the source page, kept for audit. Not shown in the UI. */
    sourceTitle: z.string().min(1).optional(),
    prices: z.array(priceSchema),
  })
  .superRefine((p, ctx) => {
    if (p.verificationStatus === "VERIFIED" && (!p.sourceUrl || !p.verifiedAt)) {
      ctx.addIssue({ code: "custom", message: "VERIFIED products need sourceUrl and verifiedAt" });
    }
    if (p.ingredientListStatus === "FULL" && !p.fullIngredientList) {
      ctx.addIssue({ code: "custom", message: "FULL ingredient status requires fullIngredientList" });
    }
    if (p.ingredientListStatus !== "FULL" && p.fullIngredientList) {
      ctx.addIssue({ code: "custom", message: "fullIngredientList present but status is not FULL" });
    }
    if (p.ingredientListStatus === "KEY_ONLY" && p.keyIngredients.length === 0) {
      ctx.addIssue({ code: "custom", message: "KEY_ONLY status requires at least one key ingredient" });
    }
    if (p.category === "SUNSCREEN" && p.spf === null) {
      ctx.addIssue({ code: "custom", message: "sunscreens must state an SPF (or be left out)" });
    }
    if (p.category !== "SUNSCREEN" && (p.spf !== null || p.paRating !== null)) {
      ctx.addIssue({ code: "custom", message: "only sunscreens carry SPF / PA ratings" });
    }
    const seen = new Set<string>();
    for (const k of p.keyIngredients) {
      if (seen.has(k.ingredient)) {
        ctx.addIssue({ code: "custom", message: `duplicate key ingredient ${k.ingredient}` });
      }
      seen.add(k.ingredient);
    }
  });

export type CatalogueBrand = z.infer<typeof brandSchema>;
export type CatalogueIngredient = z.infer<typeof ingredientSchema>;
export type CatalogueProduct = z.infer<typeof productSchema>;

export interface CatalogueData {
  brands: CatalogueBrand[];
  ingredients: CatalogueIngredient[];
  products: CatalogueProduct[];
}

export interface CatalogueIssue {
  where: string;
  message: string;
}

/**
 * Validates the whole catalogue, including cross-file references. Returns a list of
 * human-readable issues (empty when the data is valid).
 */
export function validateCatalogue(raw: {
  brands: unknown;
  ingredients: unknown;
  products: unknown;
  today?: string;
}): { data: CatalogueData | null; issues: CatalogueIssue[] } {
  const issues: CatalogueIssue[] = [];
  const today = raw.today ?? new Date().toISOString().slice(0, 10);

  const brands = z.array(brandSchema).safeParse(raw.brands);
  const ingredients = z.array(ingredientSchema).safeParse(raw.ingredients);
  const products = z.array(productSchema).safeParse(raw.products);

  for (const [file, result] of [
    ["brands.json", brands],
    ["ingredients.json", ingredients],
    ["products.json", products],
  ] as const) {
    if (!result.success) {
      for (const issue of result.error.issues) {
        issues.push({ where: `${file} ${issue.path.join(".")}`, message: issue.message });
      }
    }
  }
  if (!brands.success || !ingredients.success || !products.success) {
    return { data: null, issues };
  }

  const dupes = (values: string[]) => values.filter((v, i) => values.indexOf(v) !== i);
  for (const d of dupes(brands.data.map((b) => b.slug))) issues.push({ where: "brands.json", message: `duplicate slug ${d}` });
  for (const d of dupes(ingredients.data.map((i) => i.slug))) issues.push({ where: "ingredients.json", message: `duplicate slug ${d}` });
  for (const d of dupes(ingredients.data.map((i) => i.name))) issues.push({ where: "ingredients.json", message: `duplicate name ${d}` });
  for (const d of dupes(products.data.map((p) => p.slug))) issues.push({ where: "products.json", message: `duplicate slug ${d}` });
  // The same product at the same size must not be listed twice under different slugs.
  const productKey = (p: CatalogueProduct) => `${p.brand} / ${p.name.trim().toLowerCase()} / ${p.sizeValue}${p.sizeUnit}`;
  for (const d of dupes(products.data.map(productKey))) issues.push({ where: "products.json", message: `duplicate product ${d}` });

  const brandSlugs = new Set(brands.data.map((b) => b.slug));
  const ingredientSlugs = new Set(ingredients.data.map((i) => i.slug));

  for (const p of products.data) {
    const where = `products.json ${p.slug}`;
    if (!brandSlugs.has(p.brand)) issues.push({ where, message: `unknown brand ${p.brand}` });
    for (const k of p.keyIngredients) {
      if (!ingredientSlugs.has(k.ingredient)) issues.push({ where, message: `unknown ingredient ${k.ingredient}` });
    }
    if (p.verifiedAt && p.verifiedAt > today) issues.push({ where, message: "verifiedAt is in the future" });
    for (const price of p.prices) {
      if (price.verifiedAt && price.verifiedAt > today) issues.push({ where, message: "price verifiedAt is in the future" });
    }
    if (p.verificationStatus === "VERIFIED" && !p.prices.some((pr) => pr.verifiedAt)) {
      issues.push({ where, message: "VERIFIED product has no verified price" });
    }
  }

  return {
    data: issues.length === 0 ? { brands: brands.data, ingredients: ingredients.data, products: products.data } : null,
    issues,
  };
}
