import { z } from "zod";
import { CATEGORIES } from "@/lib/vocabulary";

/** "YYYY-MM-DD", not in the future (India time) and not absurdly old. */
const purchaseDate = z.iso
  .date({ error: "Enter a valid date" })
  .refine((value) => value >= "2000-01-01", { message: "That date looks too far back" })
  .refine((value) => value <= todayInIndia(), { message: "The purchase date can't be in the future" });

export function todayInIndia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export const usageFieldsSchema = z.object({
  percentRemaining: z
    .number({ error: "Choose how much is left" })
    .int()
    .min(0, "Use a value from 0 to 100")
    .max(100, "Use a value from 0 to 100")
    .nullable(),
  purchaseDate: purchaseDate.nullable(),
  estimatedUsageDays: z
    .number({ error: "Enter a number of days" })
    .int("Use whole days")
    .min(1, "Use at least 1 day")
    .max(730, "Use 730 days (two years) or fewer")
    .nullable(),
});

export type UsageFields = z.infer<typeof usageFieldsSchema>;

export const addCatalogueItemSchema = usageFieldsSchema.partial().extend({
  productId: z.string().min(1).max(64),
});

export const customProductSchema = usageFieldsSchema.partial().extend({
  name: z.string().trim().min(2, "Enter the product name").max(120, "Keep the name under 120 characters"),
  brandName: z.string().trim().min(1, "Enter the brand").max(80, "Keep the brand under 80 characters"),
  category: z.enum(CATEGORIES, { error: "Choose a category" }),
  sizeValue: z
    .number({ error: "Enter the pack size" })
    .int("Use a whole number")
    .min(1, "Enter the pack size")
    .max(2_000, "That pack size looks too large"),
  sizeUnit: z.enum(["ML", "G"]),
  pricePaidRupees: z
    .number({ error: "Enter a price in rupees" })
    .int("Use whole rupees")
    .min(1, "Enter a price in rupees")
    .max(50_000, "That price looks too high")
    .nullable(),
});

export type CustomProductInput = z.infer<typeof customProductSchema>;

export const inventoryIdSchema = z.string().min(1).max(64);
