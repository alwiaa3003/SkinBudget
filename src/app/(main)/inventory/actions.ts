"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";
import {
  addCatalogueItemSchema,
  customProductSchema,
  inventoryIdSchema,
  usageFieldsSchema,
} from "@/lib/validation/inventory";
import { fieldErrors } from "@/lib/validation/onboarding";
import { type ActionResult, checkRateLimit, failure, regeneratePlan } from "@/server/actions-support";
import { addCatalogueProduct, addCustomProduct, removeInventoryItem, updateInventoryItem } from "@/server/inventory";
import { getOrCreateViewerId, getViewer } from "@/server/session";

/** After any inventory change, keep the saved plan in step (only if there's a profile). */
async function afterChange(userId: string) {
  await regeneratePlan(userId);
  refresh();
}

export async function addOwnedProductAction(input: unknown): Promise<ActionResult<{ status: "added" | "already-owned" }>> {
  const parsed = addCatalogueItemSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the details and try again.", errors: fieldErrors(parsed.error) };
  try {
    const userId = await getOrCreateViewerId();
    const limited = await checkRateLimit("inventory", userId);
    if (limited) return limited;
    const result = await addCatalogueProduct(db, userId, parsed.data);
    if (result.status === "not-found") return { ok: false, message: "We couldn't find that product." };
    if (result.status === "added") await afterChange(userId);
    return { ok: true, data: { status: result.status } };
  } catch (error) {
    return failure("addOwnedProductAction", error);
  }
}

export async function addCustomProductAction(input: unknown): Promise<ActionResult> {
  const parsed = customProductSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Some details need another look.", errors: fieldErrors(parsed.error) };
  try {
    const userId = await getOrCreateViewerId();
    const limited = (await checkRateLimit("customProduct", userId)) ?? (await checkRateLimit("inventory", userId));
    if (limited) return limited;
    await addCustomProduct(db, userId, parsed.data);
    await afterChange(userId);
    return { ok: true };
  } catch (error) {
    return failure("addCustomProductAction", error);
  }
}

export async function updateOwnedProductAction(id: unknown, input: unknown): Promise<ActionResult> {
  const parsedId = inventoryIdSchema.safeParse(id);
  const parsed = usageFieldsSchema.partial().safeParse(input);
  if (!parsedId.success) return { ok: false, message: "We couldn't find that product." };
  if (!parsed.success) return { ok: false, message: "Some details need another look.", errors: fieldErrors(parsed.error) };
  try {
    const viewer = await getViewer();
    if (!viewer) return { ok: false, message: "We couldn't find that product." };
    const limited = await checkRateLimit("inventory", viewer.id);
    if (limited) return limited;
    const updated = await updateInventoryItem(db, viewer.id, parsedId.data, parsed.data);
    if (!updated) return { ok: false, message: "We couldn't find that product." };
    await afterChange(viewer.id);
    return { ok: true };
  } catch (error) {
    return failure("updateOwnedProductAction", error);
  }
}

export async function removeOwnedProductAction(id: unknown): Promise<ActionResult> {
  const parsedId = inventoryIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, message: "We couldn't find that product." };
  try {
    const viewer = await getViewer();
    if (!viewer) return { ok: false, message: "We couldn't find that product." };
    const limited = await checkRateLimit("inventory", viewer.id);
    if (limited) return limited;
    const removed = await removeInventoryItem(db, viewer.id, parsedId.data);
    if (!removed) return { ok: false, message: "We couldn't find that product." };
    await afterChange(viewer.id);
    return { ok: true };
  } catch (error) {
    return failure("removeOwnedProductAction", error);
  }
}
