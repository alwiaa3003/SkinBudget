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

export async function getCatalogueBrands() {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return queryCatalogueBrands(db);
}

export async function getCatalogueImages() {
  "use cache";
  cacheTag("catalogue");
  cacheLife("hours");
  return queryCatalogueImages(db);
}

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
