import { readFileSync } from "node:fs";
import path from "node:path";
import type { Db } from "@/lib/db";
import { type CatalogueData, validateCatalogue } from "@/lib/catalogue/schema";

const CATALOGUE_DIR = path.join(process.cwd(), "data", "catalogue");

/** Calendar dates in the catalogue are Indian dates; store them as IST midnight. */
export function catalogueDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000+05:30`);
}

export function readCatalogueFiles(dir: string = CATALOGUE_DIR) {
  const read = (file: string) => JSON.parse(readFileSync(path.join(dir, file), "utf8")) as unknown;
  return {
    brands: read("brands.json"),
    ingredients: read("ingredients.json"),
    products: read("products.json"),
  };
}

export function loadValidatedCatalogue(dir?: string): CatalogueData {
  const { data, issues } = validateCatalogue(readCatalogueFiles(dir));
  if (!data) {
    const lines = issues.map((i) => `  - ${i.where}: ${i.message}`).join("\n");
    throw new Error(`Catalogue data is invalid:\n${lines}`);
  }
  return data;
}

export interface SeedSummary {
  brands: number;
  ingredients: number;
  products: number;
  pricesAdded: number;
}

/**
 * Upserts the curated catalogue. Idempotent: re-running it updates product facts in place
 * and only appends a price observation when that exact observation isn't stored yet, so
 * price history is never overwritten.
 */
export async function seedCatalogue(db: Db, data: CatalogueData): Promise<SeedSummary> {
  let pricesAdded = 0;

  const brandIds = new Map<string, string>();
  for (const brand of data.brands) {
    const row = await db.brand.upsert({
      where: { slug: brand.slug },
      create: { slug: brand.slug, name: brand.name, websiteUrl: brand.websiteUrl ?? null },
      update: { name: brand.name, websiteUrl: brand.websiteUrl ?? null },
    });
    brandIds.set(brand.slug, row.id);
  }

  const ingredientIds = new Map<string, string>();
  for (const ingredient of data.ingredients) {
    const row = await db.ingredient.upsert({
      where: { slug: ingredient.slug },
      create: ingredient,
      update: { name: ingredient.name, families: ingredient.families, description: ingredient.description },
    });
    ingredientIds.set(ingredient.slug, row.id);
  }

  for (const p of data.products) {
    const facts = {
      name: p.name,
      brandId: brandIds.get(p.brand)!,
      category: p.category,
      sizeValue: p.sizeValue,
      sizeUnit: p.sizeUnit,
      description: p.description,
      suitableSkinTypes: p.suitableSkinTypes,
      targetConcerns: p.targetConcerns,
      claims: p.claims,
      texture: p.texture,
      finish: p.finish,
      spf: p.spf,
      paRating: p.paRating,
      ingredientListStatus: p.ingredientListStatus,
      fullIngredientList: p.fullIngredientList ?? null,
      sourceUrl: p.sourceUrl,
      verificationStatus: p.verificationStatus,
      verifiedAt: p.verifiedAt ? catalogueDate(p.verifiedAt) : null,
      // Photo and its credit; products without one keep NULLs (the app shows a neutral illustration).
      imageUrl: p.image?.file ?? null,
      imageWidth: p.image?.width ?? null,
      imageHeight: p.image?.height ?? null,
      imageAlt: p.image?.alt ?? null,
      imageCredit: p.image?.credit ?? null,
      imageSourceUrl: p.image?.sourceUrl ?? null,
      imageLicense: p.image?.license ?? null,
      imageLicenseUrl: p.image?.licenseUrl ?? null,
    };

    await db.$transaction(async (tx) => {
      const product = await tx.product.upsert({
        where: { slug: p.slug },
        create: { slug: p.slug, ...facts },
        update: facts,
      });

      await tx.productIngredient.deleteMany({ where: { productId: product.id } });
      await tx.productIngredient.createMany({
        data: p.keyIngredients.map((k) => ({
          productId: product.id,
          ingredientId: ingredientIds.get(k.ingredient)!,
          isKey: true,
          concentration: k.concentration ?? null,
        })),
      });

      for (const price of p.prices) {
        const verifiedAt = price.verifiedAt ? catalogueDate(price.verifiedAt) : null;
        const existing = await tx.productPrice.findFirst({
          where: {
            productId: product.id,
            pricePaise: price.pricePaise,
            source: price.source,
            verifiedAt,
          },
          select: { id: true },
        });
        if (!existing) {
          await tx.productPrice.create({
            data: {
              productId: product.id,
              pricePaise: price.pricePaise,
              mrpPaise: price.mrpPaise,
              source: price.source,
              sourceUrl: price.sourceUrl,
              verifiedAt,
            },
          });
          pricesAdded++;
        }
      }
    });
  }

  return {
    brands: data.brands.length,
    ingredients: data.ingredients.length,
    products: data.products.length,
    pricesAdded,
  };
}
