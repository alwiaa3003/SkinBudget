import type { Db } from "@/lib/db";

export interface MergeSummary {
  profileMoved: boolean;
  budgetMoved: boolean;
  inventoryMoved: number;
  inventorySkipped: number;
  routinesMoved: number;
}

/**
 * Moves a guest's data onto a real account when the guest signs up or signs in.
 *
 * Rules (kept deliberately simple and predictable):
 * - Skin profile and budget: the most recently updated version wins. A brand-new account
 *   has none, so the guest's always moves across.
 * - Inventory: merged. If both own the same product, the account's existing entry is kept.
 * - Routines and user-submitted products: moved across.
 *
 * Runs in one transaction so a failure never leaves data half-moved. The guest user itself
 * is deleted afterwards by Better Auth's anonymous plugin (cascading anything left behind).
 */
export async function mergeGuestData(db: Db, guestId: string, accountId: string): Promise<MergeSummary> {
  if (guestId === accountId) {
    return { profileMoved: false, budgetMoved: false, inventoryMoved: 0, inventorySkipped: 0, routinesMoved: 0 };
  }

  return db.$transaction(async (tx) => {
    let profileMoved = false;
    const [guestProfile, accountProfile] = await Promise.all([
      tx.skinProfile.findUnique({ where: { userId: guestId } }),
      tx.skinProfile.findUnique({ where: { userId: accountId } }),
    ]);
    if (guestProfile && (!accountProfile || guestProfile.updatedAt > accountProfile.updatedAt)) {
      if (accountProfile) await tx.skinProfile.delete({ where: { userId: accountId } });
      await tx.skinProfile.update({ where: { userId: guestId }, data: { userId: accountId } });
      profileMoved = true;
    }

    let budgetMoved = false;
    const [guestBudget, accountBudget] = await Promise.all([
      tx.budget.findUnique({ where: { userId: guestId } }),
      tx.budget.findUnique({ where: { userId: accountId } }),
    ]);
    if (guestBudget && (!accountBudget || guestBudget.updatedAt > accountBudget.updatedAt)) {
      if (accountBudget) await tx.budget.delete({ where: { userId: accountId } });
      await tx.budget.update({ where: { userId: guestId }, data: { userId: accountId } });
      budgetMoved = true;
    }

    const ownedByAccount = new Set(
      (await tx.userProduct.findMany({ where: { userId: accountId }, select: { productId: true } })).map(
        (p) => p.productId,
      ),
    );
    const guestItems = await tx.userProduct.findMany({ where: { userId: guestId }, select: { id: true, productId: true } });
    const toMove = guestItems.filter((item) => !ownedByAccount.has(item.productId)).map((item) => item.id);
    if (toMove.length > 0) {
      await tx.userProduct.updateMany({ where: { id: { in: toMove } }, data: { userId: accountId } });
    }

    await tx.product.updateMany({ where: { createdById: guestId }, data: { createdById: accountId } });
    const routines = await tx.routine.updateMany({ where: { userId: guestId }, data: { userId: accountId } });

    return {
      profileMoved,
      budgetMoved,
      inventoryMoved: toMove.length,
      inventorySkipped: guestItems.length - toMove.length,
      routinesMoved: routines.count,
    };
  });
}
