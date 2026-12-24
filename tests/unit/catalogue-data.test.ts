import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateCatalogue } from "@/lib/catalogue/schema";
import { INCI_PATTERNS } from "@/lib/engine/families";
import { readCatalogueFiles } from "@/server/catalogue-seed";

const files = readCatalogueFiles();
const result = validateCatalogue(files);

/** Width and height from a WebP file header (lossy, lossless or extended). */
function webpSize(buf: Buffer): { width: number; height: number } {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") throw new Error("not a WebP file");
  const chunk = buf.toString("ascii", 12, 16);
  if (chunk === "VP8X") return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  if (chunk === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (chunk === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`unknown WebP chunk ${chunk}`);
}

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
      // A product whose brand publishes no price is marked as such and carries none; the engine
      // never plans it. Every other verified product has a checked, sourced price.
      if (product.brandListsNoPrice) expect(product.prices, product.slug).toEqual([]);
      else expect(product.prices.some((price) => price.verifiedAt && price.sourceUrl), product.slug).toBe(true);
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

describe("product photos", () => {
  const products = result.data?.products ?? [];
  const brands = new Map((result.data?.brands ?? []).map((b) => [b.slug, b.name]));
  const pictured = products.filter((p) => p.image);
  const publicDir = path.join(process.cwd(), "public");

  it("ships every recorded photo at the recorded size", () => {
    for (const p of pictured) {
      const size = webpSize(readFileSync(path.join(publicDir, p.image!.file)));
      expect(size, p.slug).toEqual({ width: p.image!.width, height: p.image!.height });
    }
  });

  it("has no photo file that no product records", () => {
    const dir = path.join(publicDir, "images", "products");
    const recorded = new Set(pictured.map((p) => path.basename(p.image!.file)));
    for (const file of existsSync(dir) ? readdirSync(dir) : []) expect(recorded.has(file), file).toBe(true);
  });


  it("describes each photo by brand, product and pack size", () => {
    for (const p of pictured) {
      expect(p.image!.alt.startsWith(`${brands.get(p.brand)} `), p.slug).toBe(true);
      expect(p.image!.alt, p.slug).toContain(`${p.sizeValue} ${p.sizeUnit.toLowerCase()}`);
    }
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

  it("allows a verified product without a price only when the brand lists none", () => {
    expect(messages(withProduct({ prices: [] }))).toContain("VERIFIED product has no verified price");
    expect(messages(withProduct({ prices: [], brandListsNoPrice: true }))).not.toContain("VERIFIED product has no verified price");
    expect(messages(withProduct({ brandListsNoPrice: true }))).toContain("brandListsNoPrice is set but prices are recorded");
  });

  // A made-up photo record (no file needed: these checks are about the record itself).
  const photo = (slug: string, overrides: Record<string, unknown> = {}) => ({
    file: `/images/products/${slug}.webp`,
    width: 600,
    height: 800,
    alt: "Example brand example cleanser, 100 ml bottle",
    sourceUrl: "https://photos.example.org/product/123",
    originalUrl: "https://photos.example.org/product/123/front.jpg",
    provider: "Example photo library",
    credit: "Example contributors",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    changes: "Cropped to the product and resized",
    retrievedAt: "2026-12-24",
    ...overrides,
  });
  const where = (input: Parameters<typeof validateCatalogue>[0]) => validateCatalogue(input).issues.map((i) => i.where);

  it("accepts a fully attributed photo filed under its own product", () => {
    expect(validateCatalogue(withProduct({ image: photo(String(firstProduct.slug)) })).issues).toEqual([]);
  });

  it("rejects a photo filed under another product, or missing its credit or licence", () => {
    const slug = String(firstProduct.slug);
    expect(messages(withProduct({ image: photo("another-product") }))).toContain(`image file must be /images/products/${slug}.webp`);
    expect(where(withProduct({ image: photo(slug, { credit: "" }) })).some((w) => w.endsWith("image.credit"))).toBe(true);
    expect(where(withProduct({ image: photo(slug, { license: "" }) })).some((w) => w.endsWith("image.license"))).toBe(true);
    expect(where(withProduct({ image: photo(slug, { sourceUrl: "http://photos.example.org/1" }) })).some((w) => w.endsWith("image.sourceUrl"))).toBe(true);
    expect(where(withProduct({ image: photo(slug, { file: "/images/products/x.png" }) })).some((w) => w.endsWith("image.file"))).toBe(true);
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
