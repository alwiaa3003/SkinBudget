/**
 * Loads database rows into the engine's plain input shapes. Kept separate from the engine
 * so the engine stays pure and testable without a database.
 */
import type { Prisma } from "@/generated/prisma/client";
import type { Db } from "@/lib/db";
import type { EngineInventoryItem, EngineProduct } from "@/lib/engine/types";
import { latestPrice } from "@/lib/pricing";
import type { ProductSkinType } from "@/lib/vocabulary";

export const engineProductInclude = {
  brand: { select: { name: true } },
  ingredients: {
    select: {
      isKey: true,
      concentration: true,
      ingredient: { select: { name: true, families: true } },
    },
    orderBy: { ingredient: { name: "asc" } },
  },
  prices: { orderBy: { verifiedAt: { sort: "desc", nulls: "last" } }, take: 5 },
} satisfies Prisma.ProductInclude;

type ProductRow = Prisma.ProductGetPayload<{ include: typeof engineProductInclude }>;

export function toEngineProduct(row: ProductRow): EngineProduct {
  const price = latestPrice(row.prices);
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brandName: row.verificationStatus === "USER_SUBMITTED" ? (row.customBrandName ?? row.brand.name) : row.brand.name,
    category: row.category,
    sizeValue: row.sizeValue,
    sizeUnit: row.sizeUnit,
    suitableSkinTypes: row.suitableSkinTypes.filter((s): s is ProductSkinType => s !== "UNSURE"),
    targetConcerns: row.targetConcerns,
    claims: row.claims,
    texture: row.texture,
    finish: row.finish,
    spf: row.spf,
    ingredientListStatus: row.ingredientListStatus,
    ingredients: row.ingredients.map((pi) => ({
      name: pi.ingredient.name,
      families: pi.ingredient.families,
      concentration: pi.concentration,
      isKey: pi.isKey,
    })),
    fullIngredientList: row.fullIngredientList,
    price: price
      ? { pricePaise: price.pricePaise, mrpPaise: price.mrpPaise, verifiedAt: price.verifiedAt?.toISOString() ?? null }
      : null,
    verificationStatus: row.verificationStatus,
  };
}

/** Every product that may be recommended for purchase: the public catalogue. */
export async function queryEngineCatalogue(db: Db): Promise<EngineProduct[]> {
  const rows = await db.product.findMany({
    where: { createdById: null, verificationStatus: { in: ["VERIFIED", "UNVERIFIED"] } },
    include: engineProductInclude,
    orderBy: [{ category: "asc" }, { slug: "asc" }],
  });
  return rows.map(toEngineProduct);
}

export async function queryEngineInventory(db: Db, userId: string): Promise<EngineInventoryItem[]> {
  const rows = await db.userProduct.findMany({
    where: { userId },
    include: { product: { include: engineProductInclude } },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((row) => ({
    id: row.id,
    product: toEngineProduct(row.product),
    percentRemaining: row.percentRemaining,
    purchaseDate: row.purchaseDate?.toISOString() ?? null,
    estimatedUsageDays: row.estimatedUsageDays,
  }));
}
