import { z } from "zod";
import {
  CATEGORIES,
  CLAIM_KEYS,
  CONCERNS,
  PRODUCT_SKIN_TYPES,
  type CategoryValue,
  type Claim,
  type ConcernValue,
  type ProductSkinType,
} from "@/lib/vocabulary";

export const CATALOGUE_SORTS = ["featured", "price-asc", "price-desc", "unit-price"] as const;
export type CatalogueSort = (typeof CATALOGUE_SORTS)[number];

export const CATALOGUE_SORT_LABELS: Record<CatalogueSort, string> = {
  featured: "Featured",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  "unit-price": "Price per ml / g",
};

export interface CatalogueFilters {
  q: string;
  category: CategoryValue | null;
  /** Brand slug, e.g. "cerave". */
  brand: string | null;
  skinType: ProductSkinType | null;
  concern: ConcernValue | null;
  maxPriceRupees: number | null;
  claims: Claim[];
  sort: CatalogueSort;
}

export const DEFAULT_CATALOGUE_FILTERS: CatalogueFilters = {
  q: "",
  category: null,
  brand: null,
  skinType: null,
  concern: null,
  maxPriceRupees: null,
  claims: [],
  sort: "featured",
};

type RawParams = Record<string, string | string[] | undefined>;

/** URL slugs use lower-case kebab-case ("dark-spots"); enums use UPPER_SNAKE ("DARK_SPOTS"). */
const toSlug = (value: string) => value.toLowerCase().replaceAll("_", "-");

function single(params: RawParams, key: string): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

function enumParam<T extends string>(params: RawParams, key: string, values: readonly T[]): T | null {
  const raw = single(params, key)?.trim().toLowerCase();
  return values.find((v) => toSlug(v) === raw) ?? null;
}

const maxPriceSchema = z.coerce.number().int().min(50).max(100_000);
const querySchema = z.string().trim().max(80);
const brandSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60);

/**
 * Parses URL search params into filters. Invalid values are ignored rather than erroring,
 * because URLs are user-editable and a bad value should just fall back to "no filter".
 */
export function parseCatalogueSearchParams(params: RawParams): CatalogueFilters {
  const q = querySchema.safeParse(single(params, "q") ?? "");
  const max = maxPriceSchema.safeParse(single(params, "max"));
  const brand = brandSchema.safeParse(single(params, "brand") ?? "");
  const claimValues = [params.claims].flat().flatMap((v) => (v ? v.split(",") : []));
  const claims = [...new Set(claimValues)].filter((v): v is Claim => (CLAIM_KEYS as string[]).includes(v));
  const sort = CATALOGUE_SORTS.find((s) => s === single(params, "sort")) ?? "featured";

  return {
    q: q.success ? q.data : "",
    category: enumParam(params, "category", CATEGORIES),
    brand: brand.success ? brand.data : null,
    skinType: enumParam(params, "skin", PRODUCT_SKIN_TYPES),
    concern: enumParam(params, "concern", CONCERNS),
    maxPriceRupees: max.success ? max.data : null,
    claims,
    sort,
  };
}

/** Builds the URL query string for a set of filters (inverse of parseCatalogueSearchParams). */
export function catalogueFiltersToQuery(filters: Partial<CatalogueFilters>): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("category", toSlug(filters.category));
  if (filters.brand) params.set("brand", filters.brand);
  if (filters.skinType) params.set("skin", toSlug(filters.skinType));
  if (filters.concern) params.set("concern", toSlug(filters.concern));
  if (filters.maxPriceRupees) params.set("max", String(filters.maxPriceRupees));
  if (filters.claims && filters.claims.length > 0) params.set("claims", filters.claims.join(","));
  if (filters.sort && filters.sort !== "featured") params.set("sort", filters.sort);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function countActiveFilters(filters: CatalogueFilters): number {
  return (
    (filters.category ? 1 : 0) +
    (filters.brand ? 1 : 0) +
    (filters.skinType ? 1 : 0) +
    (filters.concern ? 1 : 0) +
    (filters.maxPriceRupees ? 1 : 0) +
    filters.claims.length
  );
}
