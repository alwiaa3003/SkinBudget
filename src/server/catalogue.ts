import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import type { CatalogueFilters } from "@/lib/validation/catalogue";
import {
  queryCatalogue,
  queryCatalogueBrands,
  queryCatalogueImages,
  queryCatalogueStats,
  queryPickerOptions,
  queryProductBySlug,
  querySizeVariants,
  type ProductSummary,
} from "@/server/catalogue-queries";
import { queryEngineCatalogue } from "@/server/engine-data";

/**
 * Cached catalogue reads. Catalogue data only changes when the seed runs, so results are
 * cached for hours and tagged "catalogue" for on-demand invalidation. Price freshness is
 * computed inside the cache, so it is accurate to within the cache lifetime.
 */

export async function getCatalogue(filters: CatalogueFilters) {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return queryCatalogue(db, filters);
}

export async function getProduct(slug: string) {
  "use cache";
  cacheTag("catalogue", `product:${slug}`);
  cacheLife("hours");
  return queryProductBySlug(db, slug);
}

export async function getSizeVariants(product: Pick<ProductSummary, "id" | "name" | "category" | "brand">) {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return querySizeVariants(db, product);
}

export async function getCatalogueStats() {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return queryCatalogueStats(db);
}

/** Brands with public products, for the brand filter. */
export async function getCatalogueBrands() {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return queryCatalogueBrands(db);
}

/** Product photos by slug. */
export async function getCatalogueImages() {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return queryCatalogueImages(db);
}

/** The public catalogue in the recommendation engine's input shape. */
export async function getEngineCatalogue() {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return queryEngineCatalogue(db);
}

export async function getPickerOptions() {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return queryPickerOptions(db);
}
