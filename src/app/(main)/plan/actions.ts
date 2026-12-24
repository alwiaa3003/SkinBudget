"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import type { PlanRequest } from "@/lib/engine/types";
import { budgetSchema, fieldErrors } from "@/lib/validation/onboarding";
import { CATEGORIES } from "@/lib/vocabulary";
import { type ActionResult, checkRateLimit, failure, regeneratePlan } from "@/server/actions-support";
import { getViewer } from "@/server/session";

const NO_PROFILE = "Set up your profile first, then we can build your plan.";
const category = z.enum(CATEGORIES);
const productId = z.string().min(1).max(64);

async function run(name: string, adjust?: (current: PlanRequest) => PlanRequest): Promise<ActionResult<{ changed: boolean }>> {
  try {
    const viewer = await getViewer();
    if (!viewer) return { ok: false, message: NO_PROFILE };
    const limited = await checkRateLimit("plan", viewer.id);
    if (limited) return limited;
    const outcome = await regeneratePlan(viewer.id, { adjust });
    if (outcome.status === "no-profile") return { ok: false, message: NO_PROFILE };
    refresh();
    return { ok: true, data: { changed: outcome.status === "saved" } };
  } catch (error) {
    return failure(name, error);
  }
}

/** Builds (or rebuilds) the plan from the current profile, budget and products. */
export async function regeneratePlanAction(): Promise<ActionResult<{ changed: boolean }>> {
  return run("regeneratePlanAction");
}

/** Swaps in a different product for one step and recalculates the rest. */
export async function swapProductAction(input: unknown): Promise<ActionResult<{ changed: boolean }>> {
  const parsed = z.object({ category, productId }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That swap isn't valid." };
  const { category: c, productId: id } = parsed.data;
  return run("swapProductAction", (req) => ({ ...req, pins: { ...req.pins, [c]: id } }));
}

/** Goes back to our own pick for one step, or for every step. */
export async function clearSwapAction(input: unknown): Promise<ActionResult<{ changed: boolean }>> {
  const parsed = z.object({ category: category.nullable() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That request isn't valid." };
  const c = parsed.data.category;
  return run("clearSwapAction", (req) => {
    if (!c) return { ...req, pins: {} };
    const pins = { ...req.pins };
    delete pins[c];
    return { ...req, pins };
  });
}

/** Marks a step as "not now" (nothing is bought for it), or brings it back. */
export async function setStepSkippedAction(input: unknown): Promise<ActionResult<{ changed: boolean }>> {
  const parsed = z.object({ category, skipped: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That request isn't valid." };
  const { category: c, skipped } = parsed.data;
  return run("setStepSkippedAction", (req) => ({
    ...req,
    skipped: skipped ? [...new Set([...req.skipped, c])] : req.skipped.filter((s) => s !== c),
  }));
}

/** Saves a new budget and rebuilds the plan around it. */
export async function updateBudgetAction(input: unknown): Promise<ActionResult<{ changed: boolean }>> {
  const parsed = budgetSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const [key, message] of Object.entries(fieldErrors(parsed.error))) errors[`budget.${key}`] = message;
    return { ok: false, message: "Check the budget and try again.", errors };
  }
  try {
    const viewer = await getViewer();
    if (!viewer) return { ok: false, message: NO_PROFILE };
    const limited = await checkRateLimit("profile", viewer.id);
    if (limited) return limited;
    const budget = {
      monthlyBudgetPaise: parsed.data.monthlyBudgetRupees * 100,
      mode: parsed.data.mode,
      flexPercent: parsed.data.mode === "STRICT" ? 0 : parsed.data.flexPercent,
    };
    const updated = await db.budget.updateMany({ where: { userId: viewer.id }, data: budget });
    if (updated.count === 0) return { ok: false, message: NO_PROFILE };
    const outcome = await regeneratePlan(viewer.id);
    refresh();
    return { ok: true, data: { changed: outcome.status === "saved" } };
  } catch (error) {
    return failure("updateBudgetAction", error);
  }
}
