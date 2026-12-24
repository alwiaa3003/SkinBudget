/**
 * Builders for recommendation-engine tests. Synthetic products are clearly fake (names
 * like "Test Cleanser A") and exist only to exercise the algorithm.
 */
import type { CatalogueData } from "@/lib/catalogue/schema";
import type {
  EngineBudget,
  EngineInput,
  EngineInventoryItem,
  EngineProduct,
  EngineProfile,
} from "@/lib/engine/types";
import type { CategoryValue } from "@/lib/vocabulary";

export const NOW = new Date("2026-12-24T06:00:00.000Z");
export const RECENT = "2026-12-01T00:00:00.000Z";
export const OLD = "2026-06-01T00:00:00.000Z";

let counter = 0;

export interface ProductSpec extends Partial<Omit<EngineProduct, "price">> {
  category: CategoryValue;
  /** Price in rupees; null for no price at all. */
  rupees?: number | null;
  verifiedAt?: string | null;
  /** Shorthand for key ingredients carrying these families. */
  families?: string[];
}

export function product(spec: ProductSpec): EngineProduct {
  counter += 1;
  const id = spec.id ?? `p${counter}`;
  const { rupees = 300, verifiedAt = RECENT, families = [], ...rest } = spec;
  return {
    slug: id,
    name: `Test ${spec.category.toLowerCase()} ${id}`,
    brandName: "Test Brand",
    sizeValue: 100,
    sizeUnit: "ML",
    suitableSkinTypes: [],
    targetConcerns: [],
    claims: [],
    texture: null,
    finish: null,
    spf: spec.category === "SUNSCREEN" ? 50 : null,
    ingredientListStatus: "KEY_ONLY",
    ingredients: families.map((f) => ({ name: `${f} ingredient`, families: [f], concentration: null, isKey: true })),
    fullIngredientList: null,
    verificationStatus: "VERIFIED",
    ...rest,
    id,
    category: spec.category,
    price: rupees === null ? null : { pricePaise: rupees * 100, mrpPaise: null, verifiedAt },
  };
}

export function profile(overrides: Partial<EngineProfile> = {}): EngineProfile {
  return {
    skinType: "COMBINATION",
    concerns: [],
    sensitivities: [],
    excludedIngredients: [],
    preferredIngredients: [],
    productPreferences: [],
    ...overrides,
  };
}

export function strict(rupees: number): EngineBudget {
  return { monthlyBudgetPaise: rupees * 100, mode: "STRICT", flexPercent: 0 };
}

export function flexible(rupees: number, flexPercent: number): EngineBudget {
  return { monthlyBudgetPaise: rupees * 100, mode: "FLEXIBLE", flexPercent };
}

export function owned(p: EngineProduct, overrides: Partial<Omit<EngineInventoryItem, "product">> = {}): EngineInventoryItem {
  counter += 1;
  return { id: `inv${counter}`, product: p, percentRemaining: null, purchaseDate: null, estimatedUsageDays: null, ...overrides };
}

export function input(overrides: Partial<EngineInput> & Pick<EngineInput, "catalogue">): EngineInput {
  return {
    profile: profile(),
    budget: strict(1_000),
    inventory: [],
    request: { pins: {}, skipped: [] },
    now: NOW,
    ...overrides,
  };
}

/** A small catalogue with a few clearly-priced options per category. */
export function basicCatalogue(): EngineProduct[] {
  return [
    product({ id: "cl-cheap", category: "CLEANSER", rupees: 250 }),
    product({ id: "cl-mid", category: "CLEANSER", rupees: 400, suitableSkinTypes: ["COMBINATION"], targetConcerns: ["OILINESS"] }),
    product({ id: "mo-cheap", category: "MOISTURISER", rupees: 230, sizeValue: 50, sizeUnit: "G" }),
    product({ id: "mo-mid", category: "MOISTURISER", rupees: 450, sizeValue: 100, sizeUnit: "G", suitableSkinTypes: ["COMBINATION"] }),
    product({ id: "su-cheap", category: "SUNSCREEN", rupees: 450, sizeValue: 50, sizeUnit: "G" }),
    product({ id: "su-mid", category: "SUNSCREEN", rupees: 700, sizeValue: 80, sizeUnit: "G", suitableSkinTypes: ["COMBINATION"] }),
    product({ id: "tr-a", category: "TREATMENT", rupees: 500, sizeValue: 30, targetConcerns: ["PIGMENTATION"], families: ["niacinamide"] }),
    product({ id: "tr-b", category: "TREATMENT", rupees: 700, sizeValue: 30, targetConcerns: ["ACNE", "OILINESS"], families: ["bha"] }),
  ];
}

/** Maps the curated catalogue JSON into engine products (as the server does from the DB). */
export function engineProductsFromCatalogue(data: CatalogueData): EngineProduct[] {
  const ingredients = new Map(data.ingredients.map((i) => [i.slug, i]));
  const brands = new Map(data.brands.map((b) => [b.slug, b]));
  return data.products.map((p) => {
    const latest = [...p.prices].sort((a, b) => (b.verifiedAt ?? "").localeCompare(a.verifiedAt ?? ""))[0] ?? null;
    return {
      id: p.slug,
      slug: p.slug,
      name: p.name,
      brandName: brands.get(p.brand)!.name,
      category: p.category,
      sizeValue: p.sizeValue,
      sizeUnit: p.sizeUnit,
      suitableSkinTypes: p.suitableSkinTypes,
      targetConcerns: p.targetConcerns,
      claims: p.claims,
      texture: p.texture,
      finish: p.finish,
      spf: p.spf,
      ingredientListStatus: p.ingredientListStatus,
      ingredients: p.keyIngredients.map((k) => ({
        name: ingredients.get(k.ingredient)!.name,
        families: ingredients.get(k.ingredient)!.families,
        concentration: k.concentration ?? null,
        isKey: true,
      })),
      fullIngredientList: p.fullIngredientList ?? null,
      price: latest
        ? {
            pricePaise: latest.pricePaise,
            mrpPaise: latest.mrpPaise,
            verifiedAt: latest.verifiedAt ? new Date(`${latest.verifiedAt}T00:00:00+05:30`).toISOString() : null,
          }
        : null,
      verificationStatus: p.verificationStatus,
    };
  });
}
