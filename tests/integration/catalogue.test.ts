import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { DEFAULT_CATALOGUE_FILTERS, type CatalogueFilters } from "@/lib/validation/catalogue";
import { loadValidatedCatalogue, seedCatalogue } from "@/server/catalogue-seed";
import {
  queryCatalogue,
  queryCatalogueBrands,
  queryCatalogueImages,
  queryCatalogueStats,
  queryProductBySlug,
  querySizeVariants,
} from "@/server/catalogue-queries";
import { createUser } from "../support/factories";

const catalogue = loadValidatedCatalogue();
const filters = (overrides: Partial<CatalogueFilters>): CatalogueFilters => ({ ...DEFAULT_CATALOGUE_FILTERS, ...overrides });

afterAll(() => db.$disconnect());

describe("catalogue seed", () => {
  it("loads every curated product", async () => {
    expect(await db.product.count({ where: { createdById: null } })).toBe(catalogue.products.length);
  });

  it("is idempotent and never rewrites price history", async () => {
    const pricesBefore = await db.productPrice.count();
    const productsBefore = await db.product.count();
    const linksBefore = await db.productIngredient.count();
    const summary = await seedCatalogue(db, catalogue);
    expect(summary.pricesAdded).toBe(0);
    expect(await db.productPrice.count()).toBe(pricesBefore);
    expect(await db.product.count()).toBe(productsBefore);
    expect(await db.productIngredient.count()).toBe(linksBefore);
  });

  it("stores every brand, and full ingredient lists and MRPs exactly as recorded", async () => {
    expect((await db.brand.findMany({ select: { slug: true } })).map((b) => b.slug)).toEqual(expect.arrayContaining(catalogue.brands.map((b) => b.slug)));
    for (const recorded of catalogue.products.filter((p) => p.ingredientListStatus === "FULL")) {
      const stored = await queryProductBySlug(db, recorded.slug);
      expect(stored?.ingredientListStatus, recorded.slug).toBe("FULL");
      expect(stored?.fullIngredientList, recorded.slug).toBe(recorded.fullIngredientList);
    }
    const withMrp = catalogue.products.filter((p) => p.prices.some((x) => x.mrpPaise));
    for (const recorded of withMrp) {
      const prices = await db.productPrice.findMany({ where: { product: { slug: recorded.slug } } });
      expect(prices.map((x) => x.mrpPaise), recorded.slug).toEqual(expect.arrayContaining(recorded.prices.map((x) => x.mrpPaise)));
    }
  });

  it("stores each photo with its size, alt text, credit and licence, and no photo for the rest", async () => {
    for (const recorded of catalogue.products) {
      const stored = await queryProductBySlug(db, recorded.slug);
      const image = recorded.image;
      expect(stored?.image ?? null, recorded.slug).toEqual(
        image
          ? {
              url: image.file,
              width: image.width,
              height: image.height,
              alt: image.alt,
              credit: image.credit,
              sourceUrl: image.sourceUrl,
              license: image.license,
              licenseUrl: image.licenseUrl,
            }
          : null,
      );
    }
    const images = await queryCatalogueImages(db);
    expect(Object.keys(images).sort()).toEqual(catalogue.products.filter((p) => p.image).map((p) => p.slug).sort());
  });

  it("serves a stored photo with its credit, and ignores one that isn't a sized local file", async () => {
    const slug = "dermaco-sali-cinamide-face-wash-80ml";
    const photo = {
      imageUrl: `/images/products/${slug}.webp`,
      imageWidth: 600,
      imageHeight: 800,
      imageAlt: "The Derma Co Sali-Cinamide Anti-Acne Face Wash, 80 ml tube",
      imageCredit: "Example contributors",
      imageSourceUrl: "https://photos.example.org/product/1",
      imageLicense: "CC BY 4.0",
      imageLicenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    };
    const cleared = Object.fromEntries(Object.keys(photo).map((k) => [k, null]));
    try {
      await db.product.update({ where: { slug }, data: photo });
      const expected = {
        url: photo.imageUrl,
        width: 600,
        height: 800,
        alt: photo.imageAlt,
        credit: photo.imageCredit,
        sourceUrl: photo.imageSourceUrl,
        license: photo.imageLicense,
        licenseUrl: photo.imageLicenseUrl,
      };
      expect((await queryProductBySlug(db, slug))?.image).toEqual(expected);
      expect((await queryCatalogueImages(db))[slug]).toEqual(expected);
      expect((await queryCatalogue(db, filters({ q: "Sali-Cinamide" }))).find((p) => p.slug === slug)?.image).toEqual(expected);

      // A remote URL, or a photo without its size, is never served.
      await db.product.update({ where: { slug }, data: { imageUrl: "https://elsewhere.example/photo.webp" } });
      expect((await queryProductBySlug(db, slug))?.image).toBeNull();
      await db.product.update({ where: { slug }, data: { imageUrl: photo.imageUrl, imageWidth: null } });
      expect((await queryProductBySlug(db, slug))?.image).toBeNull();
    } finally {
      await db.product.update({ where: { slug }, data: cleared });
    }
  });

  it("stores products whose brand lists no price without inventing one", async () => {
    for (const recorded of catalogue.products.filter((p) => p.brandListsNoPrice)) {
      expect(await db.productPrice.count({ where: { product: { slug: recorded.slug } } }), recorded.slug).toBe(0);
      expect((await queryProductBySlug(db, recorded.slug))?.price, recorded.slug).toBeNull();
    }
  });
});

describe("queryCatalogue", () => {
  it("returns the whole public catalogue by default", async () => {
    const products = await queryCatalogue(db, DEFAULT_CATALOGUE_FILTERS);
    expect(products).toHaveLength(catalogue.products.length);
  });

  it("filters by category", async () => {
    const products = await queryCatalogue(db, filters({ category: "SUNSCREEN" }));
    expect(products.length).toBeGreaterThan(0);
    expect(products.every((p) => p.category === "SUNSCREEN")).toBe(true);
  });

  it("filters by skin type and concern using brand-stated suitability", async () => {
    const products = await queryCatalogue(db, filters({ skinType: "OILY", concern: "ACNE" }));
    expect(products.length).toBeGreaterThan(0);
    for (const p of products) {
      expect(p.suitableSkinTypes).toContain("OILY");
      expect(p.targetConcerns).toContain("ACNE");
    }
  });

  it("filters by brand, and lists every brand with its product count", async () => {
    const brands = await queryCatalogueBrands(db);
    expect(brands.map((b) => b.slug).sort()).toEqual(catalogue.brands.map((b) => b.slug).sort());
    for (const brand of brands) {
      const products = await queryCatalogue(db, filters({ brand: brand.slug }));
      expect(products.length, brand.slug).toBe(catalogue.products.filter((p) => p.brand === brand.slug).length);
      expect(products.length, brand.slug).toBe(brand.productCount);
      expect(products.every((p) => p.brand.slug === brand.slug), brand.slug).toBe(true);
    }
    expect(await queryCatalogue(db, filters({ brand: "no-such-brand" }))).toEqual([]);
    const cleansers = await queryCatalogue(db, filters({ brand: "cerave", category: "CLEANSER" }));
    expect(cleansers.length).toBeGreaterThan(0);
    expect(cleansers.every((p) => p.brand.slug === "cerave" && p.category === "CLEANSER")).toBe(true);
  });

  it("filters by claims, requiring every selected claim", async () => {
    const products = await queryCatalogue(db, filters({ claims: ["fragrance-free"] }));
    expect(products.length).toBeGreaterThan(0);
    expect(products.every((p) => p.claims.includes("fragrance-free"))).toBe(true);
  });

  it("caps the price and excludes products without a price", async () => {
    const products = await queryCatalogue(db, filters({ maxPriceRupees: 400 }));
    expect(products.length).toBeGreaterThan(0);
    expect(products.every((p) => p.price !== null && p.price.pricePaise <= 40_000)).toBe(true);
  });

  it("searches product names and ingredient names, ignoring case", async () => {
    const byIngredient = await queryCatalogue(db, filters({ q: "SALICYLIC" }));
    expect(byIngredient.length).toBeGreaterThan(0);
    for (const p of byIngredient) {
      expect([p.name, ...p.keyIngredients.map((k) => k.name)].some((text) => /salicylic/i.test(text)), p.slug).toBe(true);
    }
    expect(await queryCatalogue(db, filters({ q: "zzzz-no-such-product" }))).toEqual([]);
  });

  it("sorts by price and by price per ml or g", async () => {
    // Products without a price sort last either way, so they never pose as the cheapest.
    const pricedLast = (list: { price: unknown }[]) => {
      const firstUnpriced = list.findIndex((p) => p.price === null);
      return firstUnpriced === -1 || list.slice(firstUnpriced).every((p) => p.price === null);
    };
    const asc = await queryCatalogue(db, filters({ sort: "price-asc" }));
    expect(pricedLast(asc)).toBe(true);
    const prices = asc.filter((p) => p.price).map((p) => p.price!.pricePaise);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));

    const desc = await queryCatalogue(db, filters({ sort: "price-desc" }));
    expect(pricedLast(desc)).toBe(true);
    expect(desc[0]!.price!.pricePaise).toBe(Math.max(...prices));

    const byUnit = await queryCatalogue(db, filters({ sort: "unit-price" }));
    expect(pricedLast(byUnit)).toBe(true);
    const unit = byUnit.filter((p) => p.price).map((p) => p.price!.pricePaise / p.sizeValue);
    expect(unit).toEqual([...unit].sort((a, b) => a - b));
  });

  it("labels prices with their freshness", async () => {
    const firstPriced = async (now: Date) => (await queryCatalogue(db, DEFAULT_CATALOGUE_FILTERS, now)).find((p) => p.price)!;
    expect((await firstPriced(new Date("2026-12-24T12:00:00Z"))).price!.freshness).toBe("verified");
    expect((await firstPriced(new Date("2027-06-01T12:00:00Z"))).price!.freshness).toBe("outdated");
  });

  it("keeps user-submitted products out of the public catalogue", async () => {
    const user = await createUser(db);
    const brand = await db.brand.findFirstOrThrow();
    await db.product.create({
      data: {
        slug: `user-product-${user.id}`,
        name: "My Private Moisturiser",
        brandId: brand.id,
        category: "MOISTURISER",
        sizeValue: 50,
        sizeUnit: "ML",
        ingredientListStatus: "UNAVAILABLE",
        verificationStatus: "USER_SUBMITTED",
        createdById: user.id,
      },
    });
    const products = await queryCatalogue(db, filters({ q: "My Private Moisturiser" }));
    expect(products).toEqual([]);
    expect(await queryProductBySlug(db, `user-product-${user.id}`)).toBeNull();
    await db.user.delete({ where: { id: user.id } });
  });
});

describe("product detail", () => {
  it("returns a product with its key ingredients and price source", async () => {
    const product = await queryProductBySlug(db, "dermaco-sali-cinamide-face-wash-80ml");
    expect(product).not.toBeNull();
    expect(product!.keyIngredientDetails.length).toBeGreaterThan(0);
    expect(product!.price?.sourceUrl).toMatch(/^https:\/\/thedermaco\.com\//);
    expect(product!.ingredientListStatus).toBe("KEY_ONLY");
  });

  it("returns null for an unknown slug", async () => {
    expect(await queryProductBySlug(db, "does-not-exist")).toBeNull();
  });

  it("lists other sizes of the same product", async () => {
    const product = await queryProductBySlug(db, "dermaco-sali-cinamide-face-wash-80ml");
    const variants = await querySizeVariants(db, product!);
    expect(variants.length).toBeGreaterThan(0);
    expect(variants.every((v) => v.name === product!.name && v.id !== product!.id)).toBe(true);
  });

  it("summarises the catalogue honestly", async () => {
    const stats = await queryCatalogueStats(db);
    expect(stats.total).toBe(catalogue.products.length);
    expect(stats.withSource).toBe(catalogue.products.filter((p) => p.sourceUrl).length);
    expect(stats.withVerifiedPrice).toBe(catalogue.products.filter((p) => p.prices.some((x) => x.verifiedAt)).length);
    expect(stats.lastVerifiedAt).not.toBeNull();
  });
});
