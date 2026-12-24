import { describe, expect, it } from "vitest";
import { addCatalogueItemSchema, customProductSchema, todayInIndia, usageFieldsSchema } from "@/lib/validation/inventory";

const usage = { percentRemaining: null, purchaseDate: null, estimatedUsageDays: null };

describe("usage fields", () => {
  it("accepts empty usage (nothing known yet)", () => {
    expect(usageFieldsSchema.safeParse(usage).success).toBe(true);
  });

  it("checks the amount left, the purchase date and the pack life", () => {
    expect(usageFieldsSchema.safeParse({ ...usage, percentRemaining: 101 }).success).toBe(false);
    expect(usageFieldsSchema.safeParse({ ...usage, percentRemaining: 12.5 }).success).toBe(false);
    expect(usageFieldsSchema.safeParse({ ...usage, purchaseDate: "1999-12-31" }).success).toBe(false);
    expect(usageFieldsSchema.safeParse({ ...usage, purchaseDate: "2999-01-01" }).success).toBe(false);
    expect(usageFieldsSchema.safeParse({ ...usage, purchaseDate: "2026-02-30" }).success).toBe(false);
    expect(usageFieldsSchema.safeParse({ ...usage, purchaseDate: todayInIndia() }).success).toBe(true);
    expect(usageFieldsSchema.safeParse({ ...usage, estimatedUsageDays: 0 }).success).toBe(false);
    expect(usageFieldsSchema.safeParse({ ...usage, estimatedUsageDays: 731 }).success).toBe(false);
  });

  it("uses India's date for 'today'", () => {
    // 20:00 UTC on 31 Dec is already 1 Jan in India.
    expect(todayInIndia(new Date("2026-12-31T20:00:00Z"))).toBe("2027-01-01");
  });
});

describe("adding products", () => {
  it("needs a product id for catalogue items", () => {
    expect(addCatalogueItemSchema.safeParse({}).success).toBe(false);
    expect(addCatalogueItemSchema.safeParse({ productId: "abc" }).success).toBe(true);
  });

  it("validates custom products and trims text", () => {
    const valid = { name: "  Aloe gel ", brandName: "Local", category: "MOISTURISER", sizeValue: 150, sizeUnit: "G", pricePaidRupees: 180 };
    const parsed = customProductSchema.parse(valid);
    expect(parsed.name).toBe("Aloe gel");
    expect(customProductSchema.safeParse({ ...valid, category: "TONER" }).success).toBe(false);
    expect(customProductSchema.safeParse({ ...valid, pricePaidRupees: 199.5 }).success).toBe(false);
    expect(customProductSchema.safeParse({ ...valid, pricePaidRupees: null }).success).toBe(true);
    expect(customProductSchema.safeParse({ ...valid, name: "x" }).success).toBe(false);
    expect(customProductSchema.safeParse({ ...valid, sizeValue: 0 }).success).toBe(false);
  });
});
