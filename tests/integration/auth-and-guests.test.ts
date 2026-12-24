import { afterAll, describe, expect, it } from "vitest";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { queryEngineCatalogue } from "@/server/engine-data";
import { mergeGuestData } from "@/server/guest-merge";
import { generateAndSavePlan, getLatestPlan } from "@/server/plan";
import { getProfileAndBudget, saveOnboarding } from "@/server/profile";
import { createUser, sampleOnboarding, someProducts, uniqueEmail } from "../support/factories";

afterAll(() => db.$disconnect());

const ORIGIN = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

/** Calls a Better Auth endpoint through its real request handler, like the browser does. */
async function callAuth(path: string, options: { body?: unknown; cookie?: string; method?: "GET" | "POST" } = {}) {
  const method = options.method ?? "POST";
  const response = await auth.handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method,
      headers: {
        origin: ORIGIN,
        ...(method === "POST" ? { "content-type": "application/json" } : {}),
        ...(options.cookie ? { cookie: options.cookie } : {}),
      },
      body: method === "POST" ? JSON.stringify(options.body ?? {}) : undefined,
    }),
  );
  const cookie = response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0]!)
    .filter((c) => !c.endsWith("="))
    .join("; ");
  const json = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  return { status: response.status, json, cookie };
}

async function startGuest() {
  const guest = await callAuth("/sign-in/anonymous");
  expect(guest.status).toBe(200);
  const guestId = (guest.json!.user as { id: string }).id;
  return { guestId, cookie: guest.cookie };
}

describe("guest sessions", () => {
  it("creates an anonymous user with a session cookie", async () => {
    const { guestId, cookie } = await startGuest();
    expect(cookie).toMatch(/session_token=/);
    const user = await db.user.findUniqueOrThrow({ where: { id: guestId } });
    expect(user.isAnonymous).toBe(true);
    expect(user.email).toMatch(/@guest\.skinbudget\.invalid$/);

    const session = await callAuth("/get-session", { method: "GET", cookie });
    expect((session.json!.user as { id: string }).id).toBe(guestId);
  });

  it("lets a guest delete their own data", async () => {
    const { guestId, cookie } = await startGuest();
    await saveOnboarding(db, guestId, sampleOnboarding);
    const result = await callAuth("/delete-anonymous-user", { cookie });
    expect(result.status).toBe(200);
    expect(await db.user.findUnique({ where: { id: guestId } })).toBeNull();
    expect(await db.skinProfile.findUnique({ where: { userId: guestId } })).toBeNull();
  });
});

describe("signing up keeps what a guest saved", () => {
  it("moves the guest's profile, budget and products into the new account", async () => {
    const { guestId, cookie } = await startGuest();
    await saveOnboarding(db, guestId, sampleOnboarding);
    const [product] = await someProducts(db, 1);
    await db.userProduct.create({ data: { userId: guestId, productId: product!.id, percentRemaining: 60 } });

    const email = uniqueEmail("signup");
    const signUp = await callAuth("/sign-up/email", { cookie, body: { email, password: "correct horse battery", name: "Asha" } });
    expect(signUp.status).toBe(200);
    const accountId = (signUp.json!.user as { id: string }).id;

    expect(accountId).not.toBe(guestId);
    expect(await db.user.findUnique({ where: { id: guestId } })).toBeNull();

    const { profile, budget } = await getProfileAndBudget(db, accountId);
    expect(profile?.skinType).toBe("COMBINATION");
    expect(profile?.concerns).toEqual(["PIGMENTATION", "OILINESS"]);
    expect(budget).toMatchObject({ monthlyBudgetPaise: 125_000, mode: "FLEXIBLE", flexPercent: 10 });
    expect(await db.userProduct.count({ where: { userId: accountId } })).toBe(1);

    const account = await db.user.findUniqueOrThrow({ where: { id: accountId } });
    expect(account.isAnonymous).toBe(false);
    expect(account.email).toBe(email);
  });

  it("merges a guest's newer answers into an existing account on sign-in", async () => {
    const email = uniqueEmail("signin");
    const password = "another long password";
    const created = await callAuth("/sign-up/email", { body: { email, password, name: "Ravi" } });
    const accountId = (created.json!.user as { id: string }).id;
    await saveOnboarding(db, accountId, { ...sampleOnboarding, skinType: "DRY" });
    const [owned, shared] = await someProducts(db, 2);
    await db.userProduct.create({ data: { userId: accountId, productId: owned!.id } });

    // Later, on another device, as a guest:
    const { guestId, cookie } = await startGuest();
    await saveOnboarding(db, guestId, { ...sampleOnboarding, skinType: "OILY" });
    await db.userProduct.createMany({
      data: [
        { userId: guestId, productId: owned!.id }, // already owned by the account: kept once
        { userId: guestId, productId: shared!.id },
      ],
    });

    const signIn = await callAuth("/sign-in/email", { cookie, body: { email, password } });
    expect(signIn.status).toBe(200);
    expect((signIn.json!.user as { id: string }).id).toBe(accountId);

    const { profile } = await getProfileAndBudget(db, accountId);
    expect(profile?.skinType).toBe("OILY"); // the guest's answers were more recent
    const inventory = await db.userProduct.findMany({ where: { userId: accountId } });
    expect(inventory.map((i) => i.productId).sort()).toEqual([owned!.id, shared!.id].sort());
    expect(await db.user.findUnique({ where: { id: guestId } })).toBeNull();
  });

  it("keeps the plan a guest generated when they sign up (no regeneration, same recommendations)", async () => {
    const { guestId, cookie } = await startGuest();
    await saveOnboarding(db, guestId, sampleOnboarding);
    const [product] = await someProducts(db, 1);
    await db.userProduct.create({ data: { userId: guestId, productId: product!.id, percentRemaining: 70 } });
    const guestPlan = await generateAndSavePlan(db, guestId, { catalogue: await queryEngineCatalogue(db) });
    if (guestPlan.status === "no-profile") throw new Error("expected a plan");

    const signUp = await callAuth("/sign-up/email", { cookie, body: { email: uniqueEmail("plan"), password: "correct horse battery", name: "Isha" } });
    expect(signUp.status).toBe(200);
    const accountId = (signUp.json!.user as { id: string }).id;

    const latest = await getLatestPlan(db, accountId);
    expect(latest?.id).toBe(guestPlan.plan.id);
    expect(latest?.result.purchases.map((p) => p.candidate.product.id)).toEqual(guestPlan.plan.result.purchases.map((p) => p.candidate.product.id));
    expect(latest?.result.owned.map((o) => o.product.id)).toEqual(guestPlan.plan.result.owned.map((o) => o.product.id));
    expect(await db.routine.count({ where: { userId: accountId } })).toBe(1);
  });

  it("rebuilds the plan on sign-in when the account keeps its own newer profile", async () => {
    const email = uniqueEmail("rebuild");
    const password = "yet another long password";
    const { guestId, cookie } = await startGuest();
    await saveOnboarding(db, guestId, { ...sampleOnboarding, skinType: "OILY" });
    const guestPlan = await generateAndSavePlan(db, guestId, { catalogue: await queryEngineCatalogue(db) });
    if (guestPlan.status === "no-profile") throw new Error("expected a plan");

    // The account's answers are newer than the guest's.
    const created = await callAuth("/sign-up/email", { body: { email, password, name: "Kiran" } });
    const accountId = (created.json!.user as { id: string }).id;
    await saveOnboarding(db, accountId, { ...sampleOnboarding, skinType: "DRY" });

    const signIn = await callAuth("/sign-in/email", { cookie, body: { email, password } });
    expect(signIn.status).toBe(200);
    expect((await getProfileAndBudget(db, accountId)).profile?.skinType).toBe("DRY");
    const latest = await getLatestPlan(db, accountId);
    expect(latest?.id).not.toBe(guestPlan.plan.id);
    expect(await db.routine.count({ where: { userId: accountId } })).toBe(2);
    expect(latest?.result.purchases.length).toBeGreaterThan(0);
    // The newest plan reflects the kept profile, not the guest's.
    const summaries = latest!.result.purchases.map((p) => p.explanation.summary).join(" ");
    expect(summaries).not.toMatch(/oily skin/i);
  });

  it("rejects a wrong password without touching guest data", async () => {
    const email = uniqueEmail("wrongpw");
    await callAuth("/sign-up/email", { body: { email, password: "the right password", name: "Meera" } });
    const { guestId, cookie } = await startGuest();
    await saveOnboarding(db, guestId, sampleOnboarding);

    const attempt = await callAuth("/sign-in/email", { cookie, body: { email, password: "the wrong password" } });
    expect(attempt.status).toBe(401);
    expect(await db.skinProfile.findUnique({ where: { userId: guestId } })).not.toBeNull();
  });
});

describe("mergeGuestData rules", () => {
  it("keeps the account's profile when it is newer than the guest's", async () => {
    const guest = await createUser(db, { guest: true });
    const account = await createUser(db);
    await saveOnboarding(db, guest.id, { ...sampleOnboarding, skinType: "DRY" });
    await saveOnboarding(db, account.id, { ...sampleOnboarding, skinType: "NORMAL" });

    const summary = await mergeGuestData(db, guest.id, account.id);
    expect(summary.profileMoved).toBe(false);
    expect((await getProfileAndBudget(db, account.id)).profile?.skinType).toBe("NORMAL");
  });

  it("moves routines across and does nothing when merging a user into itself", async () => {
    const guest = await createUser(db, { guest: true });
    const account = await createUser(db);
    await db.routine.create({
      data: {
        userId: guest.id,
        budgetPaise: 100_000,
        budgetMode: "STRICT",
        totalPurchaseCostPaise: 0,
        estimatedMonthlyCostPaise: 0,
        engineMeta: { version: "test" },
      },
    });
    expect((await mergeGuestData(db, guest.id, account.id)).routinesMoved).toBe(1);
    expect(await db.routine.count({ where: { userId: account.id } })).toBe(1);
    expect(await mergeGuestData(db, account.id, account.id)).toMatchObject({ profileMoved: false, routinesMoved: 0 });
  });
});

describe("account deletion", () => {
  it("requires the correct password, then removes the account and its data", async () => {
    const email = uniqueEmail("delete");
    const password = "delete me please";
    const created = await callAuth("/sign-up/email", { body: { email, password, name: "Kiran" } });
    const accountId = (created.json!.user as { id: string }).id;
    await saveOnboarding(db, accountId, sampleOnboarding);

    const wrong = await callAuth("/delete-user", { cookie: created.cookie, body: { password: "not it" } });
    expect(wrong.status).toBe(400);
    expect(await db.user.findUnique({ where: { id: accountId } })).not.toBeNull();

    const deleted = await callAuth("/delete-user", { cookie: created.cookie, body: { password } });
    expect(deleted.status).toBe(200);
    expect(await db.user.findUnique({ where: { id: accountId } })).toBeNull();
    expect(await db.skinProfile.findUnique({ where: { userId: accountId } })).toBeNull();
    expect(await db.account.count({ where: { userId: accountId } })).toBe(0);
    expect(await db.session.count({ where: { userId: accountId } })).toBe(0);
  });
});
