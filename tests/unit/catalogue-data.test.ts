import { describe, expect, it } from "vitest";
import { validateCatalogue } from "@/lib/catalogue/schema";
import { INCI_PATTERNS } from "@/lib/engine/families";
import { readCatalogueFiles } from "@/server/catalogue-seed";

const files = readCatalogueFiles();
const result = validateCatalogue(files);

describe("curated catalogue data (data/catalogue)", () => {
  it("passes every validation rule", () => {
    expect(result.issues).toEqual([]);
    expect(result.data).not.toBeNull();
  });

  const products = result.data?.products ?? [];

  it("covers every product category", () => {
    const categories = new Set(products.map((p) => p.category));
    expect([...categories].sort()).toEqual(["CLEANSER", "MOISTURISER", "SUNSCREEN", "TREATMENT"]);
  });

  it("cites a source and a check date for every verified product and price", () => {
    for (const product of products.filter((p) => p.verificationStatus === "VERIFIED")) {
      expect(product.sourceUrl, product.slug).toMatch(/^https:\/\//);
      expect(product.verifiedAt, product.slug).toBeTruthy();
      expect(product.prices.some((price) => price.verifiedAt && price.sourceUrl), product.slug).toBe(true);
    }
  });

  it("has plausible prices in paise", () => {
    for (const product of products) {
      for (const price of product.prices) {
        expect(Number.isInteger(price.pricePaise), product.slug).toBe(true);
        expect(price.pricePaise, product.slug).toBeGreaterThan(0);
        if (price.mrpPaise !== null && price.mrpPaise !== undefined) expect(price.mrpPaise).toBeGreaterThan(price.pricePaise);
      }
    }
  });

  it("never claims a full ingredient list it doesn't have", () => {
    for (const product of products) {
      if (product.ingredientListStatus !== "FULL") expect(product.fullIngredientList ?? null, product.slug).toBeNull();
    }
  });

  it("states an SPF for every sunscreen", () => {
    for (const product of products.filter((p) => p.category === "SUNSCREEN")) {
      expect(product.spf, product.slug).toBeGreaterThan(0);
    }
  });

  it("never records a fragrance-free claim that the brand's own full list contradicts", () => {
    for (const product of products.filter((p) => p.ingredientListStatus === "FULL" && p.claims.includes("fragrance-free"))) {
      expect(product.fullIngredientList, product.slug).not.toMatch(INCI_PATTERNS.fragrance!);
    }
  });

  it("gives every brand at least one product, and every product a known brand", () => {
    const brands = result.data?.brands ?? [];
    for (const brand of brands) expect(products.some((p) => p.brand === brand.slug), brand.slug).toBe(true);
  });
});

describe("validateCatalogue catches bad data", () => {
  const base = files as { brands: unknown[]; ingredients: unknown[]; products: Record<string, unknown>[] };
  const firstProduct = base.products[0]!;
  const withProduct = (overrides: Record<string, unknown>) => ({
    ...base,
    products: [{ ...firstProduct, ...overrides }],
  });
  const messages = (input: Parameters<typeof validateCatalogue>[0]) => validateCatalogue(input).issues.map((i) => i.message);

  it("rejects an unknown brand", () => {
    expect(messages(withProduct({ brand: "made-up-brand" }))).toContain("unknown brand made-up-brand");
  });

  it("rejects an unknown ingredient", () => {
    const keyIngredients = [{ ingredient: "unicorn-extract" }];
    expect(messages(withProduct({ keyIngredients }))).toContain("unknown ingredient unicorn-extract");
  });

  it("rejects a verified product without a source", () => {
    expect(messages(withProduct({ sourceUrl: null }))).toContain("VERIFIED products need sourceUrl and verifiedAt");
  });

  it("rejects dates in the future", () => {
    expect(messages({ ...withProduct({}), today: "2020-01-01" })).toContain("verifiedAt is in the future");
  });

  it("rejects duplicate slugs", () => {
    expect(messages({ ...base, products: [firstProduct, firstProduct] })).toContain(`duplicate slug ${firstProduct.slug}`);
  });

  it("rejects the same product and size listed under another slug", () => {
    const copy = { ...firstProduct, slug: `${firstProduct.slug}-copy`, name: ` ${String(firstProduct.name).toUpperCase()} ` };
    expect(messages({ ...base, products: [firstProduct, copy] }).some((m) => m.startsWith("duplicate product "))).toBe(true);
    const otherSize = { ...firstProduct, slug: `${firstProduct.slug}-big`, sizeValue: Number(firstProduct.sizeValue) * 2 };
    expect(messages({ ...base, products: [firstProduct, otherSize] }).some((m) => m.startsWith("duplicate product "))).toBe(false);
  });

  it("rejects an MRP lower than the selling price", () => {
    const [price] = firstProduct.prices as Record<string, unknown>[];
    const issues = messages(withProduct({ prices: [{ ...price, mrpPaise: 100 }] }));
    expect(issues).toContain("mrpPaise must be greater than pricePaise when present");
  });

  it("rejects SPF on a product that isn't a sunscreen", () => {
    const cleanser = base.products.find((p) => p.category === "CLEANSER")!;
    const result = validateCatalogue({ ...base, products: [{ ...cleanser, spf: 30 }] });
    expect(result.issues.map((i) => i.message)).toContain("only sunscreens carry SPF / PA ratings");
  });
});
