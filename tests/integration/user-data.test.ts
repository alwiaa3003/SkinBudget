import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { exportUserData, getAccountOverview } from "@/server/account";
import { deleteInactiveGuests } from "@/server/maintenance";
import { getProfileAndBudget, saveOnboarding, toOnboardingInput } from "@/server/profile";
import { createSession, createUser, sampleOnboarding, someProducts } from "../support/factories";

afterAll(() => db.$disconnect());

const DAY = 24 * 60 * 60 * 1000;

describe("saving onboarding answers", () => {
  it("stores the profile and the budget in paise", async () => {
    const user = await createUser(db);
    await saveOnboarding(db, user.id, sampleOnboarding);
    const { profile, budget } = await getProfileAndBudget(db, user.id);
    expect(profile).toMatchObject({
      skinType: "COMBINATION",
      concerns: ["PIGMENTATION", "OILINESS"],
      sensitivities: ["fragrance"],
      excludedIngredients: ["drying-alcohol"],
      preferredIngredients: ["niacinamide"],
      productPreferences: ["lightweight-texture"],
    });
    expect(budget).toMatchObject({ monthlyBudgetPaise: 125_000, mode: "FLEXIBLE", flexPercent: 10 });
    expect(toOnboardingInput(profile!, budget!)).toEqual(sampleOnboarding);
  });

  it("updates in place when saved again", async () => {
    const user = await createUser(db);
    await saveOnboarding(db, user.id, sampleOnboarding);
    await saveOnboarding(db, user.id, {
      ...sampleOnboarding,
      skinType: "SENSITIVE",
      concerns: [],
      budget: { monthlyBudgetRupees: 600, mode: "STRICT", flexPercent: 0 },
    });
    const { profile, budget } = await getProfileAndBudget(db, user.id);
    expect(profile?.skinType).toBe("SENSITIVE");
    expect(profile?.concerns).toEqual([]);
    expect(budget).toMatchObject({ monthlyBudgetPaise: 60_000, mode: "STRICT", flexPercent: 0 });
    expect(await db.skinProfile.count({ where: { userId: user.id } })).toBe(1);
  });

  it("returns nothing for someone who hasn't saved", async () => {
    const user = await createUser(db);
    expect(await getProfileAndBudget(db, user.id)).toEqual({ profile: null, budget: null });
  });
});

async function userWithEverything() {
  const user = await createUser(db);
  await saveOnboarding(db, user.id, sampleOnboarding);
  const [a, b] = await someProducts(db, 2);
  await db.userProduct.create({ data: { userId: user.id, productId: a!.id, percentRemaining: 40 } });
  await db.account.create({
    data: {
      id: `acc-${user.id}`,
      accountId: user.id,
      providerId: "credential",
      userId: user.id,
      password: "scrypt$super-secret-hash-value",
    },
  });
  await createSession(db, user.id, new Date());
  const brand = await db.brand.findFirstOrThrow();
  const submitted = await db.product.create({
    data: {
      slug: `submitted-${user.id}`,
      name: "My Pharmacy Cream",
      brandId: brand.id,
      category: "MOISTURISER",
      sizeValue: 75,
      sizeUnit: "G",
      ingredientListStatus: "UNAVAILABLE",
      verificationStatus: "USER_SUBMITTED",
      createdById: user.id,
      prices: { create: { pricePaise: 25_000, source: "USER_ENTERED" } },
    },
  });
  await db.routine.create({
    data: {
      userId: user.id,
      budgetPaise: 125_000,
      budgetMode: "FLEXIBLE",
      totalPurchaseCostPaise: 49_900,
      estimatedMonthlyCostPaise: 30_000,
      engineMeta: { version: "test" },
      items: {
        create: [
          { productId: b!.id, category: b!.category, status: "BUY_NOW", priority: 1, pricePaise: 49_900, explanation: "test" },
          { productId: submitted.id, category: "MOISTURISER", status: "OWNED", priority: 2, explanation: "test" },
        ],
      },
      recommendations: {
        create: [{ productId: submitted.id, category: "MOISTURISER", score: 0.5, scoreBreakdown: {}, rank: 1, explanation: "test" }],
      },
    },
  });
  return { user, submitted };
}

describe("account overview and data export", () => {
  it("summarises what is stored", async () => {
    const { user } = await userWithEverything();
    const overview = await getAccountOverview(db, user.id);
    expect(overview).toMatchObject({
      providers: ["credential"],
      hasPassword: true,
      counts: { profile: true, budget: true, inventory: 1, submittedProducts: 1, routines: 1 },
    });
  });

  it("exports the person's data without secrets", async () => {
    const { user } = await userWithEverything();
    const data = await exportUserData(db, user.id, new Date("2026-12-24T10:00:00Z"));
    expect(data).not.toBeNull();
    expect(data!.exportedAt).toBe("2026-12-24T10:00:00.000Z");
    expect(data!.account.email).toBe(user.email);
    expect(data!.skinProfile?.skinType).toBe("COMBINATION");
    expect(data!.inventory).toHaveLength(1);
    expect(data!.submittedProducts[0]?.name).toBe("My Pharmacy Cream");
    expect(data!.routines[0]?.items).toHaveLength(2);

    const json = JSON.stringify(data);
    expect(json).not.toContain("super-secret-hash-value");
    for (const secretField of ["password", "token", "accessToken", "refreshToken", "idToken", "ipAddress", "userAgent"]) {
      expect(json).not.toContain(`"${secretField}"`);
    }
  });

  it("hides a guest's placeholder email in the export", async () => {
    const guest = await createUser(db, { guest: true });
    const data = await exportUserData(db, guest.id);
    expect(data!.account).toMatchObject({ isGuest: true, email: null, name: null });
  });

  it("returns null for an unknown user", async () => {
    expect(await exportUserData(db, "no-such-user")).toBeNull();
    expect(await getAccountOverview(db, "no-such-user")).toBeNull();
  });
});

describe("deleting a user", () => {
  it("removes everything linked to them and leaves the catalogue intact", async () => {
    const { user, submitted } = await userWithEverything();
    const catalogueBefore = await db.product.count({ where: { createdById: null } });

    await db.user.delete({ where: { id: user.id } });

    expect(await db.skinProfile.count({ where: { userId: user.id } })).toBe(0);
    expect(await db.budget.count({ where: { userId: user.id } })).toBe(0);
    expect(await db.userProduct.count({ where: { userId: user.id } })).toBe(0);
    expect(await db.routine.count({ where: { userId: user.id } })).toBe(0);
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
    expect(await db.account.count({ where: { userId: user.id } })).toBe(0);
    expect(await db.product.findUnique({ where: { id: submitted.id } })).toBeNull();
    expect(await db.productPrice.count({ where: { productId: submitted.id } })).toBe(0);
    expect(await db.product.count({ where: { createdById: null } })).toBe(catalogueBefore);
  });
});

describe("deleteInactiveGuests", () => {
  it("removes only guests who have been inactive past the retention period", async () => {
    const now = new Date("2027-03-01T00:00:00Z");
    const longAgo = new Date(now.getTime() - 45 * DAY);
    const recently = new Date(now.getTime() - 3 * DAY);

    const staleGuest = await createUser(db, { guest: true, createdAt: longAgo });
    await createSession(db, staleGuest.id, longAgo);
    await saveOnboarding(db, staleGuest.id, sampleOnboarding);

    const activeGuest = await createUser(db, { guest: true, createdAt: longAgo });
    await createSession(db, activeGuest.id, recently);

    const newGuest = await createUser(db, { guest: true, createdAt: recently });
    const oldAccount = await createUser(db, { createdAt: longAgo });

    const removed = await deleteInactiveGuests(db, now, 30);
    expect(removed).toBeGreaterThanOrEqual(1);

    expect(await db.user.findUnique({ where: { id: staleGuest.id } })).toBeNull();
    expect(await db.skinProfile.count({ where: { userId: staleGuest.id } })).toBe(0);
    expect(await db.user.findUnique({ where: { id: activeGuest.id } })).not.toBeNull();
    expect(await db.user.findUnique({ where: { id: newGuest.id } })).not.toBeNull();
    expect(await db.user.findUnique({ where: { id: oldAccount.id } })).not.toBeNull();
  });
});
