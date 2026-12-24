/**
 * Inventory ("my products"). Every query is scoped to the owner's user id, so one user can
 * never read or change another's items, whatever ids are sent.
 */
import { randomUUID } from "node:crypto";
import type { Db } from "@/lib/db";
import { DEFAULT_ENGINE_CONFIG } from "@/lib/engine/config";
import { costSnapshot } from "@/lib/engine/costs";
import { assessInventoryItem } from "@/lib/engine/inventory";
import type { CostSnapshot, InventoryAssessment } from "@/lib/engine/types";
import { getPriceFreshness, latestPrice, type PriceFreshness } from "@/lib/pricing";
import type { CustomProductInput, UsageFields } from "@/lib/validation/inventory";
import type { CategoryValue } from "@/lib/vocabulary";
import { engineProductInclude, toEngineProduct } from "@/server/engine-data";

/** Internal brand that user-added products hang off, so they never create public brands. */
export const USER_ADDED_BRAND = { slug: "user-added", name: "Added by you" } as const;

export interface InventoryEntry {
  id: string;
  productId: string;
  slug: string | null;
  name: string;
  brandName: string;
  category: CategoryValue;
  sizeValue: number;
  sizeUnit: "ML" | "G";
  isCustom: boolean;
  price: { pricePaise: number; verifiedAt: Date | null; freshness: PriceFreshness; source: "BRAND_SITE" | "RETAILER" | "USER_ENTERED" } | null;
  cost: CostSnapshot | null;
  percentRemaining: number | null;
  purchaseDate: Date | null;
  estimatedUsageDays: number | null;
  assessment: InventoryAssessment;
  createdAt: Date;
}

export async function listInventory(db: Db, userId: string, now: Date = new Date()): Promise<InventoryEntry[]> {
  const rows = await db.userProduct.findMany({
    where: { userId },
    include: { product: { include: engineProductInclude } },
    orderBy: [{ product: { category: "asc" } }, { createdAt: "asc" }],
  });
  return rows.map((row) => {
    const product = toEngineProduct(row.product);
    const price = latestPrice(row.product.prices);
    const isCustom = row.product.verificationStatus === "USER_SUBMITTED";
    return {
      id: row.id,
      productId: row.productId,
      slug: isCustom ? null : row.product.slug,
      name: product.name,
      brandName: product.brandName,
      category: product.category,
      sizeValue: product.sizeValue,
      sizeUnit: product.sizeUnit,
      isCustom,
      price: price
        ? { pricePaise: price.pricePaise, verifiedAt: price.verifiedAt, freshness: getPriceFreshness(price.verifiedAt, now), source: price.source }
        : null,
      cost: price ? costSnapshot(product, price.pricePaise, DEFAULT_ENGINE_CONFIG, row.estimatedUsageDays) : null,
      percentRemaining: row.percentRemaining,
      purchaseDate: row.purchaseDate,
      estimatedUsageDays: row.estimatedUsageDays,
      assessment: assessInventoryItem(
        {
          product,
          percentRemaining: row.percentRemaining,
          purchaseDate: row.purchaseDate?.toISOString() ?? null,
          estimatedUsageDays: row.estimatedUsageDays,
        },
        now,
        DEFAULT_ENGINE_CONFIG,
      ),
      createdAt: row.createdAt,
    };
  });
}

const toDate = (value: string | null | undefined) => (value ? new Date(`${value}T00:00:00+05:30`) : value === null ? null : undefined);

function usageData(input: Partial<UsageFields>) {
  return {
    percentRemaining: input.percentRemaining,
    purchaseDate: toDate(input.purchaseDate),
    estimatedUsageDays: input.estimatedUsageDays,
  };
}

export type AddResult = { status: "added"; id: string } | { status: "already-owned"; id: string } | { status: "not-found" };

/** Adds a public catalogue product. Adding something you already own keeps the existing entry. */
export async function addCatalogueProduct(
  db: Db,
  userId: string,
  input: { productId: string } & Partial<UsageFields>,
): Promise<AddResult> {
  const product = await db.product.findFirst({
    where: { id: input.productId, createdById: null, verificationStatus: { in: ["VERIFIED", "UNVERIFIED"] } },
    select: { id: true },
  });
  if (!product) return { status: "not-found" };
  const existing = await db.userProduct.findUnique({ where: { userId_productId: { userId, productId: product.id } }, select: { id: true } });
  if (existing) return { status: "already-owned", id: existing.id };
  const created = await db.userProduct.create({
    data: { userId, productId: product.id, ...usageData(input) },
    select: { id: true },
  });
  return { status: "added", id: created.id };
}

/** Adds a product that isn't in the catalogue. It stays private to this user. */
export async function addCustomProduct(db: Db, userId: string, input: CustomProductInput): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const brand = await tx.brand.upsert({
      where: { slug: USER_ADDED_BRAND.slug },
      create: USER_ADDED_BRAND,
      update: {},
      select: { id: true },
    });
    const product = await tx.product.create({
      data: {
        slug: `user-${randomUUID()}`,
        name: input.name,
        brandId: brand.id,
        customBrandName: input.brandName,
        category: input.category,
        sizeValue: input.sizeValue,
        sizeUnit: input.sizeUnit,
        ingredientListStatus: "UNAVAILABLE",
        verificationStatus: "USER_SUBMITTED",
        createdById: userId,
        prices: input.pricePaidRupees
          ? { create: { pricePaise: input.pricePaidRupees * 100, source: "USER_ENTERED", verifiedAt: null } }
          : undefined,
      },
      select: { id: true },
    });
    const item = await tx.userProduct.create({
      data: { userId, productId: product.id, ...usageData(input) },
      select: { id: true },
    });
    return item;
  });
}

export async function updateInventoryItem(db: Db, userId: string, id: string, input: Partial<UsageFields>): Promise<boolean> {
  const result = await db.userProduct.updateMany({ where: { id, userId }, data: usageData(input) });
  return result.count === 1;
}

/** Removes an item. A product the user added themselves is deleted with it. */
export async function removeInventoryItem(db: Db, userId: string, id: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const item = await tx.userProduct.findFirst({
      where: { id, userId },
      select: { id: true, product: { select: { id: true, createdById: true } } },
    });
    if (!item) return false;
    await tx.userProduct.delete({ where: { id: item.id } });
    if (item.product.createdById === userId) {
      await tx.product.delete({ where: { id: item.product.id } });
    }
    return true;
  });
}

/** Ids of public products the user owns, for "In your products" badges. */
export async function ownedProductIds(db: Db, userId: string): Promise<Set<string>> {
  const rows = await db.userProduct.findMany({ where: { userId }, select: { productId: true } });
  return new Set(rows.map((r) => r.productId));
}
