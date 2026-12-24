import { describe, expect, it } from "vitest";
import {
  catalogueFiltersToQuery,
  countActiveFilters,
  DEFAULT_CATALOGUE_FILTERS,
  parseCatalogueSearchParams,
} from "@/lib/validation/catalogue";

describe("parseCatalogueSearchParams", () => {
  it("returns defaults for an empty URL", () => {
    expect(parseCatalogueSearchParams({})).toEqual(DEFAULT_CATALOGUE_FILTERS);
  });

  it("parses kebab-case slugs into filters", () => {
    expect(
      parseCatalogueSearchParams({
        q: "  niacinamide ",
        category: "sunscreen",
        brand: " The-Derma-Co ",
        skin: "oily",
        concern: "dark-spots",
        max: "500",
        claims: "fragrance-free,no-white-cast",
        sort: "price-asc",
      }),
    ).toEqual({
      q: "niacinamide",
      category: "SUNSCREEN",
      brand: "the-derma-co",
      skinType: "OILY",
      concern: "DARK_SPOTS",
      maxPriceRupees: 500,
      claims: ["fragrance-free", "no-white-cast"],
      sort: "price-asc",
    });
  });

  it("ignores invalid values instead of failing", () => {
    expect(
      parseCatalogueSearchParams({
        category: "shampoo",
        brand: "../derma co",
        skin: "unsure", // valid for profiles, but not a product filter
        concern: "wrinkles",
        max: "cheap",
        claims: "miracle,fragrance-free",
        sort: "random",
      }),
    ).toEqual({ ...DEFAULT_CATALOGUE_FILTERS, claims: ["fragrance-free"] });
  });

  it("rejects out-of-range prices and overly long searches", () => {
    expect(parseCatalogueSearchParams({ max: "10" }).maxPriceRupees).toBeNull();
    expect(parseCatalogueSearchParams({ max: "12.5" }).maxPriceRupees).toBeNull();
    expect(parseCatalogueSearchParams({ q: "x".repeat(81) }).q).toBe("");
  });

  it("de-duplicates claims and accepts repeated params", () => {
    expect(parseCatalogueSearchParams({ claims: ["oil-free", "oil-free,soap-free"] }).claims).toEqual([
      "oil-free",
      "soap-free",
    ]);
  });

  it("uses the first value when a param is repeated", () => {
    expect(parseCatalogueSearchParams({ category: ["cleanser", "sunscreen"] }).category).toBe("CLEANSER");
  });
});

describe("catalogueFiltersToQuery", () => {
  it("is the inverse of parsing", () => {
    const filters = {
      q: "vitamin c",
      category: "TREATMENT",
      brand: "cerave",
      skinType: "COMBINATION",
      concern: "LARGE_PORES",
      maxPriceRupees: 750,
      claims: ["fragrance-free"],
      sort: "unit-price",
    } as const;
    const query = catalogueFiltersToQuery({ ...filters, claims: [...filters.claims] });
    const params = Object.fromEntries(new URLSearchParams(query));
    expect(parseCatalogueSearchParams(params)).toEqual(filters);
  });

  it("omits defaults", () => {
    expect(catalogueFiltersToQuery(DEFAULT_CATALOGUE_FILTERS)).toBe("");
  });
});

describe("countActiveFilters", () => {
  it("counts filters but not search or sort", () => {
    expect(countActiveFilters(DEFAULT_CATALOGUE_FILTERS)).toBe(0);
    expect(
      countActiveFilters({
        ...DEFAULT_CATALOGUE_FILTERS,
        q: "gel",
        sort: "price-desc",
        category: "CLEANSER",
        brand: "simple",
        claims: ["oil-free", "soap-free"],
      }),
    ).toBe(4);
  });
});
