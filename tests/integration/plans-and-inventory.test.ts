import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { EngineProduct } from "@/lib/engine/types";
import { exportUserData } from "@/server/account";
import { handleCleanupRequest } from "@/server/cron";
import { queryEngineCatalogue } from "@/server/engine-data";
import {
  addCatalogueProduct,
  addCustomProduct,
  listInventory,
  removeInventoryItem,
  updateInventoryItem,
  USER_ADDED_BRAND,
} from "@/server/inventory";
import { generateAndSavePlan, getLatestPlan, refreshPlanAfterMerge } from "@/server/plan";
import { saveOnboarding } from "@/server/profile";
import { deleteExpiredRateLimits } from "@/server/maintenance";
import { consumeRateLimit } from "@/server/rate-limit";
import { createUser, sampleOnboarding } from "../support/factories";

afterAll(() => db.$disconnect());

let catalogue: EngineProduct[];
beforeAll(async () => {
  catalogue = await queryEngineCatalogue(db);
});

const NOW = new Date("2026-12-24T06:00:00Z");
const strict1000 = { ...sampleOnboarding, budget: { monthlyBudgetRupees: 1_000, mode: "STRICT" as const, flexPercent: 0 } };

async function userWithProfile(answers = strict1000) {
  const user = await createUser(db);
  await saveOnboarding(db, user.id, answers);
  return user;
}

function cheapest(category: EngineProduct["category"]) {
  return catalogue.filter((p) => p.category === category && p.price).sort((a, b) => a.price!.pricePaise - b.price!.pricePaise)[0]!;
}

describe("the engine catalogue", () => {
  it("contains only public products with their current price", async () => {
    expect(catalogue.length).toBeGreaterThan(40);
    for (const product of catalogue) {
      expect(product.verificationStatus).not.toBe("USER_SUBMITTED");
    }
    const user = await createUser(db);
    await addCustomProduct(db, user.id, { name: "My own cleanser", brandName: "Local shop", category: "CLEANSER", sizeValue: 100, sizeUnit: "ML", pricePaidRupees: null });
    const again = await queryEngineCatalogue(db);
    expect(again.find((p) => p.name === "My own cleanser")).toBeUndefined();
  });
});

describe("generating and saving plans", () => {
  it("needs a profile first", async () => {
    const user = await createUser(db);
    expect(await generateAndSavePlan(db, user.id, { catalogue, now: NOW })).toEqual({ status: "no-profile" });
  });

  it("saves the plan with its items and ranked recommendations", async () => {
    const user = await userWithProfile();
    const outcome = await generateAndSavePlan(db, user.id, { catalogue, now: NOW });
    expect(outcome.status).toBe("saved");
    if (outcome.status === "no-profile") return;

    const routine = await db.routine.findUniqueOrThrow({
      where: { id: outcome.plan.id },
      include: { items: true, recommendations: true },
    });
    expect(routine.budgetPaise).toBe(100_000);
    expect(routine.totalPurchaseCostPaise).toBe(outcome.plan.result.budget.upfrontPaise);
    expect(routine.totalPurchaseCostPaise).toBeLessThanOrEqual(100_000);
    expect(routine.items).toHaveLength(outcome.plan.result.purchases.length);
    const recommended = routine.recommendations.map((r) => r.productId);
    expect(new Set(recommended).size).toBe(recommended.length);

    const latest = await getLatestPlan(db, user.id);
    expect(latest?.id).toBe(outcome.plan.id);
    expect(latest?.result.purchases.map((p) => p.candidate.product.id)).toEqual(outcome.plan.result.purchases.map((p) => p.candidate.product.id));
  });

  it("doesn't save a duplicate when nothing changed, but does after a budget change", async () => {
    const user = await userWithProfile();
    const first = await generateAndSavePlan(db, user.id, { catalogue, now: NOW });
    const second = await generateAndSavePlan(db, user.id, { catalogue, now: NOW });
    expect(second.status).toBe("unchanged");
    expect(await db.routine.count({ where: { userId: user.id } })).toBe(1);

    await db.budget.update({ where: { userId: user.id }, data: { monthlyBudgetPaise: 300_000 } });
    const third = await generateAndSavePlan(db, user.id, { catalogue, now: NOW });
    expect(third.status).toBe("saved");
    expect(await db.routine.count({ where: { userId: user.id } })).toBe(2);
    if (first.status === "no-profile" || third.status === "no-profile") return;
    expect(third.plan.result.budget.budgetPaise).toBe(300_000);
    // Old plans are history: never rewritten.
    const old = await db.routine.findUniqueOrThrow({ where: { id: first.plan.id } });
    expect(old.budgetPaise).toBe(100_000);
  });

  it("carries a swap forward to the next plan", async () => {
    const user = await userWithProfile({ ...strict1000, budget: { monthlyBudgetRupees: 3_000, mode: "STRICT", flexPercent: 0 } });
    const first = await generateAndSavePlan(db, user.id, { catalogue, now: NOW });
    if (first.status === "no-profile") throw new Error("expected a plan");
    const cleanser = first.plan.result.categories.find((c) => c.category === "CLEANSER")!;
    const alternative = cleanser.alternatives[0]!.candidate.product.id;

    await generateAndSavePlan(db, user.id, { catalogue, now: NOW, adjust: (r) => ({ ...r, pins: { ...r.pins, CLEANSER: alternative } }) });
    // A later regeneration (for example after a budget edit) keeps the swap.
    await db.budget.update({ where: { userId: user.id }, data: { monthlyBudgetPaise: 310_000 } });
    const later = await generateAndSavePlan(db, user.id, { catalogue, now: NOW });
    if (later.status === "no-profile") throw new Error("expected a plan");
    expect(later.plan.result.purchases.find((p) => p.category === "CLEANSER")?.candidate.product.id).toBe(alternative);
  });

  it("uses an owned product instead of buying one", async () => {
    const user = await userWithProfile();
    const owned = cheapest("CLEANSER");
    await addCatalogueProduct(db, user.id, { productId: owned.id, percentRemaining: 80 });
    const outcome = await generateAndSavePlan(db, user.id, { catalogue, now: NOW });
    if (outcome.status === "no-profile") throw new Error("expected a plan");
    expect(outcome.plan.result.purchases.some((p) => p.category === "CLEANSER")).toBe(false);
    expect(outcome.plan.result.owned.map((o) => o.product.id)).toContain(owned.id);
  });
});

describe("inventory", () => {
  it("adds catalogue products once and reports what is already owned", async () => {
    const user = await createUser(db);
    const product = cheapest("MOISTURISER");
    const first = await addCatalogueProduct(db, user.id, { productId: product.id });
    const again = await addCatalogueProduct(db, user.id, { productId: product.id });
    expect(first.status).toBe("added");
    expect(again).toEqual({ status: "already-owned", id: first.status === "added" ? first.id : "" });
    expect(await addCatalogueProduct(db, user.id, { productId: "does-not-exist" })).toEqual({ status: "not-found" });
  });

  it("won't add someone else's private product", async () => {
    const owner = await createUser(db);
    const other = await createUser(db);
    const { id } = await addCustomProduct(db, owner.id, { name: "Private serum", brandName: "Small brand", category: "TREATMENT", sizeValue: 30, sizeUnit: "ML", pricePaidRupees: null });
    const item = await db.userProduct.findUniqueOrThrow({ where: { id } });
    expect(await addCatalogueProduct(db, other.id, { productId: item.productId })).toEqual({ status: "not-found" });
  });

  it("lists usage state and lets only the owner edit or remove an item", async () => {
    const owner = await createUser(db);
    const stranger = await createUser(db);
    const product = cheapest("SUNSCREEN");
    const added = await addCatalogueProduct(db, owner.id, { productId: product.id, percentRemaining: 10 });
    if (added.status !== "added") throw new Error("expected added");

    const [entry] = await listInventory(db, owner.id, NOW);
    expect(entry?.assessment.state).toBe("running-low");

    expect(await updateInventoryItem(db, stranger.id, added.id, { percentRemaining: 100 })).toBe(false);
    expect(await removeInventoryItem(db, stranger.id, added.id)).toBe(false);
    expect((await db.userProduct.findUniqueOrThrow({ where: { id: added.id } })).percentRemaining).toBe(10);

    expect(await updateInventoryItem(db, owner.id, added.id, { percentRemaining: 0 })).toBe(true);
    expect((await listInventory(db, owner.id, NOW))[0]?.assessment.state).toBe("used-up");

    expect(await removeInventoryItem(db, owner.id, added.id)).toBe(true);
    expect(await db.userProduct.count({ where: { userId: owner.id } })).toBe(0);
    // Removing an owned catalogue product never touches the catalogue.
    expect(await db.product.findUnique({ where: { id: product.id } })).not.toBeNull();
  });

  it("stores a custom product privately with an unverified price, and deletes it with the item", async () => {
    const user = await createUser(db);
    const { id } = await addCustomProduct(db, user.id, {
      name: "Aloe gel",
      brandName: "Neighbourhood pharmacy",
      category: "MOISTURISER",
      sizeValue: 150,
      sizeUnit: "G",
      pricePaidRupees: 180,
      percentRemaining: 50,
    });
    const item = await db.userProduct.findUniqueOrThrow({ where: { id }, include: { product: { include: { prices: true, brand: true } } } });
    expect(item.product).toMatchObject({ verificationStatus: "USER_SUBMITTED", createdById: user.id, customBrandName: "Neighbourhood pharmacy", ingredientListStatus: "UNAVAILABLE" });
    expect(item.product.brand.slug).toBe(USER_ADDED_BRAND.slug);
    expect(item.product.prices).toHaveLength(1);
    expect(item.product.prices[0]).toMatchObject({ pricePaise: 18_000, source: "USER_ENTERED", verifiedAt: null });

    const [entry] = await listInventory(db, user.id, NOW);
    expect(entry?.brandName).toBe("Neighbourhood pharmacy");

    const exported = await exportUserData(db, user.id, NOW);
    expect(JSON.stringify(exported)).toContain("Aloe gel");

    expect(await removeInventoryItem(db, user.id, id)).toBe(true);
    expect(await db.product.findUnique({ where: { id: item.productId } })).toBeNull();
  });
});

describe("guest plans across sign-up", () => {
  it("keeps the guest's plan as the account's latest plan when nothing changed", async () => {
    const guest = await createUser(db, { guest: true });
    await saveOnboarding(db, guest.id, strict1000);
    const guestPlan = await generateAndSavePlan(db, guest.id, { catalogue, now: NOW });
    if (guestPlan.status === "no-profile") throw new Error("expected a plan");

    const account = await createUser(db);
    await db.$transaction([
      db.skinProfile.update({ where: { userId: guest.id }, data: { userId: account.id } }),
      db.budget.update({ where: { userId: guest.id }, data: { userId: account.id } }),
      db.routine.updateMany({ where: { userId: guest.id }, data: { userId: account.id } }),
    ]);
    const refreshed = await refreshPlanAfterMerge(db, account.id);
    expect(refreshed?.status).toBe("unchanged");
    expect((await getLatestPlan(db, account.id))?.id).toBe(guestPlan.plan.id);
  });
});

describe("app rate limits", () => {
  const rule = { window: 60, max: 3 };

  it("allows up to the limit in a window, then blocks with a retry time", async () => {
    const key = `test:${crypto.randomUUID()}`;
    const t0 = 1_000_000_000_000;
    for (let i = 0; i < 3; i++) expect((await consumeRateLimit(db, key, rule, t0 + i)).allowed).toBe(true);
    const blocked = await consumeRateLimit(db, key, rule, t0 + 10_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfter).toBe(50);
    // A different key has its own counter.
    expect((await consumeRateLimit(db, `${key}:other`, rule, t0 + 10_000)).allowed).toBe(true);
    // After the window, the counter starts again.
    expect((await consumeRateLimit(db, key, rule, t0 + 61_000)).allowed).toBe(true);
  });

  it("counts concurrent requests atomically", async () => {
    const key = `test:${crypto.randomUUID()}`;
    const t0 = 1_000_000_000_000;
    const results = await Promise.all(Array.from({ length: 8 }, () => consumeRateLimit(db, key, rule, t0)));
    expect(results.filter((r) => r.allowed)).toHaveLength(3);
  });

  it("cleans up counters older than a day, ours and Better Auth's, and keeps recent ones", async () => {
    const now = new Date("2026-12-24T06:00:00Z");
    const old = `test:${crypto.randomUUID()}`;
    const recent = `test:${crypto.randomUUID()}`;
    await consumeRateLimit(db, old, rule, now.getTime() - 25 * 60 * 60 * 1000);
    await consumeRateLimit(db, recent, rule, now.getTime() - 60 * 60 * 1000);
    await db.rateLimit.create({ data: { id: crypto.randomUUID(), key: `203.0.113.7|/sign-in/email-${old}`, count: 1, lastRequest: BigInt(now.getTime() - 48 * 60 * 60 * 1000) } });
    expect(await deleteExpiredRateLimits(db, now)).toBeGreaterThanOrEqual(2);
    expect(await db.rateLimit.count({ where: { key: `app:${old}` } })).toBe(0);
    expect(await db.rateLimit.count({ where: { key: { endsWith: old } } })).toBe(0);
    expect(await db.rateLimit.count({ where: { key: `app:${recent}` } })).toBe(1);
  });
});

describe("the scheduled clean-up endpoint", () => {
  const call = (secret: string | undefined, authorization?: string) =>
    handleCleanupRequest(new Request("http://localhost/api/cron/cleanup", { headers: authorization ? { authorization } : {} }), db, secret);

  it("is switched off without CRON_SECRET, refuses a wrong secret and runs with the right one", async () => {
    expect((await call(undefined, "Bearer anything")).status).toBe(404);
    expect((await call("", "Bearer ")).status).toBe(404);

    const secret = "a-long-test-secret-value";
    expect((await call(secret)).status).toBe(401);
    expect((await call(secret, "Bearer wrong")).status).toBe(401);
    expect((await call(secret, secret)).status).toBe(401);

    const ok = await call(secret, `Bearer ${secret}`);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(await ok.json()).toEqual({ guestsDeleted: expect.any(Number), rateLimitsDeleted: expect.any(Number) });
  });
});
