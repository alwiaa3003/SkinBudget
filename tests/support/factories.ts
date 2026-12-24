import { randomUUID } from "node:crypto";
import type { Db } from "../../src/lib/db";
import type { OnboardingInput } from "../../src/lib/validation/onboarding";

export function uniqueEmail(prefix = "user") {
  return `${prefix}-${randomUUID().slice(0, 8)}@example.test`;
}

export async function createUser(db: Db, options: { guest?: boolean; createdAt?: Date } = {}) {
  const id = randomUUID();
  return db.user.create({
    data: {
      id,
      name: options.guest ? "Guest" : "Test User",
      email: options.guest ? `guest-${id}@guest.skinbudget.invalid` : uniqueEmail(),
      isAnonymous: Boolean(options.guest),
      ...(options.createdAt ? { createdAt: options.createdAt } : {}),
    },
  });
}

export async function createSession(db: Db, userId: string, updatedAt: Date) {
  return db.session.create({
    data: {
      id: randomUUID(),
      token: randomUUID(),
      userId,
      expiresAt: new Date(updatedAt.getTime() + 30 * 24 * 60 * 60 * 1000),
      createdAt: updatedAt,
      updatedAt,
    },
  });
}

export const sampleOnboarding: OnboardingInput = {
  budget: { monthlyBudgetRupees: 1_250, mode: "FLEXIBLE", flexPercent: 10 },
  skinType: "COMBINATION",
  concerns: ["PIGMENTATION", "OILINESS"],
  sensitivities: ["fragrance"],
  excludedIngredients: ["drying-alcohol"],
  preferredIngredients: ["niacinamide"],
  productPreferences: ["lightweight-texture"],
};

/** A few real catalogue products to attach to users. */
export async function someProducts(db: Db, count = 3) {
  return db.product.findMany({ where: { createdById: null }, orderBy: { slug: "asc" }, take: count });
}
