import type { Db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getPriceFreshness, latestPrice, type PriceFreshness } from "@/lib/pricing";
import type { CatalogueFilters } from "@/lib/validation/catalogue";
import type { CategoryValue, ConcernValue, ProductSkinType } from "@/lib/vocabulary";

export interface ProductPriceView {
  pricePaise: number;
  mrpPaise: number | null;
  verifiedAt: Date | null;
  freshness: PriceFreshness;
  source: "BRAND_SITE" | "RETAILER" | "USER_ENTERED";
  sourceUrl: string | null;
}

/** A product photo with the credit and licence that must be shown with it. */
export interface ProductImageView {
  url: string;
  width: number;
  height: number;
  alt: string;
  credit: string | null;
  sourceUrl: string | null;
  license: string | null;
  licenseUrl: string | null;
}

export interface ProductSummary {
  id: string;
  slug: string;
  name: string;
  brand: { name: string; slug: string };
  category: CategoryValue;
  sizeValue: number;
  sizeUnit: "ML" | "G";
  price: ProductPriceView | null;
  keyIngredients: { name: string; concentration: string | null }[];
  claims: string[];
  suitableSkinTypes: ProductSkinType[];
  targetConcerns: ConcernValue[];
  texture: string | null;
  finish: string | null;
  spf: number | null;
  paRating: string | null;
  verificationStatus: "VERIFIED" | "UNVERIFIED" | "USER_SUBMITTED";
  /** Null when no photo can be shown; the UI then uses a neutral illustration. */
  image: ProductImageView | null;
}

const summaryInclude = {
  brand: { select: { name: true, slug: true } },
  ingredients: {
    where: { isKey: true },
    select: { concentration: true, ingredient: { select: { name: true } } },
    orderBy: { ingredient: { name: "asc" } },
  },
  prices: { orderBy: { verifiedAt: { sort: "desc", nulls: "last" } }, take: 5 },
} satisfies Prisma.ProductInclude;

type ProductWithSummary = Prisma.ProductGetPayload<{ include: typeof summaryInclude }>;

function toPriceView(
  price: { pricePaise: number; mrpPaise: number | null; verifiedAt: Date | null; source: ProductPriceView["source"]; sourceUrl: string | null } | null,
  now: Date,
): ProductPriceView | null {
  if (!price) return null;
  return {
    pricePaise: price.pricePaise,
    mrpPaise: price.mrpPaise,
    verifiedAt: price.verifiedAt,
    freshness: getPriceFreshness(price.verifiedAt, now),
    source: price.source,
    sourceUrl: price.sourceUrl,
  };
}

export function toImageView(p: {
  name: string;
  imageUrl: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  imageAlt: string | null;
  imageCredit: string | null;
  imageSourceUrl: string | null;
  imageLicense: string | null;
  imageLicenseUrl: string | null;
}): ProductImageView | null {
  // Only local files are shown, and only with known dimensions (so the page reserves their space).
  if (!p.imageUrl || !p.imageUrl.startsWith("/images/products/") || !p.imageWidth || !p.imageHeight) return null;
  return {
    url: p.imageUrl,
    width: p.imageWidth,
    height: p.imageHeight,
    alt: p.imageAlt ?? p.name,
    credit: p.imageCredit,
    sourceUrl: p.imageSourceUrl,
    license: p.imageLicense,
    licenseUrl: p.imageLicenseUrl,
  };
}

function toSummary(p: ProductWithSummary, now: Date): ProductSummary {
  // Ingredients listed with a stated concentration first (they're the headline actives).
  const keyIngredients = p.ingredients
    .map((pi) => ({ name: pi.ingredient.name, concentration: pi.concentration }))
    .sort((a, b) => Number(b.concentration !== null) - Number(a.concentration !== null));

  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    category: p.category,
    sizeValue: p.sizeValue,
    sizeUnit: p.sizeUnit,
    price: toPriceView(latestPrice(p.prices), now),
    keyIngredients,
    claims: p.claims,
    suitableSkinTypes: p.suitableSkinTypes.filter((s): s is ProductSkinType => s !== "UNSURE"),
    targetConcerns: p.targetConcerns,
    texture: p.texture,
    finish: p.finish,
    spf: p.spf,
    paRating: p.paRating,
    verificationStatus: p.verificationStatus,
    image: toImageView(p),
  };
}

/** Public catalogue rows: never user-submitted products. */
const publicCatalogue = {
  createdById: null,
  verificationStatus: { in: ["VERIFIED", "UNVERIFIED"] },
} satisfies Prisma.ProductWhereInput;

export function buildCatalogueWhere(filters: CatalogueFilters): Prisma.ProductWhereInput {
  const and: Prisma.ProductWhereInput[] = [publicCatalogue];
  if (filters.category) and.push({ category: filters.category });
  if (filters.brand) and.push({ brand: { slug: filters.brand } });
  if (filters.skinType) and.push({ suitableSkinTypes: { has: filters.skinType } });
  if (filters.concern) and.push({ targetConcerns: { has: filters.concern } });
  if (filters.claims.length > 0) and.push({ claims: { hasEvery: filters.claims } });
  if (filters.q) {
    const contains = { contains: filters.q, mode: "insensitive" } as const;
    and.push({
      OR: [
        { name: contains },
        { brand: { name: contains } },
        { ingredients: { some: { ingredient: { name: contains } } } },
      ],
    });
  }
  return { AND: and };
}

function unitPrice(p: ProductSummary): number {
  return p.price ? p.price.pricePaise / p.sizeValue : Number.POSITIVE_INFINITY;
}

/**
 * Filters run in the database; price filtering and sorting run in memory because the
 * current price is derived from price history (latest verified observation), which isn't
 * a plain column. The catalogue is small (hundreds of rows), so this is cheap.
 */
export async function queryCatalogue(db: Db, filters: CatalogueFilters, now: Date = new Date()): Promise<ProductSummary[]> {
  const rows = await db.product.findMany({
    where: buildCatalogueWhere(filters),
    include: summaryInclude,
    orderBy: [{ category: "asc" }, { name: "asc" }, { sizeValue: "asc" }],
  });

  let products = rows.map((row) => toSummary(row, now));

  if (filters.maxPriceRupees !== null) {
    const maxPaise = filters.maxPriceRupees * 100;
    products = products.filter((p) => p.price !== null && p.price.pricePaise <= maxPaise);
  }

  const byPrice = (p: ProductSummary) => p.price?.pricePaise ?? Number.POSITIVE_INFINITY;
  switch (filters.sort) {
    case "price-asc":
      products.sort((a, b) => byPrice(a) - byPrice(b));
      break;
    case "price-desc":
      products.sort((a, b) => (b.price?.pricePaise ?? -1) - (a.price?.pricePaise ?? -1));
      break;
    case "unit-price":
      products.sort((a, b) => unitPrice(a) - unitPrice(b));
      break;
    case "featured":
      break;
  }
  return products;
}

export interface ProductDetail extends ProductSummary {
  description: string | null;
  ingredientListStatus: "FULL" | "KEY_ONLY" | "UNAVAILABLE";
  fullIngredientList: string | null;
  sourceUrl: string | null;
  verifiedAt: Date | null;
  priceHistory: ProductPriceView[];
  keyIngredientDetails: { name: string; concentration: string | null; description: string | null; families: string[] }[];
}

export async function queryProductBySlug(db: Db, slug: string, now: Date = new Date()): Promise<ProductDetail | null> {
  const row = await db.product.findFirst({
    where: { slug, ...publicCatalogue },
    include: {
      ...summaryInclude,
      prices: { orderBy: { verifiedAt: { sort: "desc", nulls: "last" } } },
      ingredients: {
        where: { isKey: true },
        select: { concentration: true, ingredient: { select: { name: true, description: true, families: true } } },
        orderBy: { ingredient: { name: "asc" } },
      },
    },
  });
  if (!row) return null;

  const summary = toSummary(row, now);
  return {
    ...summary,
    description: row.description,
    ingredientListStatus: row.ingredientListStatus,
    fullIngredientList: row.fullIngredientList,
    sourceUrl: row.sourceUrl,
    verifiedAt: row.verifiedAt,
    priceHistory: row.prices.map((p) => toPriceView(p, now)!),
    keyIngredientDetails: row.ingredients
      .map((pi) => ({
        name: pi.ingredient.name,
        concentration: pi.concentration,
        description: pi.ingredient.description,
        families: pi.ingredient.families,
      }))
      .sort((a, b) => Number(b.concentration !== null) - Number(a.concentration !== null)),
  };
}

/** Other sizes of the same product line (same brand, category and name). */
export async function querySizeVariants(db: Db, product: Pick<ProductSummary, "id" | "name" | "category" | "brand">, now: Date = new Date()) {
  const rows = await db.product.findMany({
    where: { ...publicCatalogue, name: product.name, category: product.category, brand: { slug: product.brand.slug }, NOT: { id: product.id } },
    include: summaryInclude,
    orderBy: { sizeValue: "asc" },
  });
  return rows.map((row) => toSummary(row, now));
}

export interface CatalogueStats {
  total: number;
  byCategory: Record<CategoryValue, number>;
  brands: number;
  /** Products whose facts cite a source URL. */
  withSource: number;
  /** Products with at least one price checked against a source; only these can be planned. */
  withVerifiedPrice: number;
  lastVerifiedAt: Date | null;
}

export async function queryCatalogueStats(db: Db): Promise<CatalogueStats> {
  const [groups, brands, withSource, withVerifiedPrice, latest] = await Promise.all([
    db.product.groupBy({ by: ["category"], where: publicCatalogue, _count: { _all: true } }),
    db.brand.count({ where: { products: { some: publicCatalogue } } }),
    db.product.count({ where: { ...publicCatalogue, sourceUrl: { not: null } } }),
    db.product.count({ where: { ...publicCatalogue, prices: { some: { verifiedAt: { not: null } } } } }),
    db.productPrice.aggregate({ _max: { verifiedAt: true }, where: { product: publicCatalogue } }),
  ]);
  const byCategory: Record<CategoryValue, number> = { CLEANSER: 0, MOISTURISER: 0, SUNSCREEN: 0, TREATMENT: 0 };
  for (const g of groups) byCategory[g.category] = g._count._all;
  return {
    total: Object.values(byCategory).reduce((a, b) => a + b, 0),
    byCategory,
    brands,
    withSource,
    withVerifiedPrice,
    lastVerifiedAt: latest._max.verifiedAt,
  };
}

export interface CatalogueBrand {
  slug: string;
  name: string;
  productCount: number;
}

/** Brands with at least one public catalogue product, for the brand filter. */
export async function queryCatalogueBrands(db: Db): Promise<CatalogueBrand[]> {
  const rows = await db.brand.findMany({
    where: { products: { some: publicCatalogue } },
    select: { slug: true, name: true, _count: { select: { products: { where: publicCatalogue } } } },
    orderBy: { name: "asc" },
  });
  return rows.map((b) => ({ slug: b.slug, name: b.name, productCount: b._count.products }));
}

/** Photos of public products, by slug (for pages built from engine data, such as Compare and Plan). */
export async function queryCatalogueImages(db: Db): Promise<Record<string, ProductImageView>> {
  const rows = await db.product.findMany({
    where: { ...publicCatalogue, imageUrl: { not: null } },
    select: {
      slug: true,
      name: true,
      imageUrl: true,
      imageWidth: true,
      imageHeight: true,
      imageAlt: true,
      imageCredit: true,
      imageSourceUrl: true,
      imageLicense: true,
      imageLicenseUrl: true,
    },
  });
  const out: Record<string, ProductImageView> = {};
  for (const row of rows) {
    const image = toImageView(row);
    if (image) out[row.slug] = image;
  }
  return out;
}

export interface PickerOptionRow {
  id: string;
  slug: string;
  name: string;
  brandName: string;
  category: CategoryValue;
  sizeValue: number;
  sizeUnit: "ML" | "G";
  pricePaise: number | null;
}

/** A light list of every public product, for pickers (add to my products, compare). */
export async function queryPickerOptions(db: Db): Promise<PickerOptionRow[]> {
  const rows = await db.product.findMany({
    where: publicCatalogue,
    select: {
      id: true,
      slug: true,
      name: true,
      category: true,
      sizeValue: true,
      sizeUnit: true,
      brand: { select: { name: true } },
      prices: { orderBy: { verifiedAt: { sort: "desc", nulls: "last" } }, take: 5 },
    },
    orderBy: [{ category: "asc" }, { name: "asc" }, { sizeValue: "asc" }],
  });
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    brandName: r.brand.name,
    category: r.category,
    sizeValue: r.sizeValue,
    sizeUnit: r.sizeUnit,
    pricePaise: latestPrice(r.prices)?.pricePaise ?? null,
  }));
}
